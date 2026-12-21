import { ROW_LAYOUT } from '../../constants/print';
import type { GridStyle, Question } from '../../types';
import { getWritingPromptSize } from '../../utils/layout';
import { WritingRow } from '../WritingGrid';

interface Props {
  question: Question;
  questionNumber: number;
  cellSize: number;
  practiceCount: number;
  gridStyle: GridStyle;
  showHint: boolean;
}

export function getWritingPrompt(question: Question) {
  return (question.example?.word ?? '').replaceAll(question.kanji.char, '□');
}

export function WritingPrompt({ question, cellSize }: Pick<Props, 'question' | 'cellSize'>) {
  const word = getWritingPrompt(question);
  const size = getWritingPromptSize(cellSize, word, question.reading);
  return (
    <div
      data-testid="writing-prompt"
      className="font-textbook shrink-0 whitespace-nowrap text-center leading-[1.1]"
      style={{ width: `${cellSize * ROW_LAYOUT.WORD_WIDTH_RATIO}mm` }}
    >
      <div style={{ fontSize: `${size.reading}mm` }}>{question.reading}</div>
      <div style={{ fontSize: `${size.word}mm` }}>{word}</div>
    </div>
  );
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
      <WritingPrompt question={question} cellSize={cellSize} />
      <WritingRow
        example={showHint ? question.kanji.char : ''}
        practiceCount={practiceCount}
        size={cellSize}
        gridStyle={gridStyle}
      />
    </div>
  );
}
