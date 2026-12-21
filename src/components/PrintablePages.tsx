import { forwardRef, useEffect, useMemo, useState } from 'react';
import type { Question, Settings } from '../types';
import { generateAnswerRows } from '../utils/answerSheet';
import { extractKanjiVGStrokes, fetchKanjiVGSvg } from '../utils/kanjiVG';
import {
  calculateColumnsPerRow,
  calculateModePracticeCount,
  calculateRowsPerPage,
  createPageLayout,
  getAnswerPages,
  getMiniTestPages,
  getQuestionColumnWidth,
  getTitleLineCount,
} from '../utils/layout';
import { flattenPages, groupQuestionsByPage, splitPageIntoColumns } from '../utils/pagePacking';
import {
  AntonymQuestion,
  HomophoneQuestion,
  OkuriganaQuestion,
  PageFooter,
  PageHeader,
  RadicalQuestion,
  ReadingQuestion,
  ReadingWritingQuestion,
  SentenceQuestion,
  StrokeCountQuestion,
  StrokeOrderQuestion,
  WritingQuestion,
} from './print';
import { AnswerSheet } from './print/AnswerSheet';
import { ConfusableQuestion } from './print/ConfusableQuestion';
import { MiniTestPage } from './print/MiniTestPage';
import { QuestionColumns } from './print/QuestionColumns';
import { SentenceWritingQuestion } from './print/SentenceWritingQuestion';
import { StrokeQuizQuestion } from './print/StrokeQuizQuestion';
import { StrokeStepsQuestion } from './print/StrokeStepsQuestion';
import { VerticalQuestions } from './print/VerticalQuestions';

interface Props {
  questions: Question[];
  settings: Settings;
}

function useStrokeQuizQuestions(source: Question[], enabled: boolean) {
  const [paths, setPaths] = useState(new Map<string, string[]>());

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const chars = new Set(source.map((question) => question.kanji.char));
    for (const char of chars) {
      fetchKanjiVGSvg(char).then((svg) => {
        if (!active || !svg) return;
        const strokes = extractKanjiVGStrokes(svg);
        setPaths((previous) => new Map(previous).set(char, strokes));
      });
    }
    return () => {
      active = false;
    };
  }, [source, enabled]);

  return useMemo(() => {
    if (!enabled) return source;
    return source.map((question) => ({
      ...question,
      strokeQuiz: question.strokeQuiz && {
        ...question.strokeQuiz,
        strokes: paths.get(question.kanji.char),
      },
    }));
  }, [source, enabled, paths]);
}

