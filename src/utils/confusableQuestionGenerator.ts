/**
 * 誤字直し問題の生成
 * 習った語の中の1字を形の似た字に入れかえ、その誤りを見つけて正しく書き直させる。
 */

import { confusableKanjiGroups } from '../data/confusableKanji';
import { allKanji, getKanjiByGradeFiltered } from '../data/kanji';
import type { Grade, Kanji, Question } from '../types';
import { type PackLayout, type PackUnit, packQuestions } from './pagePacking';
import { containsOnlyAllowedKanji, createAllowedKanjiSet } from './questionGenerator';
import { isKanjiChar } from './sentenceRuby';

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** 字 → 形の似た字（グループのほかの字） */
function buildConfusableMap(): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const group of confusableKanjiGroups) {
    for (const char of group) {
      const set = map.get(char) ?? new Set<string>();
      for (const other of group) if (other !== char) set.add(other);
      map.set(char, set);
    }
  }
  return map;
}

/** 漢字データにあるすべての例語（入れかえた語が実在の語になるかの判定に使う） */
function buildKnownWords(): Set<string> {
  const words = new Set(allKanji.flatMap((kanji) => kanji.examples.map((example) => example.word)));
  // 例語にない別表記も、文脈なしでは誤りと判断できないため除外する。
  words.add('画く'); // かく（書く）
  return words;
}

function createConfusableQuestions(
  kanji: Kanji,
  allowedKanji: Set<string>,
  confusables: Map<string, Set<string>>,
  knownWords: Set<string>,
): Question[] {
  const similar = [...(confusables.get(kanji.char) ?? [])].filter((char) => allowedKanji.has(char));
  return kanji.examples.flatMap((example) => {
    const chars = Array.from(example.word);
    // 1文字だけの語では「どの字がちがうか」を探す練習にならない
    if (chars.length < 2) return [];
    if (chars.filter((char) => char === kanji.char).length !== 1) return [];
    if (!containsOnlyAllowedKanji(example.word, allowedKanji)) return [];
    return similar.flatMap((wrongKanji) => {
      if (chars.includes(wrongKanji)) return [];
      const wrongWord = example.word.replace(kanji.char, wrongKanji);
      if (knownWords.has(wrongWord)) return [];
      return [
        {
          kanji,
          reading: example.reading,
          example,
          confusableQuestion: {
            wrongWord,
            wrongKanji,
            answerKanji: kanji.char,
            reading: example.reading,
          },
        },
      ];
    });
  });
}

function buildUnits(grade: Grade, excludedChars: string[]): PackUnit<Question>[] {
  const allowedKanji = createAllowedKanjiSet(grade);
  const confusables = buildConfusableMap();
  const knownWords = buildKnownWords();
  return getKanjiByGradeFiltered([grade], excludedChars).flatMap((kanji) => {
    const variants = createConfusableQuestions(kanji, allowedKanji, confusables, knownWords);
    if (variants.length === 0) return [];
    // 紙面に出る字（まちがった語の字）はどれも、同じページのほかの答えと重ねない
    const keys = new Set([kanji.char]);
    for (const question of variants) {
      for (const char of question.confusableQuestion?.wrongWord ?? '') {
        if (isKanjiChar(char)) keys.add(char);
      }
    }
    return [{ id: kanji.char, keys: [...keys], variants }];
  });
}

/**
 * 誤字直し問題を生成
 * @param grade - 対象学年
 * @param count - 生成する問題数（layout があればページの大きさで決まる）
 * @param random - ランダム出題するか
 * @param excludedChars - 除外する漢字の配列
 * @param layout - ページの数と大きさ
 */
export function generateConfusableQuestions(
  grade: Grade,
  count: number,
  random: boolean,
  excludedChars: string[] = [],
  layout?: PackLayout<Question>,
): Question[] {
  const units = buildUnits(grade, excludedChars).map((unit) =>
    random ? { ...unit, variants: shuffle(unit.variants) } : unit,
  );
  return packQuestions(units, { count, random, layout });
}

/** 誤字直しに使える字がその学年にあるか */
export function canGenerateConfusableQuestions(
  grade: Grade,
  excludedChars: string[] = [],
): boolean {
  return buildUnits(grade, excludedChars).length > 0;
}
