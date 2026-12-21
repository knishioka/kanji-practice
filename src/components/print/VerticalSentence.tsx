import { SENTENCE_LAYOUT, SENTENCE_WRITING_LAYOUT, VERTICAL_LAYOUT } from '../../constants/print';
import type { Question, Settings } from '../../types';
import { getVerticalPracticeRows, getVerticalSentenceLines } from '../../utils/layout';
import {
  getClozeSegmentWidth,
  getSentenceWritingSegments,
  splitClozeLines,
} from '../../utils/sentenceCloze';
import { WritingCell } from '../WritingGrid';
import { VerticalGlyph, VerticalText } from './VerticalText';

interface Props {
  question: Question;
  settings: Settings;
}

export function VerticalSentence({ question, settings }: Props) {
  const { cellSize, gridStyle } = settings;
  const rows = getVerticalPracticeRows(cellSize, settings.sentencePracticeRows);
  const lines = getVerticalSentenceLines(question.sentence ?? '', cellSize);
  const rubyWidth = cellSize * SENTENCE_LAYOUT.FURIGANA_PADDING_RATIO;
  return (
    <div className="flex flex-row-reverse" style={{ gap: `${VERTICAL_LAYOUT.COLUMN_GAP_MM}mm` }}>
      {lines.map((line, index) => (
        <div key={index} className="flex flex-row-reverse">
          <div>
            {line.map((word) => (
              <div key={word.start} className="flex flex-row-reverse items-center">
                <div className="flex justify-center" style={{ width: `${rubyWidth}mm` }}>
                  {word.reading && (
                    <VerticalText
                      text={word.reading}
                      size={rubyWidth}
                      maxLength={word.chars.length * cellSize}
                    />
                  )}
                </div>
                <div>
                  {word.chars.map((char, i) => (
                    <WritingCell
                      key={i}
                      char={<VerticalGlyph char={char} />}
                      size={cellSize}
                      gridStyle="none"
                      highlight={char === question.kanji.char}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          {Array.from({ length: rows }, (_, row) => (
            <div key={row}>
              {line
                .flatMap((word) => word.chars)
                .map((char, i) => (
                  <WritingCell
                    key={i}
                    size={cellSize}
                    gridStyle={gridStyle}
                    highlight={char === question.kanji.char}
                  />
                ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function VerticalCloze({ question, settings, bandHeight }: Props & { bandHeight: number }) {
  const { cellSize } = settings;
  const { RUBY_RATIO, RUBY_ROW_RATIO, BOX_RATIO, BOX_GAP_MM, LINE_GAP_MM } =
    SENTENCE_WRITING_LAYOUT;
  const lines = splitClozeLines(getSentenceWritingSegments(question), cellSize, bandHeight);
  const boxSize = cellSize * BOX_RATIO;
  return (
    <div
      className="flex flex-row-reverse"
      style={{ gap: `${LINE_GAP_MM}mm` }}
      data-testid="sentence-writing-row"
    >
      {lines.map((line, index) => (
        <div key={index}>
          {line.map((segment, i) => {
            const length = getClozeSegmentWidth(segment, cellSize);
            return (
              <div
                key={i}
                className="flex flex-row-reverse items-center"
                style={{ height: `${length}mm` }}
              >
                <div
                  className={segment.kind === 'blank' ? 'text-black' : 'text-gray-600'}
                  style={{ width: `${cellSize * RUBY_ROW_RATIO}mm` }}
                >
                  {segment.kind !== 'text' && (
                    <VerticalText
                      text={segment.reading}
                      size={cellSize * RUBY_RATIO}
                      maxLength={length}
                    />
                  )}
                </div>
                <div className="flex flex-col items-center" style={{ width: `${boxSize}mm` }}>
                  {segment.kind === 'blank' ? (
                    <div
                      data-testid="sentence-writing-blank"
                      className="flex flex-col"
                      style={{ gap: `${BOX_GAP_MM}mm` }}
                    >
                      {Array.from(segment.answer, (_, j) => (
                        <div
                          key={j}
                          className="border-2 border-gray-800 bg-white"
                          style={{ width: `${boxSize}mm`, height: `${boxSize}mm` }}
                        />
                      ))}
                    </div>
                  ) : (
                    <VerticalText
                      text={segment.text}
                      size={cellSize * VERTICAL_LAYOUT.CLOZE_TEXT_RATIO}
                      maxLength={length}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
