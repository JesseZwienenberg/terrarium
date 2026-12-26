// Shared types and constants. No logic that depends on DOM, Three.js or time.

/* ---------- genome ---------- */
export const GENES = [
  'size',
  'elong',
  'neck',
  'legs',
  'legLen',
  'tail',
  'jaws',
  'armour',
  'spines',
  'fur',
  'eyes',
  'ears',
  'web',
  'glide',
  'hue',
  'sat',
  'light',
  'pattern',
  'patScale',
  'patContrast',
  'hue2',
  'crest',
  'glowHue',
  'glow',
  'callPitch',
  'callRhythm',
  'voice',
  'diet',
  'clutch',
  'care',
  'maturity',
  'longevity',
  'tempPref',
  'nocturnal',
  'prefHue',
  'prefCrest',
  'prefGlow',
  'choosy',
  'nose',
  'snout',
  'sig0',
  'sig1',
  'sig2',
  'sig3',
  'sig4',
  'sig5',
  'sig6',
  'sig7',
] as const;
export type GeneName = (typeof GENES)[number];
export const NG = GENES.length;
export const G = Object.fromEntries(GENES.map((g, i) => [g, i])) as Record<GeneName, number>;
export const SIG = G.sig0,
  NSIG = 8;

/** Plain-English names for genes the player can see and reason about. */
export const GENE_LABEL: Partial<Record<GeneName, string>> = {
  size: 'body size',
  elong: 'body length',
  neck: 'neck length',
  legs: 'number of legs',
  legLen: 'leg length',
  tail: 'tail',
  jaws: 'jaws',
  armour: 'armour',
  spines: 'spines',
  fur: 'fur',
  eyes: 'eyes',
  ears: 'ears',
  web: 'webbed feet',
  glide: 'gliding skin',
  crest: 'crest',
  glow: 'glow',
  voice: 'voice',
  callPitch: 'call pitch',
  diet: 'taste for meat',
  clutch: 'litter size',
  care: 'care per child',
  maturity: 'age at maturity',
  longevity: 'lifespan',
  tempPref: 'liking for warmth',
  nocturnal: 'night activity',
  choosy: 'choosiness',
  nose: 'sense of smell',
  light: 'paleness',
  patContrast: 'pattern contrast',
};

/* ---------- brain ---------- */
export const NIN = 24,
  NH = 8,
  NOUT = 8;
export const IN_NAMES = [
  'energy',
  'food here',
  'food ahead',
  'food to the side',
  'kin to the side',
  'kin ahead',
  'kin nearby',
  'stranger to the side',
  'stranger near',
  'big animal to the side',
  'big animal ahead',
  'big animal near',
  'small animal to the side',
  'small animal ahead',
  'small animal near',
  'temperature',
  'light',
  'water ahead',
  'call to the side',
  'call loudness',
  'scent to the side',
  'hunter scent',
  'health',
  'readiness to mate',
] as const;
export const OUT_NAMES = ['turn', 'speed', 'bite', 'mate', 'call', 'dig', 'carry', 'rest'] as const;
/** weights: in->hidden, hidden->hidden, hidden->out, in->out (direct), biases */
export const NW = NIN * NH + NH * NH + NH * NOUT + NIN * NOUT + NH + NOUT;
/** one genome is NG trait bytes followed by NW weight bytes (stored as weight + 128) */
export const GLEN = NG + NW;
export type Genome = Uint8Array;

/* ---------- world geometry ---------- */
export const N = 64,
  NC = N * N,
  R = 30,
  MID = 32;
export const GEN_TICKS = 300,
  NIGHT_GENS = 200,
  NIGHT_TICKS = GEN_TICKS * NIGHT_GENS;
export const DAY_TICKS = 60;
export const MAXN = 720;

export const BIOMES = ['sea', 'shallows', 'beach', 'meadow', 'forest', 'marsh', 'dry land', 'mountain'] as const;
export const NB = BIOMES.length;

export const ACT = { idle: 0, walk: 1, eat: 2, attack: 3, mate: 4, call: 5, dig: 6, rest: 7, carry: 8, hurt: 9 } as const;
export const CAUSES = ['hunger', 'old age', 'hunters', 'disease', 'cold', 'heat', 'drowning', 'catastrophe'] as const;
export const NCAUSE = CAUSES.length;

/* ---------- inputs: seed + this log = the whole world ---------- */
export type Input =
  | { t: number; k: 'card'; id: string; x?: number; y?: number; sp?: number }
  | { t: number; k: 'light'; v: number }
  | { t: number; k: 'weather'; rain: number; temp: number; gens: number }
  | { t: number; k: 'house'; id: number }
  | { t: number; k: 'watch'; id: number }
  | { t: number; k: 'genome'; g: string; n: number; x?: number; y?: number; label?: string }
  | { t: number; k: 'lab'; op: LabOp };

