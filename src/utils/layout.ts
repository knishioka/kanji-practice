/**
 * レイアウト計算ユーティリティ
 * A4印刷レイアウトに関する全ての計算を集約
 */

import { MINI_TEST_PAGE_CAPACITY } from '../constants/miniTest';
import {
  A4,
  ANSWER_SHEET_LAYOUT,
  ANTONYM_LAYOUT,
  CONFUSABLE_LAYOUT,
  MINI_TEST_LAYOUT,
  PAGE_LAYOUT,
  PRACTICE_COLUMNS,
  QUESTION_COLUMNS,
  QUESTION_HEIGHT,
  ROW_LAYOUT,
  SENTENCE_LAYOUT,
  SENTENCE_WRITING_LAYOUT,
  STROKE_ORDER_LAYOUT,
  STROKE_QUIZ_LAYOUT,
  STROKE_STEPS_LAYOUT,
  WRITING_MODE_SAFE_WIDTH_MM,
} from '../constants/print';
import type { PrintMode, Question, QuestionColumnCount } from '../types';
import {
  getHomophoneOptionHeight,
  getHomophoneOptionLines,
  type HomophoneToken,
} from './homophoneLines';
import { usesKanjiVG } from './kanjiVG';
import { getSentenceWritingSegments, splitClozeLines } from './sentenceCloze';
import { getSentencePlainText } from './sentenceRuby';
import { pxToMm } from './units';

/**
 * レイアウト計算用のオプション
 * モード固有のパラメータを受け取るために使用
 */
export interface LayoutOptions {
  /** 例文写経モードの練習行数（省略時は1で現状互換） */
  sentencePracticeRows?: number;
  /** 問題を並べる列の数（省略時は1。2列に対応しないモードでは無視する） */
  questionColumns?: QuestionColumnCount;
}

/** 2列にできる最大のマスサイズ(mm)。2列に対応しないモードは undefined。 */
export function getTwoColumnMaxCellSize(mode: PrintMode): number | undefined {
  const limits: Partial<Record<PrintMode, number>> = QUESTION_COLUMNS.MAX_CELL_SIZE;
  return limits[mode];
}

/** 実際に印刷する列の数。2列に対応しないモードや、マスが大きすぎるときは1列。 */
export function getQuestionColumnCount(
  mode: PrintMode,
  cellSize: number,
  requested: QuestionColumnCount = 1,
): QuestionColumnCount {
  return cellSize <= (getTwoColumnMaxCellSize(mode) ?? 0) ? requested : 1;
}

/** 問題を並べる1列の幅(mm)。 */
export function getQuestionColumnWidth(columns: QuestionColumnCount): number {
  return (A4.SAFE_CONTENT_WIDTH_MM - (columns - 1) * QUESTION_COLUMNS.GAP_MM) / columns;
}

/** 少数のときは左右に読み・書きを並べ、多いときはセクションごとに改ページする。 */
export function getMiniTestPage(index: number, total: number): number {
  return total > MINI_TEST_PAGE_CAPACITY && index >= Math.ceil(total / 2) ? 1 : 0;
}

/** 問題が長くても解答欄の幅を固定し、語とふりがなをそれぞれ欄内に収める。 */
export function getMiniTestPromptSize(prompt: string, reading: string | undefined, key: boolean) {
  const {
    COLUMNS,
    WRITING_BOX_MM,
    READING_WIDTH_MM,
    GAP_MM,
    POINTS_WIDTH_MM,
    NUMBER_AND_POINTS_MM,
    KEY_READING_WIDTH_MM,
  } = MINI_TEST_LAYOUT;
  const labels = key ? ROW_LAYOUT.NUMBER_WIDTH_MM + POINTS_WIDTH_MM + GAP_MM : NUMBER_AND_POINTS_MM;
  const width =
    getQuestionColumnWidth(COLUMNS) -
    labels -
    GAP_MM * 2 -
    (reading ? WRITING_BOX_MM : key ? KEY_READING_WIDTH_MM : READING_WIDTH_MM);
  return getPromptFontSizes(width, prompt, reading, key ? 3.8 : 5.5);
}

