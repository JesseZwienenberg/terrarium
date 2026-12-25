// Interventions. Each says exactly what will physically happen, and never what evolution will do with it.
import type { Input } from '../contracts/index.ts';
import { N, NC, NG, G, GLEN } from '../contracts/index.ts';
import type { World } from './world.ts';
import { clamp, fromB64 } from './math.ts';
import { next } from './rng.ts';
import { STOCK } from './stock.ts';

export type Family = 'climate' | 'water' | 'land' | 'plants' | 'disease' | 'arrivals' | 'light' | 'strange';
export interface Card {
  id: string;
  family: Family;
  name: string;
  text: string;
  gens: number;
  law?: string;
  /** player picks a spot on the island */ aim?: boolean;
  apply: (w: World, i: Extract<Input, { k: 'card' }>) => void;
}
const spot = (w: World, i: { x?: number; y?: number }, ok: (c: number) => boolean): [number, number] => {
  if (i.x !== undefined && i.y !== undefined) return [i.x, i.y];
  const r = w.rs[4];
  for (let k = 0; k < 600; k++) {
    const c = Math.floor(next(r) * NC);
    if (w.inside[c] && ok(c)) return [c % N, (c / N) | 0];
  }
  return [32, 32];
};
const dry = (w: World) => (c: number) => w.water[c] < 0.05 && w.gr[c] < 1.6;
const common = (w: World) => {
  let b = -1,
    n = 0;
  for (const s of w.species)
    if (s.n > n) {
      n = s.n;
      b = s.id;
    }
  return b;
};
const line = (w: World, x0: number, y0: number, x1: number, y1: number, r: number, f: (c: number, k: number) => void) => {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / (r * 0.5)) + 1,
    done = new Set<number>();
  for (let k = 0; k <= n; k++)
    w.around(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, r, (c, q) => {
      if (!done.has(c)) {
        done.add(c);
        f(c, q);
      }
    });
};
const set = (w: World, c: number, h: number) => {
  w.h0[c] = h;
  w.gr[c] = h + w.heap[c];
};

