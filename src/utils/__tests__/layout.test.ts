import { describe, expect, it } from 'vitest';
import {
  A4,
  ANTONYM_LAYOUT,
  CELL_SIZE,
  ROW_LAYOUT,
  SENTENCE_LAYOUT,
  STROKE_ORDER_LAYOUT,
  WRITING_MODE_SAFE_WIDTH_MM,
} from '../../constants/print';
import { allKanji } from '../../data/kanji';
import { practiceSentences } from '../../data/practiceSentences';
import type { PrintMode, Question } from '../../types';
import {
  calculateAnswerRowsPerPage,
  calculateColumnsPerRow,
  calculateMaxPracticeColumns,
  calculateMaxSentencePracticeRows,
  calculateModeMaxPracticeCount,
  calculateModePracticeCount,
  calculateRecommendedPracticeColumns,
  calculateRowsPerPage,
  calculateSafePracticeCount,
  createPageLayout,
  getConfusableWordColumnWidth,
  getMiniTestPageCounts,
  getMiniTestPages,
  getOkuriganaLayout,
  getPageContentHeight,
  getPageSize,
  getQuestionColumnCount,
  getQuestionColumnWidth,
  getQuestionHeight,
  getRowHeight,
  getStrokeQuizLayout,
  getVerticalBandHeight,
  getVerticalClozeLines,
  getVerticalMiniTestLayout,
  getVerticalSentenceLines,
  splitRows,
} from '../layout';
import { createAllowedKanjiSet, createGradeAppropriateSentence } from '../questionGenerator';
import { getClozeLineWidth } from '../sentenceCloze';

