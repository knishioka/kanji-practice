/**
 * 同音異字の選択肢（文脈の中の漢字を空欄にした文）を、紙面の行に分ける。
 */

import { HOMOPHONE_LAYOUT } from '../constants/print';
import { wrapIntoLines } from './lineBreak';

export type HomophoneToken = { kind: 'text'; text: string } | { kind: 'blank' };

/** 文脈の中の漢字を空欄に置き換える。漢字が含まれなければ、先頭に空欄を置く。 */
export function tokenizeContext(context: string, kanji: string): HomophoneToken[] {
  const chars = Array.from(context);
  const tokens = chars.map<HomophoneToken>((char) =>
    char === kanji ? { kind: 'blank' } : { kind: 'text', text: char },
  );
  return chars.includes(kanji) ? tokens : [{ kind: 'blank' }, ...tokens];
}

/** 見出し【よみ】の文字の大きさ(mm)。長いよみは、折り返さず列の幅に入るまで縮める。 */
export function getHomophoneHeadingFontSize(
  reading: string,
  cellSize: number,
  columnWidth: number,
): number {
  const { HEAD_FONT_RATIO, HEAD_PADDING_X_RATIO, HEAD_NUMBER_RATIO, HEAD_GAP_RATIO } =
    HOMOPHONE_LAYOUT;
  const width =
    columnWidth - cellSize * (HEAD_NUMBER_RATIO + HEAD_GAP_RATIO + HEAD_PADDING_X_RATIO * 2);
  const charCount = Array.from(`【${reading}】`).length;
  return Math.min(cellSize * HEAD_FONT_RATIO, width / charCount);
}

/** 選択肢1つを、列の幅 columnWidth (mm) に合わせて行に分ける。 */
export function getHomophoneOptionLines(
  option: { kanji: string; context: string },
  cellSize: number,
  columnWidth: number,
): HomophoneToken[][] {
  const { FONT_RATIO, MARGIN_LEFT_RATIO, LABEL_RATIO, LABEL_GAP_RATIO, BLANK_RATIO } =
    HOMOPHONE_LAYOUT;
  const width = columnWidth - cellSize * (MARGIN_LEFT_RATIO + LABEL_RATIO + LABEL_GAP_RATIO);
  return wrapIntoLines(
    tokenizeContext(option.context, option.kanji),
    width,
    (token) =>
      token.kind === 'blank'
        ? cellSize * BLANK_RATIO + HOMOPHONE_LAYOUT.BLANK_MARGIN_MM * 2
        : cellSize * FONT_RATIO,
    (token) => (token.kind === 'text' ? token.text : undefined),
  );
}

/** 1行の高さ(mm)。空欄のある行は下線のぶん高い。 */
export function getHomophoneLineHeight(line: readonly HomophoneToken[], cellSize: number): number {
  const hasBlank = line.some((token) => token.kind === 'blank');
  return cellSize * HOMOPHONE_LAYOUT.LINE_RATIO + (hasBlank ? HOMOPHONE_LAYOUT.BLANK_BORDER_MM : 0);
}

/** 選択肢1つの高さ(mm)（下の余白を含む）。 */
export function getHomophoneOptionHeight(
  lines: readonly HomophoneToken[][],
  cellSize: number,
): number {
  return (
    lines.reduce((sum, line) => sum + getHomophoneLineHeight(line, cellSize), 0) +
    cellSize * HOMOPHONE_LAYOUT.OPTION_GAP_RATIO
  );
}
