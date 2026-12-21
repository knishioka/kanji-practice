/**
 * 同音異字問題生成ユーティリティ
 * 同じ読みで異なる漢字を区別する問題を生成
 */

import { allKanji, getKanjiByGradeFiltered } from '../data/kanji';
import { homophoneSentences, practiceSentences } from '../data/practiceSentences';
import type { Grade, Kanji, Question } from '../types';
import { type PackLayout, type PackUnit, packQuestions } from './pagePacking';
import {
  createAllowedKanjiSet,
  createGradeAppropriateSentence,
  normalizeReadingForRuby,
} from './questionGenerator';
import { getSentencePlainText, parseRubySentence } from './sentenceRuby';

/**
 * 同音異字のグループ
 */
interface HomophoneGroup {
  reading: string;
  kanji: { char: string; context: string }[];
}

// 熟語の一部を空欄にする場合は、残りの字の読みも一致する二字熟語だけを使う。
const readingsByChar = new Map<string, Set<string>>();
for (const kanji of allKanji) {
  const readings = readingsByChar.get(kanji.char) ?? new Set<string>();
  for (const value of [...kanji.readings.on, ...kanji.readings.kun]) {
    const reading = normalizeReadingForRuby(value);
    if (reading) readings.add(reading);
  }
  readingsByChar.set(kanji.char, readings);
}

function matchesReading(sentence: string, char: string, reading: string) {
  const parsed = parseRubySentence(sentence);
  if (!parsed || parsed.plain.split(char).length !== 2) return false;
  const index = parsed.plain.indexOf(char);
  const group = parsed.groups.find((g) => g.start <= index && index < g.start + g.length);
  if (!group) return false;
  const { start, length, reading: ruby } = group;
  if (length === 1) {
    return (
      reading.startsWith(ruby) && parsed.plain.startsWith(reading.slice(ruby.length), start + 1)
    );
  }
  if (length !== 2) return false;
  if (start === index) {
    return (
      ruby.startsWith(reading) &&
      readingsByChar.get(parsed.plain[index + 1])?.has(ruby.slice(reading.length))
    );
  }
  return (
    ruby.endsWith(reading) &&
    readingsByChar.get(parsed.plain[start])?.has(ruby.slice(0, -reading.length))
  );
}

/** 見出しの読みでその字を使う例文だけを登録する。 */
export function buildHomophoneIndex(
  kanjiPool: Kanji[],
): Map<string, { char: string; context: string }[]> {
  const index = new Map<string, { char: string; context: string }[]>();
  const allowedByGrade = new Map<Grade, Set<string>>();

  for (const kanji of kanjiPool) {
    const allowed = allowedByGrade.get(kanji.grade) ?? createAllowedKanjiSet(kanji.grade);
    allowedByGrade.set(kanji.grade, allowed);
    const sources = [
      ...(homophoneSentences[kanji.char] ?? []),
      ...(practiceSentences[kanji.char] ?? kanji.sentences),
    ];
    const contexts = sources.flatMap((source) => {
      const sentence = createGradeAppropriateSentence(source, kanji, allowed, {
        allowNounPhrase: true,
      });
      return sentence ? [sentence] : [];
    });
    for (const value of [...kanji.readings.on, ...kanji.readings.kun]) {
      const heading = value.replaceAll('.', '');
      const reading = normalizeReadingForRuby(heading);
      if (!reading) continue;
      const sentence = contexts.find((s) => matchesReading(s, kanji.char, reading));
      if (!sentence) continue;
      const context = getSentencePlainText(sentence);
      const entries = index.get(heading) ?? [];
      if (entries.some((item) => item.char === kanji.char)) continue;
      entries.push({ char: kanji.char, context });
      index.set(heading, entries);
    }
  }
  return index;
}

/**
 * 同音異字グループを抽出（2つ以上の漢字がある読みのみ）
 * A4レイアウトに収めるため、最大3つの漢字に制限
 */
const MAX_OPTIONS_PER_QUESTION = 3;

export function extractHomophoneGroups(
  index: Map<string, { char: string; context: string }[]>,
): HomophoneGroup[] {
  const groups: HomophoneGroup[] = [];

  for (const [reading, kanjiList] of index) {
    if (kanjiList.length >= 2) {
      // 最大3つに制限（A4レイアウトに収めるため）
      const limitedKanji = kanjiList.slice(0, MAX_OPTIONS_PER_QUESTION);
      groups.push({ reading, kanji: limitedKanji });
    }
  }

  return groups;
}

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
 * 同音異字問題を生成
 * @param grade - 対象学年
 * @param count - 生成する問題数
 * @param random - ランダム出題するか
 * @param excludedChars - 除外する漢字の配列
 * @returns 生成された問題配列
 */
export function generateHomophoneQuestions(
  grade: Grade,
  count: number,
  random: boolean,
  excludedChars: string[] = [],
  layout?: PackLayout<Question>,
): Question[] {
  const kanjiPool = getKanjiByGradeFiltered([grade], excludedChars);
  const groups = extractHomophoneGroups(buildHomophoneIndex(kanjiPool));

  // 「研□」と「□究」のように、別の設問の例文から答えが分かる組合せを避ける。
  const answerChars = new Set(groups.flatMap((group) => group.kanji.map((item) => item.char)));
  const units: PackUnit<Question>[] = groups.flatMap((group) => {
    // グループの最初の漢字を正解として使用
    const targetKanji = kanjiPool.find((k) => k.char === group.kanji[0].char);
    if (!targetKanji) return [];
    const options = (random ? shuffleArray(group.kanji) : group.kanji).map((opt) => ({
      kanji: opt.char,
      context: opt.context,
    }));
    return [
      {
        id: group.reading,
        keys: group.kanji.flatMap(({ context }) =>
          Array.from(context).filter((char) => answerChars.has(char)),
        ),
        variants: [
          {
            kanji: targetKanji,
            reading: group.reading,
            homophoneQuestion: { reading: group.reading, options },
          },
        ],
      },
    ];
  });

  return packQuestions(units, { count, random, layout });
}

/**
 * 同音異字問題を生成可能かチェック
 * @param grade - 対象学年
 * @param excludedChars - 除外する漢字の配列
 * @returns 2つ以上の漢字を持つ同音グループが存在するか
 */
export function canGenerateHomophoneQuestions(grade: Grade, excludedChars: string[] = []): boolean {
  const kanjiPool = getKanjiByGradeFiltered([grade], excludedChars);
  if (kanjiPool.length === 0) {
    return false;
  }

  const index = buildHomophoneIndex(kanjiPool);
  const groups = extractHomophoneGroups(index);

  return groups.length > 0;
}
