// Names and plain-English descriptions. Everything here is derived from genes and measurements, never invented.
import { BIOMES, CAUSES, G, NG, type Species } from '../contracts/index.ts';
import { hash32 } from '../sim/rng.ts';

/** small seeded chance for the page side of the game, never for the world */
export class Luck {
  s: number;
  constructor(...k: (number | string)[]) {
    let h = 0x1234567;
    for (const v of k)
      if (typeof v === 'number') h = hash32(h, v | 0);
      else for (let i = 0; i < v.length; i++) h = hash32(h, v.charCodeAt(i));
    this.s = h || 1;
  }
  f() {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n: number) {
    return Math.floor(this.f() * n);
  }
  pick<T>(a: readonly T[]): T {
    return a[this.int(a.length)];
  }
  chance(p: number) {
    return this.f() < p;
  }
  shuffle<T>(a: T[]): T[] {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  }
}
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1),
  an = (s: string) => (/^(a|e|i|o|u(?!ni|su|se))/i.test(s) ? 'an ' : 'a ') + s;
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const num = (n: number) => (n < 13 && n >= 0 && Number.isInteger(n) ? NUM[n] : n.toLocaleString('en-GB'));
export const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : num(n) + ' times');
export const plural = (n: number, a: string, b = a + 's') => `${num(n)} ${n === 1 ? a : b}`;
export const list = (a: string[], and = 'and') => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ` ${and} ` + a[a.length - 1]);
export const ord = (n: number) => {
  const a = n % 100,
    b = n % 10;
  return n + (a > 10 && a < 14 ? 'th' : b === 1 ? 'st' : b === 2 ? 'nd' : b === 3 ? 'rd' : 'th');
};

export const HUES: [number, string][] = [
  [0.04, 'red'],
  [0.1, 'rust'],
  [0.15, 'amber'],
  [0.2, 'yellow'],
  [0.27, 'lime'],
  [0.4, 'green'],
  [0.48, 'jade'],
  [0.56, 'teal'],
  [0.65, 'blue'],
  [0.74, 'indigo'],
  [0.82, 'violet'],
  [0.9, 'plum'],
  [0.97, 'rose'],
  [1.01, 'red'],
];
export const colour = (m: ArrayLike<number>) => {
  const s = m[G.sat] / 255,
    l = m[G.light] / 255;
  if (s < 0.2) return l > 0.65 ? 'pale' : l < 0.3 ? 'sooty' : 'grey';
  const h = HUES.find(q => m[G.hue] / 255 < q[0])![1];
  return l < 0.24 ? 'dark ' + h : l > 0.78 ? 'pale ' + h : h;
};
export type Diet = 'grazer' | 'browser' | 'reed-eater' | 'root-digger' | 'hunter' | 'scavenger';
export function diet(m: ArrayLike<number>, meat?: number): Diet {
  if (m[G.diet] > 110 || (meat ?? 0) > 0.4) return m[G.jaws] > 90 || m[G.size] > 110 ? 'hunter' : 'scavenger';
  if (m[G.web] > 110) return 'reed-eater';
  if (m[G.jaws] > 130) return 'root-digger';
  if (m[G.neck] > 110) return 'browser';
  return 'grazer';
}
const HAB: Record<number, string> = {
  0: 'sea',
  1: 'shallows',
  2: 'beach',
  3: 'meadow',
  4: 'forest',
  5: 'marsh',
  6: 'dry land',
  7: 'mountain',
};
export const home = (b: number[]) => {
  let k = 3,
    v = -1;
  b.forEach((x, i) => {
    if (x > v) {
      v = x;
      k = i;
    }
  });
  return k;
};
export const place = (k: number) => 'the ' + (HAB[k] ?? BIOMES[k]);
export const BIO = ['the sea', 'the shallows', 'the beach', 'the meadow', 'the forest', 'the marsh', 'dry land', 'the mountain'];
/** where on the island a grid spot is, in words a neighbour would use */
export const where = (x: number, y: number) => {
  const dx = x - 32,
    dy = y - 32,
    r = Math.hypot(dx, dy);
  if (r < 8) return 'in the middle of the island';
  const a = Math.atan2(dy, dx),
    i = Math.round((a + Math.PI) / (Math.PI / 4)) % 8;
  return (
    (r > 21 ? 'on the ' : 'towards the ') +
    ['west', 'north-west', 'north', 'north-east', 'east', 'south-east', 'south', 'south-west'][i] +
    (r > 21 ? ' shore' : '')
  );
};

