import {
  ANTONYM_LAYOUT,
  HOMOPHONE_LAYOUT,
  OKURIGANA_CELLS,
  QUESTION_COLUMNS,
  ROW_LAYOUT,
  VERTICAL_LAYOUT,
} from '../../constants/print';
import type { Question, Settings } from '../../types';
import {
  getVerticalBandHeight,
  getVerticalHomophone,
  getVerticalItemLayout,
  getVerticalReadingLayout,
  type PageLayout,
} from '../../utils/layout';
import { splitPageIntoColumns } from '../../utils/pagePacking';
import { WritingCell } from '../WritingGrid';
import { StrokeOrderQuestion } from './StrokeOrderQuestion';
import { StrokeQuizQuestion } from './StrokeQuizQuestion';
import { StrokeStepsQuestion } from './StrokeStepsQuestion';
import { VerticalCloze, VerticalSentence } from './VerticalSentence';
import { VerticalText, VerticalWord } from './VerticalText';
import { getWritingPrompt } from './WritingQuestion';

interface Props {
  settings: Settings;
  practiceCount: number;
}

interface ItemProps extends Props {
  question: Question;
  bandHeight: number;
}

const columnGap = { gap: `${ROW_LAYOUT.GAP_MM}mm` };
const cellGap = { gap: `${ROW_LAYOUT.CELL_GAP_MM}mm` };

function VerticalReading({ question, settings, bandHeight }: ItemProps) {
  const { cellSize } = settings;
  const { word, line, lineWidth, beside } = getVerticalReadingLayout(bandHeight, cellSize);
  const prompt = (
    <div className="flex flex-col items-center" style={columnGap}>
      <WritingCell size={cellSize} char={question.kanji.char} gridStyle="none" />
      <VerticalWord
        text={question.example?.word ?? question.kanji.char}
        size={cellSize * VERTICAL_LAYOUT.WORD_RATIO}
        length={word}
      />
    </div>
  );
  return (
    <div
      className={beside ? 'flex flex-row-reverse' : 'flex flex-col items-center'}
      style={columnGap}
    >
      {prompt}
      <div
        data-testid="reading-box"
        className="shrink-0 border border-gray-700"
        style={{ width: `${lineWidth}mm`, height: `${line}mm` }}
      />
    </div>
  );
}

function VerticalWriting({ question, settings, practiceCount, bandHeight }: ItemProps) {
  const { cellSize, gridStyle, showHint } = settings;
  return (
    <div className="flex flex-col items-center" style={columnGap}>
      <div data-testid="writing-prompt">
        <VerticalWord
          text={getWritingPrompt(question)}
          reading={question.reading}
          size={cellSize * VERTICAL_LAYOUT.WORD_RATIO}
          rubySize={cellSize * VERTICAL_LAYOUT.RUBY_RATIO}
          length={getVerticalItemLayout(bandHeight, cellSize).writingPrompt}
        />
      </div>
      <div className="flex flex-col" style={cellGap}>
        <WritingCell
          size={cellSize}
          gridStyle={gridStyle}
          char={showHint ? question.kanji.char : undefined}
          isExample
        />
        {Array.from({ length: practiceCount }, (_, i) => (
          <WritingCell key={i} size={cellSize} gridStyle={gridStyle} />
        ))}
      </div>
    </div>
  );
}