describe('layout utilities', () => {
  describe('縦書き', () => {
    it('全学年の長い例文も写経と文の書き取りの段内で折り返す', () => {
      const options = {
        writingDirection: 'vertical',
        sentencePracticeRows: 3,
        questionColumns: 2,
      } as const;
      const failures = new Set<string>();
      for (const kanji of allKanji) {
        const allowed = createAllowedKanjiSet(kanji.grade);
        for (const source of practiceSentences[kanji.char] ?? kanji.sentences) {
          const sentence = createGradeAppropriateSentence(source, kanji, allowed, {
            allowNounPhrase: true,
          });
          if (!sentence) continue;
          const question = { kanji, sentence, reading: '' };
          for (let size = CELL_SIZE.MIN; size <= CELL_SIZE.MAX; size++) {
            const copy = createPageLayout('sentence', size, 1, options);
            const cloze = createPageLayout('sentenceWriting', size, 1, options);
            const height = getVerticalBandHeight('sentenceWriting', cloze.columns);
            if (
              copy.heightOf(question) > copy.capacity(0) ||
              cloze.heightOf(question) > cloze.capacity(0)
            )
              failures.add('幅 ' + sentence);
            for (const line of getVerticalClozeLines(question, size, height)) {
              if (
                line.reduce((sum, item) => sum + item.length, 0) >
                getClozeLineWidth(height) + 1e-6
              )
                failures.add('高さ ' + sentence);
              for (const { segment, length } of line) {
                if (segment.kind === 'blank' && length < segment.answer.length * size * 0.9)
                  failures.add('空欄 ' + sentence);
              }
            }
          }
        }
      }
      expect([...failures]).toEqual([]);
    });
    it('縦書きは問題と解答をA4横置きにし、四辺の余白は変えない', () => {
      expect(getPageSize('vertical')).toEqual({
        orientation: 'landscape',
        width: 297,
        height: 210,
        contentWidth: 267,
        contentHeight: 180,
      });
      expect(getPageSize()).toEqual({
        orientation: 'portrait',
        width: 210,
        height: 297,
        contentWidth: 180,
        contentHeight: 267,
      });
      expect(calculateAnswerRowsPerPage('解答', 'vertical')).toBeLessThan(
        calculateAnswerRowsPerPage('解答'),
      );
    });
    it('段ごとの幅は267mmで、縦書きの行数見積もりがページの収容数と一致する', () => {
      const options = { writingDirection: 'vertical', questionColumns: 2 } as const;
      const layout = createPageLayout('reading', 15, 2, options);
      expect(layout.columns).toBe(2);
      expect(layout.capacity(0)).toBe(A4.SAFE_CONTENT_HEIGHT_MM);
      expect(layout.capacity(1)).toBe(layout.capacity(0));
      expect(calculateRowsPerPage(15, 'reading', options)).toBe(14);
      expect(calculateRowsPerPage(15, 'writing', options)).toBe(14);
      expect(getVerticalBandHeight('reading', 2) * 2).toBeLessThan(
        getPageContentHeight(0, 2, 'reading', 'vertical'),
      );
    });
    it('例文写経ではふりがな付きの語を分断せず、行頭に句点を置かない', () => {
      const lines = getVerticalSentenceLines('あいう{学校|がっこう}。', 25);
      expect(lines.map((line) => line.flatMap((word) => word.chars).join(''))).toEqual([
        'あいう',
        '学校。',
      ]);
      expect(lines[1][0].reading).toBe('がっこう');
      expect(calculateMaxSentencePracticeRows(25, 'vertical')).toBe(3);
    });
    it('縦書きの混合・単独どちらの用紙でも読みの枠を語の下に確保する', () => {
      for (const mixed of [true, false]) {
        const reading = getVerticalMiniTestLayout('reading', mixed, []);
        const writing = getVerticalMiniTestLayout('writing', mixed, []);
        expect(reading.width).toBeGreaterThanOrEqual(15 + 3);
        expect(reading.height - reading.promptHeight).toBeGreaterThanOrEqual(80);
        expect(writing.width).toBeGreaterThanOrEqual(15);
        expect(writing.height - writing.promptHeight).toBeGreaterThanOrEqual(15);
      }
    });
    it('ミニテストは1〜50問で読みを1段、書きを最大2段に収め、問題順を変えない', () => {
      expect(getMiniTestPageCounts(0, 'vertical')).toEqual([]);
      for (let total = 1; total <= 50; total++) {
        const items = Array.from({ length: total }, (_, i) => ({
          id: i,
          miniTest: {
            section: i < Math.ceil(total / 2) ? ('reading' as const) : ('writing' as const),
            points: 1,
          },
        }));
        const pages = getMiniTestPages(items, 'vertical');
        expect(pages.flat()).toEqual(items);
        expect(pages).toHaveLength(total <= 13 ? 1 : total <= 26 ? 2 : 3);
        expect(getMiniTestPages(items, 'horizontal')).toHaveLength(total <= 25 ? 1 : 2);
        for (const page of pages) {
          expect(page.length).toBeGreaterThan(0);
          const reading = page.filter((item) => item.miniTest.section === 'reading');
          expect(reading.length).toBeLessThanOrEqual(13);
          if (pages.length > 1) expect([0, page.length]).toContain(reading.length);
        }
      }
    });
    it('例語が不足したときも、実際の読み・書きの境目で改ページする', () => {
      const reading = { miniTest: { section: 'reading' as const, points: 2 } };
      const writing = { miniTest: { section: 'writing' as const, points: 2 } };
      const questions = [...Array(24).fill(reading), ...Array(25).fill(writing)];
      expect(getMiniTestPages(questions, 'vertical').map((page) => page.length)).toEqual([
        12, 12, 25,
      ]);
      expect(getMiniTestPages(questions, 'horizontal').map((page) => page.length)).toEqual([
        24, 25,
      ]);
    });
    it('書きは2段まで使い、読みは段を切らず語の下に解答欄を置く', () => {
      const rows = Array.from({ length: 25 }, (_, i) => i + 1);
      const reading = getVerticalMiniTestLayout('reading', false, rows.slice(0, 13)).bands;
      const writing = getVerticalMiniTestLayout('writing', false, rows).bands;
      expect(reading.map((band) => band.length)).toEqual([13]);
      expect(writing.map((band) => band.length)).toEqual([13, 12]);
      expect(reading.flat()).toEqual(rows.slice(0, 13));
      expect(writing.flat()).toEqual(rows);
      expect(splitRows(rows)).toEqual(writing);
      expect(
        getVerticalMiniTestLayout('writing', true, rows.slice(0, 6)).bands.map(
          (band) => band.length,
        ),
      ).toEqual([3, 3]);
      expect(getVerticalMiniTestLayout('reading', true, []).bands).toEqual([]);
    });
  });
  it('筆順・画数クイズの文字と解答欄をマスに合わせ、間隔は固定する', () => {
    expect(getStrokeQuizLayout(20, true)).toEqual({
      labelSize: 6.4,
      boxSize: 16,
      fallbackSize: 14,
      cellGap: 1,
      groupGap: 6,
    });
    expect(getStrokeQuizLayout(10, false).groupGap).toBe(0);
    expect(getStrokeQuizLayout(10, true)).toEqual({
      labelSize: 3.2,
      boxSize: 8,
      fallbackSize: 7,
      cellGap: 1,
      groupGap: 6,
    });
  });

  it('誤字直しの語欄はマスサイズに応じて6文字分の幅を確保する', () => {
    expect(getConfusableWordColumnWidth(15)).toBeCloseTo(54);
    expect(getConfusableWordColumnWidth(25)).toBeCloseTo(90);
  });

  describe('問題の2列化', () => {
    it('1列の幅は、1列なら180mm、2列なら間の8mmを除いた半分', () => {
      expect(getQuestionColumnWidth(1)).toBe(180);
      expect(getQuestionColumnWidth(2)).toBe(86);
    });

    it('対応モードだけが2列になり、ほかのモードは指定しても1列のまま', () => {
      expect(getQuestionColumnCount('reading', 25, 2)).toBe(2);
      expect(getQuestionColumnCount('homophone', 25, 2)).toBe(2);
      expect(getQuestionColumnCount('reading', 15, 1)).toBe(1);
      expect(getQuestionColumnCount('reading', 15)).toBe(1);
      expect(getQuestionColumnCount('writing', 15, 2)).toBe(1);
    });

    it('文の書き取りは22mmまで2列、23mm以上は1列', () => {
      expect(getQuestionColumnCount('sentenceWriting', 22, 2)).toBe(2);
      expect(getQuestionColumnCount('sentenceWriting', 23, 2)).toBe(1);
    });

    it('2列では、幅が狭いぶん折り返して1問が高くなる', () => {
      const question = {
        kanji: { char: '雨' },
        sentence: `{雨|あめ}がふったので、かさをもっていえにかえる。`,
      } as Question;
      const single = getQuestionHeight(question, 'sentenceWriting', 15);
      const double = getQuestionHeight(question, 'sentenceWriting', 15, { questionColumns: 2 });
      // 3行: 3 × 15 × 1.3 + 2 × 1.5 + 3.175
      expect(single).toBeCloseTo(15 * 1.3 * 2 + 1.5 + 3.175);
      expect(double).toBeCloseTo(15 * 1.3 * 3 + 3 + 3.175);
    });

    it('2列の問題数は1列のちょうど2倍', () => {
      for (let cellSize = CELL_SIZE.MIN; cellSize <= CELL_SIZE.MAX; cellSize++) {
        for (const pageIndex of [0, 1]) {
          const rows = calculateRowsPerPage(cellSize, 'reading', undefined, pageIndex);
          expect(calculateRowsPerPage(cellSize, 'reading', { questionColumns: 2 }, pageIndex)).toBe(
            rows * 2,
          );
        }
      }
      expect(calculateRowsPerPage(15, 'reading', { questionColumns: 2 })).toBe(26);
      expect(calculateRowsPerPage(15, 'writing', { questionColumns: 2 })).toBe(13);
    });
  });

  describe('calculateRowsPerPage', () => {
    // 1枚目で問題を並べられる高さ: 267 - 見出し21.43 - フッター6.35 = 239.22mm
    it.each<[PrintMode, number, number]>([
      // [モード, マスサイズ, 1枚目の問題数]  1問の高さ(mm)
      ['writing', 15, 13], // 15 + 3.175 → 239.22 / 18.175 = 13.2
      ['reading', 15, 13], // 15 + 2.117 → 13.97
      ['radical', 15, 13],
      ['okurigana', 15, 13],
      ['antonym', 15, 13],
      // 書き順はフッターに出典行が加わり 267 - 21.43 - 10.58 = 234.99mm
      ['strokeOrder', 15, 12], // 15 + 3.175 → 12.9
      ['strokeOrder', 12, 13], // 情報欄3行が14.8mm: 14.8 + 3.175（12 + 3.175 ではない）→ 13.1
      ['strokeCount', 15, 10], // 15 × 1.36 + 3.175 = 23.575 → 10.1
      ['readingWriting', 15, 7], // 15 × 2 + 3.704 → 7.1
      ['homophone', 12, 5], // 12 × 1.395 + 3 × (12 × 0.755 + 0.529) = 45.5 → 5.3
      ['homophone', 15, 4], // 56.5 → 4.2
      ['homophone', 20, 3], // 74.8 → 3.2
      // 1ページ分の端数を切り上げると1問減るサイズ
      ['readingWriting', 13, 8], // 29.704 → 8.05
      ['readingWriting', 18, 6], // 39.704 → 6.03
      ['readingWriting', 22, 5], // 47.704 → 5.01
      ['sentenceWriting', 18, 9], // 18 × 1.3 + 3.175 = 26.575 → 9.002
      ['strokeQuiz', 18, 11], // 234.99 / 21.175 = 11.1
      ['strokeSteps', 18, 7], // 33.475 → 7.02
    ])('%sモード %imm は1枚目に%i問', (mode, cellSize, expected) => {
      expect(calculateRowsPerPage(cellSize, mode)).toBe(expected);
    });

    it.each<[PrintMode, number, number]>([
      ['reading', 23, 10], // 252.18 / 25.117 = 10.04
      ['writing', 22, 10], // 252.18 / 25.175 = 10.02
      ['confusable', 22, 10],
      ['radical', 22, 10],
      ['okurigana', 22, 10],
      ['antonym', 22, 10],
      ['sentenceWriting', 19, 9], // 27.875 → 9.05
    ])('%sモード %imm は2枚目に%i問', (mode, cellSize, expected) => {
      expect(calculateRowsPerPage(cellSize, mode, undefined, 1)).toBe(expected);
    });

    it('2枚目以降は見出しが小さい（8.47mm）ぶん多く入る', () => {
      // 267 - 8.47 - 6.35 = 252.18mm → 書き練習 12mm は 252.18 / 15.175 = 16.6 → 16問
      expect(calculateRowsPerPage(12, 'writing')).toBe(15);
      expect(calculateRowsPerPage(12, 'writing', undefined, 1)).toBe(16);
    });

    it('タイトルが2行に折り返すと1枚目の問題を並べられる高さが減る', () => {
      expect(calculateRowsPerPage(15, 'writing', { titleLines: 2 })).toBe(12);
    });

    it('should calculate fewer rows for sentence mode', () => {
      // cellSize 15mm × 2.3 + 9.525mm = 44.025mm per row（ふりがなパディング含む）
      // 239.22 / 44.025 = 5.43 → 5 rows（options を省略すると N=1 で計算される）
      expect(calculateRowsPerPage(15, 'sentence')).toBe(5);
    });

    it.each<[number, number, number]>([
      // [マスサイズ, 練習行数, 問題数]  15 × (1.3 + N) + 9.525
      [15, 2, 4], // 59.025mm → 4.05
      [15, 3, 3], // 74.025mm → 3.2
      [12, 3, 3], // 61.125mm → 3.9
      [25, 3, 2], // 117.025mm → 2.04
    ])('sentenceモード cellSize=%i × practiceRows=%i で%i問/ページ', (cellSize, rows, expected) => {
      expect(calculateRowsPerPage(cellSize, 'sentence', { sentencePracticeRows: rows })).toBe(
        expected,
      );
    });

    it('should return at least 1 row even for large cell sizes', () => {
      const rows = calculateRowsPerPage(250, 'writing');
      expect(rows).toBeGreaterThanOrEqual(1);
    });

    it('should return more rows for smaller cell sizes', () => {
      const smallRows = calculateRowsPerPage(12, 'writing');
      const largeRows = calculateRowsPerPage(25, 'writing');
      expect(smallRows).toBeGreaterThan(largeRows);
    });
  });

  describe('calculateMaxPracticeColumns', () => {
    it('should calculate max columns for default cell size', () => {
      // Safe width: 175mm, cellSize: 15mm
      // 175 / 15 - 1 = 10.6 → 10 columns
      const maxCols = calculateMaxPracticeColumns(15);
      expect(maxCols).toBe(10);
    });

    it('should return fewer columns for larger cell sizes', () => {
      // 175 / 25 - 1 = 6
      const maxCols = calculateMaxPracticeColumns(25);
      expect(maxCols).toBe(6);
    });

    it('should return more columns for smaller cell sizes', () => {
      // 175 / 12 - 1 = 13.58 → 13
      const maxCols = calculateMaxPracticeColumns(12);
      expect(maxCols).toBe(13);
    });

    it('should return at least 3 columns (minimum)', () => {
      const maxCols = calculateMaxPracticeColumns(100);
      expect(maxCols).toBeGreaterThanOrEqual(3);
    });
  });

  describe('calculateRecommendedPracticeColumns', () => {
    it('should return about 70% of max columns', () => {
      const max = calculateMaxPracticeColumns(15);
      const recommended = calculateRecommendedPracticeColumns(15);
      expect(recommended).toBeLessThanOrEqual(max);
      expect(recommended).toBeGreaterThanOrEqual(3);
    });

    it('should cap at 8 columns', () => {
      const recommended = calculateRecommendedPracticeColumns(12);
      expect(recommended).toBeLessThanOrEqual(8);
    });

    it('should return at least 3 columns', () => {
      const recommended = calculateRecommendedPracticeColumns(25);
      expect(recommended).toBeGreaterThanOrEqual(3);
    });
  });

  describe('calculateColumnsPerRow', () => {
    it('should calculate columns for default cell size', () => {
      // 175 / 15 = 11.6 → 11
      const cols = calculateColumnsPerRow(15);
      expect(cols).toBe(11);
    });

    it('should return fewer columns for larger cells', () => {
      const cols = calculateColumnsPerRow(25);
      expect(cols).toBe(7);
    });
  });

  describe('getRowHeight (sentence + practiceRows)', () => {
    it('optionsを省略した場合は N=1', () => {
      // cellSize 15 × 2.3 + 9.525 = 44.025mm
      expect(getRowHeight(15, 'sentence')).toBeCloseTo(44.025);
    });

    it('practiceRows=1 で 44.025mm (cellSize=15)', () => {
      expect(getRowHeight(15, 'sentence', { sentencePracticeRows: 1 })).toBeCloseTo(44.025);
    });

    it('practiceRows=2 で 59.025mm (cellSize=15)', () => {
      expect(getRowHeight(15, 'sentence', { sentencePracticeRows: 2 })).toBeCloseTo(59.025);
    });

    it('practiceRows=3 で 74.025mm (cellSize=15)', () => {
      expect(getRowHeight(15, 'sentence', { sentencePracticeRows: 3 })).toBeCloseTo(74.025);
    });

    it('文が2行に折り返すと、お手本行と練習行が2倍になる (実測 25mm × N=2: 167mm)', () => {
      const question = { sentence: 'あいうえおかきくけこ。' } as Question; // 11字 > 25mm の1行7マス
      expect(getQuestionHeight(question, 'sentence', 25, { sentencePracticeRows: 2 })).toBeCloseTo(
        25 * (0.3 + 2 * 3) + 9.525,
      );
    });
  });

  describe('実測した1問の高さ（問題間の余白を含む）とのずれ', () => {
    const homophone = (options: number) =>
      ({
        homophoneQuestion: {
          reading: 'カ',
          options: Array.from({ length: options }, () => ({ kanji: '火', context: '火をけす。' })),
        },
      }) as unknown as Question;
    const plain = {} as Question;
    const oneLine = {
      kanji: { char: '山' },
      reading: 'やま',
      example: { word: '山', reading: 'やま' },
    } as Question;

    // 小さすぎると紙からはみ出し、大きすぎるともう1問入る余白が残る
    it.each<[string, PrintMode, Question, number, number]>([
      ['読み', 'reading', plain, 23, 25.115],
      ['書き', 'writing', plain, 22, 25.173],
      ['読み書き', 'readingWriting', plain, 22, 47.699],
      ['文の書き取り', 'sentenceWriting', oneLine, 18, 26.57],
      ['画数', 'strokeCount', plain, 12, 19.49],
      ['画数', 'strokeCount', plain, 15, 23.57],
      ['画数', 'strokeCount', plain, 25, 37.17],
      ['書き順', 'strokeOrder', plain, 12, 17.97],
      ['書き順', 'strokeOrder', plain, 15, 18.17],
      ['書き順', 'strokeOrder', plain, 25, 28.17],
      ['同音異字（選択肢2）', 'homophone', homophone(2), 12, 35.91],
      ['同音異字（選択肢2）', 'homophone', homophone(2), 15, 44.63],
      ['同音異字（選択肢2）', 'homophone', homophone(2), 25, 73.67],
      ['同音異字（選択肢3）', 'homophone', homophone(3), 12, 45.5],
      ['同音異字（選択肢3）', 'homophone', homophone(3), 15, 56.48],
      ['同音異字（選択肢3）', 'homophone', homophone(3), 25, 93.06],
    ])('%s: %s は実測以上で、差は0.05mm以内', (_, mode, question, cellSize, measured) => {
      const estimated = getQuestionHeight(question, mode, cellSize);
      expect(estimated).toBeGreaterThanOrEqual(measured);
      expect(estimated - measured).toBeLessThan(0.05);
    });
  });

  it('例文写経（12mm・練習2行）は実測 49.113mm 以上で、差は0.05mm以内', () => {
    const estimated = getRowHeight(12, 'sentence', { sentencePracticeRows: 2 });
    expect(estimated).toBeGreaterThanOrEqual(49.113);
    expect(estimated - 49.113).toBeLessThan(0.05);
  });

  describe('calculateMaxSentencePracticeRows', () => {
    it('cellSize=12 で 3 を返す (教育的上限で抑制)', () => {
      expect(calculateMaxSentencePracticeRows(12)).toBe(SENTENCE_LAYOUT.EDU_MAX_PRACTICE_ROWS);
    });

    it('cellSize=15 で 3 を返す', () => {
      expect(calculateMaxSentencePracticeRows(15)).toBe(SENTENCE_LAYOUT.EDU_MAX_PRACTICE_ROWS);
    });

    it('cellSize=20 で 3 を返す', () => {
      expect(calculateMaxSentencePracticeRows(20)).toBe(SENTENCE_LAYOUT.EDU_MAX_PRACTICE_ROWS);
    });

    it('cellSize=25 で 3 を返す (A4制約と教育上限が両方満たされるギリギリ)', () => {
      expect(calculateMaxSentencePracticeRows(25)).toBe(SENTENCE_LAYOUT.EDU_MAX_PRACTICE_ROWS);
    });

    it('常に MIN_PRACTICE_ROWS (=1) 以上を返す', () => {
      // 極端に大きい cellSize でも下限を保つ
      expect(calculateMaxSentencePracticeRows(200)).toBeGreaterThanOrEqual(
        SENTENCE_LAYOUT.MIN_PRACTICE_ROWS,
      );
    });
  });

  describe('sentenceモード A4 fitting × practiceRows', () => {
    const availableHeight = getPageContentHeight(0);
    const cellSizes = [CELL_SIZE.MIN, CELL_SIZE.DEFAULT, 18, 20, 22, CELL_SIZE.MAX];
    const practiceRowsRange = [1, 2, 3];

    for (const cellSize of cellSizes) {
      for (const practiceRows of practiceRowsRange) {
        it(`cellSize=${cellSize}mm × practiceRows=${practiceRows} で MIN_QUESTIONS_PER_PAGE 以上が収まる`, () => {
          const rowHeight = getRowHeight(cellSize, 'sentence', {
            sentencePracticeRows: practiceRows,
          });
          const rowsPerPage = calculateRowsPerPage(cellSize, 'sentence', {
            sentencePracticeRows: practiceRows,
          });

          // 教育要件: A4 1ページに最低2問
          expect(rowsPerPage).toBeGreaterThanOrEqual(SENTENCE_LAYOUT.MIN_QUESTIONS_PER_PAGE);
          // はみ出し防止
          expect(rowsPerPage * rowHeight).toBeLessThanOrEqual(availableHeight);
        });
      }
    }
  });

  describe('calculateSafePracticeCount', () => {
    it('should return requested columns if within limit', () => {
      const count = calculateSafePracticeCount(15, 5);
      expect(count).toBe(5);
    });

    it('should cap columns to safe maximum', () => {
      // 175 / 15 - 2 = 9.6 → 9
      const count = calculateSafePracticeCount(15, 20);
      expect(count).toBe(9);
    });

    it('should return smaller value for larger cell sizes', () => {
      // 175 / 25 - 2 = 5
      const count = calculateSafePracticeCount(25, 10);
      expect(count).toBe(5);
    });
  });

  describe('getOkuriganaLayout', () => {
    it('全例の送りがなと読みが欄内に収まり、マス数で答えを示さない', () => {
      for (const { reading, okurigana } of allKanji.flatMap((k) => k.okuriganaExamples ?? [])) {
        const { count, readingSize, readingWidth } = getOkuriganaLayout(15, reading.length);
        expect(count).toBe(3);
        expect(count).toBeGreaterThanOrEqual(okurigana.length);
        expect(readingSize * reading.length).toBeLessThanOrEqual(readingWidth);
      }
    });
  });

  // A4収まりテスト
  describe('A4 fitting tests', () => {
    // PrintMode に値を追加したとき、ここでコンパイルエラーになる（単一の定義源）
    const modeCheck: Record<PrintMode, true> = {
      reading: true,
      writing: true,
      strokeCount: true,
      strokeOrder: true,
      strokeSteps: true,
      sentenceWriting: true,
      confusable: true,
      strokeQuiz: true,
      sentence: true,
      homophone: true,
      radical: true,
      okurigana: true,
      antonym: true,
      readingWriting: true,
      miniTest: true,
    };
    const allModes = Object.keys(modeCheck) as PrintMode[];
    const cellSizes = [CELL_SIZE.MIN, CELL_SIZE.DEFAULT, CELL_SIZE.MAX]; // 12, 15, 25

    describe('高さ方向 - 全モードがA4に収まる', () => {
      const availableHeight = getPageContentHeight(0);

      for (const mode of allModes) {
        for (const cellSize of cellSizes) {
          it(`${mode}モード (${cellSize}mm) が高さ${availableHeight}mmに収まる`, () => {
            const rowsPerPage = calculateRowsPerPage(cellSize, mode);

            // 1行以上入ることを確認
            expect(rowsPerPage).toBeGreaterThanOrEqual(1);

            // rowsPerPage * rowHeight がavailableHeightを超えないことを確認
            const totalHeight = rowsPerPage * getRowHeight(cellSize, mode);
            expect(totalHeight).toBeLessThanOrEqual(availableHeight);
          });
        }
      }
    });

    describe('幅方向 - 全モードがA4に収まる', () => {
      for (const cellSize of cellSizes) {
        it(`書き練習モード (${cellSize}mm) - お手本+練習マスが幅${WRITING_MODE_SAFE_WIDTH_MM}mmに収まる`, () => {
          const maxCols = calculateMaxPracticeColumns(cellSize);
          // お手本1マス + 練習マス
          const totalWidth = cellSize + maxCols * cellSize;
          expect(totalWidth).toBeLessThanOrEqual(WRITING_MODE_SAFE_WIDTH_MM + cellSize); // 余裕を持たせる
        });

        it(`送りがなモード (${cellSize}mm) - 読み・漢字・送りがなが横に収まる`, () => {
          const { count, boxSize, readingWidth } = getOkuriganaLayout(cellSize, 5);
          const totalWidth =
            ROW_LAYOUT.NUMBER_WIDTH_MM +
            3 * ROW_LAYOUT.GAP_MM +
            readingWidth +
            cellSize +
            count * boxSize +
            (count - 1) * ROW_LAYOUT.CELL_GAP_MM;
          expect(count).toBeGreaterThanOrEqual(3);
          expect(totalWidth).toBeLessThanOrEqual(A4.SAFE_CONTENT_WIDTH_MM);
        });

        it(`例文写経モード (${cellSize}mm) - 1行の文字がA4幅に収まる`, () => {
          const cols = calculateColumnsPerRow(cellSize);
          const totalWidth = cols * cellSize;
          expect(totalWidth).toBeLessThanOrEqual(WRITING_MODE_SAFE_WIDTH_MM);
        });
      }
    });

    describe('問題数の整合性', () => {
      for (const mode of allModes) {
        it(`${mode}モード - 1ページの問題数が正の整数`, () => {
          for (const cellSize of cellSizes) {
            const rows = calculateRowsPerPage(cellSize, mode);
            expect(rows).toBeGreaterThanOrEqual(1);
            expect(Number.isInteger(rows)).toBe(true);
          }
        });
      }

      it('セルサイズが大きくなると問題数が減る', () => {
        for (const mode of allModes) {
          const smallCellRows = calculateRowsPerPage(CELL_SIZE.MIN, mode);
          const largeCellRows = calculateRowsPerPage(CELL_SIZE.MAX, mode);
          expect(smallCellRows).toBeGreaterThanOrEqual(largeCellRows);
        }
      });
    });

    describe('境界値テスト', () => {
      it('最小セルサイズ(12mm)で全モードが少なくとも1行入る', () => {
        for (const mode of allModes) {
          const rows = calculateRowsPerPage(CELL_SIZE.MIN, mode);
          expect(rows).toBeGreaterThanOrEqual(1);
        }
      });

      it('最大セルサイズ(25mm)で全モードが少なくとも1行入る', () => {
        for (const mode of allModes) {
          const rows = calculateRowsPerPage(CELL_SIZE.MAX, mode);
          expect(rows).toBeGreaterThanOrEqual(1);
        }
      });

      it('極端に大きいセルサイズでも1行は入る', () => {
        for (const mode of allModes) {
          const rows = calculateRowsPerPage(200, mode);
          expect(rows).toBeGreaterThanOrEqual(1);
        }
      });
    });
  });
});

