import { pxToMm } from '../utils/units';

/**
 * A4印刷に関する定数
 * 全てのレイアウト計算で使用される中央管理された値
 */

// A4用紙サイズ (mm)
export const A4 = {
  WIDTH_MM: 210,
  HEIGHT_MM: 297,
  MARGIN_MM: 15,
  // 安全印刷領域 (マージンを除いた領域)
  SAFE_CONTENT_WIDTH_MM: 180, // 210 - 15*2
  SAFE_CONTENT_HEIGHT_MM: 267, // 297 - 15*2
  // ヘッダー・フッター（解答ページの計算用。問題ページは PAGE_LAYOUT を使う）
  HEADER_HEIGHT_MM: 25,
  FOOTER_HEIGHT_MM: 10,
} as const;

// セルサイズ設定 (mm)
export const CELL_SIZE = {
  MIN: 12,
  MAX: 25,
  DEFAULT: 15,
} as const;

// 練習マス設定
export const PRACTICE_COLUMNS = {
  MIN: 3,
  // 最大値は動的に計算 (calculateMaxPracticeColumns参照)
} as const;

// 書き練習モードでの安全なコンテンツ幅
// お手本1マス + 間隔を考慮した値
export const WRITING_MODE_SAFE_WIDTH_MM = 175;

// 問題は1列（縦書きは1段）最大13問。横置きでは解答一覧も左右に分ける。
export const MINI_TEST_LAYOUT = {
  VERTICAL_COLUMNS: 13,
  VERTICAL_HEIGHT_MM: 62,
  VERTICAL_READING_PROMPT_MM: 38,
  VERTICAL_READING_BOX_WIDTH_MM: 15,
  VERTICAL_READING_BOX_HEIGHT_MM: 80,
  VERTICAL_KEY_READING_WIDTH_MM: 23,
  VERTICAL_LABEL_HEIGHT_MM: 6,
  VERTICAL_WORD_MM: 6,
  VERTICAL_RUBY_MM: 3.5,
  VERTICAL_BAND_GAP_MM: 3,
  COLUMNS: 2,
  ROW_HEIGHT_MM: 16,
  KEY_ROW_HEIGHT_MM: 8,
  WRITING_BOX_MM: 15,
  READING_WIDTH_MM: 50,
  READING_HEIGHT_MM: 12,
  NUMBER_AND_POINTS_MM: 10,
  KEY_READING_WIDTH_MM: 36,
  GAP_MM: 1.5,
  POINTS_WIDTH_MM: 8,
} as const;

// 縦書きは段ごとに右から左へ詰める。長い見出しでも全ページ同じ位置で折り返す。
export const VERTICAL_LAYOUT = {
  MAX_TITLE_LINES: 2,
  SAFETY_MM: 2,
  COLUMN_GAP_MM: 3,
  PROMPT_LENGTH_RATIO: 2.8,
  WRITING_PROMPT_RATIO: 2.4,
  WRITING_PROMPT_MIN_MM: 33,
  WRITING_PROMPT_MAX_MM: 50,
  CLOZE_TEXT_RATIO: 0.48, // 本文の上下に空欄の枠線とのすき間を残す
  WORD_RATIO: 0.55,
  RUBY_RATIO: 0.3,
  READING_LINE_MM: 55,
  READING_LINE_WIDTH_MM: 15,
  OPTION_LABEL_MM: 6,
  ORDER_INFO_HEIGHT_MM: 42,
  LABEL_MAX_MM: 5,
  QUIZ_LABEL_MAX_MM: 4.5,
} as const;

export const OKURIGANA_CELLS = 3;

// 解答一覧は折り返し用の行高と表見出しの領域を確保する。
export const ANSWER_SHEET_LAYOUT = {
  ROW_HEIGHT_MM: 16,
  TABLE_HEADER_HEIGHT_MM: 8,
  TITLE_FONT_SIZE_MM: 5,
  TITLE_LINE_HEIGHT_MM: 7.5,
  HEADER_MARGIN_BOTTOM_MM: 4,
  HEADER_PADDING_BOTTOM_MM: 3,
  HEADER_BORDER_WIDTH_PX: 1,
  DESCRIPTION_FONT_SIZE_MM: 3.5,
  DESCRIPTION_LINE_HEIGHT_MM: 5,
  DESCRIPTION_MARGIN_TOP_MM: 1,
} as const;

// 例文写経モードのレイアウト定数
// 1問の高さ式: cellSize × (FURIGANA_PADDING_RATIO + 行数 × (EXAMPLE_ROW_RATIO + PRACTICE_ROW_RATIO × N)) + QUESTION_HEIGHT.sentence.EXTRA_MM
export const SENTENCE_LAYOUT = {
  FURIGANA_PADDING_RATIO: 0.3, // ふりがなパディング（cellSize比）
  EXAMPLE_ROW_RATIO: 1.0, // お手本行の高さ係数
  PRACTICE_ROW_RATIO: 1.0, // 練習1行あたりの高さ係数
  DEFAULT_PRACTICE_ROWS: 2, // デフォルト練習行数（写経の最小有効反復）
  MIN_PRACTICE_ROWS: 1,
  EDU_MAX_PRACTICE_ROWS: 3, // 教育的負荷上限（同一例文の連続書写疲労を抑制）
  MIN_QUESTIONS_PER_PAGE: 2, // A4 1ページに最低限収める問題数
} as const;