export const PrintablePages = forwardRef<HTMLDivElement, Props>(function PrintablePages(
  { questions: source, settings },
  ref,
) {
  const questions = useStrokeQuizQuestions(source, settings.mode === 'strokeQuiz');
  const today = new Date().toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const layoutOptions = useMemo(
    () => ({
      sentencePracticeRows: settings.sentencePracticeRows,
      questionColumns: settings.questionColumns,
      writingDirection: settings.writingDirection,
      titleLines: getTitleLineCount(settings.title),
    }),
    [
      settings.sentencePracticeRows,
      settings.questionColumns,
      settings.writingDirection,
      settings.title,
    ],
  );
  const rowsPerPage = useMemo(
    () => calculateRowsPerPage(settings.cellSize, settings.mode, layoutOptions),
    [settings.cellSize, settings.mode, layoutOptions],
  );
  // 問題を列に分けるための寸法（生成時と同じ計算）
  const pageLayout = useMemo(
    () => createPageLayout(settings.mode, settings.cellSize, settings.pageCount, layoutOptions),
    [settings.mode, settings.cellSize, settings.pageCount, layoutOptions],
  );

  // ミニテストだけは向きに合わせて生成済みの問題を再配置する。
  const pages = useMemo(
    () =>
      settings.mode === 'miniTest'
        ? getMiniTestPages(questions, settings.writingDirection)
        : groupQuestionsByPage(questions, rowsPerPage),
    [questions, rowsPerPage, settings.mode, settings.writingDirection],
  );
  // 各ページの最初の問題番号（0始まり）
  const pageStarts = useMemo(
    () =>
      pages.reduce<number[]>(
        (starts, _page, index) => [
          ...starts,
          index === 0 ? 0 : starts[index - 1] + pages[index - 1].length,
        ],
        [],
      ),
    [pages],
  );

  const answerPages = useMemo(
    () =>
      settings.showAnswerSheet && settings.mode !== 'miniTest'
        ? getAnswerPages(
            generateAnswerRows(questions, settings.mode, rowsPerPage),
            settings.title,
            settings.writingDirection,
          )
        : [],
    [
      questions,
      settings.showAnswerSheet,
      settings.mode,
      settings.title,
      settings.writingDirection,
      rowsPerPage,
    ],
  );

  // 1行に収まる練習マス数（モードごとの固定部分の幅を差し引く）
  const safePracticeCount = useMemo(
    () =>
      calculateModePracticeCount(
        settings.mode,
        settings.cellSize,
        settings.practiceColumns,
        settings.writingDirection,
      ),
    [settings.mode, settings.cellSize, settings.practiceColumns, settings.writingDirection],
  );

  const safeColumnsPerRow = useMemo(
    () => calculateColumnsPerRow(settings.cellSize),
    [settings.cellSize],
  );

  if (questions.length === 0) {
    return (
      <div ref={ref} className="a4-page mx-auto shadow-lg">
        <div className="flex items-center justify-center h-64 text-gray-400">
          出題できる問題がありません。漢字の選択・学年・モードを変更してください。
        </div>
      </div>
    );
  }

  const mode = settings.mode;
  if (mode === 'miniTest') {
    const rows = generateAnswerRows(flattenPages(pages), mode, rowsPerPage);
    return (
      <div ref={ref}>
        {pages.map((_, index) => (
          <MiniTestPage
            key={index}
            rows={rows.filter((row) => row.questionPage === index + 1)}
            currentPage={index + 1}
            totalPages={pages.length}
            settings={settings}
            date={today}
          />
        ))}
        {settings.showAnswerSheet && (
          <MiniTestPage rows={rows} settings={settings} date={today} showAnswers />
        )}
      </div>
    );
  }

  const columnWidth = getQuestionColumnWidth(pageLayout.columns);

  const renderQuestion = (question: Question, index: number, pageIndex: number) => {
    const questionNumber = (pageStarts[pageIndex] ?? 0) + index + 1;

    switch (mode) {
      case 'sentence':
        return (
          <SentenceQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
            columnsPerRow={safeColumnsPerRow}
            gridStyle={settings.gridStyle}
            practiceRows={settings.sentencePracticeRows}
          />
        );
      case 'strokeCount':
        return (
          <StrokeCountQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
          />
        );
      case 'reading':
        return (
          <ReadingQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
          />
        );
      case 'writing':
        return (
          <WritingQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
            practiceCount={safePracticeCount}
            gridStyle={settings.gridStyle}
            showHint={settings.showHint}
          />
        );
      case 'homophone':
        return (
          <HomophoneQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
            columnWidth={columnWidth}
          />
        );
      case 'radical':
        return (
          <RadicalQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
          />
        );
      case 'okurigana':
        return (
          <OkuriganaQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
            gridStyle={settings.gridStyle}
          />
        );
      case 'antonym':
        return (
          <AntonymQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
            practiceCount={safePracticeCount}
            gridStyle={settings.gridStyle}
          />
        );
      case 'strokeOrder':
        return (
          <StrokeOrderQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
            practiceCount={safePracticeCount}
            gridStyle={settings.gridStyle}
          />
        );
      case 'strokeSteps':
        return (
          <StrokeStepsQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
            practiceCount={safePracticeCount}
            gridStyle={settings.gridStyle}
          />
        );
      case 'sentenceWriting':
        return (
          <SentenceWritingQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
            columnWidth={columnWidth}
          />
        );
      case 'confusable':
        return (
          <ConfusableQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
          />
        );
      case 'strokeQuiz':
        return (
          <StrokeQuizQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
          />
        );
      case 'readingWriting':
        return (
          <ReadingWritingQuestion
            key={index}
            question={question}
            questionNumber={questionNumber}
            cellSize={settings.cellSize}
            practiceCount={safePracticeCount}
            gridStyle={settings.gridStyle}
            showHint={settings.showHint}
          />
        );
      default: {
        const _exhaustive: never = mode;
        console.error(`未対応のモード: ${_exhaustive}`);
        return null;
      }
    }
  };

  const renderPage = (pageQuestions: Question[], pageIndex: number) => {
    if (settings.writingDirection === 'vertical') {
      return (
        <VerticalQuestions
          questions={pageQuestions}
          settings={settings}
          layout={pageLayout}
          pageIndex={pageIndex}
          firstNumber={pageStarts[pageIndex] + 1}
          practiceCount={safePracticeCount}
        />
      );
    }
    const rendered = pageQuestions.map((question, index) =>
      renderQuestion(question, index, pageIndex),
    );
    if (pageLayout.columns === 1) return rendered;
    // 左の列を上から下、続けて右の列の順に並べる
    const columns = splitPageIntoColumns(
      pageQuestions.map((question, index) => ({ question, index })),
      {
        columns: pageLayout.columns,
        capacity: pageLayout.capacity(pageIndex),
        heightOf: ({ question }) => pageLayout.heightOf(question),
      },
    ).map((column) => column.map(({ index }) => rendered[index]));
    return <QuestionColumns left={columns[0]} right={columns[1]} />;
  };

  return (
    <div ref={ref}>
      {pages.map((pageQuestions, pageIndex) => (
        <div
          key={pageIndex}
          className="a4-page mx-auto shadow-lg print:shadow-none page-break flex flex-col"
        >
          <PageHeader
            vertical={settings.writingDirection === 'vertical'}
            title={settings.title}
            mode={settings.mode}
            date={today}
            isFirstPage={pageIndex === 0}
            showNameField={settings.showNameField}
            showDateField={settings.showDateField}
            nameLabel={settings.nameLabel}
            dateLabel={settings.dateLabel}
          />

          <div className="flex-grow">{renderPage(pageQuestions, pageIndex)}</div>

          <PageFooter
            grade={settings.grade}
            currentPage={pageIndex + 1}
            totalPages={pages.length}
            mode={settings.mode}
          />
        </div>
      ))}
      {answerPages.map((columns, pageIndex) => (
        <AnswerSheet
          key={`answer-${pageIndex}`}
          columns={columns}
          settings={settings}
          currentPage={pageIndex + 1}
          totalPages={answerPages.length}
        />
      ))}
    </div>
  );
});
