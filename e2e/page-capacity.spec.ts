import { expect, test } from '@playwright/test';
import type { PrintMode } from '../src/types';

// 印刷レイアウトで、各ページが紙面に収まり、かつ同じ高さの問題がもう1問入る余白を残さないこと。
const modes: PrintMode[] = [
  'reading',
  'writing',
  'strokeCount',
  'strokeOrder',
  'strokeSteps',
  'sentenceWriting',
  'confusable',
  'strokeQuiz',
  'sentence',
  'homophone',
  'radical',
  'okurigana',
  'antonym',
  'readingWriting',
];
// 問題ごとに高さが変わるモードは、もう1問入らないことまでは確かめない
const variableHeight = new Set<PrintMode>([
  'sentence',
  'homophone',
  'strokeSteps',
  'sentenceWriting',
]);

for (const mode of modes) {
  test(`${mode}: 2枚とも紙面に収まり、余白を残さない（12/15/20/25mm）`, async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByRole('button', { name: '5 5年生 (6級)', exact: true }).click();
    await page.getByLabel('ページ数', { exact: true }).fill('2');
    await page.getByTestId(`mode-selector-${mode}`).click();

    for (const cellSize of ['12', '15', '20', '25']) {
      await page.locator('input[type="range"][min="12"][max="25"]').fill(cellSize);
      await expect(page.locator('.a4-page')).toHaveCount(2);
      if (mode === 'strokeOrder' || mode === 'strokeSteps' || mode === 'strokeQuiz') {
        await expect(page.locator('.a4-page svg').first()).toBeVisible();
      }
      await page.emulateMedia({ media: 'print' });
      const sheets = await page.locator('.a4-page').evaluateAll((pages) =>
        pages.map((sheet) => {
          const px = 96 / 25.4;
          const box = sheet.getBoundingClientRect();
          const bottom = box.bottom - parseFloat(getComputedStyle(sheet).paddingBottom);
          const questions = Array.from(sheet.querySelector('.flex-grow')?.children ?? []);
          const footer = sheet.lastElementChild?.getBoundingClientRect();
          const rects = questions.map((q) => q.getBoundingClientRect());
          const lastBottom = Math.max(...rects.map((r) => r.bottom));
          const pitch =
            rects.length > 1
              ? (rects[rects.length - 1].top - rects[0].top) / (rects.length - 1)
              : 0;
          return {
            count: questions.length,
            pageHeightMm: box.height / px,
            footerOverflowMm: ((footer?.bottom ?? 0) - bottom) / px,
            questionOverlapMm: (lastBottom - (footer?.top ?? 0)) / px,
            slackMm: ((footer?.top ?? 0) - lastBottom) / px,
            pitchMm: pitch / px,
          };
        }),
      );
      await page.emulateMedia({ media: 'screen' });

      for (const [index, sheet] of sheets.entries()) {
        const where = `${mode} ${cellSize}mm ${index + 1}枚目 ${JSON.stringify(sheet)}`;
        expect(sheet.count, where).toBeGreaterThan(0);
        expect(Math.abs(sheet.pageHeightMm - 297), where).toBeLessThan(0.5);
        expect(sheet.footerOverflowMm, where).toBeLessThanOrEqual(0.5);
        expect(sheet.questionOverlapMm, where).toBeLessThanOrEqual(0.5);
        if (!variableHeight.has(mode)) {
          expect(sheet.slackMm, where).toBeLessThan(sheet.pitchMm);
        }
      }
    }
  });
}

// 書き順ステップは画数で高さが変わる。1年生の漢字（12画以下）は15mmで図が1行に収まり、1問の高さがそろう。
test('strokeSteps: 1年生・15mmでは1枚に8問入る', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: '1 1年生 (10級)', exact: true }).click();
  await page.getByTestId('mode-selector-strokeSteps').click();
  await page.locator('input[type="range"][min="12"][max="25"]').fill('15');
  await expect(page.locator('.a4-page')).toHaveCount(1);
  await expect(page.locator('.a4-page svg').first()).toBeVisible();
  await expect(page.getByTestId('stroke-steps-row')).toHaveCount(8);

  await page.emulateMedia({ media: 'print' });
  const overlapMm = await page.locator('.a4-page').evaluate((sheet) => {
    const rows = Array.from(sheet.querySelectorAll('[data-testid="stroke-steps-row"]'));
    const lastBottom = Math.max(...rows.map((row) => row.getBoundingClientRect().bottom));
    const footerTop = sheet.lastElementChild?.getBoundingClientRect().top ?? 0;
    return (lastBottom - footerTop) / (96 / 25.4);
  });
  expect(overlapMm).toBeLessThanOrEqual(0.5);
});
