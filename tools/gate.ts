// The gate: is the world interesting? node tools/gate.ts run <from> <to> <gens> [out]  |  node tools/gate.ts report
import fs from 'node:fs';
import { G, GEN_TICKS, type GenRec } from '../src/contracts/index.ts';
import { ISLANDS } from '../src/sim/islands.ts';
import { newWorld } from '../src/sim/start.ts';
import { fork } from 'node:child_process';
export interface Row { seed: number; island: string; gens: number; ms: number; alive: number; eggs: number; dom: number; born: number; died: number; nights: number[]; hist: number[][]; niche: number[]; pop: number[]; hash: string }
/** Changes a newspaper could report, counted from the records: births and deaths of species, plagues, eruptions, ice, booms, crashes and marked changes of body. */
export function newsworthy(recs: GenRec[], evs: { t: number; k: string; w?: number; sp?: number }[], from: number, to: number): number {
  let n = 0; for (const e of evs) if (e.t > from * GEN_TICKS && e.t <= to * GEN_TICKS && ['split', 'outbreak', 'volcano', 'iceStart', 'iceEnd', 'merge', 'eggs'].includes(e.k) || (e.k === 'extinct' && (e.w ?? 0) >= 12 && e.t > from * GEN_TICKS && e.t <= to * GEN_TICKS)) n++;
  const a = recs[from], b = recs[to]; if (a && b) for (const s of b.sp) { const o = a.sp.find(q => q.id === s.id); if (!o || s.n < 10 || o.n < 10) continue; const r = s.n / o.n; if (r > 2 || r < 0.5) n++; for (const g of ['size', 'neck', 'web', 'jaws', 'diet', 'armour', 'fur', 'glow', 'crest', 'eyes', 'legLen'] as const) if (Math.abs(s.mean[G[g]] - o.mean[G[g]]) > 30) { n++; break; } }
  return n;
}
function one(seed: number, gens: number): Row {
  const island = ISLANDS[seed % ISLANDS.length].id, w = newWorld(seed, island), t0 = performance.now(); w.run(gens * GEN_TICKS); let run = 0, dom = 0; const hist: number[][] = [], pop: number[] = [];
  for (const r of w.recs) { const top = r.sp[0]?.n ?? 0; run = top > 0.7 * r.pop ? run + 1 : 0; dom = Math.max(dom, run); if (r.gen % 20 === 0) { hist.push(r.sp.filter(s => s.n >= 5).map(s => s.n)); pop.push(r.pop); } }
  const nights: number[] = []; for (let g = 200; g <= gens; g += 200) nights.push(newsworthy(w.recs, w.evs, g - 200, g)); const last = w.recs[w.recs.length - 1], niche = [0, 0, 0, 0, 0, 0];
  for (const s of last.sp) { const m = s.mean, k = m[G.diet] > 110 ? 4 : m[G.web] > 110 ? 2 : m[G.jaws] > 130 ? 3 : m[G.neck] > 110 ? 1 : 0; niche[k] += s.n / last.pop; } niche[5] = last.pop / 720;
  return { seed, island, gens, ms: performance.now() - t0, alive: last.sp.filter(s => s.n >= 5).length, eggs: w.eggsHatched, dom, born: w.evs.filter(e => e.k === 'split').length, died: w.evs.filter(e => e.k === 'extinct' && (e.w ?? 0) >= 12).length, nights, hist, niche, pop, hash: w.hash() };
}
const [, me, mode, a, b, c, out = '.cache/gate'] = process.argv;
if (me.endsWith('gate.ts') && mode === 'run') { fs.mkdirSync(out, { recursive: true }); for (let s = +a; s < +b; s++) { if (fs.existsSync(`${out}/${s}.json`)) continue; const r = one(s, +c); fs.writeFileSync(`${out}/${s}.json`, JSON.stringify(r)); console.log(s, r.island, 'species', r.alive, 'dom', r.dom, 'eggs', r.eggs, 'born', r.born, 'died', r.died, 'news', r.nights.join(), 'pop', r.pop.at(-1), (r.ms / +c).toFixed(0) + 'ms/gen'); } }
if (me.endsWith('gate.ts') && mode === 'par') { const k = 4; for (let i = 0; i < k; i++) { const lo = +a + Math.floor((+b - +a) * i / k), hi = +a + Math.floor((+b - +a) * (i + 1) / k); fork(me, ['run', String(lo), String(hi), c, out]); } }
