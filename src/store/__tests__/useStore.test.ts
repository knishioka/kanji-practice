import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CELL_SIZE, SENTENCE_LAYOUT } from '../../constants/print';
import type { PracticeHistoryEntry } from '../../types';
import { calculateMaxSentencePracticeRows } from '../../utils/layout';

// vitest が node 環境で動作するため、useStore (zustand persist) のロード前に localStorage をスタブする必要がある
const localStorageStore = new Map<string, string>();
const stubLocalStorage = {
  getItem: (key: string) => localStorageStore.get(key) ?? null,
  setItem: (key: string, value: string) => {
    localStorageStore.set(key, value);
  },
  removeItem: (key: string) => {
    localStorageStore.delete(key);
  },
  clear: () => {
    localStorageStore.clear();
  },
  key: (i: number) => Array.from(localStorageStore.keys())[i] ?? null,
  get length() {
    return localStorageStore.size;
  },
};
vi.stubGlobal('localStorage', stubLocalStorage);

// stub設定後に動的importで store を読み込む
const { useStore } = await import('../useStore');

describe('useStore - focus kanji', () => {
  beforeEach(() => {
    useStore.setState({ focusKanji: {}, excludedKanji: {} });
    useStore.getState().resetSettings();
  });

  it('学年別に選択を保存・復元し、解除は現在の学年だけに適用する', async () => {
    useStore.getState().setFocusKanji(1, ['一', '二']);
    useStore.getState().setFocusKanji(2, ['海']);
    await useStore.persist.rehydrate();
    expect(useStore.getState().focusKanji).toEqual({ 1: ['一', '二'], 2: ['海'] });
    useStore.getState().clearFocusKanji(1);
    expect(useStore.getState().focusKanji).toEqual({ 1: [], 2: ['海'] });
  });

  it.each([0, 5])('旧バージョン %s を移行して既存設定と除外・履歴を維持する', async (version) => {
    useStore.getState().addPracticeHistory(8);
    const history = useStore.getState().practiceHistory;
    const settings =
      version === 0 ? { grades: [2], count: 10 } : { ...useStore.getState().settings, grade: 2 };
    localStorage.setItem(
      'kanji-practice-settings',
      JSON.stringify({
        state: { settings, excludedKanji: { 2: ['海'] }, practiceHistory: history },
        version,
      }),
    );
    await useStore.persist.rehydrate();
    expect(useStore.getState().focusKanji).toEqual({});
    expect(useStore.getState().settings).toMatchObject({ grade: 2, pageCount: 1 });
    expect(useStore.getState().excludedKanji).toEqual({ 2: ['海'] });
    expect(useStore.getState().practiceHistory).toEqual(history);
  });

  it('設定や履歴の復元で学年別の選択・除外を上書きしない', () => {
    useStore.getState().setFocusKanji(1, ['一']);
    useStore.getState().setExcludedKanji(1, ['二']);
    useStore.getState().addPracticeHistory(8);
    const entry = useStore.getState().practiceHistory[0];
    useStore.getState().setSettings({ grade: 2, mode: 'reading' });
    useStore.getState().restorePracticeHistory(entry);
    expect(useStore.getState().focusKanji).toEqual({ 1: ['一'] });
    expect(useStore.getState().excludedKanji).toEqual({ 1: ['二'] });
  });
});

