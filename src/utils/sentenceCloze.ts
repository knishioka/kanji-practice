/**
 * 文の書き取り（漢検形式）の紙面を組み立てる。
 * 例文の中で、対象の漢字を含むルビの語を空欄にし、読みを上に添える。
 */

import { A4, ROW_LAYOUT, SENTENCE_WRITING_LAYOUT } from '../constants/print';
import type { Question } from '../types';
import { parseRubySentence } from './sentenceRuby';

export type ClozeSegment =
  /** ふりがなのない文字（かな・記号） */
  | { kind: 'text'; text: string }
  /** ふりがな付きの語（対象でない漢字） */
  | { kind: 'ruby'; text: string; reading: string }
  /** 空欄（ここに漢字を書く） */
  | { kind: 'blank'; answer: string; reading: string };

/**
 * 例文を、ふつうの文字・ふりがな付きの語・空欄に分ける。
 * 対象の漢字がルビの語に含まれなければ undefined。
 */
export function buildSentenceCloze(sentence: string, target: string): ClozeSegment[] | undefined {
  const parsed = parseRubySentence(sentence);
  if (!parsed) return undefined;
  const chars = Array.from(parsed.plain);
  const blankGroup = parsed.groups.find((group) =>
    chars.slice(group.start, group.start + group.length).includes(target),
  );
  if (!blankGroup) return undefined;

  const segments: ClozeSegment[] = [];
  let index = 0;
  for (const group of parsed.groups) {
    for (; index < group.start; index++) segments.push({ kind: 'text', text: chars[index] });
    const text = chars.slice(group.start, group.start + group.length).join('');
    segments.push(
      group === blankGroup
        ? { kind: 'blank', answer: text, reading: group.reading }
        : { kind: 'ruby', text, reading: group.reading },
    );
    index = group.start + group.length;
  }
  for (; index < chars.length; index++) segments.push({ kind: 'text', text: chars[index] });
  return segments;
}

/** 例語だけで空欄を作る（例文が使えない場合）。 */
export function buildWordCloze(word: string, reading: string): ClozeSegment[] {
  return [{ kind: 'blank', answer: word, reading }];
}

/** 列（文字・語・空欄）1つの幅 (mm)。紙面の描画と折り返しの計算で共通に使う。 */
export function getClozeSegmentWidth(segment: ClozeSegment, cellSize: number): number {
  const { TEXT_RATIO, RUBY_RATIO, BOX_RATIO, BOX_GAP_MM } = SENTENCE_WRITING_LAYOUT;
  const rubyWidth = (reading: string) => Array.from(reading).length * cellSize * RUBY_RATIO;
  switch (segment.kind) {
    case 'text':
      return cellSize * TEXT_RATIO;
    case 'ruby':
      return Math.max(
        Array.from(segment.text).length * cellSize * TEXT_RATIO,
        rubyWidth(segment.reading),
      );
    case 'blank': {
      const boxes = Array.from(segment.answer).length;
      return Math.max(
        boxes * cellSize * BOX_RATIO + (boxes - 1) * BOX_GAP_MM,
        rubyWidth(segment.reading),
      );
    }
  }
}

/** 文を並べられる幅 (mm)：番号の欄を除いた安全幅。 */
export function getClozeLineWidth(): number {
  return A4.SAFE_CONTENT_WIDTH_MM - ROW_LAYOUT.NUMBER_WIDTH_MM - ROW_LAYOUT.GAP_MM;
}

/** 列を左から詰めて行に分ける（1列が1行より広くてもその列だけで1行にする）。 */
export function splitClozeLines(
  segments: readonly ClozeSegment[],
  cellSize: number,
): ClozeSegment[][] {
  const width = getClozeLineWidth();
  const lines: ClozeSegment[][] = [[]];
  let used = 0;
  for (const segment of segments) {
    const w = getClozeSegmentWidth(segment, cellSize);
    if (used > 0 && used + w > width + 1e-6) {
      lines.push([]);
      used = 0;
    }
    lines[lines.length - 1].push(segment);
    used += w;
  }
  return lines;
}

/**
 * 問題から、文の書き取りの紙面を作る。
 * 例文の中に対象の漢字を含むルビの語があればそれを空欄にし、なければ例語だけを空欄にする。
 */
export function getSentenceWritingSegments(question: Question): ClozeSegment[] {
  const fromSentence = question.sentence
    ? buildSentenceCloze(question.sentence, question.kanji.char)
    : undefined;
  if (fromSentence) return fromSentence;
  const word = question.example?.word ?? question.kanji.char;
  const reading = question.example?.reading ?? question.reading;
  return buildWordCloze(word, reading);
}

/** 空欄の答え（語）と、読みを（ ）で示した問題文。解答ページで使う。 */
export function describeSentenceWriting(question: Question): { prompt: string; answer: string } {
  const segments = getSentenceWritingSegments(question);
  const blank = segments.find((segment) => segment.kind === 'blank');
  return {
    prompt: segments
      .map((segment) => (segment.kind === 'blank' ? `（${segment.reading}）` : segment.text))
      .join(''),
    answer: blank?.kind === 'blank' ? blank.answer : question.kanji.char,
  };
}
