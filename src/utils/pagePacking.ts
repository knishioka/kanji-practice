/**
 * プリント1枚ごとに問題を詰めるユーティリティ（全出題モード共通）
 *
 * 規則（優先順）:
 * 1. 別の問題と同じ漢字を、同じページで共有しない（重複・答えのばれ防止）。
 * 2. 各ページは高さの許す限り満杯に埋める。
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

/**
 * ページの数と大きさ。heightOf を省くと1問=1として、capacity を問題数として扱う。
 * columns が2以上なら、capacity は1列ぶんの大きさ。左の列から順に埋める。
 */
export interface PackLayout<T> {
  pageCount: number;
  columns?: number;
  capacity: (pageIndex: number) => number;
  heightOf?: (item: T) => number;
}

export interface PackOptions<T> extends PackLayout<T> {
  /** ランダム出題なら各周をシャッフルする。 */
  random: boolean;
  rng?: () => number;
  /** 最初の周の先頭に置く単位（復習枠など）。 */
  priorityIds?: readonly string[];
}

/** 浮動小数の誤差でちょうど収まる問題を落とさないための余裕。 */
const FIT_EPSILON = 1e-6;

function shuffle<T>(array: readonly T[], rng: () => number): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** 全体を問題数 count の1ページとして扱うレイアウト。 */
export function singlePageLayout<T>(count: number): PackLayout<T> {
  return { pageCount: count > 0 ? 1 : 0, capacity: () => count };
}

/** ページごとの問題数を指定するレイアウト（最後の値を以降のページにも使う）。 */
export function pageSizesLayout<T>(pageSizes: readonly number[], pageCount: number): PackLayout<T> {
  return {
    pageCount,
    capacity: (pageIndex) => pageSizes[Math.min(pageIndex, pageSizes.length - 1)] ?? 0,
  };
}

export function packUnitsIntoPages<T>(
  units: readonly PackUnit<T>[],
  {
    pageCount,
    columns = 1,
    capacity,
    heightOf = () => 1,
    random,
    rng = Math.random,
    priorityIds = [],
  }: PackOptions<T>,
): T[][] {
  const usable = units.filter((unit) => unit.variants.length > 0);
  if (usable.length === 0) return [];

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
  const nextVariant = (unit: PackUnit<T>) =>
    unit.variants[(uses.get(unit.id) ?? 0) % unit.variants.length];

  let cycle = newCycle(true);
  const pages: T[][] = [];

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
    const room = capacity(pageIndex);
    if (room <= 0) break;
    const items: T[] = [];
    /** ページ上の位置ごとの単位 id */
    const placed: string[] = [];
    /** 漢字 → それを使っている単位 id */
    const keyOwners = new Map<string, string>();
    /** 今の列で使った高さ */
    let used = 0;
    let column = 0;

    const isBlocked = (unit: PackUnit<T>) =>
      unit.keys.some((key) => {
        const owner = keyOwners.get(key);
        return owner !== undefined && owner !== unit.id;
      });
    const fits = (unit: PackUnit<T>) => used + heightOf(nextVariant(unit)) <= room + FIT_EPSILON;
    const isFresh = (unit: PackUnit<T>) =>
      !isBlocked(unit) && !placed.includes(unit.id) && fits(unit);

    const take = (unit: PackUnit<T>) => {
      const variant = nextVariant(unit);
      uses.set(unit.id, (uses.get(unit.id) ?? 0) + 1);
      cycle = cycle.filter((item) => item !== unit);
      placed.push(unit.id);
      for (const key of unit.keys) keyOwners.set(key, unit.id);
      used += Math.max(heightOf(variant), FIT_EPSILON);
      items.push(variant);
    };

    const pickNext = (): PackUnit<T> | undefined => {
      if (cycle.length === 0) cycle = newCycle(false);

      // 1. 今の周で、このページにまだ出ていない問題
      const inCycle = cycle.find(isFresh);
      if (inCycle) return inCycle;

      // 2. 周の残りがこのページで使えないなら、残りを持ち越したまま次の周を始める
      if (usable.some(isFresh)) {
        const leftover = cycle;
        cycle = [...leftover, ...newCycle(false).filter((unit) => !leftover.includes(unit))];
        return cycle.find(isFresh);
      }

      // まだ出していない問題が残っているなら、高さが合わないだけ。繰り返しで埋めずに列を終える
      const hasTallerFresh = usable.some(
        (unit) =>
          !isBlocked(unit) &&
          !placed.includes(unit.id) &&
          heightOf(nextVariant(unit)) <= room + FIT_EPSILON,
      );
      if (hasTallerFresh) return undefined;

      // 3. 1ページ分に足りない: 回数が少なく、直前の出題から最も離れた問題を繰り返す
      const nonBlocked = usable.filter((unit) => !isBlocked(unit) && fits(unit));
      if (nonBlocked.length === 0) return undefined;
      // 直前と同じ問題は、ほかに候補があれば選ばない
      const notAdjacent = nonBlocked.filter((unit) => unit.id !== placed[placed.length - 1]);
      const repeatable = notAdjacent.length > 0 ? notAdjacent : nonBlocked;
      const distance = (unit: PackUnit<T>) => {
        const last = placed.lastIndexOf(unit.id);
        return last === -1 ? Number.POSITIVE_INFINITY : placed.length - last;
      };
      return repeatable.reduce((a, b) => {
        const usesA = uses.get(a.id) ?? 0;
        const usesB = uses.get(b.id) ?? 0;
        if (usesA !== usesB) return usesB < usesA ? b : a;
        const distA = distance(a);
        const distB = distance(b);
        if (distA !== distB) return distB > distA ? b : a;
        return (order.get(b.id) ?? 0) < (order.get(a.id) ?? 0) ? b : a;
      });
    };

    for (;;) {
      const next = pickNext();
      if (next) {
        take(next);
        continue;
      }
      // この列にはもう入らない。次の列へ移る（同じ漢字を避ける規則はページ全体で続ける）
      if (items.length === 0 || column + 1 >= columns) break;
      column++;
      used = 0;
    }
    // 1問も入らない大きさでも、空のページは作らない
    if (items.length === 0) take(cycle[0] ?? usable[0]);

    pages.push(items);
  }

  return pages;
}

