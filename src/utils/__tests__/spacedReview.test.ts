import { describe, expect, it } from 'vitest';
import { createPageLayout } from '../layout';
import { groupQuestionsByPage } from '../pagePacking';
import { generateQuestions } from '../questionGenerator';
import {
  addDays,
  countUpcomingReviewItems,
  getDueReviewItems,
  REVIEW_INTERVAL_DAYS,
  recordReviewResult,
  toDateKey,
} from '../spacedReview';

describe('日付の計算', () => {
  it('月末・年末をまたいで日数を足す', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01');
  });

  it('ローカル時刻の日付を YYYY-MM-DD にする', () => {
    expect(toDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('recordReviewResult', () => {
  it('×が付いた字を翌日の復習に入れる', () => {
    const schedule = recordReviewResult({}, 2, ['海', '空', '雲'], ['空'], '2026-12-17');
    expect(schedule).toEqual({ '2:空': { grade: 2, char: '空', step: 0, dueOn: '2026-12-18' } });
  });

  it('復習日に出題されて×がなければ、1→3→7→14→30日と間隔を延ばし、最後に卒業する', () => {
    let schedule = recordReviewResult({}, 1, ['山'], ['山'], '2026-01-01');
    let today = '2026-01-01';
    for (let step = 1; step < REVIEW_INTERVAL_DAYS.length; step++) {
      today = schedule['1:山'].dueOn;
      schedule = recordReviewResult(schedule, 1, ['山', '川'], [], today);
      expect(schedule['1:山']).toEqual({
        grade: 1,
        char: '山',
        step,
        dueOn: addDays(today, REVIEW_INTERVAL_DAYS[step]),
      });
    }
    schedule = recordReviewResult(schedule, 1, ['山'], [], schedule['1:山'].dueOn);
    expect(schedule).toEqual({});
  });

  it('途中で×が付いたら翌日からやり直す', () => {
    let schedule = recordReviewResult({}, 1, ['山'], ['山'], '2026-01-01');
    schedule = recordReviewResult(schedule, 1, ['山'], [], '2026-01-02');
    expect(schedule['1:山'].step).toBe(1);
    schedule = recordReviewResult(schedule, 1, ['山'], ['山'], '2026-01-05');
    expect(schedule['1:山']).toMatchObject({ step: 0, dueOn: '2026-01-06' });
  });

  it('復習日より前に正解しても間隔は進めない', () => {
    const schedule = recordReviewResult({}, 1, ['山'], ['山'], '2026-01-01');
    expect(recordReviewResult(schedule, 1, ['山'], [], '2026-01-01')).toEqual(schedule);
  });

  it('学年ごとに別の予定として扱う', () => {
    const schedule = recordReviewResult({}, 1, ['日'], ['日'], '2026-01-01');
    expect(recordReviewResult(schedule, 2, ['日'], [], '2026-01-02')).toEqual(schedule);
  });
});

describe('復習日を迎えた字', () => {
  const schedule = {
    ...recordReviewResult({}, 1, ['山', '川'], ['山', '川'], '2026-01-01'),
    ...recordReviewResult({}, 1, ['大'], ['大'], '2025-12-30'),
    ...recordReviewResult({}, 2, ['海'], ['海'], '2025-12-30'),
  };

  it('今日までに復習日を迎えた字を、予定日が古い順に返す', () => {
    expect(getDueReviewItems(schedule, 1, '2026-01-02').map((item) => item.char)).toEqual([
      '大',
      '山',
      '川',
    ]);
    expect(getDueReviewItems(schedule, 1, '2026-01-01').map((item) => item.char)).toEqual(['大']);
    expect(countUpcomingReviewItems(schedule, 1, '2026-01-01')).toBe(2);
  });

  it('プリントの最初に入れ、ほかの問題と重複させない', () => {
    const layout = createPageLayout('writing', 15, 1);
    const questions = generateQuestions(
      1,
      13,
      true,
      [],
      [],
      { ratio: 20, history: [], dueChars: ['大', '山', '川'] },
      layout,
    );
    const chars = questions.map((q) => q.kanji.char);
    expect(chars.slice(0, 3)).toEqual(['大', '山', '川']);
    for (const page of groupQuestionsByPage(questions, 1)) {
      expect(new Set(page.map((q) => q.kanji.char)).size).toBe(page.length);
    }
  });

  it('復習は全体の半分までにとどめ、出題対象外の字は入れない', () => {
    const due = Array.from('一二三四五六七八九十');
    const questions = generateQuestions(1, 10, false, ['一'], [], {
      ratio: 20,
      history: [],
      dueChars: due,
    });
    const chars = questions.map((q) => q.kanji.char);
    expect(chars.slice(0, 5)).toEqual(['二', '三', '四', '五', '六']);
    expect(chars).not.toContain('一');
  });
});
