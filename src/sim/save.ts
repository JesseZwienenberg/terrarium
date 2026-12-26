// A world as bytes. Everything that decides the future is stored, so a loaded world continues exactly as if it had never been put down.
// Layout: gzip( uint32 header length | JSON header | raw typed arrays ). Old layouts pass through MIGRATE one version at a time.
import { MAXN } from '../contracts/index.ts';
import { World } from './world.ts';

export const SAVE_VERSION = 2;
type Ctor = { new (b: ArrayBuffer): ArrayLike<number> & ArrayBufferView; BYTES_PER_ELEMENT: number; name: string };
const TYPES: Record<string, Ctor> = Object.fromEntries(
  [Uint8Array, Uint16Array, Uint32Array, Int16Array, Int32Array, Float32Array, Float64Array].map(t => [t.name, t as unknown as Ctor]),
);
/** recomputed after loading, or rebuilt on every tick */
const SKIP = new Set(['W', 'P', 'spById', 'fs', 'bucket', 'link', 'accP', 'accW']);
interface Header {
  v: number;
  f: Record<string, unknown>;
  a: [string, string, number][];
  rs: number;
}

/** One step per version. Each takes the parsed header and the arrays of version n and returns them as version n + 1. */
export const MIGRATE: Record<number, (h: Header, a: Map<string, ArrayBufferView>) => void> = {
  // version 1 had no set of named houses and called the seed bank 'eggs'
  1: h => {
    if (!('named' in h.f)) h.f.named = { $s: [] };
    if ('eggs' in h.f) {
      h.f.bank = h.f.eggs;
      delete h.f.eggs;
    }
  },
};

export function packRaw(w: World): Uint8Array<ArrayBuffer> {
  const h: Header = { v: SAVE_VERSION, f: {}, a: [], rs: w.rs.length },
    parts: Uint8Array[] = [];
  const put = (k: string, v: ArrayBufferView) => {
    h.a.push([k, v.constructor.name, v.byteLength]);
    parts.push(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
  };
  for (const [k, v] of Object.entries(w)) {
    if (SKIP.has(k) || typeof v === 'function') continue;
    if (k === 'rs') w.rs.forEach((s, i) => put('rs' + i, s as unknown as ArrayBufferView));
    else if (ArrayBuffer.isView(v)) put(k, v);
    else if (v instanceof Map)
      h.f[k] = {
        $m: [...v].map(([a, b]) => [
          a,
          b && typeof b === 'object' && (b as any).killsOf instanceof Map ? { ...b, killsOf: { $m: [...(b as any).killsOf] } } : b,
        ]),
      };
    else if (v instanceof Set) h.f[k] = { $s: [...v] };
    else h.f[k] = v;
  }
  const js = new TextEncoder().encode(JSON.stringify(h)),
    n = parts.reduce((s, p) => s + p.length, 0),
    out = new Uint8Array(4 + js.length + n);
  new DataView(out.buffer).setUint32(0, js.length, true);
  out.set(js, 4);
  let o = 4 + js.length;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
const revive = (v: any): any =>
  v && typeof v === 'object'
    ? '$m' in v
      ? new Map(
          v.$m.map(([a, b]: [unknown, unknown]) => [
            a,
            b && typeof b === 'object' && (b as any).killsOf ? { ...b, killsOf: revive((b as any).killsOf) } : b,
          ]),
        )
      : '$s' in v
        ? new Set(v.$s)
        : v
    : v;
export function unpackRaw(u: Uint8Array): World {
  if (u.length < 8) throw new Error('This save is empty.');
  const n = new DataView(u.buffer, u.byteOffset).getUint32(0, true);
  if (n > u.length - 4) throw new Error('This save is damaged.');
  const h: Header = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + n))),
    arr = new Map<string, ArrayBufferView>();
  let o = 4 + n;
  for (const [k, t, len] of h.a) {
    if (o + len > u.length) throw new Error('This save is damaged.');
    const T = TYPES[t];
    if (!T) throw new Error('This save uses something unknown: ' + t);
    arr.set(k, new T(u.slice(o, o + len).buffer));
    o += len;
  }
  if (h.v > SAVE_VERSION) throw new Error('This world was saved by a newer version of the game.');
  for (let v = h.v; v < SAVE_VERSION; v++) MIGRATE[v]?.(h, arr);
  const w = new World() as World & Record<string, any>;
  for (const [k, v] of Object.entries(h.f)) (w as any)[k] = revive(v);
  w.rules = { ...w.rules };
  w.rs = Array.from({ length: h.rs }, (_, i) => arr.get('rs' + i) as any);
  for (const [k, v] of arr)
    if (!k.startsWith('rs') || k.length > 3) {
      const cur = (w as any)[k] as ArrayLike<number> | undefined;
      if (cur && ArrayBuffer.isView(cur) && cur.length > (v as any).length && cur.length % MAXN === 0) {
        (cur as any).set(v);
      } else (w as any)[k] = v;
    }
  w.spById = new Map(w.species.map(s => [s.id, s]));
  for (let i = 0; i < w.hi; i++) if (w.alive[i]) w.express(i);
  return w;
}
const pipe = async (u: Uint8Array, t: GenericTransformStream) =>
  new Uint8Array(await new Response(new Blob([u as Uint8Array<ArrayBuffer>]).stream().pipeThrough(t as any)).arrayBuffer());
export const gzip = (u: Uint8Array) => pipe(u, new CompressionStream('gzip')),
  gunzip = (u: Uint8Array) => pipe(u, new DecompressionStream('gzip'));
export const pack = async (w: World) => gzip(packRaw(w));
export const unpack = async (u: Uint8Array) => unpackRaw(await gunzip(u));
/** a copy that shares nothing with the original */
export const clone = (w: World) => unpackRaw(packRaw(w));
/** Same past, different luck: every stream of chance is restarted from a new number. */
export function reseed(w: World, salt: number) {
  w.rs.forEach((s, i) => {
    const a = s as unknown as Uint32Array;
    for (let k = 0; k < a.length; k++)
      a[k] = (Math.imul(a[k] ^ (salt + 0x9e3779b9 * (i + 1)), 2654435761) ^ (salt * 7919 + k * 104729)) >>> 0;
  });
  return w;
}
