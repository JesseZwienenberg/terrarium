// The world. A pure function of seed + input log. No DOM, no Three.js, no clock, no Math.random.
import {
  ACT,
  BIOMES,
  DAY_TICKS,
  G,
  GEN_TICKS,
  GLEN,
  MAXN,
  MID,
  N,
  NB,
  NC,
  NCAUSE,
  NG,
  NH,
  NIN,
  NOUT,
  NSIG,
  NW,
  R,
  SIG,
  V,
  VF,
  type CreatureInfo,
  type Ev,
  type EvKind,
  type GenRec,
  type Input,
  type IslandDef,
  type LandFrame,
  type Species,
  type SpStat,
  type ViewFrame,
} from '../contracts/index.ts';
import { closer, compat, COMPAT1, develop, geneDistance, LINK, NPH, PH } from './body.ts';
import { CARD_BY_ID } from './cards.ts';
import { ISLANDS, islandById } from './islands.ts';
import { bell, clamp, fbm, fromB64, sinTurn, smooth, toB64, vnoise } from './math.ts';
import { gauss, hash32, next, seedStream, type Stream } from './rng.ts';
import { STOCK } from './stock.ts';
import { makeLand } from './terrain.ts';

const BS = 4,
  NBK = N / BS; // neighbour buckets
export const SIM_VERSION = 1;
const WSCALE = 1 / 26; // stored weight byte -> weight
const WHO = NIN * NH,
  WHH = WHO + NH * NH,
  WIO = WHH + NH * NOUT,
  WB = WIO + NIN * NOUT;

export type ModKind =
  | 'temp'
  | 'rain'
  | 'light'
  | 'grass'
  | 'trees'
  | 'mut'
  | 'hush'
  | 'heavy'
  | 'sea'
  | 'daylen'
  | 'scent'
  | 'season'
  | 'clean'
  | 'swim'
  | 'decay'
  | 'algae'
  | 'roots'
  | 'spring'
  | 'glowcost';
export interface Mod {
  k: ModKind;
  v: number;
  until: number;
}
export interface Strain {
  sig: number[];
  vir: number;
  trans: number;
  born: number;
  cases: number;
  deaths: number;
  live: number;
  slot: number;
  gone: boolean;
  first: number;
}
export interface Top {
  k: string;
  id: number;
  sp: number;
  house: number;
  v: number;
  g: string;
  born: number;
  died: number;
  cause: number;
  x: number;
  y: number;
  kids: number;
}
export interface House {
  id: number;
  parent: number;
  founder: number;
  born: number;
  n: number;
  peak: number;
  gone: number;
}
interface Acc {
  births: number;
  deaths: number[];
  kills: number;
  killsOf: Map<number, number>;
  thinks: number;
  calls: number;
  heard: number;
  answered: number;
  dug: number;
  nightMove: number;
  dayMove: number;
  meat: number;
  plant: number;
  glide: number;
  ticks: number;
}
const newAcc = (): Acc => ({
  births: 0,
  deaths: new Array(NCAUSE).fill(0),
  kills: 0,
  killsOf: new Map(),
  thinks: 0,
  calls: 0,
  heard: 0,
  answered: 0,
  dug: 0,
  nightMove: 0,
  dayMove: 0,
  meat: 0,
  plant: 0,
  glide: 0,
  ticks: 0,
});

export interface WorldOpts {
  island?: string | IslandDef;
  seed: number;
  founders?: { g: Uint8Array; n: number; label?: string }[];
  gentle?: boolean;
  events?: boolean;
}

/** Balance knobs. A saved world keeps the values it was born with, so new rules never rewrite an old world. */
export const RULES = {
  grow: 0.5,
  treeGrow: 0.32,
  algGrow: 0.3,
  rootGrow: 0.13,
  capGrass: 0.8,
  capTree: 1.0,
  capAlg: 0.95,
  capRoot: 0.8,
  intake: 0.17,
  mut: 0.055,
  mutSize: 13,
  wmut: 0.022,
  wmutSize: 11,
  disease: 1,
  regen: 0.004,
  bite: 1.3,
  seedBank: 1,
  cost: 0.75,
  alarm: 2,
  bugs: 0.27,
};
export type Rules = typeof RULES;

export class World {
  seed: number;
  island: IslandDef;
  tick = 0;
  rules: Rules;
  events = true;
  rs: Stream[] = [];
  // land
  h0!: Float32Array;
  heap = new Float32Array(NC);
  gr = new Float32Array(NC);
  inside!: Uint8Array;
  fertile!: Float32Array;
  springs!: Int32Array;
  water = new Float32Array(NC);
  moist = new Float32Array(NC);
  nutr = new Float32Array(NC);
  grass = new Float64Array(NC);
  trees = new Float64Array(NC);
  treeCap = new Float32Array(NC);
  roots = new Float64Array(NC);
  meat = new Float64Array(NC);
  wear = new Float32Array(NC);
  burrow = new Float32Array(NC);
  scent = new Float32Array(NC);
  hunter = new Float32Array(NC);
  ash = new Float32Array(NC);
  t0 = new Float32Array(NC);
  shade = new Float32Array(NC);
  biome = new Uint8Array(NC);
  dW = new Float32Array(NC);
  slope = new Float32Array(NC);
  // creatures
  n = 0;
  hi = 0;
  alive = new Uint8Array(MAXN);
  free = new Int32Array(MAXN);
  nfree = 0;
  id = new Int32Array(MAXN);
  mum = new Int32Array(MAXN);
  dad = new Int32Array(MAXN);
  house = new Int32Array(MAXN);
  sp = new Int32Array(MAXN);
  born = new Int32Array(MAXN);
  x = new Float64Array(MAXN);
  y = new Float64Array(MAXN);
  hx = new Float64Array(MAXN);
  hy = new Float64Array(MAXN);
  spd = new Float32Array(MAXN);
  E = new Float64Array(MAXN);
  S = new Float64Array(MAXN);
  hp = new Float32Array(MAXN);
  scale = new Float32Array(MAXN);
  cool = new Int32Array(MAXN);
  genome = new Uint8Array(MAXN * GLEN);
  W = new Float32Array(MAXN * NW);
  P = new Float64Array(MAXN * NPH);
  hid = new Float32Array(MAXN * NH);
  out = new Float32Array(MAXN * NOUT);
  inp = new Float32Array(MAXN * NIN);
  inf = new Int16Array(MAXN);
  infT = new Int32Array(MAXN);
  imm = new Uint32Array(MAXN);
  carry = new Float32Array(MAXN);
  kids = new Int32Array(MAXN);
  kills = new Int32Array(MAXN);
  walked = new Float32Array(MAXN);
  bio = new Uint16Array(MAXN);
  act = new Uint8Array(MAXN);
  target = new Int32Array(MAXN);
  callT = new Int32Array(MAXN);
  seen = new Float32Array(MAXN);
  mate = new Int32Array(MAXN);
  prey = new Int32Array(MAXN);
  hurtBy = new Int32Array(MAXN);
  bucket = new Int32Array(NBK * NBK);
  link = new Int32Array(MAXN);
  nextId = 1;
  nextHouse = 1;
  nextSp = 1;
  // bookkeeping
  species: Species[] = [];
  spById = new Map<number, Species>();
  acc = new Map<number, Acc>();
  houses = new Map<number, House>();
  strains: Strain[] = [];
  mods: Mod[] = [];
  log: Input[] = [];
  pending: Input[] = [];
  evs: Ev[] = [];
  recs: GenRec[] = [];
  tops: Top[] = [];
  watch = new Set<number>();
  split: { key: number; tag: number; since: number }[] = [];
  nextTag = 1;
  tag = new Int32Array(MAXN);
  bank: string[] = [];
  freeze: [number, number, number][] = []; // gene, value, species (0 = everyone)
  labClimate = [0, 0];
  labMut = 1;
  liveLight = -1;
  ice = false;
  sea = 0;
  rainNow = 0.5;
  tempNow = 0;
  lightNow = 1;
  ashT = 0;
  seasonNow = 0;
  ledgerIn = 0;
  ledgerOut = 0;
  volcanoAt = 0;
  eggsHatched = 0;
  // effective modifiers, refreshed each 20 ticks
  m = {
    temp: 0,
    rain: 0,
    light: 1,
    grass: 1,
    trees: 1,
    mut: 1,
    hush: 1,
    heavy: 0,
    sea: 0,
    daylen: 0.5,
    scent: 1,
    season: 1,
    clean: 1,
    swim: 0,
    decay: 1,
    algae: 1,
    roots: 1,
    spring: 1,
    glowcost: 1,
  };
  private fs = new Uint8Array(GLEN);

  constructor(o?: WorldOpts) {
    this.seed = o ? o.seed >>> 0 : 0;
    this.rules = { ...RULES };
    this.island = typeof o?.island === 'object' ? o.island : islandById(o?.island ?? ISLANDS[0].id);
    for (let i = 0; i < 6; i++) this.rs.push(seedStream(this.seed, i + 1));
    if (!o) return;
    if (o.events === false) this.events = false;
    const L = makeLand(this.island, this.seed);
    this.h0 = L.h;
    this.inside = L.inside;
    this.fertile = L.fertile;
    this.springs = L.springs;
    this.initLand();
    {
      const k = this.island.lush ?? 1;
      if (k !== 1) for (const q of ['grow', 'treeGrow', 'algGrow', 'rootGrow'] as const) this.rules[q] *= k;
    }
    if (o.gentle) {
      this.rules.grow *= 1.6;
      this.rules.treeGrow *= 1.6;
      this.rules.rootGrow *= 1.6;
      this.rules.algGrow *= 1.6;
      this.rules.disease = 0;
      this.rules.cost = 0.55;
      this.events = false;
    }
    this.free = new Int32Array(MAXN);
    for (let i = 0; i < MAXN; i++) this.free[i] = MAXN - 1 - i;
    this.nfree = MAXN;
    for (const f of o.founders ?? []) this.found(f.g, f.n, undefined, undefined, 'founder');
    this.bank = (o.founders ?? []).map(f => toB64(f.g));
    this.volcanoAt = 400 + Math.floor(next(this.rs[4]) * 1600);
    this.stats();
  }

