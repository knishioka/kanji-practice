import { describe, expect, it } from 'vitest';
import type { Grade, PrintMode, Question } from '../../types';
import { generateAntonymQuestions } from '../antonymQuestionGenerator';
import { generateConfusableQuestions } from '../confusableQuestionGenerator';
import { generateHomophoneQuestions } from '../homophoneQuestionGenerator';
import { createPageLayout, getPageContentHeight, getRowHeight } from '../layout';
import { generateOkuriganaQuestions } from '../okuriganaQuestionGenerator';
import {
  getQuestionUnitId,
  groupQuestionsByPage,
  type PackUnit,
  packUnitsIntoPages,
  pageSizesLayout,
  singlePageLayout,
  splitPageIntoColumns,
  summarizePageRepeats,
} from '../pagePacking';
import { generateQuestions } from '../questionGenerator';
import { generateRadicalQuestions } from '../radicalQuestionGenerator';
import { isKanjiChar } from '../sentenceRuby';
import { generateStrokeQuizQuestions } from '../strokeQuizGenerator';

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
  if (question.confusableQuestion) {
    // 紙面に出るまちがった語の字も、ほかの問題の答えと重ねない
    return [
      question.kanji.char,
      ...Array.from(question.confusableQuestion.wrongWord).filter(isKanjiChar),
    ];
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
    const pages = packUnitsIntoPages(units, {
      ...pageSizesLayout([11], 3),
      random: true,
      rng: seededRng(1),
    });
    expect(pages).toHaveLength(3);
    for (const page of pages) {
      expect(page).toHaveLength(11);
      expect(new Set(page).size).toBe(11);
    }
  });

  it('2列なら各列を満杯にし、左右の列をまたいでも重複させない', () => {
    const units = Array.from({ length: 30 }, (_, i) => unit(`k${i}`));
    const pages = packUnitsIntoPages(units, {
      ...pageSizesLayout([11, 12], 3),
      columns: 2,
      random: true,
      rng: seededRng(1),
    });
    expect(pages.map((page) => page.length)).toEqual([22, 24, 24]);
    for (const page of pages) expect(new Set(page).size).toBe(page.length);
  });

  it('高さが違う問題も列からはみ出さず、印刷時に詰めたときと同じ列に分かれる', () => {
    const heights = new Map(Array.from({ length: 40 }, (_, i) => [`k${i}`, 2 + ((i * 7) % 5)]));
    const heightOf = (id: string) => heights.get(id) ?? 0;
    const shortest = Math.min(...heights.values());
    for (let seed = 1; seed <= 30; seed++) {
      const pages = packUnitsIntoPages(
        [...heights.keys()].map((id) => unit(id)),
        {
          pageCount: 1,
          columns: 2,
          capacity: () => 20,
          heightOf,
          random: true,
          rng: seededRng(seed),
        },
      );
      const columns = splitPageIntoColumns(pages[0], { columns: 2, capacity: 20, heightOf });
      expect(columns.flat()).toEqual(pages[0]);
      for (const column of columns) {
        const used = column.reduce((sum, id) => sum + heightOf(id), 0);
        expect(used).toBeLessThanOrEqual(20);
        expect(20 - used).toBeLessThan(shortest);
      }
    }
  });

  it('まだ出していない問題が高さで入らないときは、短い問題を繰り返して埋めない', () => {
    const heights: Record<string, number> = { 短: 3, 長: 8, 中: 6 };
    const [page] = packUnitsIntoPages(
      ['短', '長', '中'].map((id) => unit(id)),
      { pageCount: 1, capacity: () => 14, heightOf: (id) => heights[id], random: false },
    );
    // 残り3に「短」をもう1度入れることはできるが、「中」がまだ出ていない
    expect(page).toEqual(['短', '長']);
  });

  it('全問題を一巡するまで同じ問題を再出題しない', () => {
    const units = Array.from({ length: 20 }, (_, i) => unit(`k${i}`));
    const result = packUnitsIntoPages(units, {
      ...pageSizesLayout([10], 4),
      random: true,
      rng: seededRng(2),
    }).flat();
    expect(new Set(result.slice(0, 20)).size).toBe(20);
    const counts = new Map<string, number>();
    for (const id of result) counts.set(id, (counts.get(id) ?? 0) + 1);
    expect([...counts.values()].every((times) => times === 2)).toBe(true);
  });

  it('周の切れ目がページの途中にあっても、ページ内で重複させない', () => {
    // 13問の周を11問ページに詰めると、2ページ目の途中で周が切り替わる
    for (let seed = 1; seed <= 50; seed++) {
      const units = Array.from({ length: 13 }, (_, i) => unit(`k${i}`));
      const pages = packUnitsIntoPages(units, {
        ...pageSizesLayout([11], 4),
        random: true,
        rng: seededRng(seed),
      });
      for (const page of pages) {
        expect(page).toHaveLength(11);
        expect(new Set(page).size).toBe(page.length);
      }
    }
  });

  it('1ページ分に足りないときは満杯まで埋め、回数の差は1回まで・隣り合わせない', () => {
    const units = ['一', '二', '三'].map((id) => unit(id, [id], [`${id}a`, `${id}b`, `${id}c`]));
    const [page] = packUnitsIntoPages(units, {
      ...singlePageLayout(11),
      random: true,
      rng: seededRng(3),
    });
    expect(page).toHaveLength(11);
    const ids = page.map((variant) => variant[0]);
    for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
    const counts = ['一', '二', '三'].map((id) => ids.filter((x) => x === id).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    // 繰り返しでは別の例語を使う
    expect(page.filter((variant) => variant === '一a').length).toBeLessThanOrEqual(2);
    expect(page).toContain('一b');
  });

  it('同じ漢字を含む別の問題は、同じページに置かない', () => {
    // 遠→近 と 近→遠 は答えが互いの問題文に出るので同じページに置けない
    const units = [
      unit('遠-近', ['遠', '近']),
      unit('近-遠', ['近', '遠']),
      unit('高-低', ['高', '低']),
    ];
    const pages = packUnitsIntoPages(units, {
      ...pageSizesLayout([3], 2),
      random: true,
      rng: seededRng(4),
    });
    for (const page of pages) {
      expect(page).toHaveLength(3);
      expect(page.includes('遠-近') && page.includes('近-遠')).toBe(false);
    }
  });

  it('復習枠の問題を最初の周の先頭に置き、通常枠で重複させない', () => {
    const units = Array.from({ length: 15 }, (_, i) => unit(`k${i}`));
    const [page] = packUnitsIntoPages(units, {
      ...singlePageLayout(11),
      random: true,
      rng: seededRng(5),
      priorityIds: ['k7', 'k3'],
    });
    expect(page.slice(0, 2)).toEqual(['k7', 'k3']);
    expect(new Set(page).size).toBe(11);
  });

  it('高さで詰めるときは、収まらない問題を飛ばして短い問題で埋める', () => {
    const heights: Record<string, number> = { a: 50, b: 50, c: 30, d: 10, e: 10 };
    const units = Object.keys(heights).map((id) => unit(id));
    const pages = packUnitsIntoPages(units, {
      pageCount: 2,
      capacity: () => 100,
      heightOf: (id) => heights[id],
      random: false,
    });
    expect(pages[0]).toEqual(['a', 'b']);
    expect(pages[1]).toEqual(['c', 'd', 'e', 'a']);
  });

  it('1問もページに入らない高さでも空のページは作らない', () => {
    const pages = packUnitsIntoPages([unit('a')], {
      pageCount: 1,
      capacity: () => 10,
      heightOf: () => 20,
      random: false,
    });
    expect(pages).toEqual([['a']]);
  });

  it('ランダムでなければ元の順に並べる', () => {
    const units = ['a', 'b', 'c', 'd'].map((id) => unit(id));
    expect(packUnitsIntoPages(units, { ...singlePageLayout(4), random: false }).flat()).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });

  it('単位がないか問題数が0なら空配列を返す', () => {
    expect(packUnitsIntoPages([], { ...singlePageLayout(5), random: true })).toEqual([]);
    expect(packUnitsIntoPages([unit('a')], { ...singlePageLayout(0), random: true })).toEqual([]);
  });
});

