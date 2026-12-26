// Quick look at one world: node tools/probe.ts <seed> <gens> [island]
import fs from 'node:fs';
import { World } from '../src/sim/world.ts';
import { CAUSES, G } from '../src/contracts/index.ts';
import { STOCK } from '../src/sim/stock.ts';
import { fromB64 } from '../src/sim/math.ts';
const [, , seed = '1', gens = '100', island = 'firstholm'] = process.argv;
let f = process.env.SET ? JSON.parse(fs.readFileSync('.cache/set/' + process.env.SET + '.json', 'utf8')).g : STOCK.founders;
if (!f.length)
  f = fs
    .readdirSync('.cache/founders')
    .filter((x, i, a) => a.findIndex(y => y.split('-')[0] === x.split('-')[0]) === i)
    .map(x => fs.readFileSync('.cache/founders/' + x, 'utf8'));
const w = new World({ seed: +seed, island, founders: f.map((g: string) => ({ g: fromB64(g), n: 34 })) });
const t0 = performance.now();
let hash = '';
for (let g = 1; g <= +gens; g++) {
  w.run(300);
  if (g % Math.ceil(+gens / 12) === 0) {
    const r = w.recs[w.recs.length - 1],
      D = new Array(8).fill(0);
    for (const s of r.sp) s.deaths.forEach((d, i) => (D[i] += d));
    console.log(
      `g${g} pop ${r.pop} grass ${r.grass} tree ${r.trees} T ${r.temp} | ${r.sp.map(s => `#${s.id}:${s.n} m${s.meat} sz${s.mean[G.size]} nk${s.mean[G.neck]} wb${s.mean[G.web]} d${s.mean[G.diet]} sd${s.sd}`).join(' | ')} | dead ${D.map(
        (d, i) => (d ? CAUSES[i] + ' ' + d : ''),
      )
        .filter(Boolean)
        .join(', ')}`,
    );
  }
}
hash = w.hash();
console.log('ms/gen', ((performance.now() - t0) / +gens).toFixed(1), hash);
const k: Record<string, number> = {};
for (const e of w.evs) k[e.k] = (k[e.k] ?? 0) + 1;
console.log(JSON.stringify(k), 'ledger', (w.stock() - w.ledgerIn + w.ledgerOut).toExponential(2), 'of', w.ledgerIn | 0);
