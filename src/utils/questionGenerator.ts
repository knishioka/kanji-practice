/**
 * 問題生成ユーティリティ
 * 漢字問題の生成ロジックを集約
 */

import { MINI_TEST_QUESTION_COUNT, MINI_TEST_TOTAL_POINTS } from '../constants/miniTest';
import { allKanji, getKanjiByGradeFiltered } from '../data/kanji';
import type {
  Grade,
  Kanji,
  PracticeHistoryEntry,
  PrintMode,
  Question,
  ReviewRatio,
} from '../types';
import { type PackLayout, type PackUnit, packQuestions } from './pagePacking';
import { selectReviewKanji } from './reviewKanji';
import { getSentencePlainText, isKanjiChar } from './sentenceRuby';
import { MAX_DUE_REVIEW_SHARE } from './spacedReview';

/**
 * 問題候補の型
 */
interface QuestionCandidate {
  kanji: Kanji;
  example: { word: string; reading: string };
  sentence?: string;
}

const HIRAGANA_READING_PATTERN = /^[\u3041-\u3096\u30FC]+$/;
const RUBY_ANNOTATION_PATTERN = /\{([^|{}]+)\|([^|{}]+)\}/g;
const FINAL_RUBY_PHRASE_PATTERN = /\{[^|{}]+\|[^|{}]+\}[\u3041-\u3096\u30FC]*。$/;
const NOMINAL_PREDICATE_PARTICLE_PATTERN = /[はが]/;
const PREDICATE_ENDING_PATTERN = /(?:い|う|く|ぐ|す|つ|ぬ|ぶ|む|る|た|ない|ます|です|だ)$/;

/** 重点漢字に絞り込んでから明示的な除外を適用する（全出題モード共通）。 */
export function getEffectiveExcludedChars(
  grade: Grade,
  excludedChars: string[] = [],
  focusChars: string[] = [],
): string[] {
  const focus = new Set(focusChars);
  const outsideFocus =
    focus.size === 0
      ? []
      : allKanji
          .filter((kanji) => kanji.grade === grade && !focus.has(kanji.char))
          .map((kanji) => kanji.char);
  return [...new Set([...outsideFocus, ...excludedChars])];
}

/** 重点漢字と除外を適用した後に出題対象として残る、指定学年の漢字数。 */
export function countEffectiveKanji(
  grade: Grade,
  excludedChars: string[] = [],
  focusChars: string[] = [],
): number {
  return getKanjiByGradeFiltered(
    [grade],
    getEffectiveExcludedChars(grade, excludedChars, focusChars),
  ).length;
}

/**
 * 指定学年までに学習済みの漢字セットを生成
 */
export function createAllowedKanjiSet(grade: Grade): Set<string> {
  return new Set(allKanji.filter((kanji) => kanji.grade <= grade).map((kanji) => kanji.char));
}

/**
 * テキスト内の漢字がすべて学習済みか判定
 *
 * 々は漢字ではなく繰り返し記号のため、学年別漢字セットに含まれていなくても許可する。
 */
export function containsOnlyAllowedKanji(text: string, allowedKanji: Set<string>): boolean {
  return Array.from(text).every(
    (char) => char === '々' || !isKanjiChar(char) || allowedKanji.has(char),
  );
}

/**
 * ルビパーサーで扱えるひらがな表記へ正規化する。
 */
function normalizeReadingForRuby(reading: string): string | undefined {
  const normalized = Array.from(reading)
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : char;
    })
    .join('');

  return HIRAGANA_READING_PATTERN.test(normalized) ? normalized : undefined;
}

/**
 * 熟語全体の読みを流用せず、対象漢字自身の読みから安全な読みを選ぶ。
 */
function getFallbackReading(kanji: Kanji): string | undefined {
  const standaloneExample = kanji.examples.find((example) => example.word === kanji.char);
  const standaloneReading = standaloneExample
    ? normalizeReadingForRuby(standaloneExample.reading)
    : undefined;
  if (standaloneReading) return standaloneReading;

  // 単独の漢字に送り仮名込みの訓読みを付けると表示と読みが一致しないため、
  // まず単独でも成立する音読みを優先する。
  for (const reading of [...kanji.readings.on, ...kanji.readings.kun]) {
    const normalized = normalizeReadingForRuby(reading);
    if (normalized) return normalized;
  }

  return undefined;
}

/**
 * 熟語ルビの先頭または末尾にある対象漢字を残し、残りを読みに置き換える。
 * 例: `{日曜日|にちようび}` → `{日|にち}ようび`
 */
