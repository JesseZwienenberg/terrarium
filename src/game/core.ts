// The rules of the book: what happens to a player's records when a night is over. No screen, no store, no clock of its own.
import { G, GEN_TICKS, type GenRec, type Species } from '../contracts/index.ts';
import type { NightResult } from '../engine/night.ts';
import { CARDS, CARD_BY_ID } from '../sim/cards.ts';
import { ISLANDS, islandById } from '../sim/islands.ts';
import { newBets, resolve } from './bets.ts';
import { edition } from './courier.ts';
import { houseSize, nightFacts } from './facts.ts';
import { newMarks, type Mark, type Seen } from './marks.ts';
import { ORDERS, type Order } from './orders.ts';
import {
  GAME_VERSION,
  type Design,
  type Edition,
  type Fact,
  type Friend,
  type IslandState,
  type Law,
  type Outcome,
  type Save,
  type SpArch,
  type Trial,
} from './types.ts';
import { firstName, home, houseName, latin, Luck, speciesName } from './words.ts';

export const START_CARDS = ['warm', 'cold', 'drought', 'rains', 'fire', 'blight', 'manure', 'fever', 'pox', 'clean', 'raft', 'ashcloud'];
export const newSave = (now: Date): Save => ({
  v: GAME_VERSION,
  made: dayKey(now),
  islands: {},
  here: 'firstholm',
  settings: { sound: 0.7, music: 0.35, reduced: false, tier: -1, weather: false, big: false, tutorial: 0, light: 'local' },
  laws: [],
  trials: [],
  nextTrial: 1,
  marks: {},
  orders: [],
  museum: [],
  nextSpecimen: 1,
  solved: {},
  opened: ['firstholm'],
  tools: ['scent'],
  cards: START_CARDS.slice(),
  intro: 0,
  seenHelp: [],
});
/** the day turns at six in the morning, local time */
export const dayKey = (d: Date) => {
  const q = new Date(d.getTime() - 6 * 3600e3);
  return `${q.getFullYear()}-${String(q.getMonth() + 1).padStart(2, '0')}-${String(q.getDate()).padStart(2, '0')}`;
};
export const daysBetween = (a: string, b: string) =>
  Math.round(
    (Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8))) / 864e5,
  );
export const MAX_NIGHTS = 3;
export const nightsDue = (I: IslandState, now: Date) => {
  const d = daysBetween(I.last, dayKey(now));
  return d <= 0 ? { nights: 0, away: 0 } : { nights: Math.min(MAX_NIGHTS, d), away: d };
};
export function newIsland(id: string, seed: number, now: Date): IslandState {
  return {
    id,
    seed,
    founded: dayKey(now),
    awake: true,
    day: 0,
    last: dayKey(now),
    tick: 0,
    sp: [],
    pop: [],
    friends: [],
    houses: [],
    bets: [],
    hand: { day: 0, ids: [] },
    played: [],
    bones: [],
    digs: [],
    dug: { day: 0, n: 0 },
    built: [],
    layers: [],
    papers: [],
    best: {},
    facts: [],
    press: { used: {}, feud: 0, last: {} },
    firsts: [],
    dry: 0,
    streak: {},
    hatched: 0,
  };
}

