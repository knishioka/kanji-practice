/**
 * 日をあけた復習（間隔反復）
 *
 * 紙のプリントで×が付いた字を記録すると、翌日・3日後・1週後・2週後・1か月後に
 * 自動で出題する。予定日に出題されて×が付かなければ次の間隔へ進み、
 * 最後の間隔でも×がなければ卒業（予定から外す）。×が付いたら翌日からやり直す。
 */

import type { Grade, SpacedReviewItem, SpacedReviewSchedule } from '../types';

/** 復習の間隔（日） */
export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const;

/** 1枚のプリントに混ぜる復習の上限（全問題数に対する割合） */
export const MAX_DUE_REVIEW_SHARE = 0.5;

/** ローカル時刻の日付を YYYY-MM-DD で返す。 */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** YYYY-MM-DD に日数を足す。 */
export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return toDateKey(new Date(y, m - 1, d + days));
}

function itemKey(grade: Grade, char: string): string {
  return `${grade}:${char}`;
}

/**
 * 答え合わせの結果を予定に反映する。
 * @param printedChars - そのプリントに出題した字
 * @param missedChars - ×が付いた字
 * @param today - 記録した日（YYYY-MM-DD）
 */
export function recordReviewResult(
  schedule: SpacedReviewSchedule,
  grade: Grade,
  printedChars: readonly string[],
  missedChars: readonly string[],
  today: string,
): SpacedReviewSchedule {
  const next: SpacedReviewSchedule = { ...schedule };
  const missed = new Set(missedChars);

  for (const char of missed) {
    next[itemKey(grade, char)] = {
      grade,
      char,
      step: 0,
      dueOn: addDays(today, REVIEW_INTERVAL_DAYS[0]),
    };
  }

  for (const char of new Set(printedChars)) {
    if (missed.has(char)) continue;
    const key = itemKey(grade, char);
    const item = next[key];
    // 予定日より前に出題されて正解しても、間隔は進めない（早すぎる復習は定着の根拠にならない）
    if (!item || item.dueOn > today) continue;
    const step = item.step + 1;
    if (step >= REVIEW_INTERVAL_DAYS.length) {
      delete next[key];
    } else {
      next[key] = { ...item, step, dueOn: addDays(today, REVIEW_INTERVAL_DAYS[step]) };
    }
  }

  return next;
}

/** 指定学年で、今日までに復習日を迎えた字（予定日が古い順）。 */
export function getDueReviewItems(
  schedule: SpacedReviewSchedule,
  grade: Grade,
  today: string,
): SpacedReviewItem[] {
  return Object.values(schedule)
    .filter((item) => item.grade === grade && item.dueOn <= today)
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.step - b.step);
}

/** 指定学年で、まだ復習日を迎えていない字の数。 */
export function countUpcomingReviewItems(
  schedule: SpacedReviewSchedule,
  grade: Grade,
  today: string,
): number {
  return Object.values(schedule).filter((item) => item.grade === grade && item.dueOn > today)
    .length;
}
