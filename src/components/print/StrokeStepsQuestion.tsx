import { useEffect, useState } from 'react';
import { ROW_LAYOUT, STROKE_STEPS_LAYOUT } from '../../constants/print';
import type { GridStyle, Question } from '../../types';
import { extractKanjiVGStrokes, fetchKanjiVGSvg } from '../../utils/kanjiVG';
import { getStrokeStepSize, getVerticalStepSize, getVerticalStepWidth } from '../../utils/layout';
import { WritingCell } from '../WritingGrid';

interface Props {
  vertical?: boolean;
  question: Question;
  questionNumber: number;
  cellSize: number;
  practiceCount: number;
  gridStyle: GridStyle;
}

/** KanjiVG の座標系（109 × 109） */
const KANJIVG_VIEWBOX = '0 0 109 109';
// 白黒印刷でも区別できるよう、書いた画は薄い灰色、新しく書く画は黒の太線で描く
const DONE_STROKE = { color: '#b5b5b5', width: 3 };
const NEW_STROKE = { color: '#000000', width: 4.5 };
const START_DOT_RADIUS = 4.5;
const PATH_START_PATTERN = /^\s*[Mm]\s*(-?[\d.]+)[\s,]*(-?[\d.]+)/;

/** 「k画目まで」の図。k画目を黒で描き、書き始めに点を打つ。 */
function StrokeStep({ strokes, step, size }: { strokes: string[]; step: number; size: number }) {
  const start = strokes[step].match(PATH_START_PATTERN);
  return (
    <svg
      viewBox={KANJIVG_VIEWBOX}
      className="border border-gray-400 bg-white"
      style={{ width: `${size}mm`, height: `${size}mm` }}
      role="img"
      aria-label={`${step + 1}画目`}
    >
      {strokes.slice(0, step + 1).map((d, index) => {
        const style = index === step ? NEW_STROKE : DONE_STROKE;
        return (
          <path
            // biome-ignore lint/suspicious/noArrayIndexKey: 画の順番そのものが識別子
            key={index}
            d={d}
            fill="none"
            stroke={style.color}
            strokeWidth={style.width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
      {start && (
        <circle cx={Number(start[1])} cy={Number(start[2])} r={START_DOT_RADIUS} fill="#000000" />
      )}
    </svg>
  );
}

export function StrokeStepsQuestion({
  vertical = false,
  question,
  questionNumber,
  cellSize,
  practiceCount,
  gridStyle,
}: Props) {
  const kanji = question.kanji.char;
  const [strokes, setStrokes] = useState<string[] | null>(null);

  useEffect(() => {
    let mounted = true;
    setStrokes(null);
    fetchKanjiVGSvg(kanji).then((svg) => {
      if (mounted) setStrokes(svg ? extractKanjiVGStrokes(svg) : []);
    });
    return () => {
      mounted = false;
    };
  }, [kanji]);

  const stepSize = vertical
    ? getVerticalStepSize(cellSize, Math.max(question.kanji.strokeCount, strokes?.length ?? 0))
    : getStrokeStepSize(cellSize);
  const tracingCells = Math.min(STROKE_STEPS_LAYOUT.TRACING_CELLS, practiceCount);

  return (
    <div
      className={vertical ? 'flex flex-row-reverse' : 'mb-3 avoid-break'}
      style={vertical ? { gap: `${ROW_LAYOUT.GAP_MM}mm` } : undefined}
      data-testid="stroke-steps-row"
    >
      {/* 1段目: 番号・画数・書き順ステップ */}
      <div
        className={vertical ? 'flex flex-col items-center text-center' : 'flex items-start'}
        style={{
          gap: `${ROW_LAYOUT.GAP_MM}mm`,
          width: vertical ? `${getVerticalStepWidth(stepSize)}mm` : undefined,
        }}
      >
        <div
          className="text-sm text-gray-600 shrink-0"
          style={{ width: `${ROW_LAYOUT.NUMBER_WIDTH_MM}mm` }}
        >
          {questionNumber}.
        </div>
        <div
          className="shrink-0 text-sm text-gray-600 whitespace-nowrap"
          style={{ width: `${STROKE_STEPS_LAYOUT.LABEL_WIDTH_MM}mm` }}
        >
          {question.kanji.strokeCount}画
        </div>
        <div
          className={vertical ? 'flex flex-col' : 'flex flex-wrap min-w-0 flex-1'}
          style={{ gap: `${ROW_LAYOUT.CELL_GAP_MM}mm` }}
        >
          {strokes === null ? (
            <span className="text-xs text-gray-400">...</span>
          ) : strokes.length > 0 ? (
            strokes.map((_, step) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 画の順番そのものが識別子
              <StrokeStep key={step} strokes={strokes} step={step} size={stepSize} />
            ))
          ) : (
            // 書き順データが取得できない場合は漢字だけを示す
            <span
              className="font-textbook border border-gray-400 flex items-center justify-center"
              style={{
                width: `${stepSize}mm`,
                height: `${stepSize}mm`,
                fontSize: `${stepSize * 0.7}mm`,
              }}
            >
              {kanji}
            </span>
          )}
        </div>
      </div>

      {/* 2段目: なぞり書き → 練習マス */}
      <div
        className={vertical ? 'flex flex-col' : 'flex'}
        style={{
          gap: `${ROW_LAYOUT.CELL_GAP_MM}mm`,
          marginTop: `${vertical ? ROW_LAYOUT.NUMBER_WIDTH_MM + ROW_LAYOUT.GAP_MM : STROKE_STEPS_LAYOUT.ROW_GAP_MM}mm`,
          marginLeft: vertical ? undefined : `${ROW_LAYOUT.NUMBER_WIDTH_MM + ROW_LAYOUT.GAP_MM}mm`,
        }}
      >
        {Array.from({ length: practiceCount }).map((_, i) => (
          <WritingCell
            // biome-ignore lint/suspicious/noArrayIndexKey: 練習マスは同型の繰り返し
            key={i}
            char={i < tracingCells ? kanji : undefined}
            isExample={i < tracingCells}
            size={cellSize}
            gridStyle={gridStyle}
          />
        ))}
      </div>
    </div>
  );
}
