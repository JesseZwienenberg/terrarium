// Rival explanations for one thing that happened, each a complete experiment. Any of them may be wrong; the lab decides.
import { G } from '../contracts/index.ts';
import type { Design, Fact, IslandState, SpArch, Theory } from './types.ts';
import { diet, Luck, TRAIT } from './words.ts';
import { CARD_BY_ID } from '../sim/cards.ts';
import { expand } from './grammar.ts';
import type { Op, Measure } from '../engine/trial.ts';
import type { GenRec } from '../contracts/index.ts';

export const measureLabel = (m: Measure, name: (id: number) => string): string => {
  const who = m.sp ? 'the ' + name(m.sp) : 'all animals',
    t = TRAIT.find(q => q.g === m.gene);
  switch (m.what) {
    case 'pop':
      return m.sp ? `number of ${name(m.sp)}` : 'number of animals';
    case 'species':
      return 'number of species';
    case 'lines':
      return `number of species descended from ${m.sp ? name(m.sp) : 'them'}`;
    case 'water':
      return 'land under water';
    case 'share':
      return `share of ${who} (%)`;
    case 'gene':
      return `${t?.noun ?? 'trait'} of ${who} (0–100)`;
    case 'plants':
      return 'grass and reeds';
    case 'trees':
      return 'trees';
    case 'hunters':
      return 'number of meat-eaters';
    case 'illness':
      return 'sick animals';
    case 'biome':
      return `share of ${who} living in ${['the sea', 'the shallows', 'beaches', 'meadow', 'forest', 'marsh', 'dry land', 'mountains'][m.biome ?? 3]} (%)`;
    case 'alive':
      return `survival of ${who} (0 or 1)`;
    case 'night':
      return `walking done at night by ${who} (%)`;
    case 'clump':
      return `distance to nearest kin, ${who} (1 = chance)`;
    case 'deathsBy':
      return `deaths ${['by hunger', 'of old age', 'by hunters', 'by disease', 'by cold', 'by heat', 'by drowning', 'in disasters'][m.cause ?? 0]} among ${who} (%)`;
    case 'burrows':
      return 'burrows';
    case 'calls':
      return `calling by ${who}`;
    case 'camo':
      return `match with the background, ${who} (%)`;
  }
};
export const opLabel = (o: Op, name: (id: number) => string): string =>
  o.k === 'card'
    ? (CARD_BY_ID.get(o.id)?.name ?? o.id)
    : o.k === 'genome'
      ? `add ${o.n} ${o.label ?? 'animals'}`
      : o.op.op === 'freeze'
        ? `freeze ${TRAIT.find(t => t.g === (o.op as any).gene)?.noun ?? 'a gene'} at ${Math.round(o.op.v / 2.55)}`
        : o.op.op === 'removeSpecies'
          ? `remove the ${name(o.op.sp)}`
          : o.op.op === 'climate'
            ? (o.op.temp > 0.01 ? 'warmer' : o.op.temp < -0.01 ? 'colder' : '') +
              (o.op.temp && o.op.rain ? ' and ' : '') +
              (o.op.rain > 0.01 ? 'wetter' : o.op.rain < -0.01 ? 'drier' : '') +
              ' climate'
            : o.op.op === 'mutation'
              ? o.op.v < 0.01
                ? 'no mutations at all'
                : `mutations × ${o.op.v}`
              : `paint: ${o.op.what}`;