function getPromptFontSizes(width: number, word: string, reading: string | undefined, max: number) {
  // 代替フォントの字幅と端数の丸めに備え、欄いっぱいになる語では1字につき1px空ける。
  const fit = (length: number, limit: number) => Math.min(limit, width / length - pxToMm(1));
  return {
    word: fit(word.length, max),
    reading: fit(reading?.length || 1, max * 0.6),
  };
}

export function getWritingPromptSize(cellSize: number, word: string, reading: string) {
  return getPromptFontSizes(cellSize * ROW_LAYOUT.WORD_WIDTH_RATIO, word, reading, cellSize * 0.55);
}

/** 例文写経で、文が何行に折り返されるか（1行のマス数 = 安全幅 ÷ マスサイズ）。 */
export function getSentenceLineCount(sentenceLength: number, cellSize: number): number {
  const columns = Math.max(1, Math.floor(A4.SAFE_CONTENT_WIDTH_MM / cellSize));
  return Math.max(1, Math.ceil(sentenceLength / columns));
}

/** 例文写経1問の高さ（mm）。 */
function getSentenceRowHeight(cellSize: number, practiceRows: number, lines = 1): number {
  const ratio =
    SENTENCE_LAYOUT.FURIGANA_PADDING_RATIO +
    lines * (SENTENCE_LAYOUT.EXAMPLE_ROW_RATIO + SENTENCE_LAYOUT.PRACTICE_ROW_RATIO * practiceRows);
  return cellSize * ratio + QUESTION_HEIGHT.sentence.EXTRA_MM;
}

/** 誤字直しの語欄の最小幅（mm）。 */
export function getConfusableWordColumnWidth(cellSize: number): number {
  return cellSize * CONFUSABLE_LAYOUT.WORD_RATIO * CONFUSABLE_LAYOUT.WORD_COLUMN_CHARS;
}

/** 筆順・画数クイズの表示寸法（mm）。 */
export function getStrokeQuizLayout(cellSize: number, hasHighlight: boolean) {
  return {
    labelSize: cellSize * STROKE_QUIZ_LAYOUT.LABEL_RATIO,
    boxSize: cellSize * STROKE_QUIZ_LAYOUT.ANSWER_BOX_RATIO,
    fallbackSize: cellSize * STROKE_QUIZ_LAYOUT.FALLBACK_CHAR_RATIO,
    cellGap: ROW_LAYOUT.CELL_GAP_MM * 2,
    groupGap: hasHighlight ? STROKE_QUIZ_LAYOUT.GROUP_GAP_MM : 0,
  };
}

/** 書き順ステップの図1つの大きさ(mm)。 */
export function getStrokeStepSize(cellSize: number): number {
  return cellSize * STROKE_STEPS_LAYOUT.STEP_RATIO;
}

/** 書き順ステップの図が何行に折り返されるか。 */
export function getStrokeStepLineCount(strokeCount: number, cellSize: number): number {
  const width =
    A4.SAFE_CONTENT_WIDTH_MM -
    ROW_LAYOUT.NUMBER_WIDTH_MM -
    STROKE_STEPS_LAYOUT.LABEL_WIDTH_MM -
    ROW_LAYOUT.GAP_MM * 2;
  const perLine = Math.max(1, fitCells(width, getStrokeStepSize(cellSize)));
  return Math.max(1, Math.ceil(strokeCount / perLine));
}

function getStrokeStepsRowHeight(cellSize: number, strokeCount: number): number {
  const lines = getStrokeStepLineCount(strokeCount, cellSize);
  // 折り返した行の間にだけすき間が入る（n 行ならすき間は n - 1 個）
  return (
    lines * getStrokeStepSize(cellSize) +
    (lines - 1) * ROW_LAYOUT.CELL_GAP_MM +
    STROKE_STEPS_LAYOUT.ROW_GAP_MM +
    cellSize +
    QUESTION_HEIGHT.strokeSteps.EXTRA_MM
  );
}

function getSentenceWritingRowHeight(cellSize: number, lines: number): number {
  const { RUBY_ROW_RATIO, BOX_RATIO, LINE_GAP_MM } = SENTENCE_WRITING_LAYOUT;
  return (
    lines * cellSize * (RUBY_ROW_RATIO + BOX_RATIO) +
    (lines - 1) * LINE_GAP_MM +
    QUESTION_HEIGHT.sentenceWriting.EXTRA_MM
  );
}

