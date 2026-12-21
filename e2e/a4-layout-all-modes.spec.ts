import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { A4 } from '../src/constants/print';
import { getKanjiByGrade } from '../src/data/kanji';
import type { PrintMode } from '../src/types';
import { mmToPx } from '../src/utils/units';

// PrintMode に値を追加したとき、ここでコンパイルエラーになる（単一の定義源）
const modeDetails: Record<PrintMode, { name: string; selector: string }> = {
  reading: { name: '読み練習', selector: '読み練習' },
  writing: { name: '書き練習', selector: '書き練習' },
  strokeCount: { name: '画数', selector: '画数' },
  strokeOrder: { name: '書き順', selector: '書き順' },
  strokeSteps: { name: '書き順ステップ', selector: '書き順ステップ' },
  sentenceWriting: { name: '文の書き取り', selector: '文の書き取り' },
  confusable: { name: '誤字直し', selector: '誤字直し' },
  strokeQuiz: { name: '筆順・画数クイズ', selector: '筆順・画数クイズ' },
  sentence: { name: '例文写経', selector: '例文写経' },
  homophone: { name: '同音異字', selector: '同音異字' },
  radical: { name: '部首', selector: '部首' },
  okurigana: { name: '送りがな', selector: '送りがな' },
  antonym: { name: '対義語・類義語', selector: '対義語・類義語' },
  readingWriting: { name: '読み・書き練習', selector: '読み・書き練習' },
  miniTest: { name: '漢検風ミニテスト', selector: '漢検風ミニテスト' },
};

test.describe('全モードA4レイアウト確認', () => {
  const modes = Object.entries(modeDetails).map(([mode, details]) => ({
    ...details,
    mode: mode as PrintMode,
  }));

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForSelector('.a4-page');
  });

  for (const mode of modes) {
    test(`${mode.name}モードの既定のページ数を確認する`, async ({ page }, testInfo) => {
      // モード選択
      await page.getByTestId(`mode-selector-${mode.mode}`).click();
      await page.waitForTimeout(500);

      // フッターのページ情報を取得
      const footer = await page.locator('.a4-page').first().textContent();
      const pageInfo = footer?.match(/(\d+)\/(\d+)/);

      console.log(`${mode.name}: ${pageInfo?.[0] || 'not found'}`);

      if (mode.mode === 'miniTest') {
        await expect(page.getByTestId('mini-test')).toHaveCount(2);
      } else if (pageInfo) {
        expect(pageInfo[1]).toBe('1'); // 現在のページ
        expect(pageInfo[2]).toBe('1'); // 総ページ数
      }

      // スクリーンショット保存
      await page
        .locator('.a4-page')
        .first()
        .screenshot({
          path: testInfo.outputPath(`a4-${mode.name}.png`),
        });
    });
  }

  test('セルサイズ12mmで全モードがA4に収まる', async ({ page }) => {
    // 漢字サイズスライダーを探す（min=12, max=25）
    const cellSizeSlider = page.locator('input[type="range"][min="12"][max="25"]');

    for (const mode of modes.filter(({ mode }) => mode !== 'miniTest')) {
      await page.getByTestId(`mode-selector-${mode.mode}`).click();
      await page.waitForTimeout(200);
      await cellSizeSlider.fill('12');
      await page.waitForTimeout(300);

      const footer = await page.locator('.a4-page').first().textContent();
      const pageInfo = footer?.match(/(\d+)\/(\d+)/);

      console.log(`12mm ${mode.name}: ${pageInfo?.[0] || 'not found'}`);

      // 1ページであることを確認
      if (pageInfo) {
        expect(pageInfo[2]).toBe('1');
      }
    }
  });

  test('セルサイズ25mmで全モードがA4に収まる', async ({ page }) => {
    const cellSizeSlider = page.locator('input[type="range"][min="12"][max="25"]');

    for (const mode of modes.filter(({ mode }) => mode !== 'miniTest')) {
      await page.getByTestId(`mode-selector-${mode.mode}`).click();
      await page.waitForTimeout(200);
      await cellSizeSlider.fill('25');
      await page.waitForTimeout(300);

      const footer = await page.locator('.a4-page').first().textContent();
      const pageInfo = footer?.match(/(\d+)\/(\d+)/);

      console.log(`25mm ${mode.name}: ${pageInfo?.[0] || 'not found'}`);

      // 1ページであることを確認
      if (pageInfo) {
        expect(pageInfo[2]).toBe('1');
      }
    }
  });
});

