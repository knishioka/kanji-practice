import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CELL_SIZE, QUESTION_COLUMNS, SENTENCE_LAYOUT } from '../constants/print';
import type {
  ExcludedKanjiMap,
  FocusKanjiMap,
  Grade,
  PracticeHistoryEntry,
  Question,
  Settings,
  SpacedReviewSchedule,
} from '../types';
import {
  calculateMaxSentencePracticeRows,
  calculateRecommendedPracticeColumns,
  calculateRowsPerPage,
  calculateStoredPracticeColumnsLimit,
} from '../utils/layout';
import { MAX_PRACTICE_HISTORY } from '../utils/practiceHistory';
import { recordReviewResult, toDateKey } from '../utils/spacedReview';

export { MAX_PRACTICE_HISTORY } from '../utils/practiceHistory';

export interface Store {
  settings: Settings;
  questions: Question[];
  excludedKanji: ExcludedKanjiMap;
  focusKanji: FocusKanjiMap;
  setFocusKanji: (grade: Grade, chars: string[]) => void;
  clearFocusKanji: (grade: Grade) => void;
  /** 問題再生成トリガー（インクリメントで再生成を要求） */
  generationCounter: number;
  practiceHistory: PracticeHistoryEntry[];
  /** 日をあけた復習の予定（×が付いた字） */
  reviewSchedule: SpacedReviewSchedule;
  /** 紙で答え合わせした結果（×が付いた字）を記録し、復習の予定を更新する */
  recordPracticeResult: (entryId: string, missedChars: string[], today?: string) => void;
  setSettings: (s: Partial<Settings>) => void;
  setQuestions: (q: Question[]) => void;
  /** 問題再生成をトリガー（ランダム問題の再生成等） */
  regenerate: () => void;
  resetSettings: () => void;
  setExcludedKanji: (grade: Grade, chars: string[]) => void;
  toggleExcludedKanji: (grade: Grade, char: string) => void;
  clearExcludedKanji: (grade: Grade) => void;
  addPracticeHistory: (questionCount: number, kanjiChars?: string[], settings?: Settings) => void;
  clearPracticeHistory: () => void;
  restorePracticeHistory: (entry: PracticeHistoryEntry) => void;
}

/**
 * sentencePracticeRows を「教育的下限〜A4制約に応じた動的上限」の範囲にクランプする
 */
function clampSentencePracticeRows(rows: number, cellSize: number): number {
  return Math.max(
    SENTENCE_LAYOUT.MIN_PRACTICE_ROWS,
    Math.min(rows, calculateMaxSentencePracticeRows(cellSize)),
  );
}

// デフォルト設定（おすすめ値）
const defaultSettings: Settings = {
  grade: 1,
  mode: 'writing',
  pageCount: 1,
  random: true,
  reviewEnabled: false,
  reviewRatio: 20,
  gridStyle: 'cross',
  cellSize: CELL_SIZE.DEFAULT,
  practiceColumns: calculateRecommendedPracticeColumns(CELL_SIZE.DEFAULT),
  sentencePracticeRows: SENTENCE_LAYOUT.DEFAULT_PRACTICE_ROWS,
  questionColumns: QUESTION_COLUMNS.DEFAULT,
  writingDirection: 'horizontal',
  showHint: false,
  showAnswerSheet: false,
  title: '漢字練習プリント',
  showNameField: true,
  showDateField: true,
  nameLabel: 'なまえ',
  dateLabel: 'ひづけ',
};

function createPracticeHistoryEntry(
  settings: Settings,
  questionCount: number,
  kanjiChars: string[],
): PracticeHistoryEntry {
  const executedAt = new Date().toISOString();
  return {
    id: `${executedAt}-${Math.random().toString(36).slice(2)}`,
    executedAt,
    grade: settings.grade,
    mode: settings.mode,
    pageCount:
      settings.mode === 'miniTest'
        ? Math.ceil(questionCount / calculateRowsPerPage(settings.cellSize, settings.mode))
        : settings.pageCount,
    questionCount,
    kanjiChars: [...new Set(kanjiChars)],
    settings: { ...settings },
  };
}

