import { describe, expect, it, vi } from 'vitest';
import { getMiniTestChoices, runAndRecordOnSuccess } from '../practiceHistory';

describe('runAndRecordOnSuccess', () => {
  it('records after a successful output action', async () => {
    const record = vi.fn();

    await runAndRecordOnSuccess(() => Promise.resolve(), record);

    expect(record).toHaveBeenCalledOnce();
  });

  it('does not record when the output action fails', async () => {
    const record = vi.fn();

    await expect(
      runAndRecordOnSuccess(() => Promise.reject(new Error('output failed')), record),
    ).rejects.toThrow('output failed');
    expect(record).not.toHaveBeenCalled();
  });
});

describe('getMiniTestChoices', () => {
  it('does not offer other modes or empty tests', () => {
    expect(getMiniTestChoices({ mode: 'readingWriting', kanjiChars: ['山'] })).toEqual([]);
    expect(getMiniTestChoices({ mode: 'miniTest', kanjiChars: [] })).toEqual([]);
  });

  it('marks exclusions without hiding or adding characters', () => {
    expect(
      getMiniTestChoices({ mode: 'miniTest', kanjiChars: ['山', '川'] }, ['川', '木']),
    ).toEqual([
      { char: '山', excluded: false },
      { char: '川', excluded: true },
    ]);
  });
});