test.describe('練習マスを最大にしても右端からはみ出さない', () => {
  // 5年生は長い読み（例: 訓 こころよ.い）を含むため、情報欄の幅が固定されているかも確かめられる
  for (const mode of [
    'writing',
    'readingWriting',
    'strokeOrder',
    'strokeSteps',
    'antonym',
  ] as const) {
    test(`${modeDetails[mode].name}: マス12/15/25mm × 練習マス最大`, async ({ page }) => {
      await page.goto('/');
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.getByRole('button', { name: '5 5年生 (6級)', exact: true }).click();
      await page.getByTestId(`mode-selector-${mode}`).click();
      const cellSizeSlider = page.locator('input[type="range"][min="12"][max="25"]');
      const practiceSlider = page.getByLabel('練習マス数');

      for (const cellSize of ['12', '15', '25']) {
        await cellSizeSlider.fill(cellSize);
        const max = await practiceSlider.getAttribute('max');
        await practiceSlider.fill(max ?? '3');
        await expect(practiceSlider).toHaveValue(max ?? '3');

        const overflow = await page.locator('.a4-page').evaluateAll((pages) =>
          pages.flatMap((sheet) => {
            const box = sheet.getBoundingClientRect();
            const style = getComputedStyle(sheet);
            const right = box.right - parseFloat(style.paddingRight);
            return Array.from(sheet.querySelectorAll('*'))
              .filter((el) => el.getBoundingClientRect().right > right + 1)
              .map((el) => `${el.tagName}.${el.className}`.slice(0, 80));
          }),
        );
        expect(overflow, `cellSize=${cellSize}mm`).toEqual([]);
        if (mode === 'antonym') {
          // 設定した数のマスが、どの問題にも同じだけ並ぶ
          const counts = await page
            .getByTestId('antonym-practice')
            .evaluateAll((rows) => rows.map((row) => row.children.length));
          expect(new Set(counts)).toEqual(new Set([Number(max)]));
        }
      }
    });
  }
});

