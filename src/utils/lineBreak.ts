/**
 * 紙面の文の折り返し。高さの見積もりと印刷で同じ結果を使うため、ブラウザに任せずここで行に分ける。
 */

/** 行の先頭に置かない文字（句読点・閉じかっこなど）。 */
const NO_LINE_START = new Set(Array.from('。、，．！？」』）)・ー'));

const EPSILON = 1e-6;

/**
 * 要素を左から詰めて行に分ける。1要素が1行より広いときは、その要素だけで1行にする。
 * 句読点などが行の先頭に来るときは、直前の要素も一緒に次の行へ送る。
 */
export function wrapIntoLines<T>(
  items: readonly T[],
  width: number,
  widthOf: (item: T) => number,
  textOf: (item: T) => string | undefined,
): T[][] {
  const lines: T[][] = [[]];
  let used = 0;
  for (const item of items) {
    const itemWidth = widthOf(item);
    const line = lines[lines.length - 1];
    if (line.length > 0 && used + itemWidth > width + EPSILON) {
      const next: T[] = [];
      const previous = line[line.length - 1];
      if (
        NO_LINE_START.has(textOf(item) ?? '') &&
        line.length > 1 &&
        widthOf(previous) + itemWidth <= width + EPSILON
      ) {
        line.pop();
        next.push(previous);
      }
      lines.push(next);
      used = next.reduce((sum, moved) => sum + widthOf(moved), 0);
    }
    lines[lines.length - 1].push(item);
    used += itemWidth;
  }
  return lines;
}
