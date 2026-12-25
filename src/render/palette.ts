// Genes -> harmonious colours, in OKLCH so that every hue keeps the same calm strength.
import { G } from '../contracts/index.ts';
export type RGB = [number, number, number];
const c01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** linear-light rgb from OKLCH; pulls chroma in until the colour fits the screen */
export function oklch(L: number, C: number, hDeg: number): RGB {
  const h = (hDeg * Math.PI) / 180;
  let r = 0,
    g = 0,
    b = 0;
  for (let k = 0; k < 8; k++) {
    const a = C * Math.cos(h),
      q = C * Math.sin(h),
      l = (L + 0.3963377774 * a + 0.2158037573 * q) ** 3,
      m = (L - 0.1055613458 * a - 0.0638541728 * q) ** 3,
      s = (L - 0.0894841775 * a - 1.291485548 * q) ** 3;
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
    if (Math.min(r, g, b) >= -0.002 && Math.max(r, g, b) <= 1.002) break;
    C *= 0.86;
  }
  return [c01(r), c01(g), c01(b)];
}
const HK = [0, 60, 120, 180, 240, 300, 360],
  HV = [25, 100, 142, 195, 264, 328, 385];
/** the simulation's hue wheel (red 0, green 1/3, blue 2/3) -> OKLCH degrees */
export function hueDeg(h: number): number {
  const d = (((h % 1) + 1) % 1) * 360;
  for (let i = 0; i < 6; i++) if (d <= HK[i + 1]) return HV[i] + ((HV[i + 1] - HV[i]) * (d - HK[i])) / 60;
  return 25;
}
export interface Coat {
  base: RGB;
  mark: RGB;
  belly: RGB;
  horn: RGB;
  glow: RGB;
  iris: RGB;
}
export function coat(g: Uint8Array | number[]): Coat {
  const q = (k: number) => g[k] / 255,
    h = hueDeg(q(G.hue)),
    s = q(G.sat),
    l = q(G.light),
    L = 0.46 + 0.38 * l,
    C = 0.035 + 0.105 * s,
    con = q(G.patContrast);
  const off = (q(G.hue2) - 0.5) * 2,
    h2 = h + Math.sign(off) * (12 + 150 * Math.abs(off) ** 1.6),
    dark = l > 0.42,
    dL = 0.1 + 0.3 * con,
    L2 = dark ? L - dL : L + dL;
  return {
    base: oklch(L, C, h),
    mark: oklch(Math.max(0.24, Math.min(0.93, L2)), C * (dark ? 0.95 : 0.7), h2),
    belly: oklch(Math.min(0.94, L + 0.22 - 0.1 * l), C * 0.35 + 0.02, h * 0.4 + 80 * 0.6),
    horn: oklch(0.8 - 0.32 * (1 - l), 0.045, 75),
    glow: oklch(0.78, 0.19, hueDeg(q(G.glowHue))),
    iris: oklch(0.68, 0.13, h2 + 180),
  };
}
export const css = (c: RGB) => {
  const f = (v: number) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  return `rgb(${f(c[0])},${f(c[1])},${f(c[2])})`;
};