function getHomophoneRowHeight(cellSize: number, options: readonly HomophoneToken[][][]): number {
  return options.reduce(
    (sum, lines) => sum + getHomophoneOptionHeight(lines, cellSize),
    cellSize * QUESTION_HEIGHT.homophone.HEAD_RATIO,
  );
}

/**
 * モード別の1問の高さ(mm)（問題ごとに変わるモードは代表値）
 *
 * Chromium の印刷レイアウトで実測した値（問題間の余白を含む）。
 * 例文写経は文が1行に収まる場合、同音異字は選択肢3つ・各1行の場合の値を返す。
 * 実際の問題に合わせた高さは getQuestionHeight を使う。
 *
 * @param cellSize - マスサイズ (mm)
 * @param mode - プリントモード
 * @param options - モード固有のオプション（sentencePracticeRows等）
 * @returns 1問の高さ (mm)
 */
export function getRowHeight(cellSize: number, mode: PrintMode, options?: LayoutOptions): number {
  switch (mode) {
    case 'miniTest':
      return MINI_TEST_LAYOUT.ROW_HEIGHT_MM / MINI_TEST_LAYOUT.COLUMNS;
    case 'sentence':
      return getSentenceRowHeight(
        cellSize,
        options?.sentencePracticeRows ?? SENTENCE_LAYOUT.MIN_PRACTICE_ROWS,
      );
    case 'homophone':
      // 代表値: 選択肢3つ・各1行の場合
      return getHomophoneRowHeight(
        cellSize,
        Array.from({ length: QUESTION_HEIGHT.homophone.MAX_OPTIONS }, () => [[{ kind: 'blank' }]]),
      );
    case 'sentenceWriting':
      // 代表値: 文が1行に収まる場合
      return getSentenceWritingRowHeight(cellSize, 1);
    case 'strokeSteps':
      // 代表値: ステップ図が1行に収まる場合
      return getStrokeStepsRowHeight(cellSize, 1);
    case 'readingWriting':
      return (
        cellSize * QUESTION_HEIGHT.readingWriting.RATIO + QUESTION_HEIGHT.readingWriting.EXTRA_MM
      );
    case 'strokeCount':
      return cellSize * QUESTION_HEIGHT.strokeCount.RATIO + QUESTION_HEIGHT.strokeCount.EXTRA_MM;
    case 'strokeOrder':
      return (
        Math.max(cellSize, QUESTION_HEIGHT.strokeOrder.MIN_CONTENT_MM) +
        QUESTION_HEIGHT.strokeOrder.EXTRA_MM
      );
    case 'reading':
      return cellSize * QUESTION_HEIGHT.reading.RATIO + QUESTION_HEIGHT.reading.EXTRA_MM;
    case 'writing':
    case 'radical':
    case 'okurigana':
    case 'antonym':
    case 'confusable':
    case 'strokeQuiz':
      return cellSize * QUESTION_HEIGHT.singleRow.RATIO + QUESTION_HEIGHT.singleRow.EXTRA_MM;
    default: {
      const _exhaustive: never = mode;
      console.error(`未対応のモード: ${_exhaustive}`);
      return cellSize + QUESTION_HEIGHT.singleRow.EXTRA_MM;
    }
  }
}

/**
 * 実際の問題に合わせた1問の高さ(mm)。
 * 例文写経は文の折り返し行数、同音異字は選択肢の数と文脈の長さで高さが変わる。
 */
export function getQuestionHeight(
  question: Question,
  mode: PrintMode,
  cellSize: number,
  options?: LayoutOptions,
): number {
  const columnWidth = getQuestionColumnWidth(
    getQuestionColumnCount(mode, cellSize, options?.questionColumns),
  );
  if (mode === 'sentence') {
    const length = Array.from(getSentencePlainText(question.sentence ?? '')).length;
    return getSentenceRowHeight(
      cellSize,
      options?.sentencePracticeRows ?? SENTENCE_LAYOUT.MIN_PRACTICE_ROWS,
      getSentenceLineCount(length, cellSize),
    );
  }
  if (mode === 'sentenceWriting') {
    return getSentenceWritingRowHeight(
      cellSize,
      splitClozeLines(getSentenceWritingSegments(question), cellSize, columnWidth).length,
    );
  }
  if (mode === 'strokeSteps') {
    return getStrokeStepsRowHeight(cellSize, question.kanji.strokeCount);
  }
  if (mode === 'homophone' && question.homophoneQuestion) {
    return getHomophoneRowHeight(
      cellSize,
      question.homophoneQuestion.options.map((option) =>
        getHomophoneOptionLines(option, cellSize, columnWidth),
      ),
    );
  }
  return getRowHeight(cellSize, mode, options);
}

