// Flight mode, a phone that dies in the middle of the night, and a damaged save.
import { expect, test } from '@playwright/test';
import { phone, URL } from './phone.ts';

test('offline after the first visit, and nothing is ever lost', async ({ page, context }) => {
  const p = phone(page);
  await p.at('2026-06-01T20:00:00');
  await page.goto(URL);
  await page.locator('.first.in').waitFor({ timeout: 90_000 });
  await page.locator('.first').tap();
  await p.night();
  await p.press('Fold the paper');
  await p.quiet();
  const hash = () =>
    page.evaluate(async () => {
      const a = (window as any).terrarium;
      return (await a.eng.call('hash', { key: a.key })) as string;
    });

  await test.step('flight mode', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            let n = 0;
            for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).length;
            return n;
          }),
        { timeout: 60_000 },
      )
      .toBeGreaterThan(20);
    await page.reload();
    await p.quiet();
    await context.setOffline(true);
    await page.reload();
    await p.quiet();
    expect((await p.state()).day).toBe(1);
    expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px "Alegreya Sans"')))).toBe(true);
  });
  await test.step('killed halfway through the night', async () => {
    await p.at('2026-06-02T08:00:00');
    await page.reload();
    await page.locator('.lapse.in').waitFor({ timeout: 90_000 });
    await expect
      .poll(
        () =>
          page.evaluate(
            async () =>
              (await new Promise<IDBDatabase>(ok => {
                const r = indexedDB.open('terrarium');
                r.onsuccess = () => ok(r.result);
              })) &&
              new Promise<number>(async ok => {
                const db: IDBDatabase = await new Promise(o => {
                    const r = indexedDB.open('terrarium');
                    r.onsuccess = () => o(r.result);
                  }),
                  q = db.transaction(db.objectStoreNames[0]).objectStore(db.objectStoreNames[0]).getAllKeys();
                q.onsuccess = () => ok(q.result.filter(k => String(k).startsWith('part:')).length);
              }),
          ),
        { timeout: 180_000 },
      )
      .toBe(1);
    await page.reload();
    await p.night();
    expect((await p.state()).day).toBe(2);
    expect((await p.state()).papers).toBe(2);
    while (await page.locator('.sheet.in').count()) await p.back();
  });
  await test.step('away for a week: at most three nights', async () => {
    await p.at('2026-06-09T09:00:00');
    await page.reload();
    await p.night();
    const s = await p.state();
    expect(s.day).toBe(5);
    await p.shot('week');
    while (await page.locator('.sheet.in').count()) await p.back();
    await p.quiet();
  });
  await test.step('a damaged save goes back to the last good evening', async () => {
    await page.evaluate(async () => {
      const db: IDBDatabase = await new Promise(o => {
          const r = indexedDB.open('terrarium');
          r.onsuccess = () => o(r.result);
        }),
        n = db.objectStoreNames[0],
        t = db.transaction(n, 'readwrite');
      t.objectStore(n).put(new Uint8Array([1, 2, 3, 4, 5]), 'world:firstholm');
      await new Promise(o => {
        t.oncomplete = o;
      });
    });
    await page.reload();
    await p.quiet();
    await page.waitForTimeout(1500);
    expect((await p.state()).species).toBeGreaterThan(0);
    expect(typeof (await hash())).toBe('string');
  });
});