export type LabOp =
  | { op: 'freeze'; gene: number; v: number; sp?: number }
  | { op: 'removeSpecies'; sp: number }
  | { op: 'climate'; temp: number; rain: number }
  | { op: 'paint'; what: 'raise' | 'lower' | 'wet' | 'dry' | 'plant' | 'bare'; x: number; y: number; r: number }
  | { op: 'mutation'; v: number };

/* ---------- species, events, records ---------- */
export interface Species {
  id: number;
  parent: number;
  born: number;
  died: number;
  peak: number;
  peakGen: number;
  n: number;
  genome: string; // base64 of the medoid member's genome, refreshed while alive
  first: number[]; // mean traits (0..255) when it was recognised
  mean: number[]; // latest mean traits
  biome: number[]; // latest share of members per biome
  cause?: number[]; // deaths by cause over its life
  how?: 'founder' | 'split' | 'arrival' | 'eggs';
}

export type EvKind =
  | 'split'
  | 'extinct'
  | 'merge'
  | 'outbreak'
  | 'outbreakEnd'
  | 'volcano'
  | 'iceStart'
  | 'iceEnd'
  | 'flood'
  | 'seaRise'
  | 'seaFall'
  | 'eggs'
  | 'card'
  | 'record'
  | 'fate'
  | 'last'
  | 'arrival'
  | 'catastrophe'
  | 'fossil';
export interface Ev {
  t: number;
  k: EvKind;
  sp?: number;
  sp2?: number;
  id?: number;
  x?: number;
  y?: number;
  v?: number;
  w?: number;
  s?: string;
  house?: number;
}

export interface SpStat {
  id: number;
  n: number;
  births: number;
  deaths: number[];
  mean: number[];
  biome: number[];
  clump: number;
  x: number;
  y: number;
  kills: number;
  killsOf: [number, number][];
  calls: number;
  answered: number;
  dug: number;
  night: number;
  camo: number;
  meat: number;
  glideShare: number;
  sd: number;
}
export interface GenRec {
  gen: number;
  pop: number;
  temp: number;
  sea: number;
  rain: number;
  grass: number;
  trees: number;
  water: number;
  heaps: number;
  burrows: number;
  ice: boolean;
  sick: number;
  sp: SpStat[];
  houses: [number, number][];
}

/* ---------- view data ---------- */
/** A per-creature record in a view frame. Stride VF floats. */
export const VF = 22;
export const V = {
  id: 0,
  x: 1,
  y: 2,
  hx: 3,
  hy: 4,
  sp: 5,
  scale: 6,
  act: 7,
  target: 8,
  speed: 9,
  energy: 10,
  health: 11,
  age: 12,
  hue: 13,
  sat: 14,
  light: 15,
  glow: 16,
  crest: 17,
  rest: 18,
  glide: 19,
  carry: 20,
  sick: 21,
} as const;

export interface ViewFrame {
  t: number;
  n: number;
  c: Float32Array; // creatures, n * VF
  light: number;
  temp: number;
  sea: number;
  rain: number;
  season: number;
  ice: number;
  ash: number;
}
/** Quantised land state, sent less often than creatures. */
export interface LandFrame {
  t: number;
  h: Float32Array;
  water: Float32Array;
  grass: Uint8Array;
  trees: Uint8Array;
  moist: Uint8Array;
  wear: Uint8Array;
  burrow: Uint8Array;
  heap: Uint8Array;
  meat: Uint8Array;
  scent: Uint8Array;
  hunter: Uint8Array;
  snow: Uint8Array;
  ash: Uint8Array;
}
export interface Portrait {
  id: number;
  genome: Uint8Array;
}

export interface CreatureInfo {
  id: number;
  sp: number;
  house: number;
  mother: number;
  father: number;
  born: number;
  age: number;
  life: number;
  energy: number;
  health: number;
  kids: number;
  kills: number;
  walked: number;
  biomes: number;
  sick: boolean;
  mature: boolean;
  genome: Uint8Array;
  inputs: number[];
  outputs: number[];
  hidden: number[];
  senses: { id: number; how: 'sees' | 'hears'; d: number }[];
  x: number;
  y: number;
}

export interface IslandDef {
  id: string;
  name: string;
  blurb: string;
  temp: number;
  rain: number;
  season: number;
  /** mountains: x, y, radius, height (all in grid units; height in world units) */
  peaks: [number, number, number, number][];
  /** lakes and bays: x, y, radius x, radius y, depth */
  bays: [number, number, number, number, number][];
  rivers: [number, number][][];
  ridges: [number, number, number, number, number][]; // x1 y1 x2 y2 height
  base: number;
  rough: number;
  forest: number;
  founders: string[];
  /** how fast everything grows here; 1 when left out */
  lush?: number;
}
