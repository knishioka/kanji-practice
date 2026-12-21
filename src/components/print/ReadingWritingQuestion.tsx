import { ROW_LAYOUT } from '../../constants/print';
import type { GridStyle, Question } from '../../types';
import { WritingRow } from '../WritingGrid';
import { ReadingQuestion } from './ReadingQuestion';
import { WritingPrompt } from './WritingQuestion';

interface Props {
  question: Question;
  questionNumber: number;
  cellSize: number;
  practiceCount: number;
  gridStyle: GridStyle;
  showHint: boolean;
}

// 読み書き統合モード: 1問で読みと書きを同時に練習
export function ReadingWritingQuestion({
  question,
  questionNumber,
  cellSize,
  practiceCount,
  gridStyle,
  showHint,
}: Props) {
  return (
    <div className="mb-1.5 avoid-break">
      {/* 上段: 読み問題 */}
      <ReadingQuestion
        question={question}
        questionNumber={questionNumber}
        cellSize={cellSize}
        combined
      />

      {/* 下段: 書き問題 */}
      <div
        className="flex items-center"
        style={{ gap: `${ROW_LAYOUT.GAP_MM}mm`, marginLeft: `${ROW_LAYOUT.INDENT_MM}mm` }}
      >
        <div className="shrink-0" style={{ width: `${ROW_LAYOUT.NUMBER_WIDTH_MM}mm` }} />
        <WritingPrompt question={question} cellSize={cellSize} />
        <WritingRow
          example={showHint ? question.kanji.char : ''}
          practiceCount={practiceCount}
          size={cellSize}
          gridStyle={gridStyle}
        />
      </div>
    </div>
  );
}
