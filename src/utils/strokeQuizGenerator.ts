/**
 * 筆順・画数クイズの生成
 * 漢字の問題（復習枠・ページ詰めを含む）を作り、各問に「何画目を問うか」を決める。
 */

import type { Question } from '../types';
import { generateQuestions } from './questionGenerator';

/**
 * 問う画を選ぶ。1画目は答えが分かりやすすぎるため、3画以上の字では2画目以降から選ぶ。
 * @param strokeCount - 総画数
 * @param random - 0以上1未満の乱数
 */
export function pickQuizStroke(strokeCount: number, random: number): number {
  if (strokeCount <= 2) return strokeCount;
  return 2 + Math.floor(random * (strokeCount - 1));
}

/** 生成済みの漢字の問題に、問う画を付ける。 */
export function addStrokeQuiz(questions: Question[], rng: () => number = Math.random): Question[] {
  return questions.map((question) => ({
    ...question,
    strokeQuiz: { strokeNumber: pickQuizStroke(question.kanji.strokeCount, rng()) },
  }));
}

/** 筆順・画数クイズを生成（引数は generateQuestions と同じ） */
export function generateStrokeQuizQuestions(
  ...args: Parameters<typeof generateQuestions>
): Question[] {
  return addStrokeQuiz(generateQuestions(...args));
}
