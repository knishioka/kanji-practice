import { describe, expect, it } from 'vitest';
import type { Question } from '../../types';
import { generateAnswerRows } from '../answerSheet';
import { getQuestionHeight } from '../layout';
import { groupQuestionsByPage, pageSizesLayout } from '../pagePacking';
import { generateQuestions } from '../questionGenerator';
import {
  buildSentenceCloze,
  describeSentenceWriting,
  getClozeLineWidth,
  getClozeSegmentWidth,
  getSentenceWritingSegments,
  splitClozeLines,
} from '../sentenceCloze';
import { getSentencePlainText, isKanjiChar } from '../sentenceRuby';

describe('buildSentenceCloze', () => {
  it('対象の漢字を含むルビの語を空欄にし、ほかのルビはそのまま残す', () => {
    expect(buildSentenceCloze('{綱引|つなひ}きを{見|み}る。', '引')).toEqual([
      { kind: 'blank', answer: '綱引', reading: 'つなひ' },
      { kind: 'text', text: 'き' },
      { kind: 'text', text: 'を' },
      { kind: 'ruby', text: '見', reading: 'み' },
      { kind: 'text', text: 'る' },
      { kind: 'text', text: '。' },
    ]);
  });

  it('対象の漢字がルビの語になければ undefined、例語だけの空欄にする', () => {
    expect(buildSentenceCloze('{山|やま}に{登|のぼ}る。', '川')).toBeUndefined();
    expect(buildSentenceCloze('ルビなし', '川')).toBeUndefined();
    const question = {
      kanji: { char: '川' },
      reading: 'かわ',
      example: { word: '小川', reading: 'おがわ' },
      sentence: '{山|やま}に{登|のぼ}る。',
    } as Question;
    expect(getSentenceWritingSegments(question)).toEqual([
      { kind: 'blank', answer: '小川', reading: 'おがわ' },
    ]);
  });

  it('解答ページには、よみを（ ）にした問題文と答えの語を出す', () => {
    const question = {
      kanji: { char: '引' },
      reading: 'ひ',
      sentence: 'ドアを{引|ひ}く。',
    } as Question;
    expect(describeSentenceWriting(question)).toEqual({ prompt: 'ドアを（ひ）く。', answer: '引' });
  });
});

describe('文の書き取りの折り返し', () => {
  it('行の幅を超える列は次の行へ送り、各行は紙面の幅に収まる', () => {
    const long = `${'あ'.repeat(40)}{雨|あめ}${'い'.repeat(40)}。`;
    const segments = buildSentenceCloze(long, '雨') ?? [];
    for (const cellSize of [12, 15, 20, 25]) {
      const lines = splitClozeLines(segments, cellSize);
      expect(lines.flat()).toEqual(segments);
      for (const line of lines) {
        const width = line.reduce((sum, s) => sum + getClozeSegmentWidth(s, cellSize), 0);
        expect(width).toBeLessThanOrEqual(getClozeLineWidth() + 1e-6);
      }
    }
    const question = { kanji: { char: '雨', strokeCount: 8 }, sentence: long } as Question;
    expect(getQuestionHeight(question, 'sentenceWriting', 25)).toBeGreaterThan(
      getQuestionHeight({ ...question, sentence: '{雨|あめ}。' }, 'sentenceWriting', 25),
    );
  });
});

describe('2列の幅での折り返し', () => {
  it('1行に入らない長い語の空欄は、マスを次の行へ分けて送る', () => {
    const segments = buildSentenceCloze('{蒸気機関車|じょうききかんしゃ}にのる。', '蒸') ?? [];
    const lines = splitClozeLines(segments, 22, 86);
    const blanks = lines.flat().filter((segment) => segment.kind === 'blank');
    expect(blanks.map((blank) => blank.answer)).toEqual(['蒸気機', '関車']);
    expect(blanks.map((blank) => blank.reading)).toEqual(['じょうききかんしゃ', '']);
    for (const line of lines) {
      const width = line.reduce((sum, s) => sum + getClozeSegmentWidth(s, 22), 0);
      expect(width).toBeLessThanOrEqual(getClozeLineWidth(86) + 1e-6);
    }
  });

  it('句点を行の先頭に置かず、直前の文字と一緒に送る', () => {
    // 15mm・幅77mm では1行に 8.25mm の文字が9つ入る
    const segments = buildSentenceCloze('{山|やま}あいうえおかき。', '山') ?? [];
    const lines = splitClozeLines(segments, 15, 86);
    for (const line of lines) expect(line[0]).not.toEqual({ kind: 'text', text: '。' });
    expect(lines.flat()).toEqual(segments);
  });
});

describe('generateQuestions: 文の書き取り', () => {
  it('どの学年でも、例文に出る漢字がページ内のほかの問題の答えと重ならない', () => {
    for (const grade of [1, 2, 3, 4, 5, 6] as const) {
      const layout = pageSizesLayout<Question>([10, 10, 10], 3);
      const questions = generateQuestions(
        grade,
        0,
        true,
        [],
        [],
        undefined,
        layout,
        'sentenceWriting',
      );
      expect(questions.length).toBeGreaterThan(0);
      for (const page of groupQuestionsByPage(questions, 10)) {
        for (const question of page) {
          const shown = new Set(
            Array.from(getSentencePlainText(question.sentence ?? '')).filter(isKanjiChar),
          );
          for (const other of page) {
            if (other === question) continue;
            expect(
              shown.has(other.kanji.char),
              `${grade}年 ${question.sentence} / ${other.kanji.char}`,
            ).toBe(false);
          }
        }
      }
    }
  });

  it('解答ページに文の答えが並ぶ', () => {
    const questions = generateQuestions(
      1,
      5,
      false,
      [],
      [],
      undefined,
      undefined,
      'sentenceWriting',
    );
    const rows = generateAnswerRows(questions, 'sentenceWriting', 5);
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(row.prompt).toMatch(/（[ぁ-ん]+）/);
      expect(row.answer).not.toBe('—');
    }
  });
});