export const WRITERS = [
  'Prof. Edwina Maudsley-Finch',
  'Sir Barnaby Thrupp',
  'Miss Odalys Crake',
  'Tom Rudge (weather)',
  'The Rev. Aldous Peake',
  'Mrs Ottoline Pym',
  'Dr Ignace Bellweather',
  'A Subscriber, aged 9',
  'Capt. H. Sprule (retd.)',
  'Miss Wren Tolliver',
];
type Seed = { who: string; ops: Op[]; dir: 1 | -1 | 0; say: string[]; claim: string };
export function theories(f: Fact, I: IslandState, rec: GenRec | undefined, from: string, r: Luck, tick: number): Theory[] {
  const by = new Map(I.sp.map(s => [s.id, s])),
    nm = (id: number) => (by.get(id)?.name ?? 'strangers') + 's',
    s = f.sp ? by.get(f.sp) : undefined;
  if (!s) return [];
  const me = nm(s.id),
    live = I.sp.filter(q => q.gone === undefined && q.id !== s.id && q.born < tick - 200 * 300),
    meat = live.find(q => q.last[G.diet] > 110),
    d = diet(s.last),
    rival = live.filter(q => diet(q.last) === d)[0] ?? live.filter(q => diet(q.last) !== 'hunter' && q !== meat)[0],
    cold = (rec?.temp ?? 0.5) < 0.45;
  if (s.born > tick - 200 * 300) return [];
  let m: Measure,
    up: 1 | -1,
    what: string,
    more: string,
    gens = 20;
  const T = f.g !== undefined ? TRAIT.find(t => t.g === f.g) : undefined;
  if (f.k === 'trait' && T) {
    m = { what: 'gene', sp: s.id, gene: T.g };
    up = (f.b ?? 0) > (f.a ?? 0) ? 1 : -1;
    what = `the ${T.noun} of the ${me} would (not|hardly) have become ${up > 0 ? T.up : T.down}`;
    more = `${T.noun} of the ${me}`;
    gens = 40;
  } else if (f.k === 'crash' || f.k === 'rare' || f.k === 'outbreak') {
    m = { what: 'pop', sp: s.id };
    up = -1;
    what = `there would be (far more|a good many more) ${me} today`;
    more = `number of ${me}`;
  } else if (f.k === 'extinct') {
    m = { what: 'pop', sp: s.id };
    up = -1;
    what = `the ${me} would still be with us`;
    more = `number of ${me}`;
    gens = 40;
  } else if (f.k === 'boom' || f.k === 'overtake') {
    m = { what: 'pop', sp: s.id };
    up = 1;
    what = `the ${me} would never have done so well`;
    more = `number of ${me}`;
  } else if (f.k === 'move' && f.biome !== undefined) {
    m = { what: 'biome', sp: s.id, biome: f.biome };
    up = 1;
    what = `the ${me} would have stayed where they were`;
    more = `share of ${me} there`;
  } else return [];
  const S: Seed[] = [],
    effect = -up as 1 | -1,
    hi = effect > 0 ? 'higher' : 'lower';
  if (meat && meat !== s)
    S.push({
      who: '',
      ops: [{ k: 'lab', op: { op: 'removeSpecies', sp: meat.id } }],
      dir: effect,
      claim: `Without the ${nm(meat.id)}, the ${more} would end ${hi}.`,
      say: [
        `It is (perfectly obvious|as plain as day): the ${nm(meat.id)} are behind this. Take them away and ${what}.`,
        `(Has nobody|Did nobody) (noticed|think of) the ${nm(meat.id)}? Where there are teeth, there are consequences. Without them, ${what}.`,
        `(Look at who eats whom|Follow the teeth). I hold the ${nm(meat.id)} responsible, and I say that without them ${what}.`,
      ],
    });
  if (rival)
    S.push({
      who: '',
      ops: [{ k: 'lab', op: { op: 'removeSpecies', sp: rival.id } }],
      dir: effect,
      claim: `Without the ${nm(rival.id)}, the ${more} would end ${hi}.`,
      say: [
        `(Everybody|Everyone) forgets the neighbours. The ${nm(rival.id)} eat at the same table. Remove them, and ${what}.`,
        `It is the ${nm(rival.id)}. (Mark my words|I would stake my hat on it). Without them ${what}.`,
        `Two families, one larder: the ${me} and the ${nm(rival.id)}. Were it not for the latter, ${what}.`,
      ],
    });
  S.push({
    who: '',
    ops: [{ k: 'lab', op: { op: 'climate', temp: cold ? 0.13 : -0.13, rain: 0 } }],
    dir: effect,
    claim: `In a ${cold ? 'warmer' : 'colder'} climate, the ${more} would end ${hi}.`,
    say: [
      `It is the ${cold ? 'cold' : 'warmth'}. It is always the ${cold ? 'cold' : 'warmth'}. Make it a little ${cold ? 'warmer' : 'cooler'} and ${what}.`,
      `The thermometer explains this (better than any professor|and most other things). On a ${cold ? 'warmer' : 'cooler'} island ${what}.`,
    ],
  });
  const food: [string, string] | null =
    d === 'browser'
      ? ['leaf', 'leaves']
      : d === 'grazer'
        ? ['blight', 'grass']
        : d === 'reed-eater'
          ? ['drought', 'reeds and wet ground']
          : d === 'root-digger'
            ? ['rains', 'dry ground, and the roots in it']
            : null;
  if (food)
    S.push({
      who: '',
      ops: [{ k: 'card', id: food[0] }],
      dir: f.k === 'boom' || f.k === 'overtake' ? -1 : effect,
      claim: `With less of ${food[1]}, the ${more} would end ${f.k === 'boom' || f.k === 'overtake' ? 'lower' : hi}.`,
      say: [
        `(Follow the food|Ask what they eat). It is all about ${food[1]}. Had there been less of it, ${what}.`,
        `They are what they eat, and they eat ${food[1]}. Take some of that away and ${what}.`,
      ],
    });
  if (f.k === 'trait')
    S.push({
      who: '',
      ops: [{ k: 'lab', op: { op: 'mutation', v: 0 } }],
      dir: 0,
      claim: `Without any new mutations, the ${more} would end just the same.`,
      say: [
        `Nothing new was invented. It was all in the family already, and only had to be sorted. Forbid every mutation, and the outcome will be the same.`,
        `(You all look for a cause outside|My learned friends look outside). The ${me} had this in them from the start. Stop all mutation: I predict no difference whatever.`,
      ],
    });
  else if (f.k !== 'outbreak')
    S.push({
      who: '',
      ops: [{ k: 'card', id: 'clean' }],
      dir: effect,
      claim: `With clean air, the ${more} would end ${hi}.`,
      say: [
        `(Has anyone|Did anyone) looked at the sick? Disease shapes this island more than teeth do. In clean air, ${what}.`,
        `It was in the air. Sweep the air clean and ${what}.`,
      ].map(q => q.replace('(Has anyone|Did anyone) looked', 'Has anyone looked')),
    });
  else
    S.push({
      who: '',
      ops: [{ k: 'card', id: 'clean' }],
      dir: 1,
      claim: `With clean air, the ${more} would end higher.`,
      say: ['A disease needs a crowd. Clean the air, and there would be more of them. It is not complicated.'],
    });
  const ws = r.shuffle(WRITERS),
    pickd = r.shuffle(S).slice(0, 2 + (r.chance(0.45) ? 1 : 0));
  if (!pickd.some(q => q.ops[0].k === 'lab')) pickd[0] = S[0];
  // the two old enemies answer each other whenever both write
  const feud = r.chance(0.6);
  if (feud) {
    const e = [WRITERS[0], WRITERS[1]];
    ws.splice(0, ws.length, ...e, ...ws.filter(w => !e.includes(w)));
  }
  return pickd.map((q, i) => {
    const exp: Design = {
      island: I.id,
      from,
      ops: q.ops,
      label: opLabel(q.ops[0], nm),
      control: 'same',
      n: 8,
      gens,
      m,
      dir: q.dir,
      claim: q.claim,
      mlabel: measureLabel(m, nm),
      key: 'letter',
    };
    return { by: ws[i], text: expand(q.say[r.int(q.say.length)], {}, r), exp, told: q.claim };
  });
}
export const designName = (s: SpArch | undefined) => s?.name ?? 'stranger';
