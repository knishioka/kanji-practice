// 学年（小1〜小6）
export type Grade = 1 | 2 | 3 | 4 | 5 | 6;

// 除外漢字マップ（学年ごと）
export type ExcludedKanjiMap = {
  [key in Grade]?: string[];
};

// 重点漢字マップ（空の学年は全漢字を出題対象にする）
export type FocusKanjiMap = Partial<Record<Grade, string[]>>;

// 漢字データ
export interface Kanji {
  char: string;
  grade: Grade;
  readings: { on: string[]; kun: string[] };
  strokeCount: number;
  examples: { word: string; reading: string }[];
  sentences: string[];
  // 漢検対策用の追加データ（Phase 2以降で使用）
  radical?: {
    char: string;
    name: string;
    position?: 'left' | 'right' | 'top' | 'bottom' | 'enclosing' | 'other';
  };
  okuriganaExamples?: {
    stem: string;
    okurigana: string;
    word: string;
    reading: string;
  }[];
  antonyms?: string[];
  synonyms?: string[];
}

// プリント種類
export type PrintMode =
  | 'reading'
  | 'writing'
  | 'sentence'
  | 'strokeCount'
  | 'homophone'
  | 'radical'
  | 'okurigana'
  | 'antonym'
  | 'strokeOrder'
  | 'strokeSteps'
  | 'sentenceWriting'
  | 'confusable'
  | 'strokeQuiz'
  | 'readingWriting'
  | 'miniTest';

// グリッド種類
export type GridStyle = 'cross' | 'dots' | 'none';

export type ReviewRatio = 10 | 20 | 30;

// 問題を左右に並べる列の数
export type QuestionColumnCount = 1 | 2;

// 設定
export interface Settings {
  grade: Grade;
  mode: PrintMode;
  pageCount: number;
  random: boolean;
  reviewEnabled: boolean;
  reviewRatio: ReviewRatio;
  gridStyle: GridStyle;
  cellSize: number;
  practiceColumns: number;
  // 例文写経モードの練習行数（同じ例文を縦に何回写すか）
  sentencePracticeRows: number;
  // 問題を並べる列の数（2列に対応するモードだけで使う）
  questionColumns: QuestionColumnCount;
  writingDirection: 'horizontal' | 'vertical';
  showHint: boolean;
  showAnswerSheet: boolean;
  title: string;
  showNameField: boolean;
  showDateField: boolean;
  nameLabel: string;
  dateLabel: string;
}

// 印刷/PDF保存時の設定スナップショット
export type PracticeSettingsSnapshot = Settings;

// 端末内に保存する練習履歴
export interface PracticeHistoryEntry {
  id: string;
  executedAt: string;
  grade: Grade;
  mode: PrintMode;
  pageCount: number;
  questionCount: number;
  kanjiChars: string[];
  settings: PracticeSettingsSnapshot;
  /** 紙で答え合わせした結果を記録した日（YYYY-MM-DD）。未記録なら undefined */
  resultRecordedOn?: string;
  /** 答え合わせで×が付いた字 */
  missedChars?: string[];
}

/** 日をあけた復習の予定（漢字1字ぶん） */
export interface SpacedReviewItem {
  grade: Grade;
  char: string;
  /** 何段目の間隔か（0: 翌日, 1: 3日後, …） */
  step: number;
  /** 次に復習する日（YYYY-MM-DD） */
  dueOn: string;
}

/** `${学年}:${漢字}` → 復習の予定 */
export type SpacedReviewSchedule = Record<string, SpacedReviewItem>;

// 問題
export interface Question {
  kanji: Kanji;
  reading: string;
  /** 何枚目のページに印刷するか（0始まり）。生成時に高さで詰めて決める。 */
  page?: number;
  example?: { word: string; reading: string };
  sentence?: string;
  // 漢検対策用
  miniTest?: {
    section: 'reading' | 'writing';
    points: number;
  };
  homophoneQuestion?: {
    reading: string;
    options: { kanji: string; context: string }[];
  };
  radicalQuestion?: {
    targetKanji: string;
    answerRadical: string;
    answerRadicalName: string;
  };
  okuriganaQuestion?: {
    stem: string;
    answer: string;
    fullWord: string;
    hint?: string;
  };
  antonymQuestion?: {
    type: 'antonym' | 'synonym';
    sourceKanji: string;
    answerKanji: string;
  };
  /** 筆順・画数クイズ: 太く示した画が何画目か（1始まり）と総画数を答える */
  strokeQuiz?: {
    strokeNumber: number;
    strokes?: string[];
  };
  /** 誤字直し: まちがった字を1つ含む語を見せ、誤りの字と正しい字を書かせる */
  confusableQuestion?: {
    wrongWord: string;
    wrongKanji: string;
    answerKanji: string;
    reading: string;
  };
}
