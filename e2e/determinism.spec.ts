// The same world in Node and in the browser, bit for bit, whatever is done to it.
import { expect, test } from '@playwright/test';
import type { Input } from '../src/contracts/index.ts';
import { newWorld } from '../src/sim/start.ts';
import { URL } from './phone.ts';

const story: [number, Input | null][] = [
  [500, { t: 0, k: 'card', id: 'rains' }],
  [500, { t: 0, k: 'card', id: 'hunters' }],
  [300, { t: 0, k: 'light', v: 0.35 }],
  [300, { t: 0, k: 'card', id: 'fire' }],
  [900, null],
];
for (const island of ['firstholm', 'strands'])
  test(`Node and Chromium agree on ${island}`, async ({ page }) => {
    const w = newWorld(31, island),
      here: string[] = [];
    for (const [n, i] of story) {
      w.run(n);
      if (i) {
        w.input({ ...i });
        w.applyDue();
      }
      here.push(w.hash());
    }
    await page.goto(URL);
    await page.locator('.first.in').waitFor({ timeout: 90_000 });
    const there = await page.evaluate(
      async ([island, story]) => {
        const e = (window as any).terrarium.eng,
          out: string[] = [];
        await e.create('twin', 31, island);
        for (const [n, i] of story as any) {
          await e.tick('twin', n, false);
          if (i) await e.input('twin', { ...i });
          out.push(await e.call('hash', { key: 'twin' }));
        }
        return out;
      },
      [island, story] as const,
    );
    expect(there).toEqual(here);
  });