/** the features that stand out, strongest first */
export function marks(m: ArrayLike<number>): string[] {
  const q: [number, string][] = [
    [m[G.neck] - 150, 'long-necked'],
    [m[G.size] - 160, 'huge'],
    [50 - m[G.size], 'tiny'],
    [m[G.armour] - 140, 'armoured'],
    [m[G.spines] - 140, 'spiny'],
    [m[G.fur] - 150, 'woolly'],
    [m[G.web] - 140, 'web-footed'],
    [m[G.glide] - 150, 'gliding'],
    [m[G.crest] - 150, 'crested'],
    [m[G.glow] - 120, 'glowing'],
    [m[G.jaws] - 160, 'strong-jawed'],
    [m[G.legLen] - 175, 'long-legged'],
    [45 - m[G.legLen], 'short-legged'],
    [m[G.eyes] - 175, 'big-eyed'],
    [m[G.ears] - 180, 'big-eared'],
    [m[G.tail] - 185, 'long-tailed'],
    [m[G.snout] - 185, 'long-snouted'],
    [m[G.nocturnal] - 170, 'night-walking'],
    [m[G.voice] - 190, 'noisy'],
    [m[G.elong] - 185, 'long-bodied'],
  ];
  return q
    .filter(a => a[0] > 0)
    .sort((a, b) => b[0] - a[0])
    .map(a => a[1]);
}
const NOUN: Record<Diet, string[]> = {
  grazer: [
    'Bumble',
    'Tuffet',
    'Moffin',
    'Grumbling',
    'Loam',
    'Haddle',
    'Pudge',
    'Trundle',
    'Dapple',
    'Mottle',
    'Wether',
    'Cobble',
    'Hummock',
    'Bramling',
    'Tussock',
    'Dumbel',
    'Mallow',
    'Cuddy',
    'Barrel',
    'Furrow',
  ],
  browser: [
    'Stilter',
    'Lofty',
    'Reachel',
    'Canopel',
    'Towerling',
    'Giraffin',
    'Spindle',
    'Stretcher',
    'Plucker',
    'Steepling',
    'Beanpole',
    'Gantry',
    'Limber',
    'Crane',
    'Maypole',
    'Ladder',
  ],
  'reed-eater': [
    'Paddock',
    'Sedger',
    'Bogle',
    'Wallow',
    'Puddler',
    'Dabbler',
    'Marshal',
    'Plashet',
    'Squelch',
    'Rushling',
    'Mudlark',
    'Slosher',
    'Ripple',
    'Eddy',
    'Osier',
    'Dipper',
  ],
  'root-digger': [
    'Grubber',
    'Delver',
    'Mattock',
    'Rootle',
    'Truffler',
    'Spade',
    'Burrel',
    'Scrabble',
    'Nuzzle',
    'Tuber',
    'Ploughling',
    'Digget',
    'Snuffler',
    'Clod',
    'Harrow',
    'Turnip',
  ],
  hunter: [
    'Snatch',
    'Prowl',
    'Harrier',
    'Stalker',
    'Ravel',
    'Fang',
    'Pouncer',
    'Reaver',
    'Grimalkin',
    'Lurcher',
    'Marauder',
    'Skulk',
    'Nipper',
    'Throttle',
    'Gnasher',
    'Brigand',
  ],
  scavenger: [
    'Picker',
    'Gleaner',
    'Sexton',
    'Beadle',
    'Magpin',
    'Tatter',
    'Undertaker',
    'Ragman',
    'Crumb',
    'Gobbet',
    'Verger',
    'Tidy',
    'Remnant',
    'Bonepin',
    'Dregs',
    'Morsel',
  ],
};
const PLACE: Record<number, string[]> = {
  0: ['Sea', 'Brine'],
  1: ['Shoal', 'Tide'],
  2: ['Strand', 'Dune', 'Shingle'],
  3: ['Meadow', 'Field', 'Lea', 'Common'],
  4: ['Wood', 'Thicket', 'Copse', 'Bower'],
  5: ['Marsh', 'Fen', 'Bog', 'Mire'],
  6: ['Dust', 'Heath', 'Barren', 'Scrub'],
  7: ['Fell', 'Crag', 'Tor', 'Scree'],
};
const FEAT: Record<string, string[]> = {
  'long-necked': ['Long-necked', 'Swan-necked', 'Craning'],
  huge: ['Great', 'Giant', 'Lumbering'],
  tiny: ['Least', 'Pocket', 'Thimble'],
  armoured: ['Plated', 'Iron', 'Shield'],
  spiny: ['Spiny', 'Thorn', 'Bristle'],
  woolly: ['Woolly', 'Shaggy', 'Fleecy'],
  'web-footed': ['Webbed', 'Paddle', 'Splayfoot'],
  gliding: ['Gliding', 'Cloak', 'Kite'],
  crested: ['Crested', 'Plumed', 'Crowned'],
  glowing: ['Lantern', 'Lamp', 'Ember'],
  'strong-jawed': ['Jawed', 'Cracker', 'Vice'],
  'long-legged': ['Leggy', 'Striding', 'Tall'],
  'short-legged': ['Squat', 'Stubby', 'Low'],
  'big-eyed': ['Goggle', 'Staring', 'Owl'],
  'big-eared': ['Lop', 'Listening', 'Flap'],
  'long-tailed': ['Whiptail', 'Streamer', 'Trailing'],
  'long-snouted': ['Snouted', 'Trumpet', 'Nosy'],
  'night-walking': ['Midnight', 'Dusk', 'Moon'],
  noisy: ['Whooping', 'Bawling', 'Piping'],
  'long-bodied': ['Drawn', 'Sausage', 'Lathe'],
};
const COL: Record<string, string[]> = {
  red: ['Scarlet', 'Cherry'],
  rust: ['Russet', 'Fox'],
  amber: ['Amber', 'Honey'],
  yellow: ['Primrose', 'Butter'],
  lime: ['Lime', 'Pippin'],
  green: ['Moss', 'Verdant'],
  jade: ['Jade', 'Fern'],
  teal: ['Teal', 'Verdigris'],
  blue: ['Blue', 'Cornflower'],
  indigo: ['Indigo', 'Ink'],
  violet: ['Violet', 'Lilac'],
  plum: ['Plum', 'Damson'],
  rose: ['Rose', 'Coral'],
  grey: ['Grey', 'Pewter'],
  pale: ['Pale', 'Chalk'],
  sooty: ['Sooty', 'Coal'],
};
export function speciesName(s: Pick<Species, 'id' | 'first' | 'biome'>, seed: number, taken: Set<string>): string {
  const r = new Luck(seed, s.id, 'species'),
    m = s.first,
    f = marks(m),
    c = colour(m).split(' ').pop()!,
    nouns = NOUN[diet(m)];
  for (let k = 0; k < 60; k++) {
    const u = r.f(),
      a =
        u < 0.45 && f.length
          ? r.pick(FEAT[f[r.int(Math.min(2, f.length))]])
          : u < 0.75
            ? r.pick(COL[c] ?? COL.grey)
            : r.pick(PLACE[home(s.biome)] ?? PLACE[3]),
      n = r.pick(nouns),
      name = `${a} ${k > 40 ? cap(r.pick(['Under', 'Over', 'Little', 'Old', 'Merry'])).toLowerCase() : ''}${n}`
        .replace('  ', ' ')
        .replace(/ (under|over|little|old|merry)([A-Z])/, (_, p, q) => ' ' + cap(p) + q.toLowerCase());
    if (!taken.has(name) && ![...taken].some(t => t.endsWith(' ' + n) && k < 30)) return name;
  }
  return 'Nameless ' + s.id;
}
const GENUS1 = [
    'Mir',
    'Tel',
    'Bor',
    'Quil',
    'Pan',
    'Ost',
    'Lep',
    'Gal',
    'Dru',
    'Hesp',
    'Nim',
    'Vor',
    'Cal',
    'Tris',
    'Ept',
    'Orn',
    'Sil',
    'Umb',
    'Rhab',
    'Phil',
  ],
  GENUS2 = ['odon', 'opus', 'ella', 'ichus', 'othera', 'ania', 'ossus', 'urus', 'aspis', 'omys', 'inax', 'oceras', 'orhinus', 'idium'];
