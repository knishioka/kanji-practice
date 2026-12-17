/**
 * プリント1枚ごとに問題を詰めるユーティリティ（全出題モード共通）
 *
 * 規則（優先順）:
 * 1. 別の問題と同じ漢字を、同じページで共有しない（重複・答えのばれ防止）。
 * 2. 各ページは指定数まで満杯に埋める。
 * 3. 全問題を一巡するまで同じ問題を再出題しない（網羅性）。
 * 4. 問題が1ページ分に足りない場合だけ、ページ内で同じ問題を繰り返す。
 *    その際は出題回数の差を最小にし、同じ問題をできるだけ離し、別の例語を使う。
 */

import type { Question } from '../types';

export interface PackUnit<T> {
  /** 問題の単位（通常は対象漢字、対義語は向き付きペア、同音異字は読み）。 */
  id: string;
  /** この問題が紙面に出す・答えとして求める漢字。別の単位と同じページで共有しない。 */
  keys: readonly string[];
  /** 出題のたびに順に使う版（例語違いなど）。1つ以上必要。 */
  variants: readonly T[];
}

export interface PackOptions {
  /** 生成する問題の総数。 */
  count: number;
  /** ページごとの問題数。最後の値を以降のページにも使う。 */
  pageSizes: readonly number[];
  /** ランダム出題なら各周をシャッフルする。 */
  random: boolean;
  rng?: () => number;
  /** 最初の周の先頭に置く単位（復習枠など）。 */
  priorityIds?: readonly string[];
}

function shuffle<T>(array: readonly T[], rng: () => number): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** ページごとの問題数の列から、index 番目のページの問題数を返す。 */
export function getPageSize(pageSizes: readonly number[], pageIndex: number): number {
  if (pageSizes.length === 0) return 1;
  return Math.max(1, pageSizes[Math.min(pageIndex, pageSizes.length - 1)]);
}

/** 問題列をページごとに区切る（packUnitsIntoPages と同じ区切り方）。 */
export function splitIntoPages<T>(items: readonly T[], pageSizes: readonly number[]): T[][] {
  const pages: T[][] = [];
  let start = 0;
  while (start < items.length) {
    const size = getPageSize(pageSizes, pages.length);
    pages.push(items.slice(start, start + size));
    start += size;
  }
  return pages;
}

export function packUnitsIntoPages<T>(
  units: readonly PackUnit<T>[],
  { count, pageSizes, random, rng = Math.random, priorityIds = [] }: PackOptions,
): T[] {
  const usable = units.filter((unit) => unit.variants.length > 0);
  if (usable.length === 0 || count <= 0) return [];

  const uses = new Map<string, number>();
  const order = new Map(usable.map((unit, index) => [unit.id, index]));
  const priority = new Set(priorityIds);
  const priorityUnits = priorityIds
    .map((id) => usable.find((unit) => unit.id === id))
    .filter((unit): unit is PackUnit<T> => unit !== undefined);

  const newCycle = (first: boolean): PackUnit<T>[] => {
    const rest = first ? usable.filter((unit) => !priority.has(unit.id)) : usable;
    const ordered = random ? shuffle(rest, rng) : [...rest];
    return first ? [...priorityUnits, ...ordered] : ordered;
  };

  let cycle = newCycle(true);
  const result: T[] = [];

  for (let pageIndex = 0; result.length < count; pageIndex++) {
    const size = getPageSize(pageSizes, pageIndex);
    /** ページ上の位置ごとの単位 id */
    const placed: string[] = [];
    /** 漢字 → それを使っている単位 id */
    const keyOwners = new Map<string, string>();

    const isBlocked = (unit: PackUnit<T>) =>
      unit.keys.some((key) => {
        const owner = keyOwners.get(key);
        return owner !== undefined && owner !== unit.id;
      });
    const isOnPage = (unit: PackUnit<T>) => placed.includes(unit.id);
    const isFresh = (unit: PackUnit<T>) => !isBlocked(unit) && !isOnPage(unit);

    const take = (unit: PackUnit<T>) => {
      const used = uses.get(unit.id) ?? 0;
      uses.set(unit.id, used + 1);
      cycle = cycle.filter((item) => item !== unit);
      placed.push(unit.id);
      for (const key of unit.keys) keyOwners.set(key, unit.id);
      result.push(unit.variants[used % unit.variants.length]);
    };

    while (placed.length < size && result.length < count) {
      if (cycle.length === 0) cycle = newCycle(false);

      // 1. 今の周で、このページにまだ出ていない問題
      const inCycle = cycle.find(isFresh);
      if (inCycle) {
        take(inCycle);
        continue;
      }

      // 2. 周の残りがこのページで使えないなら、残りを持ち越したまま次の周を始める
      if (usable.some(isFresh)) {
        const leftover = cycle;
        cycle = [...leftover, ...newCycle(false).filter((unit) => !leftover.includes(unit))];
        const next = cycle.find(isFresh);
        if (next) {
          take(next);
          continue;
        }
      }

      // 3. 1ページ分に足りない: 回数が少なく、直前の出題から最も離れた問題を繰り返す
      const nonBlocked = usable.filter((unit) => !isBlocked(unit));
      if (nonBlocked.length === 0) break;
      // 直前と同じ問題は、ほかに候補があれば選ばない
      const notAdjacent = nonBlocked.filter((unit) => unit.id !== placed[placed.length - 1]);
      const repeatable = notAdjacent.length > 0 ? notAdjacent : nonBlocked;
      const distance = (unit: PackUnit<T>) => {
        const last = placed.lastIndexOf(unit.id);
        return last === -1 ? Number.POSITIVE_INFINITY : placed.length - last;
      };
      const best = repeatable.reduce((a, b) => {
        const usesA = uses.get(a.id) ?? 0;
        const usesB = uses.get(b.id) ?? 0;
        if (usesA !== usesB) return usesB < usesA ? b : a;
        const distA = distance(a);
        const distB = distance(b);
        if (distA !== distB) return distB > distA ? b : a;
        return (order.get(b.id) ?? 0) < (order.get(a.id) ?? 0) ? b : a;
      });
      take(best);
    }

    if (placed.length === 0) break;
  }

  return result;
}

/**
 * 1ページ内で同じ漢字が繰り返されているときの要約（画面の注記用）。
 * 繰り返しがなければ undefined。
 */
export function summarizePageRepeats(
  targets: readonly string[],
  pageSizes: readonly number[],
): { distinct: number; minTimes: number; maxTimes: number } | undefined {
  const pages = splitIntoPages(targets, pageSizes);
  const repeatedPages = pages.filter((page) => new Set(page).size < page.length);
  if (repeatedPages.length === 0) return undefined;
  const counts = new Map<string, number>();
  for (const target of repeatedPages[0]) counts.set(target, (counts.get(target) ?? 0) + 1);
  const times = [...counts.values()];
  return {
    distinct: counts.size,
    minTimes: Math.min(...times),
    maxTimes: Math.max(...times),
  };
}

/** 生成済みの問題から、packUnitsIntoPages で使った単位 id と同じ値を復元する。 */
export function getQuestionUnitId(question: Question): string {
  if (question.antonymQuestion) {
    return `${question.antonymQuestion.sourceKanji}-${question.antonymQuestion.answerKanji}`;
  }
  if (question.homophoneQuestion) return question.homophoneQuestion.reading;
  return question.kanji.char;
}
