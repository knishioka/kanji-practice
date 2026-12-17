import { ROW_LAYOUT } from '../../constants/print';
import type { Question } from '../../types';
import { getHighlightedQuizStroke } from '../../utils/kanjiVG';
import { getStrokeQuizLayout } from '../../utils/layout';

interface Props {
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
export function StrokeQuizQuestion({ question, questionNumber, cellSize }: Props) {
  const kanji = question.kanji.char;
  const quiz = getHighlightedQuizStroke(question.strokeQuiz);
  const { labelSize, boxSize, fallbackSize, cellGap, groupGap } = getStrokeQuizLayout(
    cellSize,
    quiz !== null,
  );
  const labelStyle = { fontSize: `${labelSize}mm` };

  return (
    <div
      className="flex items-center mb-3 avoid-break"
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
        <div className="flex items-center shrink-0" style={{ gap: `${cellGap}mm` }}>
          <span className="text-gray-700" style={labelStyle}>
            太い線は
          </span>
          <AnswerBox size={boxSize} label="何画目" />
          <span className="text-gray-700" style={labelStyle}>
            画目
          </span>
        </div>
      )}
      <div
        className="flex items-center shrink-0"
        style={{ gap: `${cellGap}mm`, marginLeft: `${groupGap}mm` }}
      >
        <span className="text-gray-700" style={labelStyle}>
          全部で
        </span>
        <AnswerBox size={boxSize} label="総画数" />
        <span className="text-gray-700" style={labelStyle}>
          画
        </span>
      </div>
    </div>
  );
}
