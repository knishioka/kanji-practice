import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { getKanjiByGrade } from '../src/data/kanji';
import { mmToPx } from '../src/utils/units';

function expectA4(pdf: Buffer, count: number, landscape = true) {
  const boxes = [
    ...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/g),
  ];
  expect(boxes).toHaveLength(count);
  for (const [, width, height] of boxes) {
    expect(Math.abs((Number(width) * 25.4) / 72 - (landscape ? 297 : 210))).toBeLessThan(0.5);
    expect(Math.abs((Number(height) * 25.4) / 72 - (landscape ? 210 : 297))).toBeLessThan(0.5);
  }
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
  await page.goto('/');
  await page.getByRole('button', { name: '2 2年生 (9級)', exact: true }).click();
  await page.getByLabel('ランダム出題').uncheck();
});

test('書き練習の向きが保存され、縦書きの語の右に読み、下にマスが並ぶ', async ({
  page,
}, testInfo) => {
  const horizontal = page.getByRole('button', { name: '横書き', exact: true });
  const vertical = page.getByRole('button', { name: '縦書き', exact: true });
  await expect(horizontal).toHaveAttribute('aria-pressed', 'true');
  await vertical.click();
  await page.evaluate(() => {
    const key = 'kanji-practice-settings';
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    saved.state.focusKanji = { 2: ['理', '里', '会', '合', '紙', '買', '海', '秋', '雲', '黒'] };
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  await expect(vertical).toHaveAttribute('aria-pressed', 'true');
  const prompt = page.getByTestId('writing-prompt').filter({ hasText: '□科の時間' }).first();
  await expect(prompt).toContainText('りかのじかん');
  const [ruby, word, second, answer] = await prompt.evaluate((el) => {
    const [ruby, word] = el.children[0].children;
    return [ruby, word, word.children[1], el.nextElementSibling].map((node) =>
      node!.getBoundingClientRect().toJSON(),
    );
  });
  expect(ruby.left).toBeGreaterThanOrEqual(word.right - 1);
  expect(second.top).toBeGreaterThan(word.top);
  expect(answer.top).toBeGreaterThan(word.bottom);
  await expect(page.locator('.a4-page').first()).toContainText('下のマス');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF保存', exact: true }).click();
  await (await download).saveAs(testInfo.outputPath('vertical-writing.pdf'));
  await page.getByTestId('mode-selector-reading').click();
  await expect(page.getByTestId('vertical-band')).toHaveCount(2);
  await page.getByRole('button', { name: '1段（少なめ）' }).click();
  await expect(page.getByTestId('vertical-band')).toHaveCount(1);
  await horizontal.click();
  await expect(page.getByTestId('vertical-band')).toHaveCount(0);
  expectA4(await page.pdf({ preferCSSPageSize: true }), 1, false);
  await expect(page.getByRole('button', { name: '1列（少なめ）' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page
    .getByRole('listitem')
    .filter({ hasText: '書き練習・縦書き' })
    .getByRole('button', { name: '同じ設定で作る' })
    .click();
  await expect(vertical).toHaveAttribute('aria-pressed', 'true');
  await expect(prompt).toContainText('りかのじかん');
});

for (const mode of ['sentence', 'sentenceWriting'] as const) {
  test(`縦書きの ${mode} は大きなマスでもブラウザ印刷とPDFの枚数が一致する`, async ({
    page,
  }, testInfo) => {
    await page.getByTestId(`mode-selector-${mode}`).click();
    await page.getByRole('button', { name: '縦書き', exact: true }).click();
    await page.getByLabel('ページ数', { exact: true }).fill('2');
    await page.locator('input[type="range"][min="12"][max="25"]').fill('25');
    await expect(page.getByTestId('vertical-questions')).toHaveCount(2);
    await page.emulateMedia({ media: 'print' });
    const print = await page.pdf({ preferCSSPageSize: true });
    expectA4(print, 2);
    await page.emulateMedia({ media: 'screen' });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'PDF保存', exact: true }).click();
    const file = testInfo.outputPath(`vertical-${mode}.pdf`);
    await (await download).saveAs(file);
    const pdf = await readFile(file);
    expectA4(pdf, 2);
    await testInfo.attach(`vertical-${mode}.pdf`, { body: pdf, contentType: 'application/pdf' });
  });
}

test('縦書きのプレビューは幅に合わせ、解答の表も同じA4横置きで印刷する', async ({
  page,
}, testInfo) => {
  await page.getByTestId('mode-selector-reading').click();
  await page.getByRole('button', { name: '縦書き', exact: true }).click();
  await page.getByLabel('解答ページをつける').check();
  const sheets = page.locator('.a4-page');
  const answers = page.getByTestId('answer-sheet');
  await expect(sheets).toHaveCount(2);
  await expect(answers.locator('tbody tr')).toHaveCount(14);
  await expect(answers.locator('table')).toHaveCount(2);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const paper = await sheets.first().boundingBox();
    expect(paper!.width / paper!.height).toBeCloseTo(297 / 210, 1);
    expect(paper!.x + paper!.width).toBeLessThanOrEqual(width + 1);
  }
  await page.emulateMedia({ media: 'print' });
  const boxes = page.getByTestId('reading-box');
  await expect(boxes).toHaveCount(14);
  expect((await boxes.first().boundingBox())!.width).toBeCloseTo(mmToPx(15), 1);
  await answers.screenshot({ path: testInfo.outputPath('vertical-answers.png') });
  expectA4(await page.pdf({ preferCSSPageSize: true }), 2);
  await page.emulateMedia({ media: 'screen' });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF保存', exact: true }).click();
  const file = testInfo.outputPath('vertical-answers.pdf');
  await (await download).saveAs(file);
  expectA4(await readFile(file), 2);
});

test('ランダム出題のミニテストは向きを変えても同じ問題を印刷できる', async ({ page }) => {
  await page.getByLabel('ランダム出題').check();
  await page.getByTestId('mode-selector-miniTest').click();
  await page.getByLabel('解答ページをつける').check();
  const answers = page.getByTestId('answer-sheet').locator('li strong');
  await expect(answers).toHaveCount(50);
  const original = await answers.allTextContents();
  await page.getByRole('button', { name: '縦書き', exact: true }).click();
  await expect(page.getByTestId('vertical-band').first()).toBeVisible();
  await expect(page.getByTestId('mini-test')).toHaveCount(3);
  await expect(answers).toHaveText(original);
  await page.getByRole('button', { name: '横書き', exact: true }).click();
  await expect(page.getByTestId('mini-test')).toHaveCount(2);
  await expect(answers).toHaveText(original);
});

for (const [count, counts] of [
  [50, [13, 12, 25]],
  [27, [7, 7, 13]],
  [26, [13, 13]],
  [25, [13, 12]],
  [14, [7, 7]],
  [13, [13]],
  [1, [1]],
] as const) {
  test(`縦書きミニテスト ${count}問の記入欄、解答とPDF`, async ({ page }, testInfo) => {
    test.setTimeout(90000);
    await page.getByTestId('mode-selector-miniTest').click();
    await page.getByRole('button', { name: '縦書き', exact: true }).click();
    await page.getByLabel('解答ページをつける').check();
    if (count < 50) {
      await page.evaluate(
        (excluded) => {
          const key = 'kanji-practice-settings';
          const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
          saved.state.excludedKanji = { 2: excluded };
          localStorage.setItem(key, JSON.stringify(saved));
        },
        getKanjiByGrade([2])
          .slice(count)
          .map((k) => k.char),
      );
      await page.reload();
    }
    const exam = page.getByTestId('mini-test');
    const pages = counts.length;
    await expect(exam).toHaveCount(pages);
    await expect(page.getByText(`問題用紙 ${pages}枚（${count}問） ＋ 解答 1枚`)).toBeVisible();
    await expect(exam.locator('li')).toHaveCount(count);
    expect(
      await exam.evaluateAll((sheets) =>
        sheets.map((sheet) => sheet.querySelectorAll('li').length),
      ),
    ).toEqual(counts);
    expect(
      await exam
        .locator('li')
        .evaluateAll((items) => items.map((item) => Number(item.dataset.questionNumber))),
    ).toEqual(Array.from({ length: count }, (_, i) => i + 1));
    await expect(page.getByTestId('answer-sheet').locator('li strong')).toHaveCount(count);
    await page.emulateMedia({ media: 'print' });
    const overflowing = await page.locator('.a4-page').evaluateAll(
      (sheets, margin) =>
        sheets.flatMap((sheet) => {
          const paper = sheet.getBoundingClientRect();
          return [
            ...sheet.querySelectorAll(
              'li, li > *, section, table, [data-testid="writing-box"], [data-testid="reading-box"]',
            ),
          ]
            .filter((el) => {
              const rect = el.getBoundingClientRect();
              return (
                rect.bottom > paper.bottom - margin + 1 ||
                rect.left < paper.left + margin - 1 ||
                rect.right > paper.right - margin + 1 ||
                el.scrollWidth > el.clientWidth + 1
              );
            })
            .map((el) => el.outerHTML.slice(0, 80));
        }),
      mmToPx(15),
    );
    expect(overflowing).toEqual([]);
    const reading = exam.locator('[data-section="reading"]');
    await expect(reading.first()).toContainText('下の わく');
    const misplaced = await reading.locator('li').evaluateAll((items) =>
      items
        .filter((item) => {
          const box = item.querySelector('[data-testid="reading-box"]')!;
          const prompt = box.previousElementSibling!.getBoundingClientRect();
          const field = box.getBoundingClientRect();
          const number = item.firstElementChild!.getBoundingClientRect();
          const style = getComputedStyle(box);
          const center = (rect: DOMRect) => rect.left + rect.width / 2;
          return (
            field.top <= prompt.bottom ||
            prompt.top < number.bottom - 1 ||
            Math.abs(center(field) - center(prompt)) > 1 ||
            Math.abs(center(field) - center(number)) > 1 ||
            [
              style.borderTopWidth,
              style.borderRightWidth,
              style.borderBottomWidth,
              style.borderLeftWidth,
            ].some((width) => parseFloat(width) < 1) ||
            box.childElementCount !== 0
          );
        })
        .map((item) => item.dataset.questionNumber),
    );
    expect(misplaced).toEqual([]);
    for (const [testid, w, h] of [
      ['writing-box', 15, 15],
      ['reading-box', 15, 80],
    ] as const) {
      const fields = exam.getByTestId(testid);
      await expect(fields).toHaveCount(
        testid === 'writing-box' ? Math.floor(count / 2) : Math.ceil(count / 2),
      );
      for (const { width, height } of await fields.evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().toJSON()),
      )) {
        expect(width).toBeCloseTo(mmToPx(w), 1);
        expect(height).toBeCloseTo(mmToPx(h), 1);
      }
    }
    for (let i = 0; i < pages; i++) {
      await exam.nth(i).screenshot({ path: testInfo.outputPath(`vertical-${count}-${i}.png`) });
    }
    const print = await page.pdf({ preferCSSPageSize: true });
    expectA4(print, pages + 1);
    await page.emulateMedia({ media: 'screen' });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'PDF保存', exact: true }).click();
    const file = testInfo.outputPath(`mini-${count}.pdf`);
    await (await download).saveAs(file);
    const pdf = await readFile(file);
    expectA4(pdf, pages + 1);
    await testInfo.attach('縦書きミニテスト', { body: pdf, contentType: 'application/pdf' });
  });
}
