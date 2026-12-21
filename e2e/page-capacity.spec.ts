import { expect, type Page, test } from '@playwright/test';
import { A4, CELL_SIZE, QUESTION_COLUMNS } from '../src/constants/print';
import { allKanji } from '../src/data/kanji';
import type { PrintMode } from '../src/types';
import { mmToPx } from '../src/utils/units';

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
      // フッターの下に残る余白。負なら紙からはみ出している
      const slackMm = (paperBottom - (footer?.bottom ?? 0)) / px;
      return {
        count: heights.length,
        pageHeightMm: box.height / px,
        slackMm,
        // 列ごとの余白と、先頭の問題の高さ（1列なら要素は1つ）
        columns: groups.map((group, index) => ({
          slackMm: slackMm + (Math.max(...bottoms) - bottoms[index]) / px,
          firstMm: group[0]?.height ?? 0,
        })),
        tallestMm: Math.max(...heights),
      };
    }),
  );
  await page.emulateMedia({ media: 'screen' });
  return sheets;
}

for (const mode of modes) {
  test(`${mode}: 縦書きの全問題が段内に収まり、番号が右から左に続く`, async ({
    page,
  }, testInfo) => {
    await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
    await page.goto('/');
    await page.getByRole('button', { name: '5 5年生 (6級)', exact: true }).click();
    await page.getByLabel('ページ数', { exact: true }).fill('2');
    await page.getByTestId(`mode-selector-${mode}`).click();
    await page.getByLabel('ランダム出題').uncheck();
    await page.getByRole('button', { name: '縦書き', exact: true }).click();
    for (const size of cellSizes) {
      await page.locator('input[type="range"][min="12"][max="25"]').fill(size);
      const practice = page.getByLabel('練習マス数', { exact: true });
      if (await practice.count()) await practice.fill((await practice.getAttribute('max')) ?? '3');
      await expect(page.getByTestId('vertical-questions')).toHaveCount(2);
      if (usesStrokeData.has(mode)) await waitForStrokeData(page);
      await page.emulateMedia({ media: 'print' });
      const problems = await page.locator('.a4-page').evaluateAll(
        (sheets, { margin, width, height, cell }) => {
          const issues: string[] = [];
          let number = 1;
          for (const sheet of sheets) {
            const paper = sheet.getBoundingClientRect();
            if (Math.abs(paper.width - width) > 1 || Math.abs(paper.height - height) > 1) {
              issues.push('landscape A4');
            }
            for (const node of sheet.querySelectorAll(
              '.font-textbook.relative.border, .font-textbook.relative.border-2',
            )) {
              const box = node.getBoundingClientRect();
              if (Math.abs(box.width - cell) > 1 || Math.abs(box.height - cell) > 1)
                issues.push('cell size');
            }
            const footer = sheet.lastElementChild?.getBoundingClientRect();
            if (!footer || footer.bottom > paper.bottom - margin + 1) issues.push('footer');
            for (const band of sheet.querySelectorAll('[data-testid="vertical-band"]')) {
              const area = band.getBoundingClientRect();
              let right = paper.right - margin;
              for (const item of band.children) {
                const rect = item.getBoundingClientRect();
                if (
                  Number(item.getAttribute('data-question-number')) !== number ||
                  rect.right > right + 1 ||
                  rect.left < paper.left + margin - 1
                )
                  issues.push('order ' + number);
                right = rect.left;
                for (const part of item.querySelectorAll('div,svg,.border')) {
                  const box = part.getBoundingClientRect();
                  if (
                    box.bottom > area.bottom + 1 ||
                    box.left < rect.left - 1 ||
                    box.right > rect.right + 1
                  ) {
                    issues.push('overflow ' + number + ' ' + part.outerHTML.slice(0, 100));
                    break;
                  }
                }
                number++;
              }
            }
          }
          if (number === 1) issues.push('empty');
          return issues;
        },
        {
          margin: mmToPx(A4.MARGIN_MM),
          width: mmToPx(A4.HEIGHT_MM),
          height: mmToPx(A4.WIDTH_MM),
          cell: mmToPx(Number(size)),
        },
      );
      expect.soft(problems, `${mode} ${size}mm`).toEqual([]);
      if (size === '15')
        await page
          .locator('.a4-page')
          .first()
          .screenshot({ path: testInfo.outputPath(`vertical-${mode}.png`) });
      await page.emulateMedia({ media: 'screen' });
    }
  });

  test(`${mode}: 2枚とも紙面に収まり、余白を残さない（全マスサイズ）`, async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByRole('button', { name: '5 5年生 (6級)', exact: true }).click();
    await page.getByLabel('ページ数', { exact: true }).fill('2');
    await page.getByTestId(`mode-selector-${mode}`).click();
    // 出題順を固定し、毎回同じ紙面を確かめる
    await page.getByLabel('ランダム出題').uncheck();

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
        for (const [columnIndex, column] of sheet.columns.entries()) {
          // 次の列・次のページの先頭へ回った問題
          const following = sheet.columns[columnIndex + 1] ?? sheets[index + 1]?.columns[0];
          const next = variableHeight.has(mode) ? following?.firstMm : sheet.tallestMm;
          if (next !== undefined) expect(column.slackMm, where).toBeLessThan(next);
        }
      }
    }
  });
}