describe('useStore - sentencePracticeRows', () => {
  beforeAll(() => {
    // localStorage が確実に存在することを確認
    expect(typeof localStorage.setItem).toBe('function');
  });

  beforeEach(() => {
    useStore.getState().resetSettings();
  });

  it('デフォルト値は SENTENCE_LAYOUT.DEFAULT_PRACTICE_ROWS', () => {
    const { settings } = useStore.getState();
    expect(settings.sentencePracticeRows).toBe(SENTENCE_LAYOUT.DEFAULT_PRACTICE_ROWS);
  });

  it('上限を超える値を指定すると動的上限にクランプされる', () => {
    useStore.getState().setSettings({ cellSize: CELL_SIZE.MAX });
    const max = calculateMaxSentencePracticeRows(CELL_SIZE.MAX);
    useStore.getState().setSettings({ sentencePracticeRows: 10 });
    expect(useStore.getState().settings.sentencePracticeRows).toBe(max);
  });

  it('MIN_PRACTICE_ROWS 未満を指定すると下限にクランプされる', () => {
    useStore.getState().setSettings({ sentencePracticeRows: 0 });
    expect(useStore.getState().settings.sentencePracticeRows).toBe(
      SENTENCE_LAYOUT.MIN_PRACTICE_ROWS,
    );
  });

  it('cellSize変更時に sentencePracticeRows が動的上限を超えていれば下げる', () => {
    useStore.getState().setSettings({
      cellSize: 12,
      sentencePracticeRows: SENTENCE_LAYOUT.EDU_MAX_PRACTICE_ROWS,
    });
    expect(useStore.getState().settings.sentencePracticeRows).toBe(
      SENTENCE_LAYOUT.EDU_MAX_PRACTICE_ROWS,
    );

    useStore.getState().setSettings({ cellSize: 25 });
    const expected = calculateMaxSentencePracticeRows(25);
    expect(useStore.getState().settings.sentencePracticeRows).toBeLessThanOrEqual(expected);
  });
});

describe('useStore - first page header settings', () => {
  beforeEach(() => {
    useStore.getState().resetSettings();
  });

  it('uses compatible defaults for the first page header', () => {
    const { settings } = useStore.getState();

    expect(settings.showNameField).toBe(true);
    expect(settings.showDateField).toBe(true);
    expect(settings.nameLabel).toBe('なまえ');
    expect(settings.dateLabel).toBe('ひづけ');
  });

  it('updates first page header visibility and labels', () => {
    useStore.getState().setSettings({
      showNameField: false,
      showDateField: false,
      nameLabel: 'Name',
      dateLabel: 'Date',
    });

    expect(useStore.getState().settings).toMatchObject({
      showNameField: false,
      showDateField: false,
      nameLabel: 'Name',
      dateLabel: 'Date',
    });
  });
});

