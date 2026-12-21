import { ROW_LAYOUT } from '../../constants/print';
import type { Question } from '../../types';
import { getHighlightedQuizStroke } from '../../utils/kanjiVG';
import { getStrokeQuizLayout } from '../../utils/layout';
import { VerticalText } from './VerticalText';

interface Props {
  vertical?: boolean;
  question: Question;
  questionNumber: number;
  cellSize: number;
}

/** KanjiVG の座標系（109 × 109） */
const KANJIVG_VIEWBOX = '0 0 109 109';
// 白黒印刷でも分かるよう、ほかの画は薄い灰色、問う画は黒の太線
const OTHER_STROKE = { color: '#c8c8c8', width: 3.5 };
const TARGET_STROKE = { color: '#000000', width: 6 };

function AnswerBox({ size, label }: { size: number; label: string }) {
  return (
    <div
      className="border border-gray-800 bg-white shrink-0"
      style={{ width: `${size}mm`, height: `${size}mm` }}
      aria-label={label}
    />
  );
}

/** 筆順・画数クイズ: 太い画は何画目か、この字は全部で何画か。 */
export function StrokeQuizQuestion({
  question,
  questionNumber,
  cellSize,
  vertical = false,
}: Props) {
  const kanji = question.kanji.char;
  const quiz = getHighlightedQuizStroke(question.strokeQuiz);
  const { labelSize, boxSize, fallbackSize, cellGap, groupGap } = getStrokeQuizLayout(
    cellSize,
    quiz !== null,
    vertical,
  );
  const label = (text: string) => (
    <span className="text-gray-700" style={{ fontSize: `${labelSize}mm` }}>
      {vertical ? <VerticalText text={text} size={labelSize} /> : text}
    </span>
  );
  const groupClass = vertical ? 'flex flex-col items-center' : 'flex items-center shrink-0';

  return (
    <div
      className={
        vertical ? 'flex flex-col items-center text-center' : 'flex items-center mb-3 avoid-break'
      }
      style={{ gap: `${ROW_LAYOUT.GAP_MM}mm` }}
      data-testid="stroke-quiz-row"
    >
      <div
        className="text-sm text-gray-600 shrink-0"
        style={{ width: `${ROW_LAYOUT.NUMBER_WIDTH_MM}mm` }}
      >
        {questionNumber}.
      </div>
      <div
        className="border border-gray-400 shrink-0 flex items-center justify-center"
        style={{ width: `${cellSize}mm`, height: `${cellSize}mm` }}
      >
        {quiz ? (
          <svg
            viewBox={KANJIVG_VIEWBOX}
            style={{ width: '100%', height: '100%' }}
            role="img"
            aria-label={`${kanji}の${quiz.strokeNumber}画目`}
          >
            {quiz.strokes.map((d, index) => (
              <path
                key={index}
                d={d}
                fill="none"
                stroke={OTHER_STROKE.color}
                strokeWidth={OTHER_STROKE.width}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {/* 問う画を、ほかの画の上に重ねて描き直す */}
            <path
              d={quiz.strokes[quiz.strokeNumber - 1]}
              fill="none"
              stroke={TARGET_STROKE.color}
              strokeWidth={TARGET_STROKE.width}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          // 書き順データがない字は画数だけを問う
          <span className="font-textbook" style={{ fontSize: `${fallbackSize}mm` }}>
            {kanji}
          </span>
        )}
      </div>
      {quiz && (
        <div className={groupClass} style={{ gap: `${cellGap}mm` }}>
          {label('太い線は')}
          <AnswerBox size={boxSize} label="何画目" />
          {label('画目')}
        </div>
      )}
      <div
        className={groupClass}
        style={{
          gap: `${cellGap}mm`,
          marginInlineStart: vertical ? undefined : `${groupGap}mm`,
          marginTop: vertical ? `${groupGap}mm` : undefined,
        }}
      >
        {label('全部で')}
        <AnswerBox size={boxSize} label="総画数" />
        {label('画')}
      </div>
    </div>
  );
}
