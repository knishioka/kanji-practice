/**
 * 送りがな問題生成ユーティリティ
 * 正しい送りがなを書く問題を生成
 */

import { getKanjiByGradeFiltered } from '../data/kanji';
import type { Grade, Kanji, Question } from '../types';
import { type PackUnit, packUnitsIntoPages } from './pagePacking';

/**
 * 配列をシャッフル（Fisher-Yates）
 */
function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * 送りがなデータを持つ漢字をフィルタリング
 */
function getKanjiWithOkurigana(
  kanjiPool: Kanji[],
): { kanji: Kanji; example: NonNullable<Kanji['okuriganaExamples']>[number] }[] {
  const results: { kanji: Kanji; example: NonNullable<Kanji['okuriganaExamples']>[number] }[] = [];

  for (const kanji of kanjiPool) {
    if (kanji.okuriganaExamples && kanji.okuriganaExamples.length > 0) {
      for (const example of kanji.okuriganaExamples) {
        results.push({ kanji, example });
      }
    }
  }

  return results;
}

/**
 * 送りがな問題を生成
 * @param grade - 対象学年
 * @param count - 生成する問題数
 * @param random - ランダム出題するか
 * @param excludedChars - 除外する漢字の配列
 * @returns 生成された問題配列
 */
export function generateOkuriganaQuestions(
  grade: Grade,
  count: number,
  random: boolean,
  excludedChars: string[] = [],
  pageSizes: readonly number[] = [count],
): Question[] {
  const kanjiPool = getKanjiByGradeFiltered([grade], excludedChars);
  // 同じ漢字の送りがな例は1つの単位にまとめ、繰り返すときに別の語を使う
  const units: PackUnit<Question>[] = kanjiPool.flatMap((kanji) => {
    const examples = getKanjiWithOkurigana([kanji]).map(({ example }) => ({
      kanji,
      reading: example.reading,
      okuriganaQuestion: {
        stem: example.stem,
        answer: example.okurigana,
        fullWord: example.word,
        hint: example.reading,
      },
    }));
    if (examples.length === 0) return [];
    return [
      { id: kanji.char, keys: [kanji.char], variants: random ? shuffleArray(examples) : examples },
    ];
  });

  return packUnitsIntoPages(units, { count, pageSizes, random });
}

/**
 * 送りがな問題を生成可能かチェック
 * @param grade - 対象学年
 * @param excludedChars - 除外する漢字の配列
 * @returns 送りがなデータを持つ漢字が存在するか
 */
export function canGenerateOkuriganaQuestions(grade: Grade, excludedChars: string[] = []): boolean {
  const kanjiPool = getKanjiByGradeFiltered([grade], excludedChars);
  const okuriganaData = getKanjiWithOkurigana(kanjiPool);
  return okuriganaData.length > 0;
}
