// Does every card do something, and is none of them simply good or simply bad?
// node tools/cards.ts <part> <parts> [out] [ids]: each card on a settled world of every island, eight treated copies against sixteen untouched ones.
import fs from 'node:fs';
import { CAUSES, G, GEN_TICKS, type GenRec } from '../src/contracts/index.ts';
import { family } from '../src/engine/trial.ts';
import { CARDS } from '../src/sim/cards.ts';
import { ISLANDS } from '../src/sim/islands.ts';
import { clone, reseed } from '../src/sim/save.ts';
import { newWorld } from '../src/sim/start.ts';
import type { World } from '../src/sim/world.ts';

export const GENS = 40,
  TREATED = 8,
  CONTROLS = 16,
  SETTLE = 300;
/** What is compared, fixed beforehand: everything in this list, for every card, with the threshold divided by the length of the list. */
export const MEASURES = [
  'animals',
  'species',
  'grass',
  'trees',
  'water',
  'meat-eaters',
  'illness',
  'hunger',
  'heat and cold',
  'drowning',
  'meadow',
  'wood',
  'marsh and shore',
  'night activity',
  'calls',
  'body size',
] as const;
export interface CardRow {
  island: string;
  card: string;
  copy: number;
  values: number[];
  residents: [number, number][];
}

function values(recs: GenRec[]): number[] {
  const last = recs.slice(-GENS),
    avg = (f: (r: GenRec) => number) => last.reduce((sum, r) => sum + f(r), 0) / last.length;
  const mean = (f: (s: GenRec['sp'][0]) => number) => avg(r => (r.pop ? r.sp.reduce((sum, s) => sum + s.n * f(s), 0) / r.pop : 0));
  const deaths = CAUSES.map((_, i) => last.reduce((sum, r) => sum + r.sp.reduce((n, s) => n + s.deaths[i], 0), 0)),
    all = Math.max(
      1,
      deaths.reduce((x, y) => x + y, 0),
    );
  return [
    avg(r => r.pop),
    avg(r => r.sp.filter(s => s.n >= 5).length),
    avg(r => r.grass),
    avg(r => r.trees),
    avg(r => r.water),
    avg(r => r.sp.reduce((n, s) => n + (s.mean[G.diet] > 110 ? s.n : 0), 0)),
    deaths[3] / all,
    deaths[0] / all,
    (deaths[4] + deaths[5]) / all,
    deaths[6] / all,
    mean(s => s.biome[3]),
    mean(s => s.biome[4]),
    mean(s => s.biome[1] + s.biome[2] + s.biome[5]),
    mean(s => s.night),
    mean(s => s.calls),
    mean(s => s.mean[G.size]),
  ];
}
function trial(start: World, island: string, card: string, copy: number): CardRow {
  const w = reseed(clone(start), copy * 101 + 7),
    residents = start.species.filter(s => s.n >= 20).map(s => s.id);
  w.recs.length = 0;
  w.evs.length = 0;
  if (card) w.input({ t: 0, k: 'card', id: card });
  w.run(GENS * GEN_TICKS);
  const last = w.recs.slice(-10),
    size = (sp: number) => {
      const kin = family(w, sp);
      return last.reduce((n, r) => n + r.sp.reduce((m, s) => m + (kin.has(s.id) ? s.n : 0), 0), 0) / last.length;
    };
  return { island, card, copy, values: values(w.recs), residents: residents.map(id => [id, size(id)]) };
}

if (process.argv[1].endsWith('cards.ts')) {
  const [, , part, parts, out = '.cache/cards', only] = process.argv,
    jobs: [string, string, number][] = [];
  for (const { id } of ISLANDS) {
    for (let copy = 0; copy < CONTROLS; copy++) jobs.push([id, '', copy]);
    for (const card of CARDS.filter(c => !only || only.split(',').includes(c.id)))
      for (let copy = 0; copy < TREATED; copy++) jobs.push([id, card.id, 1000 + copy]);
  }
  const lo = Math.floor((jobs.length * +part) / +parts),
    hi = Math.floor((jobs.length * (+part + 1)) / +parts),
    starts = new Map<string, World>(),
    rows: CardRow[] = [];
  for (const [island, card, copy] of jobs.slice(lo, hi)) {
    let start = starts.get(island);
    if (!start) {
      start = newWorld(9000 + ISLANDS.findIndex(q => q.id === island), island);
      start.run(SETTLE * GEN_TICKS);
      starts.set(island, start);
    }
    rows.push(trial(start, island, card, copy));
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/${part}.json`, JSON.stringify(rows));
  console.log(`part ${part}: ${rows.length} trials`);
}
