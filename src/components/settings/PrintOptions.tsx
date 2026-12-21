import { CELL_SIZE, PRACTICE_COLUMNS, SENTENCE_LAYOUT } from '../../constants/print';
import type { GridStyle, ReviewRatio, Settings } from '../../types';
import { supportsAnswerSheet } from '../../utils/answerSheet';
import { getQuestionColumnCount, getTwoColumnMaxCellSize } from '../../utils/layout';
import { supportsReview } from '../../utils/reviewKanji';
import { gridStyles, modeSettings, questionColumnOptions } from './config';

/** 「1枚目 13問・2枚目以降 13問」のように各ページの問題数を説明する。 */
function describePageQuestionCounts(counts: number[]): string {
  if (counts.length === 0) return '0問';
  const [first, ...rest] = counts;
  if (rest.every((count) => count === first)) return `${first}問/ページ × ${counts.length}枚`;
  const restCounts = [...new Set(rest)];
  const restText =
    restCounts.length === 1
      ? `${restCounts[0]}問`
      : `${Math.min(...restCounts)}〜${Math.max(...restCounts)}問`;
  return `1枚目 ${first}問・2枚目以降 ${restText}（${counts.length}枚）`;
}

interface Props {
  settings: Settings;
  /** 生成した各ページの問題数 */
  pageQuestionCounts: number[];
  totalQuestions: number;
  maxPracticeColumns: number;
  maxSentencePracticeRows: number;
  onSettingsChange: (s: Partial<Settings>) => void;
}

