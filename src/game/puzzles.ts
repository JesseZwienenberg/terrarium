// Self-contained lab puzzles. Each starts from a world grown at build time. tools/puzzles.ts searches for a solution to every one of them, so none is impossible.
import { G, type GenRec } from '../contracts/index.ts';
import type { Measure, Op, TrialResult, What } from '../engine/trial.ts';
import { diet, type Diet } from './words.ts';

export type Who = Diet | 'top' | 'least' | 'neck' | 'web' | 'big' | 'small';
export interface Goal {
  what: What;
  gene?: number;
  biome?: number;
  cause?: number;
  who?: 0 | 1;
  cmp: '>' | '<';
  v: number;
  label: string;
}
export interface Puzzle {
  id: string;
  level: 1 | 2 | 3 | 4 | 5;
  name: string;
  text: string;
  start: string;
  who?: Who[];
  goals: Goal[];
  gens: number;
  moves: number;
  tools: Tool[];
  cards?: string[];
  /** cards that are kept out of it, because they would be too easy */
  not?: string[];
  /** what already happens to the island, whatever the player does */ given?: Op[];
  /** a known solution, so that tools/puzzles.ts can check it first */ answer?: Op[];
}
export type Tool = 'cards' | 'climate' | 'remove' | 'mutation' | 'add';
export const STARTS: Record<string, { island: string; seed: number; gens: number; text: string }> = {
  meadow: { island: 'firstholm', seed: 4101, gens: 260, text: 'A mild island with a bit of everything' },
  ember: { island: 'emberreach', seed: 4102, gens: 260, text: 'A hot, dry island under a volcano' },
  pale: { island: 'palefold', seed: 4103, gens: 260, text: 'A cold upland' },
  wet: { island: 'strands', seed: 4104, gens: 260, text: 'A low, wet island' },
};
/** which animals a puzzle is about, chosen by what they are and never by a fixed number */
export function pickWho(w: Who, rec: GenRec, not: number[] = []): number {
  const q = rec.sp.filter(s => s.n >= 5 && !not.includes(s.id));
  if (!q.length) return 0;
  if (w === 'top') return q[0].id;
  if (w === 'least') return q[q.length - 1].id;
  if (w === 'small') return q.slice().sort((a, b) => a.mean[G.size] - b.mean[G.size])[0].id;
  const g = w === 'neck' ? G.neck : w === 'web' ? G.web : w === 'big' ? G.size : -1;
  if (g >= 0) return q.slice().sort((a, b) => b.mean[g] - a.mean[g])[0].id;
  return (q.find(s => diet(s.mean, s.meat) === w || (w === 'hunter' && s.mean[G.diet] > 110)) ?? q[0]).id;
}
export const goalMeasure = (g: Goal, who: number[]): Measure => ({
  what: g.what,
  gene: g.gene,
  biome: g.biome,
  cause: g.cause,
  sp: g.who === undefined ? 0 : who[g.who],
});
export const met = (g: Goal, r: TrialResult) => r.end !== null && (g.cmp === '>' ? r.end > g.v : r.end < g.v);
/** three islands with different luck; two must reach every goal */
export const SALTS = [11, 22, 33],
  NEED = 2;
export const allowed = (p: Puzzle, o: Op): boolean =>
  o.k === 'card'
    ? p.tools.includes('cards') && (!p.cards || p.cards.includes(o.id)) && !p.not?.includes(o.id)
    : o.k === 'genome'
      ? p.tools.includes('add')
      : o.op.op === 'climate'
        ? p.tools.includes('climate')
        : o.op.op === 'mutation'
          ? p.tools.includes('mutation')
          : o.op.op === 'removeSpecies' && p.tools.includes('remove');
const gene = (g: number, cmp: '>' | '<', v: number, label: string, who: 0 | 1 = 0): Goal => ({ what: 'gene', gene: g, cmp, v, label, who });
const card = (id: string): Op => ({ k: 'card', id });
const climate = (temp: number, rain: number): Op => ({ k: 'lab', op: { op: 'climate', temp, rain } });
const without = (sp: number): Op => ({ k: 'lab', op: { op: 'removeSpecies', sp } });
const MARSH = 5,
  MOUNTAIN = 7;