for (const [mode, maxCellSize] of Object.entries(QUESTION_COLUMNS.MAX_CELL_SIZE)) {
  test(`${mode}: 2列は列の幅に収まり、左の列から番号が続く`, async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    // 字幅はフォントで変わる（CI の Linux では1文字が約0.6px広い）。広い場合でも列に収まること
    await page.addStyleTag({
      content: '[data-testid="question-column"] { letter-spacing: 0.7px; }',
    });
    // 6年生は例文が長く、折り返しが最も多い
    await page.getByRole('button', { name: '6 6年生 (5級)', exact: true }).click();
    await page.getByTestId(`mode-selector-${mode}`).click();
    const slider = page.locator('input[type="range"][min="12"][max="25"]');
    const columns = page.getByTestId('question-column');

    for (const cellSize of cellSizes) {
      await slider.fill(cellSize);
      if (Number(cellSize) > maxCellSize) {
        await expect(columns).toHaveCount(0);
        await expect(page.getByRole('button', { name: '2列（多め）' })).toBeDisabled();
        continue;
      }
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
            numbers: Array.from(column.children).map((row) =>
              Number.parseInt(row.textContent ?? ''),
            ),
          };
        }),
      );
      await page.emulateMedia({ media: 'screen' });
      const [left, right] = measured;
      const where = `${mode} ${cellSize}mm`;
      expect(left.right, where).toBeLessThan(right.left);
      for (const column of measured) {
        expect(column.innerLeft, where).toBeGreaterThanOrEqual(column.left - 0.5);
        expect(column.innerRight, where).toBeLessThanOrEqual(column.right + 0.5);
      }
      const numbers = [...left.numbers, ...right.numbers];
      expect(numbers).toEqual(numbers.map((_, index) => index + 1));
    }
  });
}

test('文の書き取りで行末の「救助」のよみが横書きの列に収まる', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const key = 'kanji-practice-settings';
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    Object.assign(saved.state.settings, {
      grade: 6,
      mode: 'sentenceWriting',
      cellSize: 16,
      random: false,
    });
    saved.state.focusKanji = { 6: ['傷'] };
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  await page.addStyleTag({ content: '[data-testid="question-column"] { letter-spacing: 0.7px; }' });
  await page.emulateMedia({ media: 'print' });
  const ruby = page.getByText('きゅうじょ', { exact: true }).first();
  await expect(ruby).toBeVisible();
  const overflow = await ruby.evaluate((el) => {
    const column = el.closest('[data-testid="question-column"]');
    if (!column) throw new Error('横書きの列が見つかりません');
    return el.getBoundingClientRect().right - column.getBoundingClientRect().right;
  });
  expect(overflow).toBeLessThanOrEqual(0.5);
});

test('homophone: 長い見出しも2列の幅に1行で収まり、紙面からはみ出さない', async ({ page }) => {
  await page.goto('/');
  // 3年生の「整」「調」だけにすると、最も長い見出し【ととのえる】が繰り返し出る
  const excluded = allKanji
    .filter((kanji) => kanji.grade === 3 && !['整', '調'].includes(kanji.char))
    .map((kanji) => kanji.char);
  await page.evaluate((chars) => {
    const key = 'kanji-practice-settings';
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    saved.state.settings = { ...saved.state.settings, grade: 3, mode: 'homophone', random: false };
    saved.state.excludedKanji = { 3: chars };
    localStorage.setItem(key, JSON.stringify(saved));
  }, excluded);
  await page.reload();
  // 字幅の広いフォントでも収まること
  await page.addStyleTag({
    content: '[data-testid="question-column"] { letter-spacing: 0.7px; }',
  });
  for (const cellSize of cellSizes) {
    await page.locator('input[type="range"][min="12"][max="25"]').fill(cellSize);
    await expect(page.getByText('【ととのえる】').first()).toBeVisible();
    const [sheet] = await measureSheets(page);
    expect(sheet.slackMm, `${cellSize}mm`).toBeGreaterThanOrEqual(-0.5);
    const overflow = await page.getByTestId('question-column').evaluateAll((columns) =>
      columns.flatMap((column) => {
        const right = column.getBoundingClientRect().right;
        return Array.from(column.querySelectorAll('*'))
          .map((el) => el.getBoundingClientRect().right - right)
          .filter((excess) => excess > 0.5);
      }),
    );
    expect(overflow, `${cellSize}mm`).toEqual([]);
  }
});

test('reading: 1列と2列を切り替えられ、再読み込みしても保たれる', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId('mode-selector-reading').click();
  const slider = page.locator('input[type="range"][min="12"][max="25"]');
  const columns = page.getByTestId('question-column');

  // 15mm は 13問 × 2列。1列に戻すと半分になり、再読み込みしても保たれる
  await slider.fill('15');
  await expect(columns.first().locator('> *')).toHaveCount(13);
  await expect(columns.last().locator('> *')).toHaveCount(13);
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
