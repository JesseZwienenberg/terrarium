// Evolves founder genomes from random brains with the same simulation, under gentle conditions.
// How: a rich, disease-free Firstholm. While fewer than 150 animals live, new ones are added: random genomes at first,
// and mutated copies of the animals with most children as soon as any exist. Nothing is scripted; a lineage only gets here by surviving and breeding.
import { World } from '../src/sim/world.ts';
import { G, GLEN, GEN_TICKS, NG, SIG } from '../src/contracts/index.ts';
import { fromB64, toB64, clamp } from '../src/sim/math.ts';
import { next, seedStream, gauss } from '../src/sim/rng.ts';

export function evolveFounder(
  seed: number,
  gens: number,
  kind: 'graze' | 'hunt',
  log = false,
  preyG?: string[],
  plan: Partial<Record<keyof typeof G, number>> = {},
  brain?: string,
): { g: string; ok: boolean; pop: number } {
  const w = new World({ seed, gentle: true, island: 'firstholm' }),
    r = seedStream(seed, 99);
  w.rules.seedBank = 0;
  if (preyG) for (const k of ['grow', 'treeGrow', 'algGrow', 'rootGrow'] as const) w.rules[k] *= 0.3;
  const fresh = () => {
    const g = new Uint8Array(GLEN);
    for (let k = 0; k < GLEN; k++) g[k] = k < NG ? next(r) * 256 : clamp(128 + gauss(r) * 26, 0, 255);
    // founders are plain creatures: small, four-legged, modest ornament
    const set = (k: keyof typeof G, v: number, s = 14) => {
      g[G[k]] = clamp(v + gauss(r) * s, 0, 255);
    };
    set('size', 70);
    set('elong', 100);
    set('neck', 60);
    set('legs', 120, 8);
    set('legLen', 110);
    set('tail', 90);
    set('armour', 15);
    set('spines', 12);
    set('fur', 90);
    set('eyes', 110);
    set('ears', 100);
    set('web', 25);
    set('glide', 10);
    set('crest', 20);
    set('glow', 12);
    set('patContrast', 60);
    set('tempPref', 140);
    set('nocturnal', 90);
    set('clutch', 90);
    set('care', 80);
    set('maturity', 80);
    set('longevity', 110);
    set('nose', 90);
    set('choosy', 60);
    for (const [k, v] of Object.entries(plan)) set(k as keyof typeof G, v!);
    set('jaws', kind === 'hunt' ? 170 : 40);
    set('diet', kind === 'hunt' ? 200 : 30);
    return g;
  };
  const best: { v: number; g: Uint8Array }[] = [];
  const base = fresh();
  if (brain) {
    const b = base.slice();
    b.set(fromB64(brain).subarray(NG), NG);
    best.push({ v: 50, g: b });
  }
  const put = (g: Uint8Array, s = 1) => {
    for (let k = 0; k < 30; k++) {
      const x = 4 + next(r) * 56,
        y = 4 + next(r) * 56,
        c = w.cell(x, y);
      if (w.inside[c] && w.water[c] < 0.05) {
        const i = w.spawn(g, 0, x, y, 0.8, 0.5, 0, 0, 0, s);
        if (i >= 0) w.born[i] = w.tick - 40;
        return;
      }
    }
  };
  w.newSpecies(0, 'founder', base);
  let stable = 0;
  if (preyG) for (const p of preyG) w.found(fromB64(p), 40);
  const mine = () => {
    let n = 0;
    for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.sp[i] === 1) n++;
    return n;
  };
  for (let g = 0; g < gens * 10 && stable < gens; g++) {
    for (let t = 0; t < GEN_TICKS; t++) {
      if (t % 30 === 0) {
        for (let i = 0; i < w.hi; i++)
          if (w.alive[i] && w.sp[i] === 1 && (w.kids[i] > 0 || w.tick - w.born[i] > 200)) {
            const v = w.kids[i] * 100 + (w.tick - w.born[i]) * 0.1 + w.kills[i] * 40;
            if (best.length < 30 || v > best[best.length - 1].v) {
              if (!best.some(b => b.v === v)) {
                best.push({ v, g: w.genome.slice(i * GLEN, i * GLEN + GLEN) });
                best.sort((a, b) => b.v - a.v);
                best.length = Math.min(30, best.length);
              }
            }
          }
        const need = (preyG ? 50 : 150) - mine();
        if (need > 0) {
          stable = 0;
          for (let k = 0; k < Math.min(12, need); k++) {
            let q: Uint8Array;
            if (best.length && next(r) < 0.85) {
              q = best[Math.floor(next(r) * next(r) * best.length)].g.slice();
              for (let j = NG; j < GLEN; j++) if (next(r) < 0.08) q[j] = clamp(q[j] + gauss(r) * 22, 0, 255);
            } else {
              q = fresh();
              for (let j = 0; j < NG; j++) q[j] = clamp(base[j] + gauss(r) * 6, 0, 255);
            }
            put(q);
          }
        }
      }
      // hunters learn on carrion: the drops thin out as they find their feet
      if (kind === 'hunt' && t % 6 === 0 && next(r) < 0.9 * Math.max(0.1, 1 - g / 60)) {
        const c = Math.floor(next(r) * 4096);
        if (w.inside[c] && w.water[c] < 0.05) {
          w.meat[c] += 1.2;
        }
      }
      w.step();
    }
    if (preyG) {
      let n = 0;
      for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.sp[i] !== 1) n++;
      if (n < 90) for (const p of preyG) w.found(fromB64(p), 25);
      if (mine() < 20) stable = 0;
      else stable++;
    } else if (w.n >= 150) stable++;
    if (log && g % 20 === 0) {
      const s = w.recs[w.recs.length - 1].sp.find(s => s.id === 1);
      console.log(
        kind,
        seed,
        'g',
        g,
        'pop',
        w.n,
        'mine',
        mine(),
        'stable',
        stable,
        'best',
        best[0]?.v | 0,
        'births',
        s?.births,
        'deaths',
        s?.deaths.join(),
        'meat',
        s?.meat,
      );
    }
    if (g === (preyG ? 160 : 260) && stable < 3) break;
    w.recs.length = 0;
    w.evs.length = 0;
  }
  const s = w.species[0];
  void SIG;
  return { g: s.genome, ok: stable >= gens, pop: mine() };
}

