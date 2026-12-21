import { useEffect, useState } from 'react';
import {
  QUESTION_HEIGHT,
  ROW_LAYOUT,
  STROKE_ORDER_LAYOUT,
  VERTICAL_LAYOUT,
} from '../../constants/print';
import type { GridStyle, Question } from '../../types';
import { fetchKanjiVGSvg } from '../../utils/kanjiVG';
import { WritingCell } from '../WritingGrid';
import { VerticalText, VerticalWord } from './VerticalText';

interface Props {
  vertical?: boolean;
  question: Question;
  questionNumber: number;
  cellSize: number;
  practiceCount: number;
  gridStyle: GridStyle;
}

export function StrokeOrderQuestion({
  vertical = false,
  question,
  questionNumber,
  cellSize,
  practiceCount,
  gridStyle,
}: Props) {
  const [svgContent, setSvgContent] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const kanji = question.kanji.char;

  useEffect(() => {
    let mounted = true;

    async function loadSvg() {
      setIsLoading(true);
      const svg = await fetchKanjiVGSvg(kanji);
      if (mounted) {
        setSvgContent(svg);
        setIsLoading(false);
      }
    }

    loadSvg();

    return () => {
      mounted = false;
    };
  }, [kanji]);

  // SVGを処理して表示用に調整
  const processedSvg = svgContent
    ? (() => {
        // SVG要素だけを抽出（XML宣言、DOCTYPE、コメントを除去）
        const svgMatch = svgContent.match(/<svg[\s\S]*<\/svg>/);
        if (!svgMatch) return null;

        let svg = svgMatch[0]
          // width/heightを削除してviewBoxだけで制御
          .replace(/\s+width="[^"]*"/g, '')
          .replace(/\s+height="[^"]*"/g, '')
          // 番号のテキストを見やすくする（赤色に）
          .replace(/fill="#808080"/g, 'fill="#dc2626"')
          .replace(/font-size:\s*8;?/g, 'font-size:12;');

        // viewBoxがない場合は追加
        if (!svg.includes('viewBox')) {
          svg = svg.replace('<svg', '<svg viewBox="0 0 109 109"');
        }

        return svg;
      })()
    : null;

  const { kanji: data, example } = question;
  const readings = [
    data.readings.on[0] && `音 ${data.readings.on[0]}`,
    data.readings.kun[0] && `訓 ${data.readings.kun[0]}`,
  ]
    .filter(Boolean)
    .join('／');
  const tracingCells = Math.min(STROKE_ORDER_LAYOUT.TRACING_CELLS, practiceCount);
  const infoLine = 'block whitespace-nowrap overflow-hidden text-ellipsis';

  return (
    <div
      className={
        vertical ? 'flex flex-col items-center text-center' : 'flex items-center mb-3 avoid-break'
      }
      style={{ gap: `${ROW_LAYOUT.GAP_MM}mm` }}
      data-testid="stroke-order-row"
    >
      {/* 問題番号 */}
      <div
        className="text-sm text-gray-600 shrink-0"
        style={{ width: `${ROW_LAYOUT.NUMBER_WIDTH_MM}mm` }}
      >
        {questionNumber}.
      </div>

      {/* 書き順付き漢字（KanjiVG SVG） */}
      <div
        className="border border-gray-800 shrink-0 relative overflow-hidden"
        style={{
          width: `${cellSize}mm`,
          height: `${cellSize}mm`,
        }}
      >
        {isLoading ? (
          <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-xs">
            ...
          </div>
        ) : processedSvg ? (
          <div
            className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG描画に必要（DOMPurifyでサニタイズ済み）
            dangerouslySetInnerHTML={{ __html: processedSvg }}
          />
        ) : (
          // フォールバック: SVGが取得できない場合は通常の漢字表示
          <span
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-textbook"
            style={{
              fontSize: `${cellSize * 0.7}mm`,
              lineHeight: 1,
            }}
          >
            {kanji}
          </span>
        )}
      </div>

      {/* 画数・読み・例語（幅と文字サイズを固定し、長い読みは省略する） */}
      {vertical ? (
        <div className="flex flex-row-reverse text-gray-600 items-center">
          <VerticalText
            text={`${data.strokeCount}画`}
            size={STROKE_ORDER_LAYOUT.INFO_FONT_SIZE_MM}
          />
          <VerticalText
            text={readings.replaceAll(' ', '').replace('／', '・')}
            size={STROKE_ORDER_LAYOUT.INFO_FONT_SIZE_MM}
            maxLength={VERTICAL_LAYOUT.ORDER_INFO_HEIGHT_MM}
          />
          {example && (
            <VerticalWord
              text={example.word}
              reading={example.reading}
              size={STROKE_ORDER_LAYOUT.INFO_FONT_SIZE_MM}
              rubySize={STROKE_ORDER_LAYOUT.INFO_FONT_SIZE_MM * 0.6}
              length={VERTICAL_LAYOUT.ORDER_INFO_HEIGHT_MM}
            />
          )}
        </div>
      ) : (
        <div
          className="shrink-0 overflow-hidden text-gray-600"
          style={{
            width: `${STROKE_ORDER_LAYOUT.INFO_WIDTH_MM}mm`,
            // ルビの行の高さはフォントで変わるため、見積もりと同じ高さを確保する
            minHeight: `${QUESTION_HEIGHT.strokeOrder.MIN_CONTENT_MM}mm`,
            fontSize: `${STROKE_ORDER_LAYOUT.INFO_FONT_SIZE_MM}mm`,
            lineHeight: STROKE_ORDER_LAYOUT.INFO_LINE_HEIGHT,
          }}
        >
          <span className={infoLine}>{data.strokeCount}画</span>
          {readings && <span className={infoLine}>{readings}</span>}
          {example && (
            // 読みはルビにして、行の幅を例語の長さだけに抑える
            <span className={infoLine} style={{ paddingTop: '1mm' }}>
              例{' '}
              <ruby>
                {example.word}
                {example.reading && example.reading !== example.word && (
                  <>
                    <rp>(</rp>
                    <rt style={{ fontSize: '0.6em' }}>{example.reading}</rt>
                    <rp>)</rp>
                  </>
                )}
              </ruby>
            </span>
          )}
        </div>
      )}

      {/* 練習マス（先頭はなぞり書き用の薄い字） */}
      <div
        className={vertical ? 'flex flex-col' : 'flex shrink-0'}
        style={{ gap: `${ROW_LAYOUT.CELL_GAP_MM}mm` }}
      >
        {Array.from({ length: practiceCount }).map((_, i) => (
          <WritingCell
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
