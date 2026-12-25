// From a night's records to a list of things that verifiably happened, weighed by how much they matter.
import { G, GEN_TICKS, type GenRec, type SpStat } from '../contracts/index.ts';
import type { NightResult } from '../engine/night.ts';
import type { Fact, IslandState } from './types.ts';
import { diet, home, TRAIT } from './words.ts';

const stat = (r: GenRec | undefined, id: number): SpStat | undefined => r?.sp.find(s => s.id === id);
const avg = (rs: GenRec[], f: (r: GenRec) => number) => (rs.length ? rs.reduce((a, r) => a + f(r), 0) / rs.length : 0);
export function nightFacts(R: NightResult, I: IslandState): Fact[] {
  const F: Fact[] = [],
    a = R.recs[0],
    b = R.recs[R.recs.length - 1],
    T = (g: number) => g * GEN_TICKS,
    big = (id?: number) => {
      const s = R.species.find(q => q.id === id);
      return s ? s.peak : 0;
    },
    add = (f: Fact) => {
      F.push(f);
      return f;
    };
  if (!a || !b) return F;
  const known = new Set(I.sp.map(s => s.id));
  for (const e of R.evs)
    switch (e.k) {
      case 'extinct': {
        const p = e.w ?? 0;
        if (p >= 12) {
          const s = R.species.find(q => q.id === e.sp)!,
            old = (e.t - s.born) / GEN_TICKS,
            c = s.cause ?? [];
          let k = 0;
          c.forEach((v, i) => {
            if (v > (c[k] ?? 0)) k = i;
          });
          add({
            k: 'extinct',
            w: 5 + Math.min(4, old / 250) + Math.min(2, p / 120) + (I.friends.some(f => f.sp === e.sp) ? 3 : 0),
            t: e.t,
            sp: e.sp,
            id: e.id,
            x: e.x,
            y: e.y,
            cause: k,
            n: Math.round(old),
            a: p,
            genome: s.genome,
            sp2: e.sp2 || undefined,
          });
        }
        break;
      }
      case 'split':
        add({ k: 'split', w: 6.5 + Math.min(2, (e.v ?? 0) / 60), t: e.t, sp: e.sp, sp2: e.sp2, n: e.v, x: e.x, y: e.y });
        break;
      case 'merge':
        add({ k: 'merge', w: 3.5, t: e.t, sp: e.sp, sp2: e.sp2, n: e.v });
        break;
      case 'volcano':
        add({ k: 'volcano', w: 9.5, t: e.t, x: e.x, y: e.y, a: e.v });
        break;
      case 'iceStart':
        add({ k: 'iceStart', w: 7, t: e.t });
        break;
      case 'iceEnd':
        add({ k: 'iceEnd', w: 6, t: e.t });
        break;
      case 'seaRise':
      case 'seaFall':
        break;
      case 'eggs':
        add({ k: 'eggs', w: 10, t: e.t, n: e.v });
        break;
      case 'arrival':
        add({ k: 'arrival', w: 7, t: e.t, sp: e.sp, n: e.v, s: e.s });
        break;
      case 'card':
        add({ k: 'card', w: 3, t: e.t, card: e.s, x: e.x, y: e.y });
        break;
      case 'outbreak':
        break;
      case 'outbreakEnd':
        add({ k: 'outbreak', w: 3 + Math.min(4, (e.id ?? 0) / 45), t: e.t, sp: e.sp, a: e.w, b: e.id });
        break;
      case 'fate': {
        const f = I.friends.find(q => q.id === e.id);
        if (f)
          add({
            k: 'fate',
            w: 4.5,
            t: e.t,
            sp: e.sp,
            id: e.id,
            house: e.house,
            n: e.w,
            a: Math.round(e.v ?? 0),
            cause: +(e.s ?? 0),
            x: e.x,
            y: e.y,
            sp2: e.sp2 || undefined,
          });
        break;
      }
    }
  // species against their own yesterday
  for (const s of b.sp) {
    if (s.n < 8) continue;
    const o = stat(a, s.id);
    if (!o || o.n < 8) continue;
    const r = s.n / o.n;
    if (r >= 1.9) add({ k: 'boom', w: 2.5 + Math.min(3.5, r - 1) + s.n / 200, t: T(b.gen), sp: s.id, a: o.n, b: s.n });
    else if (r <= 0.5)
      add({ k: 'crash', w: 3 + Math.min(3, 1 / r - 1) + o.n / 200, t: T(b.gen), sp: s.id, a: o.n, b: s.n, cause: worst(R.recs, s.id) });
    const ch = TRAIT.map(t => ({ g: t.g, d: s.mean[t.g] - o.mean[t.g] }))
      .filter(q => Math.abs(q.d) >= 17)
      .sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    ch.slice(0, 2).forEach((q, i) =>
      add({
        k: 'trait',
        w: 2.6 + Math.abs(q.d) / 16 - i * 1.4,
        t: T(b.gen),
        sp: s.id,
        g: q.g,
        a: Math.round(o.mean[q.g] / 2.55),
        b: Math.round(s.mean[q.g] / 2.55),
        x: s.x,
        y: s.y,
      }),
    );
    const h0 = home(o.biome),
      h1 = home(s.biome);
    if (h0 !== h1 && s.biome[h1] > 0.38 && s.biome[h1] - o.biome[h1] > 0.15)
      add({ k: 'move', w: 3.6, t: T(b.gen), sp: s.id, a: h0, biome: h1, b: Math.round(s.biome[h1] * 100), x: s.x, y: s.y });
    if (s.night > 0.62 && o.night < 0.5) add({ k: 'behaviour', w: 4, t: T(b.gen), sp: s.id, s: 'night', a: Math.round(s.night * 100) });
    if (s.clump < 0.62 && o.clump > 0.72 && s.clump > 0)
      add({ k: 'behaviour', w: 4, t: T(b.gen), sp: s.id, s: 'herd', a: Math.round(s.clump * 100) });
    if (diet(s.mean, s.meat) === 'hunter' && diet(o.mean, o.meat) !== 'hunter')
      add({ k: 'behaviour', w: 6.5, t: T(b.gen), sp: s.id, s: 'hunt' });
    else if (s.dug > s.n * 60 && o.dug < o.n * 25) add({ k: 'behaviour', w: 3.4, t: T(b.gen), sp: s.id, s: 'dig' });
    if (s.answered > 0.3 && o.answered < 0.2)
      add({ k: 'behaviour', w: 4.2, t: T(b.gen), sp: s.id, s: 'answer', a: Math.round(s.answered * 100) });
    if (s.glideShare > 0.25 && o.glideShare < 0.12)
      add({ k: 'behaviour', w: 4.6, t: T(b.gen), sp: s.id, s: 'glide', a: Math.round(s.glideShare * 100) });
  }
  if (a.sp[0] && b.sp[0] && a.sp[0].id !== b.sp[0].id && a.sp.some(s => s.id === b.sp[0].id))
    add({ k: 'overtake', w: 4.2, t: T(b.gen), sp: b.sp[0].id, sp2: a.sp[0].id, a: b.sp[0].n, b: stat(b, a.sp[0].id)?.n ?? 0 });
  for (const s of b.sp)
    if (s.n >= 3 && s.n <= 14 && known.has(s.id) && big(s.id) >= 40)
      add({ k: 'rare', w: 4.4, t: T(b.gen), sp: s.id, n: s.n, a: big(s.id), x: s.x, y: s.y });
  // deaths by hunters, and what most animals died of
  {
    const kills = R.recs.slice(1).reduce((n, r) => n + r.sp.reduce((q, s) => q + s.kills, 0), 0),
      top = new Map<string, number>();
    for (const r of R.recs)
      for (const s of r.sp) for (const [v, n] of s.killsOf) top.set(s.id + ':' + v, (top.get(s.id + ':' + v) ?? 0) + n);
    const m = [...top].sort((x, y) => y[1] - x[1])[0];
    if (m && kills > 60) {
      const [h, v] = m[0].split(':').map(Number);
      if (h !== v) add({ k: 'hunters', w: 2.8 + Math.min(2, kills / 900), t: T(b.gen), sp: h, sp2: v, n: m[1], a: kills });
    }
    const c = new Array(8).fill(0);
    for (const r of R.recs.slice(1))
      for (const s of r.sp)
        s.deaths.forEach((d, i) => {
          c[i] += d;
        });
    const all = c.reduce((x, y) => x + y, 0);
    let k = 0;
    c.forEach((v, i) => {
      if (v > c[k]) k = i;
    });
    if (all > 100) add({ k: 'cause', w: 1.6, t: T(b.gen), cause: k, n: c[k], a: Math.round((c[k] / all) * 100) });
  }
  {
    const q = Math.max(1, R.recs.length >> 3),
      g0 = avg(R.recs.slice(0, q), r => r.grass + r.trees),
      g1 = avg(R.recs.slice(-q), r => r.grass + r.trees),
      r = g1 / Math.max(1, g0);
    if (r > 1.25) add({ k: 'greener', w: 2.4 + r, t: T(b.gen), a: Math.round((r - 1) * 100) });
    else if (r < 0.78) add({ k: 'barer', w: 2.8 + 1 / r, t: T(b.gen), a: Math.round((1 - r) * 100) });
    const d = avg(R.recs.slice(-q), r => r.temp) - avg(R.recs.slice(0, q), r => r.temp);
    if (Math.abs(d) > 0.06) add({ k: 'climate', w: 2.2 + Math.abs(d) * 9, t: T(b.gen), a: d });
  }
  // individuals
  for (const t of R.tops) {
    const best = I.best[t.k] ?? 0,
      rec = t.v > best && best > 0;
    if (rec || t.k === 'kids' || t.k === 'oldest')
      add({
        k: 'record',
        w: rec ? 4 : 1.9,
        t: t.died,
        sp: t.sp,
        id: t.id,
        s: t.k,
        a: Math.round(t.v),
        b: rec ? Math.round(best) : undefined,
        x: t.x,
        y: t.y,
        genome: t.g,
        house: t.house,
        cause: t.cause,
        n: t.kids,
      });
  }
  for (const h of I.houses) {
    if (h.gone !== undefined) continue;
    const q = R.houses.find(x => x.id === h.id),
      kin = houseSize(R, h.id);
    if ((!q && !kin) || (q && q.n === 0 && !kin))
      add({ k: 'house', w: 5.2, t: q?.gone && q.gone > 0 ? q.gone : T(b.gen), house: h.id, n: 0, a: h.n });
    else if (kin > h.n * 1.7 + 4) add({ k: 'house', w: 3.8, t: T(b.gen), house: h.id, n: kin, a: h.n });
    else add({ k: 'house', w: 1.5, t: T(b.gen), house: h.id, n: kin, a: h.n });
  }
  return F.sort((x, y) => y.w - x.w);
}
/** living members of a house and of every house that branched from it */
export function houseSize(R: { houses: { id: number; parent: number; n: number }[] }, id: number): number {
  const kin = new Set([id]);
  let n = 0;
  for (const h of R.houses.slice().sort((a, b) => a.id - b.id)) {
    if (kin.has(h.parent)) kin.add(h.id);
    if (kin.has(h.id)) n += h.n;
  }
  return n;
}
function worst(rs: GenRec[], id: number) {
  const c = new Array(8).fill(0);
  for (const r of rs) {
    const s = stat(r, id);
    if (s)
      s.deaths.forEach((d, i) => {
        c[i] += d;
      });
  }
  c[1] *= 0.5;
  let k = 0;
  c.forEach((v, i) => {
    if (v > c[k]) k = i;
  });
  return k;
}
void G;
