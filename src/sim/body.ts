// Genes -> what the body can do. Every trait costs something and pays only in some situations.
import { G, NG, SIG, NSIG } from '../contracts/index.ts';
import { smooth } from './math.ts';

export const PH = {
  mass: 0,
  size: 1,
  vland: 2,
  vwater: 3,
  basal: 4,
  move: 5,
  reach: 6,
  vis: 7,
  hear: 8,
  smell: 9,
  tol: 10,
  tpref: 11,
  eGrass: 12,
  eBrowse: 13,
  eAlgae: 14,
  eRoot: 15,
  eMeat: 16,
  bite: 17,
  defence: 18,
  spine: 19,
  lift: 20,
  life: 21,
  mature: 22,
  clutch: 23,
  invest: 24,
  climb: 25,
  glow: 26,
  voice: 27,
  dig: 28,
  legH: 29,
  noct: 30,
  m75: 31,
  smax: 32,
  emax: 33,
  show: 34,
} as const;
export const NPH = 35;

export function legCount(g: number): number {
  return g < 26 ? 0 : g < 77 ? 2 : g < 166 ? 4 : g < 219 ? 6 : 8;
}

export function develop(g: Uint8Array, o: number, P: Float32Array | Float64Array, p: number): void {
  const q = (k: number) => g[o + k] / 255;
  const size = 0.68 + 1.12 * q(G.size),
    mass = size * size * size * (0.75 + 0.5 * q(G.elong)),
    rm = Math.sqrt(mass),
    m75 = rm * Math.sqrt(rm);
  const legs = legCount(g[o + G.legs]),
    ll = q(G.legLen),
    web = q(G.web),
    arm = q(G.armour),
    neck = q(G.neck),
    jaws = q(G.jaws),
    diet = q(G.diet),
    fur = q(G.fur),
    eyes = q(G.eyes),
    ears = q(G.ears),
    glide = q(G.glide),
    glow = q(G.glow),
    nose = q(G.nose),
    spines = q(G.spines),
    crest = q(G.crest),
    tail = q(G.tail);
  const lf = legs === 0 ? 0.55 : legs === 2 ? 1.06 : legs === 4 ? 1 : legs === 6 ? 0.92 : 0.86,
    legLen = legs === 0 ? 0 : ll;
  P[p + PH.mass] = mass;
  P[p + PH.size] = size;
  P[p + PH.m75] = m75;
  P[p + PH.vland] =
    (0.2 + 0.5 * legLen) * lf * Math.sqrt(size) * (1 - 0.4 * web) * (1 - 0.35 * arm) * (0.94 + 0.12 * tail) * (1 - 0.25 * glide);
  P[p + PH.vwater] = (0.05 + 0.5 * web + (legs === 0 ? 0.16 : 0) + 0.08 * tail) * Math.sqrt(size) * (1 - 0.3 * arm) * (1 - 0.35 * fur);
  P[p + PH.basal] =
    0.0036 +
    0.0024 * mass * mass +
    0.004 *
      m75 *
      (1 +
        0.35 * arm +
        0.14 * spines +
        0.2 * eyes +
        0.1 * ears +
        0.1 * nose +
        0.25 * glow * glow +
        0.18 * jaws +
        0.12 * fur +
        (0.05 * legs) / 2 +
        0.14 * crest +
        0.2 * neck +
        0.06 * tail +
        0.3 * q(G.longevity) +
        0.18 * glide +
        0.1 * web +
        0.12 * ll);
  P[p + PH.move] = 0.0075 * m75 * (1 + 0.6 * arm + 0.15 * (legs > 4 ? 1 : 0)) * (legs === 0 ? 0.65 : 1);
  P[p + PH.legH] = legs === 0 ? 0.03 : (0.08 + 0.4 * ll) * size;
  P[p + PH.reach] = size * (neck * 0.95 + legLen * 0.45 + 0.22);
  P[p + PH.vis] = 1.6 + 5 * eyes;
  P[p + PH.hear] = 0.6 + 4.4 * ears;
  P[p + PH.smell] = nose;
  P[p + PH.tol] = 0.07 + 0.105 * size;
  P[p + PH.tpref] = 0.15 + 0.75 * q(G.tempPref) - 0.26 * fur + 0.05 * (1 - size);
  const pl = (1 - diet) * (1 - 0.45 * diet) * 0.8 + 0.03;
  // long guts: grass is coarse, and small animals get little out of it
  P[p + PH.eGrass] =
    pl *
    (0.34 + 0.7 * smooth(0.68, 1.25, size)) *
    (1 - 0.8 * smooth(0.15, 0.7, neck)) *
    (1 - 0.4 * jaws) *
    (1 - 0.55 * web) *
    (1 - 0.4 * glide);
  const reach = Math.max(smooth(0.6, 1.2, P[p + PH.reach]), 0);
  P[p + PH.lift] = glide * 1.25 - 0.3 * mass - 0.35 * arm - 0.25;
  P[p + PH.eBrowse] =
    pl * Math.max(reach, P[p + PH.lift] > 0.15 ? smooth(0.15, 0.6, P[p + PH.lift]) * 0.8 : 0) * (1 - 0.3 * jaws) * (1 - 0.4 * web);
  P[p + PH.eAlgae] =
    pl * (0.75 + 0.3 * smooth(0.68, 1.1, size)) * (0.05 + 1.0 * smooth(0.1, 0.8, web)) * (1 - 0.25 * jaws) * (1 - 0.3 * fur);
  P[p + PH.dig] = 0.1 + 0.95 * (jaws * (1.15 - 0.15 * jaws)) * (1 - 0.6 * neck) * (1 - 0.4 * web);
  P[p + PH.eRoot] = pl * P[p + PH.dig] * (1 - 0.5 * neck);
  // one gut, one set of teeth: being good at two foods costs more than half of each
  const sg = P[p + PH.eGrass],
    sb = P[p + PH.eBrowse],
    sa = P[p + PH.eAlgae],
    sr = P[p + PH.eRoot] * (1 - 0.5 * smooth(0.85, 1.45, size)),
    sum = sg + sb + sa + sr + 1e-6;
  const mix = (v: number) => v * (1 - 0.72 * smooth(0.12, 0.42, sum - v));
  P[p + PH.eGrass] = mix(sg);
  P[p + PH.eBrowse] = mix(sb);
  P[p + PH.eAlgae] = mix(sa);
  P[p + PH.eRoot] = mix(sr);
  P[p + PH.eMeat] = (0.06 + 0.94 * diet * (0.6 + 0.4 * diet)) * (0.38 + 0.62 * smooth(0.7, 1.15, size));
  P[p + PH.bite] = (0.12 + jaws) * (0.12 + 0.88 * diet) * Math.sqrt(size) * size;
  P[p + PH.defence] = size * size * (1 + 2.2 * arm);
  P[p + PH.spine] = spines * (0.4 + 0.6 * size);
  P[p + PH.climb] = legs >= 6 ? 0.9 : legs === 4 ? 0.55 : legs === 2 ? 0.45 : 0.2;
  P[p + PH.life] = (240 + 560 * q(G.longevity)) * (0.75 + 0.5 * q(G.maturity));
  P[p + PH.mature] = 35 + 130 * q(G.maturity);
  P[p + PH.smax] = 1.05 * m75;
  P[p + PH.emax] = 3 * m75;
  P[p + PH.invest] = P[p + PH.smax] * (0.22 + 0.7 * q(G.care));
  const want = 1 + Math.floor(5.99 * q(G.clutch)),
    can = Math.floor((P[p + PH.emax] * 0.6) / P[p + PH.invest]);
  P[p + PH.clutch] = Math.max(1, Math.min(want, can));
  P[p + PH.glow] = glow;
  P[p + PH.voice] = (0.4 + 0.6 * q(G.voice)) * (3 + 4 * q(G.voice)) * Math.sqrt(size);
  P[p + PH.noct] = q(G.nocturnal);
  P[p + PH.show] = 0.4 * crest + 0.3 * q(G.patContrast);
}

