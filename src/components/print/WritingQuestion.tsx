import { ROW_LAYOUT } from '../../constants/print';
import type { GridStyle, Question } from '../../types';
import { WritingRow } from '../WritingGrid';

interface Props {
  question: Question;
  questionNumber: number;
  cellSize: number;
  practiceCount: number;
  gridStyle: GridStyle;
  showHint: boolean;
}

export function WritingQuestion({
  question,
  questionNumber,
  cellSize,
  practiceCount,
  gridStyle,
  showHint,
}: Props) {
  return (
    <div className="flex items-center mb-2 avoid-break" style={{ gap: `${ROW_LAYOUT.GAP_MM}mm` }}>
      <div
        className="text-sm text-gray-600 shrink-0 text-right"
        style={{ width: `${ROW_LAYOUT.NUMBER_WIDTH_MM}mm` }}
      >
        {questionNumber}.
      </div>
      <div
        className="font-textbook shrink-0"
        style={{
          fontSize: `${cellSize * 0.55}mm`,
          width: `${cellSize * ROW_LAYOUT.WORD_WIDTH_RATIO}mm`,
        }}
      >
        <ruby>
          {question.example?.word.split('').map((char, ci) => (
            <span key={ci}>
              {char === question.kanji.char ? (
                <span className="font-bold text-[1.1em]">□</span>
              ) : (
                char
              )}
            </span>
          ))}
          <rp>(</rp>
          <rt className="text-gray-500">{question.example?.reading}</rt>
          <rp>)</rp>
        </ruby>
      </div>
      <WritingRow
        example={showHint ? question.kanji.char : ''}
        practiceCount={practiceCount}
        size={cellSize}
        gridStyle={gridStyle}
      />
    </div>
  );
}
