// Three questions a day about tomorrow, answered with a probability. Resolved from records only.
import { G, type GenRec } from '../contracts/index.ts';
import type { Bet, Fact, IslandState } from './types.ts';
import { diet, home, Luck, num, place, TRAIT } from './words.ts';
import { houseSize } from './facts.ts';

/** what a forecaster who knows nothing but the record of such questions would say */
export function naive(kind: string, past: Bet[], prior: number): number {
  const q = past.filter(b => b.kind === kind && b.hit !== undefined),
    h = q.filter(b => b.hit).length;
  return Math.round(((h + prior * 6) / (q.length + 6)) * 100) / 100;
}
interface Maker {
  kind: string;
  prior: number;
  make: (I: IslandState, rec: GenRec, r: Luck) => { text: string; spec: any } | null;
}
const S = (I: IslandState, id: number) => I.sp.find(s => s.id === id);
const alive = (I: IslandState, rec: GenRec, min = 8) => rec.sp.filter(s => s.n >= min && S(I, s.id));
const M: Maker[] = [
  {
    kind: 'grow',
    prior: 0.45,
    make: (I, rec, r) => {
      const s = r.pick(alive(I, rec));
      return (
        s && { text: `There will be more ${S(I, s.id)!.name}s tomorrow than today. (There are ${s.n} now.)`, spec: { sp: s.id, n: s.n } }
      );
    },
  },
  {
    kind: 'extinct',
    prior: 0.3,
    make: (I, rec, r) => {
      const q = alive(I, rec, 1).filter(s => s.n < 90),
        s = q.length ? r.pick(q) : null;
      return s && { text: `The ${S(I, s.id)!.name}s will die out tonight. (${s.n} are left.)`, spec: { sp: s.id } };
    },
  },
  { kind: 'split', prior: 0.6, make: () => ({ text: 'A new species will be recognised before morning.', spec: {} }) },
  {
    kind: 'trait',
    prior: 0.5,
    make: (I, rec, r) => {
      const s = r.pick(alive(I, rec, 25));
      if (!s) return null;
      const pool = TRAIT.filter(t => {
        const v = s.mean[t.g];
        return v > 25 && v < 230;
      });
      if (!pool.length) return null;
      const t = r.pick(pool),
        up = r.chance(0.5);
      return {
        text: `The ${S(I, s.id)!.name}s will have ${up ? t.up : t.down} ${t.noun} on average tomorrow.`,
        spec: { sp: s.id, g: t.g, v: s.mean[t.g], up },
      };
    },
  },
  {
    kind: 'top',
    prior: 0.7,
    make: (I, rec) => {
      const s = rec.sp[0];
      return s && S(I, s.id) ? { text: `The ${S(I, s.id)!.name}s will still be the commonest animal tomorrow.`, spec: { sp: s.id } } : null;
    },
  },
  {
    kind: 'count',
    prior: 0.45,
    make: (I, rec) => {
      const n = rec.sp.filter(s => s.n >= 5).length;
      void I;
      return { text: `Tomorrow there will be more than ${num(n)} species with five or more animals.`, spec: { n } };
    },
  },
  {
    kind: 'meat',
    prior: 0.5,
    make: (_I, rec) => {
      const n = rec.sp.reduce((a, s) => a + (s.mean[G.diet] > 110 ? s.n : 0), 0);
      return {
        text: n
          ? `There will be more meat-eaters tomorrow than the ${n} of today.`
          : 'By tomorrow there will be meat-eaters on the island. Today there are none.',
        spec: { n },
      };
    },
  },
  { kind: 'plague', prior: 0.5, make: () => ({ text: 'An illness will reach more than eighty animals tonight.', spec: {} }) },
  {
    kind: 'crowd',
    prior: 0.5,
    make: (_I, rec) => ({ text: `The island will hold more animals tomorrow than the ${rec.pop} of today.`, spec: { n: rec.pop } }),
  },
  {
    kind: 'move',
    prior: 0.55,
    make: (I, rec, r) => {
      const s = r.pick(alive(I, rec, 20));
      if (!s) return null;
      const b = home(s.biome);
      return { text: `Tomorrow most ${S(I, s.id)!.name}s will still live in ${place(b)}.`, spec: { sp: s.id, b } };
    },
  },
  {
    kind: 'house',
    prior: 0.6,
    make: (I, _rec, r) => {
      const h = I.houses.filter(q => q.gone === undefined && q.n > 0);
      if (!h.length) return null;
      const q = r.pick(h);
      return { text: `The house of ${q.name} will still have living members tomorrow. (Today: ${num(q.n)}.)`, spec: { house: q.id } };
    },
  },
  {
    kind: 'duel',
    prior: 0.5,
    make: (I, rec, r) => {
      const a = r.shuffle(alive(I, rec, 12));
      if (a.length < 2) return null;
      return {
        text: `Tomorrow there will be more ${S(I, a[0].id)!.name}s than ${S(I, a[1].id)!.name}s. (Now ${a[0].n} against ${a[1].n}.)`,
        spec: { a: a[0].id, b: a[1].id },
      };
    },
  },
  {
    kind: 'green',
    prior: 0.5,
    make: (_I, rec) => ({ text: 'The island will be greener tomorrow than it is today.', spec: { v: rec.grass + rec.trees } }),
  },
  {
    kind: 'hungry',
    prior: 0.6,
    make: (I, rec) => {
      const top = topCause(rec);
      void I;
      return { text: `Tomorrow’s commonest cause of death will be ${CW[top]}, as it is today.`, spec: { c: top } };
    },
  },
];
const CW = ['hunger', 'old age', 'hunters', 'disease', 'cold', 'heat', 'drowning', 'disaster'],
  topCause = (rec: GenRec) => {
    const c = new Array(8).fill(0);
    for (const s of rec.sp)
      s.deaths.forEach((d, i) => {
        c[i] += d;
      });
    let k = 0;
    c.forEach((v, i) => {
      if (v > c[k]) k = i;
    });
    return k;
  };
