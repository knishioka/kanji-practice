import { describe, expect, it, vi } from 'vitest';
import { allKanji } from '../../data/kanji';
import type { Grade } from '../../types';
import {
  canGenerateQuestions,
  createAllowedKanjiSet,
  generateMiniTestQuestions,
  generateQuestions,
  getEffectiveExcludedChars,
  getPracticeExamples,
} from '../questionGenerator';
import { describeSentenceWriting } from '../sentenceCloze';
import { getSentencePlainText, isKanjiChar, parseRubySentence } from '../sentenceRuby';

function expectOnlyLearnedKanji(text: string, grade: Grade) {
  const allowedKanji = new Set(
    allKanji.filter((kanji) => kanji.grade <= grade).map((kanji) => kanji.char),
  );
  const unexpectedKanji = Array.from(text).filter(
    (char) => char !== '々' && isKanjiChar(char) && !allowedKanji.has(char),
  );

  expect(unexpectedKanji).toEqual([]);
}

describe('questionGenerator utilities', () => {
  it.each(['writing', 'readingWriting'] as const)('%s は「理」を既習字の文脈で出す', (mode) => {
    for (const random of [false, true]) {
      const questions = generateQuestions(2, 6, random, ['里'], ['理'], undefined, undefined, mode);
      expect(questions).toHaveLength(6);
      for (const q of questions) {
        expect(['理科の時間', '理ゆうを聞く', 'りょう理を作る']).toContain(q.example?.word);
        expect(q.reading).not.toBe('り');
      }
    }
  });

  it('全学年の書き候補は空欄が1つで、選択範囲が狭くても同じ紙面に別解がない', () => {
    const answers = new Map<string, string>();
    for (const grade of [1, 2, 3, 4, 5, 6] as const) {
      const allowed = createAllowedKanjiSet(grade);
      const current = allKanji.filter((k) => k.grade === grade);
      const otherGrades = new Set(allowed);
      for (const k of current) otherGrades.delete(k.char);
      for (const kanji of current) {
        for (const visible of [allowed, new Set(otherGrades).add(kanji.char)]) {
          const examples = getPracticeExamples(kanji, visible, true);
          expect(examples.length, kanji.char).toBeGreaterThan(0);
          for (const { word, reading } of examples) {
            const prompt = word.replaceAll(kanji.char, '□');
            const key = `${prompt}（${reading}）`;
            expect(prompt, key).not.toBe('□');
            expect(prompt.match(/□/g), key).toHaveLength(1);
            expect(reading, key).toBeTruthy();
            expect(
              Array.from(word).filter((c) => isKanjiChar(c) && c !== '々' && !visible.has(c)),
              key,
            ).toEqual([]);
            expect(answers.get(key) ?? kanji.char, key).toBe(kanji.char);
            answers.set(key, kanji.char);
          }
        }
      }
    }
    for (const key of [
      '□う（あう）',
      '□い（あつい）',
      '□る（きる）',
      '□学（かがく）',
      '□品（しょうひん）',
    ]) {
      expect(answers.has(key), key).toBe(false);
    }
  });

  it('教材に別解の字が未収録でも、送りがなだけでは決まらない語に文脈を添える', () => {
    const words = generateQuestions(6, 2, false, [], ['延']).map((q) => q.example?.word);
    expect(words).toContain('期限が延びる');
    expect(words).not.toContain('延びる');
  });

  it('全学年の読み練習で同じ表記の解答が一致し、ひらがなで答えられる', () => {
    const answers = new Map<string, string>();
    for (const grade of [1, 2, 3, 4, 5, 6] as const) {
      const allowed = createAllowedKanjiSet(grade);
      for (const kanji of allKanji.filter((k) => k.grade === grade)) {
        const examples = getPracticeExamples(kanji, allowed, false);
        expect(examples.length, kanji.char).toBeGreaterThan(0);
        for (const { word, reading } of examples) {
          expect(word.length, word).toBeGreaterThan(1);
          expect(reading, word).toMatch(/^[ぁ-ゖー]+$/);
          expect(answers.get(word) ?? reading, word).toBe(reading);
          answers.set(word, reading);
        }
      }
    }
    expect(answers.has('何人')).toBe(false);
    expect(answers.get('何を食べる')).toBe('なにをたべる');
  });

  it('文の書き取りは全対象字に文脈があり、同じ文に答えが見えず、別解もない', () => {
    const answers = new Map<string, string>();
    for (const { grade, char } of allKanji) {
      const questions = generateQuestions(
        grade,
        3,
        false,
        [],
        [char],
        undefined,
        undefined,
        'sentenceWriting',
      );
      expect(questions, char).toHaveLength(3);
      for (const question of questions) {
        const { prompt, answer } = describeSentenceWriting(question);
        expect(answer, prompt).toContain(char);
        expect(prompt).not.toContain(char);
        expect(prompt).not.toMatch(/^（[^）]+）[。！？]$|の字をかく。/);
        expect(answers.get(prompt) ?? answer, prompt).toBe(answer);
        answers.set(prompt, answer);
      }
    }
  });

  describe('canGenerateQuestions', () => {
    it('should return true for valid grades', () => {
      expect(canGenerateQuestions(1)).toBe(true);
      expect(canGenerateQuestions(2)).toBe(true);
      expect(canGenerateQuestions(3)).toBe(true);
      expect(canGenerateQuestions(4)).toBe(true);
      expect(canGenerateQuestions(5)).toBe(true);
      expect(canGenerateQuestions(6)).toBe(true);
    });
  });

  describe('generateMiniTestQuestions', () => {
    it.each([1, 2, 3, 24, 25, 26, 27, 49, 50])('%i問のページ境界と合計点が一致する', (count) => {
      const chars = allKanji
        .filter((k) => k.grade === 2)
        .slice(0, count)
        .map((k) => k.char);
      const qs = generateMiniTestQuestions(2, false, getEffectiveExcludedChars(2, [], chars));
      expect(qs).toHaveLength(count);
      expect(qs.reduce((sum, q) => sum + (q.miniTest?.points ?? 0), 0)).toBe(100);
      expect(qs.map((q) => q.page)).toEqual(
        qs.map((_, i) => (count > 25 && i >= Math.ceil(count / 2) ? 1 : 0)),
      );
    });

    it.each([1, 2, 3, 4, 5, 6] as const)('%i年生の範囲で読み25問・書き25問を生成する', (grade) => {
      for (const random of [false, true]) {
        const questions = generateMiniTestQuestions(grade, random);
        expect(questions).toHaveLength(50);
        expect(new Set(questions.map((q) => q.kanji.char)).size).toBe(50);
        expect(new Set(questions.map((q) => q.example?.word)).size).toBe(50);
        const hidden = questions.slice(25).map((q) => q.kanji.char);
        const readingAnswers = new Set(questions.slice(0, 25).map((q) => q.reading));
        for (const [i, q] of questions.entries()) {
          expect(q.kanji.grade).toBe(grade);
          expect(q.example?.word).toContain(q.kanji.char);
          expect(q.reading).not.toBe('');
          if (i >= 25) expect(readingAnswers.has(q.reading), q.reading).toBe(false);
          expectOnlyLearnedKanji(q.example?.word ?? '', grade);
          expect(hidden.filter((c) => c !== q.kanji.char && q.example?.word.includes(c))).toEqual(
            [],
          );
          expect(q.page).toBe(i < 25 ? 0 : 1);
          expect(q.miniTest).toEqual({ section: i < 25 ? 'reading' : 'writing', points: 2 });
        }
      }
    });

    it('重点漢字と除外を反映し、不足時は各漢字を一度だけ出題して100点を按分する', () => {
      const excluded = getEffectiveExcludedChars(1, ['四'], ['一', '二', '三', '四', '海']);
      const questions = generateMiniTestQuestions(1, false, excluded);
      expect(questions.map((q) => q.kanji.char)).toEqual(['一', '二', '三']);
      expect(questions.map((q) => q.miniTest)).toEqual([
        { section: 'reading', points: 34 },
        { section: 'reading', points: 33 },
        { section: 'writing', points: 33 },
      ]);
    });

    it.each([
      { focus: ['引', '羽', '会', '合'], words: ['会社', '合計'] },
      { focus: ['引', '会'], words: ['会社'] },
      { focus: ['引', '合'], words: ['合計'] },
    ])('書き問題は対象外の漢字も含めて「□う（あう）」の別解を避ける（$focus）', ({
      focus,
      words,
    }) => {
      const excluded = getEffectiveExcludedChars(2, [], focus);
      const questions = generateMiniTestQuestions(2, false, excluded);
      const writing = questions.filter((q) => q.miniTest?.section === 'writing');
      expect(writing.map((q) => q.example?.word)).toEqual(words);
    });

    it('5年生の「厚」は既習の「暑い」「熱い」と区別できる例語で出題する', () => {
      const questions = generateMiniTestQuestions(5, false);
      const writing = questions.find(
        (q) => q.kanji.char === '厚' && q.miniTest?.section === 'writing',
      );
      expect(writing?.example).toEqual({ word: '温厚', reading: 'おんこう' });
      expect(questions.every((q) => q.kanji.grade === 5)).toBe(true);
    });

    it('短い例語だけでは区別できない場合は学年内の文脈を使う', () => {
      const excluded = getEffectiveExcludedChars(3, [], ['県', '丁']);
      const [, writing] = generateMiniTestQuestions(3, false, excluded);
      expect(writing.example).toEqual({ word: '一丁目', reading: 'いっちょうめ' });
    });

    it('「校」を書かせる回は読み問題で「学校」を見せない', () => {
      const excluded = getEffectiveExcludedChars(1, [], ['一', '学', '校']);
      const [, reading, writing] = generateMiniTestQuestions(1, false, excluded);
      expect(reading.example?.word).toBe('学ぶ');
      expect(writing.kanji.char).toBe('校');
      expect(writing.miniTest).toEqual({ section: 'writing', points: 33 });
      expect(writing.example).toEqual({
        word: '学校',
        reading: 'がっこう',
      });
    });

    it('ランダムでも「態」の読み問題から「状」の答えがわからないようにする', () => {
      const excluded = getEffectiveExcludedChars(5, [], ['態', '状']);
      const random = vi.spyOn(Math, 'random').mockReturnValue(0.1);
      try {
        const [reading, writing] = generateMiniTestQuestions(5, true, excluded);
        expect(reading.example?.word).toBe('態度');
        expect(writing.kanji.char).toBe('状');
        expect(writing.example).toEqual({ word: '状態', reading: 'じょうたい' });
      } finally {
        random.mockRestore();
      }
    });

    it('対象が1字なら1問100点、対象がなければ空配列を返す', () => {
      const excluded = getEffectiveExcludedChars(1, [], ['一']);
      expect(generateMiniTestQuestions(1, true, excluded).map((q) => q.miniTest)).toEqual([
        { section: 'reading', points: 100 },
      ]);
      expect(generateMiniTestQuestions(1, true, [...excluded, '一'])).toEqual([]);
    });
  });

  describe('generateQuestions', () => {
    it('should generate the requested number of questions', () => {
      const questions = generateQuestions(1, 10, false);
      expect(questions).toHaveLength(10);
    });

    it('should generate questions with required properties', () => {
      const questions = generateQuestions(1, 5, false);

      for (const q of questions) {
        expect(q).toHaveProperty('kanji');
        expect(q).toHaveProperty('reading');
        expect(q).toHaveProperty('example');
        expect(q.kanji).toHaveProperty('char');
        expect(q.kanji).toHaveProperty('grade');
        expect(q.kanji).toHaveProperty('strokeCount');
        expect(q.example).toHaveProperty('word');
        expect(q.example).toHaveProperty('reading');
      }
    });

    it('should generate questions for grade 1', () => {
      const questions = generateQuestions(1, 5, false);

      for (const q of questions) {
        expect(q.kanji.grade).toBe(1);
      }
    });

    it('should generate questions for grade 6', () => {
      const questions = generateQuestions(6, 5, false);

      for (const q of questions) {
        expect(q.kanji.grade).toBe(6);
      }
    });

    it('should handle large count by repeating questions', () => {
      // Request more questions than available kanji
      const questions = generateQuestions(1, 500, false);
      expect(questions).toHaveLength(500);
    });

    it('should return different order when random is true', () => {
      const q1 = generateQuestions(1, 20, true);
      const q2 = generateQuestions(1, 20, true);

      // Due to randomness, we can't guarantee they're different
      // so just check they're valid and have correct length
      expect(q1).toHaveLength(20);
      expect(q2).toHaveLength(20);
      // Both should have valid kanji data
      expect(q1.every((q) => q.kanji.char.length > 0)).toBe(true);
      expect(q2.every((q) => q.kanji.char.length > 0)).toBe(true);
    });

    it('should return same order when random is false', () => {
      const q1 = generateQuestions(1, 10, false);
      const q2 = generateQuestions(1, 10, false);

      // Without randomness, the first few questions should be the same
      // (sentences may differ due to random selection)
      for (let i = 0; i < 5; i++) {
        expect(q1[i].kanji.char).toBe(q2[i].kanji.char);
        expect(q1[i].example?.word).toBe(q2[i].example?.word);
      }
    });

    it('should return empty array for zero count', () => {
      const questions = generateQuestions(1, 0, false);
      expect(questions).toHaveLength(0);
    });

    it('should include sentence when available', () => {
      const questions = generateQuestions(1, 50, false);

      // At least some questions should have sentences
      const withSentence = questions.filter((q) => q.sentence);
      expect(withSentence.length).toBeGreaterThan(0);
    });

    it('1年生の書き練習用例語・例文に未習漢字を含めない', () => {
      const count = allKanji
        .filter((kanji) => kanji.grade === 1)
        .reduce((total, kanji) => total + Math.max(kanji.examples.length, 1), 0);
      const questions = generateQuestions(1, count, false);

      expect(questions).toHaveLength(count);
      expect(questions.every((question) => question.kanji.grade === 1)).toBe(true);
      for (const question of questions) {
        expectOnlyLearnedKanji(question.example?.word ?? '', 1);
        expectOnlyLearnedKanji(getSentencePlainText(question.sentence ?? ''), 1);
      }

      const dayQuestion = questions.find((question) => question.kanji.char === '日');
      expect(dayQuestion?.example).toEqual({ word: '日ようび', reading: 'にちようび' });
      expect(dayQuestion?.sentence).toBe('{日|にち}ようびは{休|やす}み。');
      expect(getSentencePlainText(dayQuestion?.sentence ?? '')).toContain('日');
      expect(parseRubySentence(dayQuestion?.sentence ?? '')?.groups).toEqual([
        { start: 0, length: 1, reading: 'にち' },
        { start: 5, length: 1, reading: 'やす' },
      ]);
    });

    it('未習漢字だけをひらがなに置き換え、対象漢字を含む自然な例文を維持する', () => {
      const grade2Questions = generateQuestions(2, 1000, false);
      const arrowSentences = grade2Questions
        .filter((question) => question.kanji.char === '矢')
        .map((question) => question.sentence);
      const companySentences = grade2Questions
        .filter((question) => question.kanji.char === '社')
        .map((question) => question.sentence);

      expect(arrowSentences.length).toBeGreaterThan(0);
      expect(
        arrowSentences.every((sentence) =>
          /^(?:\{矢\|や\}をはなつ。|\{弓矢\|ゆみや\}をつかう。)$/.test(sentence ?? ''),
        ),
      ).toBe(true);
      expect(companySentences.length).toBeGreaterThan(0);
      expect(companySentences.every((sentence) => sentence === '{会社|かいしゃ}ではたらく。')).toBe(
        true,
      );
    });

    it('例文は対象漢字1文字だけにフォールバックせず、文として終わる', () => {
      for (const grade of [1, 2, 3, 4, 5, 6] as const) {
        const questions = generateQuestions(grade, 1000, false);
        for (const question of questions) {
          const sentence = getSentencePlainText(question.sentence ?? '');
          expect(sentence).toContain(question.kanji.char);
          expect(Array.from(sentence).length).toBeGreaterThan(1);
          expect(sentence).toMatch(/[。！？]$/);
        }
      }
    });

    it('教材にある全対象字に意味のある例文を用意する', () => {
      const fallbackKanji = ([1, 2, 3, 4, 5, 6] as const).flatMap((grade) =>
        generateQuestions(grade, 1000, false)
          .filter((question) => question.sentence?.startsWith('「'))
          .map((question) => `${grade}年:${question.kanji.char}`),
      );

      expect([...new Set(fallbackKanji)]).toEqual([]);
    });

    it('フォールバック対象の全11字を、それぞれ完結した例文へ変換する', () => {
      const expectedSentences = new Map<string, RegExp>([
        ['日', /^日ようびは休み。$/],
        ['名', /^名まえをかく。$/],
        ['王', /^王(?:さまがいる|こくをおさめる)。$/],
        ['場', /^場しょをきめる。$/],
        ['友', /^友だち(?:とあそぶ|が多い)。$/],
        ['理', /^(?:理科の時間|理ゆうを聞く|りょう理を作る)。$/],
        ['局', /^(?:ゆうびん局に行く|けっ局そうなった)。$/],
        ['式', /^入学式に出る。$/],
        ['芸', /^芸じゅつを楽しむ。$/],
        ['状', /^ねんが状を書く。$/],
        ['砂', /^砂(?:ばくを旅する|はまで遊ぶ)。$/],
      ]);

      const questions = [0, 0.999].flatMap((randomValue) => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(randomValue);
        const generated = ([1, 2, 3, 4, 5, 6] as const).flatMap((grade) =>
          generateQuestions(grade, 1000, false),
        );
        randomSpy.mockRestore();
        return generated;
      });
      for (const [char, expected] of expectedSentences) {
        const sentences = questions
          .filter((question) => question.kanji.char === char)
          .map((question) => getSentencePlainText(question.sentence ?? ''));
        expect(sentences.length, `${char}の例文が生成されていない`).toBeGreaterThan(0);
        expect(
          sentences.every((sentence) => expected.test(sentence)),
          `${char}: ${sentences}`,
        ).toBe(true);
      }
    });

    it('未習漢字を簡略化して名詞句の断片を生成候補へ昇格させない', () => {
      const fragmentPatterns = [
        /^ちゅう臣。$/,
        /^しょうぼう隊。$/,
        /^整理整頓がある。$/,
        /^老じゃく男女がある。$/,
        /^正しいこたえ。$/,
        /^貧ぼうなくらし。$/,
        /^状態をかくにん。$/,
      ];

      for (const randomValue of [0, 0.999]) {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(randomValue);
        const sentences = ([1, 2, 3, 4, 5, 6] as const).flatMap((grade) =>
          generateQuestions(grade, 1000, false).map((question) =>
            getSentencePlainText(question.sentence ?? ''),
          ),
        );
        randomSpy.mockRestore();

        expect(
          sentences.filter((sentence) =>
            fragmentPatterns.some((pattern) => pattern.test(sentence)),
          ),
        ).toEqual([]);
      }
    });

    it('未習漢字のかな置換で熟語の読みが崩れた表記を生成しない', () => {
      // 「汽笛」の 笛 に単体の訓読み「ふえ」を振っていたため、2年生では 笛 がかなへ置換され
      // 「汽ふえが鳴る。」と出力されていた。熟語の読み（きてき）を保った表記になること。
      const brokenCompounds = ['汽ふえ', 'ごぜんなか', '午前なか', '面しろ', 'ゆだ', '輸だ'];

      for (const randomValue of [0, 0.999]) {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(randomValue);
        const sentences = ([1, 2, 3, 4, 5, 6] as const).flatMap((grade) =>
          generateQuestions(grade, 1000, false).map((question) =>
            getSentencePlainText(question.sentence ?? ''),
          ),
        );
        randomSpy.mockRestore();

        expect(
          sentences.filter((sentence) =>
            brokenCompounds.some((fragment) => sentence.includes(fragment)),
          ),
        ).toEqual([]);
      }
    });

    it.each([
      2, 3, 4, 5, 6,
    ] as const)('%i年生では対象漢字を指定学年に限定し、例語・例文を学習済み漢字だけで構成する', (grade) => {
      const gradeKanji = allKanji.filter((kanji) => kanji.grade === grade);
      const count = gradeKanji.reduce(
        (total, kanji) => total + Math.max(kanji.examples.length, 1),
        0,
      );
      const questions = generateQuestions(grade, count, false);

      expect(questions).toHaveLength(count);
      expect(questions.every((question) => question.kanji.grade === grade)).toBe(true);
      for (const question of questions) {
        expectOnlyLearnedKanji(question.example?.word ?? '', grade);
        expectOnlyLearnedKanji(getSentencePlainText(question.sentence ?? ''), grade);
      }
    });

    it('安全な候補が不足してもかなフォールバックを繰り返して指定件数を維持する', () => {
      const questions = generateQuestions(1, 500, false);

      expect(questions).toHaveLength(500);
      for (const question of questions) {
        expectOnlyLearnedKanji(question.example?.word ?? '', 1);
        expectOnlyLearnedKanji(getSentencePlainText(question.sentence ?? ''), 1);
      }
    });
  });
});
