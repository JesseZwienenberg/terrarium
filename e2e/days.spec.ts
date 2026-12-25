// The first evening and three further days, by touch only, with a clock the test can move.
import { expect, test } from '@playwright/test';
import { phone, URL } from './phone.ts';

test('the first evening and three further days', async ({ page }) => {
  const p = phone(page);
  await p.at('2026-06-01T20:00:00');

  await test.step('an empty dome, one touch, and the first animals', async () => {
    await page.goto(URL);
    await page.locator('.first.in').waitFor({ timeout: 90_000 });
    await p.shot('empty');
    await page.locator('.first').tap();
    await page.waitForTimeout(6000);
    await p.shot('founders');
  });
  await test.step('two hundred generations, and the first Courier', async () => {
    await p.night();
    await p.shot('paper');
    await expect(p.sheet()).toContainText('The Dome Courier');
    expect((await p.state()).day).toBe(1);
    await p.press('Fold the paper');
    await page.waitForTimeout(1200);
  });
  await test.step('follow an animal and name it', async () => {
    for (const [x, y] of [
      [206, 470],
      [150, 480],
      [260, 480],
      [206, 420],
      [120, 440],
      [290, 440],
      [180, 520],
      [240, 400],
      [100, 500],
      [320, 500],
      [230, 450],
      [170, 440],
    ]) {
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(900);
      if (await page.locator('.c-btns').isVisible()) break;
    }
    await expect(page.locator('.c-btns')).toBeVisible();
    await page.waitForTimeout(2500);
    await p.shot('follow');
    await page.locator('.c-btns button').first().tap();
    await page.locator('.sheet.in input').fill('Bramble');
    await p.press('Save');
    await expect.poll(async () => (await p.state()).friends).toBe(1);
    await page.waitForTimeout(900);
    await p.back();
    await page.waitForTimeout(900);
  });
  const today = async () => {
    if (!(await page.locator('.sheet.today.in').count())) await p.press('Today');
    await page.waitForTimeout(500);
    await p.shot('today');
    await page.locator('.cardb').first().tap();
    await p.press(/^Play /);
    await page.waitForTimeout(1500);
    if (await page.locator('.aim').isVisible()) {
      await page.touchscreen.tap(206, 430);
      await page.waitForTimeout(1200);
      if (await page.locator('.aim').isVisible()) await page.touchscreen.tap(230, 400);
    }
    await expect.poll(async () => (await p.state()).done, { timeout: 20_000 }).toBeTruthy();
    await page.waitForTimeout(1500);
    await p.shot('played');
    await p.press('Today');
    await page.waitForTimeout(500);
    const bets = page.locator('.sheet.in .prob');
    for (let i = 0; i < (await bets.count()); i++) {
      // a slow machine without a graphics card can swallow a tap; a person would tap again
      await expect(async () => {
        await bets.nth(i).scrollIntoViewIfNeeded();
        const b = (await bets.nth(i).boundingBox())!;
        await page.touchscreen.tap(b.x + b.width * (0.2 + 0.22 * i), b.y + b.height / 2);
        await page.waitForTimeout(700);
        await expect(bets.nth(i)).not.toHaveClass(/unset/, { timeout: 500 });
      }).toPass({ timeout: 20_000 });
    }
    await p.shot('bets');
    expect(
      await page.evaluate(() => {
        const a = (window as any).terrarium;
        return a.S.islands[a.S.here].bets.filter((b: any) => b.p !== undefined && b.hit === undefined).length;
      }),
    ).toBe(await bets.count());
    await p.back();
  };
  await test.step('one card and three predictions', today);
  await test.step('the guided experiment', async () => {
    await p.press('Lab');
    await page.waitForTimeout(400);
    await p.press('Your first experiment');
    await page.waitForTimeout(400);
    await p.press('Make two copies');
    const title = (t: string) =>
      page
        .locator('.sheet.in .sheet-title')
        .last()
        .filter({ hasText: t })
        .waitFor({ timeout: 6 * 60_000 });
    await title('One pair');
    await p.press('Two untouched copies');
    await title('The same island');
    await p.press('Eight against eight');
    await title('Result');
    await p.shot('result');
    expect((await p.state()).trials).toBeGreaterThan(0);
    while (await page.locator('.sheet.in').count()) await p.back();
  });
  for (let day = 2; day <= 4; day++)
    await test.step(`day ${day}`, async () => {
      await p.at(`2026-06-0${day}T0${5 + day}:10:00`);
      if (day === 3)
        await page.evaluate(() => {
          document.dispatchEvent(new Event('visibilitychange'));
        });
      else await page.reload();
      await p.night();
      await p.shot(`paper-${day}`);
      const s = await p.state();
      expect(s.day).toBe(day);
      expect(s.papers).toBe(day);
      expect(s.species).toBeGreaterThan(0);
      await p.press('Fold the paper');
      await page.waitForTimeout(1500);
      await p.quiet();
      await today();
      await p.press('Book');
      await page.waitForTimeout(400);
      await p.press('Tree of life');
      await page.waitForTimeout(1500);
      await p.shot(`tree-${day}`);
      while (await page.locator('.sheet.in').count()) await p.back();
    });
  await test.step('the same day again brings no second night', async () => {
    await p.at('2026-06-04T22:30:00');
    await page.reload();
    await p.quiet();
    await page.waitForTimeout(3000);
    expect((await p.state()).day).toBe(4);
    await p.shot('night-dome');
  });
  expect(p.errors).toEqual([]);
});
