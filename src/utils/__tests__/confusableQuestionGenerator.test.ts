import { describe, expect, it } from 'vitest';
import { confusableKanjiGroups } from '../../data/confusableKanji';
import { allKanji } from '../../data/kanji';
import type { Grade } from '../../types';
import { generateAnswerRows } from '../answerSheet';
import {
  canGenerateConfusableQuestions,
  generateConfusableQuestions,
} from '../confusableQuestionGenerator';
import { isKanjiChar } from '../sentenceRuby';

const grades: Grade[] = [1, 2, 3, 4, 5, 6];
// 同じ字が複数の学年に登録されていることがあるため、いちばん早く習う学年を使う
const gradeOf = new Map<string, number>();
for (const kanji of allKanji) {
  gradeOf.set(kanji.char, Math.min(kanji.grade, gradeOf.get(kanji.char) ?? kanji.grade));
}
const knownWords = new Set(allKanji.flatMap((kanji) => kanji.examples.map((e) => e.word)));

describe('形の似た字のデータ', () => {
  it('どの字も漢字データにあり、グループの中で重複しない', () => {
    for (const group of confusableKanjiGroups) {
      expect(group.length).toBeGreaterThanOrEqual(2);
      expect(new Set(group).size).toBe(group.length);
      for (const char of group) expect(gradeOf.has(char), char).toBe(true);
    }
  });
});

describe('generateConfusableQuestions', () => {
  it.each(
    grades,
  )('%i年: 習った字だけで、1字だけを形の似た字に入れかえた実在しない語を出す', (grade) => {
    expect(canGenerateConfusableQuestions(grade)).toBe(true);
    const questions = generateConfusableQuestions(grade, 200, false);
    expect(new Set(questions.map((q) => q.kanji.char)).size).toBeGreaterThanOrEqual(12);
    for (const question of questions) {
      const confusable = question.confusableQuestion;
      expect(confusable).toBeDefined();
      if (!confusable) continue;
      expect(question.kanji.grade).toBe(grade);
      expect(confusable.answerKanji).toBe(question.kanji.char);
      const original = question.example?.word ?? '';
      expect(confusable.wrongWord).toBe(
        original.replace(confusable.answerKanji, confusable.wrongKanji),
      );
      expect(knownWords.has(confusable.wrongWord)).toBe(false);
      expect(
        confusableKanjiGroups.some(
          (group) =>
            group.includes(confusable.wrongKanji) && group.includes(confusable.answerKanji),
        ),
      ).toBe(true);
      for (const char of Array.from(confusable.wrongWord).filter(isKanjiChar)) {
        expect(gradeOf.get(char) ?? 99, `${confusable.wrongWord} の ${char}`).toBeLessThanOrEqual(
          grade,
        );
      }
    }
  });

  it('2年で「書」に絞っても「画く（かく）」を誤りとして出さない', () => {
    const excluded = allKanji.filter((k) => k.grade === 2 && k.char !== '書').map((k) => k.char);
    const questions = generateConfusableQuestions(2, 4, false, excluded);
    expect(questions).toHaveLength(4);
    for (const question of questions) {
      expect(question.confusableQuestion?.answerKanji).toBe('書');
      expect(question.confusableQuestion?.wrongWord).not.toBe('画く');
    }
  });

  it('解答ページには「まちがった字 → 正しい字」を出す', () => {
    const questions = generateConfusableQuestions(3, 5, false);
    const rows = generateAnswerRows(questions, 'confusable', 5);
    expect(rows).toHaveLength(5);
    rows.forEach((row, index) => {
      const confusable = questions[index].confusableQuestion;
      expect(row.answer).toBe(`${confusable?.wrongKanji} → ${confusable?.answerKanji}`);
      expect(row.prompt).toContain(confusable?.wrongWord);
    });
  });
});