export function PrintOptions({
  settings,
  pageQuestionCounts,
  totalQuestions,
  maxPracticeColumns,
  maxSentencePracticeRows,
  onSettingsChange,
}: Props) {
  const minPracticeColumns = Math.min(PRACTICE_COLUMNS.MIN, maxPracticeColumns);
  const printedPracticeColumns = Math.max(
    minPracticeColumns,
    Math.min(settings.practiceColumns, maxPracticeColumns),
  );
  const currentModeSettings = modeSettings[settings.mode];
  const answerSheetSupported = supportsAnswerSheet(settings.mode);
  const twoColumnMaxCellSize = getTwoColumnMaxCellSize(settings.mode);
  const twoColumnsAvailable = getQuestionColumnCount(settings.mode, settings.cellSize, 2) === 2;
  const printedColumns = getQuestionColumnCount(
    settings.mode,
    settings.cellSize,
    settings.questionColumns,
  );
  const reviewSupported = supportsReview(settings.mode);
  const vertical = settings.writingDirection === 'vertical';
  const practiceRows = Math.min(settings.sentencePracticeRows, maxSentencePracticeRows);

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="section-title">文字の向き</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['horizontal', 'vertical'] as const).map((direction) => {
            const active = settings.writingDirection === direction;
            return (
              <button
                key={direction}
                type="button"
                aria-pressed={active}
                onClick={() => onSettingsChange({ writingDirection: direction })}
                className="p-2 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: active ? 'var(--color-primary)' : 'white',
                  color: active ? 'white' : 'var(--color-text)',
                  border: `2px solid ${active ? 'var(--color-primary)' : 'var(--color-border)'}`,
                }}
              >
                {direction === 'vertical' ? '縦書き' : '横書き'}
              </button>
            );
          })}
        </div>
        {vertical && (
          <p className="text-xs mt-2" style={{ color: 'var(--color-text-muted)' }}>
            A4横置きで印刷します。上から下へ、右の列から左の列へ進みます。
          </p>
        )}
      </fieldset>
      {/* ページ数 */}
      {settings.mode === 'miniTest' ? (
        totalQuestions > 0 && (
          <p className="text-sm">
            問題用紙 {pageQuestionCounts.length}枚（{totalQuestions}問）
            {settings.showAnswerSheet && ' ＋ 解答 1枚'}
          </p>
        )
      ) : (
        <div className="p-4 rounded-xl" style={{ background: 'var(--color-bg-warm)' }}>
          <label className="section-title">ページ数</label>
          <div className="flex items-center gap-4">
            <input
              type="range"
              min="1"
              max="20"
              value={settings.pageCount}
              onChange={(e) => onSettingsChange({ pageCount: Number(e.target.value) })}
              className="flex-1 h-2 rounded-lg cursor-pointer"
              style={{ background: 'var(--color-border)' }}
              aria-label="ページ数"
            />
            <div
              className="px-3 py-1 rounded-lg text-sm font-bold min-w-[80px] text-center"
              style={{ background: 'var(--color-primary)', color: 'white' }}
            >
              {settings.pageCount}枚
            </div>
          </div>
          <div className="text-xs mt-2 text-center" style={{ color: 'var(--color-text-muted)' }}>
            {describePageQuestionCounts(pageQuestionCounts)} = 計<strong>{totalQuestions}問</strong>
          </div>
        </div>
      )}

      {/* 練習マス数 - 書き練習のみ（表示は1行に収まる数＝実際に印刷される数） */}
      {currentModeSettings.practiceColumns && (
        <div>
          <label className="section-title">練習マス数: {printedPracticeColumns}マス</label>
          <input
            type="range"
            min={minPracticeColumns}
            max={maxPracticeColumns}
            value={printedPracticeColumns}
            onChange={(e) => onSettingsChange({ practiceColumns: Number(e.target.value) })}
            className="w-full h-2 rounded-lg cursor-pointer"
            style={{ background: 'var(--color-border)' }}
            aria-label="練習マス数"
          />
          <div
            className="flex justify-between text-xs mt-1"
            style={{ color: 'var(--color-text-muted)' }}
          >
            <span>{minPracticeColumns}マス</span>
            <span>最大 {maxPracticeColumns}マス</span>
          </div>
        </div>
      )}

      {/* 練習行数 - 例文写経のみ（同じ例文を縦にN回写す） */}
      {currentModeSettings.sentencePracticeRows && (
        <div>
          <label className="section-title">練習行数: {practiceRows}行</label>
          <input
            type="range"
            min={SENTENCE_LAYOUT.MIN_PRACTICE_ROWS}
            max={maxSentencePracticeRows}
            value={practiceRows}
            onChange={(e) =>
              onSettingsChange({
                sentencePracticeRows: Number(e.target.value),
              })
            }
            className="w-full h-2 rounded-lg cursor-pointer"
            style={{ background: 'var(--color-border)' }}
            aria-label="例文写経の練習行数"
          />
          <div
            className="flex justify-between text-xs mt-1"
            style={{ color: 'var(--color-text-muted)' }}
          >
            <span>{SENTENCE_LAYOUT.MIN_PRACTICE_ROWS}行</span>
            <span>最大 {maxSentencePracticeRows}行（A4はみ出し防止）</span>
          </div>
          {vertical && practiceRows > 1 && (
            <p className="text-xs mt-2" style={{ color: 'var(--color-text-muted)' }}>
              長い例文は、マスの大きさを保つため練習行数を減らすことがあります。
            </p>
          )}
        </div>
      )}

      {/* マスサイズ / 漢字サイズ */}
      {currentModeSettings.cellSizeLabel && (
        <div>
          <label className="section-title">
            {currentModeSettings.cellSizeLabel}: {settings.cellSize}mm
          </label>
          <input
            type="range"
            min={CELL_SIZE.MIN}
            max={CELL_SIZE.MAX}
            value={settings.cellSize}
            onChange={(e) => onSettingsChange({ cellSize: Number(e.target.value) })}
            className="w-full h-2 rounded-lg cursor-pointer"
            style={{ background: 'var(--color-border)' }}
            aria-label={currentModeSettings.cellSizeLabel}
          />
          <div
            className="flex justify-between text-xs mt-1"
            style={{ color: 'var(--color-text-muted)' }}
          >
            <span>{CELL_SIZE.MIN}mm（小さい）</span>
            <span>{CELL_SIZE.MAX}mm（大きい）</span>
          </div>
        </div>
      )}

      {/* 問題の列数 - 2列に収まるモードのみ */}
      {twoColumnMaxCellSize !== undefined && (
        <fieldset disabled={!twoColumnsAvailable}>
          <legend className="section-title">問題の並べ方</legend>
          <div className="grid grid-cols-2 gap-2">
            {questionColumnOptions.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => onSettingsChange({ questionColumns: value })}
                aria-pressed={printedColumns === value}
                className="p-2 rounded-lg text-sm font-medium transition-all disabled:opacity-60"
                style={{
                  background: printedColumns === value ? 'var(--color-primary)' : 'white',
                  color: printedColumns === value ? 'white' : 'var(--color-text)',
                  border: `2px solid ${printedColumns === value ? 'var(--color-primary)' : 'var(--color-border)'}`,
                }}
              >
                {vertical ? label.replace('列', '段') : label}
              </button>
            ))}
          </div>
          {!twoColumnsAvailable && (
            <p className="text-xs mt-2" style={{ color: 'var(--color-text-muted)' }}>
              {twoColumnMaxCellSize}mmより大きいサイズでは、文が細かく折り返すため1
              {vertical ? '段' : '列'}になります。
            </p>
          )}
        </fieldset>
      )}

      {/* ガイドライン - 書き練習・例文写経のみ */}
      {currentModeSettings.gridStyle && (
        <div>
          <label className="section-title">ガイドライン</label>
          <div className="grid grid-cols-3 gap-2">
            {gridStyles.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => onSettingsChange({ gridStyle: value as GridStyle })}
                aria-pressed={settings.gridStyle === value}
                className="p-2 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: settings.gridStyle === value ? 'var(--color-primary)' : 'white',
                  color: settings.gridStyle === value ? 'white' : 'var(--color-text)',
                  border: `2px solid ${settings.gridStyle === value ? 'var(--color-primary)' : 'var(--color-border)'}`,
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* オプション */}
      <div className="space-y-3 p-4 rounded-xl" style={{ background: 'var(--color-bg)' }}>
        <div>
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={reviewSupported && settings.reviewEnabled}
              disabled={!reviewSupported}
              aria-describedby={!reviewSupported ? 'review-unavailable' : 'review-description'}
              onChange={(e) => onSettingsChange({ reviewEnabled: e.target.checked })}
              className="w-5 h-5 rounded"
            />
            <span className="text-sm" style={{ color: 'var(--color-text)' }}>
              復習を混ぜる
            </span>
          </label>
          {!reviewSupported ? (
            <p
              id="review-unavailable"
              className="text-xs mt-2"
              style={{ color: 'var(--color-text-muted)' }}
            >
              このモードは複数の漢字や専用の問題を使うため、復習を混ぜる機能には対応していません。
            </p>
          ) : (
            <p
              id="review-description"
              className="text-xs mt-2"
              style={{ color: 'var(--color-text-muted)' }}
            >
              指定した比率の枠で同じ学年の最近の練習を優先します。残りと履歴が足りない分は通常出題のため、復習の漢字が比率を超える場合もあります。
            </p>
          )}
          <label className="flex items-center gap-3 text-sm mt-2">
            復習の比率
            <select
              aria-label="復習の比率"
              value={settings.reviewRatio}
              disabled={!reviewSupported || !settings.reviewEnabled}
              onChange={(e) =>
                onSettingsChange({ reviewRatio: Number(e.target.value) as ReviewRatio })
              }
              className="p-2 rounded-lg"
            >
              {[10, 20, 30].map((ratio) => (
                <option key={ratio} value={ratio}>
                  {ratio}%
                </option>
              ))}
            </select>
          </label>
        </div>
        <div>
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={answerSheetSupported && settings.showAnswerSheet}
              disabled={!answerSheetSupported}
              aria-describedby={!answerSheetSupported ? 'answer-sheet-unavailable' : undefined}
              onChange={(e) => onSettingsChange({ showAnswerSheet: e.target.checked })}
              className="w-5 h-5 rounded"
            />
            <span className="text-sm" style={{ color: 'var(--color-text)' }}>
              解答ページをつける
            </span>
          </label>
          {!answerSheetSupported && (
            <p
              id="answer-sheet-unavailable"
              className="text-xs mt-2"
              style={{ color: 'var(--color-text-muted)' }}
            >
              このモードはお手本を使う練習のため、解答ページはありません。
            </p>
          )}
        </div>
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.random}
            onChange={(e) => onSettingsChange({ random: e.target.checked })}
            className="w-5 h-5 rounded"
          />
          <span className="text-sm" style={{ color: 'var(--color-text)' }}>
            ランダム出題
          </span>
        </label>

        {currentModeSettings.showHint && (
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.showHint}
              onChange={(e) => onSettingsChange({ showHint: e.target.checked })}
              className="w-5 h-5 rounded"
            />
            <span className="text-sm" style={{ color: 'var(--color-text)' }}>
              お手本に薄い漢字を表示
            </span>
          </label>
        )}
      </div>

      {/* タイトル */}
      <div>
        <label className="section-title">プリントタイトル</label>
        <input
          type="text"
          value={settings.title}
          onChange={(e) => onSettingsChange({ title: e.target.value })}
          className="w-full p-3 rounded-xl text-sm"
          style={{
            border: '2px solid var(--color-border)',
            background: 'white',
          }}
          placeholder="漢字練習プリント"
        />
      </div>

      {/* 1ページ目ヘッダー */}
      <div className="space-y-3 p-4 rounded-xl" style={{ background: 'var(--color-bg)' }}>
        <label className="section-title">1ページ目ヘッダー</label>

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.showNameField}
            onChange={(e) => onSettingsChange({ showNameField: e.target.checked })}
            className="w-5 h-5 rounded"
          />
          <span className="text-sm" style={{ color: 'var(--color-text)' }}>
            名前欄を表示
          </span>
        </label>

        {settings.showNameField && (
          <input
            type="text"
            value={settings.nameLabel}
            onChange={(e) => onSettingsChange({ nameLabel: e.target.value })}
            className="w-full p-3 rounded-xl text-sm"
            style={{
              border: '2px solid var(--color-border)',
              background: 'white',
            }}
            aria-label="名前欄ラベル"
            placeholder="なまえ"
          />
        )}

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.showDateField}
            onChange={(e) => onSettingsChange({ showDateField: e.target.checked })}
            className="w-5 h-5 rounded"
          />
          <span className="text-sm" style={{ color: 'var(--color-text)' }}>
            日付欄を表示
          </span>
        </label>

        {settings.showDateField && (
          <input
            type="text"
            value={settings.dateLabel}
            onChange={(e) => onSettingsChange({ dateLabel: e.target.value })}
            className="w-full p-3 rounded-xl text-sm"
            style={{
              border: '2px solid var(--color-border)',
              background: 'white',
            }}
            aria-label="日付欄ラベル"
            placeholder="ひづけ"
          />
        )}
      </div>
    </div>
  );
}