export const CARDS: Card[] = [
  /* climate */
  {
    id: 'warm',
    family: 'climate',
    name: 'A warm spell',
    text: 'The whole island is warmer for 80 generations: about as much as walking from the hilltop to the beach.',
    gens: 80,
    apply: w => w.addMod('temp', 0.13, 80),
  },
  {
    id: 'cold',
    family: 'climate',
    name: 'A cold snap',
    text: 'The whole island is colder for 80 generations. Snow lies lower on the hills.',
    gens: 80,
    apply: w => w.addMod('temp', -0.13, 80),
  },
  {
    id: 'winters',
    family: 'climate',
    name: 'Hard winters',
    text: 'For 120 generations summers are hotter and winters colder than usual. The average stays the same.',
    gens: 120,
    apply: w => w.addMod('season', 3, 120),
  },
  {
    id: 'even',
    family: 'climate',
    name: 'The even years',
    text: 'For 120 generations there are no seasons at all, and no winter to stop an illness: every disease is almost twice as strong.',
    gens: 120,
    apply: w => {
      w.addMod('season', 0, 120);
      w.addMod('clean', 1.8, 120);
    },
  },
  {
    id: 'ashcloud',
    family: 'climate',
    name: 'A veil of ash',
    text: 'Fine ash hangs in the air. It is dimmer and a little cooler for about 40 generations.',
    gens: 40,
    apply: w => {
      w.ashT = Math.max(w.ashT, 0.75);
    },
  },
  /* water */
  {
    id: 'drought',
    family: 'water',
    name: 'Drought',
    text: 'Far less rain for 90 generations. The soil dries, the streams run thin and the mud cracks.',
    gens: 90,
    apply: w => {
      w.addMod('rain', -0.38, 90);
      w.addMod('spring', 0.35, 90);
    },
  },
  {
    id: 'rains',
    family: 'water',
    name: 'The long rains',
    text: 'Much more rain for 90 generations. Low ground turns to marsh and the streams run full.',
    gens: 90,
    apply: w => {
      w.addMod('rain', 0.32, 90);
      w.addMod('spring', 1.8, 90);
    },
  },
  {
    id: 'rise',
    family: 'water',
    name: 'The sea comes in',
    text: 'The water rises for 120 generations, then goes back. Low coast lies under water.',
    gens: 120,
    apply: w => {
      w.addMod('sea', 0.28, 120);
      w.ev('seaRise');
    },
  },
  {
    id: 'fall',
    family: 'water',
    name: 'The sea draws back',
    text: 'The water falls for 120 generations, then returns. Lagoon floors lie bare and can be crossed.',
    gens: 120,
    apply: w => {
      w.addMod('sea', -0.4, 120);
      w.ev('seaFall');
    },
  },
  {
    id: 'spring',
    family: 'water',
    name: 'A new spring',
    text: 'Water starts to well up at one spot, for good. It finds its own way down.',
    gens: 0,
    aim: true,
    apply: (w, i) => {
      const [x, y] = spot(w, i, c => w.gr[c] > 0.5 && w.gr[c] < 1.6 && w.water[c] < 0.05);
      w.springs = Int32Array.from([...w.springs, (y | 0) * N + (x | 0)]);
    },
  },
  /* land */
  {
    id: 'bridge',
    family: 'land',
    name: 'A causeway',
    text: 'A broad, low strip of land rises through the middle of the island’s largest water. It stays. For 200 generations the still water behind it feeds only half as many water plants.',
    gens: 0,
    apply: w => {
      let sx = 0,
        sy = 0,
        n = 0;
      for (let c = 0; c < NC; c++)
        if (w.inside[c] && w.gr[c] < w.sea - 0.5) {
          sx += c % N;
          sy += (c / N) | 0;
          n++;
        }
      if (!n) return;
      sx /= n;
      sy /= n;
      const dx = sx - 32,
        dy = sy - 32,
        l = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      line(w, sx - (dy / l) * 17, sy + (dx / l) * 17, sx + (dy / l) * 17, sy - (dx / l) * 17, 5, (c, k) => {
        if (w.h0[c] < 0.22) set(w, c, w.h0[c] + (0.24 - w.h0[c]) * clamp(k * 1.8));
      });
      w.addMod('algae', 0.5, 200);
    },
  },
  {
    id: 'ravine',
    family: 'land',
    name: 'A ravine opens',
    text: 'The ground splits from coast to coast. The crack is deep, and it fills with water. It stays.',
    gens: 0,
    apply: (w, i) => {
      const r = w.rs[4],
        a = next(r) < 0.5;
      const o = 26 + next(r) * 12,
        p = 26 + next(r) * 12;
      line(w, a ? o : 3, a ? 3 : o, a ? p : 60, a ? 60 : p, 2, (c, k) => {
        if (k > 0.15) set(w, c, Math.min(w.h0[c], w.h0[c] + (-0.5 - w.h0[c]) * clamp(k * 1.6)));
      });
      void i;
    },
  },
  {
    id: 'ridge',
    family: 'land',
    name: 'A wall of rock',
    text: 'A steep ridge pushes up across the island. It can be climbed, at a price. It stays.',
    gens: 0,
    apply: w => {
      const r = w.rs[4],
        a = next(r) < 0.5,
        o = 24 + next(r) * 16,
        p = 24 + next(r) * 16;
      line(w, a ? o : 4, a ? 4 : o, a ? p : 60, a ? 60 : p, 2.6, (c, k) => {
        if (w.gr[c] > w.sea - 0.2) set(w, c, w.h0[c] + 1.7 * k);
      });
    },
  },
  {
    id: 'slide',
    family: 'land',
    name: 'Landslide',
    text: 'A hillside comes down. Everything growing there is buried, and loose fertile soil is left behind.',
    gens: 0,
    aim: true,
    apply: (w, i) => {
      const [x, y] = spot(w, i, c => w.gr[c] > 0.9);
      w.around(x, y, 8, (c, k) => {
        w.burn(c, k);
        set(w, c, w.h0[c] * (1 - 0.35 * k));
        w.nutr[c] = Math.min(1.4, w.nutr[c] + 0.6 * k);
      });
      for (let j = 0, e = w.hi; j < e; j++) if (w.alive[j] && (w.x[j] - x) * (w.x[j] - x) + (w.y[j] - y) * (w.y[j] - y) < 16) w.die(j, 7);
    },
  },
  {
    id: 'level',
    family: 'land',
    name: 'The hills wear down',
    text: 'All high ground loses a third of its height. Passes open. It stays.',
    gens: 0,
    apply: w => {
      for (let c = 0; c < NC; c++) if (w.inside[c] && w.h0[c] > 0.7) set(w, c, 0.7 + (w.h0[c] - 0.7) * 0.6);
    },
  },
  /* plants */
  {
    id: 'fire',
    family: 'plants',
    name: 'Wildfire',
    text: 'A third of the island burns, trees and grass alike. The ash feeds the soil.',
    gens: 0,
    apply: (w, i) => {
      const [x, y] = spot(w, i, c => w.trees[c] > 0.25);
      w.around(x, y, 19, (c, k) => {
        if (w.water[c] < 0.05) {
          w.burn(c, clamp(k * 1.6));
          w.nutr[c] = Math.min(1.4, w.nutr[c] + 0.3 * k);
          w.ash[c] = Math.max(w.ash[c], 0.6 * k);
        }
      });
    },
  },
  {
    id: 'blight',
    family: 'plants',
    name: 'Grass blight',
    text: 'Grass grows at two fifths of its usual pace for 80 generations. Trees and water plants are untouched.',
    gens: 80,
    apply: w => w.addMod('grass', 0.4, 80),
  },
  {
    id: 'seeds',
    family: 'plants',
    name: 'A pocketful of tree seeds',
    text: 'Forest takes root on open ground at one spot, for good, wherever the soil is moist enough.',
    gens: 0,
    aim: true,
    apply: (w, i) => {
      const [x, y] = spot(w, i, dry(w));
      w.around(x, y, 11, (c, k) => {
        w.treeCap[c] = Math.max(w.treeCap[c], clamp(k * 1.5));
      });
    },
  },
  {
    id: 'leaf',
    family: 'plants',
    name: 'Leaf canker',
    text: 'Trees grow at a third of their usual pace for 80 generations. High leaves become scarce.',
    gens: 80,
    apply: w => w.addMod('trees', 0.33, 80),
  },
  {
    id: 'bloom',
    family: 'plants',
    name: 'A bloom in the shallows',
    text: 'Water plants grow twice as fast for 100 generations.',
    gens: 100,
    apply: w => w.addMod('algae', 2, 100),
  },
  {
    id: 'tubers',
    family: 'plants',
    name: 'Fat roots',
    text: 'In dry ground, roots grow at three times their usual pace for 100 generations. They must be dug for.',
    gens: 100,
    apply: w => w.addMod('roots', 3, 100),
  },
  {
    id: 'manure',
    family: 'plants',
    name: 'A dressing of bone meal',
    text: 'All soil is made richer at once. The effect wears off slowly.',
    gens: 40,
    apply: w => {
      for (let c = 0; c < NC; c++) w.nutr[c] = Math.min(1.4, w.nutr[c] + 0.5);
    },
  },
  /* disease */
  {
    id: 'fever',
    family: 'disease',
    name: 'A fever',
    text: 'Over a dozen animals of the commonest species fall ill at once. The disease fits its scent, and spreads by touch to animals that smell alike.',
    gens: 0,
    apply: w => {
      ill(w, common(w), 14);
    },
  },
  {
    id: 'pox',
    family: 'disease',
    name: 'A stray pox',
    text: 'Three animals picked at random fall ill with a disease that is slower to kill, each its own strain.',
    gens: 0,
    apply: w => {
      for (let k = 0; k < 3; k++) {
        const h = w.pick(w.rs[3]);
        if (h >= 0) w.outbreak(h, 0.45, 0.45);
      }
    },
  },
  {
    id: 'clean',
    family: 'disease',
    name: 'Clean, dry air',
    text: 'For 120 generations diseases spread and hurt at a fifth of their usual strength. It also rains a good deal less.',
    gens: 120,
    apply: w => {
      w.addMod('clean', 0.2, 120);
      w.addMod('rain', -0.16, 120);
    },
  },
  /* arrivals */
  {
    id: 'raft',
    family: 'arrivals',
    name: 'Strangers on a raft',
    text: 'Forty animals of a kind this island does not know wash ashore. They bring a cough that the commonest species here has never met.',
    gens: 0,
    apply: w => {
      const s = common(w);
      arrive(w, 'graze');
      ill(w, s, 12);
    },
  },
  {
    id: 'hunters',
    family: 'arrivals',
    name: 'Teeth on a raft',
    text: 'Twenty-four meat-eating animals from another island wash ashore.',
    gens: 0,
    apply: w => arrive(w, 'hunt'),
  },
  {
    id: 'cousins',
    family: 'arrivals',
    name: 'Distant cousins',
    text: 'Forty descendants of this island’s own first settlers return. They have been elsewhere for a long time, and every species here catches something from them.',
    gens: 0,
    apply: w => {
      const g = w.bank.length ? fromB64(w.bank[0]) : fromB64(STOCK.graze[0]);
      const r = w.rs[5];
      for (let k = 0; k < NG; k++) g[k] = clamp(g[k] + (next(r) - 0.5) * 50, 0, 255);
      const here = [...new Set(w.sp.subarray(0, w.hi).filter((_, i) => w.alive[i]))];
      const sp = w.found(g, 40);
      w.ev('arrival', { sp, v: 40 });
      for (const s of here) ill(w, s, 5);
    },
  },
  /* light */
  {
    id: 'longnights',
    family: 'light',
    name: 'Long nights',
    text: 'For 100 generations four fifths of every day is dark. Plants grow more slowly.',
    gens: 100,
    apply: w => {
      w.addMod('daylen', -0.3, 100);
      w.addMod('grass', 0.8, 100);
    },
  },
  {
    id: 'white',
    family: 'light',
    name: 'White nights',
    text: 'For 100 generations four fifths of every day is light, and it is warmer for it.',
    gens: 100,
    apply: w => {
      w.addMod('daylen', 0.3, 100);
      w.addMod('temp', 0.07, 100);
    },
  },
  {
    id: 'dim',
    family: 'light',
    name: 'A smoked glass',
    text: 'The dome lets through half the light for 60 generations. Eyes see less and plants grow more slowly.',
    gens: 60,
    apply: w => w.addMod('light', 0.5, 60),
  },
  /* strange */
  {
    id: 'spark',
    family: 'strange',
    name: 'A humming in the glass',
    text: 'Children differ from their parents three times as much as usual, for 80 generations.',
    gens: 80,
    law: 'mutation',
    apply: w => w.addMod('mut', 3, 80),
  },
  {
    id: 'heavy',
    family: 'strange',
    name: 'Heavy days',
    text: 'Everything weighs more for 80 generations. Walking is slower and gliding hardly works.',
    gens: 80,
    apply: w => w.addMod('heavy', 0.9, 80),
  },
  {
    id: 'hush',
    family: 'strange',
    name: 'The hush',
    text: 'Sound carries only a quarter as far for 100 generations.',
    gens: 100,
    apply: w => {
      w.addMod('hush', 0.25, 100);
    },
  },
  {
    id: 'noscent',
    family: 'strange',
    name: 'A wind without smells',
    text: 'Scent trails fade before anyone can follow them, for 100 generations.',
    gens: 100,
    apply: w => w.addMod('scent', 0.05, 100),
  },
  {
    id: 'buoyant',
    family: 'strange',
    name: 'Thick water',
    text: 'Everything floats better for 120 generations. Even poor swimmers can cross.',
    gens: 120,
    apply: w => w.addMod('swim', 2.5, 120),
  },
];
/** Several animals of one species fall ill with a new disease that fits their scent. */
function ill(w: World, species: number, count: number) {
  const l: number[] = [];
  for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.sp[i] === species) l.push(i);
  for (let k = 0; k < count && l.length; k++) {
    const h = l[Math.floor(next(w.rs[3]) * l.length)];
    if (k === 0) w.outbreak(h, 0.85, 0.52);
    else if (!w.inf[h]) w.infect(h, w.strains[w.strains.length - 1]);
  }
}
function arrive(w: World, kind: 'graze' | 'hunt') {
  const l = STOCK[kind],
    g = fromB64(l[Math.floor(next(w.rs[4]) * l.length)]);
  if (g.length !== GLEN) return;
  if (kind === 'graze') g[G.hue] = Math.floor(next(w.rs[4]) * 256);
  const n = kind === 'graze' ? 40 : 24;
  w.ev('arrival', { sp: w.found(g, n), v: n, s: kind });
}
export const CARD_BY_ID = new Map(CARDS.map(c => [c.id, c]));
