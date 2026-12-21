/**
 * 問題生成ユーティリティ
 * 漢字問題の生成ロジックを集約
 */

import { MINI_TEST_QUESTION_COUNT, MINI_TEST_TOTAL_POINTS } from '../constants/miniTest';
import { allKanji, getKanjiByGradeFiltered } from '../data/kanji';
import { practiceSentences } from '../data/practiceSentences';
import type {
  Grade,
  Kanji,
  PracticeHistoryEntry,
  PrintMode,
  Question,
  ReviewRatio,
} from '../types';
import { getMiniTestPages } from './layout';
import { flattenPages, type PackLayout, type PackUnit, packQuestions } from './pagePacking';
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
export function normalizeReadingForRuby(reading: string): string | undefined {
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
 * お手本など、字を隠さないモード用の単字表記。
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
export function createGradeAppropriateSentence(
  sentence: string,
  kanji: Kanji,
  allowedKanji: Set<string>,
  { allowNounPhrase = false } = {},
): string | undefined {
  // 活用形と名詞の読みは、かなへの置き換えより先に確定する。
  sentence = sentence
    .replaceAll('{来|く}た', '{来|き}た')
    .replaceAll('{開|ひら}ける', '{開|あ}ける')
    .replaceAll('{座|すわ}につく', '{座|ざ}につく')
    .replace(/\{話\|はな\}([をがの。])/, '{話|はなし}$1');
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
function createQuestionPool(
  kanjiPool: Kanji[],
  allowedKanji: Set<string>,
  mode: PrintMode,
): QuestionCandidate[] {
  const pool: QuestionCandidate[] = [];

  for (const kanji of kanjiPool) {
    const writing = mode === 'writing' || mode === 'readingWriting';
    const examples =
      writing || mode === 'reading'
        ? getPracticeExamples(kanji, allowedKanji, writing)
        : getLearnedExamples(kanji, allowedKanji);
    if (!examples.length && !writing) examples.push(createFallbackExample(kanji));
    const sources = practiceSentences[kanji.char] ?? kanji.sentences;
    const safeSentences = sources
      .map((sentence) =>
        createGradeAppropriateSentence(sentence, kanji, allowedKanji, {
          allowNounPhrase: mode === 'sentenceWriting',
        }),
      )
      .filter((sentence): sentence is string => sentence !== undefined)
      .filter(
        (sentence) =>
          mode !== 'sentenceWriting' ||
          (getSentencePlainText(sentence).split(kanji.char).length === 2 &&
            !/^\{[^{}]+\}[。！？]$/.test(sentence)),
      );

    if (mode === 'sentenceWriting') {
      for (const sentence of safeSentences) pool.push({ kanji, example: examples[0], sentence });
      continue;
    }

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
  mode: PrintMode = 'writing',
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
  const questionPool = createQuestionPool(kanjiPool, allowedKanji, mode);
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
    // 文の書き取り: 例文に出る漢字はすべて、このページの答えと重ねない
    const keys = new Set([kanji.char]);
    for (const question of variants) {
      for (const char of getSentencePlainText(question.sentence ?? '')) {
        if (isKanjiChar(char)) keys.add(char);
      }
    }
    return { id: kanji.char, keys: [...keys], variants };
  });

  const questions = packQuestions(units, { count, random, layout, priorityIds: reviewChars });
  if (mode !== 'writing') return questions;

  // 同じページの別の問題に答えが見える場合だけ、語を選び直す。行の高さは変わらない。
  const answers = new Map<number, Set<string>>();
  for (const { page = 0, kanji } of questions) {
    const chars = answers.get(page) ?? new Set<string>();
    chars.add(kanji.char);
    answers.set(page, chars);
  }
  return questions.map((question) => {
    const { kanji, example, page = 0 } = question;
    const hidden = answers.get(page);
    if (
      !example ||
      !hidden ||
      !Array.from(example.word).some((c) => c !== kanji.char && hidden.has(c))
    )
      return question;
    const visible = new Set(allowedKanji);
    for (const char of hidden) if (char !== kanji.char) visible.delete(char);
    const alternatives = getPracticeExamples(kanji, visible, true);
    const replacement = random ? shuffleArray(alternatives)[0] : alternatives[0];
    return replacement
      ? { ...question, example: replacement, reading: replacement.reading }
      : question;
  });
}

function writingPromptKey(kanji: Kanji, example: QuestionCandidate['example']): string {
  return `${example.word.replaceAll(kanji.char, '□')}:${example.reading}`;
}

/** 重点・除外で別解を見落とさないよう、全学年の例語・送りがな・訓読みを照合する。 */
function findAmbiguousWritingPrompts(): Set<string> {
  const answers = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const kanji of allKanji) {
    const examples = [...kanji.examples, ...(kanji.okuriganaExamples ?? [])];
    for (const reading of kanji.readings.kun) {
      // 「調える」が例語になくても、訓読み「ととのえる」から「整える」との重なりを拾う。
      const normalized = normalizeReadingForRuby(reading.replaceAll('.', ''));
      if (!normalized) continue;
      for (let i = 1; i < normalized.length; i++) {
        examples.push({ word: kanji.char + normalized.slice(i), reading: normalized });
      }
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

const ambiguousWritingPrompts = findAmbiguousWritingPrompts();

type Example = QuestionCandidate['example'];

/** 例語・文脈のいずれでも、同じ印字に別解がある問題や単字の穴埋めは使わない。 */
function isWritingPromptUsable(kanji: Kanji, example: Example): boolean {
  return (
    example.word.length > 1 &&
    example.word.split(kanji.char).length === 2 &&
    !!example.reading &&
    !ambiguousWritingPrompts.has(writingPromptKey(kanji, example))
  );
}

function getContextExamples(kanji: Kanji, allowedKanji: Set<string>): Example[] {
  const sources = practiceSentences[kanji.char] ?? kanji.sentences;
  const examples = sources.flatMap((source) => {
    const sentence = createGradeAppropriateSentence(source, kanji, allowedKanji, {
      allowNounPhrase: true,
    });
    if (!sentence) return [];
    const reading = sentence.replace(RUBY_ANNOTATION_PATTERN, '$2').replace(/[。！？]$/, '');
    if (Array.from(reading).some(isKanjiChar)) return [];
    const word = getSentencePlainText(sentence).replace(/[。！？]$/, '');
    return [{ example: { word, reading }, simplified: sentence !== source }];
  });
  examples.sort(
    (a, b) =>
      Number(a.simplified) - Number(b.simplified) || a.example.word.length - b.example.word.length,
  );
  return examples.map(({ example }) => example);
}

/** 未習字を含む語は、対象字の読みを切り出せる場合だけ交ぜ書きにする。 */
function getMixedWords(kanji: Kanji): Example[] {
  return kanji.examples.flatMap(({ word, reading }) => {
    if (!Array.from(word).every(isKanjiChar) || word.length === 1) return [];
    const annotated = preserveTargetKanjiInRuby('', word, reading, kanji);
    return annotated ? [{ word: getSentencePlainText(annotated), reading }] : [];
  });
}

// 語だけでは複数の読みが成立するため、文脈を添えて問う。
const readingsNeedingContext = new Set([
  '何人',
  '一日',
  '市場',
  '開く',
  '上手',
  '下手',
  '人気',
  '日本',
]);

export function getPracticeExamples(
  kanji: Kanji,
  allowedKanji: Set<string>,
  writing: boolean,
  usedWords?: Set<string>,
  readingAnswers?: Set<string>,
): Example[] {
  const usable = (ex: Example) =>
    !usedWords?.has(ex.word) &&
    !readingAnswers?.has(normalizeReadingForRuby(ex.reading) ?? ex.reading) &&
    ex.word.includes(kanji.char) &&
    ex.word.length > 1 &&
    (!writing || isWritingPromptUsable(kanji, ex));
  const words = getLearnedExamples(kanji, allowedKanji).filter(
    (ex) => usable(ex) && (writing || !readingsNeedingContext.has(ex.word)),
  );
  // 「延びる」と「伸びる」のように、別解が教材の範囲外にある場合にも文脈を添える。
  const needsContext = (ex: Example) => writing && /^[一-龠][ぁ-ん]+$/.test(ex.word);
  if (words.length && !words.some(needsContext)) return words.map(withHiraganaReading);
  const context = getContextExamples(kanji, allowedKanji).filter(usable);
  const short = context.filter(
    (ex) => ex.word.length <= (writing ? 7 : 5) && ex.reading.length <= (writing ? 10 : 8),
  );
  if (words.length) {
    const variants = words.map((word) =>
      needsContext(word)
        ? (short.find((ex) => ex.word.includes(word.word) && ex.reading.includes(word.reading)) ??
          word)
        : word,
    );
    return [...new Set(variants)].map(withHiraganaReading);
  }
  if (short.length) return short.map(withHiraganaReading);
  const mixed = getMixedWords(kanji).filter(usable);
  return (mixed.length ? mixed : context).map(withHiraganaReading);
}

function withHiraganaReading(example: Example): Example {
  return { ...example, reading: normalizeReadingForRuby(example.reading) ?? example.reading };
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
  const allowedKanji = createAllowedKanjiSet(grade);
  const visible = new Set(allowedKanji);
  for (const kanji of selected.slice(readingCount)) visible.delete(kanji.char);
  const usedWords = new Set<string>();
  const readingAnswers = new Set<string>();

  const items = selected.flatMap((kanji, index) => {
    const writing = index >= readingCount;
    // 別の問題に書きの答えが印字されない語を優先する。
    const allowed = new Set(visible).add(kanji.char);
    // 書き問題のふりがなが、読み問題の解答にならないようにする。
    const examples = getPracticeExamples(
      kanji,
      allowed,
      writing,
      usedWords,
      writing ? readingAnswers : undefined,
    );
    if (!examples.length) return [];
    const example = random ? shuffleArray(examples)[0] : examples[0];
    usedWords.add(example.word);
    if (!writing) readingAnswers.add(example.reading);
    return [{ kanji, example, writing }];
  });

  if (!items.length) return [];
  const basePoints = Math.floor(MINI_TEST_TOTAL_POINTS / items.length);
  const extraPoints = MINI_TEST_TOTAL_POINTS % items.length;
  const questions = items.map<Question>(({ kanji, example, writing }, index) => ({
    kanji,
    example,
    reading: example.reading,
    miniTest: {
      section: writing ? 'writing' : 'reading',
      points: basePoints + (index < extraPoints ? 1 : 0),
    },
  }));
  return flattenPages(getMiniTestPages(questions, 'horizontal'));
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