  /* ---------- land ---------- */
  initLand() {
    const s = this.seed & 0xffff;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const c = y * N + x;
        this.gr[c] = this.h0[c];
        this.t0[c] = this.island.temp + (y - MID) * 0.0022 + (vnoise(x * 0.09, y * 0.09, s + 77) - 0.5) * 0.1;
        this.shade[c] = 0.35 + 1.5 * clamp(fbm(x * 0.075 + 30, y * 0.075, s + 61) * 1.6 - 0.35);
        const n = fbm(x * 0.11 + 80, y * 0.11, s + 55);
        this.treeCap[c] = smooth(0.52 - 0.16 * this.island.forest, 0.63 - 0.12 * this.island.forest, n);
        this.nutr[c] = this.fertile[c];
      }
    this.slopes();
    this.sea = 0;
    for (let c = 0; c < NC; c++)
      if (this.inside[c]) {
        this.water[c] = Math.max(0, -this.gr[c]);
        this.moist[c] = 0.5;
      }
    this.modsNow();
    for (let k = 0; k < 500; k++) this.flow();
    for (let k = 0; k < 40; k++) for (let y = 0; y < N; y++) this.landRow(y, true);
    this.ledgerIn = this.ledgerOut = 0;
    this.ledgerIn = this.stock();
  }
  slopes() {
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const c = y * N + x,
          a = this.gr[y * N + Math.min(N - 1, x + 1)] - this.gr[y * N + Math.max(0, x - 1)],
          b = this.gr[Math.min(N - 1, y + 1) * N + x] - this.gr[Math.max(0, y - 1) * N + x];
        this.slope[c] = Math.sqrt(a * a + b * b) * 0.5;
      }
  }
  /** One pass of water: springs feed it, it runs downhill, the sea takes it. Heaps raise the bed, which is all a dam is. */
  flow() {
    const { water, gr, dW, inside, sea } = this,
      q = 0.03 * this.m.spring * clamp(0.35 + 1.2 * this.rainNow, 0.1, 1.6);
    for (let i = 0; i < this.springs.length; i++) water[this.springs[i]] += q;
    for (let c = N; c < NC - N; c++) {
      const w = water[c];
      if (w <= 0 || !inside[c]) continue;
      if (gr[c] < sea) continue;
      const s = gr[c] + w;
      let a = s - gr[c - 1] - water[c - 1],
        b = s - gr[c + 1] - water[c + 1],
        d = s - gr[c - N] - water[c - N],
        e = s - gr[c + N] - water[c + N];
      if (a < 0 || !inside[c - 1]) a = 0;
      if (b < 0 || !inside[c + 1]) b = 0;
      if (d < 0 || !inside[c - N]) d = 0;
      if (e < 0 || !inside[c + N]) e = 0;
      const t = a + b + d + e;
      if (t <= 0) continue;
      const mv = Math.min(w * 0.6, t * 0.22),
        k = mv / t;
      dW[c] -= mv;
      dW[c - 1] += a * k;
      dW[c + 1] += b * k;
      dW[c - N] += d * k;
      dW[c + N] += e * k;
    }
    const ev = 0.0002 + 0.0004 * clamp(1 - this.rainNow);
    for (let c = 0; c < NC; c++) {
      if (!inside[c]) continue;
      if (gr[c] < sea) {
        const want = sea - gr[c];
        water[c] += (want - water[c]) * 0.25;
        if (water[c] > want) water[c] = want + (water[c] - want) * 0.5;
        dW[c] = 0;
        continue;
      }
      let w = water[c] + dW[c];
      dW[c] = 0;
      if (w > 0) {
        w -= ev;
        if (w < 0) w = 0;
      }
      water[c] = w;
    }
  }
  /** Plants, soil, scents and biomes for one row. Each row runs once in 16 ticks. */
  landRow(y: number, init = false) {
    const {
      gr,
      water,
      moist,
      nutr,
      grass,
      trees,
      treeCap,
      roots,
      meat,
      wear,
      burrow,
      scent,
      hunter,
      inside,
      t0,
      biome,
      heap,
      ash,
      m,
      rules,
    } = this;
    const rain = this.rainNow,
      dT = this.tempNow,
      lit = (init ? 1 : 0.35 + 0.65 * m.light) * (1 - 0.6 * this.ashT);
    let inn = 0,
      outt = 0;
    for (let c = y * N, end = c + N; c < end; c++) {
      if (!inside[c]) continue;
      const g = gr[c],
        w = water[c],
        T = t0[c] + dT - (g > 0 ? g * 0.13 : 0);
      let wet = Math.max(water[c - 1], water[c + 1], water[c - N], water[c + N]);
      wet = wet > 0.03 ? 1 : 0;
      const nb = (moist[c - 1] + moist[c + 1] + moist[c - N] + moist[c + N]) * 0.25;
      let mt =
        w > 0.04
          ? 1
          : clamp(Math.max(rain * this.shade[c] - 0.25 * (T > 0.6 ? T - 0.6 : 0), wet * 0.95, nb * 0.985 - 0.022 - 0.03 * (g > 0 ? g : 0)));
      moist[c] += (mt - moist[c]) * (init ? 0.3 : 0.05);
      mt = moist[c];
      const warm = clamp((T + 0.03) * 3) * clamp((1.12 - T) * 3.5),
        nu = nutr[c],
        fert = nu * (1 + 0.4 * (ash[c] > 0 ? 0.5 : 0));
      let B: number;
      if (w > 0.05) {
        const cap = rules.capAlg * m.algae * warm * clamp(w * 5) * clamp(1.5 - w) * (0.45 + 0.6 * fert);
        let d = rules.algGrow * m.algae * lit * warm * (grass[c] + 0.1) * (1 - grass[c] / (cap + 0.02));
        if (d < -0.1 * grass[c]) d = -0.1 * grass[c];
        grass[c] += d;
        if (d > 0) inn += d;
        else outt -= d;
        let r = trees[c] * 0.03;
        trees[c] -= r;
        outt += r;
        r = roots[c] * 0.03;
        roots[c] -= r;
        outt += r;
        B = g < this.sea && w > 0.55 ? 0 : 1;
      } else {
        const shade = Math.max(0.12, 1 - 0.7 * trees[c]),
          cap =
            rules.capGrass *
            m.grass *
            warm *
            clamp(mt * 1.9 - 0.12) *
            (0.3 + 0.85 * fert) *
            shade *
            (1 - 0.5 * wear[c]) *
            (g > 2 ? 0.45 : 1);
        let d = rules.grow * m.grass * lit * warm * (0.3 + 0.7 * mt) * (grass[c] + 0.08) * (1 - grass[c] / (cap + 0.015));
        if (d < -0.12 * grass[c]) d = -0.12 * grass[c];
        grass[c] += d;
        if (d > 0) inn += d;
        else outt -= d;
        const tcap =
          rules.capTree *
          treeCap[c] *
          m.trees *
          warm *
          clamp(mt * 2.2 - 0.45) *
          (g < 0.12 ? 0.15 : g > 1.7 ? 0.15 : 1) *
          (0.5 + 0.6 * fert);
        d = rules.treeGrow * m.trees * lit * warm * (trees[c] + 0.06 * tcap) * (1 - trees[c] / (tcap + 0.01));
        if (d < -0.05 * trees[c]) d = -0.05 * trees[c];
        trees[c] += d;
        if (d > 0) inn += d;
        else outt -= d;
        const rcap = rules.capRoot * m.roots * clamp(1.15 - mt * 1.3) * clamp((T - 0.02) * 3) * (0.5 + 0.5 * fert);
        d = rules.rootGrow * m.roots * (roots[c] + 0.05) * (1 - roots[c] / (rcap + 0.02));
        if (d < -0.05 * roots[c]) d = -0.05 * roots[c];
        roots[c] += d;
        if (d > 0) inn += d;
        else outt -= d;
        B = g > 1.35 ? 7 : mt > 0.7 && g < 0.6 ? 5 : g < 0.2 ? 2 : treeCap[c] > 0.5 && mt > 0.3 ? 4 : mt < 0.42 ? 6 : 3;
      }
      biome[c] = B;
      if (w < 0.3) {
        const bc = rules.bugs * (0.25 + Math.min(1, grass[c] + trees[c])) * warm * fert;
        if (meat[c] < bc) {
          const d = 0.06 * (bc - meat[c]);
          meat[c] += d;
          inn += d;
        }
      } // beetles and worms: small game that feeds whoever eats meat
      const rot = meat[c] * 0.022 * m.decay;
      if (rot > 0) {
        meat[c] -= rot;
        outt += rot;
        nutr[c] = Math.min(1.4, nutr[c] + rot * 0.3);
      }
      nutr[c] += (this.fertile[c] - nutr[c]) * 0.0016;
      scent[c] *= 0.72;
      hunter[c] *= 0.78;
      wear[c] *= 0.95;
      burrow[c] *= w > 0.05 ? 0.9 : 0.985;
      if (heap[c] > 0) {
        heap[c] *= 0.992;
        gr[c] = this.h0[c] + heap[c];
      }
      ash[c] *= 0.992;
    }
    this.ledgerIn += inn;
    this.ledgerOut += outt;
  }
  /** All energy stored in the world, for the audit. */
  stock(): number {
    let s = 0;
    for (let c = 0; c < NC; c++) s += this.grass[c] + this.trees[c] + this.roots[c] + this.meat[c];
    for (let i = 0; i < this.hi; i++) if (this.alive[i]) s += this.E[i] + this.S[i];
    return s;
  }
  modsNow() {
    const m = this.m;
    m.temp = this.labClimate[0];
    m.rain = this.labClimate[1];
    m.light = m.grass = m.trees = m.mut = m.hush = m.scent = m.season = m.clean = m.decay = m.algae = m.roots = m.spring = m.glowcost = 1;
    m.heavy = m.sea = m.swim = 0;
    m.daylen = 0.5;
    let w = 0;
    for (const q of this.mods)
      if (q.until > this.tick) {
        this.mods[w++] = q;
        const left = q.until - this.tick,
          f = left < 900 ? left / 900 : 1; // effects fade out over three generations
        if (q.k === 'temp' || q.k === 'rain' || q.k === 'heavy' || q.k === 'sea' || q.k === 'swim' || q.k === 'daylen') m[q.k] += q.v * f;
        else m[q.k] *= 1 + (q.v - 1) * f;
      }
    this.mods.length = w;
    m.mut *= this.labMut;
    const g = this.tick / GEN_TICKS,
      s = hash32(this.seed, 0x5eed),
      a = (s & 1023) / 1023,
      b = ((s >>> 10) & 1023) / 1023,
      c = ((s >>> 20) & 1023) / 1023;
    const slow = 0.085 * sinTurn(g / 1370 + a) + 0.055 * sinTurn(g / 610 + b) + 0.03 * sinTurn(g / 233 + c);
    this.seasonNow = sinTurn(g / 24);
    this.tempNow = slow + this.island.season * m.season * this.seasonNow * 0.75 + m.temp - 0.12 * this.ashT;
    this.rainNow = clamp(this.island.rain + 0.1 * sinTurn(g / 171 + c) + 0.07 * sinTurn(g / 24 + 0.3) + m.rain + slow * 0.5, 0.02, 1);
    this.sea += (clamp(slow * 1.6 - 0.02, -0.3, 0.25) + m.sea - this.sea) * 0.02;
    this.ashT *= 0.997;
    const cold = slow + m.temp;
    if (!this.ice && cold < -0.1) {
      this.ice = true;
      this.ev('iceStart');
    } else if (this.ice && cold > -0.07) {
      this.ice = false;
      this.ev('iceEnd');
    }
  }
  addMod(k: ModKind, v: number, gens: number) {
    this.mods.push({ k, v, until: this.tick + gens * GEN_TICKS });
    this.modsNow();
  }
  ev(k: EvKind, o: Partial<Ev> = {}) {
    this.evs.push({ t: this.tick, k, ...o });
  }
  cell(x: number, y: number) {
    return (y | 0) * N + (x | 0);
  }

  /* ---------- creatures ---------- */
  accOf(sp: number): Acc {
    let a = this.acc.get(sp);
    if (!a) this.acc.set(sp, (a = newAcc()));
    return a;
  }
  newSpecies(parent: number, how: Species['how'], g: Uint8Array, o = 0): Species {
    const mean = Array.from(g.subarray(o, o + NG)),
      s: Species = {
        id: this.nextSp++,
        parent,
        born: this.tick,
        died: -1,
        peak: 0,
        peakGen: 0,
        n: 0,
        genome: toB64(g.slice(o, o + GLEN)),
        first: mean,
        mean,
        biome: new Array(NB).fill(0),
        cause: new Array(NCAUSE).fill(0),
        how,
      };
    this.species.push(s);
    this.spById.set(s.id, s);
    return s;
  }
  newHouse(parent: number, founder: number): number {
    const id = this.nextHouse++;
    this.houses.set(id, { id, parent, founder, born: this.tick, n: 0, peak: 0, gone: -1 });
    return id;
  }
  /** Put a creature in the world. Returns the slot or -1 when there is no room. */
  spawn(
    g: Uint8Array,
    go: number,
    x: number,
    y: number,
    E: number,
    S: number,
    mum: number,
    dad: number,
    house: number,
    sp: number,
  ): number {
    if (this.nfree === 0) return -1;
    const i = this.free[--this.nfree];
    if (i >= this.hi) this.hi = i + 1;
    this.alive[i] = 1;
    this.n++;
    this.id[i] = this.nextId++;
    this.mum[i] = mum;
    this.dad[i] = dad;
    this.sp[i] = sp;
    this.born[i] = this.tick;
    this.x[i] = x;
    this.y[i] = y;
    const a = next(this.rs[1]) - 0.5,
      b = next(this.rs[1]) - 0.5,
      l = Math.sqrt(a * a + b * b) + 1e-6;
    this.hx[i] = a / l;
    this.hy[i] = b / l;
    if (l < 1e-5) {
      this.hx[i] = 1;
      this.hy[i] = 0;
    }
    this.spd[i] = 0;
    this.E[i] = E;
    this.S[i] = S;
    this.hp[i] = 1;
    this.cool[i] = 0;
    this.inf[i] = 0;
    this.infT[i] = 0;
    this.imm[i] = 0;
    this.carry[i] = 0;
    this.kids[i] = 0;
    this.kills[i] = 0;
    this.walked[i] = 0;
    this.bio[i] = 0;
    this.act[i] = 0;
    this.target[i] = 0;
    this.callT[i] = -99;
    this.seen[i] = 1;
    this.mate[i] = -1;
    this.prey[i] = -1;
    this.hurtBy[i] = 0;
    this.link[i] = -1;
    this.tag[i] = 0;
    const o = i * GLEN;
    for (let k = 0; k < GLEN; k++) this.genome[o + k] = g[go + k];
    for (const [gene, v, fs] of this.freeze) if (!fs || fs === sp) this.genome[o + gene] = v;
    this.express(i);
    this.hid.fill(0, i * NH, i * NH + NH);
    this.out.fill(0, i * NOUT, i * NOUT + NOUT);
    if (house === 0) house = this.newHouse(0, this.id[i]);
    this.house[i] = house;
    const hs = this.houses.get(house);
    if (hs) {
      hs.n++;
      if (hs.n > hs.peak) hs.peak = hs.n;
    }
    const s = this.spById.get(sp);
    if (s) {
      s.n++;
      if (s.n > s.peak) {
        s.peak = s.n;
        s.peakGen = (this.tick / GEN_TICKS) | 0;
      }
    }
    this.scale[i] = 0.42 + 0.58 * Math.min(1, S / this.P[i * NPH + PH.smax]);
    return i;
  }
  express(i: number) {
    develop(this.genome, i * GLEN, this.P, i * NPH);
    const o = i * GLEN + NG,
      w = i * NW,
      W = this.W,
      g = this.genome;
    for (let k = 0; k < NW; k++) W[w + k] = (g[o + k] - 128) * WSCALE;
  }
  /** A group of near-identical founders or arrivals. The energy they bring is booked as entering the world. */
  found(g: Uint8Array, n: number, px?: number, py?: number, how: Species['how'] = 'arrival'): number {
    const s = this.newSpecies(0, how, g),
      r = this.rs[5],
      t = new Uint8Array(GLEN);
    // settlers come ashore where there is something for them to eat, in a climate they can stand
    const q0 = new Float64Array(NPH),
      g0 = g.slice();
    {
      let T = 0,
        k = 0;
      for (let c = 0; c < NC; c += 5)
        if (this.inside[c] && this.water[c] < 0.05) {
          T += this.tempAt(c);
          k++;
        }
      T = T / k + (0.26 * g[G.fur]) / 255 - 0.15;
      g0[G.tempPref] = clamp((T / 0.75) * 255, 0, 255);
    }
    develop(g0, 0, q0, 0);
    const suits = (x: number, y: number) => {
      if (x < 1 || y < 1 || x > N - 1 || y > N - 1) return -1;
      const c = this.cell(x, y);
      return !this.inside[c] || this.water[c] > q0[PH.legH] + 0.1
        ? -1
        : (this.water[c] > 0.05
            ? this.grass[c] * q0[PH.eAlgae]
            : this.grass[c] * this.lowOf(q0, c) + this.trees[c] * q0[PH.eBrowse] + this.roots[c] * q0[PH.eRoot]) +
            (q0[PH.eMeat] > 0.5 ? this.grass[c] * 0.2 : 0);
    };
    let cx = px ?? MID,
      cy = py ?? MID;
    if (px === undefined) {
      let best = -1;
      for (let k = 0; k < 24; k++) {
        const x = 3 + next(r) * 58,
          y = 3 + next(r) * 58;
        let v = 0;
        for (let e = 0; e < 14; e++) v += Math.max(0, suits(x + (next(r) - 0.5) * 18, y + (next(r) - 0.5) * 18));
        if (v > best) {
          best = v;
          cx = x;
          cy = y;
        }
      }
    }
    for (let j = 0; j < n; j++) {
      t.set(g0);
      for (let k = 0; k < NG; k++) if (next(r) < 0.35) t[k] = clamp(t[k] + gauss(r) * 7, 0, 255);
      for (let k = NG; k < GLEN; k++) if (next(r) < 0.03) t[k] = clamp(t[k] + gauss(r) * 8, 0, 255);
      let x = cx,
        y = cy,
        bv = -1;
      for (let k = 0; k < 10; k++) {
        const a = cx + (next(r) - 0.5) * 20,
          b = cy + (next(r) - 0.5) * 20,
          v = suits(a, b);
        if (v > bv) {
          bv = v;
          x = a;
          y = b;
        }
      }
      if (bv < 0)
        for (let k = 0; k < 200; k++) {
          x = 1 + next(r) * 62;
          y = 1 + next(r) * 62;
          if (suits(x, y) >= 0) break;
        }
      const p = new Float64Array(NPH);
      develop(t, 0, p, 0);
      const E = p[PH.emax] * 0.55,
        S = p[PH.smax];
      const i = this.spawn(t, 0, x, y, E, S, 0, 0, 0, s.id);
      if (i < 0) break;
      this.born[i] = this.tick - Math.floor(p[PH.mature]);
      this.ledgerIn += E + S;
    }
    return s.id;
  }
  /** One species has had the island to itself for 150 generations. Sooner or later something drifts ashore. */
  lonely(g: number): boolean {
    if (g < 150 || !this.n) return false;
    let living = 0;
    for (const s of this.species) {
      if (s.died < 0 && s.n >= 5) living++;
      else if (s.peak >= 20 && s.died >= 0 && s.died > this.tick - 150 * GEN_TICKS) return false;
    }
    return living === 1;
  }
  die(i: number, cause: number, by = -1) {
    const c = this.cell(this.x[i], this.y[i]),
      body = this.E[i] + this.S[i],
      id = this.id[i];
    if (body > 0) this.meat[c] += body;
    else this.ledgerOut += body;
    this.alive[i] = 0;
    this.n--;
    this.free[this.nfree++] = i;
    const sp = this.sp[i],
      a = this.accOf(sp);
    a.deaths[cause]++;
    const s = this.spById.get(sp);
    if (s) {
      s.n--;
      s.cause![cause]++;
    }
    const hs = this.houses.get(this.house[i]);
    if (hs) {
      hs.n--;
      if (hs.n === 0) {
        hs.gone = this.tick;
      }
    }
    if (this.inf[i]) {
      const st = this.strains[this.inf[i] - 1];
      st.live--;
      if (cause === 3) st.deaths++;
    }
    if (this.heap[c] >= 0) this.heap[c] += this.carry[i];
    if (this.hi > 0 && i === this.hi - 1) while (this.hi > 0 && !this.alive[this.hi - 1]) this.hi--;
    this.top('oldest', i, this.tick - this.born[i], cause);
    this.top('kids', i, this.kids[i], cause);
    this.top('walked', i, this.walked[i], cause);
    this.top('kills', i, this.kills[i], cause);
    if (this.watch.has(id)) {
      this.watch.delete(id);
      this.ev('fate', {
        id,
        sp,
        house: this.house[i],
        x: this.x[i],
        y: this.y[i],
        v: this.tick - this.born[i],
        w: this.kids[i],
        s: String(cause),
        sp2: by >= 0 ? this.sp[by] : 0,
      });
    }
    if (s && s.n === 1) {
      for (let j = 0; j < this.hi; j++)
        if (this.alive[j] && this.sp[j] === sp) {
          if (s.peak >= 12) this.ev('last', { sp, id: this.id[j], x: this.x[j], y: this.y[j], house: this.house[j] });
          break;
        }
    }
    if (s && s.n === 0) {
      s.died = this.tick;
      this.ev('extinct', { sp, id, x: this.x[i], y: this.y[i], v: cause, w: s.peak, sp2: by >= 0 ? this.sp[by] : 0 });
    }
  }
  private top(k: string, i: number, v: number, cause: number) {
    const q = this.tops.find(t => t.k === k);
    if (v <= 0 || (q && q.v >= v)) return;
    const t: Top = {
      k,
      id: this.id[i],
      sp: this.sp[i],
      house: this.house[i],
      v,
      g: toB64(this.genome.slice(i * GLEN, i * GLEN + GLEN)),
      born: this.born[i],
      died: this.tick,
      cause,
      x: this.x[i],
      y: this.y[i],
      kids: this.kids[i],
    };
    if (q) Object.assign(q, t);
    else this.tops.push(t);
  }

  birth(i: number, j: number) {
    const { P, genome, rules } = this,
      p = i * NPH,
      r = this.rs[2],
      rl = this.rs[1],
      ch = this.fs,
      a = i * GLEN,
      b = j * GLEN,
      mr = rules.mut * this.m.mut,
      wr = rules.wmut * this.m.mut;
    const inv = P[p + PH.invest];
    let n = P[p + PH.clutch];
    if (this.E[i] < inv * n + 0.25 * P[p + PH.emax]) n = Math.floor((this.E[i] - 0.25 * P[p + PH.emax]) / inv);
    let made = 0;
    const c0 = this.cell(this.x[i], this.y[i]);
    for (let q = 0; q < n; q++) {
      for (let k = 0; k < NG; k++) ch[k] = genome[(next(rl) < 0.5 ? a : b) + k];
      // brains cross over by whole hidden units, so working parts travel together
      for (let hu = 0; hu < NH; hu++) {
        const s = (next(rl) < 0.5 ? a : b) + NG;
        for (let k = 0; k < NIN; k++) ch[NG + k * NH + hu] = genome[s + k * NH + hu];
        for (let k = 0; k < NH; k++) ch[NG + WHO + k * NH + hu] = genome[s + WHO + k * NH + hu];
        for (let k = 0; k < NOUT; k++) ch[NG + WHH + hu * NOUT + k] = genome[s + WHH + hu * NOUT + k];
        ch[NG + WB + hu] = genome[s + WB + hu];
      }
      for (let o = 0; o < NOUT; o++) {
        const s = (next(rl) < 0.5 ? a : b) + NG;
        for (let k = 0; k < NIN; k++) ch[NG + WIO + k * NOUT + o] = genome[s + WIO + k * NOUT + o];
        ch[NG + WB + NH + o] = genome[s + WB + NH + o];
      }
      for (let k = 0; k < NG; k++) {
        let u = next(r);
        if (k >= SIG) u *= 0.35;
        if (u < mr) ch[k] = clamp(Math.round(ch[k] + gauss(r) * rules.mutSize), 0, 255);
        else if (u < mr * 1.03) ch[k] = Math.floor(next(r) * 256);
      }
      for (let k = NG; k < GLEN; k++) if (next(r) < wr) ch[k] = clamp(Math.round(ch[k] + gauss(r) * rules.wmutSize), 0, 255);
      let x = this.x[i] + (next(rl) - 0.5) * 1.4,
        y = this.y[i] + (next(rl) - 0.5) * 1.4;
      const c = this.cell(x, y);
      if (!this.inside[c] || (this.water[c] > 0.3 && this.water[c0] <= 0.3)) {
        x = this.x[i];
        y = this.y[i];
      }
      let house = this.house[i];
      const hs = this.houses.get(house);
      if (hs && hs.n > 40 && next(rl) < 0.02) house = this.newHouse(house, this.nextId);
      const k = this.spawn(ch, 0, x, y, inv * 0.55, inv * 0.45, this.id[i], this.id[j], house, this.sp[i]);
      if (k < 0) break;
      this.E[i] -= inv;
      made++;
      this.tag[k] = this.tag[i];
      if (this.watch.has(this.id[i]) && this.watch.size < 60) this.watch.add(this.id[k]);
    }
    if (made) {
      this.kids[i] += made;
      this.kids[j] += made;
      this.accOf(this.sp[i]).births += made;
      this.cool[i] = this.tick + 45;
      this.cool[j] = this.tick + 20;
      this.act[i] = this.act[j] = ACT.mate;
      this.target[i] = this.id[j];
      this.target[j] = this.id[i];
    }
  }

  /** What the creature notices, then what its evolved brain makes of it. */
  think(i: number, info?: CreatureInfo['senses']) {
    const { x, y, hx, hy, P, sp, alive, bucket, link, inp, S, scale, seen, callT, out, genome, id } = this,
      p = i * NPH,
      t = this.tick,
      X = x[i],
      Y = y[i],
      HX = hx[i],
      HY = hy[i],
      q = i * NIN,
      L = this.lightNow;
    const cx = X | 0,
      cy = Y | 0,
      c = cy * N + cx,
      noct = P[p + PH.noct],
      myS = S[i],
      mySp = sp[i];
    const dayEye = L * (1 - 0.65 * noct) + (1 - L) * (0.18 + 0.72 * noct),
      cover = 1 - 0.35 * this.trees[c],
      vis = P[p + PH.vis] * dayEye * cover,
      hear = P[p + PH.hear] * this.m.hush,
      far = Math.min(7.5, Math.max(vis, hear * 1.4)),
      hush = this.m.hush;
    let kl = 0,
      kf = 0,
      kn = 0,
      kd = 99,
      sl = 0,
      sn = 0,
      sd = 99,
      bl = 0,
      bf = 0,
      bn = 0,
      bd = 99,
      al = 0,
      af = 0,
      an = 0,
      ad = 99,
      callS = 0,
      callL = 0,
      gn = 0,
      gl = 0,
      gf = 0,
      best = -1,
      bestV = 0,
      prey = -1,
      preyD = 99,
      mateNear = 0,
      ml = 0,
      mf = 0;
    const ready = this.ready(i),
      dietI = genome[i * GLEN + G.diet];
    const x0 = Math.max(0, ((X - far) / BS) | 0),
      x1 = Math.min(NBK - 1, ((X + far) / BS) | 0),
      y0 = Math.max(0, ((Y - far) / BS) | 0),
      y1 = Math.min(NBK - 1, ((Y + far) / BS) | 0);
    for (let by = y0; by <= y1; by++)
      for (let bx = x0; bx <= x1; bx++)
        for (let j = bucket[by * NBK + bx]; j >= 0; j = link[j]) {
          if (j === i || !alive[j]) continue;
          const dx = x[j] - X,
            dy = y[j] - Y,
            d2 = dx * dx + dy * dy;
          if (d2 > 56.25) continue;
          const d = Math.sqrt(d2) + 1e-4,
            f = (dx * HX + dy * HY) / d,
            pj = j * NPH;
          if (t - callT[j] <= 4 && d < P[pj + PH.voice] * hush * (0.5 + 0.22 * hear)) {
            const e = genome[j * GLEN + G.callPitch] - genome[i * GLEN + G.callPitch],
              sim = 1 - (e < 0 ? -e : e) / 90,
              lo = (1 - d / 8) * sim;
            if (lo * lo > callL * callL) {
              callL = lo;
              callS = (dx * -HY + dy * HX) / d;
            }
          }
          const sees = d < vis * seen[j] * (f > -0.35 ? 1 : 0.25),
            hears = d < hear * (0.35 + Math.min(1, this.spd[j] * 2));
          if (!sees && !hears && d > 1.1) continue;
          if (info) info.push({ id: id[j], how: sees ? 'sees' : 'hears', d });
          const s = (dx * -HY + dy * HX) / d,
            nr = 1 - d / 8;
          if (this.smellsAlike(i, j)) {
            kn++;
            if (d < kd) {
              kd = d;
              kl = s;
              kf = f;
            }
          } else {
            const rel = S[j] / (myS + 1e-6),
              bigger = rel * (0.4 + P[pj + PH.eMeat]);
            if (bigger > 0.85) {
              if (nr > bn) {
                bn = nr;
                bl = s;
                bf = f;
                bd = d;
              }
            } else if (rel < 0.75) {
              if (d < ad) {
                ad = d;
                an = nr;
                al = s;
                af = f;
              }
            } else if (d < sd) {
              sd = d;
              sn = nr;
              sl = s;
            }
            if (rel < 1.5 && nr > gn) {
              gn = nr;
              gl = s;
              gf = f;
            } // the nearest meal on legs
            if (d < 2.3 + 0.4 * P[p + PH.size] && d < preyD && f > -0.2) {
              preyD = d;
              prey = j;
            }
          }
          if (ready && this.ready(j)) {
            const gd = geneDistance(genome, i * GLEN, genome, j * GLEN);
            if (gd < COMPAT1) {
              let v = compat(gd) * this.taste(i, j) * this.taste(j, i);
              if (v > mateNear) {
                mateNear = v;
                ml = s;
                mf = f;
              }
              if (d > 3.4) v = 0;
              if (v > bestV) {
                bestV = v;
                best = j;
              }
            }
          }
        }
    this.mate[i] = best;
    this.prey[i] = prey;
    const fHere = this.foodAt(p, c, dietI),
      ax = X + HX * 2.2,
      ay = Y + HY * 2.2,
      fA = this.foodXY(p, ax, ay),
      fL = this.foodXY(p, ax - HY * 1.7 - HX * 0.7, ay + HX * 1.7 - HY * 0.7),
      fR = this.foodXY(p, ax + HY * 1.7 - HX * 0.7, ay - HX * 1.7 - HY * 0.7);
    const T = this.tempAt(c),
      off = (T - P[p + PH.tpref]) * 4,
      smell = P[p + PH.smell] * this.m.scent,
      lx = clamp(X - HY * 1.6, 0, N - 1) | 0,
      ly = clamp(Y + HX * 1.6, 0, N - 1) | 0,
      rx = clamp(X + HY * 1.6, 0, N - 1) | 0,
      ry = clamp(Y - HX * 1.6, 0, N - 1) | 0;
    const ca = (clamp(ay, 0, N - 1) | 0) * N + (clamp(ax, 0, N - 1) | 0);
    inp[q] = (this.E[i] / P[p + PH.emax]) * 2 - 1;
    inp[q + 1] = fHere * 3;
    inp[q + 2] = (fA - fHere) * 3;
    inp[q + 3] = (fL - fR) * 4;
    if (gn > 0 && P[p + PH.eMeat] > 0.3) {
      const k = P[p + PH.eMeat] * (0.35 + gn) * 1.2;
      inp[q + 2] += k * gf;
      inp[q + 3] += k * gl * 1.4;
    } // to a meat-eater, food walks
    if (mateNear > 0) {
      kl = ml;
      kf = mf;
      kd = 0;
    } // a willing partner is what it notices first among its kin
    inp[q + 4] = kd < 99 ? kl : 0;
    inp[q + 5] = kd < 99 ? kf : 0;
    inp[q + 6] = kn / (kn + 3);
    inp[q + 7] = sl * sn;
    inp[q + 8] = sn;
    inp[q + 9] = bl;
    inp[q + 10] = bf;
    inp[q + 11] = bn;
    inp[q + 12] = al;
    inp[q + 13] = af;
    inp[q + 14] = an;
    inp[q + 15] = clamp(off, -1.5, 1.5);
    inp[q + 16] = L * 2 - 1;
    inp[q + 17] = this.inside[ca] ? clamp((this.water[ca] - P[p + PH.legH]) * 2 + 0.2, -0.2, 1) : 1.5;
    inp[q + 18] = callS * (callL < 0 ? -1 : 1);
    inp[q + 19] = callL;
    inp[q + 20] = (this.scent[ly * N + lx] - this.scent[ry * N + rx]) * smell * 2;
    inp[q + 21] = Math.min(1.5, this.hunter[c] * smell * 2);
    inp[q + 22] = this.hp[i] * 2 - 1;
    inp[q + 23] = ready ? 0.5 + mateNear : -0.5;
    // network
    const W = this.W,
      w = i * NW,
      H = i * NH,
      o = i * NOUT,
      hid = this.hid,
      h = TMP;
    for (let u = 0; u < NH; u++) h[u] = W[w + WB + u];
    for (let k = 0; k < NH; k++) {
      const v = hid[H + k];
      for (let u = 0, z = w + WHO + k * NH; u < NH; u++) h[u] += v * W[z + u];
    }
    for (let k = 0; k < NOUT; k++) TMO[k] = W[w + WB + NH + k];
    for (let k = 0; k < NIN; k++) {
      const v = inp[q + k];
      if (v === 0) continue;
      const z = w + k * NH,
        z2 = w + WIO + k * NOUT;
      for (let u = 0; u < 8; u++) {
        h[u] += v * W[z + u];
        TMO[u] += v * W[z2 + u];
      }
    }
    for (let u = 0; u < NH; u++) {
      const v = h[u],
        s = v / (1 + (v < 0 ? -v : v));
      hid[H + u] = s;
      for (let k = 0, z = w + WHH + u * NOUT; k < NOUT; k++) TMO[k] += s * W[z + k];
    }
    for (let k = 0; k < NOUT; k++) {
      const v = TMO[k];
      out[o + k] = v / (1 + (v < 0 ? -v : v));
    }
    // how well others can see me: contrast with the ground, glow in the dark, stillness, cover
    const g = i * GLEN,
      B = this.biome[c],
      snow = T < 0.16 ? 1 : 0;
    let dh = genome[g + G.hue] / 255 - GH[B];
    dh = dh < 0 ? -dh : dh;
    if (dh > 0.5) dh = 1 - dh;
    let dl = genome[g + G.light] / 255 - (snow ? 0.95 : GL[B]);
    dl = dl < 0 ? -dl : dl;
    const con = Math.min(1, dh * 1.7 * (snow ? 0.4 : 1) * (0.4 + (0.6 * genome[g + G.sat]) / 255) + dl * 0.9 + 0.22 * P[p + PH.show]);
    let sv = (0.42 + 0.62 * con) * (0.72 + 0.28 * P[p + PH.size]) * (this.spd[i] > 0.04 ? 1 : 0.72);
    sv += (1 - L) * P[p + PH.glow] * 0.9;
    if (this.burrow[c] > 0.35 && this.spd[i] < 0.05) sv *= 0.35;
    seen[i] = sv;
    if (t - this.born[i] > 4) {
      const a = this.accOf(mySp);
      a.thinks++;
      const said = out[o + 4] > 0.2;
      if (callL > 0.15) {
        a.heard++;
        if (said) a.answered++;
      } else if (said) a.calls++;
    }
  }
  tempAt(c: number) {
    const g = this.gr[c],
      b = this.burrow[c];
    let T = this.t0[c] + this.tempNow - (g > 0 ? g * 0.13 : 0) + (this.lightNow - 0.5) * 0.07;
    if (b > 0.05) T += (0.45 - T) * Math.min(0.75, b);
    return T;
  }
  ready(i: number) {
    const p = i * NPH;
    return (
      this.out[i * NOUT + 3] > 0 &&
      this.cool[i] <= this.tick &&
      this.tick - this.born[i] >= this.P[p + PH.mature] &&
      this.E[i] > this.P[p + PH.invest] + 0.3 * this.P[p + PH.emax] &&
      this.S[i] > 0.8 * this.P[p + PH.smax]
    );
  }
  /** Animals know their own kind by scent, not by our labels. */
  smellsAlike(i: number, j: number) {
    const g = this.genome,
      a = i * GLEN + SIG,
      b = j * GLEN + SIG;
    let d = 0;
    for (let k = 0; k < NSIG; k++) {
      const e = g[a + k] - g[b + k];
      d += e < 0 ? -e : e;
    }
    return d < 400;
  }
  /** How much i likes the look of j: 0..1. */
  taste(i: number, j: number) {
    const g = this.genome,
      a = i * GLEN,
      b = j * GLEN,
      L = this.lightNow,
      ch = g[a + G.choosy] / 255;
    let dh = g[a + G.prefHue] - g[b + G.hue];
    dh = dh < 0 ? -dh : dh;
    if (dh > 128) dh = 256 - dh;
    const m = 1 - clamp(dh / 90),
      cr = 1 - Math.abs(g[a + G.prefCrest] - g[b + G.crest]) / 255,
      gl = 1 - Math.abs(g[a + G.prefGlow] - g[b + G.glow]) / 255;
    return 1 - ch * 0.95 * (1 - (m * (0.25 + 0.5 * L) + cr * 0.25 + gl * (0.5 - 0.5 * L)));
  }
  foodAt(p: number, c: number, _d: number): number {
    const P = this.P,
      m = this.meat[c] * P[p + PH.eMeat],
      M = m > 0.5 ? 0.5 : m;
    if (this.water[c] > 0.05) return this.grass[c] * P[p + PH.eAlgae] + M;
    return this.grass[c] * this.lowEff(p, c) + this.trees[c] * P[p + PH.eBrowse] + this.roots[c] * P[p + PH.eRoot] + M;
  }
  /** What the low plants of a dry cell are worth: grass on firm ground, reeds and sedge on boggy ground. */
  lowEff(p: number, c: number) {
    const b = (this.moist[c] - 0.7) * 6,
      P = this.P;
    if (b <= 0) return P[p + PH.eGrass];
    return b >= 1 ? P[p + PH.eAlgae] : P[p + PH.eGrass] + (P[p + PH.eAlgae] - P[p + PH.eGrass]) * b;
  }
  lowOf(q: Float64Array, c: number) {
    const b = clamp((this.moist[c] - 0.7) * 6);
    return q[PH.eGrass] + (q[PH.eAlgae] - q[PH.eGrass]) * b;
  }
  foodXY(p: number, x: number, y: number) {
    if (x < 0 || y < 0 || x >= N || y >= N) return 0;
    const c = (y | 0) * N + (x | 0);
    return this.inside[c] ? this.foodAt(p, c, 0) : 0;
  }

  /* ---------- one tick ---------- */
  step() {
    const t = this.tick,
      P = this.P,
      { x, y, hx, hy, alive, out, E, S, genome, spd, act, target, water, gr, slope, wear, inside, burrow, rules, m, scale } = this;
    if (this.pending.length) this.applyDue();
    if (t % 20 === 0) this.modsNow();
    if (t % 4 === 0) this.flow();
    for (let k = 0; k < 4; k++) this.landRow((t * 4 + k) & 63);
    if (this.liveLight >= 0) this.lightNow = this.liveLight * m.light;
    else {
      const u = (t % DAY_TICKS) / DAY_TICKS,
        v = sinTurn((u * 0.5) / m.daylen < 0.5 ? (u * 0.5) / m.daylen : 0.5 + ((u - m.daylen) * 0.5) / (1 - m.daylen));
      this.lightNow = clamp(0.5 + 1.5 * v) * m.light;
    }
    this.lightNow = clamp(this.lightNow * (1 - 0.5 * this.ashT));
    const bucket = this.bucket,
      link = this.link;
    bucket.fill(-1);
    for (let i = this.hi - 1; i >= 0; i--)
      if (alive[i]) {
        const b = ((y[i] / BS) | 0) * NBK + ((x[i] / BS) | 0);
        link[i] = bucket[b];
        bucket[b] = i;
      }
    const L = this.lightNow,
      rb = this.rs[0];
    for (let i = 0, end = this.hi; i < end; i++) {
      if (!alive[i]) continue;
      const p = i * NPH,
        o = i * NOUT,
        age = t - this.born[i];
      if (((this.id[i] + t) & 3) === 0) this.think(i);
      let c = (y[i] | 0) * N + (x[i] | 0);
      act[i] = 0;
      const m75 = P[p + PH.m75],
        sc = scale[i];
      const resting = out[o + 7] > 0.25;
      // move
      let v = 0,
        cost = P[p + PH.basal] * (resting ? 0.55 : 1) * (0.35 + 0.65 * sc);
      const wd = water[c],
        deep = wd > P[p + PH.legH] * (0.5 + 0.5 * sc),
        lift = P[p + PH.lift] - 0.5 * m.heavy,
        flying = lift > 0.15 && out[o + 1] > 0.1;
      if (!resting) {
        const tr = (out[o] + (next(rb) - 0.5) * 0.16) * 0.55,
          q = 1 / (1 + tr * tr),
          a = (1 - tr * tr) * q,
          b = 2 * tr * q,
          nx = hx[i] * a - hy[i] * b,
          ny = hx[i] * b + hy[i] * a,
          nl = Math.sqrt(nx * nx + ny * ny);
        hx[i] = nx / nl;
        hy[i] = ny / nl;
        const want = clamp(out[o + 1] * 0.5 + 0.5),
          noct = P[p + PH.noct],
          tired = 1 + 0.9 * (L * noct + (1 - L) * (1 - noct));
        let vm = flying
          ? 0.55 + 0.5 * lift
          : deep
            ? P[p + PH.vwater] * (1 + m.swim)
            : P[p + PH.vland] * (1 + 0.35 * (wear[c] > 1 ? 1 : wear[c])) * (wd > 0.04 ? 0.6 + (0.4 * genome[i * GLEN + G.web]) / 255 : 1);
        vm *= (0.55 + 0.45 * sc) * (1 - 0.35 * m.heavy) * (this.inf[i] ? 0.75 : 1) * (0.6 + 0.4 * this.hp[i]);
        v = vm * want;
        let X = x[i] + hx[i] * v,
          Y = y[i] + hy[i] * v,
          c2 = X > 0 && Y > 0 && X < N && Y < N ? (Y | 0) * N + (X | 0) : -1;
        if (c2 < 0 || !inside[c2]) {
          const dx = MID - x[i],
            dy = MID - y[i],
            d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
          hx[i] = hx[i] * 0.4 + (dx / d) * 0.6;
          hy[i] = hy[i] * 0.4 + (dy / d) * 0.6;
          const l = Math.sqrt(hx[i] * hx[i] + hy[i] * hy[i]) + 1e-9;
          hx[i] /= l;
          hy[i] /= l;
          v = 0;
          c2 = c;
          X = x[i];
          Y = y[i];
        }
        if (c2 !== c && !flying) {
          const up = gr[c2] - gr[c];
          if (up > 0.12) {
            const f = 1 / (1 + up * 5 * (1.15 - P[p + PH.climb]));
            v *= f;
            X = x[i] + hx[i] * v;
            Y = y[i] + hy[i] * v;
            cost += up * 0.02 * m75;
          }
        }
        x[i] = X;
        y[i] = Y;
        c = (Y | 0) * N + (X | 0);
        const rv = v / 0.5;
        cost += P[p + PH.move] * rv * rv * tired * (deep && !flying ? 1.5 : 1) * (0.5 + 0.5 * sc) + 0.0008 * m75 * rv * tired;
        this.walked[i] += v;
        if (v > 0.03) {
          act[i] = ACT.walk;
          if (!flying && wd < 0.05) wear[c] = Math.min(1, wear[c] + 0.011 * m75 * rv);
          const a2 = this.accOf(this.sp[i]);
          if (L > 0.5) a2.dayMove += v;
          else a2.nightMove += v;
          if (flying) a2.glide++;
          a2.ticks++;
        }
      } else act[i] = ACT.rest;
      spd[i] = v;
      this.bio[i] |= 1 << this.biome[c];
      if (deep && !flying && P[p + PH.vwater] < 0.16) this.hp[i] -= 0.03;
      // temperature
      const T = this.tempAt(c),
        off = T - P[p + PH.tpref],
        ao = (off < 0 ? -off : off) - P[p + PH.tol];
      if (ao > 0) {
        cost += ao * 0.045 * m75;
        if (ao > 0.16) this.hp[i] -= (ao - 0.16) * 0.06;
      }
      cost += 0.004 * m75 * P[p + PH.glow] * P[p + PH.glow] * m.glowcost;
      const cs = this.scent,
        hs = this.hunter;
      cs[c] = Math.min(2, cs[c] + 0.05 * sc * (1 - P[p + PH.eMeat]));
      if (P[p + PH.eMeat] > 0.45) hs[c] = Math.min(2, hs[c] + 0.12 * sc);
      // mouth
      if (out[o + 2] > 0 && !resting) {
        const j = this.prey[i];
        if (out[o + 2] > 0.35 && j >= 0 && alive[j] && E[i] < 0.8 * P[p + PH.emax]) {
          const dx = x[j] - x[i],
            dy = y[j] - y[i],
            d = Math.sqrt(dx * dx + dy * dy),
            rs2 = 1.05 + 0.4 * P[p + PH.size];
          if (d < rs2) {
            const pj = j * NPH,
              trail = this.scent[(y[j] | 0) * N + (x[j] | 0)],
              shelter =
                (burrow[(y[j] | 0) * N + (x[j] | 0)] > 0.35 && P[p + PH.size] > 0.75 ? 0.25 : 1) * (0.12 + 0.88 * smooth(0.15, 1.1, trail)), // a crowd leaves a trail; a few survivors are hard to find
              rel = (S[i] / (S[j] + 1e-6)) * 1.4,
              dm =
                (rules.bite * P[p + PH.bite] * sc * shelter * (rel > 1.25 ? 1.25 : rel)) /
                (P[pj + PH.defence] * (0.3 + 0.7 * scale[j]) + 0.12) /
                (1 + rules.alarm * this.hunter[(y[j] | 0) * N + (x[j] | 0)]);
            this.hp[j] -= dm;
            this.hurtBy[j] = this.id[i];
            act[i] = ACT.attack;
            target[i] = this.id[j];
            act[j] = ACT.hurt;
            cost += 0.012 * m75;
            this.hp[i] -= (P[pj + PH.spine] * 0.09) / P[p + PH.defence];
            if (this.hp[j] <= 0) {
              const a = this.accOf(this.sp[i]);
              a.kills++;
              a.killsOf.set(this.sp[j], (a.killsOf.get(this.sp[j]) ?? 0) + 1);
              this.kills[i]++;
              this.die(j, 2, i);
              this.eatMeat(i, p, (y[j] | 0) * N + (x[j] | 0), 0.55 * P[p + PH.emax]);
            }
          } else this.eat(i, p, c, sc);
        } else this.eat(i, p, c, sc);
      }
      // dig, carry, call
      if (out[o + 5] > 0.3 && wd < 0.05 && !resting) {
        cost += 0.005 * m75;
        burrow[c] = Math.min(1, burrow[c] + 0.028 * P[p + PH.dig]);
        wear[c] = Math.min(1, wear[c] + 0.01);
        if (!act[i] || act[i] === ACT.walk) act[i] = ACT.dig;
        if (t % 4 === 0) this.accOf(this.sp[i]).dug++;
      }
      const cw = out[o + 6];
      if (cw > 0.35 && this.carry[i] === 0 && wd < 0.05 && (this.trees[c] > 0.08 || burrow[c] > 0.15)) {
        this.carry[i] = 0.05 * P[p + PH.size] * (0.5 + 0.5 * sc);
        this.heap[c] = Math.max(0, this.heap[c] - this.carry[i]);
        gr[c] = this.h0[c] + this.heap[c];
      } else if (cw < -0.35 && this.carry[i] > 0) {
        if (this.heap[c] < 0.7) this.heap[c] += this.carry[i];
        gr[c] = this.h0[c] + this.heap[c];
        this.carry[i] = 0;
        act[i] = ACT.carry;
      }
      if (this.carry[i] > 0) cost += 0.0015 * m75;
      if (out[o + 4] > 0.2) {
        this.callT[i] = t;
        cost += 0.0016 * m75;
        if (act[i] < 2) act[i] = ACT.call;
      }
      // growth, repair, energy
      const smax = P[p + PH.smax];
      if (S[i] < smax && E[i] > 0.12 * P[p + PH.emax]) {
        let g = (smax / P[p + PH.mature]) * 1.15;
        if (g > E[i] * 0.12) g = E[i] * 0.12;
        if (g > smax - S[i]) g = smax - S[i];
        E[i] -= g;
        S[i] += g;
        scale[i] = 0.42 + (0.58 * S[i]) / smax;
      }
      if (this.hp[i] < 1) {
        const h = Math.min(1 - this.hp[i], 0.006);
        if (this.hp[i] > 0) {
          this.hp[i] += h;
          cost += h * 0.5 * m75;
        }
      }
      cost *= rules.cost;
      E[i] -= cost;
      this.ledgerOut += cost;
      if (E[i] < 0) {
        this.ledgerOut += E[i];
        E[i] = 0;
        this.hp[i] -= 0.05;
      }
      if (this.inf[i]) this.sick(i);
      // mating is a matter of both parties
      const j = this.mate[i];
      if (j >= 0 && this.ready(i) && alive[j] && this.ready(j)) {
        const dx = x[j] - x[i],
          dy = y[j] - y[i];
        if (dx * dx + dy * dy < 13) {
          const d = geneDistance(genome, i * GLEN, genome, j * GLEN),
            pr = compat(d) * this.taste(i, j) * this.taste(j, i);
          this.mate[i] = -1;
          if (next(this.rs[1]) < pr * 0.9) {
            x[i] += dx * 0.45;
            y[i] += dy * 0.45;
            x[j] -= dx * 0.4;
            y[j] -= dy * 0.4;
            if (!inside[(y[i] | 0) * N + (x[i] | 0)]) {
              x[i] = x[j];
              y[i] = y[j];
            }
            if (E[i] / P[p + PH.emax] >= E[j] / P[j * NPH + PH.emax]) this.birth(i, j);
            else this.birth(j, i);
          }
        }
      }
      // death
      if (this.hp[i] <= 0) {
        const by = this.hurtBy[i] ? 2 : -1;
        this.die(
          i,
          E[i] <= 0 ? 0 : this.inf[i] && this.infT[i] > 6 ? 3 : ao > 0.16 ? (off < 0 ? 4 : 5) : deep && !flying ? 6 : by === 2 ? 2 : 0,
        );
      } else if (age > P[p + PH.life] && next(this.rs[1]) < 0.004 + 0.02 * (age / P[p + PH.life] - 1)) this.die(i, 1);
      else if (this.hp[i] > 0.9) this.hurtBy[i] = 0;
    }
    this.tick++;
    if (this.tick % GEN_TICKS === 0) this.generation();
  }
  eatMeat(i: number, p: number, c: number, max: number) {
    const room = this.P[p + PH.emax] - this.E[i],
      eff = this.P[p + PH.eMeat];
    let take = Math.min(this.meat[c], max);
    if (take * eff > room) take = room / eff;
    if (take <= 0) return;
    this.meat[c] -= take;
    this.E[i] += take * eff;
    this.ledgerOut += take * (1 - eff);
    this.accOf(this.sp[i]).meat += take * eff;
  }
  eat(i: number, p: number, c: number, sc: number) {
    const P = this.P,
      room = P[p + PH.emax] - this.E[i];
    if (room <= 0) return;
    const cap = this.rules.intake * P[p + PH.m75] * (0.45 + 0.55 * sc);
    let got = 0;
    const wet = this.water[c] > 0.05,
      m = this.meat[c] * P[p + PH.eMeat],
      low = wet ? P[p + PH.eAlgae] : this.lowEff(p, c),
      a = this.grass[c] * low,
      b = wet ? 0 : this.trees[c] * P[p + PH.eBrowse],
      r = wet ? 0 : this.roots[c] * P[p + PH.eRoot];
    // one mouthful of whatever is worth most here
    if (m > 0.02 && m * 1.5 >= a && m * 1.5 >= b && m * 1.5 >= r) {
      this.eatMeat(i, p, c, cap * 2.2);
      this.act[i] = ACT.eat;
      return;
    }
    const st = a >= b && a >= r ? this.grass : b >= r ? this.trees : this.roots,
      ef = st === this.grass ? low : st === this.trees ? P[p + PH.eBrowse] : P[p + PH.eRoot],
      s = st[c] - 0.03;
    if (ef <= 0 || s <= 0) return;
    let take = (cap * s) / (s + 0.16);
    if (st === this.roots) {
      this.burrow[c] = Math.min(1, this.burrow[c] + 0.004 * P[p + PH.dig]);
    }
    if (take > s * 0.8) take = s * 0.8;
    if (take * ef > room) take = room / ef;
    st[c] -= take;
    got = take * ef;
    this.E[i] += got;
    this.ledgerOut += take - got;
    this.nutr[c] = Math.min(1.4, this.nutr[c] + (take - got) * 0.02);
    if (got > 0.002) this.act[i] = ACT.eat;
    this.accOf(this.sp[i]).plant += got;
  }

  /* ---------- disease ---------- */
  sick(i: number) {
    const st = this.strains[this.inf[i] - 1],
      r = this.rs[3];
    this.infT[i]++;
    this.hp[i] -= st.vir * 0.03 * this.m.clean;
    if (this.infT[i] > 40) {
      this.inf[i] = 0;
      st.live--;
      this.imm[i] |= 1 << (st.slot & 31);
      return;
    }
    if ((this.infT[i] + i) % 4) return;
    const X = this.x[i],
      Y = this.y[i],
      x0 = Math.max(0, ((X - 2) / BS) | 0),
      x1 = Math.min(NBK - 1, ((X + 2) / BS) | 0),
      y0 = Math.max(0, ((Y - 2) / BS) | 0),
      y1 = Math.min(NBK - 1, ((Y + 2) / BS) | 0);
    for (let by = y0; by <= y1; by++)
      for (let bx = x0; bx <= x1; bx++)
        for (let j = this.bucket[by * NBK + bx]; j >= 0; j = this.link[j]) {
          if (!this.alive[j] || this.inf[j] || j === i || (this.imm[j] >>> (st.slot & 31)) & 1) continue;
          const dx = this.x[j] - X,
            dy = this.y[j] - Y;
          if (dx * dx + dy * dy > 3.2) continue;
          if (next(r) < st.trans * this.fits(st, j) * this.m.clean) this.infect(j, st);
        }
  }
  fits(st: Strain, j: number) {
    let d = 0;
    for (let k = 0; k < NSIG; k++) {
      const e = this.genome[j * GLEN + SIG + k] - st.sig[k];
      d += e < 0 ? -e : e;
    }
    return clamp(1.25 - d / (NSIG * 34));
  }
  infect(j: number, st: Strain) {
    this.inf[j] = this.strains.indexOf(st) + 1;
    this.infT[j] = 0;
    st.cases++;
    st.live++;
  }
  /** A new disease adapts to whichever animal it happens to arise in, so common kinds are hit more often. */
  outbreak(host: number, vir: number, trans: number) {
    if (this.strains.length > 400) this.strains = this.strains.map(s => s);
    const sig = Array.from(this.genome.subarray(host * GLEN + SIG, host * GLEN + SIG + NSIG)),
      st: Strain = {
        sig,
        vir,
        trans,
        born: this.tick,
        cases: 0,
        deaths: 0,
        live: 0,
        slot: this.strains.length,
        gone: false,
        first: this.sp[host],
      };
    const bit = 1 << (st.slot & 31);
    for (let i = 0; i < this.hi; i++) this.imm[i] &= ~bit;
    this.strains.push(st);
    this.infect(host, st);
    return st;
  }
  pick(r: Stream): number {
    if (!this.n) return -1;
    let k = Math.floor(next(r) * this.n);
    for (let i = 0; i < this.hi; i++) if (this.alive[i] && k-- === 0) return i;
    return -1;
  }

  /* ---------- once per generation ---------- */
  generation() {
    const g = this.tick / GEN_TICKS,
      r = this.rs[4],
      rd = this.rs[3];
    if (this.rules.disease && next(rd) < 0.17 * this.m.clean * Math.min(1, this.n / 300)) {
      const h = this.pick(rd);
      if (h >= 0 && !this.inf[h]) this.outbreak(h, 0.3 + 0.7 * next(rd), 0.14 + 0.34 * next(rd));
    }
    this.strains.forEach((s, k) => {
      if (s.gone) return;
      if (s.cases >= 45 && s.born >= 0) {
        this.ev('outbreak', { v: k, sp: s.first, w: s.cases });
        s.born = -s.born;
      }
      if (s.live <= 0) {
        s.gone = true;
        if (s.born < 0) this.ev('outbreakEnd', { v: k, sp: s.first, w: s.cases, id: s.deaths });
      }
    });
    if (this.events && g >= this.volcanoAt) {
      this.erupt(0.6 + 0.4 * next(r));
      this.volcanoAt = g + 900 + Math.floor(next(r) * 2200);
    }
    if (g % 3 === 0) this.detect(g);
    if (this.n > 60 && g % 5 === 0) {
      const i = this.pick(this.rs[5]);
      if (i >= 0) {
        const s = toB64(this.genome.slice(i * GLEN, i * GLEN + GLEN));
        if (this.bank.length < 24) this.bank.push(s);
        else this.bank[Math.floor(next(this.rs[5]) * 24)] = s;
      }
    }
    if (this.n < 10 && this.rules.seedBank && this.bank.length) {
      this.eggsHatched++;
      for (let k = 0; k < 3; k++) this.found(fromB64(this.bank[Math.floor(next(r) * this.bank.length)]), 14, undefined, undefined, 'eggs');
      this.ev('eggs', { v: this.n });
    }
    if (g % 50 === 0 && this.rules.seedBank && this.lonely(g)) {
      this.eggsHatched++;
      for (let k = 0; k < 3; k++) {
        const b = fromB64(STOCK.graze[Math.floor(next(r) * STOCK.graze.length)]);
        b[G.hue] = Math.floor(next(r) * 256);
        this.ev('arrival', { sp: this.found(b, 40), v: 40, s: 'drift' });
      }
    }
    if (g % 20 === 0) {
      for (const [k, h] of this.houses)
        if (h.gone >= 0 && this.tick - h.gone > GEN_TICKS * 400 && !this.keepHouse(k)) this.houses.delete(k);
      this.slopes();
    }
    this.stats();
  }
  named = new Set<number>();
  private keepHouse(k: number) {
    return this.named.has(k);
  }
  erupt(str: number, ex?: number, ey?: number) {
    let top = 0;
    if (ex === undefined) {
      for (let c = 0; c < NC; c++) if (this.inside[c] && this.h0[c] > this.h0[top]) top = c;
      ex = top % N;
      ey = (top / N) | 0;
    }
    const X = ex,
      Y = ey!,
      rad = 5 + 5 * str;
    this.ev('volcano', { x: X, y: Y, v: str });
    this.ashT = Math.min(1, this.ashT + 0.75 * str);
    for (let y = 1; y < N - 1; y++)
      for (let x = 1; x < N - 1; x++) {
        const c = y * N + x,
          d = Math.sqrt((x - X) * (x - X) + (y - Y) * (y - Y));
        this.ash[c] = Math.min(1, this.ash[c] + str * bell(d / (rad * 2.2)));
        if (d > rad) {
          continue;
        }
        const k = 1 - d / rad;
        this.h0[c] = Math.max(this.h0[c], Math.min(3.3, this.h0[c] + 0.5 * str * k));
        this.gr[c] = this.h0[c] + this.heap[c];
        for (const f of [this.grass, this.trees, this.roots]) {
          const b = f[c] * Math.min(1, k * 1.6);
          f[c] -= b;
          this.ledgerOut += b;
        }
        this.nutr[c] = Math.min(1.4, this.nutr[c] + 0.5 * k);
      }
    for (let i = 0, e = this.hi; i < e; i++)
      if (this.alive[i]) {
        const dx = this.x[i] - X,
          dy = this.y[i] - Y;
        if (Math.sqrt(dx * dx + dy * dy) < rad * 0.75) this.die(i, 7);
      }
    this.slopes();
  }
  /** Species are clusters that still exchange genes: animals are linked when a pairing between them could work, and a cluster is whatever hangs together. */
  detect(g: number) {
    const ids: number[] = [];
    for (let i = 0; i < this.hi; i++) if (this.alive[i]) ids.push(i);
    const n = ids.length;
    if (!n) return;
    const par = new Int32Array(n);
    for (let i = 0; i < n; i++) par[i] = i;
    const find = (a: number) => {
      while (par[a] !== a) {
        par[a] = par[par[a]];
        a = par[a];
      }
      return a;
    };
    const deg = new Int32Array(n),
      near: number[] = [];
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        if (closer(this.genome, ids[a] * GLEN, ids[b] * GLEN, LINK)) {
          deg[a]++;
          deg[b]++;
          near.push(a, b);
        }
      }
    // a lone hybrid should not glue two peoples together, so links count only between well-connected animals
    for (let k = 0; k < near.length; k += 2) {
      const a = near[k],
        b = near[k + 1];
      if (deg[a] >= 4 && deg[b] >= 4) {
        const x = find(a),
          y = find(b);
        if (x !== y) par[x] = y;
      }
    }
    const cl = new Map<number, number[]>();
    for (let a = 0; a < n; a++) {
      const f = find(a);
      let l = cl.get(f);
      if (!l) cl.set(f, (l = []));
      l.push(ids[a]);
    }
    const groups = [...cl.values()].filter(l => l.length >= 10).sort((a, b) => b.length - a.length || a[0] - b[0]);
    // each species keeps the group that holds most of its members
    const owner = new Map<number, number>(),
      counts = groups.map(l => {
        const m = new Map<number, number>();
        for (const i of l) m.set(this.sp[i], (m.get(this.sp[i]) ?? 0) + 1);
        return m;
      }),
      main: number[] = [];
    counts.forEach((m, k) => {
      let best = 0,
        bn = 0;
      for (const [s, c] of m)
        if (c > bn) {
          bn = c;
          best = s;
        }
      main[k] = best;
      if (!owner.has(best) || counts[owner.get(best)!].get(best)! < bn) owner.set(best, k);
    });
    const keep: typeof this.split = [];
    groups.forEach((l, k) => {
      const s = main[k];
      if (owner.get(s) !== k) {
        // a piece of s that no longer breeds with the rest
        // the piece carries a tag that children inherit, so it can be recognised generations later
        const tc = new Map<number, number>();
        for (const i of l) if (this.tag[i]) tc.set(this.tag[i], (tc.get(this.tag[i]) ?? 0) + 1);
        let tg = 0;
        for (const [q, c] of tc) if (c > l.length * 0.5 && this.split.some(z => z.tag === q && z.key === s)) tg = q;
        const since = tg ? this.split.find(z => z.tag === tg)!.since : g;
        if (!tg) tg = this.nextTag++;
        for (const i of l) this.tag[i] = tg;
        if (g - since >= 10 && l.length >= 12) {
          let bi = l[0];
          const ns = this.newSpecies(s, 'split', this.genome, bi * GLEN);
          for (const f of this.freeze.slice()) if (f[2] === s) this.freeze.push([f[0], f[1], ns.id]);
          let x = 0,
            y = 0;
          const os = this.spById.get(s);
          for (const i of l) {
            const o = this.spById.get(this.sp[i]);
            if (o) o.n--;
            this.sp[i] = ns.id;
            this.tag[i] = 0;
            ns.n++;
            x += this.x[i];
            y += this.y[i];
          }
          ns.peak = ns.n;
          ns.peakGen = g;
          ns.first = this.meanOf(l);
          ns.mean = ns.first;
          this.ev('split', { sp: ns.id, sp2: s, v: ns.n, w: os?.n ?? 0, x: x / l.length, y: y / l.length });
        } else keep.push({ key: s, tag: tg, since });
      } else {
        // two species whose members freely interbreed again are one
        for (const [q, c] of counts[k])
          if (q !== s) {
            const o = this.spById.get(q)!;
            if (c > 0.6 * o.n || o.n < 6) {
              const was = o.n;
              for (const i of l)
                if (this.sp[i] === q) {
                  this.sp[i] = s;
                  o.n--;
                  this.spById.get(s)!.n++;
                }
              if (o.n <= 0) {
                o.died = this.tick;
                if (o.peak >= 12) this.ev('merge', { sp: q, sp2: s, v: was });
              }
            } else
              for (const i of l)
                if (this.sp[i] === q) {
                  this.sp[i] = s;
                  o.n--;
                  this.spById.get(s)!.n++;
                }
          }
      }
    });
    this.split = keep;
  }
  meanOf(l: number[]): number[] {
    const m = new Array(NG).fill(0);
    for (const i of l) for (let k = 0; k < NG; k++) m[k] += this.genome[i * GLEN + k];
    for (let k = 0; k < NG; k++) m[k] = Math.round((m[k] / l.length) * 10) / 10;
    return m;
  }
  stats() {
    const by = new Map<number, number[]>();
    for (let i = 0; i < this.hi; i++)
      if (this.alive[i]) {
        let l = by.get(this.sp[i]);
        if (!l) by.set(this.sp[i], (l = []));
        l.push(i);
      }
    const g = Math.round(this.tick / GEN_TICKS),
      sp: SpStat[] = [];
    const r1 = (v: number, k = 100) => Math.round(v * k) / k;
    const slow = g % 5 === 0,
      rp = this.rs[5];
    for (const [s, l] of by) {
      const S = this.spById.get(s)!,
        a = this.acc.get(s) ?? newAcc(),
        mean = this.meanOf(l),
        bio = new Array(NB).fill(0);
      let x = 0,
        y = 0,
        con = 0;
      for (const i of l) {
        bio[this.biome[this.cell(this.x[i], this.y[i])]]++;
        x += this.x[i];
        y += this.y[i];
      }
      for (let k = 0; k < NB; k++) bio[k] = r1(bio[k] / l.length);
      S.mean = mean;
      S.biome = bio;
      let clump = 1,
        camo = 0;
      if (slow && l.length >= 12) {
        // herd test: nearest-kin distance against the same number of animals placed by food alone
        const q = l.length > 40 ? l.slice(0, 40) : l,
          nn = (xs: number[], ys: number[]) => {
            let s = 0;
            for (let a = 0; a < xs.length; a++) {
              let b = 1e9;
              for (let c = 0; c < xs.length; c++)
                if (c !== a) {
                  const dx = xs[a] - xs[c],
                    dy = ys[a] - ys[c],
                    d = dx * dx + dy * dy;
                  if (d < b) b = d;
                }
              s += Math.sqrt(b);
            }
            return s / xs.length;
          };
        const ex: number[] = [],
          ey: number[] = [],
          p = q[0] * NPH;
        let guard = 0;
        while (ex.length < q.length && guard++ < 4000) {
          const c = Math.floor(next(rp) * NC);
          if (this.inside[c] && next(rp) < this.foodAt(p, c, 0) * 2.5) {
            ex.push((c % N) + next(rp));
            ey.push(((c / N) | 0) + next(rp));
          }
        }
        if (ex.length === q.length)
          clump =
            nn(
              q.map(i => this.x[i]),
              q.map(i => this.y[i]),
            ) / nn(ex, ey);
        for (const i of q) {
          const c = this.cell(this.x[i], this.y[i]),
            here = this.contrast(i, c);
          let other = 0;
          for (let k = 0; k < 4; k++) {
            let z = 0;
            do z = Math.floor(next(rp) * NC);
            while (!this.inside[z] || this.biome[z] === 0);
            other += this.contrast(i, z) / 4;
          }
          con += other - here;
        }
        camo = r1(con / q.length, 1000);
        let bi = q[0],
          bd = 1e9;
        const mg = Uint8Array.from(mean);
        for (const i of q) {
          const d = geneDistance(this.genome, i * GLEN, mg, 0);
          if (d < bd) {
            bd = d;
            bi = i;
          }
        }
        S.genome = toB64(this.genome.slice(bi * GLEN, bi * GLEN + GLEN));
      }
      let sd = 0;
      {
        const mg = Uint8Array.from(mean);
        const q = Math.min(20, l.length);
        for (let k = 0; k < q; k++) sd += geneDistance(this.genome, l[k] * GLEN, mg, 0) / q;
      }
      sp.push({
        id: s,
        n: l.length,
        births: a.births,
        deaths: a.deaths,
        mean: mean.map(v => Math.round(v)),
        biome: bio,
        clump: r1(clump),
        x: r1(x / l.length, 10),
        y: r1(y / l.length, 10),
        kills: a.kills,
        killsOf: [...a.killsOf],
        calls: r1(a.calls / (a.thinks - a.heard + 1), 1000),
        answered: r1(a.answered / (a.heard + 1), 1000),
        dug: a.dug,
        night: r1(a.nightMove / (a.nightMove + a.dayMove + 0.01)),
        camo,
        meat: r1(a.meat / (a.meat + a.plant + 1e-6)),
        glideShare: r1(a.glide / (a.ticks + 1)),
        sd: r1(sd, 10000),
      });
    }
    let gr = 0,
      tr = 0,
      wa = 0,
      he = 0,
      bu = 0;
    for (let c = 0; c < NC; c++)
      if (this.inside[c]) {
        gr += this.grass[c];
        tr += this.trees[c];
        if (this.water[c] > 0.05) wa++;
        he += this.heap[c];
        if (this.burrow[c] > 0.35) bu++;
      }
    let sick = 0;
    for (let i = 0; i < this.hi; i++) if (this.alive[i] && this.inf[i]) sick++;
    const hs: [number, number][] = [];
    for (const h of this.houses.values()) if (h.n > 0) hs.push([h.id, h.n]);
    hs.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    this.recs.push({
      gen: g,
      pop: this.n,
      temp: r1(this.tempNow + this.island.temp, 1000),
      sea: r1(this.sea, 1000),
      rain: r1(this.rainNow, 1000),
      grass: Math.round(gr),
      trees: Math.round(tr),
      water: wa,
      heaps: r1(he),
      burrows: bu,
      ice: this.ice,
      sick,
      sp: sp.sort((a, b) => b.n - a.n || a.id - b.id),
      houses: hs.slice(0, 40).concat(hs.slice(40).filter(h => this.named.has(h[0]))),
    });
    this.acc.clear();
  }
  contrast(i: number, c: number) {
    const g = i * GLEN,
      B = this.biome[c];
    let dh = Math.abs(this.genome[g + G.hue] / 255 - GH[B]);
    if (dh > 0.5) dh = 1 - dh;
    return Math.min(1, dh * 1.7 * (0.4 + (0.6 * this.genome[g + G.sat]) / 255) + Math.abs(this.genome[g + G.light] / 255 - GL[B]) * 0.9);
  }

  /* ---------- inputs ---------- */
  /** Queue an input for the current tick. The log is the only way anything outside touches the world. */
  input(i: Input) {
    i.t = this.tick;
    this.log.push(i);
    this.pending.push(i);
  }
  applyDue() {
    while (this.pending.length && this.pending[0].t <= this.tick) this.apply(this.pending.shift()!);
  }
  apply(i: Input) {
    if (i.k === 'light') this.liveLight = i.v;
    else if (i.k === 'card') {
      const c = CARD_BY_ID.get(i.id);
      if (c) {
        this.ev('card', { s: i.id, x: i.x, y: i.y, sp: i.sp });
        c.apply(this, i);
        this.slopes();
        this.modsNow();
      }
    } else if (i.k === 'weather') {
      this.addMod('rain', i.rain, i.gens);
      this.addMod('temp', i.temp, i.gens);
    } else if (i.k === 'watch') {
      if (i.id === 0) this.tops = [];
      else this.watch.add(i.id);
    } else if (i.k === 'house') {
      for (let j = 0; j < this.hi; j++)
        if (this.alive[j] && this.id[j] === i.id) {
          const o = this.houses.get(this.house[j]);
          if (o) o.n--;
          const h = this.newHouse(this.house[j], i.id);
          this.house[j] = h;
          const q = this.houses.get(h)!;
          q.n = q.peak = 1;
          this.named.add(h);
          this.watch.add(i.id);
        }
    } else if (i.k === 'genome') {
      const s = this.found(fromB64(i.g), i.n, i.x, i.y);
      this.ev('arrival', { sp: s, v: i.n, s: i.label });
    } else if (i.k === 'lab') {
      const o = i.op;
      if (o.op === 'freeze') {
        this.freeze.push([o.gene, o.v, o.sp ?? 0]);
        for (let j = 0; j < this.hi; j++)
          if (this.alive[j] && (!o.sp || o.sp === this.sp[j])) {
            this.genome[j * GLEN + o.gene] = o.v;
            this.express(j);
          }
      } else if (o.op === 'removeSpecies') {
        for (let j = 0, e = this.hi; j < e; j++) if (this.alive[j] && this.sp[j] === o.sp) this.die(j, 7);
      } else if (o.op === 'climate') {
        this.labClimate = [o.temp, o.rain];
        this.modsNow();
      } else if (o.op === 'mutation') {
        this.labMut = o.v;
        this.modsNow();
      } else if (o.op === 'paint') this.paint(o.what, o.x, o.y, o.r);
    }
  }
  paint(what: string, X: number, Y: number, r: number, k = 1) {
    this.around(X, Y, r, (c, f) => {
      if (what === 'raise') this.h0[c] += 0.45 * f * k;
      else if (what === 'lower') this.h0[c] -= 0.4 * f * k;
      else if (what === 'wet') {
        this.moist[c] = Math.max(this.moist[c], f);
        if (this.gr[c] < 0.8) this.water[c] += 0.12 * f;
      } else if (what === 'dry') {
        this.moist[c] *= 1 - f;
        this.water[c] *= 1 - f;
      } else if (what === 'plant') {
        this.treeCap[c] = Math.max(this.treeCap[c], f);
        const a = 0.35 * f;
        this.trees[c] += a;
        this.grass[c] += a;
        this.ledgerIn += a * 2;
      } else if (what === 'bare') {
        this.burn(c, f);
        this.treeCap[c] *= 1 - f;
      }
      this.gr[c] = this.h0[c] + this.heap[c];
    });
    this.slopes();
  }
  burn(c: number, f: number) {
    for (const q of [this.grass, this.trees]) {
      const b = q[c] * f;
      q[c] -= b;
      this.ledgerOut += b;
    }
  }
  around(X: number, Y: number, r: number, fn: (c: number, f: number) => void) {
    const x0 = Math.max(1, Math.floor(X - r)),
      x1 = Math.min(N - 2, Math.ceil(X + r)),
      y0 = Math.max(1, Math.floor(Y - r)),
      y1 = Math.min(N - 2, Math.ceil(Y + r));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const c = y * N + x,
          d = Math.sqrt((x + 0.5 - X) * (x + 0.5 - X) + (y + 0.5 - Y) * (y + 0.5 - Y));
        if (d < r && this.inside[c]) fn(c, smooth(0, 0.55, 1 - d / r));
      }
  }

  /* ---------- views ---------- */
  frame(): ViewFrame {
    const c = new Float32Array(this.n * VF);
    let k = 0;
    for (let i = 0; i < this.hi; i++) {
      if (!this.alive[i]) continue;
      const g = i * GLEN,
        o = k * VF,
        p = i * NPH,
        q = this.genome;
      c[o + V.id] = this.id[i];
      c[o + V.x] = this.x[i];
      c[o + V.y] = this.y[i];
      c[o + V.hx] = this.hx[i];
      c[o + V.hy] = this.hy[i];
      c[o + V.sp] = this.sp[i];
      c[o + V.scale] = this.scale[i] * this.P[p + PH.size];
      c[o + V.act] = this.act[i];
      c[o + V.target] = this.target[i];
      c[o + V.speed] = this.spd[i];
      c[o + V.energy] = this.E[i] / this.P[p + PH.emax];
      c[o + V.health] = this.hp[i];
      c[o + V.age] = (this.tick - this.born[i]) / this.P[p + PH.life];
      c[o + V.hue] = q[g + G.hue] / 255;
      c[o + V.sat] = q[g + G.sat] / 255;
      c[o + V.light] = q[g + G.light] / 255;
      c[o + V.glow] = q[g + G.glow] / 255;
      c[o + V.crest] = q[g + G.crest] / 255;
      c[o + V.rest] = this.out[i * NOUT + 7] > 0.25 ? 1 : 0;
      c[o + V.glide] = this.P[p + PH.lift] - 0.5 * this.m.heavy > 0.15 && this.spd[i] > 0.05 ? 1 : 0;
      c[o + V.carry] = this.carry[i] > 0 ? 1 : 0;
      c[o + V.sick] = this.inf[i] ? 1 : 0;
      k++;
    }
    return {
      t: this.tick,
      n: k,
      c: c.subarray(0, k * VF),
      light: this.lightNow,
      temp: this.tempNow + this.island.temp,
      sea: this.sea,
      rain: this.rainNow,
      season: this.seasonNow,
      ice: this.ice ? 1 : 0,
      ash: this.ashT,
    };
  }
  land(): LandFrame {
    const b = (a: ArrayLike<number>, k: number) => {
        const u = new Uint8Array(NC);
        for (let i = 0; i < NC; i++) {
          const v = a[i] * k;
          u[i] = v > 255 ? 255 : v < 0 ? 0 : v;
        }
        return u;
      },
      snow = new Uint8Array(NC);
    for (let c = 0; c < NC; c++) snow[c] = (255 * smooth(0.2, 0.08, this.t0[c] + this.tempNow - Math.max(0, this.gr[c]) * 0.13 - 0.02)) | 0;
    return {
      t: this.tick,
      h: this.gr.slice(),
      water: this.water.slice(),
      grass: b(this.grass, 255),
      trees: b(this.trees, 255),
      moist: b(this.moist, 255),
      wear: b(this.wear, 255),
      burrow: b(this.burrow, 255),
      heap: b(this.heap, 360),
      meat: b(this.meat, 160),
      scent: b(this.scent, 127),
      hunter: b(this.hunter, 127),
      snow,
      ash: b(this.ash, 255),
    };
  }
  info(id: number): CreatureInfo | null {
    for (let i = 0; i < this.hi; i++)
      if (this.alive[i] && this.id[i] === id) {
        const senses: CreatureInfo['senses'] = [],
          save = [
            this.hid.slice(i * NH, i * NH + NH),
            this.out.slice(i * NOUT, i * NOUT + NOUT),
            this.mate[i],
            this.prey[i],
            this.seen[i],
          ] as const;
        const a = this.acc.get(this.sp[i]),
          keep = a && { ...a };
        this.think(i, senses);
        const outputs = Array.from(this.out.subarray(i * NOUT, i * NOUT + NOUT)),
          hidden = Array.from(this.hid.subarray(i * NH, i * NH + NH));
        this.hid.set(save[0], i * NH);
        this.out.set(save[1], i * NOUT);
        this.mate[i] = save[2];
        this.prey[i] = save[3];
        this.seen[i] = save[4];
        if (a && keep) Object.assign(a, keep);
        else this.acc.delete(this.sp[i]);
        return {
          id,
          sp: this.sp[i],
          house: this.house[i],
          mother: this.mum[i],
          father: this.dad[i],
          born: this.born[i],
          age: this.tick - this.born[i],
          life: this.P[i * NPH + PH.life],
          energy: this.E[i] / this.P[i * NPH + PH.emax],
          health: this.hp[i],
          kids: this.kids[i],
          kills: this.kills[i],
          walked: this.walked[i],
          biomes: this.bio[i],
          sick: this.inf[i] > 0,
          mature: this.tick - this.born[i] >= this.P[i * NPH + PH.mature],
          genome: this.genome.slice(i * GLEN, i * GLEN + GLEN),
          inputs: Array.from(this.inp.subarray(i * NIN, i * NIN + NIN)),
          outputs,
          hidden,
          senses: senses.sort((a, b) => a.d - b.d).slice(0, 12),
          x: this.x[i],
          y: this.y[i],
        };
      }
    return null;
  }
  hash(): string {
    let h = 2166136261;
    const eat = (a: ArrayBufferView) => {
      const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
      for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619);
    };
    for (const a of [
      this.x,
      this.y,
      this.E,
      this.S,
      this.hp,
      this.genome,
      this.grass,
      this.trees,
      this.water,
      this.moist,
      this.sp,
      this.id,
      this.alive,
      this.hid,
      this.heap,
      this.nutr,
    ])
      eat(a);
    for (const s of this.rs) eat(s);
    return (h >>> 0).toString(16).padStart(8, '0') + '-' + this.tick + '-' + this.n;
  }
  run(ticks: number) {
    for (let i = 0; i < ticks; i++) this.step();
  }
}
const TMP = new Float64Array(NH),
  TMO = new Float64Array(NOUT);
/** ground colour per biome: hue and lightness, the same values the view paints with */
export const GH = [0.55, 0.5, 0.12, 0.25, 0.32, 0.2, 0.09, 0.08],
  GL = [0.3, 0.45, 0.8, 0.5, 0.28, 0.32, 0.6, 0.5];
export { BIOMES };