function rootOf(I: IslandState, id: number) {
  let s = I.sp.find(q => q.id === id);
  for (let k = 0; s && s.parent && k < 99; k++) {
    const p = I.sp.find(q => q.id === s!.parent);
    if (!p) break;
    s = p;
  }
  return s?.id ?? id;
}
/** species get their entry and their name the first time they are seen with enough members to matter */
export function register(I: IslandState, list: Species[], day: number, min = 12): void {
  const taken = new Set(I.sp.map(s => s.name));
  for (const s of list) {
    let a = I.sp.find(q => q.id === s.id);
    if (!a) {
      if (s.peak < min) continue;
      const name = speciesName({ id: s.id, first: s.first, biome: s.biome }, I.seed, taken);
      taken.add(name);
      a = {
        id: s.id,
        parent: s.parent,
        root: s.id,
        born: s.born,
        died: s.died,
        day,
        how: s.how ?? 'split',
        name,
        latin: '',
        genome: s.genome,
        first: s.first.map(Math.round),
        last: s.mean.map(Math.round),
        biome: s.biome,
        peak: s.peak,
        peakGen: s.peakGen,
        days: [],
      };
      I.sp.push(a);
      a.root = rootOf(I, s.id);
      a.latin = latin({ id: s.id, first: s.first }, a.root, I.seed);
    }
    a.genome = s.genome;
    a.last = s.mean.map(Math.round);
    a.biome = s.biome;
    a.peak = Math.max(a.peak, s.peak);
    a.peakGen = s.peakGen;
    a.cause = s.cause;
    a.died = s.died;
    if (s.died >= 0 && a.gone === undefined) a.gone = day;
  }
}
export interface Morning {
  paper: Edition;
  marks: { m: Mark; note: string }[];
  orders: Order[];
  facts: Fact[];
  bets: IslandState['bets'];
}
/** Everything a finished night changes in the book. */
export function absorb(S: Save, I: IslandState, R: NightResult, now: Date, o: { still?: number; from: string }): Morning {
  const day = ++I.day,
    last = R.recs[R.recs.length - 1],
    prevRec = R.recs[0];
  register(I, R.species, day);
  I.tick = R.to;
  I.best ??= {};
  const facts = nightFacts(R, I);
  for (const t of R.tops) I.best[t.k] = Math.max(I.best[t.k] ?? 0, t.v);
  for (const f of facts)
    if (f.k === 'fate') {
      const q = I.friends.find(x => x.id === f.id);
      if (q && !q.dead) q.dead = { t: f.t, cause: f.cause ?? 0, kids: f.n ?? 0, x: f.x ?? 32, y: f.y ?? 32, age: f.a ?? 0 };
    }
  for (const h of I.houses) {
    if (h.gone !== undefined) continue;
    h.n = houseSize(R, h.id);
    h.peak = Math.max(h.peak, h.n, ...R.recs.map(r => r.houses.find(x => x[0] === h.id)?.[1] ?? 0));
    h.hist.push(h.n);
    if (!h.n) h.gone = day;
  }
  for (const r of R.recs)
    if (r.gen % 10 === 0 && (!I.pop.length || r.gen > I.pop[I.pop.length - 1].g))
      I.pop.push({
        g: r.gen,
        s: r.sp.filter(s => s.n >= 5).map(s => [s.id, s.n]),
        t: Math.round(r.temp * 100),
        v: r.grass + r.trees,
        r: Math.round(r.rain * 100),
        ...(r.ice ? { i: 1 as const } : {}),
      });
  for (const s of last.sp) {
    const a = I.sp.find(q => q.id === s.id);
    if (a) a.days.push([day, s.n, s.mean.slice(0, G.sig0)]);
  }
  // the ground keeps a layer of every day, and a few of its dead
  {
    const ash = facts.some(f => f.k === 'volcano') ? 1 : 0,
      rain = R.recs.reduce((a, r) => a + r.rain, 0) / R.recs.length,
      r = new Luck(I.seed, day, 'layer');
    I.layers.push({
      day,
      d: Math.round((0.6 + rain * 0.8 + ash * 0.9 + r.f() * 0.5) * 100) / 100,
      ash,
      wet: Math.round(rain * 100) / 100,
      hue: Math.round(r.f() * 100) / 100,
    });
    const b = R.bones.slice().sort((a, b) => b.size - a.size),
      n = Math.min(b.length, 5);
    for (let k = 0; k < n; k++) I.bones.push({ ...b[r.int(b.length)], day });
  }
  const mornings = I.bets.filter(b => b.day === day - 1);
  for (const b of mornings) resolve(b, I, prevRec, last, facts, R.houses, R.evs);
  I.facts.push(
    ...facts
      .filter(f => f.w >= 4)
      .slice(0, 12)
      .map(f => ({ ...f, genome: undefined })),
  );
  I.nightMs = undefined;
  const fresh = facts.filter(f => f.w >= 3.4).length;
  I.dry = fresh < 2 ? I.dry + 1 : 0;
  I.hatched = R.eggs;
  const seen: Seen = { R, I, S, facts, last },
    marks = newMarks(seen).slice(0, 2);
  for (const x of marks) S.marks[x.m.id] = { day, island: I.id, note: x.note };
  const orders = checkOrders(S, seen);
  offerOrders(S, day);
  const paper = edition({ S, I, facts, recs: R.recs, date: now, still: o.still, from: o.from, tick: R.to });
  if (marks.length)
    paper.articles.push({
      k: 'marks',
      head: marks.length === 1 ? 'A milestone' : 'Milestones',
      body: marks
        .slice(0, 4)
        .map(x => `“${x.m.name}”: ${x.m.how.charAt(0).toLowerCase() + x.m.how.slice(1).replace(/\.$/, '')} (${x.note}).`)
        .join(' ')
        .replace(/(^|\. )”?([a-z])/g, (q: string) => q),
    });
  I.papers.push(paper);
  if (I.papers.length > 400) I.papers.splice(0, I.papers.length - 400);
  I.bets.push(...newBets(I, last, day));
  deal(S, I);
  return { paper, marks, orders, facts, bets: mornings };
}
/** three cards from different families, rested ones first */
export function deal(S: Save, I: IslandState): void {
  const r = new Luck(I.seed, I.day, 'cards'),
    ago = (id: string) => {
      const p = I.played.filter(q => q.id === id).pop();
      return p ? I.day - p.day : 99;
    },
    seen = I.hand.ids,
    pool = r
      .shuffle(S.cards.filter(id => CARD_BY_ID.has(id)))
      .sort((a, b) => (seen.includes(a) ? 1 : 0) - (seen.includes(b) ? 1 : 0) || (ago(a) < 6 ? 1 : 0) - (ago(b) < 6 ? 1 : 0)),
    ids: string[] = [],
    fam = new Set<string>();
  for (const id of pool) {
    const f = CARD_BY_ID.get(id)!.family;
    if (ids.length < 3 && !fam.has(f)) {
      ids.push(id);
      fam.add(f);
    }
  }
  I.hand = { day: I.day, ids };
}
export function offerOrders(S: Save, day: number) {
  const open = S.orders.filter(o => o.done === undefined).length;
  for (const o of ORDERS) {
    if (S.orders.filter(q => q.done === undefined).length >= Math.max(3, open)) break;
    if (S.orders.some(q => q.id === o.id) || (o.after ?? []).some(a => !S.orders.some(q => q.id === a && q.done !== undefined))) continue;
    S.orders.push({ id: o.id, since: day });
  }
}
export function reward(S: Save, o: Order) {
  for (const c of o.gives.cards ?? []) if (!S.cards.includes(c)) S.cards.push(c);
  if (o.gives.tool && !S.tools.includes(o.gives.tool)) S.tools.push(o.gives.tool);
  if (o.gives.island && !S.opened.includes(o.gives.island)) S.opened.push(o.gives.island);
}
export function checkOrders(S: Save, q: Seen | null): Order[] {
  const out: Order[] = [];
  for (const s of S.orders) {
    if (s.done !== undefined) continue;
    const o = ORDERS.find(x => x.id === s.id);
    if (!o) continue;
    let ok = false;
    if (o.lab) ok = o.lab(S);
    else if (q) {
      s.streak = o.test(q) ? (s.streak ?? 0) + 1 : 0;
      ok = s.streak >= o.days;
    }
    if (ok) {
      s.done = Math.max(...Object.values(S.islands).map(i => i.day), 0);
      reward(S, o);
      out.push(o);
    }
  }
  if (out.length) offerOrders(S, out.length ? S.orders[S.orders.length - 1].since : 0);
  return out;
}