/** Second lesson: a body plan with a grazer's evolved brain learns its own trade under normal rules. Only the genes that define the trade are held still. */
export function school(
  name: string,
  seed: number,
  gens: number,
  brain: string,
  prey: string[],
  log = false,
): { g: string; pop: number; helped: number } {
  const { plan, kind } = PLANS[name],
    r = seedStream(seed, 98),
    w = new World({ seed }),
    hunt = kind === 'hunt';
  w.rules.disease = 0;
  w.events = false;
  w.rules.seedBank = 0;
  const cost = w.rules.cost;
  const g0 = fromB64(brain);
  {
    const base = fromB64(evolveFounder(seed, 0, kind, false, undefined, plan).g);
    g0.set(base.subarray(0, NG));
  }
  let best: { v: number; g: Uint8Array }[] = [{ v: 1, g: g0 }],
    helped = 0;
  const ours = new Set<number>([w.found(g0, 50)]);
  const hold: (keyof typeof G)[] = ['size', 'neck', 'legs', 'legLen', 'web', 'jaws', 'diet', 'glide', 'armour'];
  for (const k of hold) w.freeze.push([G[k], g0[G[k]], 1]);
  const mine = () => {
    let n = 0;
    for (const s of w.species) {
      if (ours.has(s.parent)) ours.add(s.id);
      if (ours.has(s.id)) n += s.n;
    }
    return n;
  };
  for (let g = 0; g < gens; g++) {
    const ease = Math.max(0, 1 - g / (gens * 0.6));
    w.rules.cost = cost * (1 - 0.4 * ease);
    for (let t = 0; t < GEN_TICKS; t++) {
      if (t % 50 === 0) {
        for (let i = 0; i < w.hi; i++)
          if (w.alive[i] && ours.has(w.sp[i])) {
            const v = w.kids[i] * 100 + w.kills[i] * 60 + (w.tick - w.born[i]) * 0.1;
            if (v > 60 && (best.length < 40 || v > best[best.length - 1].v)) {
              best.push({ v, g: w.genome.slice(i * GLEN, i * GLEN + GLEN) });
              best.sort((a, b) => b.v - a.v);
              best.length = Math.min(best.length, 40);
            }
          }
        let need = 40 - mine();
        if (need > 0) helped += need;
        while (need-- > 0) {
          const q = best[Math.floor(next(r) * next(r) * best.length)].g.slice();
          for (let j = NG; j < GLEN; j++) if (next(r) < 0.06) q[j] = clamp(q[j] + gauss(r) * 18, 0, 255);
          for (let k = 0; k < 40; k++) {
            const x = 4 + next(r) * 56,
              y = 4 + next(r) * 56,
              c = w.cell(x, y);
            if (w.inside[c] && w.water[c] < 0.05) {
              const p = w.spawn(q, 0, x, y, 1.2, 1, 0, 0, 0, 1);
              if (p >= 0) w.born[p] = w.tick - 60;
              break;
            }
          }
        }
        if (hunt) {
          if (w.n - mine() < 110) for (const p of prey) w.found(fromB64(p), 20);
        }
      }
      if (hunt && t % 5 === 0 && next(r) < ease) {
        const c = Math.floor(next(r) * 4096);
        if (w.inside[c] && w.water[c] < 0.05) w.meat[c] += 1;
      }
      w.step();
    }
    if (g % 12 === 0) for (const b of best) b.v *= 0.6;
    if (log && g % 10 === 0) {
      let k = 0;
      for (const s of w.recs[w.recs.length - 1].sp) if (ours.has(s.id)) k += s.kills;
      console.log(name, seed, 'g', g, 'mine', mine(), 'pop', w.n, 'helped', helped, 'kills', k);
    }
    if (g < gens * 0.6) helped = 0;
    w.recs.length = 0;
    w.evs.length = 0;
  }
  const b = [...ours].map(s => w.spById.get(s)!).sort((a, b) => b.n - a.n)[0];
  return { g: b.n > 5 ? b.genome : toB64(best[0].g), pop: mine(), helped };
}
/** Four body plans that a small island could plausibly be settled by. Genes are free to leave them at once. */
const PLANS: Record<string, { kind: 'graze' | 'hunt'; plan: Partial<Record<keyof typeof G, number>> }> = {
  grazer: {
    kind: 'graze',
    plan: { size: 60, neck: 30, hue: 28, sat: 150, light: 150, hue2: 40, pattern: 40, fur: 110, tail: 70, elong: 80, callPitch: 120 },
  },
  browser: {
    kind: 'graze',
    plan: {
      size: 100,
      neck: 150,
      legLen: 170,
      hue: 245,
      sat: 120,
      light: 165,
      hue2: 230,
      pattern: 120,
      tail: 110,
      elong: 120,
      callPitch: 60,
    },
  },
  wader: {
    kind: 'graze',
    plan: {
      size: 55,
      neck: 70,
      web: 170,
      legLen: 100,
      hue: 150,
      sat: 130,
      light: 140,
      hue2: 110,
      pattern: 200,
      fur: 30,
      tail: 130,
      elong: 150,
      callPitch: 190,
    },
  },
  hunter: {
    kind: 'hunt',
    plan: {
      size: 85,
      neck: 50,
      legLen: 150,
      hue: 10,
      sat: 170,
      light: 110,
      hue2: 20,
      pattern: 80,
      tail: 150,
      elong: 140,
      eyes: 150,
      callPitch: 90,
    },
  },
};
if (process.argv[1].endsWith('founders.ts')) {
  const fs = await import('node:fs');
  const brains = (k: string) =>
    fs
      .readdirSync('.cache/founders')
      .filter(f => f.startsWith(k))
      .map(f => fs.readFileSync('.cache/founders/' + f, 'utf8'));
  const [, , name = 'grazer', s0 = '1', n = '4', g = '30'] = process.argv;
  fs.mkdirSync('.cache/founders', { recursive: true });
  const prey =
    name === 'hunter'
      ? ['grazer', 'browser', 'wader'].flatMap(k =>
          fs
            .readdirSync('.cache/founders')
            .filter(f => f.startsWith(k))
            .slice(0, 1)
            .map(f => fs.readFileSync('.cache/founders/' + f, 'utf8')),
        )
      : undefined;
  if (process.env.SCHOOL) {
    fs.mkdirSync('.cache/school', { recursive: true });
    const pool = brains('grazer'),
      prey = fs
        .readdirSync('.cache/school')
        .filter(f => !f.startsWith('hunter'))
        .map(f => fs.readFileSync('.cache/school/' + f, 'utf8'));
    for (let s = +s0; s < +s0 + +n; s++) {
      const r = school(name, s, +g, pool[s % pool.length], prey.slice(0, 3), process.env.LOG === '1');
      console.log(name, s, 'pop', r.pop, 'helped late', r.helped);
      if (r.helped < (name === 'hunter' ? 700 : 100)) fs.writeFileSync(`.cache/school/${name}-${s}`, r.g);
    }
    process.exit(0);
  }
  for (let s = +s0; s < +s0 + +n; s++) {
    const P = PLANS[name],
      r = evolveFounder(
        s,
        +g,
        P.kind,
        process.env.LOG === '1',
        prey,
        P.plan,
        name === 'grazer' ? undefined : brains('grazer')[s % brains('grazer').length],
      );
    console.log(name, s, r.ok, r.pop);
    if (r.ok) {
      fs.writeFileSync(`.cache/founders/${name}-${s}`, r.g);
    }
  }
}
