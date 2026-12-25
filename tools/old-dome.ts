// Grows the Old Dome: one island left alone for more than five thousand generations, with its whole history written down.
// node tools/old-dome.ts [generations] [island] [seed]   writes public/old/world.bin and public/old/book.json; run it again to go on after an interruption
import fs from 'node:fs';
import { GEN_TICKS } from '../src/contracts/index.ts';
import { night, type NightResult } from '../src/engine/night.ts';
import { absorb, newIsland, newSave } from '../src/game/core.ts';
import type { IslandState } from '../src/game/types.ts';
import { pack, unpack } from '../src/sim/save.ts';
import { newWorld } from '../src/sim/start.ts';
import type { World } from '../src/sim/world.ts';

const [, , gens = '6000', island = 'firstholm', seed = '1851'] = process.argv,
  KEEP = `.cache/old-${island}-${seed}`,
  NIGHT = 200;
// the calendar only matters to the newspaper, which the Old Dome does not have
const day = (n: number) => new Date(1890, 0, 1 + n, 8),
  S = newSave(day(0));
let I: IslandState, w: World;
if (fs.existsSync(KEEP + '.json')) {
  I = JSON.parse(fs.readFileSync(KEEP + '.json', 'utf8'));
  w = await unpack(new Uint8Array(fs.readFileSync(KEEP + '.bin')));
} else {
  I = newIsland(island, +seed, day(0));
  w = newWorld(+seed, island);
}
S.islands[island] = I;
while (w.tick < +gens * GEN_TICKS) {
  let r: NightResult | null = null;
  for (const m of night(w, NIGHT, { frames: false })) if (m?.k === 'done') r = m.r;
  absorb(S, I, r!, day(I.day + 1), { from: 'old' });
  I.papers = [];
  I.bets = [];
  w.evs.length = 0;
  fs.mkdirSync('.cache', { recursive: true });
  fs.writeFileSync(KEEP + '.json', JSON.stringify(I));
  fs.writeFileSync(KEEP + '.bin', await pack(w));
  const last = w.recs[w.recs.length - 1];
  console.log(last.gen, 'animals', last.pop, 'species', last.sp.filter(s => s.n >= 5).length, 'ever', I.sp.length, 'eggs', w.eggsHatched);
}
fs.mkdirSync('public/old', { recursive: true });
fs.writeFileSync('public/old/world.bin', await pack(w));
fs.writeFileSync('public/old/book.json', JSON.stringify(I));
console.log('world', fs.statSync('public/old/world.bin').size, 'book', fs.statSync('public/old/book.json').size);
