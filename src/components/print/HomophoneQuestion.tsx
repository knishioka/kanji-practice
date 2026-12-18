import { HOMOPHONE_LAYOUT } from '../../constants/print';
import type { Question } from '../../types';
import {
  getHomophoneHeadingFontSize,
  getHomophoneLineHeight,
  getHomophoneOptionLines,
  type HomophoneToken,
} from '../../utils/homophoneLines';

interface Props {
  question: Question;
  questionNumber: number;
  cellSize: number;
  /** 問題を並べる列の幅(mm) */
  columnWidth: number;
}

export function HomophoneQuestion({ question, questionNumber, cellSize, columnWidth }: Props) {
  const homophone = question.homophoneQuestion;

  if (!homophone) {
    return null;
  }

  return (
    <div className="avoid-break" style={{ marginBottom: `${cellSize * 0.3}mm` }}>
      {/* 読み見出し */}
      <div
        className="flex items-center"
        style={{
          gap: `${cellSize * HOMOPHONE_LAYOUT.HEAD_GAP_RATIO}mm`,
          marginBottom: `${cellSize * 0.15}mm`,
        }}
      >
        <span className="text-gray-600 shrink-0" style={{ fontSize: `${cellSize * 0.4}mm` }}>
          {questionNumber}.
        </span>
        <span
          className="font-bold bg-gray-100 rounded whitespace-nowrap"
          style={{
            fontSize: `${getHomophoneHeadingFontSize(homophone.reading, cellSize, columnWidth)}mm`,
            lineHeight: `${cellSize * HOMOPHONE_LAYOUT.HEAD_LINE_RATIO}mm`,
            padding: `${cellSize * 0.1}mm ${cellSize * HOMOPHONE_LAYOUT.HEAD_PADDING_X_RATIO}mm`,
          }}
        >
          【{homophone.reading}】
        </span>
      </div>

      {/* 各漢字の文脈問題 */}
      <div style={{ marginLeft: `${cellSize * HOMOPHONE_LAYOUT.MARGIN_LEFT_RATIO}mm` }}>
        {homophone.options.map((option, index) => (
          <div
            key={index}
            className="flex items-start"
            style={{
              gap: `${cellSize * HOMOPHONE_LAYOUT.LABEL_GAP_RATIO}mm`,
              marginBottom: `${cellSize * HOMOPHONE_LAYOUT.OPTION_GAP_RATIO}mm`,
            }}
          >
            <span
              className="text-gray-500 shrink-0"
              style={{
                fontSize: `${cellSize * 0.35}mm`,
                lineHeight: `${cellSize * HOMOPHONE_LAYOUT.LINE_RATIO}mm`,
                width: `${cellSize * HOMOPHONE_LAYOUT.LABEL_RATIO}mm`,
              }}
            >
              {index + 1})
            </span>
            <div style={{ fontSize: `${cellSize * HOMOPHONE_LAYOUT.FONT_RATIO}mm` }}>
              {getHomophoneOptionLines(option, cellSize, columnWidth).map((line, lineIndex) => (
                <HomophoneLine key={lineIndex} line={line} cellSize={cellSize} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 文脈の1行。対象の漢字は下線の空欄にする。 */
function HomophoneLine({ line, cellSize }: { line: HomophoneToken[]; cellSize: number }) {
  return (
    <div
      className="whitespace-nowrap"
      style={{
        height: `${getHomophoneLineHeight(line, cellSize)}mm`,
        lineHeight: `${cellSize * HOMOPHONE_LAYOUT.LINE_RATIO}mm`,
      }}
    >
      {line.map((token, index) =>
        token.kind === 'blank' ? (
          <span
            key={index}
            className="inline-block border-b-2 border-gray-400"
            style={{
              width: `${cellSize * HOMOPHONE_LAYOUT.BLANK_RATIO}mm`,
              margin: `0 ${HOMOPHONE_LAYOUT.BLANK_MARGIN_MM}mm`,
            }}
          >
            {'　'}
          </span>
        ) : (
          // 字幅はフォントで変わるため、折り返しの計算と同じ幅を1文字ずつ確保する
          <span
            key={index}
            className="inline-block"
            style={{ width: `${cellSize * HOMOPHONE_LAYOUT.FONT_RATIO}mm` }}
          >
            {token.text}
          </span>
        ),
      )}
    </div>
  );
}
