import { useState } from 'react';
import { useStore } from '../../store/useStore';
import type { PracticeHistoryEntry } from '../../types';
import { REVIEW_INTERVAL_DAYS } from '../../utils/spacedReview';
import { Modal } from '../modals/Modal';

/**
 * 紙で答え合わせした結果（×が付いた字）を記録する。
 * 記録した字は日をあけた復習の予定に入り、復習日に自動でプリントへ混ざる。
 */
export function ResultRecord({ entry }: { entry: PracticeHistoryEntry }) {
  const recordPracticeResult = useStore((state) => state.recordPracticeResult);
  const [missed, setMissed] = useState<string[] | null>(null);

  if (entry.kanjiChars.length === 0) return null;

  if (entry.resultRecordedOn) {
    const count = entry.missedChars?.length ?? 0;
    return (
      <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
        答え合わせ記録済み（
        {count > 0 ? `×${count}字: ${entry.missedChars?.join('・')}` : 'ぜんぶ正解'}）
      </p>
    );
  }

  const close = () => setMissed(null);
  const save = () => {
    if (!missed) return;
    recordPracticeResult(entry.id, missed);
    close();
  };

  return (
    <>
      <button
        type="button"
        className="w-full rounded-lg border px-3 py-1.5 text-sm font-semibold"
        style={{ borderColor: 'var(--color-border)' }}
        aria-haspopup="dialog"
        onClick={() => setMissed([])}
      >
        答え合わせを記録
      </button>
      {missed && (
        <Modal isOpen onClose={close} title={`${entry.grade}年生の答え合わせを記録`}>
          <div className="space-y-4 p-4">
            <p className="text-sm">
              ×が付いた字を選んでください（プリントに出た順に並んでいます）。選んだ字は
              {REVIEW_INTERVAL_DAYS.map((days) => `${days}日`).join('・')}
              後と日をあけて、次に作るプリントへ自動で入ります。
            </p>
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
              {entry.kanjiChars.map((char) => {
                const pressed = missed.includes(char);
                return (
                  <button
                    key={char}
                    type="button"
                    aria-pressed={pressed}
                    aria-label={`${char}${pressed ? '（×）' : ''}`}
                    className="flex min-h-14 flex-col items-center justify-center rounded-lg border text-2xl"
                    style={{
                      borderColor: pressed ? 'var(--color-primary)' : 'var(--color-border)',
                      backgroundColor: pressed ? 'var(--color-primary)' : 'var(--color-bg-card)',
                      color: pressed ? 'white' : 'var(--color-text)',
                    }}
                    onClick={() =>
                      setMissed(pressed ? missed.filter((c) => c !== char) : [...missed, char])
                    }
                  >
                    {char}
                    {pressed && <span className="text-xs">×</span>}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-4">
              <span aria-live="polite" className="mr-auto text-sm">
                ×{missed.length}字
              </span>
              <button type="button" onClick={close}>
                キャンセル
              </button>
              <button type="button" className="btn-primary" onClick={save}>
                {missed.length > 0 ? '記録する' : 'ぜんぶ正解で記録する'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
