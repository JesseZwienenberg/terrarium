// One island of an experiment: same start, own luck, one treatment. Returns the measured series.
import { G, GEN_TICKS, type GenRec, type Input, type LabOp } from '../contracts/index.ts';
import type { World } from '../sim/world.ts';

export type Op =
  { k: 'card'; id: string; x?: number; y?: number } | { k: 'lab'; op: LabOp } | { k: 'genome'; g: string; n: number; label?: string };
export type What =
  | 'pop'
  | 'species'
  | 'share'
  | 'gene'
  | 'plants'
  | 'trees'
  | 'hunters'
  | 'illness'
  | 'biome'
  | 'alive'
  | 'night'
  | 'clump'
  | 'deathsBy'
  | 'burrows'
  | 'calls'
  | 'camo'
  | 'lines'
  | 'water';
/** sp 0 means every animal on the island. A species counts together with everything descended from it during the trial. */
export interface Measure {
  what: What;
  sp?: number;
  gene?: number;
  biome?: number;
  cause?: number;
}

export function family(w: World, sp: number, since = -1): Set<number> {
  const f = new Set([sp]);
  for (const s of w.species) if (s.how === 'split' && s.born > since && f.has(s.parent)) f.add(s.id);
  return f;
}
export function measure(rec: GenRec, m: Measure, kin: Set<number> | null): number {
  const S = kin ? rec.sp.filter(s => kin.has(s.id)) : rec.sp,
    n = S.reduce((a, s) => a + s.n, 0),
    avg = (f: (s: GenRec['sp'][0]) => number) => (n ? S.reduce((a, s) => a + s.n * f(s), 0) / n : NaN);
  switch (m.what) {
    case 'pop':
      return n;
    case 'species':
      return rec.sp.filter(s => s.n >= 5).length;
    case 'share':
      return rec.pop ? (n / rec.pop) * 100 : 0;
    case 'gene':
      return avg(s => s.mean[m.gene ?? 0]) / 2.55;
    case 'plants':
      return rec.grass;
    case 'trees':
      return rec.trees;
    case 'hunters':
      return rec.sp.reduce((a, s) => a + (s.mean[G.diet] > 110 ? s.n : 0), 0);
    case 'illness':
      return rec.sick;
    case 'biome':
      return avg(s => s.biome[m.biome ?? 0]) * 100;
    case 'alive':
      return n >= 2 ? 1 : 0;
    case 'night':
      return avg(s => s.night) * 100;
    case 'clump':
      return avg(s => s.clump);
    case 'camo':
      return avg(s => s.camo) * 100;
    case 'calls':
      return avg(s => s.calls) * 100;
    case 'burrows':
      return rec.burrows;
    case 'water':
      return rec.water;
    case 'lines':
      return S.filter(s => s.n >= 5).length;
    case 'deathsBy': {
      let d = 0,
        a = 0;
      for (const s of S) {
        d += s.deaths[m.cause ?? 0];
        for (const v of s.deaths) a += v;
      }
      return a ? (d / a) * 100 : 0;
    }
  }
}
export const toInput = (o: Op): Input =>
  o.k === 'card'
    ? { t: 0, k: 'card', id: o.id, x: o.x, y: o.y }
    : o.k === 'lab'
      ? { t: 0, k: 'lab', op: o.op }
      : { t: 0, k: 'genome', g: o.g, n: o.n, label: o.label };
export interface TrialResult {
  series: (number | null)[];
  end: number | null;
  pop: number;
  species: number;
}
/** The verdict value is the mean over the last quarter of the run, so one noisy generation decides nothing. */
export function* trial(w: World, ops: Op[], gens: number, ms: Measure[]): Generator<number, TrialResult[]> {
  w.recs.length = 0;
  w.evs.length = 0;
  for (const o of ops) w.input(toInput(o));
  const t0 = w.tick,
    since = Math.floor(t0 / GEN_TICKS),
    kin = ms.map(m => (m.sp ? family(w, m.sp, since) : null)),
    out = ms.map(() => [] as (number | null)[]);
  for (let g = 0; g < gens; g++) {
    do w.step();
    while ((w.tick - t0) % GEN_TICKS);
    const r = w.recs[w.recs.length - 1];
    if (!r) continue;
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i];
      if (m.sp) kin[i] = family(w, m.sp, since);
      const v = measure(r, m, kin[i]);
      out[i].push(Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);
    }
    yield (g + 1) / gens;
  }
  const last = w.recs[w.recs.length - 1];
  return out.map(series => {
    const q = series.slice(-Math.max(1, Math.ceil(gens / 4))).filter((v): v is number => v !== null);
    return {
      series,
      end: q.length ? q.reduce((a, b) => a + b, 0) / q.length : null,
      pop: last?.pop ?? 0,
      species: last?.sp.filter(s => s.n >= 5).length ?? 0,
    };
  });
}
