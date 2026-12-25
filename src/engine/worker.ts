// The only place a world is ever advanced in the game. Pages talk to it by messages; it never touches the screen or the store.
import { G, GEN_TICKS, NCAUSE, NG, type Input } from '../contracts/index.ts';
import { islandById } from '../sim/islands.ts';
import { clone, gunzip, pack, reseed, unpack, unpackRaw } from '../sim/save.ts';
import { newWorld } from '../sim/start.ts';
import type { World } from '../sim/world.ts';
import { fromB64 } from '../sim/math.ts';
import { faces, night, type Bone, type NightMsg } from './night.ts';
import { trial, type Measure, type Op } from './trial.ts';

const worlds = new Map<string, World>(),
  stop = new Set<number>();
let trials: { bytes: Uint8Array; raw: World } | null = null;
const post = (m: any, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t),
  pause = () =>
    new Promise<void>(r => {
      const c = new MessageChannel();
      c.port1.onmessage = () => {
        c.port1.close();
        r();
      };
      c.port2.postMessage(0);
    });
const views = (o: any): Transferable[] =>
  Object.values(o)
    .filter(ArrayBuffer.isView)
    .map(v => (v as ArrayBufferView).buffer as ArrayBuffer);
const W = (k: string) => {
  const w = worlds.get(k);
  if (!w) throw new Error('No such world: ' + k);
  return w;
};
const about = (w: World) => ({
  tick: w.tick,
  n: w.n,
  seed: w.seed,
  island: w.island.id,
  climate: w.t0.slice(),
  species: w.species.filter(s => s.died < 0).map(s => ({ ...s })),
  rec: w.recs[w.recs.length - 1],
  faces: faces(w),
});
/** selection now: how much the parents of the last generations differ from everyone, in tenths of a spread */
const births = new Map<string, { t: number; kids: Map<number, number> }>();
type Req = { id: number; op: string; key: string; [k: string]: any };
const OPS: Record<string, (q: Req) => Promise<any> | any> = {
  create: q => {
    const w = newWorld(q.seed, islandById(q.island).id);
    worlds.set(q.key, w);
    return about(w);
  },
  load: async q => {
    worlds.set(q.key, await unpack(q.bytes));
    return about(W(q.key));
  },
  drop: q => {
    worlds.delete(q.key);
  },
  copy: q => {
    const w = clone(W(q.from));
    if (q.salt) reseed(w, q.salt);
    worlds.set(q.key, w);
    return about(w);
  },
  save: async q => pack(W(q.key)),
  about: q => about(W(q.key)),
  input: q => {
    const w = W(q.key);
    w.input(q.input as Input);
    w.applyDue();
    return about(w);
  },
  view: q => {
    const w = W(q.key),
      f = w.frame(),
      l = w.land();
    return { f, l, sea: w.sea, faces: faces(w) };
  },
  tick: q => {
    const w = W(q.key);
    w.run(q.n ?? 1);
    const l = q.land ? w.land() : null,
      evs = w.evs.splice(0);
    if (w.recs.length > 40) w.recs.splice(0, w.recs.length - 40);
    return { f: w.frame(), l, sea: w.sea, faces: q.land ? faces(w) : [], evs, info: q.info ? w.info(q.info) : null };
  },
  info: q => W(q.key).info(q.who),
  hash: q => W(q.key).hash(),
  members: q => {
    const w = W(q.key),
      o: any[] = [];
    for (let i = 0; i < w.hi; i++)
      if (w.alive[i] && (!q.sp || w.sp[i] === q.sp) && (!q.house || w.house[i] === q.house))
        o.push({ id: w.id[i], sp: w.sp[i], house: w.house[i], x: w.x[i], y: w.y[i], age: w.tick - w.born[i], kids: w.kids[i] });
    return o;
  },
  pressure: q => {
    const w = W(q.key),
      n: number[] = [];
    for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.sp[i] === q.sp) n.push(i);
    const out: { gene: number; d: number }[] = [];
    if (n.length < 8) return out;
    let ks = 0;
    for (const i of n) ks += w.kids[i];
    if (!ks) return out;
    for (let g = 0; g < G.sig0; g++) {
      let a = 0,
        b = 0,
        v = 0;
      for (const i of n) {
        const x = w.genome[i * (w.genome.length / w.alive.length) + g];
        a += x;
        b += x * w.kids[i];
      }
      a /= n.length;
      b /= ks;
      for (const i of n) {
        const x = w.genome[i * (w.genome.length / w.alive.length) + g] - a;
        v += x * x;
      }
      v = Math.sqrt(v / n.length);
      if (v > 2) out.push({ gene: g, d: (b - a) / v });
    }
    return out.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  },
  flow: q => {
    // where parents live now, seen from where their children live: the paths genes take
    const w = W(q.key),
      at = new Map<number, number>();
    for (let i = 0; i < w.hi; i++) if (w.alive[i]) at.set(w.id[i], i);
    const o: number[][] = [];
    for (let i = 0; i < w.hi && o.length < 400; i++)
      if (w.alive[i] && (!q.sp || w.sp[i] === q.sp)) {
        const a = at.get(w.dad[i]),
          b = at.get(w.mum[i]);
        if (a !== undefined && b !== undefined) o.push([w.x[a], w.y[a], w.x[b], w.y[b], w.sp[i]]);
      }
    return o;
  },
  stop: q => {
    stop.add(q.which);
  },
  night: async q => {
    const w = W(q.key),
      from: number = q.resume ?? w.tick;
    let n = 0,
      last = performance.now();
    const t0 = last;
    let bones: Bone[] = q.carry?.bones ?? [];
    const recs0 = q.carry?.recs ?? [],
      evs0 = q.carry?.evs ?? [];
    if (q.resume !== undefined && q.carry) {
      w.recs = recs0;
      w.evs = evs0;
    }
    for (const m of night(w, q.gens, {
      frames: q.frames,
      resumeFrom: q.resume,
      carry: q.resume !== undefined ? { bones, recs: [], evs: [] } : undefined,
    }) as Generator<NightMsg | null>) {
      if (m) {
        const t: Transferable[] = m.k === 'frame' ? views(m.f) : m.k === 'land' ? views(m.l) : [];
        post({ id: q.id, stream: m }, t);
        if (m.k === 'gen' && m.g % 25 === 0 && m.g < m.of) post({ id: q.id, part: { bytes: await pack(w), from, g: m.g } });
        if (m.k === 'done') bones = m.r.bones;
      }
      if (performance.now() - last > 40 || ++n % 60 === 0) {
        await pause();
        last = performance.now();
        if (stop.has(q.id)) return null;
      }
    }
    return { bytes: await pack(w), ms: performance.now() - t0, about: about(w) };
  },
  trial: async q => {
    if (q.bytes) {
      trials = { bytes: q.bytes, raw: unpackRaw(await gunzip(q.bytes)) };
    }
    const w = reseed(clone(trials!.raw), q.salt);
    if (q.rules) Object.assign(w.rules, q.rules);
    const it = trial(w, q.ops as Op[], q.gens, q.ms as Measure[]);
    let r = it.next(),
      last = performance.now();
    while (!r.done) {
      if (performance.now() - last > 60) {
        post({ id: q.id, stream: r.value });
        await pause();
        last = performance.now();
        if (stop.has(q.group)) return null;
      }
      r = it.next();
    }
    return r.value;
  },
  bench: async q => {
    const w = W(q.key),
      t = performance.now(),
      n = w.n;
    let k = 0;
    while (performance.now() - t < q.ms) {
      w.run(50);
      k += 50;
      await pause();
    }
    return { perGen: ((performance.now() - t) / k) * GEN_TICKS, n };
  },
};
self.onmessage = async (e: MessageEvent<Req>) => {
  const q = e.data;
  try {
    const r = await OPS[q.op](q),
      t: Transferable[] = r?.f ? [...views(r.f), ...(r.l ? views(r.l) : [])] : [];
    post({ id: q.id, ok: r }, t);
  } catch (x) {
    post({ id: q.id, err: String((x as Error).message ?? x) });
  }
};
void births;
void NCAUSE;
void NG;
void fromB64;
