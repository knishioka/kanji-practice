import type { PrintMode, Question } from '../types';
import { getHighlightedQuizStroke } from './kanjiVG';
import { describeSentenceWriting } from './sentenceCloze';

export interface AnswerRow {
  questionNumber: number;
  questionPage: number;
  prompt: string;
  answer: string;
  miniTest?: NonNullable<Question['miniTest']> & { promptReading?: string };
}

export function supportsAnswerSheet(mode: PrintMode): boolean {
  switch (mode) {
    case 'reading':
    case 'strokeCount':
    case 'radical':
    case 'okurigana':
    case 'homophone':
    case 'antonym':
    case 'sentenceWriting':
    case 'confusable':
    case 'strokeQuiz':
    case 'miniTest':
      return true;
    case 'writing':
    case 'sentence':
    case 'strokeOrder':
    case 'strokeSteps':
    case 'readingWriting':
      return false;
    default: {
      const exhaustive: never = mode;
      return exhaustive;
    }
  }
}

function getAnswer(
  question: Question,
  mode: PrintMode,
): Omit<AnswerRow, 'questionNumber' | 'questionPage'> {
  const missing = { prompt: question.kanji.char, answer: '—' };
  switch (mode) {
    case 'miniTest': {
      if (!question.miniTest) return missing;
      const word = question.example?.word || question.kanji.char;
      if (question.miniTest.section === 'writing') {
        return {
          prompt: word.replaceAll(question.kanji.char, '□'),
          answer: question.kanji.char,
          miniTest: { ...question.miniTest, promptReading: question.reading },
        };
      }
      return { prompt: word, answer: question.reading, miniTest: question.miniTest };
    }
    case 'reading':
      return { prompt: question.example?.word || question.kanji.char, answer: question.reading };
    case 'strokeCount':
      return { prompt: question.kanji.char, answer: `${question.kanji.strokeCount}画` };
    case 'radical': {
      const radical = question.radicalQuestion;
      return radical
        ? {
            prompt: radical.targetKanji,
            answer: `${radical.answerRadical}（${radical.answerRadicalName}）`,
          }
        : missing;
    }
    case 'okurigana': {
      const okurigana = question.okuriganaQuestion;
      return okurigana
        ? {
            prompt: okurigana.hint ? `${okurigana.stem}（${okurigana.hint}）` : okurigana.stem,
            answer: okurigana.fullWord,
          }
        : missing;
    }
    case 'homophone': {
      const homophone = question.homophoneQuestion;
      return homophone
        ? {
            prompt: homophone.reading,
            answer:
              homophone.options
                .map((option, index) => `${index + 1}) ${option.kanji}`)
                .join('　') || '—',
          }
        : missing;
    }
    case 'antonym': {
      const antonym = question.antonymQuestion;
      return antonym
        ? {
            prompt: antonym.sourceKanji,
            answer: `${antonym.type === 'antonym' ? '対義語' : '類義語'}: ${antonym.answerKanji}`,
          }
        : missing;
    }
    case 'sentenceWriting':
      return describeSentenceWriting(question);
    case 'strokeQuiz': {
      const quiz = getHighlightedQuizStroke(question.strokeQuiz);
      const total = `全部で${question.kanji.strokeCount}画`;
      return {
        prompt: question.kanji.char,
        answer: quiz ? `${quiz.strokeNumber}画目・${total}` : total,
      };
    }
    case 'confusable': {
      const confusable = question.confusableQuestion;
      return confusable
        ? {
            prompt: `${confusable.wrongWord}（${confusable.reading}）`,
            answer: `${confusable.wrongKanji} → ${confusable.answerKanji}`,
          }
        : missing;
    }
    case 'writing':
    case 'sentence':
    case 'strokeOrder':
    case 'strokeSteps':
    case 'readingWriting':
      return missing;
    default: {
      const exhaustive: never = mode;
      return exhaustive;
    }
  }
}

/** 生成済みの問題だけを参照し、問題番号と元の問題ページを維持する。 */
export function generateAnswerRows(
  questions: Question[],
  mode: PrintMode,
  questionsPerPage: number,
): AnswerRow[] {
  if (!supportsAnswerSheet(mode)) return [];

  const pageSize = Number.isFinite(questionsPerPage)
    ? Math.max(1, Math.floor(questionsPerPage))
    : 1;
  return questions.map((question, index) => ({
    questionNumber: index + 1,
    // 生成時に決めたページがあればそれを使う（高さで詰めるため、ページごとの問題数は一定でない）
    questionPage: (question.page ?? Math.floor(index / pageSize)) + 1,
    ...getAnswer(question, mode),
  }));
}