function preserveTargetKanjiInRuby(
  annotation: string,
  annotatedWord: string,
  reading: string,
  kanji: Kanji,
): string | undefined {
  const wordChars = Array.from(annotatedWord);
  const normalizedReadings = [
    ...kanji.examples
      .filter((example) => example.word === kanji.char)
      .map((example) => normalizeReadingForRuby(example.reading)),
    ...[...kanji.readings.on, ...kanji.readings.kun].map(normalizeReadingForRuby),
  ]
    .filter((candidate): candidate is string => candidate !== undefined)
    .filter((candidate, index, candidates) => candidates.indexOf(candidate) === index)
    .sort((a, b) => b.length - a.length);

  if (wordChars[0] === kanji.char) {
    const targetReading = normalizedReadings.find((candidate) => reading.startsWith(candidate));
    if (targetReading)
      return `{${kanji.char}|${targetReading}}${reading.slice(targetReading.length)}`;
  }

  if (wordChars[wordChars.length - 1] === kanji.char) {
    const targetReading = normalizedReadings.find((candidate) => reading.endsWith(candidate));
    if (targetReading) {
      return `${reading.slice(0, -targetReading.length)}{${kanji.char}|${targetReading}}`;
    }
  }

  return annotation === `{${kanji.char}|${reading}}` ? annotation : undefined;
}

/**
 * 安全な例語がない場合も書き練習の対象漢字を残せるよう、
 * 対象漢字単体とかなの読みへフォールバックする。
 */
function createFallbackExample(kanji: Kanji): QuestionCandidate['example'] {
  return { word: kanji.char, reading: getFallbackReading(kanji) ?? '' };
}

function getLearnedExamples(kanji: Kanji, allowedKanji: Set<string>) {
  return kanji.examples.filter((example) => containsOnlyAllowedKanji(example.word, allowedKanji));
}

/**
 * 未習漢字を含むルビをひらがなに置き換え、元の自然な例文を活用する。
 * 対象漢字と未習漢字が同じルビグループの場合は、対象漢字まで消えるため採用しない。
 */
function createGradeAppropriateSentence(
  sentence: string,
  kanji: Kanji,
  allowedKanji: Set<string>,
  { allowNounPhrase = false } = {},
): string | undefined {
  let losesTargetKanji = false;
  let simplifiesRuby = false;
  const simplified = sentence.replace(
    RUBY_ANNOTATION_PATTERN,
    (annotation, annotatedWord: string, reading: string) => {
      if (containsOnlyAllowedKanji(annotatedWord, allowedKanji)) return annotation;
      if (annotatedWord.includes(kanji.char)) {
        const preserved = preserveTargetKanjiInRuby(annotation, annotatedWord, reading, kanji);
        if (preserved) {
          simplifiesRuby ||= preserved !== annotation;
          return preserved;
        }
        losesTargetKanji = true;
        return annotation;
      }
      simplifiesRuby = true;
      return reading;
    },
  );

  if (losesTargetKanji) return undefined;
  const textOutsideRuby = sentence.replace(RUBY_ANNOTATION_PATTERN, '');
  const plainText = getSentencePlainText(simplified);
  const textWithoutPunctuation = plainText.slice(0, -1);
  if (
    !allowNounPhrase &&
    simplifiesRuby &&
    FINAL_RUBY_PHRASE_PATTERN.test(sentence) &&
    !NOMINAL_PREDICATE_PARTICLE_PATTERN.test(textOutsideRuby) &&
    !PREDICATE_ENDING_PATTERN.test(textWithoutPunctuation)
  ) {
    // 未習漢字の簡略化で名詞句の断片が候補に昇格するのを防ぐ。
    return undefined;
  }

  if (!plainText.includes(kanji.char) || !containsOnlyAllowedKanji(plainText, allowedKanji)) {
    return undefined;
  }

  return simplified;
}

/**
 * 利用できる例文がない場合も、1文字だけではなく完結した書写文を生成する。
 */
function createFallbackSentence(kanji: Kanji): string {
  const reading = getFallbackReading(kanji);
  const annotatedKanji = reading ? `{${kanji.char}|${reading}}` : kanji.char;
  return `「${annotatedKanji}」の{字|じ}をかく。`;
}

/**
 * 漢字プールから問題候補を生成
 * 各漢字の例語ごとに問題候補を作成（同じ漢字でも異なる読みの問題を生成可能）
 */
