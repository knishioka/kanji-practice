import { ROW_LAYOUT } from '../../constants/print';
import type { GridStyle, Question } from '../../types';
import { getOkuriganaLayout } from '../../utils/layout';
import { WritingCell } from '../WritingGrid';

interface Props {
  question: Question;
  questionNumber: number;
  cellSize: number;
  gridStyle: GridStyle;
}

export function OkuriganaQuestion({ question, questionNumber, cellSize, gridStyle }: Props) {
  const okurigana = question.okuriganaQuestion;

  if (!okurigana) {
    return null;
  }

  const { readingWidth, readingSize, boxSize, count } = getOkuriganaLayout(
    cellSize,
    question.reading.length,
  );
  return (
    <div className="flex items-center mb-3 avoid-break" style={{ gap: `${ROW_LAYOUT.GAP_MM}mm` }}>
      <div
        className="text-sm text-gray-600 shrink-0"
        style={{ width: `${ROW_LAYOUT.NUMBER_WIDTH_MM}mm` }}
      >
        {questionNumber}.
      </div>
      <span
        className="font-textbook shrink-0 whitespace-nowrap"
        style={{
          width: `${readingWidth}mm`,
          fontSize: `${readingSize}mm`,
        }}
      >
        {question.reading}
      </span>

      {/* 漢字（語幹）表示 */}
      <div
        className="border border-gray-800 font-textbook shrink-0 relative"
        style={{
          width: `${cellSize}mm`,
          height: `${cellSize}mm`,
        }}
      >
        <span
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{
            fontSize: `${cellSize * 0.7}mm`,
            lineHeight: 1,
          }}
        >
          {okurigana.stem}
        </span>
      </div>

      <div className="flex" style={{ gap: `${ROW_LAYOUT.CELL_GAP_MM}mm` }}>
        {Array.from({ length: count }).map((_, i) => (
          <WritingCell key={i} size={boxSize} gridStyle={gridStyle} />
        ))}
      </div>
    </div>
  );
}
