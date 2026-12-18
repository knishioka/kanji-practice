import { ANTONYM_LAYOUT, ROW_LAYOUT } from '../../constants/print';
import type { GridStyle, Question } from '../../types';
import { WritingCell } from '../WritingGrid';

interface Props {
  question: Question;
  questionNumber: number;
  cellSize: number;
  /** 答えの右に並べる練習マスの数 */
  practiceCount: number;
  gridStyle: GridStyle;
}

export function AntonymQuestion({
  question,
  questionNumber,
  cellSize,
  practiceCount,
  gridStyle,
}: Props) {
  const antonym = question.antonymQuestion;

  if (!antonym) {
    return null;
  }

  const typeLabel = antonym.type === 'antonym' ? '対義語' : '類義語';
  const typeSymbol = antonym.type === 'antonym' ? '⇔' : '≒';

  return (
    <div className="flex items-center mb-3 avoid-break" style={{ gap: `${ROW_LAYOUT.GAP_MM}mm` }}>
      {/* 問題番号 */}
      <div
        className="text-sm text-gray-600 shrink-0 text-right"
        style={{ width: `${ROW_LAYOUT.NUMBER_WIDTH_MM}mm` }}
      >
        {questionNumber}.
      </div>

      {/* タイプラベル */}
      <span
        className="text-gray-500 shrink-0 whitespace-nowrap"
        style={{
          fontSize: `${cellSize * ANTONYM_LAYOUT.LABEL_FONT_RATIO}mm`,
          width: `${cellSize * ANTONYM_LAYOUT.LABEL_WIDTH_RATIO}mm`,
        }}
      >
        【{typeLabel}】
      </span>

      {/* 出題漢字 */}
      <div className="shrink-0">
        <WritingCell char={antonym.sourceKanji} size={cellSize} gridStyle="none" />
      </div>

      {/* 矢印記号 */}
      <span
        className="text-gray-600 shrink-0 text-center whitespace-nowrap"
        style={{
          fontSize: `${cellSize * ANTONYM_LAYOUT.SYMBOL_RATIO}mm`,
          width: `${cellSize * ANTONYM_LAYOUT.SYMBOL_RATIO}mm`,
        }}
      >
        {typeSymbol}
      </span>

      {/* 解答欄（練習マスと見分けられるよう、外側に太い線を重ねる） */}
      <div className="shrink-0 outline-2 outline-gray-800" data-testid="antonym-answer">
        <WritingCell size={cellSize} gridStyle={gridStyle} />
      </div>

      {/* 練習マス */}
      <div
        className="flex shrink-0"
        style={{ gap: `${ROW_LAYOUT.CELL_GAP_MM}mm` }}
        data-testid="antonym-practice"
      >
        {Array.from({ length: practiceCount }, (_, i) => (
          <WritingCell key={i} size={cellSize} gridStyle={gridStyle} />
        ))}
      </div>
    </div>
  );
}