function createQuestionPool(kanjiPool: Kanji[], allowedKanji: Set<string>): QuestionCandidate[] {
  const pool: QuestionCandidate[] = [];

  for (const kanji of kanjiPool) {
    const safeExamples = getLearnedExamples(kanji, allowedKanji);
    const examples = safeExamples.length > 0 ? safeExamples : [createFallbackExample(kanji)];
    const safeSentences = kanji.sentences
      .map((sentence) => createGradeAppropriateSentence(sentence, kanji, allowedKanji))
      .filter((sentence): sentence is string => sentence !== undefined);

    for (const example of examples) {
      // 例文がある場合はランダムに1つ選択
      const sentence =
        safeSentences.length > 0
          ? safeSentences[Math.floor(Math.random() * safeSentences.length)]
          : createFallbackSentence(kanji);
      pool.push({ kanji, example, sentence });
    }
  }

  return pool;
}

/**
 * 配列をシャッフル（Fisher-Yates）
 */
function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * 問題候補をQuestion型に変換
 */
function candidatesToQuestions(candidates: QuestionCandidate[]): Question[] {
  return candidates.map(({ kanji, example, sentence }) => ({
    kanji,
    reading: example.reading,
    example,
    sentence,
  }));
}

/**
 * 問題を生成
 * 1ページの中では同じ漢字を出題せず、全漢字を一巡するまで再出題しない。
 * 漢字が1ページ分に足りない場合だけ、例語を変えて離れた位置で繰り返す。
 * @param grade - 対象学年
 * @param count - 生成する問題数
 * @param random - ランダム出題するか
 * @param excludedChars - 除外する漢字の配列
 * @param focusChars - 重点漢字（指定時はこれだけを出題）
 * @param review - 復習枠（履歴から選んだ漢字を先頭に混ぜる）
 * @param layout - ページの数と大きさ（省略時は count 問を1ページとみなす）
 * @param mode - 'sentenceWriting' では例文全体を紙面に出すため、例文中のどの漢字も
 *   同じページのほかの問題の答えと重ならないようにする
 * @returns 生成された問題配列
 */
export function generateQuestions(
  grade: Grade,
  count: number,
  random: boolean,
  excludedChars: string[] = [],
  focusChars: string[] = [],
  review?: {
    ratio: ReviewRatio;
    history: readonly PracticeHistoryEntry[];
    rng?: () => number;
    /** 日をあけた復習で、今日までに復習日を迎えた字（予定日が古い順） */
    dueChars?: readonly string[];
  },
  layout?: PackLayout<Question>,
  mode?: PrintMode,
): Question[] {
  const kanjiPool = getKanjiByGradeFiltered(
    [grade],
    getEffectiveExcludedChars(grade, excludedChars, focusChars),
  );

  // layout があればページの大きさで問題数が決まる
  if (kanjiPool.length === 0 || (!layout && count <= 0)) {
    return [];
  }

  const allowedKanji = createAllowedKanjiSet(grade);
  const questionPool = createQuestionPool(kanjiPool, allowedKanji);
  const eligibleChars = kanjiPool.map((kanji) => kanji.char);
  // 復習日を迎えた字を先頭に（最大で全体の半分）、続けて最近の履歴からの復習枠
  const dueChars = (review?.dueChars ?? [])
    .filter((char) => eligibleChars.includes(char))
    .slice(0, Math.max(1, Math.floor(count * MAX_DUE_REVIEW_SHARE)));
  const historyChars = review
    ? selectReviewKanji(grade, count, review.ratio, review.history, eligibleChars, review.rng)
    : [];
  const reviewChars = [...new Set([...dueChars, ...historyChars])];

  const units: PackUnit<Question>[] = kanjiPool.map((kanji) => {
    const candidates = questionPool.filter((candidate) => candidate.kanji.char === kanji.char);
    const variants = candidatesToQuestions(random ? shuffleArray(candidates) : candidates);
    if (mode !== 'sentenceWriting') {
      return { id: kanji.char, keys: [kanji.char], variants };
    }
    // 文の書き取り: 例文ごとに1問。例文に出る漢字はすべて、このページの答えと重ねない
    const bySentence = [
      ...new Map(variants.map((question) => [question.sentence, question])).values(),
    ];
    const keys = new Set([kanji.char]);
    for (const question of bySentence) {
      for (const char of getSentencePlainText(question.sentence ?? '')) {
        if (isKanjiChar(char)) keys.add(char);
      }
    }
    return { id: kanji.char, keys: [...keys], variants: bySentence };
  });

  return packQuestions(units, { count, random, layout, priorityIds: reviewChars });
}

