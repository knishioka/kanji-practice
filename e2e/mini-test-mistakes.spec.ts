import { expect, test } from '@playwright/test';

test('ミニテストのまちがいだけを選んで読み・書き練習に切り替える', async ({ page }, testInfo) => {
  await page.goto('./');
  await page.getByTestId('mode-selector-writing').waitFor();
  await page.evaluate(() => {
    const key = 'kanji-practice-settings';
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    const entry = {
      id: 'test',
      grade: 1,
      mode: 'miniTest',
      executedAt: '2026-01-01T00:00:00Z',
      pageCount: 1,
      questionCount: 4,
      kanjiChars: ['山', '川', '木', '空'],
      settings: { ...saved.state.settings, grade: 1, mode: 'miniTest' },
    };
    saved.state.practiceHistory = [
      entry,
      { ...entry, id: 'empty', kanjiChars: [] },
      { ...entry, id: 'other', mode: 'writing' },
    ];
    saved.state.settings.grade = 2;
    saved.state.focusKanji = { 1: ['一'], 2: ['海'] };
    saved.state.excludedKanji = { 1: ['木'] };
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  const state = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('kanji-practice-settings') || '{}').state);
  const open = page.getByRole('button', { name: 'まちがえた字を練習' });
  await expect(open).toHaveCount(1);
  await open.click();
  const dialog = page.getByRole('dialog', { name: '1年生のまちがえた字を練習' });
  const apply = dialog.getByRole('button', { name: '練習プリントを作る' });
  await expect(dialog.locator('button[aria-pressed]')).toHaveText(['山', '川', '木除外中', '空']);
  await expect(dialog.getByRole('button', { name: /木.*除外中/ })).toBeDisabled();
  await expect(apply).toBeDisabled();
  const mountain = dialog.getByRole('button', { name: '山' });
  await mountain.press('Space');
  await mountain.press('Space');
  await expect(apply).toBeDisabled();
  await mountain.click();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await open.click();
  await expect(apply).toBeDisabled();
  await mountain.click();
  await dialog.getByRole('button', { name: '川' }).click();
  await testInfo.attach('まちがえた字の選択', {
    body: await dialog.screenshot(),
    contentType: 'image/png',
  });

  const before = await state();
  page.once('dialog', (d) => d.dismiss());
  await apply.click();
  await expect(dialog).toBeVisible();
  expect(await state()).toMatchObject({ settings: before.settings, focusKanji: before.focusKanji });
  page.once('dialog', (d) => d.accept());
  await apply.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('mode-selector-readingWriting')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await state()).toMatchObject({
    settings: { grade: 1, mode: 'readingWriting' },
    focusKanji: { 1: ['山', '川'], 2: ['海'] },
    excludedKanji: { 1: ['木'] },
  });
  await expect
    .poll(async () => {
      const { questions } = await state();
      return [...new Set(questions.map((q: { kanji: { char: string } }) => q.kanji.char))].sort();
    })
    .toEqual(['山', '川'].sort());
  await expect(page.locator('.a4-page').first()).toBeVisible();
});
