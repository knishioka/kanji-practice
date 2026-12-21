import { useCallback, useEffect, useMemo, useState } from 'react';
import { MINI_TEST_QUESTION_COUNT } from '../constants/miniTest';
import { useStore } from '../store/useStore';
import type { Grade, PrintMode, Question } from '../types';
import {
  canGenerateAntonymQuestions,
  generateAntonymQuestions,
} from '../utils/antonymQuestionGenerator';
import {
  canGenerateConfusableQuestions,
  generateConfusableQuestions,
} from '../utils/confusableQuestionGenerator';
import {
  canGenerateHomophoneQuestions,
  generateHomophoneQuestions,
} from '../utils/homophoneQuestionGenerator';
import {
  calculateMaxSentencePracticeRows,
  calculateModeMaxPracticeCount,
  calculateRowsPerPage,
  createPageLayout,
  getMiniTestPages,
  getTitleLineCount,
  type PageLayout,
} from '../utils/layout';
import {
  canGenerateOkuriganaQuestions,
  generateOkuriganaQuestions,
} from '../utils/okuriganaQuestionGenerator';
import {
  getQuestionUnitId,
  groupQuestionsByPage,
  summarizePageRepeats,
} from '../utils/pagePacking';
import {
  canGenerateQuestions,
  generateMiniTestQuestions,
  generateQuestions,
  getEffectiveExcludedChars,
} from '../utils/questionGenerator';
import {
  canGenerateRadicalQuestions,
  generateRadicalQuestions,
} from '../utils/radicalQuestionGenerator';
import { supportsReview } from '../utils/reviewKanji';
import { getDueReviewItems, toDateKey } from '../utils/spacedReview';
import { generateStrokeQuizQuestions } from '../utils/strokeQuizGenerator';
import { ExcludeKanjiModal } from './modals/ExcludeKanjiModal';
import {
  GradeSelector,
  getLearningPresetSettings,
  LearningPresetSelector,
  ModeSelector,
  PracticeHistory,
  PrintOptions,
} from './settings';