// 1行に「番号・語・お手本・練習マス」を横に並べるモード（書き取り・読み書き・書き順）の寸法 (mm)。
// 練習マス数はこの値から計算するため、コンポーネント側も同じ値で描画する。
export const ROW_LAYOUT = {
  NUMBER_WIDTH_MM: 6, // 問題番号の幅
  GAP_MM: 3, // 要素間のすき間
  CELL_GAP_MM: 0.5, // 練習マス同士のすき間
  WORD_WIDTH_RATIO: 2.5, // 書き取りの語の欄（マスサイズ比）
  INDENT_MM: 5, // 読み書きモード2段目の字下げ
} as const;

// 対義語・類義語モード: 番号・【対義語】・出題のマス・記号・答えのマス・練習マスを横に並べる
export const ANTONYM_LAYOUT = {
  LABEL_FONT_RATIO: 0.35, // 【対義語】の文字の大きさ（マスサイズ比）
  LABEL_WIDTH_RATIO: 1.75, // 【対義語】の欄の幅（5文字分）
  SYMBOL_RATIO: 0.5, // ⇔・≒ の大きさと欄の幅
} as const;

// 書き順モードの情報欄（画数・音訓・例語）。幅と文字サイズを固定し、はみ出しを防ぐ。
export const STROKE_ORDER_LAYOUT = {
  INFO_WIDTH_MM: 28,
  INFO_FONT_SIZE_MM: 3.2,
  INFO_LINE_HEIGHT: 1.35,
  TRACING_CELLS: 2, // 練習マスの先頭で薄い字をなぞるマス数
} as const;

// 問題を左右2列に並べるときの寸法。1列の幅は (180 - 8) / 2 = 86mm
export const QUESTION_COLUMNS = {
  DEFAULT: 2,
  GAP_MM: 8, // 列の間（中央に縦線を引く）
  // 2列にできるモードと、2列にする最大のマスサイズ (mm)。
  // 文の書き取りは 23mm 以上だと1行が5〜6文字になり、折り返しが増えて問題数も増えない
  MAX_CELL_SIZE: { reading: 25, homophone: 25, sentenceWriting: 22 },
} as const;

// 問題ページの縦方向の寸法 (mm)。見出し・フッターの CSS（px）から計算し、印刷レイアウトの実測と一致する。
// 切り上げると、その分だけもう1問入るはずの余白が残る。CSS を変えたらここも合わせる。
// 1枚目は名前・日付欄のある大きな見出し、2枚目以降は1行の見出しになる。
export const PAGE_LAYOUT = {
  FIRST_HEADER_HEIGHT_MM: pxToMm(81), // タイトル28 + 説明4+20 + 下線まで12 + 下線1 + 余白16
  NEXT_HEADER_HEIGHT_MM: pxToMm(32), // 1行20 + 余白12
  FOOTER_HEIGHT_MM: pxToMm(24), // 余白8 + 1行16
  STROKE_ORDER_FOOTER_HEIGHT_MM: pxToMm(40), // 書き順はデータ出典（KanjiVG）の行が加わる（余白4 + 1行12）
  TITLE_CHARS_PER_LINE: 26, // 見出しのタイトル1行に入る全角文字数（名前欄の幅を除く）
  TITLE_LINE_HEIGHT_MM: pxToMm(28),
} as const;

// 1問の高さ (mm) = マスサイズ c × RATIO + EXTRA_MM（問題間の余白を含む）
// EXTRA_MM は各コンポーネントの余白（px）の合計。切り上げず、印刷レイアウトの実測と一致させる
export const QUESTION_HEIGHT = {
  reading: { RATIO: 1, EXTRA_MM: pxToMm(8) },
  singleRow: { RATIO: 1, EXTRA_MM: pxToMm(12) }, // writing / radical / okurigana / antonym
  strokeOrder: { RATIO: 1, EXTRA_MM: pxToMm(12), MIN_CONTENT_MM: 14.8 }, // 情報欄3行の高さ（コンポーネントで確保する）
  strokeCount: { RATIO: 1.36, EXTRA_MM: pxToMm(12) }, // マス1 + ふりがな0.3×1.2
  readingWriting: { RATIO: 2, EXTRA_MM: pxToMm(14) }, // 段の間4 + 書きの行の下4 + 問題間6
  // 書き順ステップ: ステップ図の行数 × 図 + (行数 - 1) × すき間 + 段の間 + マス c + EXTRA_MM
  strokeSteps: { EXTRA_MM: pxToMm(12) },
  // 文の書き取り: 行数 × c × (ふりがなの段 + 空欄のマス) + 行間 + EXTRA_MM
  sentenceWriting: { EXTRA_MM: pxToMm(12) },
  // 例文写経: c × (ふりがな 0.3 + 行数 × (お手本1 + 練習N)) + EXTRA_MM
  sentence: { EXTRA_MM: pxToMm(36) }, // 番号20 + 余白4 + お手本の下4 + 問題間8
  // 同音異字: c × HEAD_RATIO（見出し + 余白）+ 選択肢ごとに (行数 × c × LINE_RATIO + 空欄のある行 × 下線 + c × OPTION_GAP_RATIO)
  // 見出し: 文字0.55×1.5 + 内側の余白0.2 + 下の余白0.15 + 問題間0.3 - 最後の選択肢の余白0.08（相殺）
  homophone: { HEAD_RATIO: 1.395, MAX_OPTIONS: 3 },
} as const;