/** 1枚目の見出しで、タイトルが何行に折り返されるか。 */
export function getTitleLineCount(title: string): number {
  return Math.max(1, Math.ceil(Array.from(title).length / PAGE_LAYOUT.TITLE_CHARS_PER_LINE));
}

/**
 * 見出しの高さ(mm)。1枚目は名前・日付欄のある見出しで、長いタイトルは折り返す分を足す。
 */
export function getPageHeaderHeight(pageIndex: number, titleLines = 1): number {
  if (pageIndex > 0) return PAGE_LAYOUT.NEXT_HEADER_HEIGHT_MM;
  return (
    PAGE_LAYOUT.FIRST_HEADER_HEIGHT_MM +
    (Math.max(1, titleLines) - 1) * PAGE_LAYOUT.TITLE_LINE_HEIGHT_MM
  );
}

/** フッターの高さ(mm)。書き順モードはデータ出典の行が加わる。 */
export function getPageFooterHeight(mode?: PrintMode): number {
  return usesKanjiVG(mode)
    ? PAGE_LAYOUT.STROKE_ORDER_FOOTER_HEIGHT_MM
    : PAGE_LAYOUT.FOOTER_HEIGHT_MM;
}

/** ページで問題を並べられる高さ(mm)。 */
export function getPageContentHeight(pageIndex: number, titleLines = 1, mode?: PrintMode): number {
  return (
    A4.SAFE_CONTENT_HEIGHT_MM -
    getPageHeaderHeight(pageIndex, titleLines) -
    getPageFooterHeight(mode)
  );
}

/** 問題をページに詰めるための寸法（ページ数・各ページの高さ・1問の高さ）。 */
export interface PageLayout {
  pageCount: number;
  /** 1ページの列の数 */
  columns: QuestionColumnCount;
  /** 1列の高さ(mm) */
  capacity: (pageIndex: number) => number;
  heightOf: (question: Question) => number;
}

export function createPageLayout(
  mode: PrintMode,
  cellSize: number,
  pageCount: number,
  options?: LayoutOptions & { titleLines?: number },
): PageLayout {
  return {
    pageCount: Math.max(1, pageCount),
    columns: getQuestionColumnCount(mode, cellSize, options?.questionColumns),
    capacity: (pageIndex) => getPageContentHeight(pageIndex, options?.titleLines, mode),
    heightOf: (question) => getQuestionHeight(question, mode, cellSize, options),
  };
}

/**
 * 1ページあたりの問題数（代表値）を計算
 * @param cellSize - マスサイズ (mm)
 * @param mode - プリントモード
 * @param options - モード固有のオプション（sentencePracticeRows等）
 * @param pageIndex - 何枚目か（0始まり）。2枚目以降は見出しが小さいぶん多く入る
 * @returns 1ページに収まる問題数
 */
export function calculateRowsPerPage(
  cellSize: number,
  mode: PrintMode,
  options?: LayoutOptions & { titleLines?: number },
  pageIndex = 0,
): number {
  if (mode === 'miniTest') return MINI_TEST_PAGE_CAPACITY;
  const rowsPerColumn = Math.max(
    1,
    Math.floor(
      getPageContentHeight(pageIndex, options?.titleLines, mode) /
        getRowHeight(cellSize, mode, options),
    ),
  );
  return rowsPerColumn * getQuestionColumnCount(mode, cellSize, options?.questionColumns);
}