/* ---------- friends and houses ---------- */
export function befriend(I: IslandState, c: { id: number; sp: number; born: number; genome: string }, house: number, name: string): Friend {
  const f: Friend = { id: c.id, sp: c.sp, name, house, since: I.day, born: c.born, genome: c.genome };
  I.friends.push(f);
  if (!I.houses.some(h => h.id === house))
    I.houses.push({ id: house, name: houseName(house, I.seed), day: I.day, of: name, n: 1, peak: 1, hist: [] });
  return f;
}
export const suggestName = (id: number, seed: number) => firstName(id, seed);

/* ---------- laws ---------- */
/** A clear result about a general cause becomes a law. The same law on another island makes it stronger; a clear opposite counts against it. */
export function lawOf(
  d: Design,
  o: Outcome,
  name: (sp: number) => string,
  dietOf: (sp: number) => string,
): { key: string; text: string } | null {
  if (o.verdict !== 'yes' && o.verdict !== 'opposite') return null;
  if (d.control !== 'same' || d.n < 5) return null;
  const op = d.ops[0];
  if (!op || d.ops.length > 1) return null;
  const up = o.d > 0;
  const who = d.m.sp ? dietOf(d.m.sp) + 's' : '',
    cause =
      op.k === 'card'
        ? 'c:' + op.id
        : op.k === 'genome'
          ? 'add'
          : op.op.op === 'removeSpecies'
            ? 'no-' + dietOf(op.op.sp)
            : op.op.op === 'climate'
              ? op.op.temp
                ? op.op.temp > 0
                  ? 'warm'
                  : 'cold'
                : op.op.rain > 0
                  ? 'wet'
                  : 'dry'
              : op.op.op === 'freeze'
                ? 'fz' + op.op.gene
                : op.op.op + (op.op.op === 'mutation' ? (op.op.v < 1 ? '0' : '+') : '');
  const effect = d.m.what + (d.m.gene ?? '') + (d.m.biome ?? '') + (d.m.cause ?? '');
  void name;
  return { key: `${cause}>${effect}:${who}:${up ? '+' : '-'}`, text: '' };
}
export function addLaw(
  S: Save,
  I: IslandState,
  t: Trial,
  text: string,
  key: string,
  day: number,
): { law: Law; fresh: boolean; stronger: boolean } {
  const opp = key.endsWith('+') ? key.slice(0, -1) + '-' : key.slice(0, -1) + '+',
    against = S.laws.find(l => l.key === opp);
  if (against) against.against = (against.against ?? 0) + 1;
  let l = S.laws.find(x => x.key === key),
    fresh = false,
    stronger = false;
  if (!l) {
    l = {
      key,
      text,
      islands: [I.id],
      day,
      tests: [t.id],
      card: t.design.ops[0]?.k === 'card' ? (t.design.ops[0] as { id: string }).id : undefined,
    };
    S.laws.push(l);
    fresh = true;
  } else {
    l.tests.push(t.id);
    if (!l.islands.includes(I.id)) {
      l.islands.push(I.id);
      l.strong = true;
      stronger = true;
    }
  }
  t.law = key;
  // every law hands the player something: first instruments, then cards
  if (fresh) {
    const n = S.laws.length,
      tool: Record<number, string> = { 1: 'hunter', 2: 'pressure', 4: 'flow', 6: 'brain' };
    if (tool[n] && !S.tools.includes(tool[n])) S.tools.push(tool[n]);
    else {
      const rest = CARDS.filter(c => !S.cards.includes(c.id));
      if (rest.length) S.cards.push(rest[(n * 7) % rest.length].id);
    }
  }
  return { law: l, fresh, stronger };
}
/** old books keep working: every version step is one small function */
export const STEPS: Record<number, (s: any) => void> = {
  1: s => {
    s.settings ??= {};
    s.settings.light ??= 'local';
    s.solved ??= {};
    for (const i of Object.values<any>(s.islands ?? {})) {
      i.layers ??= [];
      i.built ??= [];
    }
  },
  2: s => {
    s.seenHelp ??= [];
    s.opened ??= Object.keys(s.islands ?? {});
    s.tools ??= ['scent'];
    for (const i of Object.values<any>(s.islands ?? {})) {
      i.streak ??= {};
      i.hatched ??= 0;
      i.press ??= { used: {}, feud: 0, last: {} };
    }
  },
};
export function migrate(s: any): Save {
  if (!s || typeof s !== 'object' || typeof s.v !== 'number') throw new Error('This is not a Terrarium book.');
  if (s.v > GAME_VERSION) throw new Error('This book was written by a newer version of the game.');
  while (s.v < GAME_VERSION) {
    STEPS[s.v]?.(s);
    s.v++;
  }
  const base = newSave(new Date());
  return { ...base, ...s, settings: { ...base.settings, ...s.settings } };
}
export const islandName = (id: string) => islandById(id).name;
export const islandList = ISLANDS;
export const speciesOf = (I: IslandState, id: number): SpArch | undefined => I.sp.find(s => s.id === id);
void home;
void GEN_TICKS;
export type { GenRec };
