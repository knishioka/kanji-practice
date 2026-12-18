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
      const columns = Array.from(sheet.querySelectorAll('[data-testid="question-column"]'));
      const body = sheet.querySelector('.flex-grow');
      const groups = (columns.length > 0 ? columns : [body]).map((group) =>
        Array.from(group?.children ?? []).map((question) => {
          const rect = question.getBoundingClientRect();
          const margin = parseFloat(getComputedStyle(question).marginBottom);
          return { height: (rect.height + margin) / px, bottom: rect.bottom + margin };
        }),
      );
      const heights = groups.flat().map((question) => question.height);
      const bottoms = groups.map((group) => group.at(-1)?.bottom ?? box.top);
      return {
        count: heights.length,
        pageHeightMm: box.height / px,
        // フッターの下に残る余白。負なら紙からはみ出している
        slackMm: (paperBottom - (footer?.bottom ?? 0)) / px,
        // 最も低い列に残る余白（2列のときだけ slackMm と違う値になりうる）
        shortestColumnSlackMm:
          (paperBottom - (footer?.bottom ?? 0) + Math.max(...bottoms) - Math.min(...bottoms)) / px,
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
        if (next !== undefined) {
          expect(sheet.shortestColumnSlackMm, where).toBeLessThan(next);
        }
      }
    }
  });
}

test('reading: 2列は全マスサイズで列の幅に収まり、左の列から番号が続く', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId('mode-selector-reading').click();
  const slider = page.locator('input[type="range"][min="12"][max="25"]');
  const columns = page.getByTestId('question-column');

  for (const cellSize of cellSizes) {
    await slider.fill(cellSize);
    await expect(columns).toHaveCount(2);
    await page.emulateMedia({ media: 'print' });
    const measured = await columns.evaluateAll((elements) =>
      elements.map((column) => {
        const box = column.getBoundingClientRect();
        const inner = Array.from(column.querySelectorAll('*')).map((el) =>
          el.getBoundingClientRect(),
        );
        return {
          left: box.left,
          right: box.right,
          innerLeft: Math.min(...inner.map((rect) => rect.left)),
          innerRight: Math.max(...inner.map((rect) => rect.right)),
          numbers: Array.from(column.children).map((row) => Number.parseInt(row.textContent ?? '')),
        };
      }),
    );
    await page.emulateMedia({ media: 'screen' });
    const [left, right] = measured;
    expect(left.right, `${cellSize}mm`).toBeLessThan(right.left);
    for (const column of measured) {
      expect(column.innerLeft, `${cellSize}mm`).toBeGreaterThanOrEqual(column.left - 0.5);
      expect(column.innerRight, `${cellSize}mm`).toBeLessThanOrEqual(column.right + 0.5);
    }
    expect(right.numbers).toHaveLength(left.numbers.length);
    const numbers = [...left.numbers, ...right.numbers];
    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
  }

  // 15mm は 13問 × 2列。1列に戻すと半分になり、再読み込みしても保たれる
  await slider.fill('15');
  await expect(columns.first().locator('> *')).toHaveCount(13);
  await page.getByRole('button', { name: '1列（少なめ）' }).click();
  await expect(columns).toHaveCount(0);
  await expect(page.locator('.a4-page .flex-grow > *')).toHaveCount(13);
  await page.reload();
  await expect(columns).toHaveCount(0);
  await page.getByTestId('mode-selector-writing').click();
  await expect(page.getByText('問題の並べ方')).toHaveCount(0);
});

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