/** 問題ページと同じA4安全領域を使う解答一覧の最大行数。 */
export function calculateAnswerRowsPerPage(title: string): number {
  // 全角幅で保守的に見積もり、折り返し位置の差に1行分の余裕を持たせる。
  const titleColumns = Math.floor(
    A4.SAFE_CONTENT_WIDTH_MM / ANSWER_SHEET_LAYOUT.TITLE_FONT_SIZE_MM,
  );
  const titleLines = Math.ceil(Array.from(`解答 — ${title}`).length / titleColumns) + 1;
  const headerSpacing =
    ANSWER_SHEET_LAYOUT.HEADER_MARGIN_BOTTOM_MM +
    ANSWER_SHEET_LAYOUT.HEADER_PADDING_BOTTOM_MM +
    Math.ceil(pxToMm(ANSWER_SHEET_LAYOUT.HEADER_BORDER_WIDTH_PX)) +
    ANSWER_SHEET_LAYOUT.DESCRIPTION_LINE_HEIGHT_MM +
    ANSWER_SHEET_LAYOUT.DESCRIPTION_MARGIN_TOP_MM;
  const headerHeight = Math.max(
    A4.HEADER_HEIGHT_MM,
    titleLines * ANSWER_SHEET_LAYOUT.TITLE_LINE_HEIGHT_MM + headerSpacing,
  );
  const availableHeight =
    A4.SAFE_CONTENT_HEIGHT_MM -
    headerHeight -
    A4.FOOTER_HEIGHT_MM -
    ANSWER_SHEET_LAYOUT.TABLE_HEADER_HEIGHT_MM;
  return Math.max(1, Math.floor(availableHeight / ANSWER_SHEET_LAYOUT.ROW_HEIGHT_MM));
}

/**
 * 例文写経モードの練習行数の動的上限を計算
 * 「1枚目に1行の例文が最低 MIN_QUESTIONS_PER_PAGE 問収まる」制約と
 * 教育的疲労上限 EDU_MAX_PRACTICE_ROWS の小さい方を返す
 *
 * 計算式の導出:
 *   minQ × (cellSize × (0.3 + 1 + N) + EXTRA) ≤ availableHeight
 *   ⇔ N ≤ (availableHeight / minQ − EXTRA) / cellSize − 1.3
 *
 * @param cellSize - マスサイズ (mm)
 * @returns 練習行数の上限 (≧ MIN_PRACTICE_ROWS)
 */
export function calculateMaxSentencePracticeRows(cellSize: number): number {
  const availableHeight = getPageContentHeight(0);
  const baseRatio = SENTENCE_LAYOUT.FURIGANA_PADDING_RATIO + SENTENCE_LAYOUT.EXAMPLE_ROW_RATIO;
  const heightForOne =
    availableHeight / SENTENCE_LAYOUT.MIN_QUESTIONS_PER_PAGE - QUESTION_HEIGHT.sentence.EXTRA_MM;
  const maxByLayout = Math.floor(
    (heightForOne / cellSize - baseRatio) / SENTENCE_LAYOUT.PRACTICE_ROW_RATIO,
  );
  return Math.max(
    SENTENCE_LAYOUT.MIN_PRACTICE_ROWS,
    Math.min(SENTENCE_LAYOUT.EDU_MAX_PRACTICE_ROWS, maxByLayout),
  );
}

/**
 * 最大練習マス数を計算（A4に収まる最大値）
 * @param cellSize - マスサイズ (mm)
 * @returns 最大練習マス数
 */
export function calculateMaxPracticeColumns(cellSize: number): number {
  // お手本1マスを引いた残りの幅で計算
  return Math.max(PRACTICE_COLUMNS.MIN, Math.floor(WRITING_MODE_SAFE_WIDTH_MM / cellSize) - 1);
}

/**
 * おすすめ練習マス数を計算
 * 最大値の70%程度で、適度な余白を確保
 * @param cellSize - マスサイズ (mm)
 * @returns おすすめ練習マス数
 */
export function calculateRecommendedPracticeColumns(cellSize: number): number {
  const max = calculateMaxPracticeColumns(cellSize);
  return Math.max(PRACTICE_COLUMNS.MIN, Math.min(8, Math.floor(max * 0.7)));
}

/**
 * 例文写経モードでの1行あたりの文字数を計算
 * @param cellSize - マスサイズ (mm)
 * @returns 1行に収まる文字数
 */
export function calculateColumnsPerRow(cellSize: number): number {
  return Math.floor(WRITING_MODE_SAFE_WIDTH_MM / cellSize);
}

/**
 * 安全な練習マス数を計算（はみ出し防止）
 * @param cellSize - マスサイズ (mm)
 * @param requestedColumns - 要求されたマス数
 * @returns はみ出さない範囲で調整されたマス数
 */