/* ---------- genetic distance and compatibility ---------- */
const WT = new Float64Array(NG).fill(1);
for (let i = 0; i < NSIG; i++) WT[SIG + i] = 2.2;
for (const k of [
  'patScale',
  'patContrast',
  'snout',
  'callRhythm',
  'prefHue',
  'prefCrest',
  'prefGlow',
  'choosy',
  'glowHue',
  'hue2',
  'sat',
] as const)
  WT[G[k]] = 0.35;
let WS = 0;
for (const w of WT) WS += w;
for (let i = 0; i < NG; i++) WT[i] /= WS * 255;
/** 0 for identical genomes, about 0.33 for unrelated random ones. */
export function geneDistance(a: Uint8Array, ao: number, b: Uint8Array, bo: number): number {
  let d = 0;
  for (let k = 0; k < NG; k++) {
    const e = a[ao + k] - b[bo + k];
    d += (e < 0 ? -e : e) * WT[k];
  }
  return d;
}
export const COMPAT0 = 0.034,
  COMPAT1 = 0.08,
  LINK = 0.06;
/** Same measure, but gives up as soon as the pair is clearly further apart than lim. */
export function closer(a: Uint8Array, ao: number, bo: number, lim: number): boolean {
  let d = 0;
  for (let k = NG - 1; k >= 24; k--) {
    const e = a[ao + k] - a[bo + k];
    d += (e < 0 ? -e : e) * WT[k];
  }
  if (d > lim) return false;
  for (let k = 23; k >= 0; k--) {
    const e = a[ao + k] - a[bo + k];
    d += (e < 0 ? -e : e) * WT[k];
  }
  return d < lim;
}
/** Chance that a pairing can produce young. Falls gradually with distance. */
export const compat = (d: number) => 1 - smooth(COMPAT0, COMPAT1, d);