export function SettingsPanel() {
  const {
    settings,
    questions,
    setSettings,
    setQuestions,
    excludedKanji,
    focusKanji,
    clearFocusKanji,
    generationCounter,
    reviewSchedule,
  } = useStore();
  const [isExcludeModalOpen, setIsExcludeModalOpen] = useState(false);
  const [isFocusModalOpen, setIsFocusModalOpen] = useState(false);
  const [generationError, setGenerationError] = useState(false);
  const currentFocus = focusKanji[settings.grade] || [];
  const effectiveExcluded = useMemo(
    () =>
      getEffectiveExcludedChars(
        settings.grade,
        excludedKanji[settings.grade],
        focusKanji[settings.grade],
      ),
    [excludedKanji, focusKanji, settings.grade],
  );

  // 現在の学年の除外漢字（参照安定化のためメモ化）
  const currentExcluded = useMemo(
    () => excludedKanji[settings.grade] || [],
    [excludedKanji, settings.grade],
  );

  // 日をあけた復習で、今日までに復習日を迎えた字（この学年のぶん）
  const today = toDateKey(new Date());
  const dueReviewKey = getDueReviewItems(reviewSchedule, settings.grade, today)
    .map((item) => item.char)
    .join('');
  const dueReviewChars = useMemo(() => Array.from(dueReviewKey), [dueReviewKey]);

  // タイトルの行数（1枚目の見出しの高さに効く。文字を打つたびに作り直さないよう行数だけを見る）
  const titleLines = getTitleLineCount(settings.title);

  // ミニテストは生成後に改ページする。向きの切り替えで再抽選しない。
  const layoutDirection = settings.mode === 'miniTest' ? 'horizontal' : settings.writingDirection;
  const layoutOptions = useMemo(
    () => ({
      sentencePracticeRows: settings.sentencePracticeRows,
      questionColumns: settings.questionColumns,
      writingDirection: layoutDirection,
      titleLines,
    }),
    [settings.sentencePracticeRows, settings.questionColumns, layoutDirection, titleLines],
  );

  // ページの数と大きさ。問題は1問ずつの高さで、各ページに入るだけ詰める
  const pageLayout = useMemo(
    () => createPageLayout(settings.mode, settings.cellSize, settings.pageCount, layoutOptions),
    [settings.mode, settings.cellSize, settings.pageCount, layoutOptions],
  );

  // 1ページあたりの問題数の目安（1枚目）。復習枠の割合計算にも使う
  const rowsPerPage = useMemo(
    () => calculateRowsPerPage(settings.cellSize, settings.mode, layoutOptions),
    [settings.cellSize, settings.mode, layoutOptions],
  );
  const estimatedTotal =
    settings.mode === 'miniTest'
      ? MINI_TEST_QUESTION_COUNT
      : rowsPerPage +
        (settings.pageCount - 1) *
          calculateRowsPerPage(settings.cellSize, settings.mode, layoutOptions, 1);

  // 生成後の各ページの問題数
  const pages = useMemo(
    () =>
      settings.mode === 'miniTest'
        ? getMiniTestPages(questions, settings.writingDirection)
        : groupQuestionsByPage(questions, rowsPerPage),
    [questions, rowsPerPage, settings.mode, settings.writingDirection],
  );

  // 1枚に同じ問題が繰り返されるとき（出題できる問題が1枚分に足りないとき）の注記
  const pageRepeats = useMemo(
    () =>
      settings.mode === 'miniTest'
        ? undefined
        : summarizePageRepeats(pages.map((page) => page.map(getQuestionUnitId))),
    [pages, settings.mode],
  );

  // 最大練習マス数
  const maxPracticeColumns = useMemo(
    () =>
      calculateModeMaxPracticeCount(settings.mode, settings.cellSize, settings.writingDirection),
    [settings.mode, settings.cellSize, settings.writingDirection],
  );

  // 例文写経の最大練習行数（cellSizeに応じて動的）
  const maxSentencePracticeRows = useMemo(
    () => calculateMaxSentencePracticeRows(settings.cellSize, settings.writingDirection),
    [settings.cellSize, settings.writingDirection],
  );

  // モードに応じた問題生成関数
  const generateQuestionsForMode = useCallback(
    (
      grade: Grade,
      mode: PrintMode,
      count: number,
      random: boolean,
      excluded: string[],
      layout: PageLayout,
    ): Question[] => {
      switch (mode) {
        case 'miniTest':
          return generateMiniTestQuestions(grade, random, excluded);
        case 'homophone':
          if (!canGenerateHomophoneQuestions(grade, excluded)) return [];
          return generateHomophoneQuestions(grade, count, random, excluded, layout);
        case 'radical':
          if (!canGenerateRadicalQuestions(grade, excluded)) return [];
          return generateRadicalQuestions(grade, count, random, excluded, layout);
        case 'okurigana':
          if (!canGenerateOkuriganaQuestions(grade, excluded)) return [];
          return generateOkuriganaQuestions(grade, count, random, excluded, layout);
        case 'antonym':
          if (!canGenerateAntonymQuestions(grade, excluded)) return [];
          return generateAntonymQuestions(grade, count, random, excluded, 'mixed', layout);
        case 'confusable':
          if (!canGenerateConfusableQuestions(grade, excluded)) return [];
          return generateConfusableQuestions(grade, count, random, excluded, layout);
        default: {
          if (!canGenerateQuestions(grade, excluded)) return [];
          const generate = mode === 'strokeQuiz' ? generateStrokeQuizQuestions : generateQuestions;
          return generate(
            grade,
            count,
            random,
            excluded,
            [],
            supportsReview(mode) && (settings.reviewEnabled || dueReviewChars.length > 0)
              ? {
                  ratio: settings.reviewRatio,
                  // 復習枠をオフにしていても、復習日を迎えた字は入れる
                  history: settings.reviewEnabled ? useStore.getState().practiceHistory : [],
                  dueChars: dueReviewChars,
                }
              : undefined,
            layout,
            mode,
          );
        }
      }
    },
    [settings.reviewEnabled, settings.reviewRatio, dueReviewChars],
  );

  // 初期ロード時・設定変更時・再生成トリガー時に問題を生成
  // biome-ignore lint/correctness/useExhaustiveDependencies: generationCounter is an intentional trigger for re-generation
  useEffect(() => {
    if (settings.grade) {
      const questions = generateQuestionsForMode(
        settings.grade,
        settings.mode,
        estimatedTotal,
        settings.random,
        effectiveExcluded,
        pageLayout,
      );
      setGenerationError(questions.length === 0);
      setQuestions(questions);
    }
  }, [
    settings.grade,
    settings.mode,
    estimatedTotal,
    pageLayout,
    settings.random,
    effectiveExcluded,
    generationCounter,
    setQuestions,
    generateQuestionsForMode,
  ]);

  return (
    <div className="kanji-card p-6 space-y-6">
      <div
        className="flex items-center gap-3 pb-4"
        style={{ borderBottom: '2px solid var(--color-border-light)' }}
      >
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center text-white text-lg font-bold"
          style={{
            background:
              'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)',
          }}
        >
          設
        </div>
        <h2 className="text-lg font-bold" style={{ color: 'var(--color-text)' }}>
          プリント設定
        </h2>
      </div>

      <GradeSelector
        value={settings.grade}
        onChange={(grade) => setSettings({ grade })}
        excludedCount={currentExcluded.length}
        onOpenExcludeModal={() => setIsExcludeModalOpen(true)}
      />

      <div className="flex items-center gap-2">
        <button
          type="button"
          className="flex-1 p-2 rounded-lg text-sm"
          style={{ border: '1px dashed var(--color-border)', color: 'var(--color-primary)' }}
          onClick={() => setIsFocusModalOpen(true)}
        >
          {currentFocus.length > 0
            ? `重点漢字を選ぶ (${currentFocus.length}字を選択中)`
            : '重点漢字を選ぶ'}
        </button>
        {currentFocus.length > 0 && (
          <button type="button" className="text-sm" onClick={() => clearFocusKanji(settings.grade)}>
            重点漢字を全解除
          </button>
        )}
      </div>

      {dueReviewChars.length > 0 && (
        <p role="status" className="text-sm" data-testid="due-review-notice">
          {supportsReview(settings.mode)
            ? `今日の復習: ${dueReviewChars.join('・')}（${dueReviewChars.length}字）をプリントの最初に入れています。`
            : `今日の復習が${dueReviewChars.length}字あります。読み・書きなどの漢字モードでプリントに自動で入ります。`}
        </p>
      )}

      {pageRepeats && (
        <p role="status" className="text-sm" data-testid="page-repeat-notice">
          {`出題できる問題が1枚分に足りないため、${pageRepeats.distinct}種類の問題を${
            pageRepeats.minTimes === pageRepeats.maxTimes
              ? pageRepeats.maxTimes
              : `${pageRepeats.minTimes}〜${pageRepeats.maxTimes}`
          }回ずつ出題しています（同じ問題は離して配置）。`}
        </p>
      )}

      {generationError && (
        <p role="alert" className="text-sm" style={{ color: 'var(--color-primary)' }}>
          出題できる問題がありません。重点漢字・除外漢字の選択、学年またはモードを変更してください。
        </p>
      )}

      <LearningPresetSelector
        settings={settings}
        onSelect={(presetId) => setSettings(getLearningPresetSettings(presetId))}
      />

      <ModeSelector value={settings.mode} onChange={(mode) => setSettings({ mode })} />

      <PrintOptions
        settings={settings}
        pageQuestionCounts={pages.map((page) => page.length)}
        totalQuestions={questions.length}
        maxPracticeColumns={maxPracticeColumns}
        maxSentencePracticeRows={maxSentencePracticeRows}
        onSettingsChange={setSettings}
      />

      <PracticeHistory />

      <ExcludeKanjiModal
        isOpen={isFocusModalOpen}
        onClose={() => setIsFocusModalOpen(false)}
        grade={settings.grade}
        selectionMode="focus"
      />

      <ExcludeKanjiModal
        isOpen={isExcludeModalOpen}
        onClose={() => setIsExcludeModalOpen(false)}
        grade={settings.grade}
      />
    </div>
  );
}
