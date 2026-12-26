// Small, fast, splittable random streams (sfc32). Integer arithmetic only, so identical on every engine.
export type Stream = Uint32Array; // 4 words of state

export function hash32(a: number, b: number): number {
  let h = (a ^ Math.imul(b | 0, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export function seedStream(seed: number, tag: number, out: Stream = new Uint32Array(4)): Stream {
  out[0] = hash32(seed, tag);
  out[1] = hash32(out[0], tag + 101);
  out[2] = hash32(out[1], seed ^ 0x5bd1e995);
  out[3] = 1;
  for (let i = 0; i < 12; i++) next(out);
  return out;
}
/** Uniform in [0, 1). */
export function next(s: Stream): number {
  const t = (((s[0] + s[1]) | 0) + s[3]) | 0;
  s[3] = s[3] + 1;
  s[0] = s[1] ^ (s[1] >>> 9);
  s[1] = (s[2] + (s[2] << 3)) | 0;
  s[2] = (((s[2] << 21) | (s[2] >>> 11)) + t) | 0;
  return (t >>> 0) / 4294967296;
}
/** Roughly normal, mean 0 and standard deviation 1, from additions only. */
export function gauss(s: Stream): number {
  return (next(s) + next(s) + next(s) + next(s) + next(s) + next(s) - 3) * 1.4142135623730951;
}
export const STREAMS = ['behave', 'life', 'mutate', 'disease', 'event', 'place'] as const;
