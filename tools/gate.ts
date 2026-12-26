// The gate: is the world interesting? node tools/gate.ts run <from> <to> <gens> [out]  |  node tools/gate.ts report
import fs from 'node:fs';
import { G, GEN_TICKS, type GenRec } from '../src/contracts/index.ts';
import { ISLANDS } from '../src/sim/islands.ts';
import { newWorld, settlers } from '../src/sim/start.ts';
import { World } from '../src/sim/world.ts';
import { fork } from 'node:child_process';
import { fromB64 } from '../src/sim/math.ts';
export interface Row {
  seed: number;
  island: string;
  gens: number;
  ms: number;
  alive: number;
  eggs: number;
  dom: number;
  born: number;
  died: number;
  nights: number[];
  hist: number[][];
  niche: number[];
  mid: number[];
  pop: number[];
  bouts: Bout[];
  hash: string;
}
export interface Bout {
  ancestor: string;
  evolved: number;
  old: number;
}
/** Changes a newspaper could report, counted from the records: births and deaths of species, plagues, eruptions, ice, booms, crashes and marked changes of body. */
export function newsworthy(recs: GenRec[], evs: { t: number; k: string; w?: number; sp?: number }[], from: number, to: number): number {
  let n = 0;
  for (const e of evs)
    if (
      (e.t > from * GEN_TICKS &&
        e.t <= to * GEN_TICKS &&
        ['split', 'outbreak', 'volcano', 'iceStart', 'iceEnd', 'merge', 'eggs'].includes(e.k)) ||
      (e.k === 'extinct' && (e.w ?? 0) >= 12 && e.t > from * GEN_TICKS && e.t <= to * GEN_TICKS)
    )
      n++;
  const a = recs[from],
    b = recs[to];
  if (a && b)
    for (const s of b.sp) {
      const o = a.sp.find(q => q.id === s.id);
      if (!o || s.n < 10 || o.n < 10) continue;
      const r = s.n / o.n;
      if (r > 2 || r < 0.5) n++;
      for (const g of ['size', 'neck', 'web', 'jaws', 'diet', 'armour', 'fur', 'glow', 'crest', 'eyes', 'legLen'] as const)
        if (Math.abs(s.mean[G[g]] - o.mean[G[g]]) > 30) {
          n++;
          break;
        }
    }
  return n;
}
/** Share of the population that lives by grazing, browsing, water plants, roots and meat, and how full the island is. */
function niches(rec: GenRec): number[] {
  const share = [0, 0, 0, 0, 0, rec.pop / 720];
  for (const s of rec.sp) {
    const m = s.mean,
      k = m[G.diet] > 110 ? 4 : m[G.web] > 110 ? 2 : m[G.jaws] > 130 ? 3 : m[G.neck] > 110 ? 1 : 0;
    share[k] += s.n / rec.pop;
  }
  return share;
}
/** Forty evolved animals and forty of the very settlers they descend from, on the same fresh and otherwise empty island. Who holds it 40 generations later? */
function contest(w: World, seed: number, island: string): Bout[] {
  const bouts: Bout[] = [];
  for (const s of w.species
    .filter(q => q.n >= 15)
    .sort((a, b) => b.n - a.n)
    .slice(0, 2)) {
    let root = s;
    while (root.how === 'split' && w.spById.has(root.parent)) root = w.spById.get(root.parent)!;
    if (root.how !== 'founder') continue;
    const arena = new World({ seed: seed + 100_000, island }),
      settler = settlers()[root.id - 1];
    if (!settler) continue;
    arena.found(fromB64(s.genome), 40);
    const line = new Map<number, boolean>();
    for (let i = 0; i < arena.hi; i++) if (arena.alive[i]) line.set(arena.id[i], true);
    arena.found(settler.g, 40);
    for (let i = 0; i < arena.hi; i++) if (arena.alive[i] && !line.has(arena.id[i])) line.set(arena.id[i], false);
    // species may merge, so animals are counted by their mothers: everyone belongs to the side their mother came from
    for (let t = 0; t < 40 * GEN_TICKS; t++) {
      arena.step();
      for (let i = 0; i < arena.hi; i++)
        if (arena.alive[i] && !line.has(arena.id[i])) line.set(arena.id[i], line.get(arena.mum[i]) ?? false);
    }
    let evolved = 0,
      old = 0;
    for (let i = 0; i < arena.hi; i++)
      if (arena.alive[i]) {
        if (line.get(arena.id[i])) evolved++;
        else old++;
      }
    bouts.push({ ancestor: `settler ${root.id}`, evolved, old });
  }
  return bouts;
}
function one(seed: number, gens: number): Row {
  const island = ISLANDS[seed % ISLANDS.length].id,
    w = newWorld(seed, island),
    t0 = performance.now();
  w.run(gens * GEN_TICKS);
  const ms = performance.now() - t0;
  let run = 0,
    dom = 0;
  const hist: number[][] = [],
    pop: number[] = [];
  for (const r of w.recs) {
    const top = r.sp[0]?.n ?? 0;
    run = top > 0.7 * r.pop ? run + 1 : 0;
    dom = Math.max(dom, run);
    if (r.gen % 20 === 0) {
      hist.push(r.sp.filter(s => s.n >= 5).map(s => s.n));
      pop.push(r.pop);
    }
  }
  const nights: number[] = [];
  for (let g = 200; g <= gens; g += 200) nights.push(newsworthy(w.recs, w.evs, g - 200, g));
  const last = w.recs[w.recs.length - 1];
  return {
    seed,
    island,
    gens,
    ms,
    alive: last.sp.filter(s => s.n >= 5).length,
    eggs: w.eggsHatched,
    dom,
    born: w.evs.filter(e => e.k === 'split').length,
    died: w.evs.filter(e => e.k === 'extinct' && (e.w ?? 0) >= 12).length,
    nights,
    hist,
    niche: niches(last),
    mid: niches(w.recs[w.recs.length - 41]),
    pop,
    bouts: contest(w, seed, island),
    hash: w.hash(),
  };
}
const [, me, mode, a, b, c, out = '.cache/gate'] = process.argv;
if (me.endsWith('gate.ts') && mode === 'run') {
  fs.mkdirSync(out, { recursive: true });
  for (let s = +a; s < +b; s++) {
    if (fs.existsSync(`${out}/${s}.json`)) continue;
    const r = one(s, +c);
    fs.writeFileSync(`${out}/${s}.json`, JSON.stringify(r));
    console.log(
      s,
      r.island,
      'species',
      r.alive,
      'dom',
      r.dom,
      'eggs',
      r.eggs,
      'born',
      r.born,
      'died',
      r.died,
      'news',
      r.nights.join(),
      'pop',
      r.pop.at(-1),
      'won',
      r.bouts.map(q => q.evolved + ':' + q.old).join(),
      (r.ms / +c).toFixed(0) + 'ms/gen',
    );
  }
}
if (me.endsWith('gate.ts') && mode === 'par') {
  const k = 4;
  for (let i = 0; i < k; i++) {
    const lo = +a + Math.floor(((+b - +a) * i) / k),
      hi = +a + Math.floor(((+b - +a) * (i + 1)) / k);
    fork(me, ['run', String(lo), String(hi), c, out]);
  }
}
