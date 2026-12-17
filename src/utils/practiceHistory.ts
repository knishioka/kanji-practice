import type { PracticeHistoryEntry } from '../types';

export function getMiniTestChoices(
  entry: Pick<PracticeHistoryEntry, 'mode' | 'kanjiChars'>,
  excluded: string[] = [],
) {
  if (entry.mode !== 'miniTest') return [];
  return entry.kanjiChars.map((char) => ({ char, excluded: excluded.includes(char) }));
}

export const MAX_PRACTICE_HISTORY = 20;

export async function runAndRecordOnSuccess(
  action: () => Promise<void>,
  record: () => void,
): Promise<void> {
  await action();
  record();
}
