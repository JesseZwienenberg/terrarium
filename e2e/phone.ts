import { expect, type Page } from '@playwright/test';

/** the smallest picture the game can draw: these tests look at behaviour, tools/play.mjs looks at pictures */
export const URL = './?tier=1&lite&seed=7';
export const shots = process.env.SHOTS;
export function phone(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  let n = 0;
  const me = {
    errors,
    /** the clock on the wall; it stands still until the test moves it */
    at: (iso: string) => page.clock.setFixedTime(new Date(iso)),
    shot: async (name: string) => {
      if (shots) {
        await page.waitForTimeout(700);
        // pictures are a souvenir: a machine without a graphics card may be too busy to take one
        await page
          .screenshot({ path: `${shots}/${String(n++).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 82, timeout: 15_000 })
          .catch(() => console.log('no picture of', name));
      }
    },
    sheet: () => page.locator('.sheet.in').last(),
    press: (text: string | RegExp) => page.locator('.sheet.in button, #hud button').filter({ hasText: text }).last().tap(),
    back: async () => {
      await page.goBack();
      await page.waitForTimeout(450);
    },
    paper: async () => {
      await page.locator('.sheet.paper.in').waitFor({ timeout: 6 * 60_000 });
      await page.waitForTimeout(600);
    },
    /** a look at the night, then on to the paper */
    night: async () => {
      await page.locator('.lapse.in').waitFor({ timeout: 120_000 });
      await page.waitForTimeout(4000);
      await me.shot('night');
      await page.locator('.lapse').getByRole('button', { name: 'Skip' }).tap();
      await me.paper();
    },
    state: () =>
      page.evaluate(() => {
        const a = (window as any).terrarium,
          I = a.S.islands[a.S.here];
        return {
          day: I.day as number,
          papers: I.papers.length as number,
          busy: a.busy as string,
          intro: a.S.intro as number,
          friends: I.friends.length as number,
          species: I.pop.at(-1)?.s.length as number,
          trials: a.S.trials.length as number,
          done: I.hand.done as string | undefined,
        };
      }),
    quiet: async () => {
      await expect.poll(async () => (await me.state()).busy, { timeout: 120_000 }).toBe('');
    },
  };
  return me;
}
