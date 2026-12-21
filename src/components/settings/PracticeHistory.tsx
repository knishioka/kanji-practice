import { useState } from 'react';
import { useStore } from '../../store/useStore';
import type { PracticeHistoryEntry } from '../../types';
import { getMiniTestChoices } from '../../utils/practiceHistory';
import { countUpcomingReviewItems, getDueReviewItems, toDateKey } from '../../utils/spacedReview';
import { Modal } from '../modals/Modal';
import { modes } from './config';
import { ResultRecord } from './ResultRecord';

const VISIBLE_HISTORY_COUNT = 5;

function MistakePractice({ entry }: { entry: PracticeHistoryEntry }) {
  const { grade } = entry;
  const { excludedKanji, focusKanji, setFocusKanji, setSettings } = useStore();
  const [selection, setSelection] = useState<string[] | null>(null);
  const choices = getMiniTestChoices(entry, excludedKanji[grade]);
  if (!choices.length) return null;

  const close = () => setSelection(null);
  const apply = () => {
    if (!selection?.length) return;
    if (
      focusKanji[grade]?.length &&
      !window.confirm(`${grade}年生の重点漢字を選んだ字に置き換えますか？`)
    )
      return;
    setFocusKanji(grade, selection);
    setSettings({ grade, mode: 'readingWriting' });
    close();
  };

  return (
    <>
      <button
        type="button"
        className="btn-primary w-full text-sm"
        aria-haspopup="dialog"
        onClick={() => setSelection([])}
      >
        まちがえた字を練習
      </button>
      {selection && (
        <Modal isOpen onClose={close} title={`${grade}年生のまちがえた字を練習`}>
          <div className="space-y-4 p-4">
            <p className="text-sm">
              まちがえた字を選んでください。選んだ字を重点漢字にして、読み・書き練習を作ります。
            </p>
            {choices.some((choice) => choice.excluded) && (
              <p className="text-sm font-semibold">「除外中」の字は重点漢字にできません。</p>
            )}
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
              {choices.map(({ char, excluded }) => {
                const pressed = selection.includes(char);
                return (
                  <button
                    key={char}
                    type="button"
                    aria-pressed={pressed}
                    disabled={excluded}
                    className="flex min-h-14 flex-col items-center justify-center rounded-lg border text-2xl disabled:opacity-60"
                    style={{
                      borderColor: pressed ? 'var(--color-primary)' : 'var(--color-border)',
                      backgroundColor: pressed ? 'var(--color-primary)' : 'var(--color-bg-card)',
                      color: pressed ? 'white' : 'var(--color-text)',
                    }}
                    onClick={() =>
                      setSelection(
                        pressed ? selection.filter((c) => c !== char) : [...selection, char],
                      )
                    }
                  >
                    {char}
                    {excluded && <span className="text-xs">除外中</span>}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-4">
              <span aria-live="polite" className="mr-auto text-sm">
                {selection.length}字を選択中
              </span>
              <button type="button" onClick={close}>
                キャンセル
              </button>
              <button
                type="button"
                className="btn-primary disabled:opacity-50"
                disabled={!selection.length}
                onClick={apply}
              >
                練習プリントを作る
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export function PracticeHistory() {
  const {
    practiceHistory,
    restorePracticeHistory,
    clearPracticeHistory,
    reviewSchedule,
    settings,
  } = useStore();
  const today = toDateKey(new Date());
  const dueCount = getDueReviewItems(reviewSchedule, settings.grade, today).length;
  const upcomingCount = countUpcomingReviewItems(reviewSchedule, settings.grade, today);

  if (practiceHistory.length === 0) return null;

  const handleClear = () => {
    if (window.confirm('練習履歴をすべて削除しますか？')) {
      clearPracticeHistory();
    }
  };

  return (
    <section className="no-print space-y-3" aria-labelledby="practice-history-heading">
      <div className="flex items-center justify-between gap-2">
        <h3 id="practice-history-heading" className="font-semibold">
          最近の練習
        </h3>
        <button
          type="button"
          onClick={handleClear}
          className="text-xs underline"
          style={{ color: 'var(--color-text-muted)' }}
        >
          履歴をすべて削除
        </button>
      </div>
      {dueCount + upcomingCount > 0 && (
        <p className="text-xs" data-testid="review-schedule-summary">
          {settings.grade}年生の復習予定: 今日 {dueCount}字・これから {upcomingCount}字
        </p>
      )}
      <ul className="space-y-2">
        {practiceHistory.slice(0, VISIBLE_HISTORY_COUNT).map((entry) => {
          const modeLabel = modes.find((mode) => mode.value === entry.mode)?.label ?? entry.mode;
          return (
            <li
              key={entry.id}
              className="rounded-lg border p-3 space-y-2"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div className="text-sm font-medium">
                {entry.grade}年生・{modeLabel}
                {entry.settings.writingDirection === 'vertical' && '・縦書き'}
              </div>
              <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                {new Date(entry.executedAt).toLocaleString()} ・ {entry.pageCount}ページ ・{' '}
                {entry.questionCount}問
              </div>
              <button
                type="button"
                onClick={() => restorePracticeHistory(entry)}
                className="w-full rounded-lg border px-3 py-1.5 text-sm font-semibold"
                style={{ borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}
              >
                同じ設定で作る
              </button>
              <ResultRecord entry={entry} />
              <MistakePractice entry={entry} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
