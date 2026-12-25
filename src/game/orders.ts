// Commissions from the Society for Small Worlds: long quests, checked against records, that open islands, instruments, cards and museum wings.
import { G, type SpStat } from '../contracts/index.ts';
import type { Seen } from './marks.ts';
import type { Save } from './types.ts';
export interface Order {
  id: string;
  name: string;
  text: string;
  from: string;
  days: number;
  test: (q: Seen) => boolean;
  gives: { cards?: string[]; tool?: string; island?: string; wing?: string };
  after?: string[];
  lab?: (S: Save) => boolean;
}
const any =
  (f: (s: SpStat) => boolean, min = 15) =>
  (q: Seen) =>
    q.last.sp.some(s => s.n >= min && f(s));
export const ORDERS: Order[] = [
  {
    id: 'o1',
    name: 'Proof of life',
    from: 'The Secretary',
    text: 'The Society wishes to see a world that keeps three species alive for three mornings in a row.',
    days: 3,
    test: q => q.last.sp.filter(s => s.n >= 8).length >= 3,
    gives: { cards: ['ridge', 'spring', 'tubers'] },
  },
  {
    id: 'o2',
    name: 'A question, properly asked',
    from: 'The Committee for Method',
    text: 'Finish one experiment of your own with at least eight islands against eight, and get a clear answer.',
    days: 1,
    test: () => false,
    lab: S =>
      S.trials.some(t => t.design.n >= 8 && t.design.control === 'same' && (t.out.verdict === 'yes' || t.out.verdict === 'opposite')),
    gives: { tool: 'pressure' },
  },
  {
    id: 'o3',
    name: 'The reach of leaves',
    from: 'Lady Arbuthnot',
    text: 'Lady Arbuthnot collects long necks. She would like to hear of a species whose necks average 65 or more out of a hundred.',
    days: 1,
    test: any(s => s.mean[G.neck] > 165),
    gives: { cards: ['leaf', 'seeds', 'buoyant'], wing: 'Hall of Necks' },
  },
  {
    id: 'o4',
    name: 'Second world',
    from: 'The Secretary',
    text: 'Three laws in the field book, and the Society will lend you a second glass.',
    days: 1,
    test: () => false,
    lab: S => S.laws.length >= 3,
    gives: { island: 'emberreach' },
    after: ['o2'],
  },
  {
    id: 'o5',
    name: 'Wet boots',
    from: 'The Marsh Committee',
    text: 'Keep a species in the marsh, with webbed feet averaging 60 or more, for three mornings in a row.',
    days: 3,
    test: any(s => s.mean[G.web] > 153),
    gives: { cards: ['bloom', 'rise', 'fall'], wing: 'The Wet Room' },
  },
  {
    id: 'o6',
    name: 'Red in tooth',
    from: 'Sir Barnaby Thrupp',
    text: 'Sir Barnaby maintains that hunters cannot last. Prove him wrong: a meat-eating species alive for five mornings in a row.',
    days: 5,
    test: any(s => s.meat > 0.5, 8),
    gives: { cards: ['hunters', 'noscent'], wing: 'Cabinet of Teeth' },
  },
  {
    id: 'o7',
    name: 'Cold hands',
    from: 'The Arctic Circle (a dining club)',
    text: 'Hear of a species with fur averaging 60 or more. The Society will then lend you a colder world.',
    days: 1,
    test: any(s => s.mean[G.fur] > 153),
    gives: { island: 'palefold', cards: ['winters'] },
    after: ['o4'],
  },
  {
    id: 'o8',
    name: 'A light in the dark',
    from: 'Dr Ignace Bellweather',
    text: 'Dr Bellweather cannot sleep. Find him a glowing species: an average glow of 45 or more.',
    days: 1,
    test: any(s => s.mean[G.glow] > 115),
    gives: { cards: ['longnights', 'white', 'dim'], wing: 'The Dark Room' },
  },
  {
    id: 'o9',
    name: 'Twice true',
    from: 'The Committee for Method',
    text: 'A law that holds on one island is an anecdote. Show one that holds on two.',
    days: 1,
    test: () => false,
    lab: S => S.laws.some(l => l.islands.length >= 2),
    gives: { tool: 'brain', island: 'strands' },
    after: ['o4'],
  },
  {
    id: 'o10',
    name: 'Old blood',
    from: 'The Registrar',
    text: 'Keep one species alive for 1,500 generations.',
    days: 1,
    test: q => q.I.sp.some(s => s.gone === undefined && q.R.to - s.born > 450000),
    gives: { cards: ['cousins', 'even'], wing: 'The Long Gallery' },
  },
  {
    id: 'o11',
    name: 'A full table',
    from: 'The Secretary',
    text: 'Five species at once, each with at least eight animals, for three mornings in a row.',
    days: 3,
    test: q => q.last.sp.filter(s => s.n >= 8).length >= 5,
    gives: { island: 'twinmere', cards: ['ravine', 'bridge'] },
    after: ['o1'],
  },
  {
    id: 'o12',
    name: 'The bone room',
    from: 'The Keeper of Bones',
    text: 'Assemble a complete skeleton from your own soil, and have it confirmed.',
    days: 1,
    test: () => false,
    lab: S => Object.values(S.islands).some(i => i.built.some(b => b.right)),
    gives: { tool: 'flow', wing: 'The Bone Room' },
  },
  {
    id: 'o13',
    name: 'Beat the bookmaker',
    from: 'The Actuary',
    text: 'Make twenty predictions and score better than the naive forecaster.',
    days: 1,
    test: () => false,
    lab: S =>
      Object.values(S.islands).some(i => {
        const b = i.bets.filter(b => b.p !== undefined && b.hit !== undefined);
        return b.length >= 20 && b.reduce((a, x) => a + (x.p! - (x.hit ? 1 : 0)) ** 2 - (x.naive - (x.hit ? 1 : 0)) ** 2, 0) < 0;
      }),
    gives: { cards: ['spark', 'heavy', 'hush'] },
  },
  {
    id: 'o14',
    name: 'Ten laws',
    from: 'The President',
    text: 'Ten laws in the field book. The Society has never managed more than nine.',
    days: 1,
    test: () => false,
    lab: S => S.laws.length >= 10,
    gives: { wing: 'The President’s Case', tool: 'scentmap2' },
    after: ['o9'],
  },
  {
    id: 'o15',
    name: 'Four legs good',
    from: 'Miss Wren Tolliver',
    text: 'Miss Tolliver has a wager on legs. She needs a species that walks on six or more.',
    days: 1,
    test: any(s => s.mean[G.legs] >= 166),
    gives: { cards: ['slide', 'level'], wing: 'Cabinet of Feet' },
  },
];
