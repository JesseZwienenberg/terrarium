// The founders were bred under gentle conditions (tools/founders.ts). This step lets the two weakest lines, the leaf-eaters and the reed-eaters,
// live alone under the real rules for 240 generations and ships the line that did best. Nothing is scripted; only the choice of which run to keep is ours.
import fs from 'node:fs';
import { STOCK } from '../src/sim/stock.ts';
import { settlers } from '../src/sim/start.ts';
import { World } from '../src/sim/world.ts';
import { diet } from '../src/game/words.ts';
const WANT = ['', 'browser', 'reed-eater'],
  runs: [number, string][] = [
    [901, 'firstholm'],
    [902, 'twinmere'],
    [903, 'strands'],
    [904, 'firstholm'],
  ];
let src = fs.readFileSync('src/sim/stock.ts', 'utf8');
for (const k of [1, 2]) {
  let best = 0,
    g = '';
  for (const [seed, island] of runs) {
    const w = new World({ seed: seed + k * 50, island, founders: [{ g: settlers()[k].g, n: 120 }] });
    w.volcanoAt = 1e9;
    w.run(240 * 300);
    const s = w.recs[w.recs.length - 1].sp.find(q => diet(q.mean) === WANT[k]);
    const n = s?.n ?? 0;
    console.log(WANT[k], island, n);
    const score = n / (island === 'strands' && k === 2 ? 3 : 1);
    if (s && score > best) {
      best = score;
      g = w.spById.get(s.id)!.genome;
    }
  }
  if (g) src = src.replace(STOCK.founders[k], g);
}
fs.writeFileSync('src/sim/stock.ts', src);