// 同音異字の見出し（番号 + 【よみ】）と選択肢（番号 + 文脈。文脈の中の漢字は空欄にする）
export const HOMOPHONE_LAYOUT = {
  HEAD_FONT_RATIO: 0.55, // 見出しの文字の大きさ（列に入らない長いよみは縮める）
  HEAD_LINE_RATIO: 0.825, // 見出しの行の高さ（文字0.55 × 行の高さ1.5）
  HEAD_PADDING_X_RATIO: 0.15, // 見出しの左右の内側の余白
  HEAD_NUMBER_RATIO: 0.8, // 2けたの問題番号に見込む幅
  HEAD_GAP_RATIO: 2 / 15, // 問題番号と見出しの間
  FONT_RATIO: 0.45, // 文脈の文字の大きさ（マスサイズ比）
  LINE_RATIO: 0.675, // 1行の高さ（文字0.45 × 行の高さ1.5）
  OPTION_GAP_RATIO: 0.08, // 選択肢の間
  MARGIN_LEFT_RATIO: 0.5, // 選択肢の字下げ
  LABEL_RATIO: 0.4, // 「1)」の欄の幅
  LABEL_GAP_RATIO: 0.1, // 「1)」と文脈の間
  BLANK_RATIO: 0.8, // 空欄の幅
  BLANK_MARGIN_MM: pxToMm(2), // 空欄の左右の余白
  BLANK_BORDER_MM: pxToMm(2), // 空欄の下線
} as const;

// 書き順ステップモード: 1段目に「1画目まで→2画目まで…」の小さな図、2段目になぞり書きと練習マス
export const STROKE_STEPS_LAYOUT = {
  STEP_RATIO: 0.6, // ステップ図1つの大きさ（マスサイズ比）
  LABEL_WIDTH_MM: 10, // 「12画」の欄
  ROW_GAP_MM: 1.5, // 1段目と2段目の間
  TRACING_CELLS: 2, // 2段目の先頭で薄い字をなぞるマス数
} as const;

// 文の書き取りモード: 文の中の「よみ」を漢字で書く（漢検の書き取り形式）
// 各文字・語を「上にふりがな、下に本文」の列として並べ、列の幅から折り返しを計算する
export const SENTENCE_WRITING_LAYOUT = {
  TEXT_RATIO: 0.55, // 本文の文字の大きさ（マスサイズ比）
  RUBY_RATIO: 0.3, // ふりがな・空欄の読みの文字の大きさ
  RUBY_ROW_RATIO: 0.4, // ふりがなの段の高さ
  BOX_RATIO: 0.9, // 空欄のマスの大きさ
  BOX_GAP_MM: 0.5,
  LINE_GAP_MM: 1.5, // 折り返した行の間
} as const;

// 誤字直しモード: まちがいを含む語（上によみ）→ まちがった字の□ → 正しい字の□
export const CONFUSABLE_LAYOUT = {
  WORD_RATIO: 0.6, // 語の文字の大きさ（マスサイズ比）
  RUBY_RATIO: 0.25, // よみの文字の大きさ
  WORD_COLUMN_CHARS: 6, // 語の欄の幅（文字数）。答えの□の位置をそろえる
  ARROW_RATIO: 0.45,
  RUBY_GAP_RATIO: 0.05, // よみと語の間
} as const;

// 筆順・画数クイズ: 字を薄く、問う1画だけを黒の太線で示す → 「□画目」「総画数 □画」
export const STROKE_QUIZ_LAYOUT = {
  LABEL_RATIO: 0.32, // 「なん画目？」などの文字の大きさ（マスサイズ比）
  ANSWER_BOX_RATIO: 0.8, // 数字を書く□
  GROUP_GAP_MM: 6, // 「□画目」と「総画数 □画」の間
  FALLBACK_CHAR_RATIO: 0.7, // 書き順データがないときに出す字の大きさ
} as const;