test('漢検風ミニテストは読み・書き・配点付き解答がA4各1枚に収まる', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
  await page.goto('/');
  await page.getByRole('button', { name: '2 2年生 (9級)', exact: true }).click();
  await page.getByLabel('ランダム出題').uncheck();
  await page.getByLabel('ページ数', { exact: true }).fill('3');
  await page.getByTestId('mode-selector-miniTest').click();
  const exam = page.getByTestId('mini-test');
  await expect(page.locator('.a4-page')).toHaveCount(2);
  await expect(exam.first()).toContainText(/合計\s*\/100点/);
  await expect(exam.first()).toContainText('合格ライン 70点');
  await expect(exam.first()).toContainText('1/2');
  await expect(exam.last()).toContainText('2/2');
  await expect(exam.first().locator('li')).toHaveCount(25);
  await expect(exam.last().locator('li')).toHaveCount(25);
  await expect(page.getByLabel('ページ数', { exact: true })).toHaveCount(0);
  await page.getByLabel('解答ページをつける').check();
  const key = page.getByTestId('answer-sheet');
  await expect(page.locator('.a4-page')).toHaveCount(3);
  await expect(page.getByText('問題用紙 2枚（50問） ＋ 解答 1枚')).toBeVisible();
  for (const sheet of [exam, key]) {
    await expect(sheet.locator('section h2')).toHaveText(['読み', '書き']);
    for (const section of ['reading', 'writing']) {
      await expect(sheet.locator(`[data-section="${section}"] li`)).toHaveCount(25);
    }
    const rows = sheet.locator('[data-question-number]');
    const numbers = await rows.evaluateAll((items) =>
      items.map((li) => Number(li.getAttribute('data-question-number'))),
    );
    expect(numbers).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    await expect(rows.getByText('2点', { exact: true })).toHaveCount(50);
  }
  await expect(key.locator('li strong')).toHaveCount(50);

  for (const media of ['screen', 'print'] as const) {
    await page.emulateMedia({ media });
    for (const [id, width, height] of [
      ['reading-line', 50, 12],
      ['writing-box', 15, 15],
    ] as const) {
      const fields = exam.getByTestId(id);
      await expect(fields).toHaveCount(25);
      const sizes = await fields.evaluateAll((els) =>
        els.map((el) => {
          const rect = el.getBoundingClientRect();
          return [rect.width, rect.height];
        }),
      );
      for (const [w, h] of sizes) {
        expect(w).toBeCloseTo(mmToPx(width), 1);
        expect(h).toBeCloseTo(mmToPx(height), 1);
      }
    }
    for (const sheet of [exam.first(), exam.last(), key]) {
      const bounds = await sheet.evaluate((el) => {
        const page = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const left = page.left + parseFloat(style.paddingLeft);
        const right = page.right - parseFloat(style.paddingRight);
        const bottom = page.bottom - parseFloat(style.paddingBottom);
        return {
          height: page.height,
          width: page.width,
          fits: Array.from(el.querySelectorAll('li, li > *, h1, h2')).every((child) => {
            const rect = child.getBoundingClientRect();
            return rect.left >= left - 1 && rect.right <= right + 1 && rect.bottom <= bottom + 1;
          }),
        };
      });
      expect(Math.abs(bounds.width - mmToPx(A4.WIDTH_MM))).toBeLessThan(2);
      expect(Math.abs(bounds.height - mmToPx(A4.HEIGHT_MM))).toBeLessThan(2);
      expect(bounds.fits).toBe(true);
    }
  }
  const sheets = { questions: exam.first(), writing: exam.last(), answers: key };
  for (const [name, sheet] of Object.entries(sheets)) {
    await testInfo.attach(`mini-test-${name}`, {
      body: await sheet.screenshot(),
      contentType: 'image/png',
    });
  }
  const printed = await page.pdf({ preferCSSPageSize: true });
  expect(printed.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(3);
  await page.emulateMedia({ media: 'screen' });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF保存', exact: true }).click();
  const pdf = await readFile(await (await download).path());
  expect(pdf.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(3);
  await testInfo.attach('mini-test.pdf', { body: pdf, contentType: 'application/pdf' });
  await expect(page.getByText(/2ページ ・ 50問/).first()).toBeVisible();
  await page.getByTestId('mode-selector-reading').click();
  await expect(page.getByLabel('ページ数', { exact: true })).toHaveValue('3');
});

test('「理」の書き練習はお手本なしでも文脈が分かり、印刷時にも収まる', async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
  await page.goto('/');
  await page.getByTestId('mode-selector-writing').click();
  await page.evaluate(() => {
    const key = 'kanji-practice-settings';
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    Object.assign(saved.state.settings, {
      grade: 2,
      mode: 'writing',
      showHint: false,
      random: false,
    });
    saved.state.focusKanji = { 2: ['理', '里', '会', '合', '紙', '買'] };
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  const prompts = page.getByTestId('writing-prompt');
  const wideFont = await page.addStyleTag({
    content: '[data-testid="writing-prompt"] { letter-spacing: 0.5px; }',
  });
  for (const size of ['12', '25', '15']) {
    await page.emulateMedia({ media: 'screen' });
    await page.locator('input[type="range"][min="12"][max="25"]').fill(size);
    await page.emulateMedia({ media: 'print' });
    await expect(prompts.filter({ hasText: '□科の時間' }).first()).toBeAttached();
    const invalid = await prompts.evaluateAll((els) =>
      els
        .filter(
          (el) =>
            el.scrollWidth > el.clientWidth + 1 ||
            el.lastElementChild?.textContent === '□' ||
            /[理里会合紙買]/.test(el.textContent ?? ''),
        )
        .map((el) => ({ prompt: el.textContent, width: el.clientWidth, actual: el.scrollWidth })),
    );
    expect(invalid, `${size}mm`).toEqual([]);
  }
  await wideFont.evaluate((style) => style.remove());
  await testInfo.attach('writing-context', {
    body: await page.locator('.a4-page').first().screenshot(),
    contentType: 'image/png',
  });
});

test('ミニテストは25問まで1枚にまとめ、26問からは読みと書きを分ける', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('mode-selector-miniTest').click();
  for (const n of [1, 25, 26, 49]) {
    await page.evaluate(
      (chars) => {
        const key = 'kanji-practice-settings';
        const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
        Object.assign(saved.state.settings, {
          grade: 6,
          mode: 'miniTest',
          random: false,
          showAnswerSheet: true,
          title: '長いタイトル'.repeat(14),
        });
        saved.state.focusKanji = { 6: chars };
        localStorage.setItem(key, JSON.stringify(saved));
      },
      getKanjiByGrade([6])
        .slice(0, n)
        .map((k) => k.char),
    );
    await page.reload();
    const exam = page.getByTestId('mini-test');
    await expect(exam).toHaveCount(n <= 25 ? 1 : 2);
    await expect(exam.getByTestId('reading-line')).toHaveCount(Math.ceil(n / 2));
    await expect(exam.getByTestId('writing-box')).toHaveCount(Math.floor(n / 2));
    await expect(page.getByTestId('answer-sheet').locator('strong')).toHaveCount(n);
    await page.emulateMedia({ media: 'print' });
    const overflow = await page.locator('.a4-page').evaluateAll((sheets) =>
      sheets.flatMap((sheet) => {
        const rect = sheet.getBoundingClientRect();
        const bottom = rect.bottom - parseFloat(getComputedStyle(sheet).paddingBottom);
        const extra = (sheet.lastElementChild?.getBoundingClientRect().bottom ?? Infinity) - bottom;
        const wide = Array.from(sheet.querySelectorAll('li'))
          .filter((row) => row.scrollWidth > row.clientWidth + 1)
          .map((row) => row.textContent);
        return extra > 1 ? [`footer +${extra}px`, ...wide] : wide;
      }),
    );
    expect(overflow, `${n}問`).toEqual([]);
  }
});

test.describe('例文写経モード - 練習行数のA4収まり', () => {
  const sentencePracticeRowsSlider = 'input[aria-label="例文写経の練習行数"]';
  const cellSizeSliderSelector = 'input[type="range"][min="12"][max="25"]';

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForSelector('.a4-page');
    // 例文写経モードに切替
    await page.getByTestId('mode-selector-sentence').click();
    await page.waitForTimeout(300);
  });

  test('例文写経モード切替時に練習行数スライダーが表示される（デフォルト2行）', async ({
    page,
  }) => {
    const slider = page.locator(sentencePracticeRowsSlider);
    await expect(slider).toBeVisible();
    await expect(slider).toHaveValue('2');
  });

  test('cellSize=15 × 練習行数=2（デフォルト）でA4 1ページに収まりはみ出さない', async ({
    page,
  }) => {
    await page.locator(cellSizeSliderSelector).fill('15');
    await page.locator(sentencePracticeRowsSlider).fill('2');
    await page.waitForTimeout(400);

    const a4Page = page.locator('.a4-page').first();
    const hasOverflow = await a4Page.evaluate(
      (el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
    );
    expect(hasOverflow).toBe(false);

    const footer = await a4Page.textContent();
    const pageInfo = footer?.match(/(\d+)\/(\d+)/);
    if (pageInfo) {
      expect(pageInfo[2]).toBe('1');
    }
  });

  test('cellSize=12 × 練習行数=3 でA4 1ページに収まる', async ({ page }) => {
    await page.locator(cellSizeSliderSelector).fill('12');
    await page.waitForTimeout(200);
    await page.locator(sentencePracticeRowsSlider).fill('3');
    await page.waitForTimeout(400);

    const a4Page = page.locator('.a4-page').first();
    const hasOverflow = await a4Page.evaluate(
      (el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
    );
    expect(hasOverflow).toBe(false);

    const footer = await a4Page.textContent();
    const pageInfo = footer?.match(/(\d+)\/(\d+)/);
    if (pageInfo) {
      expect(pageInfo[2]).toBe('1');
    }
  });

  test('cellSize=25 × 練習行数=3 でも印刷時にはみ出さない（折り返す例文は1枚1問）', async ({
    page,
  }) => {
    await page.locator(cellSizeSliderSelector).fill('25');
    await page.waitForTimeout(200);
    await page.locator(sentencePracticeRowsSlider).fill('3');
    await page.waitForTimeout(400);

    // 25mm は1行7マスなので、8字以上の例文は2行に折り返して1問約217mmになる。
    // 1行の例文なら2問、折り返す例文なら1問を、紙面からはみ出さずに入れる。
    await page.emulateMedia({ media: 'print' });
    const sheet = await page
      .locator('.a4-page')
      .first()
      .evaluate((el) => {
        const bottom =
          el.getBoundingClientRect().bottom - parseFloat(getComputedStyle(el).paddingBottom);
        const footer = el.lastElementChild?.getBoundingClientRect();
        return {
          count: el.querySelector('.flex-grow')?.children.length ?? 0,
          footerFits: (footer?.bottom ?? Number.POSITIVE_INFINITY) <= bottom + 1,
        };
      });
    await page.emulateMedia({ media: 'screen' });
    expect(sheet.count).toBeGreaterThanOrEqual(1);
    expect(sheet.footerFits).toBe(true);
  });

  test('reading モードに切替えると練習行数スライダーは非表示', async ({ page }) => {
    await page.getByTestId('mode-selector-reading').click();
    await page.waitForTimeout(300);
    const slider = page.locator(sentencePracticeRowsSlider);
    await expect(slider).toHaveCount(0);
  });
});