export const PUZZLES: Puzzle[] = [
  // One change, and most people see it coming.
  {
    id: 'peace',
    level: 1,
    name: 'A quiet country',
    start: 'meadow',
    gens: 40,
    moves: 1,
    tools: ['cards', 'remove'],
    who: ['hunter'],
    text: 'The {a} live on the others. Bring about an island where next to nobody eats meat.',
    goals: [{ what: 'hunters', cmp: '<', v: 5, label: 'Fewer than 5 meat-eaters' }],
    answer: [without(5)],
  },
  {
    id: 'flood',
    level: 1,
    name: 'Room for the sea',
    start: 'meadow',
    gens: 40,
    moves: 1,
    tools: ['cards'],
    text: 'Of the 4,096 squares under this glass about 300 are water. Make it 600.',
    goals: [{ what: 'water', cmp: '>', v: 600, label: 'More than 600 squares of water' }],
    answer: [card('rise')],
  },
  {
    id: 'night',
    level: 1,
    name: 'The late shift',
    start: 'wet',
    gens: 40,
    moves: 1,
    tools: ['cards'],
    who: ['top'],
    text: 'The {a} are out by day and by night in equal parts. Turn them into animals of the dark.',
    goals: [{ what: 'night', who: 0, cmp: '>', v: 70, label: 'The {a} do 70% of their walking at night' }],
    answer: [card('longnights')],
  },
  {
    id: 'thaw',
    level: 1,
    name: 'More of everybody',
    start: 'pale',
    gens: 80,
    moves: 1,
    tools: ['cards'],
    text: 'This upland is a hungry place, and it feeds about a hundred animals. Let it feed three hundred.',
    goals: [{ what: 'pop', cmp: '>', v: 300, label: 'More than 300 animals' }],
    answer: [card('tubers')],
  },
  {
    id: 'green',
    level: 1,
    name: 'Knee-deep',
    start: 'ember',
    gens: 80,
    moves: 1,
    tools: ['cards'],
    text: 'Dry ground, grazed short. Let the grass stand more than twice as high as it does.',
    goals: [{ what: 'plants', cmp: '>', v: 1200, label: 'More than 1,200 baskets of grass' }],
    answer: [card('rains')],
  },
  // One change, but which?
  {
    id: 'legs',
    level: 2,
    name: 'Long legs',
    start: 'ember',
    gens: 80,
    moves: 1,
    tools: ['cards'],
    who: ['top'],
    text: 'The {a} are low and sturdy. Leave behind a line that stands high on its legs.',
    goals: [gene(G.legLen, '>', 54, 'Leg length of the {a} above 54')],
    answer: [card('heavy')],
  },
  {
    id: 'coats',
    level: 2,
    name: 'Coats off',
    start: 'meadow',
    gens: 80,
    moves: 1,
    tools: ['cards', 'climate'],
    who: ['grazer'],
    text: 'The {a} wear a heavy fur. Persuade their descendants to do without most of it.',
    goals: [gene(G.fur, '<', 60, 'Fur of the {a} below 60')],
    answer: [card('warm')],
  },
  {
    id: 'marsh',
    level: 2,
    name: 'Save the marsh',
    start: 'wet',
    gens: 80,
    moves: 1,
    tools: ['cards'],
    who: ['top'],
    given: [climate(0, -0.22)],
    text: 'The rain has begun to stay away, for good, and the {a} are leaving the reeds. Keep the marsh alive with one card.',
    goals: [{ what: 'biome', biome: MARSH, who: 0, cmp: '>', v: 42, label: 'More than 42% of the {a} live in the marsh' }],
    answer: [card('rains')],
  },
  {
    id: 'teeth',
    level: 2,
    name: 'Somebody with teeth',
    start: 'pale',
    gens: 80,
    moves: 1,
    tools: ['cards'],
    not: ['warm'],
    text: 'Nobody up here eats meat, and nobody may be brought in. It will not get any warmer either. Make it worth somebody’s while.',
    goals: [{ what: 'hunters', cmp: '>', v: 8, label: 'More than 8 meat-eaters' }],
    answer: [card('rains')],
  },
  {
    id: 'dusk',
    level: 2,
    name: 'Eyes for the dusk',
    start: 'ember',
    gens: 80,
    moves: 1,
    tools: ['cards'],
    who: ['top'],
    text: 'Being out in the dark is a choice; being made for it is another matter. Make the {a} creatures of the night by nature.',
    goals: [gene(G.nocturnal, '>', 50, 'Night nature of the {a} above 50')],
    answer: [card('longnights')],
  },
  // The change has to work through other animals, or through time.
  {
    id: 'blind',
    level: 3,
    name: 'Who needs eyes?',
    start: 'ember',
    gens: 80,
    moves: 1,
    tools: ['cards', 'remove', 'climate'],
    who: ['top'],
    text: 'Eyes are costly, and an animal keeps them only as long as they pay. Let the {a} lose most of theirs.',
    goals: [gene(G.eyes, '<', 10, 'Eyes of the {a} below 10')],
    answer: [without(4)],
  },
  {
    id: 'split',
    level: 3,
    name: 'Two from one',
    start: 'pale',
    gens: 150,
    moves: 1,
    tools: ['cards', 'climate', 'remove', 'mutation'],
    who: ['grazer'],
    text: 'One species, the {a}. Within 150 generations its descendants should be two species or more.',
    goals: [{ what: 'lines', who: 0, cmp: '>', v: 1.5, label: 'Two species or more descended from the {a}' }],
    answer: [climate(0.13, 0)],
  },
  {
    id: 'necks',
    level: 3,
    name: 'Heads down',
    start: 'meadow',
    gens: 80,
    moves: 1,
    tools: ['cards', 'remove'],
    who: ['browser'],
    text: 'The {a} eat from the trees and carry a neck to match. Bring them back to earth, without losing them.',
    goals: [gene(G.neck, '<', 70, 'Neck of the {a} below 70')],
    answer: [without(1)],
  },
  {
    id: 'crowd',
    level: 3,
    name: 'A fuller stage',
    start: 'wet',
    gens: 80,
    moves: 1,
    tools: ['cards', 'climate', 'remove'],
    text: 'Three kinds of animal share these wetlands. Make it five, and bring in nobody.',
    goals: [{ what: 'species', cmp: '>', v: 4.5, label: 'Five species on the island' }],
    answer: [without(1)],
  },
  {
    id: 'stretch',
    level: 3,
    name: 'Reaching for it',
    start: 'pale',
    gens: 80,
    moves: 1,
    tools: ['cards'],
    who: ['grazer'],
    text: 'The {a} eat what grows at their feet. Give their descendants a reason to look up.',
    goals: [gene(G.neck, '>', 28, 'Neck of the {a} above 28')],
    answer: [card('rains')],
  },
  {
    id: 'hills',
    level: 3,
    name: 'To the hills',
    start: 'meadow',
    gens: 80,
    moves: 1,
    tools: ['cards', 'climate', 'remove'],
    who: ['small'],
    text: 'The smallest animals here, the {a}, like the open meadow. Get a quarter of them to live on the mountain.',
    goals: [{ what: 'biome', biome: MOUNTAIN, who: 0, cmp: '>', v: 25, label: 'More than 25% of the {a} live on the mountain' }],
    answer: [card('rains')],
  },
  {
    id: 'vacant',
    level: 4,
    name: 'The vacant chair',
    start: 'ember',
    gens: 80,
    moves: 1,
    tools: ['cards', 'climate', 'remove'],
    who: ['top'],
    text: 'The {a} have never tasted meat. Bring them to the point where some of them begin.',
    goals: [gene(G.diet, '>', 8, 'Taste for meat of the {a} above 8')],
    answer: [without(6)],
  },
  {
    id: 'hold',
    level: 4,
    name: 'Hold out',
    start: 'ember',
    gens: 80,
    moves: 1,
    tools: ['cards'],
    cards: ['spring', 'seeds', 'bloom', 'manure', 'ravine', 'clean', 'heavy', 'winters', 'cold', 'even', 'hunters', 'leaf'],
    who: ['top'],
    given: [climate(0, -0.22)],
    text: 'It will be drier from now on, and left alone the {a} will be gone within eighty generations. No rain can be had. Keep them.',
    goals: [{ what: 'pop', who: 0, cmp: '>', v: 60, label: 'More than 60 {a}' }],
  },
  {
    id: 'lean',
    level: 4,
    name: 'Lean years',
    start: 'meadow',
    gens: 80,
    moves: 1,
    tools: ['cards', 'climate', 'remove'],
    text: 'Bring the island down to two species. But let the hunters come through.',
    goals: [
      { what: 'species', cmp: '<', v: 2.7, label: 'No more than two species' },
      { what: 'hunters', cmp: '>', v: 30, label: 'More than 30 meat-eaters' },
    ],
    answer: [card('drought')],
  },
  {
    id: 'woods',
    level: 4,
    name: 'Woods and herds',
    start: 'ember',
    gens: 80,
    moves: 1,
    tools: ['cards', 'climate', 'mutation'],
    who: ['top'],
    text: 'More forest is easy without mouths to feed. Get the forest, and keep the herd of {a}.',
    goals: [
      { what: 'trees', cmp: '>', v: 420, label: 'More than 420 loads of wood' },
      { what: 'pop', who: 0, cmp: '>', v: 200, label: 'More than 200 {a}' },
    ],
    answer: [card('hush')],
  },
  // Two changes at once, and they must not spoil each other.
  {
    id: 'both',
    level: 4,
    name: 'Peace at night',
    start: 'meadow',
    gens: 40,
    moves: 2,
    tools: ['cards', 'remove'],
    who: ['grazer'],
    text: 'An island where the {a} walk under the stars, and nobody waits for them there.',
    goals: [
      { what: 'night', who: 0, cmp: '>', v: 70, label: 'The {a} do 70% of their walking at night' },
      { what: 'hunters', cmp: '<', v: 5, label: 'Fewer than 5 meat-eaters' },
    ],
    answer: [card('longnights'), without(5)],
  },
  {
    id: 'stilts',
    level: 5,
    name: 'Tall, and up at noon',
    start: 'ember',
    gens: 80,
    moves: 2,
    tools: ['cards', 'remove', 'climate'],
    who: ['top'],
    text: 'From the sturdy {a}, who care little for the hour, make something long-legged that lives by daylight.',
    goals: [
      gene(G.legLen, '>', 52, 'Leg length of the {a} above 52'),
      { what: 'night', who: 0, cmp: '<', v: 30, label: 'The {a} do less than 30% of their walking at night' },
    ],
    answer: [card('heavy'), card('white')],
  },
  {
    id: 'theatre',
    level: 5,
    name: 'Night theatre',
    start: 'pale',
    gens: 80,
    moves: 2,
    tools: ['cards', 'climate', 'mutation'],
    who: ['grazer'],
    text: 'Four species on this bare upland, and the {a} out in the dark among them.',
    goals: [
      { what: 'species', cmp: '>', v: 3.5, label: 'Four species on the island' },
      { what: 'night', who: 0, cmp: '>', v: 70, label: 'The {a} do 70% of their walking at night' },
    ],
    answer: [climate(0.13, 0), card('longnights')],
  },
  {
    id: 'cloth',
    level: 5,
    name: 'Heads down, water up',
    start: 'meadow',
    gens: 80,
    moves: 2,
    tools: ['cards', 'remove', 'climate'],
    who: ['browser'],
    text: 'Let the sea have a good part of this island, and let the {a} live through it with a much shorter neck.',
    goals: [
      { what: 'water', cmp: '>', v: 600, label: 'More than 600 squares of water' },
      gene(G.neck, '<', 70, 'Neck of the {a} below 70'),
    ],
    answer: [without(1), card('rise')],
  },
  {
    id: 'wolves',
    level: 5,
    name: 'Wolves at noon',
    start: 'pale',
    gens: 80,
    moves: 2,
    tools: ['cards', 'climate'],
    text: 'Let hunters rise from nothing, on an island where life is lived by day.',
    goals: [
      { what: 'hunters', cmp: '>', v: 12, label: 'More than 12 meat-eaters' },
      { what: 'night', cmp: '<', v: 30, label: 'Less than 30% of all walking is done at night' },
    ],
    answer: [climate(0.13, 0), card('white')],
  },
];