describe('calculateModeMaxPracticeCount（1行の幅）', () => {
  const { NUMBER_WIDTH_MM, GAP_MM, CELL_GAP_MM, WORD_WIDTH_RATIO, INDENT_MM } = ROW_LAYOUT;
  const cells = (count: number, cellSize: number) =>
    count * cellSize + Math.max(0, count - 1) * CELL_GAP_MM;
  const rowWidth: Record<
    'writing' | 'readingWriting' | 'strokeOrder' | 'antonym',
    (c: number, n: number) => number
  > = {
    writing: (c, n) => NUMBER_WIDTH_MM + GAP_MM + c * WORD_WIDTH_RATIO + GAP_MM + cells(n + 1, c),
    readingWriting: (c, n) =>
      INDENT_MM + NUMBER_WIDTH_MM + GAP_MM + c * WORD_WIDTH_RATIO + GAP_MM + cells(n + 1, c),
    strokeOrder: (c, n) =>
      NUMBER_WIDTH_MM +
      GAP_MM +
      c +
      GAP_MM +
      STROKE_ORDER_LAYOUT.INFO_WIDTH_MM +
      GAP_MM +
      cells(n, c),
    antonym: (c, n) =>
      NUMBER_WIDTH_MM +
      GAP_MM +
      c * ANTONYM_LAYOUT.LABEL_WIDTH_RATIO +
      GAP_MM +
      c +
      GAP_MM +
      c * ANTONYM_LAYOUT.SYMBOL_RATIO +
      GAP_MM +
      c +
      GAP_MM +
      cells(n, c),
  };

  for (const mode of ['writing', 'readingWriting', 'strokeOrder', 'antonym'] as const) {
    it(`${mode}: どのマスサイズでも最大マス数の行が180mmに収まり、1マス増やすとはみ出す`, () => {
      for (let cellSize = CELL_SIZE.MIN; cellSize <= CELL_SIZE.MAX; cellSize++) {
        const max = calculateModeMaxPracticeCount(mode, cellSize);
        expect(max).toBeGreaterThanOrEqual(1);
        expect(rowWidth[mode](cellSize, max)).toBeLessThanOrEqual(A4.SAFE_CONTENT_WIDTH_MM);
        expect(rowWidth[mode](cellSize, max + 1)).toBeGreaterThan(A4.SAFE_CONTENT_WIDTH_MM);
      }
    });
  }

  it('書き順は15mmで7マス、12mmで10マス、25mmで4マス', () => {
    expect(calculateModeMaxPracticeCount('strokeOrder', 15)).toBe(7);
    expect(calculateModeMaxPracticeCount('strokeOrder', 12)).toBe(10);
    expect(calculateModeMaxPracticeCount('strokeOrder', 25)).toBe(4);
  });

  it('対義語・類義語は15mmで6マス、12mmで8マス、25mmで2マス', () => {
    expect(calculateModeMaxPracticeCount('antonym', 15)).toBe(6);
    expect(calculateModeMaxPracticeCount('antonym', 12)).toBe(8);
    expect(calculateModeMaxPracticeCount('antonym', 25)).toBe(2);
  });

  it('要求数が上限以下ならそのまま、超えたら上限に丸める', () => {
    expect(calculateModePracticeCount('strokeOrder', 15, 5)).toBe(5);
    expect(calculateModePracticeCount('strokeOrder', 15, 12)).toBe(7);
    expect(calculateModePracticeCount('writing', 15, 20)).toBe(
      calculateModeMaxPracticeCount('writing', 15),
    );
  });
});