function applyHeaderDefaults(settings: Record<string, unknown>): void {
  if (!('showNameField' in settings)) {
    settings['showNameField'] = defaultSettings.showNameField;
  }
  if (!('showDateField' in settings)) {
    settings['showDateField'] = defaultSettings.showDateField;
  }
  if (!('nameLabel' in settings)) {
    settings['nameLabel'] = defaultSettings.nameLabel;
  }
  if (!('dateLabel' in settings)) {
    settings['dateLabel'] = defaultSettings.dateLabel;
  }
}

export const useStore = create<Store>()(
  persist(
    (set) => ({
      settings: defaultSettings,
      questions: [],
      excludedKanji: {},
      focusKanji: {},
      setFocusKanji: (grade, chars) =>
        set((state) => ({ focusKanji: { ...state.focusKanji, [grade]: [...new Set(chars)] } })),
      clearFocusKanji: (grade) =>
        set((state) => ({ focusKanji: { ...state.focusKanji, [grade]: [] } })),
      generationCounter: 0,
      practiceHistory: [],
      regenerate: () => set((state) => ({ generationCounter: state.generationCounter + 1 })),
      setSettings: (s) =>
        set((state) => {
          const newSettings = { ...state.settings, ...s };

          // cellSizeが変更された場合、practiceColumnsを自動調整
          if (s.cellSize !== undefined) {
            const maxColumns = calculateStoredPracticeColumnsLimit(s.cellSize);
            if (newSettings.practiceColumns > maxColumns) {
              newSettings.practiceColumns = maxColumns;
            }
          }

          // practiceColumnsが最大値を超えないように制限
          if (s.practiceColumns !== undefined) {
            const maxColumns = calculateStoredPracticeColumnsLimit(newSettings.cellSize);
            newSettings.practiceColumns = Math.min(s.practiceColumns, maxColumns);
          }

          // sentencePracticeRows を動的上限・下限にクランプ
          // cellSize と sentencePracticeRows のどちらの変更でも一貫した処理
          if (s.cellSize !== undefined || s.sentencePracticeRows !== undefined) {
            newSettings.sentencePracticeRows = clampSentencePracticeRows(
              newSettings.sentencePracticeRows,
              newSettings.cellSize,
            );
          }

          return { settings: newSettings };
        }),
      setQuestions: (questions) => set({ questions }),
      resetSettings: () => set({ settings: defaultSettings }),
      setExcludedKanji: (grade, chars) =>
        set((state) => ({
          excludedKanji: { ...state.excludedKanji, [grade]: chars },
        })),
      toggleExcludedKanji: (grade, char) =>
        set((state) => {
          const current = state.excludedKanji[grade] || [];
          const newChars = current.includes(char)
            ? current.filter((c) => c !== char)
            : [...current, char];
          return {
            excludedKanji: { ...state.excludedKanji, [grade]: newChars },
          };
        }),
      clearExcludedKanji: (grade) =>
        set((state) => ({
          excludedKanji: { ...state.excludedKanji, [grade]: [] },
        })),
      addPracticeHistory: (questionCount, kanjiChars = [], settings) =>
        set((state) => ({
          practiceHistory: [
            createPracticeHistoryEntry(settings ?? state.settings, questionCount, kanjiChars),
            ...state.practiceHistory,
          ].slice(0, MAX_PRACTICE_HISTORY),
        })),
      clearPracticeHistory: () => set({ practiceHistory: [] }),
      reviewSchedule: {},
      recordPracticeResult: (entryId, missedChars, today = toDateKey(new Date())) =>
        set((state) => {
          const entry = state.practiceHistory.find((item) => item.id === entryId);
          if (!entry || entry.resultRecordedOn) return {};
          const missed = [...new Set(missedChars)].filter((char) =>
            entry.kanjiChars.includes(char),
          );
          return {
            reviewSchedule: recordReviewResult(
              state.reviewSchedule,
              entry.grade,
              entry.kanjiChars,
              missed,
              today,
            ),
            practiceHistory: state.practiceHistory.map((item) =>
              item.id === entryId
                ? { ...item, resultRecordedOn: today, missedChars: missed }
                : item,
            ),
          };
        }),
      restorePracticeHistory: (entry) =>
        set((state) => ({
          settings: {
            ...entry.settings,
            showAnswerSheet: entry.settings.showAnswerSheet ?? false,
            reviewEnabled: entry.settings.reviewEnabled ?? false,
            reviewRatio: entry.settings.reviewRatio ?? 20,
            // 列の設定がない履歴は、1列で印刷したもの
            questionColumns: entry.settings.questionColumns ?? 1,
            writingDirection: entry.settings.writingDirection ?? 'horizontal',
          },
          generationCounter: state.generationCounter + 1,
        })),
    }),
    {
      name: 'kanji-practice-settings',
      // 古いデータ形式からのマイグレーション
      migrate: (persistedState: unknown) => {
        const state = persistedState as {
          settings?: Record<string, unknown>;
          excludedKanji?: ExcludedKanjiMap;
          focusKanji?: FocusKanjiMap;
          practiceHistory?: PracticeHistoryEntry[];
          reviewSchedule?: SpacedReviewSchedule;
        };
        if (state?.settings) {
          // grades (配列) から grade (単一) へのマイグレーション
          if ('grades' in state.settings && !('grade' in state.settings)) {
            const grades = state.settings.grades as number[];
            state.settings.grade = grades?.[0] || 1;
            delete state.settings.grades;
          }
          // count から pageCount へのマイグレーション
          if ('count' in state.settings && !('pageCount' in state.settings)) {
            state.settings.pageCount = 1;
            delete state.settings.count;
          }
          // v2 → v3: 例文写経の練習行数を新規追加（既存ユーザーはデフォルト2に）
          if (!('sentencePracticeRows' in state.settings)) {
            state.settings.sentencePracticeRows = SENTENCE_LAYOUT.DEFAULT_PRACTICE_ROWS;
          }
          // v3 → v4: 1ページ目ヘッダーの表示切替とラベルを追加
          applyHeaderDefaults(state.settings);
          // v6 → v7: 既存プリントには解答ページを追加しない
          if (!('showAnswerSheet' in state.settings)) {
            state.settings.showAnswerSheet = false;
          }
          // v7 → v8: 復習は明示的に有効にした場合のみ混ぜる
          state.settings.reviewEnabled ??= false;
          state.settings.reviewRatio ??= 20;
          // v9 → v10: 対応モードは2列を初期値にする
          state.settings.questionColumns ??= QUESTION_COLUMNS.DEFAULT;
          // v10 → v11: 既存のプリントは横書き
          state.settings.writingDirection ??= 'horizontal';
        }
        // excludedKanjiがない場合は空オブジェクトを設定
        if (!state?.excludedKanji) {
          state.excludedKanji = {};
        }
        // v4 → v5: 練習履歴を追加（既存設定はそのまま維持）
        if (!state.practiceHistory) {
          state.practiceHistory = [];
        }
        state.practiceHistory = state.practiceHistory.map((entry) => ({
          ...entry,
          kanjiChars: [...new Set(entry.kanjiChars ?? [])],
          settings: {
            ...entry.settings,
            showAnswerSheet: entry.settings.showAnswerSheet ?? false,
            reviewEnabled: entry.settings.reviewEnabled ?? false,
            reviewRatio: entry.settings.reviewRatio ?? 20,
            // 列の設定がない履歴は、1列で印刷したもの
            questionColumns: entry.settings.questionColumns ?? 1,
            writingDirection: entry.settings.writingDirection ?? 'horizontal',
          },
        }));
        // v5 → v6: 未選択なら従来どおり学年全体から出題
        if (!state.focusKanji) {
          state.focusKanji = {};
        }
        // v8 → v9: 日をあけた復習の予定を追加
        state.reviewSchedule ??= {};
        return state;
      },
      version: 11,
    },
  ),
);