describe('useStore - practice history', () => {
  beforeEach(() => {
    useStore.getState().resetSettings();
    useStore.getState().clearPracticeHistory();
  });

  it('records deduplicated kanji without retaining the caller array', async () => {
    const chars = ['一', '二', '一'];
    useStore.getState().addPracticeHistory(3, chars);
    chars.push('三');
    await useStore.persist.rehydrate();
    expect(useStore.getState().practiceHistory[0]).toMatchObject({
      questionCount: 3,
      kanjiChars: ['一', '二'],
    });
  });

  it('records the exported settings snapshot even if current settings change before completion', () => {
    const snapshot = { ...useStore.getState().settings };
    useStore.getState().setSettings({ grade: 2, mode: 'reading', pageCount: 3 });
    useStore.getState().addPracticeHistory(2, ['一', '二'], snapshot);
    snapshot.title = '変更後';
    expect(useStore.getState().practiceHistory[0]).toMatchObject({
      grade: 1,
      mode: 'writing',
      pageCount: 1,
      questionCount: 2,
      kanjiChars: ['一', '二'],
      settings: { grade: 1, mode: 'writing', pageCount: 1, title: '漢字練習プリント' },
    });
    expect(useStore.getState().settings).toMatchObject({ grade: 2, mode: 'reading', pageCount: 3 });
  });

  it('records the actual mini test page count while preserving the page slider setting', () => {
    useStore.getState().setSettings({ mode: 'miniTest', pageCount: 7 });
    useStore.getState().addPracticeHistory(3, ['一', '二', '三']);
    expect(useStore.getState().practiceHistory[0]).toMatchObject({
      mode: 'miniTest',
      pageCount: 1,
      questionCount: 3,
      settings: { pageCount: 7 },
    });
    useStore.getState().setSettings({ writingDirection: 'vertical', showAnswerSheet: true });
    useStore.getState().addPracticeHistory(50);
    expect(useStore.getState().practiceHistory[0].pageCount).toBe(3);
    useStore.getState().setSettings({ writingDirection: 'horizontal' });
    useStore.getState().addPracticeHistory(50);
    expect(useStore.getState().practiceHistory[0].pageCount).toBe(2);
  });

  it('defaults review off at 20% and persists and restores its settings', async () => {
    expect(useStore.getState().settings).toMatchObject({ reviewEnabled: false, reviewRatio: 20 });
    useStore.getState().setSettings({ reviewEnabled: true, reviewRatio: 30 });
    useStore.getState().addPracticeHistory(3, ['一']);
    const entry = useStore.getState().practiceHistory[0];
    await useStore.persist.rehydrate();
    expect(useStore.getState().settings).toMatchObject({ reviewEnabled: true, reviewRatio: 30 });
    useStore.getState().resetSettings();
    useStore.getState().restorePracticeHistory(entry);
    expect(useStore.getState().settings).toMatchObject({ reviewEnabled: true, reviewRatio: 30 });
  });

  it.each([
    0, 4, 5, 6, 7,
  ])('fills legacy version %s history and snapshot review defaults', async (version) => {
    useStore.getState().addPracticeHistory(8, ['一']);
    const {
      reviewEnabled: _enabled,
      reviewRatio: _ratio,
      ...settings
    } = useStore.getState().settings;
    const { kanjiChars: _chars, ...entry } = useStore.getState().practiceHistory[0];
    const legacyEntry = { ...entry, settings };
    localStorage.setItem(
      'kanji-practice-settings',
      JSON.stringify({
        version,
        state: {
          settings,
          practiceHistory: [legacyEntry],
          excludedKanji: { 1: ['二'] },
          focusKanji: { 1: ['一'] },
        },
      }),
    );
    await useStore.persist.rehydrate();
    expect(useStore.getState().practiceHistory[0]).toEqual({
      ...legacyEntry,
      kanjiChars: [],
      settings: { ...settings, reviewEnabled: false, reviewRatio: 20 },
    });
    expect(useStore.getState().settings).toMatchObject({ reviewEnabled: false, reviewRatio: 20 });
    expect(useStore.getState().excludedKanji).toEqual({ 1: ['二'] });
    expect(useStore.getState().focusKanji).toEqual({ 1: ['一'] });
    useStore.getState().setSettings({ reviewEnabled: true, reviewRatio: 30 });
    useStore.getState().restorePracticeHistory(legacyEntry as PracticeHistoryEntry);
    expect(useStore.getState().settings).toMatchObject({ reviewEnabled: false, reviewRatio: 20 });
  });

  it('preserves recorded kanji and explicitly enabled review settings during migration', async () => {
    useStore.getState().setSettings({ reviewEnabled: true, reviewRatio: 10 });
    useStore.getState().addPracticeHistory(2, ['一', '二']);
    const { settings, practiceHistory } = useStore.getState();
    localStorage.setItem(
      'kanji-practice-settings',
      JSON.stringify({ version: 7, state: { settings, practiceHistory } }),
    );
    await useStore.persist.rehydrate();
    expect(useStore.getState().practiceHistory).toEqual(practiceHistory);
    expect(useStore.getState().settings).toEqual(settings);
  });

  it('列の設定がない保存データは、設定は2列・印刷済みの履歴は1列として読み込む', async () => {
    useStore.getState().addPracticeHistory(8, ['一']);
    const { questionColumns: _columns, ...settings } = useStore.getState().settings;
    const legacyEntry = { ...useStore.getState().practiceHistory[0], settings };
    localStorage.setItem(
      'kanji-practice-settings',
      JSON.stringify({ version: 9, state: { settings, practiceHistory: [legacyEntry] } }),
    );
    await useStore.persist.rehydrate();
    expect(useStore.getState().settings.questionColumns).toBe(2);
    expect(useStore.getState().practiceHistory[0].settings.questionColumns).toBe(1);
    useStore.getState().restorePracticeHistory(legacyEntry as PracticeHistoryEntry);
    expect(useStore.getState().settings.questionColumns).toBe(1);
  });

  it('v10 以前の設定と履歴を横書きで開き、新しい履歴は縦書きも復元する', async () => {
    useStore.getState().addPracticeHistory(10);
    const { writingDirection: _old, ...settings } = useStore.getState().settings;
    const legacyEntry = { ...useStore.getState().practiceHistory[0], settings };
    localStorage.setItem(
      'kanji-practice-settings',
      JSON.stringify({
        version: 10,
        state: { settings, practiceHistory: [legacyEntry] },
      }),
    );
    await useStore.persist.rehydrate();
    expect(useStore.getState().settings.writingDirection).toBe('horizontal');
    expect(useStore.getState().practiceHistory[0].settings.writingDirection).toBe('horizontal');
    useStore.getState().setSettings({ writingDirection: 'vertical' });
    useStore.getState().addPracticeHistory(8);
    useStore.getState().resetSettings();
    const entry = useStore.getState().practiceHistory[0];
    useStore.getState().restorePracticeHistory(entry);
    expect(useStore.getState().settings.writingDirection).toBe('vertical');
    useStore.getState().restorePracticeHistory(legacyEntry as PracticeHistoryEntry);
    expect(useStore.getState().settings.writingDirection).toBe('horizontal');
  });

  it('保存済みの1列の設定は、移行しても変えない', async () => {
    useStore.getState().setSettings({ questionColumns: 1 });
    const { settings } = useStore.getState();
    localStorage.setItem(
      'kanji-practice-settings',
      JSON.stringify({ version: 9, state: { settings } }),
    );
    await useStore.persist.rehydrate();
    expect(useStore.getState().settings.questionColumns).toBe(1);
  });

  it('stores a settings snapshot and trims history to the latest 20 entries', () => {
    useStore.getState().setSettings({ grade: 2, mode: 'reading', pageCount: 2 });

    for (let index = 0; index < 21; index += 1) {
      useStore.getState().addPracticeHistory(index + 1);
    }

    const { practiceHistory } = useStore.getState();
    expect(practiceHistory).toHaveLength(20);
    expect(practiceHistory[0]).toMatchObject({
      grade: 2,
      mode: 'reading',
      pageCount: 2,
      questionCount: 21,
      settings: { grade: 2, mode: 'reading', pageCount: 2 },
    });
    expect(practiceHistory.at(-1)?.questionCount).toBe(2);
  });

  it('restores saved settings and requests question regeneration', () => {
    useStore.getState().setSettings({ grade: 2, mode: 'writing', pageCount: 3 });
    useStore.getState().addPracticeHistory(24);
    const entry = useStore.getState().practiceHistory[0] as PracticeHistoryEntry;
    const generationCounter = useStore.getState().generationCounter;
    useStore.getState().setSettings({ grade: 5, mode: 'sentence', pageCount: 1 });

    useStore.getState().restorePracticeHistory(entry);

    expect(useStore.getState().settings).toEqual(entry.settings);
    expect(useStore.getState().generationCounter).toBe(generationCounter + 1);
  });

  it('clears all history', () => {
    useStore.getState().addPracticeHistory(8);

    useStore.getState().clearPracticeHistory();

    expect(useStore.getState().practiceHistory).toEqual([]);
  });

  it('migrates version 4 persisted settings without losing them', async () => {
    localStorage.setItem(
      'kanji-practice-settings',
      JSON.stringify({
        state: {
          settings: { ...useStore.getState().settings, grade: 4, pageCount: 3 },
          excludedKanji: { 4: ['愛'] },
        },
        version: 4,
      }),
    );

    await useStore.persist.rehydrate();

    expect(useStore.getState().settings).toMatchObject({ grade: 4, pageCount: 3 });
    expect(useStore.getState().excludedKanji).toEqual({ 4: ['愛'] });
    expect(useStore.getState().practiceHistory).toEqual([]);
  });
});

