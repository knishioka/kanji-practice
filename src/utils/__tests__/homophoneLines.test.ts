import { describe, expect, it } from 'vitest';
import {
  getHomophoneHeadingFontSize,
  getHomophoneOptionHeight,
  getHomophoneOptionLines,
} from '../homophoneLines';

const textOf = (lines: ReturnType<typeof getHomophoneOptionLines>) =>
  lines.map((line) => line.map((token) => (token.kind === 'blank' ? '□' : token.text)).join(''));

describe('getHomophoneHeadingFontSize', () => {
  it('列に入る見出しは通常の大きさ、入らない長い見出しだけ縮める', () => {
    expect(getHomophoneHeadingFontSize('キュウ', 15, 86)).toBeCloseTo(15 * 0.55);
    expect(getHomophoneHeadingFontSize('ととのえる', 25, 180)).toBeCloseTo(25 * 0.55);
    // 86 - 25 × (0.8 + 2/15 + 0.3) = 55.17mm を7文字で分ける
    expect(getHomophoneHeadingFontSize('ととのえる', 25, 86)).toBeCloseTo(55.167 / 7, 2);
  });
});

describe('getHomophoneOptionLines', () => {
  it('文脈の中の漢字をすべて空欄にし、幅が足りれば1行のまま', () => {
    const option = { kanji: '火', context: '火をけす火。' };
    expect(textOf(getHomophoneOptionLines(option, 15, 180))).toEqual(['□をけす□。']);
  });

  it('漢字が含まれない文脈は、先頭に空欄を置く', () => {
    expect(textOf(getHomophoneOptionLines({ kanji: '花', context: 'がさく' }, 15, 180))).toEqual([
      '□がさく',
    ]);
  });

  it('2列の幅では折り返し、句点を行の先頭に置かない', () => {
    // 15mm: 使える幅 86 - 15 = 71mm。空欄 13.06mm + 6.75mm × 8文字 = 67.1mm で1行
    const option = { kanji: '花', context: '花あいうえおかきくけ。' };
    expect(textOf(getHomophoneOptionLines(option, 15, 86))).toEqual(['□あいうえおかきく', 'け。']);
    const punctuation = { kanji: '花', context: '花あいうえおかきく。' };
    expect(textOf(getHomophoneOptionLines(punctuation, 15, 86))).toEqual([
      '□あいうえおかき',
      'く。',
    ]);
  });

  it('高さは行数で増え、下線のぶんは空欄のある行にだけ足す', () => {
    const one = getHomophoneOptionLines({ kanji: '花', context: '花' }, 15, 86);
    const two = getHomophoneOptionLines({ kanji: '花', context: '花あいうえおかきくけ。' }, 15, 86);
    // 1行: 15 × 0.675 + 下線 0.529 + 選択肢の間 15 × 0.08
    expect(getHomophoneOptionHeight(one, 15)).toBeCloseTo(10.125 + 0.529 + 1.2, 2);
    expect(getHomophoneOptionHeight(two, 15) - getHomophoneOptionHeight(one, 15)).toBeCloseTo(
      10.125,
    );
  });
});
