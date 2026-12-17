/**
 * 部首問題生成ユーティリティ
 * 漢字の部首を答える問題を生成
 *
 * 30種の主要部首（漢検頻出）に限定して出題
 * 部首データを持つ漢字のみが出題対象
 */

import { getKanjiByGradeFiltered } from '../data/kanji';
import type { Grade, Question } from '../types';
import { type PackUnit, packUnitsIntoPages } from './pagePacking';
import { filterKanjiWithRadical, resolveRadical } from './radicalUtils';

/**
 * 部首問題を生成
 * @param grade - 対象学年
 * @param count - 生成する問題数
 * @param random - ランダム出題するか
 * @param excludedChars - 除外する漢字の配列
 * @returns 生成された問題配列
 */
export function generateRadicalQuestions(
  grade: Grade,
  count: number,
  random: boolean,
  excludedChars: string[] = [],
  pageSizes: readonly number[] = [count],
): Question[] {
  const kanjiPool = getKanjiByGradeFiltered([grade], excludedChars);
  // 部首データを持つ漢字のみが出題対象
  const units: PackUnit<Question>[] = filterKanjiWithRadical(kanjiPool).flatMap((kanji) => {
    const radical = resolveRadical(kanji);
    if (!radical) return [];
    return [
      {
        id: kanji.char,
        keys: [kanji.char],
        variants: [
          {
            kanji,
            reading: kanji.readings.on[0] || kanji.readings.kun[0] || '',
            radicalQuestion: {
              targetKanji: kanji.char,
              answerRadical: radical.char,
              answerRadicalName: radical.name,
            },
          },
        ],
      },
    ];
  });

  return packUnitsIntoPages(units, { count, pageSizes, random });
}

/**
 * 部首問題を生成可能かチェック
 * @param grade - 対象学年
 * @param excludedChars - 除外する漢字の配列
 * @returns 部首データを持つ漢字が存在するか
 */
export function canGenerateRadicalQuestions(grade: Grade, excludedChars: string[] = []): boolean {
  const kanjiPool = getKanjiByGradeFiltered([grade], excludedChars);
  const kanjiWithRadical = filterKanjiWithRadical(kanjiPool);
  return kanjiWithRadical.length > 0;
}

/**
 * 指定学年で部首問題に使用可能な漢字数を取得
 * @param grade - 対象学年
 * @param excludedChars - 除外する漢字の配列
 * @returns 部首データを持つ漢字の数
 */
export function getRadicalQuestionKanjiCount(grade: Grade, excludedChars: string[] = []): number {
  const kanjiPool = getKanjiByGradeFiltered([grade], excludedChars);
  return filterKanjiWithRadical(kanjiPool).length;
}
