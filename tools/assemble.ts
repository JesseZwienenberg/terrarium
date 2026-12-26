// Step two of the founders: the separate lineages learn to live together. A lineage that nearly dies out is topped up
// from its own last genome, less and less often, until all four hold their own. The survivors are the shipped founders.
import fs from 'node:fs';
import { World } from '../src/sim/world.ts';
import { G, GLEN, NG } from '../src/contracts/index.ts';
import { fromB64, toB64 } from '../src/sim/math.ts';
import { geneDistance, develop, NPH, PH } from '../src/sim/body.ts';
const [, , seed = '1', gens = '150', island = 'firstholm', src = '.cache/school'] = process.argv;
const from = src.endsWith('.json') ? (JSON.parse(fs.readFileSync(src, 'utf8')) as { g: string[]; k: string[] }) : null;
const files = from ? from.k : fs.readdirSync(src).sort(),
  kinds = ['grazer', 'browser', 'wader', 'digger', 'hunter'].filter(k => files.some(f => f.startsWith(k)));
const line = kinds.map(k => {
  const l = files.filter(f => f.startsWith(k));
  const g = fromB64(from ? from.g[from.k.indexOf(k)] : fs.readFileSync(`${src}/${l[+seed % l.length]}`, 'utf8'));
  return { k, home: g.slice(0, NG), last: g, helped: 0, late: 0 };
});
const w = new World({ seed: +seed, island });
w.rules.disease = 0;
w.events = false;
w.rules.seedBank = 0;
const intake = w.rules.intake;
const tag = new Map<number, number>();
const best = (sp: number) => {
  let b = -1,
    v = -1;
  for (let i = 0; i < w.hi; i++)
    if (w.alive[i] && w.sp[i] === sp && w.kids[i] > v) {
      v = w.kids[i];
      b = i;
    }
  return b;
};
const lineOf = (sp: number): number => {
  let s = w.spById.get(sp);
  while (s && !tag.has(s.id)) s = w.spById.get(s.parent);
  return s ? tag.get(s.id)! : -1;
};
const dead = kinds.map(() => new Array(8).fill(0)),
  ate = kinds.map(() => kinds.map(() => 0));
for (let g = 0; g < +gens; g++) {
  const ease = Math.max(0, 1 - g / (+gens * 0.5));
  w.rules.cost = 0.75 - 0.25 * ease;
  w.rules.intake = intake * (1 + 0.3 * ease);
  const n = kinds.map(() => 0);
  for (const s of w.species) if (s.n > 0) n[lineOf(s.id)] += s.n;
  line.forEach((l, k) => {
    if (n[k] >= 14) {
      let bs = 0,
        bn = 0;
      for (const s of w.species)
        if (s.n > bn && lineOf(s.id) === k) {
          bn = s.n;
          bs = s.id;
        }
      const i = best(bs);
      if (i >= 0 && w.kids[i] > 1) l.last = w.genome.slice(i * GLEN, i * GLEN + GLEN);
    } else {
      const q = l.last.slice(); // keep the evolved brain, drift the body half-way home so the four stay four
      for (let j = 0; j < NG; j++) void 0;
      tag.set(w.found(q, 30), k);
      l.helped++;
      if (g > +gens / 2) l.late++;
    }
  });
  if (kinds.includes('hunter') && g < +gens * 0.6)
    for (let c = 0; c < 4096; c += 9) if (w.inside[c] && (c * 7 + g) % 5 === 0) w.meat[c] += 0.5 * (1 - g / (+gens * 0.6));
  for (let t = 0; t < 300; t++) w.step();
  if (g > +gens / 2)
    for (const s of w.recs[w.recs.length - 1].sp) {
      const k = lineOf(s.id);
      if (k >= 0) {
        s.deaths.forEach((d, i) => (dead[k][i] += d));
        s.killsOf.forEach(([o, n]) => {
          const q = lineOf(o);
          if (q >= 0) ate[k][q] += n;
        });
      }
    }
  w.evs.length = 0;
  w.recs.length = 0;
}
const p = new Float64Array(NPH);
const out = line.map((l, k) => {
  let n = 0;
  for (const s of w.species) if (s.n > 0 && lineOf(s.id) === k) n += s.n;
  develop(l.last, 0, p, 0);
  return `${l.k} n${n} dead ${dead[k].join()} ate ${ate[k].join()} helped ${l.helped} late ${l.late} size ${l.last[G.size]} nk ${l.last[G.neck]} web ${l.last[G.web]} jaw ${l.last[G.jaws]} diet ${l.last[G.diet]} eff g${p[PH.eGrass].toFixed(2)} b${p[PH.eBrowse].toFixed(2)} a${p[PH.eAlgae].toFixed(2)} r${p[PH.eRoot].toFixed(2)} m${p[PH.eMeat].toFixed(2)}`;
});
fs.mkdirSync('.cache/set', { recursive: true });
fs.writeFileSync(`.cache/set/${seed}.json`, JSON.stringify({ late: line.map(l => l.late), g: line.map(l => toB64(l.last)), k: kinds }));
console.log(
  `seed ${seed} pop ${w.n}\n  ` +
    out.join('\n  ') +
    `\n  dist ${line
      .map((a, i) =>
        line
          .slice(i + 1)
          .map(b => geneDistance(a.last, 0, b.last, 0).toFixed(2))
          .join(' '),
      )
      .join(' | ')}`,
);
