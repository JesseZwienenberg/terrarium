// node tools/shot.mjs <url> <out.png|jpg> [w] [h] [scale] : screenshot once window.ready is set
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const req = createRequire(execSync('npm root -g').toString().trim() + '/x.js'),
  { chromium } = req('playwright');
const [, , url, out, w = '412', h = '892', s = '1'] = process.argv,
  b = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  }),
  p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +s });
p.on('console', m => {
  if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 600));
});
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(url);
await p.waitForFunction('window.ready', null, { timeout: 90000 });
await p.screenshot({ path: out });
await b.close();
