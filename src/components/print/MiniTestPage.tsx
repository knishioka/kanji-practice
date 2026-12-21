import { MINI_TEST_TOTAL_POINTS } from '../../constants/miniTest';
import { MINI_TEST_LAYOUT, ROW_LAYOUT } from '../../constants/print';
import type { Settings } from '../../types';
import type { AnswerRow } from '../../utils/answerSheet';
import {
  getMiniTestPromptSize,
  getQuestionColumnWidth,
  getVerticalMiniTestLayout,
} from '../../utils/layout';
import { PageFooter } from './PageFooter';
import { PageHeader } from './PageHeader';
import { QuestionColumns } from './QuestionColumns';
import { VerticalWord } from './VerticalText';

interface Props {
  rows: AnswerRow[];
  settings: Settings;
  date: string;
  showAnswers?: boolean;
  currentPage?: number;
  totalPages?: number;
}

const sections = [
  { key: 'reading', label: '読み', instruction: 'ことばの よみを ひらがなで かきましょう。' },
  { key: 'writing', label: '書き', instruction: '□に はいる かんじを 右の マスに かきましょう。' },
] as const;

function TestRows({ rows, showAnswers }: { rows: AnswerRow[]; showAnswers: boolean }) {
  const {
    KEY_ROW_HEIGHT_MM,
    ROW_HEIGHT_MM,
    GAP_MM,
    POINTS_WIDTH_MM,
    NUMBER_AND_POINTS_MM,
    WRITING_BOX_MM,
    READING_WIDTH_MM,
    READING_HEIGHT_MM,
  } = MINI_TEST_LAYOUT;
  return (
    <ol>
      {rows.map((row) => {
        const reading = row.miniTest?.promptReading;
        const size = getMiniTestPromptSize(row.prompt, reading, showAnswers);
        return (
          <li
            key={row.questionNumber}
            value={row.questionNumber}
            data-question-number={row.questionNumber}
            className="flex items-center text-xs"
            style={{
              height: `${showAnswers ? KEY_ROW_HEIGHT_MM : ROW_HEIGHT_MM}mm`,
              gap: `${GAP_MM}mm`,
            }}
          >
            <span
              className="shrink-0 text-right"
              style={{
                width: `${showAnswers ? ROW_LAYOUT.NUMBER_WIDTH_MM : NUMBER_AND_POINTS_MM}mm`,
              }}
            >
              {row.questionNumber}.
              {!showAnswers && (
                <span className="block text-[10px] text-gray-600">{row.miniTest?.points}点</span>
              )}
            </span>
            <span className="font-textbook text-center whitespace-nowrap leading-tight">
              {reading && (
                <span className="block" style={{ fontSize: `${size.reading}mm` }}>
                  {reading}
                </span>
              )}
              <span className="block" style={{ fontSize: `${size.word}mm` }}>
                {row.prompt}
              </span>
            </span>
            {showAnswers ? (
              <strong className="ml-auto font-textbook text-sm whitespace-nowrap">
                {row.answer}
              </strong>
            ) : reading ? (
              <span
                data-testid="writing-box"
                className="ml-auto shrink-0 border border-gray-700"
                style={{ width: `${WRITING_BOX_MM}mm`, height: `${WRITING_BOX_MM}mm` }}
              />
            ) : (
              <span
                data-testid="reading-line"
                className="ml-auto shrink-0 border-b border-gray-500"
                style={{ width: `${READING_WIDTH_MM}mm`, height: `${READING_HEIGHT_MM}mm` }}
              />
            )}
            {showAnswers && (
              <span
                className="shrink-0 text-right text-[10px] text-gray-600 whitespace-nowrap"
                style={{ width: `${POINTS_WIDTH_MM}mm` }}
              >
                {row.miniTest?.points}点
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function VerticalTestRows({
  rows,
  section,
  mixed,
}: {
  rows: AnswerRow[];
  section: 'reading' | 'writing';
  mixed: boolean;
}) {
  const { columns, width, height, promptHeight } = getVerticalMiniTestLayout(section, mixed);
  const {
    VERTICAL_BAND_GAP_MM,
    VERTICAL_LABEL_HEIGHT_MM,
    WRITING_BOX_MM,
    READING_HEIGHT_MM,
    READING_WIDTH_MM,
  } = MINI_TEST_LAYOUT;
  const bands = Math.ceil(rows.length / columns);
  const perBand = Math.ceil(rows.length / bands);
  return (
    <div className="flex flex-col" style={{ gap: `${VERTICAL_BAND_GAP_MM}mm` }}>
      {Array.from({ length: bands }, (_, i) => (
        <ol
          key={i}
          className="flex flex-row-reverse justify-around"
          data-testid="vertical-band"
          style={{ height: `${height}mm` }}
        >
          {rows.slice(i * perBand, (i + 1) * perBand).map((row) => (
            <li
              key={row.questionNumber}
              value={row.questionNumber}
              data-question-number={row.questionNumber}
              className="flex flex-col items-center text-xs shrink-0"
              style={{ width: `${width}mm` }}
            >
              <span style={{ height: `${VERTICAL_LABEL_HEIGHT_MM}mm` }}>
                {row.questionNumber}.{' '}
                <span className="text-[10px] text-gray-600">{row.miniTest?.points}点</span>
              </span>
              <VerticalWord
                text={row.prompt}
                reading={row.miniTest?.promptReading}
                size={MINI_TEST_LAYOUT.VERTICAL_WORD_MM}
                rubySize={MINI_TEST_LAYOUT.VERTICAL_RUBY_MM}
                length={promptHeight}
              />
              {section === 'reading' ? (
                <span
                  data-testid="reading-line"
                  className="mt-auto border-r border-gray-500"
                  style={{ width: `${READING_HEIGHT_MM}mm`, height: `${READING_WIDTH_MM}mm` }}
                />
              ) : (
                <span
                  data-testid="writing-box"
                  className="mt-auto border border-gray-700"
                  style={{ width: `${WRITING_BOX_MM}mm`, height: `${WRITING_BOX_MM}mm` }}
                />
              )}
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
}

export function MiniTestPage({
  rows,
  settings,
  date,
  showAnswers = false,
  currentPage = 1,
  totalPages = 1,
}: Props) {
  const separateSections = totalPages > 1;
  const vertical = !showAnswers && settings.writingDirection === 'vertical';
  return (
    <div
      className="a4-page mx-auto shadow-lg print:shadow-none page-break flex flex-col"
      data-testid={showAnswers ? 'answer-sheet' : 'mini-test'}
    >
      <PageHeader
        title={showAnswers ? `解答 — ${settings.title}` : settings.title}
        mode="miniTest"
        date={date}
        isFirstPage
        showNameField={!showAnswers && settings.showNameField}
        showDateField={!showAnswers && settings.showDateField}
        nameLabel={settings.nameLabel}
        dateLabel={settings.dateLabel}
      />
      {currentPage === 1 && (
        <div className="mb-2 flex items-baseline gap-6 text-sm">
          <p className="font-bold">
            合計 {!showAnswers && <span className="inline-block w-14 border-b border-current" />}
            {!showAnswers && ' /'}
            {MINI_TEST_TOTAL_POINTS}点
          </p>
          <p>合格ライン 70点（練習の目安）</p>
        </div>
      )}
      <div className={vertical ? 'flex flex-col gap-2' : 'flex justify-between'}>
        {sections.map((section) => {
          const sectionRows = rows.filter((row) => row.miniTest?.section === section.key);
          if (!sectionRows.length) return null;
          const middle = Math.ceil(sectionRows.length / MINI_TEST_LAYOUT.COLUMNS);
          return (
            <section
              key={section.key}
              data-section={section.key}
              className={separateSections || vertical ? 'w-full' : 'shrink-0'}
              style={
                separateSections || vertical
                  ? undefined
                  : { width: `${getQuestionColumnWidth(MINI_TEST_LAYOUT.COLUMNS)}mm` }
              }
            >
              <div className="flex items-baseline gap-3 border-b pb-1.5 mb-1">
                <h2 className="font-bold shrink-0">{section.label}</h2>
                {!showAnswers && (
                  <p className="text-xs">
                    {vertical ? section.instruction.replace('右の', '下の') : section.instruction}
                  </p>
                )}
                <span className="ml-auto text-xs shrink-0">
                  {sectionRows.reduce((total, row) => total + (row.miniTest?.points ?? 0), 0)}点分
                </span>
              </div>
              {vertical ? (
                <VerticalTestRows
                  rows={sectionRows}
                  section={section.key}
                  mixed={!separateSections}
                />
              ) : separateSections ? (
                <QuestionColumns
                  left={<TestRows rows={sectionRows.slice(0, middle)} showAnswers={false} />}
                  right={<TestRows rows={sectionRows.slice(middle)} showAnswers={false} />}
                />
              ) : (
                <TestRows rows={sectionRows} showAnswers={showAnswers} />
              )}
            </section>
          );
        })}
      </div>
      <PageFooter
        grade={settings.grade}
        currentPage={currentPage}
        totalPages={totalPages}
        mode="miniTest"
      />
    </div>
  );
}