const EPI: Record<string, string> = {
  'long-necked': 'altus',
  huge: 'ingens',
  tiny: 'minimus',
  armoured: 'loricatus',
  spiny: 'spinosus',
  woolly: 'lanatus',
  'web-footed': 'palmatus',
  gliding: 'volans',
  crested: 'cristatus',
  glowing: 'lucens',
  'strong-jawed': 'mandibularis',
  'long-legged': 'gracilis',
  'short-legged': 'humilis',
  'big-eyed': 'oculatus',
  'big-eared': 'auritus',
  'long-tailed': 'caudatus',
  'long-snouted': 'nasutus',
  'night-walking': 'nocturnus',
  noisy: 'clamosus',
  'long-bodied': 'elongatus',
};
/** relatives share a genus, as they should */
export const latin = (s: Pick<Species, 'id' | 'first'>, root: number, seed: number) => {
  const r = new Luck(seed, root, 'genus'),
    f = marks(s.first),
    q = new Luck(seed, s.id, 'epithet');
  return (
    r.pick(GENUS1) +
    r.pick(GENUS2) +
    ' ' +
    (f.length ? EPI[f[0]] : q.pick(['vulgaris', 'modestus', 'placidus', 'insularis', 'solitus', 'dubius', 'ignotus', 'communis']))
  );
};
const H1 = [
    'Apple',
    'Bracken',
    'Copper',
    'Dun',
    'Elder',
    'Fox',
    'Gorse',
    'Hazel',
    'Ivy',
    'Juniper',
    'Kettle',
    'Larks',
    'Marl',
    'Nettle',
    'Oat',
    'Penny',
    'Quill',
    'Rook',
    'Sorrel',
    'Thistle',
    'Under',
    'Vetch',
    'Whistle',
    'Yarrow',
    'Ash',
    'Birch',
    'Clover',
    'Drift',
    'Fern',
    'Hollow',
  ],
  H2 = [
    'worth',
    'by',
    'combe',
    'field',
    'ley',
    'stone',
    'wick',
    'thorpe',
    'bourne',
    'mere',
    'down',
    'shaw',
    'croft',
    'ridge',
    'well',
    'gate',
    'holt',
    'water',
  ];
