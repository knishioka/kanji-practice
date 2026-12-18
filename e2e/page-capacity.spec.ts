import { expect, type Page, test } from '@playwright/test';
import { CELL_SIZE } from '../src/constants/print';
import { allKanji } from '../src/data/kanji';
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
// 問題ごとに高さが変わるモードは、次のページの先頭へ回った問題が入らないことを確かめる
const variableHeight = new Set<PrintMode>([
  'sentence',
  'homophone',
  'strokeSteps',
  'sentenceWriting',
]);
// 端数の積み重ねは特定のマスサイズでだけ問題になるので、選べるサイズをすべて確かめる
const cellSizes = Array.from({ length: CELL_SIZE.MAX - CELL_SIZE.MIN + 1 }, (_, i) =>
  String(CELL_SIZE.MIN + i),
);
const usesStrokeData = new Set<PrintMode>(['strokeOrder', 'strokeSteps', 'strokeQuiz']);

const strokeCounts = new Map(allKanji.map((kanji) => [kanji.char, kanji.strokeCount]));

// 書き順データの取得に失敗すると図の行数が変わる。外部に頼らず、実際の画数どおりのデータを返す。
test.beforeEach(async ({ page }) => {
  await page.route('https://raw.githubusercontent.com/KanjiVG/**', async (route) => {
    const codePoint =
      route
        .request()
        .url()
        .match(/([0-9a-f]+)\.svg$/)?.[1] ?? '';
    const strokeCount = strokeCounts.get(String.fromCodePoint(Number.parseInt(codePoint, 16))) ?? 1;
    const paths = Array.from(
      { length: strokeCount },
      (_, i) => `<path id="kvg:${codePoint}-s${i + 1}" d="M10,${5 + i * 3}L99,${5 + i * 3}"/>`,
    ).join('');
    await route.fulfill({
      contentType: 'image/svg+xml',
      headers: { 'access-control-allow-origin': '*' },
      body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 109 109">${paths}</svg>`,
    });
  });
});

/** 問題の高さは書き順データの表示後に決まるので、全問の読み込みを待つ。 */
async function waitForStrokeData(page: Page) {
  await expect(page.locator('.a4-page svg').first()).toBeVisible();
  await expect(page.locator('.a4-page').getByText('...', { exact: true })).toHaveCount(0);
}

/**
 * 印刷レイアウトでの各ページの寸法(mm)。
 * 印刷時のフッターは最後の問題の直後に付くため、余白はフッターまでではなく紙の下端から測る。
 */
async function measureSheets(page: Page) {
  await page.emulateMedia({ media: 'print' });
  const sheets = await page.locator('.a4-page').evaluateAll((pages) =>
    pages.map((sheet) => {
      const px = 96 / 25.4;
      const box = sheet.getBoundingClientRect();
      const paperBottom = box.bottom - parseFloat(getComputedStyle(sheet).paddingBottom);
      const footer = sheet.lastElementChild?.getBoundingClientRect();
      const heights = Array.from(sheet.querySelector('.flex-grow')?.children ?? []).map(
        (question) =>
          (question.getBoundingClientRect().height +
            parseFloat(getComputedStyle(question).marginBottom)) /
          px,
      );
      return {
        count: heights.length,
        pageHeightMm: box.height / px,
        // フッターの下に残る余白。負なら紙からはみ出している
        slackMm: (paperBottom - (footer?.bottom ?? 0)) / px,
        firstMm: heights[0] ?? 0,
        tallestMm: Math.max(...heights),
      };
    }),
  );
  await page.emulateMedia({ media: 'screen' });
  return sheets;
}

for (const mode of modes) {
  test(`${mode}: 2枚とも紙面に収まり、余白を残さない（全マスサイズ）`, async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByRole('button', { name: '5 5年生 (6級)', exact: true }).click();
    await page.getByLabel('ページ数', { exact: true }).fill('2');
    await page.getByTestId(`mode-selector-${mode}`).click();

    for (const cellSize of cellSizes) {
      await page.locator('input[type="range"][min="12"][max="25"]').fill(cellSize);
      await expect(page.locator('.a4-page')).toHaveCount(2);
      if (usesStrokeData.has(mode)) await waitForStrokeData(page);
      const sheets = await measureSheets(page);

      for (const [index, sheet] of sheets.entries()) {
        const where = `${mode} ${cellSize}mm ${index + 1}枚目 ${JSON.stringify(sheet)}`;
        expect(sheet.count, where).toBeGreaterThan(0);
        expect(Math.abs(sheet.pageHeightMm - 297), where).toBeLessThan(0.5);
        expect(sheet.slackMm, where).toBeGreaterThanOrEqual(-0.5);
        const next = variableHeight.has(mode) ? sheets[index + 1]?.firstMm : sheet.tallestMm;
        if (next !== undefined) expect(sheet.slackMm, where).toBeLessThan(next);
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
  await waitForStrokeData(page);
  await expect(page.getByTestId('stroke-steps-row')).toHaveCount(8);
  const [sheet] = await measureSheets(page);
  expect(sheet.slackMm).toBeGreaterThanOrEqual(-0.5);
});
