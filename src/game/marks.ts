// Milestones: found by measuring, never by a switch in the code. Each test looks only at a night's records.
import { G, type GenRec, type SpStat } from '../contracts/index.ts';
import type { NightResult } from '../engine/night.ts';
import type { Fact, IslandState, Save } from './types.ts';
import { diet, home } from './words.ts';
import { legCount } from '../sim/body.ts';
export interface Seen {
  R: NightResult;
  I: IslandState;
  S: Save;
  facts: Fact[];
  last: GenRec;
}
export interface Mark {
  id: string;
  name: string;
  how: string;
  secret?: boolean;
  test: (q: Seen) => string | null;
}
const nm = (q: Seen, id: number) => (q.I.sp.find(s => s.id === id)?.name ?? 'stranger') + 's';
/** true for some species over at least `k` of the night's generations, with enough animals to mean something */
const held = (q: Seen, f: (s: SpStat, r: GenRec) => boolean, k = 30, min = 15): number => {
  const c = new Map<number, number>();
  for (const r of q.R.recs)
    for (const s of r.sp)
      if (s.n >= min && f(s, r)) {
        const v = (c.get(s.id) ?? 0) + 1;
        c.set(s.id, v);
        if (v >= k && q.I.sp.some(x => x.id === s.id)) return s.id;
      }
  return 0;
};
const sp = (test: (s: SpStat, r: GenRec) => boolean, k?: number, min?: number) => (q: Seen) => {
  const id = held(q, test, k, min);
  return id ? nm(q, id) : null;
};
const founderSp = (q: Seen) => {
  const s = q.R.species.find(x => x.died < 0 && x.how !== 'arrival');
  return s;
};
void founderSp;
export const MARKS: Mark[] = [
  {
    id: 'split',
    name: 'A parting of ways',
    how: 'A species splits in two.',
    test: q => {
      const f = q.facts.find(f => f.k === 'split');
      return f ? nm(q, f.sp!) : null;
    },
  },
  {
    id: 'gone',
    name: 'The first farewell',
    how: 'A species dies out.',
    test: q => {
      const f = q.facts.find(f => f.k === 'extinct');
      return f ? nm(q, f.sp!) : null;
    },
  },
  {
    id: 'hunter',
    name: 'First blood',
    how: 'A species that kills for a living: more than half its food is meat, and it makes kills.',
    test: sp((s, r) => s.meat > 0.5 && s.kills > s.n * 0.2 && r.pop > 0, 20),
  },
  {
    id: 'turned',
    name: 'The peaceful turn',
    how: 'A line of plant-eaters turns to meat, without anyone from outside.',
    test: q => {
      for (const s of q.last.sp) {
        const a = q.I.sp.find(x => x.id === s.id);
        if (a && s.n >= 15 && s.meat > 0.5 && (q.I.sp.find(x => x.id === a.root)?.first[G.diet] ?? 255) < 90) return nm(q, s.id);
      }
      return null;
    },
  },
  {
    id: 'herd',
    name: 'Together',
    how: 'A herd: animals stand closer to their own than their food explains.',
    test: sp(s => s.clump > 0 && s.clump < 0.6, 60, 25),
  },
  {
    id: 'camo',
    name: 'Now you see it',
    how: 'Camouflage: a species matches its own ground better than the rest of the island, night after night.',
    test: sp(s => s.camo > 0.07, 100, 20),
  },
  { id: 'glow', name: 'A light of their own', how: 'A glowing species.', test: sp(s => s.mean[G.glow] > 128, 40) },
  { id: 'night', name: 'After dark', how: 'A species that does most of its walking at night.', test: sp(s => s.night > 0.62, 40) },
  {
    id: 'builder',
    name: 'The first builder',
    how: 'Heaps of earth and wood that no weather made.',
    test: q => (q.R.recs.filter(r => r.heaps > 30).length > 60 ? 'the island' : null),
  },
  {
    id: 'answer',
    name: 'A call, and an answer',
    how: 'Calls that others answer much more often than they call unprompted.',
    test: sp(s => s.answered > 0.25 && s.answered > s.calls * 1.6, 25, 20),
  },
  { id: 'neck', name: 'Head and shoulders', how: 'A long-necked species.', test: sp(s => s.mean[G.neck] > 160, 30) },
  { id: 'web', name: 'Good swimmers', how: 'A web-footed species of the marsh.', test: sp(s => s.mean[G.web] > 150, 30) },
  {
    id: 'dig',
    name: 'Down to the roots',
    how: 'A species that lives by digging.',
    test: sp(s => s.mean[G.jaws] > 140 && s.mean[G.diet] < 90 && s.dug > s.n * 20, 30),
  },
  {
    id: 'fur',
    name: 'A coat for the winter',
    how: 'A woolly species in a cold land.',
    test: sp((s, r) => s.mean[G.fur] > 150 && r.temp < 0.45, 30),
  },
  { id: 'armour', name: 'Shut the door', how: 'A species in armour.', test: sp(s => s.mean[G.armour] > 140, 30) },
  { id: 'spines', name: 'Do not touch', how: 'A species covered in spines.', test: sp(s => s.mean[G.spines] > 150, 30) },
  {
    id: 'glide',
    name: 'Falling with style',
    how: 'A species that spends a quarter of its travels in the air.',
    test: sp(s => s.glideShare > 0.25, 25),
  },
  {
    id: 'crest',
    name: 'Dressed to impress',
    how: 'A species with a tall crest that its mates prefer.',
    test: sp(s => s.mean[G.crest] > 150 && s.mean[G.prefCrest] > 140, 30),
  },
  { id: 'giant', name: 'Giants', how: 'A species of very large animals.', test: sp(s => s.mean[G.size] > 190, 30) },
  { id: 'dwarf', name: 'Thimble-sized', how: 'A species of very small animals.', test: sp(s => s.mean[G.size] < 22, 30) },
  {
    id: 'legless',
    name: 'Without legs',
    how: 'A species that gave up legs altogether.',
    secret: true,
    test: sp(s => legCount(s.mean[G.legs]) === 0, 30),
  },
  { id: 'eight', name: 'Eight legs', how: 'A species on eight legs.', secret: true, test: sp(s => legCount(s.mean[G.legs]) === 8, 30) },
  { id: 'two', name: 'Upright', how: 'A species on two legs.', test: sp(s => legCount(s.mean[G.legs]) === 2, 30) },
  { id: 'blind', name: 'No need to look', how: 'A species that lost its eyes.', secret: true, test: sp(s => s.mean[G.eyes] < 14, 40) },
  {
    id: 'ears',
    name: 'All ears',
    how: 'A species that hears better than it sees.',
    test: sp(s => s.mean[G.ears] > 170 && s.mean[G.eyes] < 90, 30),
  },
  {
    id: 'care',
    name: 'One at a time',
    how: 'A species with one or two young, and great care for each.',
    test: sp(s => s.mean[G.care] > 175 && s.mean[G.clutch] < 80, 30),
  },
  {
    id: 'many',
    name: 'Safety in numbers',
    how: 'A species with large litters and little care.',
    test: sp(s => s.mean[G.clutch] > 180 && s.mean[G.care] < 70, 30),
  },
  {
    id: 'five',
    name: 'A full house',
    how: 'Five species at once, for half a night.',
    test: q => (q.R.recs.filter(r => r.sp.filter(s => s.n >= 8).length >= 5).length >= 100 ? 'the island' : null),
  },
  {
    id: 'seven',
    name: 'Seven kinds',
    how: 'Seven species at once.',
    secret: true,
    test: q => (q.R.recs.filter(r => r.sp.filter(s => s.n >= 8).length >= 7).length >= 10 ? 'the island' : null),
  },
  {
    id: 'old',
    name: 'Old family',
    how: 'A species that lasts more than 1,000 generations.',
    test: q => {
      const s = q.I.sp.find(s => s.gone === undefined && q.R.to - s.born > 300000);
      return s ? s.name + 's' : null;
    },
  },
  {
    id: 'plague',
    name: 'The great dying',
    how: 'One illness kills more than 150 animals.',
    test: q => {
      const s = q.R.strains.find(s => s.deaths > 150);
      return s ? nm(q, s.first) : null;
    },
  },
  {
    id: 'back',
    name: 'Back from the brink',
    how: 'A species falls to ten or fewer and returns to a hundred.',
    test: q => {
      const low = new Set<number>();
      for (const r of q.R.recs)
        for (const s of r.sp) {
          if (s.n <= 10 && (q.R.species.find(x => x.id === s.id)?.peak ?? 0) > 60 && q.I.sp.some(x => x.id === s.id && x.day < q.I.day))
            low.add(s.id);
          else if (s.n >= 100 && low.has(s.id)) return nm(q, s.id);
        }
      return null;
    },
  },
  { id: 'mountain', name: 'Life at the top', how: 'A species that lives on the mountain.', test: sp(s => s.biome[7] > 0.5, 25) },
  { id: 'marsh', name: 'Wet feet', how: 'A species that lives in the marsh.', test: sp(s => s.biome[5] > 0.6, 40) },
  { id: 'desert', name: 'Dust and roots', how: 'A species that lives in dry land.', test: sp(s => s.biome[6] > 0.6, 40) },
  {
    id: 'fire',
    name: 'After the fire',
    how: 'Life goes on after an eruption, with every species still there at dawn.',
    test: q => {
      const v = q.facts.find(f => f.k === 'volcano');
      if (!v) return null;
      const before = q.R.recs.find(r => r.gen * 300 >= v.t - 600);
      return before && before.sp.filter(s => s.n >= 12).every(s => q.last.sp.some(x => x.id === s.id)) ? 'the island' : null;
    },
  },
  {
    id: 'ice',
    name: 'Through the ice',
    how: 'A species that saw an ice age begin and end.',
    test: q => {
      if (!q.facts.some(f => f.k === 'iceEnd')) return null;
      const b = q.I.facts.filter(f => f.k === 'iceStart').pop() ?? q.facts.find(f => f.k === 'iceStart');
      const s = b && q.I.sp.find(s => s.gone === undefined && s.born < b.t);
      return s ? s.name + 's' : null;
    },
  },
  {
    id: 'age',
    name: 'A great age',
    how: 'An animal that lives more than 1,200 ticks.',
    test: q => {
      const t = q.R.tops.find(t => t.k === 'oldest');
      return t && t.v > 1200 ? nm(q, t.sp) : null;
    },
  },
  {
    id: 'ogre',
    name: 'The ogre',
    how: 'One animal that kills more than forty others.',
    secret: true,
    test: q => {
      const t = q.R.tops.find(t => t.k === 'kills');
      return t && t.v > 40 ? nm(q, t.sp) : null;
    },
  },
  {
    id: 'dynasty',
    name: 'A dynasty',
    how: 'A house you named counts a hundred living members.',
    test: q => {
      const h = q.I.houses.find(h => h.n >= 100);
      return h ? 'the house of ' + h.name : null;
    },
  },
  {
    id: 'month',
    name: 'Thirty days',
    how: 'A house you named is alive after thirty days.',
    secret: true,
    test: q => {
      const h = q.I.houses.find(h => h.gone === undefined && q.I.day - h.day >= 30);
      return h ? 'the house of ' + h.name : null;
    },
  },
  {
    id: 'eggs',
    name: 'The old eggs',
    how: 'Life restarts from dormant eggs.',
    secret: true,
    test: q => (q.facts.some(f => f.k === 'eggs') ? 'the island' : null),
  },
  {
    id: 'seer',
    name: 'The seer',
    how: 'After thirty predictions, a better score than the naive forecaster.',
    secret: true,
    test: q => {
      const b = q.I.bets.filter(b => b.p !== undefined && b.hit !== undefined);
      if (b.length < 30) return null;
      const e = (f: (x: (typeof b)[0]) => number) => b.reduce((a, x) => a + (f(x) - (x.hit ? 1 : 0)) ** 2, 0);
      return e(x => x.p!) < e(x => x.naive) ? 'you' : null;
    },
  },
];
export const newMarks = (q: Seen) =>
  MARKS.filter(m => !q.S.marks[m.id])
    .map(m => ({ m, note: m.test(q) }))
    .filter((x): x is { m: Mark; note: string } => !!x.note);
void diet;
void home;