export const houseName = (id: number, seed: number) => {
  const n = H1.length * H2.length,
    k = (id * 211 + seed * 37) % n,
    r = Math.floor(id / n);
  return (
    ['', 'Nether ', 'Upper ', 'Little ', 'Great ', 'Old ', 'New ', 'Far ', 'Long ', 'High ', 'East ', 'West '][r % 12] +
    H1[k % H1.length] +
    H2[Math.floor(k / H1.length)]
  );
};
const FIRST = [
  'Alba',
  'Barnaby',
  'Clementine',
  'Dorrit',
  'Edgar',
  'Flora',
  'Gideon',
  'Hettie',
  'Ignatius',
  'Juno',
  'Kit',
  'Lottie',
  'Mabel',
  'Ned',
  'Olive',
  'Percy',
  'Queenie',
  'Rufus',
  'Sybil',
  'Tobias',
  'Una',
  'Victor',
  'Winnie',
  'Xanthe',
  'Yorick',
  'Zelda',
  'Agnes',
  'Bertie',
  'Cora',
  'Digby',
  'Enid',
  'Fergus',
  'Gwen',
  'Horace',
  'Iris',
  'Jasper',
  'Kitty',
  'Linus',
  'Myrtle',
  'Nell',
  'Otto',
  'Pearl',
  'Quentin',
  'Rosie',
  'Silas',
  'Tilly',
  'Ursula',
  'Vera',
  'Wilf',
  'Zeb',
];
export const firstName = (id: number, seed: number) => FIRST[hash32(seed, id) % FIRST.length];
export const causeOf = (c: number) =>
  ['of hunger', 'of old age', 'in the jaws of a hunter', 'of disease', 'of cold', 'of heat', 'by drowning', 'in a catastrophe'][c] ??
  'of causes unknown';
