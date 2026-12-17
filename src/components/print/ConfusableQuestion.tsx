import { CONFUSABLE_LAYOUT, ROW_LAYOUT } from '../../constants/print';
import type { Question } from '../../types';
import { getConfusableWordColumnWidth } from '../../utils/layout';

interface Props {
  question: Question;
  questionNumber: number;
  cellSize: number;
}

function AnswerBox({ cellSize, label }: { cellSize: number; label: string }) {
  return (
    <div
      className="border border-gray-800 bg-white shrink-0 relative"
      style={{ width: `${cellSize}mm`, height: `${cellSize}mm` }}
      aria-label={label}
    >
      <div className="absolute left-1/2 top-0 bottom-0 w-px bg-gray-300 -translate-x-1/2" />
      <div className="absolute top-1/2 left-0 right-0 h-px bg-gray-300 -translate-y-1/2" />
    </div>
  );
}

/** 誤字直し: 語の中のまちがった字を見つけ、その字と正しい字を書く。 */
export function ConfusableQuestion({ question, questionNumber, cellSize }: Props) {
  const confusable = question.confusableQuestion;
  if (!confusable) return null;
  const { WORD_RATIO, RUBY_RATIO, ARROW_RATIO } = CONFUSABLE_LAYOUT;

  return (
    <div
      className="flex items-center mb-3 avoid-break"
      style={{ gap: `${ROW_LAYOUT.GAP_MM}mm` }}
      data-testid="confusable-row"
    >
      <div
        className="text-sm text-gray-600 shrink-0"
        style={{ width: `${ROW_LAYOUT.NUMBER_WIDTH_MM}mm` }}
      >
        {questionNumber}.
      </div>
      <div
        className="flex flex-col items-start justify-center shrink-0"
        style={{
          minWidth: `${getConfusableWordColumnWidth(cellSize)}mm`,
          height: `${cellSize}mm`,
        }}
      >
        <span
          className="text-gray-600 leading-none whitespace-nowrap"
          style={{ fontSize: `${cellSize * RUBY_RATIO}mm` }}
        >
          {confusable.reading}
        </span>
        <span
          className="font-textbook leading-none whitespace-nowrap"
          style={{
            fontSize: `${cellSize * WORD_RATIO}mm`,
            marginTop: `${cellSize * CONFUSABLE_LAYOUT.RUBY_GAP_RATIO}mm`,
          }}
        >
          {confusable.wrongWord}
        </span>
      </div>
      <AnswerBox cellSize={cellSize} label="まちがっている字" />
      <span className="text-gray-600 shrink-0" style={{ fontSize: `${cellSize * ARROW_RATIO}mm` }}>
        →
      </span>
      <AnswerBox cellSize={cellSize} label="正しい字" />
    </div>
  );
}
