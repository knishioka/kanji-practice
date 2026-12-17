/**
 * KanjiVG SVG取得ユーティリティ
 *
 * KanjiVG Project: https://kanjivg.tagaini.net/
 * License: Creative Commons Attribution-Share Alike 3.0
 * https://creativecommons.org/licenses/by-sa/3.0/
 */

import DOMPurify from 'dompurify';
import type { PrintMode, Question } from '../types';

const KANJIVG_BASE_URL = 'https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji';

// SVGキャッシュ
const svgCache = new Map<string, string>();

/**
 * 漢字のUnicodeコードポイントを5桁の16進数文字列に変換
 */
export function kanjiToCodePoint(kanji: string): string {
  const codePoint = kanji.codePointAt(0);
  if (!codePoint) return '';
  return codePoint.toString(16).padStart(5, '0');
}

/**
 * KanjiVGのSVG URLを生成
 */
export function getKanjiVGUrl(kanji: string): string {
  const codePoint = kanjiToCodePoint(kanji);
  return `${KANJIVG_BASE_URL}/${codePoint}.svg`;
}

/**
 * KanjiVGからSVGを取得（キャッシュ付き）
 */
export async function fetchKanjiVGSvg(kanji: string): Promise<string | null> {
  const cacheKey = kanji;

  if (svgCache.has(cacheKey)) {
    return svgCache.get(cacheKey)!;
  }

  try {
    const url = getKanjiVGUrl(kanji);
    const response = await fetch(url);

    if (!response.ok) {
      console.warn(`KanjiVG SVG not found for: ${kanji}`);
      return null;
    }

    const svgText = await response.text();
    const sanitized = DOMPurify.sanitize(svgText, {
      USE_PROFILES: { svg: true, svgFilters: true },
    });
    svgCache.set(cacheKey, sanitized);
    return sanitized;
  } catch (error) {
    console.error(`Error fetching KanjiVG SVG for ${kanji}:`, error);
    return null;
  }
}

/**
 * 複数の漢字のSVGを一括取得
 */
export async function fetchMultipleKanjiVGSvgs(kanjiList: string[]): Promise<Map<string, string>> {
  const results = new Map<string, string>();

  await Promise.all(
    kanjiList.map(async (kanji) => {
      const svg = await fetchKanjiVGSvg(kanji);
      if (svg) {
        results.set(kanji, svg);
      }
    }),
  );

  return results;
}

/**
 * SVGから画数を抽出
 */
export function extractStrokeCount(svgText: string): number {
  const matches = svgText.match(/id="kvg:[0-9a-f]+-s(\d+)"/g);
  if (!matches) return 0;
  return matches.length;
}

/**
 * KanjiVGのライセンス表記
 */
export const KANJIVG_LICENSE = {
  name: 'KanjiVG',
  url: 'https://kanjivg.tagaini.net/',
  license: 'CC BY-SA 3.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
};

/** 問題と解答で、太く描ける画だけを筆順の出題対象にする。 */
export function getHighlightedQuizStroke(quiz: Question['strokeQuiz']) {
  if (!quiz?.strokes?.[quiz.strokeNumber - 1]) return null;
  return { strokeNumber: quiz.strokeNumber, strokes: quiz.strokes };
}

/** KanjiVG の書き順データを使うモード（フッターに出典を表示する）。 */
export function usesKanjiVG(mode: PrintMode | undefined): boolean {
  return mode === 'strokeOrder' || mode === 'strokeSteps' || mode === 'strokeQuiz';
}

const PATH_TAG_PATTERN = /<path\b[^>]*>/g;
const STROKE_ID_PATTERN = /\bid="[^"]*-s(\d+)"/;
const PATH_D_PATTERN = /\sd="([^"]+)"/;

/**
 * KanjiVG の SVG から、各画の線（path の d 属性）を書き順に並べて取り出す。
 * 画の path は id が「kvg:06c34-s1」のように -s{画番号} で終わる。
 */
export function extractKanjiVGStrokes(svg: string): string[] {
  const strokes: { order: number; d: string }[] = [];
  for (const tag of svg.match(PATH_TAG_PATTERN) ?? []) {
    const order = tag.match(STROKE_ID_PATTERN)?.[1];
    const d = tag.match(PATH_D_PATTERN)?.[1];
    if (order && d) strokes.push({ order: Number(order), d });
  }
  return strokes.sort((a, b) => a.order - b.order).map((stroke) => stroke.d);
}
