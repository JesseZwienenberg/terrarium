// The lab's challenges: grow their starting worlds, look for what is possible in them, and prove that each one can be solved.
//   node tools/puzzles.ts starts                     grows the starting worlds into public/starts
//   node tools/puzzles.ts explore <start> <part> <parts> [pairs]   plays every single change (or random pairs) three times and notes what came of it
//   node tools/puzzles.ts solve <part> <parts>       searches a solution for every challenge with exactly the rules of the game
//   node tools/puzzles.ts report                     writes reports/challenges.md; fails when a challenge has no solution
import fs from 'node:fs';
import { BIOMES, G, GEN_TICKS, type GenRec } from '../src/contracts/index.ts';
import { family, trial, type Op, type TrialResult } from '../src/engine/trial.ts';
import { goalMeasure, met, NEED, pickWho, PUZZLES, SALTS, STARTS, allowed, type Puzzle } from '../src/game/puzzles.ts';
import { opLabel } from '../src/game/theory.ts';
import { CARDS } from '../src/sim/cards.ts';
import { clone, pack, reseed, unpack } from '../src/sim/save.ts';
import { newWorld } from '../src/sim/start.ts';
import type { World } from '../src/sim/world.ts';

const [, , mode, ...args] = process.argv;
export const path = (start: string) => `public/starts/${start}.bin`;
const load = async (start: string) => unpack(new Uint8Array(fs.readFileSync(path(start))));

/** every single change a player could make on this world */
export function changes(w: World): Op[] {
  const lab = (op: Extract<Op, { k: 'lab' }>['op']): Op => ({ k: 'lab', op });
  return [
    ...CARDS.map((c): Op => ({ k: 'card', id: c.id })),
    lab({ op: 'climate', temp: 0.13, rain: 0 }),
    lab({ op: 'climate', temp: -0.13, rain: 0 }),
    lab({ op: 'climate', temp: 0, rain: 0.22 }),
    lab({ op: 'climate', temp: 0, rain: -0.22 }),
    lab({ op: 'mutation', v: 0 }),
    lab({ op: 'mutation', v: 3 }),
    ...w.recs[w.recs.length - 1].sp.filter(s => s.n >= 5).map(s => lab({ op: 'removeSpecies', sp: s.id })),
  ];
}
const HORIZONS = [40, 80, 120],
  TRAITS = [
    'size',
    'neck',
    'legLen',
    'jaws',
    'armour',
    'spines',
    'fur',
    'eyes',
    'ears',
    'web',
    'glide',
    'crest',
    'glow',
    'diet',
    'clutch',
    'nocturnal',
    'nose',
  ] as const;
/** what became of the island and of each resident line, averaged over the last quarter of each horizon, as the game does */
function digest(recs: GenRec[], kin: Map<number, Set<number>>) {
  return HORIZONS.map(h => {
    const last = recs.slice(h - Math.ceil(h / 4), h),
      avg = (f: (r: GenRec) => number) => +(last.reduce((n, r) => n + f(r), 0) / last.length).toFixed(1);
    const all: Record<string, number> = {
      pop: avg(r => r.pop),
      species: avg(r => r.sp.filter(s => s.n >= 5).length),
      plants: avg(r => r.grass),
      trees: avg(r => r.trees),
      water: avg(r => r.water),
      hunters: avg(r => r.sp.reduce((n, s) => n + (s.mean[G.diet] > 110 ? s.n : 0), 0)),
    };
    const lines = [...kin].map(([id, set]) => {
      const mine = (r: GenRec) => r.sp.filter(s => set.has(s.id)),
        n = (r: GenRec) => mine(r).reduce((a, s) => a + s.n, 0),
        mean = (f: (s: GenRec['sp'][0]) => number) => avg(r => (n(r) ? mine(r).reduce((a, s) => a + s.n * f(s), 0) / n(r) : 0));
      return {
        id,
        pop: avg(n),
        lines: avg(r => mine(r).filter(s => s.n >= 5).length),
        night: mean(s => s.night * 100),
        ...Object.fromEntries(TRAITS.map(t => [t, mean(s => s.mean[G[t]] / 2.55)])),
        ...Object.fromEntries(BIOMES.map((b, i) => [b, mean(s => s.biome[i] * 100)])),
      };
    });
    return { all, lines };
  });
}

