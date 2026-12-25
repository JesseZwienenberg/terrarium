// One night, computed in slices, with everything the timelapse and the newspaper need. Runs in the worker and in Node.
import { GEN_TICKS, NIGHT_GENS, GLEN, type Ev, type GenRec, type LandFrame, type Species, type ViewFrame } from '../contracts/index.ts';
import type { House, Top, World } from '../sim/world.ts';
import { toB64 } from '../sim/math.ts';

export interface Bone {
  g: string;
  t: number;
  x: number;
  y: number;
  sp: number;
  size: number;
}
export interface NightResult {
  from: number;
  to: number;
  recs: GenRec[];
  evs: Ev[];
  species: Species[];
  tops: Top[];
  houses: House[];
  bones: Bone[];
  hash: string;
  island: string;
  strains: { first: number; cases: number; deaths: number }[];
  faces: [number, string][];
  eggs: number;
}
export type NightMsg =
  | { k: 'frame'; f: ViewFrame; clip?: number }
  | { k: 'land'; l: LandFrame; sea: number; genomes: [number, string][] }
  | { k: 'moment'; clip: number; t: number; x: number; y: number; ev: Ev }
  | { k: 'gen'; g: number; of: number; rec: GenRec }
  | { k: 'done'; r: NightResult };
const MOMENTS: Partial<Record<Ev['k'], number>> = {
  volcano: 9,
  split: 6,
  last: 7,
  extinct: 5,
  eggs: 9,
  outbreak: 3,
  fate: 4,
  iceStart: 2,
  arrival: 5,
};

/** Species records that still matter tonight: alive, or gone since `from`. */
export const nightSpecies = (w: World, from: number) =>
  w.species
    .filter(s => s.died < 0 || s.died >= from)
    .map(s => ({ ...s, first: s.first.slice(), mean: s.mean.slice(), biome: s.biome.slice(), cause: s.cause?.slice() }));

export function* night(
  w: World,
  gens = NIGHT_GENS,
  o: { frames?: boolean; resumeFrom?: number; slice?: number; carry?: { bones: Bone[]; recs: GenRec[]; evs: Ev[] } } = {},
): Generator<NightMsg | null> {
  const from = o.resumeFrom ?? w.tick,
    to = from + gens * GEN_TICKS,
    bones: Bone[] = o.carry?.bones ?? [],
    fresh = o.resumeFrom === undefined || w.tick === o.resumeFrom;
  let ev0 = w.evs.length,
    clip = 0,
    clipLeft = 0,
    lastClip = -1e9,
    landAt = -1,
    frames = 0;
  if (fresh) {
    w.input({ t: 0, k: 'light', v: -1 });
    w.input({ t: 0, k: 'watch', id: 0 });
    w.evs.length = 0;
    ev0 = 0;
    w.recs.splice(0, Math.max(0, w.recs.length - 1));
  }
  const show = o.frames !== false,
    every = 200,
    slice = o.slice ?? 50;
  if (show) {
    yield { k: 'land', l: w.land(), sea: w.sea, genomes: faces(w) };
    yield { k: 'frame', f: w.frame() };
  }
  while (w.tick < to) {
    w.step();
    if (w.tick % GEN_TICKS === 0) {
      const g = w.tick / GEN_TICKS;
      if (g % 8 === 0) bury(w, bones);
      yield { k: 'gen', g: Math.floor((w.tick - from) / GEN_TICKS), of: gens, rec: w.recs[w.recs.length - 1] };
    }
    if (!show) {
      if (w.tick % 300 === 0) yield null;
      continue;
    }
    if (w.evs.length > ev0)
      for (; ev0 < w.evs.length; ev0++) {
        const e = w.evs[ev0],
          v = MOMENTS[e.k] ?? 0;
        if (!v || clipLeft > 0 || clip >= 7) continue;
        const gap = w.tick - lastClip;
        if (gap < (v > 6 ? 2400 : 7500) || (e.k === 'extinct' && (e.w ?? 0) < 12)) continue;
        clip++;
        clipLeft = 26;
        lastClip = w.tick;
        const s = e.sp ? w.recs[w.recs.length - 1]?.sp.find(q => q.id === e.sp) : undefined;
        yield { k: 'moment', clip, t: w.tick, x: e.x ?? s?.x ?? 32, y: e.y ?? s?.y ?? 32, ev: { ...e } };
      }
    if (clipLeft > 0 && w.tick % 2 === 0) {
      clipLeft--;
      yield { k: 'frame', f: w.frame(), clip };
    } else if (w.tick % every === 0) {
      frames++;
      if (w.tick - landAt >= 1000) {
        landAt = w.tick;
        yield { k: 'land', l: w.land(), sea: w.sea, genomes: faces(w) };
      }
      yield { k: 'frame', f: w.frame() };
    } else if (w.tick % slice === 0) yield null;
  }
  void frames;
  yield { k: 'done', r: result(w, from, to, bones) };
}
export const result = (w: World, from: number, to: number, bones: Bone[]): NightResult => ({
  from,
  to,
  recs: w.recs.slice(),
  evs: w.evs.slice(),
  species: nightSpecies(w, from),
  tops: w.tops.map(t => ({ ...t })),
  houses: [...w.houses.values()].filter(h => h.n > 0 || h.gone >= from).map(h => ({ ...h })),
  bones,
  hash: w.hash(),
  island: w.island.id,
  strains: w.strains
    .filter(s => Math.abs(s.born) >= from && s.cases >= 25)
    .map(s => ({ first: s.first, cases: s.cases, deaths: s.deaths })),
  faces: faces(w),
  eggs: w.eggsHatched,
});
export const faces = (w: World): [number, string][] => w.species.filter(s => s.died < 0 && s.n > 0).map(s => [s.id, s.genome]);
/** Now and then a body sinks into mud and stays. Only observation: the world does not notice. */
function bury(w: World, bones: Bone[]) {
  if (!w.n) return;
  const s = (w.tick * 7919) % w.n;
  let k = 0,
    b = -1,
    bv = -1;
  for (let i = 0; i < w.hi; i++)
    if (w.alive[i]) {
      const q = (k++ - s + w.n) % w.n;
      if (q < 12) {
        const v = w.moist[w.cell(w.x[i], w.y[i])] + (w.scale[i] > 0.9 ? 0.5 : 0);
        if (v > bv) {
          bv = v;
          b = i;
        }
      }
    }
  if (b >= 0)
    bones.push({
      g: toB64(w.genome.slice(b * GLEN, b * GLEN + GLEN)),
      t: w.tick,
      x: Math.round(w.x[b] * 10) / 10,
      y: Math.round(w.y[b] * 10) / 10,
      sp: w.sp[b],
      size: Math.round(w.scale[b] * 100) / 100,
    });
}
