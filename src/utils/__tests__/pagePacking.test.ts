import { describe, expect, it } from 'vitest';
import type { Grade, PrintMode, Question } from '../../types';
import { generateAntonymQuestions } from '../antonymQuestionGenerator';
import { generateHomophoneQuestions } from '../homophoneQuestionGenerator';
import { calculateRowsPerPage } from '../layout';
import { generateOkuriganaQuestions } from '../okuriganaQuestionGenerator';
import {
  getQuestionUnitId,
  type PackUnit,
  packUnitsIntoPages,
  splitIntoPages,
  summarizePageRepeats,
} from '../pagePacking';
import { generateQuestions } from '../questionGenerator';
import { generateRadicalQuestions } from '../radicalQuestionGenerator';

function seededRng(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function unit(id: string, keys: string[] = [id], variants: string[] = [id]): PackUnit<string> {
  return { id, keys, variants };
}

/** 問題が紙面に出す・答えとして求める漢字。 */
function questionKeys(question: Question): string[] {
  if (question.antonymQuestion) {
    return [question.antonymQuestion.sourceKanji, question.antonymQuestion.answerKanji];
  }
  if (question.homophoneQuestion) {
    return question.homophoneQuestion.options.map((option) => option.kanji);
  }
  return [question.kanji.char];
}

/** 別の問題と漢字を共有していないか（同じ問題の繰り返しは除く）。 */
function sharesKanjiWithOtherQuestion(page: Question[]): boolean {
  const owners = new Map<string, string>();
  for (const question of page) {
    const id = getQuestionUnitId(question);
    for (const key of questionKeys(question)) {
      const owner = owners.get(key);
      if (owner !== undefined && owner !== id) return true;
      owners.set(key, id);
    }
  }
  return false;
}

describe('packUnitsIntoPages', () => {
  it('問題が足りるときは各ページを満杯にし、ページ内で重複させない', () => {
    const units = Array.from({ length: 30 }, (_, i) => unit(`k${i}`));
    const result = packUnitsIntoPages(units, {
      count: 33,
      pageSizes: [11],
      random: true,
      rng: seededRng(1),
    });
    expect(result).toHaveLength(33);
    for (const page of splitIntoPages(result, [11])) {
      expect(page).toHaveLength(11);
      expect(new Set(page).size).toBe(11);
    }
  });

  it('全問題を一巡するまで同じ問題を再出題しない', () => {
    const units = Array.from({ length: 20 }, (_, i) => unit(`k${i}`));
    const result = packUnitsIntoPages(units, {
      count: 40,
      pageSizes: [11],
      random: true,
      rng: seededRng(2),
    });
    expect(new Set(result.slice(0, 20)).size).toBe(20);
    const counts = new Map<string, number>();
    for (const id of result) counts.set(id, (counts.get(id) ?? 0) + 1);
    expect([...counts.values()].every((times) => times === 2)).toBe(true);
  });

  it('周の切れ目がページの途中にあっても、ページ内で重複させない', () => {
    // 13問の周を11問ページに詰めると、2ページ目の途中で周が切り替わる
    for (let seed = 1; seed <= 50; seed++) {
      const units = Array.from({ length: 13 }, (_, i) => unit(`k${i}`));
      const result = packUnitsIntoPages(units, {
        count: 44,
        pageSizes: [11],
        random: true,
        rng: seededRng(seed),
      });
      expect(result).toHaveLength(44);
      for (const page of splitIntoPages(result, [11])) {
        expect(new Set(page).size).toBe(page.length);
      }
    }
  });

  it('1ページ分に足りないときは満杯まで埋め、回数の差は1回まで・隣り合わせない', () => {
    const units = ['一', '二', '三'].map((id) => unit(id, [id], [`${id}a`, `${id}b`, `${id}c`]));
    const result = packUnitsIntoPages(units, {
      count: 11,
      pageSizes: [11],
      random: true,
      rng: seededRng(3),
    });
    expect(result).toHaveLength(11);
    const ids = result.map((variant) => variant[0]);
    for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
    const counts = ['一', '二', '三'].map((id) => ids.filter((x) => x === id).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    // 繰り返しでは別の例語を使う
    expect(result.filter((variant) => variant === '一a').length).toBeLessThanOrEqual(2);
    expect(result).toContain('一b');
  });

  it('同じ漢字を含む別の問題は、同じページに置かない', () => {
    // 遠→近 と 近→遠 は答えが互いの問題文に出るので同じページに置けない
    const units = [
      unit('遠-近', ['遠', '近']),
      unit('近-遠', ['近', '遠']),
      unit('高-低', ['高', '低']),
    ];
    const result = packUnitsIntoPages(units, {
      count: 6,
      pageSizes: [3],
      random: true,
      rng: seededRng(4),
    });
    expect(result).toHaveLength(6);
    for (const page of splitIntoPages(result, [3])) {
      expect(page.includes('遠-近') && page.includes('近-遠')).toBe(false);
    }
  });

  it('復習枠の問題を最初の周の先頭に置き、通常枠で重複させない', () => {
    const units = Array.from({ length: 15 }, (_, i) => unit(`k${i}`));
    const result = packUnitsIntoPages(units, {
      count: 11,
      pageSizes: [11],
      random: true,
      rng: seededRng(5),
      priorityIds: ['k7', 'k3'],
    });
    expect(result.slice(0, 2)).toEqual(['k7', 'k3']);
    expect(new Set(result).size).toBe(11);
  });

  it('ランダムでなければ元の順に並べる', () => {
    const units = ['a', 'b', 'c', 'd'].map((id) => unit(id));
    expect(packUnitsIntoPages(units, { count: 4, pageSizes: [4], random: false })).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });

  it('単位がないか問題数が0なら空配列を返す', () => {
    expect(packUnitsIntoPages([], { count: 5, pageSizes: [5], random: true })).toEqual([]);
    expect(packUnitsIntoPages([unit('a')], { count: 0, pageSizes: [5], random: true })).toEqual([]);
  });
});

describe('summarizePageRepeats', () => {
  it('繰り返しがなければ undefined、あれば種類数と回数の範囲を返す', () => {
    expect(summarizePageRepeats(['a', 'b', 'c'], [3])).toBeUndefined();
    expect(summarizePageRepeats(['a', 'b', 'a', 'b', 'a'], [5])).toEqual({
      distinct: 2,
      minTimes: 2,
      maxTimes: 3,
    });
  });
});

describe('全モードの生成結果（ページ単位）', () => {
  const grades: Grade[] = [1, 2, 3, 4, 5, 6];
  const cellSizes = [12, 15, 25];
  const PAGE_COUNT = 3;
  const generators: [PrintMode, (grade: Grade, count: number, pageSize: number) => Question[]][] = [
    ['writing', (g, c, p) => generateQuestions(g, c, true, [], [], undefined, [p])],
    ['radical', (g, c, p) => generateRadicalQuestions(g, c, true, [], [p])],
    ['okurigana', (g, c, p) => generateOkuriganaQuestions(g, c, true, [], [p])],
    ['homophone', (g, c, p) => generateHomophoneQuestions(g, c, true, [], [p])],
    ['antonym', (g, c, p) => generateAntonymQuestions(g, c, true, [], 'mixed', [p])],
  ];

  for (const [mode, generate] of generators) {
    it(`${mode}: 各ページが満杯で、別の問題と漢字を共有しない`, () => {
      for (const grade of grades) {
        for (const cellSize of cellSizes) {
          const pageSize = calculateRowsPerPage(cellSize, mode);
          const questions = generate(grade, pageSize * PAGE_COUNT, pageSize);
          if (questions.length === 0) continue;
          expect(questions).toHaveLength(pageSize * PAGE_COUNT);
          for (const page of splitIntoPages(questions, [pageSize])) {
            expect(page).toHaveLength(pageSize);
            expect(sharesKanjiWithOtherQuestion(page)).toBe(false);
            const ids = page.map(getQuestionUnitId);
            for (let i = 1; i < ids.length; i++) {
              // 繰り返しは1ページ分に足りないときだけ起き、隣り合わない
              if (new Set(ids).size > 1) expect(ids[i]).not.toBe(ids[i - 1]);
            }
          }
        }
      }
    });
  }

  it('漢字モードは学年の漢字が足りるので、ページ内の重複がない', () => {
    for (const grade of grades) {
      for (const cellSize of cellSizes) {
        const pageSize = calculateRowsPerPage(cellSize, 'reading');
        const questions = generateQuestions(grade, pageSize * PAGE_COUNT, true, [], [], undefined, [
          pageSize,
        ]);
        for (const page of splitIntoPages(questions, [pageSize])) {
          expect(new Set(page.map((q) => q.kanji.char)).size).toBe(page.length);
        }
      }
    }
  });

  it('重点漢字が1枚分に足りなくても満杯まで埋め、例語を変えて隣り合わせない', () => {
    const pageSize = calculateRowsPerPage(15, 'writing');
    const questions = generateQuestions(1, pageSize, true, [], ['山', '川', '大'], undefined, [
      pageSize,
    ]);
    expect(questions).toHaveLength(pageSize);
    const chars = questions.map((q) => q.kanji.char);
    for (let i = 1; i < chars.length; i++) expect(chars[i]).not.toBe(chars[i - 1]);
    const counts = ['山', '川', '大'].map((char) => chars.filter((c) => c === char).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    const words = questions.filter((q) => q.kanji.char === '大').map((q) => q.example?.word);
    expect(new Set(words).size).toBeGreaterThan(1);
  });
});