function writingPromptKey(kanji: Kanji, example: QuestionCandidate['example']): string {
  return `${example.word.replaceAll(kanji.char, '□')}:${example.reading}`;
}

/** 出題対象に関わらず、既習漢字で同じ印字・読みになる書き問題を検出する。 */
function findAmbiguousWritingPrompts(allowedKanji: Set<string>): Set<string> {
  const answers = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const kanji of allKanji) {
    if (!allowedKanji.has(kanji.char)) continue;
    const examples = getLearnedExamples(kanji, allowedKanji);
    for (const reading of [...kanji.readings.on, ...kanji.readings.kun]) {
      const normalized = normalizeReadingForRuby(reading);
      if (normalized) examples.push({ word: kanji.char, reading: normalized });
    }
    for (const example of examples) {
      const key = writingPromptKey(kanji, example);
      const answer = answers.get(key);
      if (answer && answer !== kanji.char) ambiguous.add(key);
      answers.set(key, kanji.char);
    }
  }
  return ambiguous;
}

function getContextExample(
  kanji: Kanji,
  allowedKanji: Set<string>,
  usedWords: Set<string>,
): QuestionCandidate['example'] | undefined {
  const examples = kanji.sentences.flatMap((source) => {
    const sentence = createGradeAppropriateSentence(source, kanji, allowedKanji, {
      allowNounPhrase: true,
    });
    if (!sentence) return [];
    const reading = sentence.replace(RUBY_ANNOTATION_PATTERN, '$2').replace(/。$/, '');
    if (Array.from(reading).some(isKanjiChar)) return [];
    const word = getSentencePlainText(sentence).replace(/。$/, '');
    if (usedWords.has(word)) return [];
    return [{ example: { word, reading }, simplified: sentence !== source }];
  });
  examples.sort(
    (a, b) =>
      Number(a.simplified) - Number(b.simplified) || a.example.word.length - b.example.word.length,
  );
  return examples[0]?.example;
}

/** 読み・書きを通して対象漢字と例語を一度ずつ使い、合計100点に配分する。 */
export function generateMiniTestQuestions(
  grade: Grade,
  random: boolean,
  excludedChars: string[] = [],
): Question[] {
  const pool = getKanjiByGradeFiltered([grade], excludedChars);
  const selected = (random ? shuffleArray(pool) : pool).slice(0, MINI_TEST_QUESTION_COUNT);
  if (selected.length === 0) return [];

  const readingCount = Math.ceil(selected.length / 2);
  const basePoints = Math.floor(MINI_TEST_TOTAL_POINTS / selected.length);
  const extraPoints = MINI_TEST_TOTAL_POINTS % selected.length;
  const allowedKanji = createAllowedKanjiSet(grade);
  const ambiguous = findAmbiguousWritingPrompts(allowedKanji);
  const usedWords = new Set<string>();

  return selected.map((kanji, index) => {
    const section = index < readingCount ? 'reading' : 'writing';
    const available = getLearnedExamples(kanji, allowedKanji).filter(
      ({ word }) => word.includes(kanji.char) && !usedWords.has(word),
    );
    if (!available.length) available.push(createFallbackExample(kanji));
    const examples = random ? shuffleArray(available) : available;
    let example = examples[0];
    if (section === 'writing') {
      const fallback = createFallbackExample(kanji);
      const unique = examples.filter((ex) => !ambiguous.has(writingPromptKey(kanji, ex)));
      example =
        unique.find((ex) => ex.word !== kanji.char) ??
        unique[0] ??
        (!ambiguous.has(writingPromptKey(kanji, fallback)) ? fallback : undefined) ??
        getContextExample(kanji, allowedKanji, usedWords) ??
        example;
    }
    usedWords.add(example.word);
    return {
      kanji,
      example,
      reading: example.reading,
      miniTest: {
        section,
        points: basePoints + (index < extraPoints ? 1 : 0),
      },
    };
  });
}

/**
 * 問題生成可能かチェック
 * @param grade - 対象学年
 * @param excludedChars - 除外する漢字の配列
 * @returns 漢字データが存在するか
 */
export function canGenerateQuestions(
  grade: Grade,
  excludedChars: string[] = [],
  focusChars: string[] = [],
): boolean {
  const kanjiPool = getKanjiByGradeFiltered(
    [grade],
    getEffectiveExcludedChars(grade, excludedChars, focusChars),
  );
  return kanjiPool.length > 0;
}