describe('summarizePageRepeats', () => {
  it('繰り返しがなければ undefined、あれば種類数と回数の範囲を返す', () => {
    expect(summarizePageRepeats([['a', 'b', 'c']])).toBeUndefined();
    expect(summarizePageRepeats([['a', 'b', 'a', 'b', 'a']])).toEqual({
      distinct: 2,
      minTimes: 2,
      maxTimes: 3,
    });
  });
});

describe('全モードの生成結果（ページ単位）', () => {
  const grades: Grade[] = [1, 2, 3, 4, 5, 6];
  const cellSizes = [12, 15, 18, 25];
  const PAGE_COUNT = 3;
  type Generate = (grade: Grade, layout: ReturnType<typeof createPageLayout>) => Question[];
  const kanjiModes: Generate = (g, l) => generateQuestions(g, 0, true, [], [], undefined, l);
  const generators: [PrintMode, Generate][] = [
    ['reading', kanjiModes],
    ['writing', kanjiModes],
    ['sentence', kanjiModes],
    ['strokeCount', kanjiModes],
    ['strokeOrder', kanjiModes],
    ['strokeSteps', kanjiModes],
    ['readingWriting', kanjiModes],
    [
      'sentenceWriting',
      (g, l) => generateQuestions(g, 0, true, [], [], undefined, l, 'sentenceWriting'),
    ],
    ['radical', (g, l) => generateRadicalQuestions(g, 0, true, [], l)],
    ['okurigana', (g, l) => generateOkuriganaQuestions(g, 0, true, [], l)],
    ['homophone', (g, l) => generateHomophoneQuestions(g, 0, true, [], l)],
    ['antonym', (g, l) => generateAntonymQuestions(g, 0, true, [], 'mixed', l)],
    ['confusable', (g, l) => generateConfusableQuestions(g, 0, true, [], l)],
    ['strokeQuiz', (g, l) => generateStrokeQuizQuestions(g, 0, true, [], [], undefined, l)],
  ];

  for (const [mode, generate] of generators) {
    it.each([
      'horizontal',
      'vertical',
    ] as const)(`${mode} %s: 2列・2段指定でも紙面に収まり、別の問題と漢字を共有しない`, (writingDirection) => {
      for (const grade of grades) {
        for (const cellSize of cellSizes) {
          const layout = createPageLayout(mode, cellSize, PAGE_COUNT, {
            writingDirection,
            sentencePracticeRows: 2,
            questionColumns: 2,
          });
          const pages = groupQuestionsByPage(generate(grade, layout), 1);
          pages.forEach((page, pageIndex) => {
            const room = layout.capacity(pageIndex);
            const columns = splitPageIntoColumns(page, { ...layout, capacity: room });
            expect(columns).toHaveLength(layout.columns);
            for (const column of columns) {
              expect(column.length).toBeGreaterThan(0);
              const used = column.reduce((sum, q) => sum + layout.heightOf(q), 0);
              expect(used).toBeLessThanOrEqual(room + 1e-6);
            }
            expect(sharesKanjiWithOtherQuestion(page)).toBe(false);
          });
        }
      }
    });

    it(`${mode}: 各ページが紙面に収まり、別の問題と漢字を共有しない`, () => {
      for (const grade of grades) {
        for (const cellSize of cellSizes) {
          const options = { sentencePracticeRows: 2 };
          const layout = createPageLayout(mode, cellSize, PAGE_COUNT, options);
          const questions = generate(grade, layout);
          if (questions.length === 0) continue;
          const pages = groupQuestionsByPage(questions, 1);
          expect(pages).toHaveLength(PAGE_COUNT);
          pages.forEach((page, pageIndex) => {
            const used = page.reduce((sum, q) => sum + layout.heightOf(q), 0);
            const room = getPageContentHeight(pageIndex, 1, mode);
            expect(used).toBeLessThanOrEqual(room + 1e-6);
            // 高さが一定のモードは、同じ高さの問題がもう1問入る余白を残さない
            if (!['sentence', 'homophone', 'strokeSteps', 'sentenceWriting'].includes(mode)) {
              expect(room - used).toBeLessThan(getRowHeight(cellSize, mode, options));
            }
            expect(sharesKanjiWithOtherQuestion(page)).toBe(false);
            const ids = page.map(getQuestionUnitId);
            if (new Set(ids).size > 1) {
              for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
            }
          });
        }
      }
    });
  }

  it('漢字モードは学年の漢字が足りるので、ページ内の重複がない', () => {
    for (const grade of grades) {
      for (const cellSize of cellSizes) {
        const layout = createPageLayout('reading', cellSize, PAGE_COUNT);
        const questions = generateQuestions(grade, 0, true, [], [], undefined, layout);
        for (const page of groupQuestionsByPage(questions, 1)) {
          expect(new Set(page.map((q) => q.kanji.char)).size).toBe(page.length);
        }
      }
    }
  });

  it('読み練習の2列は、どの学年・マスサイズでも1列の2倍の問題が重複なしで入る', () => {
    for (const grade of grades) {
      for (const cellSize of cellSizes) {
        const single = createPageLayout('reading', cellSize, 2);
        const double = createPageLayout('reading', cellSize, 2, { questionColumns: 2 });
        const pagesOf = (layout: typeof single) =>
          groupQuestionsByPage(generateQuestions(grade, 0, true, [], [], undefined, layout), 1);
        const expected = pagesOf(single).map((page) => page.length * 2);
        const pages = pagesOf(double);
        expect(pages.map((page) => page.length)).toEqual(expected);
        for (const page of pages) {
          expect(new Set(page.map((q) => q.kanji.char)).size).toBe(page.length);
        }
      }
    }
  });

  it('2枚目以降は見出しが小さいぶん、1枚目以上の問題が入る', () => {
    const layout = createPageLayout('writing', 15, 2);
    const questions = generateQuestions(2, 0, true, [], [], undefined, layout);
    const [first, second] = groupQuestionsByPage(questions, 1);
    expect(first.length).toBeGreaterThanOrEqual(13);
    expect(second.length).toBeGreaterThanOrEqual(first.length);
  });

  it('重点漢字が1枚分に足りなくても満杯まで埋め、例語を変えて隣り合わせない', () => {
    const layout = createPageLayout('writing', 15, 1);
    const questions = generateQuestions(1, 0, true, [], ['山', '川', '大'], undefined, layout);
    expect(questions.length).toBeGreaterThanOrEqual(13);
    const chars = questions.map((q) => q.kanji.char);
    for (let i = 1; i < chars.length; i++) expect(chars[i]).not.toBe(chars[i - 1]);
    const counts = ['山', '川', '大'].map((char) => chars.filter((c) => c === char).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    const words = questions.filter((q) => q.kanji.char === '大').map((q) => q.example?.word);
    expect(new Set(words).size).toBeGreaterThan(1);
  });
});