void CAUSES;

/** trait changes in words: gene, up-word, down-word, noun, plus the plain verb phrase for a rise and a fall */
export const TRAIT: { g: number; noun: string; up: string; down: string; big: string; small: string; one?: boolean }[] = [
  { g: G.size, noun: 'bodies', up: 'larger', down: 'smaller', big: 'large', small: 'small' },
  { g: G.neck, noun: 'necks', up: 'longer', down: 'shorter', big: 'long', small: 'short' },
  { g: G.legLen, noun: 'legs', up: 'longer', down: 'shorter', big: 'long', small: 'short' },
  { g: G.tail, noun: 'tails', up: 'longer', down: 'shorter', big: 'long', small: 'short' },
  { g: G.jaws, noun: 'jaws', up: 'heavier', down: 'lighter', big: 'heavy', small: 'light' },
  { g: G.armour, noun: 'armour', up: 'thicker', down: 'thinner', big: 'thick', small: 'thin', one: true },
  { g: G.spines, noun: 'spines', up: 'longer', down: 'shorter', big: 'long', small: 'short' },
  { g: G.fur, noun: 'fur', up: 'thicker', down: 'thinner', big: 'thick', small: 'thin', one: true },
  { g: G.eyes, noun: 'eyes', up: 'larger', down: 'smaller', big: 'large', small: 'small' },
  { g: G.ears, noun: 'ears', up: 'larger', down: 'smaller', big: 'large', small: 'small' },
  { g: G.web, noun: 'webbed feet', up: 'broader', down: 'narrower', big: 'broad', small: 'narrow' },
  { g: G.glide, noun: 'gliding skin', up: 'wider', down: 'narrower', big: 'wide', small: 'narrow', one: true },
  { g: G.crest, noun: 'crests', up: 'taller', down: 'lower', big: 'tall', small: 'low' },
  { g: G.glow, noun: 'glow', up: 'brighter', down: 'dimmer', big: 'bright', small: 'dim', one: true },
  { g: G.diet, noun: 'taste for meat', up: 'stronger', down: 'weaker', big: 'strong', small: 'weak', one: true },
  { g: G.clutch, noun: 'litters', up: 'larger', down: 'smaller', big: 'large', small: 'small' },
  { g: G.longevity, noun: 'lives', up: 'longer', down: 'shorter', big: 'long', small: 'short' },
  { g: G.nocturnal, noun: 'nights out', up: 'longer', down: 'shorter', big: 'long', small: 'short' },
  { g: G.light, noun: 'coats', up: 'paler', down: 'darker', big: 'pale', small: 'dark' },
  { g: G.voice, noun: 'voices', up: 'louder', down: 'softer', big: 'loud', small: 'soft' },
  { g: G.snout, noun: 'snouts', up: 'longer', down: 'shorter', big: 'long', small: 'short' },
  { g: G.elong, noun: 'backs', up: 'longer', down: 'shorter', big: 'long', small: 'short' },
];
export const traitOf = (g: number) => TRAIT.find(t => t.g === g);
void NG;
/** one sentence that introduces an animal */
export function sketch(m: ArrayLike<number>, biome: number[], meat?: number): string {
  const f = marks(m).slice(0, 2),
    legs = m[G.legs];
  void legs;
  const d = diet(m, meat);
  return `${an([...f, colour(m)].join(', '))} ${d} of ${place(home(biome))}`;
}
