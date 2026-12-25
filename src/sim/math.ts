// Only + - * / and sqrt are exact across engines, so everything here is built from those.
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** sin(2 pi x) by a parabola pair; error below 0.0011. Exact on every engine. */
export function sinTurn(x: number): number {
  let u = x - Math.floor(x);
  u = u < 0.5 ? u : u - 1; // -0.5..0.5
  const y = 8 * u - 16 * u * (u < 0 ? -u : u);
  return 0.225 * (y * (y < 0 ? -y : y) - y) + y;
}
/** Bell curve stand-in with a finite tail: 1 at 0, about 0.5 at 1. */
export const bell = (x: number) => 1 / (1 + x * x);

function lattice(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function vnoise(x: number, y: number, seed: number): number {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g);
  const a = lattice(i, j, seed),
    b = lattice(i + 1, j, seed),
    c = lattice(i, j + 1, seed),
    d = lattice(i + 1, j + 1, seed);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
export function fbm(x: number, y: number, seed: number, o = 4): number {
  let s = 0,
    a = 0.5;
  for (let i = 0; i < o; i++) {
    s += a * vnoise(x, y, seed + i);
    x = x * 2.03 + 17;
    y = y * 2.03 + 9;
    a *= 0.5;
  }
  return s;
}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toB64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 3) {
    const a = u[i],
      b = i + 1 < u.length ? u[i + 1] : 0,
      c = i + 2 < u.length ? u[i + 2] : 0;
    s +=
      B64[a >> 2] +
      B64[((a & 3) << 4) | (b >> 4)] +
      (i + 1 < u.length ? B64[((b & 15) << 2) | (c >> 6)] : '=') +
      (i + 2 < u.length ? B64[c & 63] : '=');
  }
  return s;
}
const INV = new Uint8Array(128);
for (let i = 0; i < 64; i++) INV[B64.charCodeAt(i)] = i;
export function fromB64(s: string): Uint8Array {
  let n = (s.length * 3) >> 2;
  if (s.endsWith('==')) n -= 2;
  else if (s.endsWith('=')) n -= 1;
  const u = new Uint8Array(n);
  for (let i = 0, j = 0; i < s.length; i += 4) {
    const a = INV[s.charCodeAt(i)],
      b = INV[s.charCodeAt(i + 1)],
      c = INV[s.charCodeAt(i + 2)],
      d = INV[s.charCodeAt(i + 3)];
    if (j < n) u[j++] = (a << 2) | (b >> 4);
    if (j < n) u[j++] = ((b & 15) << 4) | (c >> 2);
    if (j < n) u[j++] = ((c & 3) << 6) | d;
  }
  return u;
}