function VerticalHomophone({ question, settings, bandHeight }: ItemProps) {
  const data = question.homophoneQuestion;
  if (!data) return null;
  const { cellSize } = settings;
  return (
    <div className="flex flex-row-reverse">
      <div
        className="flex justify-center font-bold"
        style={{ width: `${cellSize * HOMOPHONE_LAYOUT.HEAD_LINE_RATIO}mm` }}
      >
        <VerticalText
          text={`【${data.reading}】`}
          size={cellSize * HOMOPHONE_LAYOUT.HEAD_FONT_RATIO}
          maxLength={bandHeight - ROW_LAYOUT.NUMBER_WIDTH_MM - ROW_LAYOUT.GAP_MM}
        />
      </div>
      {data.options.map((option, index) => {
        const { tokens, box, size } = getVerticalHomophone(option, cellSize, bandHeight);
        return (
          <div
            className="flex flex-col items-center"
            key={option.kanji}
            style={{ width: `${cellSize}mm` }}
          >
            <span
              className="text-sm text-gray-600"
              style={{ height: `${VERTICAL_LAYOUT.OPTION_LABEL_MM}mm` }}
            >
              {index + 1})
            </span>
            {tokens.map((token, i) =>
              token.kind === 'blank' ? (
                <span
                  key={i}
                  className="border border-gray-600"
                  style={{ width: `${box}mm`, height: `${box}mm` }}
                />
              ) : (
                <VerticalText key={i} text={token.text} size={size} />
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}

function VerticalBody(props: ItemProps) {
  const { settings, question, practiceCount } = props;
  const { mode, cellSize, gridStyle } = settings;
  const {
    labelSize,
    antonymLabel,
    radicalLine,
    strokeCountPrompt,
    okuriganaPrompt,
    confusablePrompt,
  } = getVerticalItemLayout(props.bandHeight, cellSize);
  const wordSize = cellSize * VERTICAL_LAYOUT.WORD_RATIO;
  switch (mode) {
    case 'reading':
      return <VerticalReading {...props} />;
    case 'writing':
      return <VerticalWriting {...props} />;
    case 'readingWriting':
      return (
        <div className="flex flex-row-reverse" style={columnGap}>
          <VerticalReading {...props} />
          <VerticalWriting {...props} />
        </div>
      );
    case 'homophone':
      return <VerticalHomophone {...props} />;
    case 'sentenceWriting':
      return <VerticalCloze {...props} />;
    case 'sentence':
      return <VerticalSentence {...props} />;
    case 'okurigana': {
      const data = question.okuriganaQuestion;
      if (!data) return null;
      return (
        <>
          <VerticalWord text={question.reading} size={wordSize} length={okuriganaPrompt} />
          <WritingCell size={cellSize} char={data.stem} gridStyle="none" />
          <div className="flex flex-col" style={cellGap}>
            {Array.from({ length: OKURIGANA_CELLS }, (_, i) => (
              <WritingCell key={i} size={cellSize} gridStyle={gridStyle} />
            ))}
          </div>
        </>
      );
    }
    case 'radical':
      return (
        <>
          <WritingCell
            char={question.radicalQuestion?.targetKanji}
            size={cellSize}
            gridStyle="none"
          />
          <VerticalText text="部首" size={labelSize} />
          <WritingCell size={cellSize} gridStyle="none" />
          <VerticalText text="部首名" size={labelSize} />
          <div
            className="shrink-0 border border-gray-700"
            style={{ width: `${cellSize}mm`, height: `${radicalLine}mm` }}
          />
        </>
      );
    case 'strokeCount':
      return (
        <>
          <WritingCell char={question.kanji.char} size={cellSize} gridStyle="none" />
          <VerticalWord text={question.reading} size={labelSize} length={strokeCountPrompt} />
          <WritingCell size={cellSize} gridStyle="none" />
          <VerticalText text="画" size={labelSize} />
          {question.example && (
            <VerticalWord
              text={question.example.word}
              reading={question.example.reading}
              size={wordSize}
              rubySize={labelSize}
              length={strokeCountPrompt}
            />
          )}
        </>
      );
    case 'antonym': {
      const data = question.antonymQuestion;
      if (!data) return null;
      const opposite = data.type === 'antonym';
      return (
        <>
          <VerticalText text={opposite ? '【対義語】' : '【類義語】'} size={antonymLabel} />
          <WritingCell char={data.sourceKanji} size={cellSize} gridStyle="none" />
          <span
            className="leading-none"
            style={{ fontSize: `${cellSize * ANTONYM_LAYOUT.SYMBOL_RATIO}mm` }}
          >
            {opposite ? '⇕' : '≒'}
          </span>
          <div className="outline-2 outline-gray-800" data-testid="antonym-answer">
            <WritingCell size={cellSize} gridStyle={gridStyle} />
          </div>
          <div className="flex flex-col" style={cellGap} data-testid="antonym-practice">
            {Array.from({ length: practiceCount }, (_, i) => (
              <WritingCell key={i} size={cellSize} gridStyle={gridStyle} />
            ))}
          </div>
        </>
      );
    }
    case 'confusable': {
      const data = question.confusableQuestion;
      if (!data) return null;
      return (
        <div className="flex flex-row-reverse items-center" style={columnGap}>
          <VerticalWord
            text={data.wrongWord}
            reading={data.reading}
            size={wordSize}
            rubySize={labelSize}
            length={confusablePrompt}
          />
          <div className="flex flex-col items-center">
            <div aria-label="まちがっている字">
              <WritingCell size={cellSize} gridStyle="cross" />
            </div>
            <span>↓</span>
            <div aria-label="正しい字">
              <WritingCell size={cellSize} gridStyle="cross" />
            </div>
          </div>
        </div>
      );
    }
    case 'strokeOrder':
    case 'strokeSteps':
    case 'strokeQuiz':
    case 'miniTest':
      return null;
    default:
      return mode satisfies never;
  }
}

function VerticalQuestion({ number, ...props }: ItemProps & { number: number }) {
  const {
    settings: { mode, cellSize, gridStyle },
    question,
    practiceCount,
  } = props;
  const strokeProps = {
    question,
    questionNumber: number,
    cellSize,
    gridStyle,
    practiceCount,
    vertical: true,
  };
  if (mode === 'strokeOrder') return <StrokeOrderQuestion {...strokeProps} />;
  if (mode === 'strokeSteps') return <StrokeStepsQuestion {...strokeProps} />;
  if (mode === 'strokeQuiz') return <StrokeQuizQuestion {...strokeProps} />;
  return (
    <div className="flex flex-col items-center" style={columnGap}>
      <span className="text-sm text-gray-600" style={{ height: `${ROW_LAYOUT.NUMBER_WIDTH_MM}mm` }}>
        {number}.
      </span>
      <VerticalBody {...props} />
    </div>
  );
}

interface PageProps extends Props {
  questions: Question[];
  layout: PageLayout;
  pageIndex: number;
  firstNumber: number;
}

export function VerticalQuestions({
  questions,
  layout,
  pageIndex,
  firstNumber,
  ...props
}: PageProps) {
  const bands = splitPageIntoColumns(
    questions.map((question, i) => ({ question, number: firstNumber + i })),
    {
      columns: layout.columns,
      capacity: layout.capacity(pageIndex),
      heightOf: (item) => layout.heightOf(item.question),
    },
  );
  const bandHeight = getVerticalBandHeight(props.settings.mode, layout.columns);
  return (
    <div data-testid="vertical-questions">
      {bands.map((band, index) => (
        <div key={index}>
          {index > 0 && (
            <div
              className="flex flex-col justify-center"
              style={{ height: `${QUESTION_COLUMNS.GAP_MM}mm` }}
            >
              <div className="border-t border-gray-300" />
            </div>
          )}
          <div
            className="flex flex-row-reverse justify-around"
            data-testid="vertical-band"
            style={{ height: `${bandHeight}mm` }}
          >
            {band.map(({ question, number }) => (
              <div
                className={`flex justify-center shrink-0 ${['readingWriting', 'homophone', 'confusable'].includes(props.settings.mode) ? 'border-l last:border-l-0 border-gray-300' : ''}`}
                key={number}
                data-question-number={number}
                style={{ width: `${layout.heightOf(question)}mm` }}
              >
                <VerticalQuestion
                  {...props}
                  question={question}
                  number={number}
                  bandHeight={bandHeight}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