if (mode === 'starts') {
  fs.mkdirSync('public/starts', { recursive: true });
  for (const [name, s] of Object.entries(STARTS)) {
    if (args[0] && args[0] !== name) continue;
    const w = newWorld(s.seed, s.island);
    w.run(s.gens * GEN_TICKS);
    w.recs.splice(0, w.recs.length - 1);
    w.evs.length = 0;
    fs.writeFileSync(path(name), await pack(w));
    console.log(name, w.recs[0].sp.map(q => q.n).join(' '));
  }
}
if (mode === 'explore') {
  const [start, part, parts, pairs] = args,
    w = await load(start),
    ops = changes(w),
    all: Op[][] = pairs ? [] : [[], ...ops.map(o => [o])];
  if (pairs) {
    let r = 7;
    for (let i = 0; i < +pairs; i++) {
      r = (r * 48271) % 2147483647;
      const a = r % ops.length;
      r = (r * 48271) % 2147483647;
      const b = r % ops.length;
      if (a !== b) all.push([ops[a], ops[b]]);
    }
  }
  const residents = w.recs[0].sp.filter(s => s.n >= 5).map(s => s.id),
    out = [];
  for (let i = +part; i < all.length; i += +parts)
    for (const salt of SALTS) {
      const c = reseed(clone(w), salt);
      c.recs.length = 0;
      for (const o of all[i]) c.input(o.k === 'card' ? { t: 0, k: 'card', id: o.id } : (o as never));
      c.run(120 * GEN_TICKS);
      out.push({ ops: all[i], salt, h: digest(c.recs, new Map(residents.map(id => [id, family(c, id, STARTS[start].gens)]))) });
    }
  fs.mkdirSync('.cache/explore', { recursive: true });
  fs.writeFileSync(`.cache/explore/${start}-${pairs ? 'pairs' : 'single'}-${part}.json`, JSON.stringify(out));
}

/** one try, as the game plays it */
function attempt(p: Puzzle, w: World, who: number[], ops: Op[], need = NEED): number {
  let won = 0;
  for (let i = 0; i < SALTS.length; i++) {
    const run = trial(
      reseed(clone(w), SALTS[i]),
      [...(p.given ?? []), ...ops],
      p.gens,
      p.goals.map(g => goalMeasure(g, who)),
    );
    let step = run.next();
    while (!step.done) step = run.next();
    if ((step.value as TrialResult[]).every((r, g) => met(p.goals[g], r))) won++;
    if (won + SALTS.length - i - 1 < need) break;
  }
  return won;
}
export interface Solved {
  id: string;
  solution: Op[] | null;
  labels: string[];
  tried: number;
  idle: number;
}
if (mode === 'solve') {
  const [part, parts, only] = args;
  fs.mkdirSync('.cache/solve', { recursive: true });
  for (let i = +part; i < PUZZLES.length; i += +parts) {
    const p = PUZZLES[i];
    if (only && !only.split(',').includes(p.id)) continue;
    const w = await load(p.start),
      rec = w.recs[w.recs.length - 1],
      who: number[] = [];
    for (const q of p.who ?? []) who.push(pickWho(q, rec, who));
    const idle = attempt(p, w, who, [], 1),
      ops = changes(w).filter(o => allowed(p, o)),
      score = new Map<Op, number>();
    let tried = 0,
      solution: Op[] | null = null;
    // the known answer first, then every single change, then pairs, most promising first
    for (const o of p.answer ? [p.answer] : []) {
      tried++;
      if (attempt(p, w, who, o) >= NEED) solution = o;
    }
    if (!solution)
      for (const o of ops) {
        tried++;
        const n = attempt(p, w, who, [o]);
        score.set(o, n);
        if (n >= NEED) {
          solution = [o];
          break;
        }
      }
    if (!solution && p.moves > 1) {
      const best = [...ops].sort((a, b) => score.get(b)! - score.get(a)!);
      search: for (let s = 1; s < best.length * 2; s++)
        for (let x = 0; x < s; x++) {
          const y = s - x;
          if (y <= x || y >= best.length) continue;
          if (tried++ > 260) break search;
          if (attempt(p, w, who, [best[x], best[y]]) >= NEED) {
            solution = [best[x], best[y]];
            break search;
          }
        }
    }
    const r: Solved = { id: p.id, solution, labels: (solution ?? []).map(o => opLabel(o, id => `species ${id}`)), tried, idle };
    fs.writeFileSync(`.cache/solve/${p.id}.json`, JSON.stringify(r));
    console.log(p.id, solution ? r.labels.join(' + ') : 'NO SOLUTION', 'untouched', idle, 'tried', tried);
  }
}
if (mode === 'report') {
  const rows = PUZZLES.map(p => ({
      p,
      r: fs.existsSync(`.cache/solve/${p.id}.json`) ? (JSON.parse(fs.readFileSync(`.cache/solve/${p.id}.json`, 'utf8')) as Solved) : null,
    })),
    good = rows.filter(q => q.r?.solution && q.r.idle < NEED);
  fs.mkdirSync('reports', { recursive: true });
  fs.writeFileSync(
    'reports/challenges.md',
    `# Challenges\n\nEvery challenge was solved by a search that plays by the rules of the game: the same starting world, the same three islands, two of which must reach every goal. Untouched islands may not solve it by themselves. **${good.length} of ${rows.length} verified.** Spoilers below.\n\n| Challenge | Level | Untouched islands that get there | Solution found | Tries |\n|---|---|---|---|---|\n${rows.map(({ p, r }) => `| ${p.name} | ${p.level} | ${r?.idle ?? '-'} of 3 | ${r?.solution ? r.labels.join(' + ') : '**none**'} | ${r?.tried ?? '-'} |`).join('\n')}\n`,
  );
  console.log(`${good.length} of ${rows.length}`);
  if (good.length < rows.length) process.exitCode = 1;
}
