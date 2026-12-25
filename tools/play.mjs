// Plays the game in a phone-sized browser and takes pictures. node tools/play.mjs <outdir> [step,step…]; state is kept in <outdir>/profile between runs.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const req = createRequire(execSync('npm root -g').toString().trim() + '/x.js'),
  { chromium } = req('playwright');
export async function phone(dir, o = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const c = await chromium.launchPersistentContext(dir + '/profile', {
      viewport: { width: 412, height: 892 },
      deviceScaleFactor: 1,
      hasTouch: true,
      isMobile: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      ...o.ctx,
    }),
    p = c.pages()[0] ?? (await c.newPage());
  const errs = [];
  p.on('console', m => {
    if (m.type() === 'error' || m.type() === 'warning') {
      const t = m.text();
      if (!/GPU stall|swiftshader|GL Driver/i.test(t)) {
        errs.push(t);
        console.log('LOG', t.slice(0, 400));
      }
    }
  });
  p.on('pageerror', e => {
    errs.push(e.message);
    console.log('ERR', e.stack?.slice(0, 700));
  });
  const at = async iso => p.clock.setFixedTime(new Date(iso));
  const shot = async n => {
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${dir}/${n}.jpg`, quality: 80, type: 'jpeg' });
    console.log('shot', n);
  };
  const tap = async (t, opt = {}) => {
    const l = typeof t === 'string' ? p.locator('.sheet.in button, #hud button, .tile').filter({ hasText: t }).last() : t;
    await l.tap({ timeout: 15000, ...opt });
  };
  return { c, p, at, shot, tap, errs };
}