describe('useStore - answer sheet settings', () => {
  beforeEach(() => {
    useStore.getState().resetSettings();
    useStore.getState().clearPracticeHistory();
  });

  it('defaults to disabled and persists the opt-in setting', async () => {
    expect(useStore.getState().settings.showAnswerSheet).toBe(false);
    useStore.getState().setSettings({ showAnswerSheet: true });
    await useStore.persist.rehydrate();
    expect(useStore.getState().settings.showAnswerSheet).toBe(true);
    expect(JSON.parse(localStorage.getItem('kanji-practice-settings') || '{}').version).toBe(11);
    useStore.getState().resetSettings();
    expect(useStore.getState().settings.showAnswerSheet).toBe(false);
  });

  it('saves and restores the answer sheet setting in history snapshots', () => {
    useStore.getState().setSettings({ showAnswerSheet: true });
    useStore.getState().addPracticeHistory(10);
    const entry = useStore.getState().practiceHistory[0];
    expect(entry.settings.showAnswerSheet).toBe(true);
    useStore.getState().setSettings({ showAnswerSheet: false });
    useStore.getState().restorePracticeHistory(entry);
    expect(useStore.getState().settings.showAnswerSheet).toBe(true);
  });

  it.each([
    0, 4, 5, 6,
  ])('migrates version %s settings and history without opting in', async (version) => {
    useStore.getState().addPracticeHistory(10);
    const { showAnswerSheet: _flag, ...legacySettings } = useStore.getState().settings;
    const legacyEntry = { ...useStore.getState().practiceHistory[0], settings: legacySettings };
    localStorage.setItem(
      'kanji-practice-settings',
      JSON.stringify({
        state: {
          settings: { ...legacySettings, grade: 2 },
          practiceHistory: [legacyEntry],
          excludedKanji: { 2: ['海'] },
          focusKanji: { 2: ['春'] },
        },
        version,
      }),
    );
    await useStore.persist.rehydrate();
    expect(useStore.getState().settings).toMatchObject({ grade: 2, showAnswerSheet: false });
    expect(useStore.getState().practiceHistory[0]).toEqual({
      ...legacyEntry,
      settings: { ...legacySettings, showAnswerSheet: false },
    });
    expect(useStore.getState().excludedKanji).toEqual({ 2: ['海'] });
    expect(useStore.getState().focusKanji).toEqual({ 2: ['春'] });
  });

  it('preserves an explicit true value during migration', async () => {
    useStore.getState().setSettings({ showAnswerSheet: true });
    useStore.getState().addPracticeHistory(10);
    const { settings, practiceHistory } = useStore.getState();
    localStorage.setItem(
      'kanji-practice-settings',
      JSON.stringify({ state: { settings, practiceHistory }, version: 6 }),
    );
    await useStore.persist.rehydrate();
    expect(useStore.getState().settings.showAnswerSheet).toBe(true);
    expect(useStore.getState().practiceHistory[0].settings.showAnswerSheet).toBe(true);
  });

  it('restores a legacy history entry directly without inheriting an enabled current setting', () => {
    useStore.getState().addPracticeHistory(10);
    const { showAnswerSheet: _flag, ...legacySettings } = useStore.getState().settings;
    const entry = {
      ...useStore.getState().practiceHistory[0],
      settings: legacySettings,
    } as PracticeHistoryEntry;
    useStore.getState().setSettings({ showAnswerSheet: true });
    useStore.getState().restorePracticeHistory(entry);
    expect(useStore.getState().settings.showAnswerSheet).toBe(false);
    expect(entry.settings).not.toHaveProperty('showAnswerSheet');
  });
});