export function calculateSafePracticeCount(cellSize: number, requestedColumns: number): number {
  const maxCells = Math.floor(WRITING_MODE_SAFE_WIDTH_MM / cellSize) - 2; // -2 for example + spacing
  return Math.min(requestedColumns, maxCells);
}

/** 送りがなは文字数から答えが判明しないよう、全問に最長の3字分を用意する。 */
export function getOkuriganaLayout(cellSize: number, readingLength: number) {
  const readingWidth = cellSize * 1.8;
  const readingSize = Math.min(cellSize * 0.4, readingWidth / readingLength);
  return { readingWidth, readingSize, boxSize: cellSize, count: 3 };
}

/** 幅 availableWidth に、すき間をあけて並べられるマスの数。 */
function fitCells(availableWidth: number, cellSize: number): number {
  return Math.floor(
    (availableWidth + ROW_LAYOUT.CELL_GAP_MM) / (cellSize + ROW_LAYOUT.CELL_GAP_MM),
  );
}

/**
 * 練習マスを横に並べるモードで、1行に収まる練習マスの最大数。
 * 番号・語の欄・お手本マス・情報欄など、行の固定部分の実際の幅を差し引いて計算する。
 * @param mode - プリントモード（writing / readingWriting / strokeOrder / strokeSteps / antonym）
 * @param cellSize - マスサイズ (mm)
 * @returns 練習マスの最大数（1以上）
 */
export function calculateModeMaxPracticeCount(mode: PrintMode, cellSize: number): number {
  const width = A4.SAFE_CONTENT_WIDTH_MM;
  const { NUMBER_WIDTH_MM, GAP_MM, WORD_WIDTH_RATIO, INDENT_MM } = ROW_LAYOUT;
  const wordWidth = cellSize * WORD_WIDTH_RATIO;
  switch (mode) {
    case 'writing':
      // 番号 + 語 + （お手本1マス + 練習マス）
      return Math.max(1, fitCells(width - NUMBER_WIDTH_MM - wordWidth - GAP_MM * 2, cellSize) - 1);
    case 'readingWriting':
      // 2段目: 字下げ + 番号幅の空き + 語 + （お手本1マス + 練習マス）
      return Math.max(
        1,
        fitCells(width - INDENT_MM - NUMBER_WIDTH_MM - wordWidth - GAP_MM * 2, cellSize) - 1,
      );
    case 'strokeSteps':
      // 2段目: 番号幅の空き + なぞり書き + 練習マス
      return Math.max(1, fitCells(width - NUMBER_WIDTH_MM - GAP_MM, cellSize));
    case 'strokeOrder':
      // 番号 + 書き順お手本 + 情報欄 + 練習マス
      return Math.max(
        1,
        fitCells(
          width - NUMBER_WIDTH_MM - cellSize - STROKE_ORDER_LAYOUT.INFO_WIDTH_MM - GAP_MM * 3,
          cellSize,
        ),
      );
    case 'antonym':
      // 番号 + 【対義語】 + 出題のマス + 記号 + 答えのマス + 練習マス
      return Math.max(
        1,
        fitCells(
          width -
            NUMBER_WIDTH_MM -
            cellSize * (ANTONYM_LAYOUT.LABEL_WIDTH_RATIO + 1 + ANTONYM_LAYOUT.SYMBOL_RATIO + 1) -
            GAP_MM * 5,
          cellSize,
        ),
      );
    default:
      return Math.max(1, calculateSafePracticeCount(cellSize, Number.POSITIVE_INFINITY));
  }
}

/**
 * 設定として保存できる練習マス数の上限（練習マスを使うどのモードでも1行に収まる最大値）。
 * 実際に印刷する数は calculateModePracticeCount でモードごとにさらに丸める。
 */
export function calculateStoredPracticeColumnsLimit(cellSize: number): number {
  return Math.max(
    calculateMaxPracticeColumns(cellSize),
    ...(['writing', 'readingWriting', 'strokeOrder', 'strokeSteps'] as const).map((mode) =>
      calculateModeMaxPracticeCount(mode, cellSize),
    ),
  );
}

/**
 * 要求された練習マス数を、モードごとに1行へ収まる数に丸める。
 */
export function calculateModePracticeCount(
  mode: PrintMode,
  cellSize: number,
  requestedColumns: number,
): number {
  return Math.max(1, Math.min(requestedColumns, calculateModeMaxPracticeCount(mode, cellSize)));
}