/**
 * 1ページの問題を、packUnitsIntoPages が詰めたときと同じ列に分ける。
 * 列に入らなくなった問題から次の列へ送る。入りきらない分は最後の列に残す。
 */
export function splitPageIntoColumns<T>(
  items: readonly T[],
  {
    columns,
    capacity,
    heightOf,
  }: { columns: number; capacity: number; heightOf: (item: T) => number },
): T[][] {
  const result: T[][] = Array.from({ length: Math.max(1, columns) }, () => []);
  let column = 0;
  let used = 0;
  for (const item of items) {
    const height = heightOf(item);
    if (
      result[column].length > 0 &&
      used + height > capacity + FIT_EPSILON &&
      column + 1 < result.length
    ) {
      column++;
      used = 0;
    }
    result[column].push(item);
    used += Math.max(height, FIT_EPSILON);
  }
  return result;
}

/** 問題が紙面に出す・答えとして求める漢字（出題順）。答え合わせの記録や重複判定に使う。 */
export function getQuestionKanjiChars(question: Question): string[] {
  if (question.antonymQuestion) {
    return [question.antonymQuestion.sourceKanji, question.antonymQuestion.answerKanji];
  }
  if (question.homophoneQuestion) {
    return question.homophoneQuestion.options.map((option) => option.kanji);
  }
  return [question.kanji.char];
}

/** 生成済みの問題から、packUnitsIntoPages で使った単位 id と同じ値を復元する。 */
export function getQuestionUnitId(question: Question): string {
  if (question.antonymQuestion) {
    return `${question.antonymQuestion.sourceKanji}-${question.antonymQuestion.answerKanji}`;
  }
  if (question.homophoneQuestion) return question.homophoneQuestion.reading;
  return question.kanji.char;
}

/** ページの配列を1列に並べ、各問題に何枚目か（0始まり）を記録する。 */
export function flattenPages(pages: readonly Question[][]): Question[] {
  return pages.flatMap((page, pageIndex) =>
    page.map((question) => ({ ...question, page: pageIndex })),
  );
}

/**
 * 生成済みの問題を、生成時に決めたページごとに分ける。
 * page を持たない問題（以前のバージョンで保存されたもの）は fallbackPageSize ごとに区切る。
 */
export function groupQuestionsByPage(
  questions: readonly Question[],
  fallbackPageSize: number,
): Question[][] {
  const size = Math.max(1, fallbackPageSize);
  const pages: Question[][] = [];
  questions.forEach((question, index) => {
    const page = question.page ?? Math.floor(index / size);
    pages[page] ??= [];
    pages[page].push(question);
  });
  return pages.filter((page) => page !== undefined);
}

/**
 * 1ページ内で同じ問題が繰り返されているときの要約（画面の注記用）。
 * 繰り返しがなければ undefined。
 */
export function summarizePageRepeats(
  pages: readonly (readonly string[])[],
): { distinct: number; minTimes: number; maxTimes: number } | undefined {
  const repeated = pages.find((page) => new Set(page).size < page.length);
  if (!repeated) return undefined;
  const counts = new Map<string, number>();
  for (const id of repeated) counts.set(id, (counts.get(id) ?? 0) + 1);
  const times = [...counts.values()];
  return {
    distinct: counts.size,
    minTimes: Math.min(...times),
    maxTimes: Math.max(...times),
  };
}

/**
 * 問題の単位をページに詰め、何枚目かを記録した問題の列を返す。
 * layout を省くと、count 問を1ページとして扱う。
 */
export function packQuestions(
  units: readonly PackUnit<Question>[],
  {
    count,
    random,
    layout,
    priorityIds,
  }: {
    count: number;
    random: boolean;
    layout?: PackLayout<Question>;
    priorityIds?: readonly string[];
  },
): Question[] {
  return flattenPages(
    packUnitsIntoPages(units, { ...(layout ?? singlePageLayout(count)), random, priorityIds }),
  );
}