describe('useStore - 答え合わせの記録と日をあけた復習', () => {
  beforeEach(() => {
    useStore.setState({ practiceHistory: [], reviewSchedule: {} });
    useStore.getState().resetSettings();
  });

  it('×が付いた字を予定に入れ、同じプリントを二重に記録しない', () => {
    useStore.getState().setSettings({ grade: 2 });
    useStore.getState().addPracticeHistory(3, ['海', '空', '雲']);
    const [entry] = useStore.getState().practiceHistory;

    useStore.getState().recordPracticeResult(entry.id, ['空', '山'], '2026-12-17');
    expect(useStore.getState().reviewSchedule).toEqual({
      '2:空': { grade: 2, char: '空', step: 0, dueOn: '2026-12-18' },
    });
    expect(useStore.getState().practiceHistory[0]).toMatchObject({
      resultRecordedOn: '2026-12-17',
      missedChars: ['空'],
    });

    useStore.getState().recordPracticeResult(entry.id, ['海'], '2026-12-17');
    expect(Object.keys(useStore.getState().reviewSchedule)).toEqual(['2:空']);
  });

  it('予定は再読み込み後も残り、旧データには空の予定を補う', async () => {
    useStore.getState().addPracticeHistory(1, ['山']);
    const [entry] = useStore.getState().practiceHistory;
    useStore.getState().recordPracticeResult(entry.id, ['山'], '2026-12-17');
    await useStore.persist.rehydrate();
    expect(useStore.getState().reviewSchedule['1:山']).toBeDefined();

    const stored = JSON.parse(localStorage.getItem('kanji-practice-settings') ?? '{}');
    delete stored.state.reviewSchedule;
    localStorage.setItem('kanji-practice-settings', JSON.stringify({ ...stored, version: 8 }));
    await useStore.persist.rehydrate();
    expect(useStore.getState().reviewSchedule).toEqual({});
  });
});
