/**
 * 対義語・類義語問題生成ユーティリティ
 * 漢字の対義語または類義語を答える問題を生成
 */

import { getKanjiByGradeFiltered } from '../data/kanji';
import type { Grade, Kanji, Question } from '../types';
import { type PackUnit, packUnitsIntoPages } from './pagePacking';

interface AntonymPair {
  source: Kanji;
  target: Kanji;
  type: 'antonym' | 'synonym';
}

/**
 * 指定学年の漢字から対義語・類義語ペアを抽出
 */
function extractPairs(kanjiPool: Kanji[]): AntonymPair[] {
  const pairs: AntonymPair[] = [];
  const charToKanji = new Map(kanjiPool.map((k) => [k.char, k]));

  for (const kanji of kanjiPool) {
    // 対義語
    if (kanji.antonyms) {
      for (const ant of kanji.antonyms) {
        const targetKanji = charToKanji.get(ant);
        // 学年範囲内の漢字のみ
        if (targetKanji) {
          pairs.push({
            source: kanji,
            target: targetKanji,
            type: 'antonym',
          });
        }
      }
    }
    // 類義語
    if (kanji.synonyms) {
      for (const syn of kanji.synonyms) {
        const targetKanji = charToKanji.get(syn);
        if (targetKanji) {
          pairs.push({
            source: kanji,
            target: targetKanji,
            type: 'synonym',
          });
        }
      }
    }
  }

  return pairs;
}

/**
 * 対義語・類義語問題を生成
 * @param grade - 対象学年
 * @param count - 生成する問題数
 * @param random - ランダム出題するか
 * @param excludedChars - 除外する漢字の配列
 * @param questionType - 出題タイプ（対義語/類義語/混合）
 * @returns 生成された問題配列
 */
export function generateAntonymQuestions(
  grade: Grade,
  count: number,
  random: boolean,
  excludedChars: string[] = [],
  questionType: 'antonym' | 'synonym' | 'mixed' = 'mixed',
  pageSizes: readonly number[] = [count],
): Question[] {
  // 学年に応じた漢字プールを取得
  const kanjiPool = getKanjiByGradeFiltered([grade], excludedChars);

  // ペアを抽出し、問題タイプでフィルタ
  const pairs = extractPairs(kanjiPool).filter(
    (pair) => questionType === 'mixed' || pair.type === questionType,
  );

  // 方向を区別した問題を単位にする（遠→近 と 近→遠 は別の問題）。
  // 出題字と答えの字を keys にして、同じページで答えがほかの問題に印刷されないようにする。
  const units: PackUnit<Question>[] = pairs.map((pair) => ({
    id: `${pair.source.char}-${pair.target.char}`,
    keys: [pair.source.char, pair.target.char],
    variants: [
      {
        kanji: pair.source,
        reading: pair.source.readings.on[0] || pair.source.readings.kun[0] || '',
        antonymQuestion: {
          type: pair.type,
          sourceKanji: pair.source.char,
          answerKanji: pair.target.char,
        },
      },
    ],
  }));

  return packUnitsIntoPages(units, { count, pageSizes, random });
}

/**
 * 指定学年で対義語・類義語問題を生成できるかチェック
 * @param grade - 対象学年
 * @param excludedChars - 除外する漢字の配列
 * @returns 対義語・類義語データを持つ漢字が存在するか
 */
export function canGenerateAntonymQuestions(grade: Grade, excludedChars: string[] = []): boolean {
  const kanjiPool = getKanjiByGradeFiltered([grade], excludedChars);
  const pairs = extractPairs(kanjiPool);
  return pairs.length > 0;
}
