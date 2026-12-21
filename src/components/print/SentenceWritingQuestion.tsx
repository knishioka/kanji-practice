import { ROW_LAYOUT, SENTENCE_WRITING_LAYOUT } from '../../constants/print';
import type { Question } from '../../types';
import { getPromptFontSizes } from '../../utils/layout';
import {
  type ClozeSegment,
  getClozeSegmentWidth,
  getSentenceWritingSegments,
  splitClozeLines,
} from '../../utils/sentenceCloze';

interface Props {
  question: Question;
  questionNumber: number;
  cellSize: number;
  /** 問題を並べる列の幅(mm) */
  columnWidth: number;
}

/** 列1つ: 上段にふりがな（空欄では書く字のよみ）、下段に本文または空欄のマス。 */
function ClozeColumn({ segment, cellSize }: { segment: ClozeSegment; cellSize: number }) {
  const { TEXT_RATIO, RUBY_RATIO, RUBY_ROW_RATIO, BOX_RATIO, BOX_GAP_MM } = SENTENCE_WRITING_LAYOUT;
  const boxSize = cellSize * BOX_RATIO;
  const reading = segment.kind === 'text' ? '' : segment.reading;
  const width = getClozeSegmentWidth(segment, cellSize);
  const size = getPromptFontSizes(
    width,
    segment.kind === 'blank' ? '' : segment.text,
    reading,
    cellSize * TEXT_RATIO,
    cellSize * RUBY_RATIO,
  );
  return (
    <div className="flex flex-col items-center shrink-0" style={{ width: `${width}mm` }}>
      <div
        className={`whitespace-nowrap leading-none flex items-end ${
          segment.kind === 'blank' ? 'text-black' : 'text-gray-600'
        }`}
        style={{ height: `${cellSize * RUBY_ROW_RATIO}mm`, fontSize: `${size.reading}mm` }}
      >
        {reading}
      </div>
      {segment.kind === 'blank' ? (
        <div
          className="flex"
          style={{ gap: `${BOX_GAP_MM}mm` }}
          data-testid="sentence-writing-blank"
        >
          {Array.from(segment.answer).map((_, index) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: 空欄のマスは同型の繰り返し
              key={index}
              className="border-2 border-gray-800 bg-white"
              style={{ width: `${boxSize}mm`, height: `${boxSize}mm` }}
            />
          ))}
        </div>
      ) : (
        <div
          className="font-textbook flex items-center leading-none whitespace-nowrap"
          style={{ height: `${boxSize}mm`, fontSize: `${size.word}mm` }}
        >
          {segment.text}
        </div>
      )}
    </div>
  );
}

/** 文の書き取り: 文の中のよみ（□）を漢字で書く。 */
export function SentenceWritingQuestion({
  question,
  questionNumber,
  cellSize,
  columnWidth,
}: Props) {
  const lines = splitClozeLines(getSentenceWritingSegments(question), cellSize, columnWidth);
  return (
    <div
      className="flex items-start mb-3 avoid-break"
      style={{ gap: `${ROW_LAYOUT.GAP_MM}mm` }}
      data-testid="sentence-writing-row"
    >
      <div
        className="text-sm text-gray-600 shrink-0"
        style={{
          width: `${ROW_LAYOUT.NUMBER_WIDTH_MM}mm`,
          paddingTop: `${cellSize * SENTENCE_WRITING_LAYOUT.RUBY_ROW_RATIO}mm`,
        }}
      >
        {questionNumber}.
      </div>
      <div
        className="flex flex-col min-w-0"
        style={{ gap: `${SENTENCE_WRITING_LAYOUT.LINE_GAP_MM}mm` }}
      >
        {lines.map((line, lineIndex) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 行の順番そのものが識別子
          <div key={lineIndex} className="flex">
            {line.map((segment, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 文の中の位置が識別子
              <ClozeColumn key={index} segment={segment} cellSize={cellSize} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
