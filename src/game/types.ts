// Everything the player's book remembers. Plain JSON, so it can be exported, migrated and read by a curious person.
import type { Measure, Op } from '../engine/trial.ts';
export const GAME_VERSION = 3;

export type FactKind =
  | 'extinct'
  | 'split'
  | 'merge'
  | 'outbreak'
  | 'volcano'
  | 'iceStart'
  | 'iceEnd'
  | 'boom'
  | 'crash'
  | 'trait'
  | 'move'
  | 'first'
  | 'record'
  | 'house'
  | 'fate'
  | 'card'
  | 'eggs'
  | 'arrival'
  | 'seaRise'
  | 'seaFall'
  | 'overtake'
  | 'rare'
  | 'hunters'
  | 'greener'
  | 'barer'
  | 'cause'
  | 'behaviour'
  | 'quiet'
  | 'still'
  | 'founded'
  | 'climate';
/** one thing that verifiably happened. Every article hangs on one of these, and the paper may say nothing that is not in here. */
export interface Fact {
  k: FactKind;
  w: number;
  t: number;
  sp?: number;
  sp2?: number;
  g?: number;
  a?: number;
  b?: number;
  n?: number;
  x?: number;
  y?: number;
  s?: string;
  id?: number;
  house?: number;
  cause?: number;
  biome?: number;
  genome?: string;
  card?: string;
}

export interface SpArch {
  id: number;
  parent: number;
  root: number;
  born: number;
  died: number;
  day: number;
  gone?: number;
  how: string;
  name: string;
  latin: string;
  genome: string;
  first: number[];
  last: number[];
  biome: number[];
  peak: number;
  peakGen: number;
  cause?: number[];
  seen?: boolean;
  own?: string;
  days: [number, number, number[]][];
}
export interface Pop {
  g: number;
  s: [number, number][];
  t: number;
  v: number;
  r: number;
  i?: 1;
}
export interface Friend {
  id: number;
  sp: number;
  name: string;
  house: number;
  since: number;
  born: number;
  dead?: { t: number; cause: number; kids: number; x: number; y: number; age: number };
  genome: string;
}
export interface HouseRec {
  id: number;
  name: string;
  day: number;
  of: string;
  n: number;
  peak: number;
  gone?: number;
  hist: number[];
}
export interface Bet {
  day: number;
  kind: string;
  text: string;
  p?: number;
  naive: number;
  spec: any;
  hit?: boolean;
  note?: string;
}
export interface Dig {
  layer: number;
  g: string;
  part: number;
  sp: number;
  t: number;
  day: number;
  id: number;
}
export interface Bone {
  g: string;
  t: number;
  x: number;
  y: number;
  sp: number;
  size: number;
  day: number;
  taken?: number;
}
export interface Theory {
  by: string;
  text: string;
  exp: Design;
  told: string;
}
export interface Design {
  island: string;
  from: string;
  ops: Op[];
  label: string;
  control: 'same' | 'none';
  n: number;
  gens: number;
  m: Measure;
  dir: 1 | -1 | 0;
  claim: string;
  mlabel: string;
  key?: string;
}
export interface Outcome {
  a: number[];
  b: number[];
  sa: (number | null)[][];
  sb: (number | null)[][];
  d: number;
  lo: number;
  hi: number;
  es: number;
  p: number;
  verdict: 'yes' | 'opposite' | 'unclear' | 'none';
}
export interface Trial {
  id: number;
  day: number;
  design: Design;
  out: Outcome;
  law?: string;
  bad?: string;
}
export interface Law {
  key: string;
  text: string;
  card?: string;
  islands: string[];
  day: number;
  tests: number[];
  strong?: boolean;
  against?: number;
}
export interface Article {
  k: string;
  head: string;
  body: string;
  sp?: number;
  x?: number;
  y?: number;
  g?: number;
  fact?: Fact;
  by?: string;
  art?: string;
  theories?: Theory[];
  to?: string;
}
export interface Edition {
  day: number;
  no: number;
  date: string;
  title: string;
  articles: Article[];
  ads: string[];
  weather: string;
  price: string;
  motto: string;
  quote?: string;
  read?: boolean;
  stats: string;
  still?: number;
}
export interface IslandState {
  id: string;
  seed: number;
  founded: string;
  awake: boolean;
  day: number;
  last: string;
  tick: number;
  sp: SpArch[];
  pop: Pop[];
  friends: Friend[];
  houses: HouseRec[];
  bets: Bet[];
  hand: { day: number; ids: string[]; done?: string; at?: [number, number] };
  played: { day: number; id: string; t: number }[];
  bones: Bone[];
  digs: Dig[];
  dug: { day: number; n: number };
  built: { sp: number; day: number; parts: number[]; right?: boolean }[];
  layers: { day: number; d: number; ash: number; wet: number; hue: number }[];
  papers: Edition[];
  best: Record<string, number>;
  facts: Fact[];
  press: { used: Record<string, number>; feud: number; last: Record<string, number>; corr?: string };
  firsts: string[];
  dry: number;
  streak: Record<string, number>;
  hatched: number;
  nightMs?: number;
  away?: number;
}
export interface Specimen {
  id: number;
  name: string;
  latin: string;
  genome: string;
  island: string;
  day: number;
  sp: number;
  note: string;
  sent?: string;
}
export interface Settings {
  sound: number;
  music: number;
  reduced: boolean;
  tier: number;
  weather: boolean;
  big: boolean;
  tutorial: number;
  light: 'local' | 'day' | 'night';
}
export interface Save {
  v: number;
  made: string;
  islands: Record<string, IslandState>;
  here: string;
  settings: Settings;
  laws: Law[];
  trials: Trial[];
  nextTrial: number;
  marks: Record<string, { day: number; island: string; note: string }>;
  orders: { id: string; since: number; done?: number; streak?: number }[];
  museum: Specimen[];
  nextSpecimen: number;
  solved: Record<string, { day: number; best: number }>;
  opened: string[];
  tools: string[];
  cards: string[];
  intro: number;
  seenHelp: string[];
  exported?: string;
}
