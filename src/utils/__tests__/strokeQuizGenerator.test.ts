import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StrokeQuizQuestion } from '../../components/print/StrokeQuizQuestion';
import { generateAnswerRows } from '../answerSheet';
import { addStrokeQuiz, generateStrokeQuizQuestions, pickQuizStroke } from '../strokeQuizGenerator';

describe('pickQuizStroke', () => {
  it('3画以上の字では2画目から最後の画までを選ぶ', () => {
    expect(pickQuizStroke(10, 0)).toBe(2);
    expect(pickQuizStroke(10, 0.9999)).toBe(10);
    for (let i = 0; i < 50; i++) {
      const stroke = pickQuizStroke(5, i / 50);
      expect(stroke).toBeGreaterThanOrEqual(2);
      expect(stroke).toBeLessThanOrEqual(5);
    }
  });

  it('1・2画の字は最後の画を問う', () => {
    expect(pickQuizStroke(1, 0.5)).toBe(1);
    expect(pickQuizStroke(2, 0)).toBe(2);
  });
});

describe('generateStrokeQuizQuestions', () => {
  it('どの問題にも総画数以内の問う画が付く', () => {
    const questions = generateStrokeQuizQuestions(2, 8, false);
    expect(questions).toHaveLength(8);
    for (const question of questions) {
      const stroke = question.strokeQuiz?.strokeNumber ?? 0;
      expect(stroke).toBeGreaterThanOrEqual(1);
      expect(stroke).toBeLessThanOrEqual(question.kanji.strokeCount);
    }
  });

  it.each([
    { strokes: undefined, highlighted: false },
    { strokes: [], highlighted: false },
    { strokes: ['M0 5H10'], highlighted: false },
    { strokes: ['M0 5H10', 'M5 0V10'], highlighted: true },
  ])('指定の画を描けるときだけ問題と解答に筆順を表示する ($strokes)', ({
    strokes,
    highlighted,
  }) => {
    const [base] = generateStrokeQuizQuestions(1, 1, false);
    const question = {
      ...base,
      kanji: { ...base.kanji, char: '十', strokeCount: 2 },
      strokeQuiz: { strokeNumber: 2, strokes },
    };
    const html = renderToStaticMarkup(
      createElement(StrokeQuizQuestion, {
        question,
        questionNumber: 1,
        cellSize: 15,
      }),
    );
    expect(html.includes('太い線は')).toBe(highlighted);
    expect(html.includes('何画目')).toBe(highlighted);
    expect(html.includes('<svg')).toBe(highlighted);
    expect(html).toContain('総画数');
    if (!highlighted) expect(html).toContain('>十<');
    expect(generateAnswerRows([question], 'strokeQuiz', 8)[0].answer).toBe(
      highlighted ? '2画目・全部で2画' : '全部で2画',
    );
  });

  it('乱数を渡すと問う画が決まる', () => {
    const [question] = generateStrokeQuizQuestions(1, 1, false);
    expect(addStrokeQuiz([question], () => 0)[0].strokeQuiz).toEqual({
      strokeNumber: pickQuizStroke(question.kanji.strokeCount, 0),
    });
  });
});
