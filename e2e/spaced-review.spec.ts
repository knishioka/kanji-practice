import { expect, type Page, test } from '@playwright/test';

/** 印刷した記録を1件、端末の保存データに入れる（印刷ダイアログを使わずに履歴を作る）。 */
async function seedPrintedHistory(page: Page, kanjiChars: string[]) {
  await page.evaluate((chars) => {
    const stored = JSON.parse(localStorage.getItem('kanji-practice-settings') ?? '{}');
    stored.state.practiceHistory = [
      {
        id: 'printed-1',
        executedAt: new Date().toISOString(),
        grade: 1,
        mode: 'writing',
        pageCount: 1,
        questionCount: chars.length,
        kanjiChars: chars,
        settings: stored.state.settings,
      },
    ];
    localStorage.setItem('kanji-practice-settings', JSON.stringify(stored));
  }, kanjiChars);
  await page.reload();
}

test('×を記録した字が翌日の「今日の復習」としてプリントの最初に入る', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T09:00:00'));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('.a4-page').first()).toBeVisible();
  await seedPrintedHistory(page, ['山', '川', '森']);

  await page.getByRole('button', { name: '答え合わせを記録', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '森', exact: true }).click();
  await expect(dialog).toContainText('×1字');
  await dialog.getByRole('button', { name: '記録する', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('答え合わせ記録済み（×1字: 森）')).toBeVisible();
  await expect(page.getByTestId('review-schedule-summary')).toHaveText(
    '1年生の復習予定: 今日 0字・これから 1字',
  );
  await expect(page.getByTestId('due-review-notice')).toHaveCount(0);

  // 翌日
  await page.clock.setFixedTime(new Date('2026-12-18T09:00:00'));
  await page.reload();
  await expect(page.getByTestId('due-review-notice')).toContainText('今日の復習: 森（1字）');
  const firstQuestion = await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem('kanji-practice-settings') ?? '{}');
    return stored.state.questions[0].kanji.char;
  });
  expect(firstQuestion).toBe('森');

  // 解答ページには×欄がある
  await page.getByTestId('mode-selector-reading').click();
  await page.getByLabel('解答ページをつける').check();
  await expect(page.getByTestId('answer-sheet').locator('thead th').last()).toHaveText('×');
});
