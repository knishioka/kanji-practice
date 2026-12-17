import { describe, expect, it } from 'vitest';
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
  it('どの問題にも総画数以内の問う画が付き、解答ページに画と総画数が出る', () => {
    const questions = generateStrokeQuizQuestions(2, 8, false);
    expect(questions).toHaveLength(8);
    for (const question of questions) {
      const stroke = question.strokeQuiz?.strokeNumber ?? 0;
      expect(stroke).toBeGreaterThanOrEqual(1);
      expect(stroke).toBeLessThanOrEqual(question.kanji.strokeCount);
    }
    const rows = generateAnswerRows(questions, 'strokeQuiz', 8);
    expect(rows[0].answer).toBe(
      `${questions[0].strokeQuiz?.strokeNumber}画目・全部で${questions[0].kanji.strokeCount}画`,
    );
  });

  it('乱数を渡すと問う画が決まる', () => {
    const [question] = generateStrokeQuizQuestions(1, 1, false);
    expect(addStrokeQuiz([question], () => 0)[0].strokeQuiz).toEqual({
      strokeNumber: pickQuizStroke(question.kanji.strokeCount, 0),
    });
  });
});
