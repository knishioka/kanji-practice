import { describe, expect, it } from 'vitest';
import type { Question } from '../../types';
import { extractKanjiVGStrokes, usesKanjiVG } from '../kanjiVG';
import {
  calculateModeMaxPracticeCount,
  calculateRowsPerPage,
  getPageFooterHeight,
  getQuestionHeight,
  getStrokeStepLineCount,
} from '../layout';

// KanjiVG の SVG（「十」）を簡略化したもの。画の path は id が -s{画番号} で終わる。
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 109 109">
<g id="kvg:StrokePaths_05341"><g id="kvg:05341" kvg:element="十">
<path id="kvg:05341-s2" kvg:type="㇑" d="M53.12,13.5c1.13,1.13,1.75,2.5,1.75,4.25c0,8.75,0.12,76.38,0.12,80.5"/>
<path d="M14.5,50.12c2.25,0.5,4.75,0.53,7.38,0.25" id="kvg:05341-s1" kvg:type="㇐"/>
</g></g>
<g id="kvg:StrokeNumbers_05341"><text transform="matrix(1 0 0 1 8.5 46)">1</text></g>
</svg>`;

describe('extractKanjiVGStrokes', () => {
  it('画の path を、属性の順番によらず画番号の順に取り出す', () => {
    expect(extractKanjiVGStrokes(SVG)).toEqual([
      'M14.5,50.12c2.25,0.5,4.75,0.53,7.38,0.25',
      'M53.12,13.5c1.13,1.13,1.75,2.5,1.75,4.25c0,8.75,0.12,76.38,0.12,80.5',
    ]);
  });

  it('画の path がなければ空配列', () => {
    expect(extractKanjiVGStrokes('<svg></svg>')).toEqual([]);
  });
});

describe('書き順ステップのレイアウト', () => {
  it('KanjiVG を使うモードはフッターに出典行が加わる', () => {
    expect(usesKanjiVG('strokeSteps')).toBe(true);
    expect(getPageFooterHeight('strokeSteps')).toBe(getPageFooterHeight('strokeOrder'));
    expect(getPageFooterHeight('strokeSteps')).toBeGreaterThan(getPageFooterHeight('writing'));
  });

  it('ステップ図は 15mm で1行16個、20mm で12個まで並び、超えると折り返す', () => {
    expect(getStrokeStepLineCount(16, 15)).toBe(1);
    expect(getStrokeStepLineCount(17, 15)).toBe(2);
    expect(getStrokeStepLineCount(12, 20)).toBe(1);
    expect(getStrokeStepLineCount(13, 20)).toBe(2);
  });

  it('1問の高さは折り返し行数で決まり、実測（15mm・1行 28.67mm、20mm・2行 49.17mm）以上', () => {
    const question = (strokeCount: number) => ({ kanji: { strokeCount } }) as Question;
    // 1行: 9 + 1.5 + 15 + 3.175。2行: 2 × 12 + 0.5（行の間のすき間は1つ）+ 1.5 + 20 + 3.175
    expect(getQuestionHeight(question(8), 'strokeSteps', 15)).toBeCloseTo(28.675);
    expect(getQuestionHeight(question(16), 'strokeSteps', 20)).toBeCloseTo(49.175);
    expect(getQuestionHeight(question(8), 'strokeSteps', 15)).toBeGreaterThanOrEqual(28.67);
    expect(getQuestionHeight(question(16), 'strokeSteps', 20)).toBeGreaterThanOrEqual(49.17);
  });

  it('15mm で図が1行の問題は1枚目に8問入る', () => {
    expect(calculateRowsPerPage(15, 'strokeSteps')).toBe(8);
  });

  it('2段目の練習マスは番号の幅を除いた横幅いっぱいまで', () => {
    // 180 - 6 - 3 = 171mm → 15mm のマスなら (171 + 0.5) / 15.5 = 11
    expect(calculateModeMaxPracticeCount('strokeSteps', 15)).toBe(11);
  });
});