export function newBets(I: IslandState, rec: GenRec, day: number): Bet[] {
  const r = new Luck(I.seed, day, 'bets'),
    yes = new Set(I.bets.filter(b => b.day === day - 1).map(b => b.kind)),
    out: Bet[] = [];
  for (const m of r
    .shuffle(M)
    .sort(
      (a, b) => (yes.has(a.kind) ? 1 : 0) - (yes.has(b.kind) ? 1 : 0) || (b.kind === 'house' ? 0.1 : 0) - (a.kind === 'house' ? 0.1 : 0),
    )) {
    if (out.length === 3) break;
    const q = m.make(I, rec, r);
    if (q) out.push({ day, kind: m.kind, text: q.text, naive: naive(m.kind, I.bets, m.prior), spec: q.spec });
  }
  return out;
}
export function resolve(
  b: Bet,
  I: IslandState,
  first: GenRec,
  rec: GenRec,
  facts: Fact[],
  houses: { id: number; parent: number; n: number }[],
  evs: { k: string; w?: number; sp?: number }[],
): void {
  const s = rec.sp.find(q => q.id === b.spec.sp),
    nm = (id: number) => S(I, id)?.name + 's',
    q = b.spec;
  void first;
  void facts;
  switch (b.kind) {
    case 'grow':
      b.hit = (s?.n ?? 0) > q.n;
      b.note = `There are ${s?.n ?? 0} now; there were ${q.n}.`;
      break;
    case 'extinct':
      b.hit = !s;
      b.note = s ? `${s.n} are still alive.` : 'They are gone.';
      break;
    case 'split':
      b.hit = evs.some(e => e.k === 'split');
      b.note = b.hit ? `It happened ${evs.filter(e => e.k === 'split').length === 1 ? 'once' : 'more than once'}.` : 'None appeared.';
      break;
    case 'trait': {
      const t = TRAIT.find(x => x.g === q.g)!;
      if (!s) {
        b.hit = false;
        b.note = 'They did not live to see the morning.';
        break;
      }
      const d = s.mean[q.g] - q.v;
      b.hit = q.up ? d > 0 : d < 0;
      b.note = `${t.noun[0].toUpperCase() + t.noun.slice(1)} went from ${Math.round(q.v / 2.55)} to ${Math.round(s.mean[q.g] / 2.55)}.`;
      break;
    }
    case 'top':
      b.hit = rec.sp[0]?.id === q.sp;
      b.note = rec.sp[0] ? `The commonest are the ${nm(rec.sp[0].id)}.` : '';
      break;
    case 'count': {
      const n = rec.sp.filter(x => x.n >= 5).length;
      b.hit = n > q.n;
      b.note = `There are ${num(n)}.`;
      break;
    }
    case 'meat': {
      const n = rec.sp.reduce((a, x) => a + (x.mean[G.diet] > 110 ? x.n : 0), 0);
      b.hit = n > q.n;
      b.note = `There are ${n}.`;
      break;
    }
    case 'plague': {
      const m = evs.filter(e => e.k === 'outbreakEnd').reduce((a, e) => Math.max(a, e.w ?? 0), 0);
      b.hit = m > 80;
      b.note = m ? `The largest reached ${m} animals.` : 'There was no epidemic to speak of.';
      break;
    }
    case 'crowd':
      b.hit = rec.pop > q.n;
      b.note = `There are ${rec.pop}.`;
      break;
    case 'move':
      b.hit = !!s && home(s.biome) === q.b;
      b.note = s ? `Most live in ${place(home(s.biome))}.` : 'They are gone.';
      break;
    case 'house': {
      const n = houseSize({ houses }, q.house);
      b.hit = n > 0;
      b.note = n ? `It counts ${num(n)}.` : 'The name has died out.';
      break;
    }
    case 'duel': {
      const a = rec.sp.find(x => x.id === q.a)?.n ?? 0,
        c = rec.sp.find(x => x.id === q.b)?.n ?? 0;
      b.hit = a > c;
      b.note = `It is ${a} against ${c}.`;
      break;
    }
    case 'green':
      b.hit = rec.grass + rec.trees > q.v;
      b.note = b.hit ? 'It is.' : 'It is not.';
      break;
    case 'hungry': {
      const k = topCause(rec);
      b.hit = k === q.c;
      b.note = `It was ${CW[k]}.`;
      break;
    }
  }
}
export function scores(bets: Bet[]): { n: number; you: number; naive: number; curve: { p: number; hit: number; n: number }[] } {
  const q = bets.filter(b => b.p !== undefined && b.hit !== undefined),
    br = (f: (b: Bet) => number) => (q.length ? q.reduce((a, b) => a + (f(b) - (b.hit ? 1 : 0)) ** 2, 0) / q.length : 0),
    curve = [0, 1, 2, 3, 4].map(k => {
      const c = q.filter(b => Math.min(4, Math.floor(b.p! * 5)) === k);
      return {
        p: c.length ? c.reduce((a, b) => a + b.p!, 0) / c.length : (k + 0.5) / 5,
        hit: c.length ? c.filter(b => b.hit).length / c.length : 0,
        n: c.length,
      };
    });
  return { n: q.length, you: br(b => b.p!), naive: br(b => b.naive), curve };
}
void diet;
