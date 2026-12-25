// Turns the results of tools/gate.ts and tools/cards.ts into reports/gate.md with its charts.
// node tools/report.ts [worlds folder] [cards folder]. Exits with an error when a gate fails.
import fs from 'node:fs';
import { CARDS } from '../src/sim/cards.ts';
import { ISLANDS } from '../src/sim/islands.ts';
import { CONTROLS, MEASURES, TREATED, type CardRow } from './cards.ts';
import type { Row } from './gate.ts';

const [, , worldsDir = '.cache/gate', cardsDir = '.cache/cards'] = process.argv,
  OUT = 'reports';
const read = <T>(dir: string): T[] =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter(f => f.endsWith('.json'))
        .map(f => JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')) as T)
    : [];
const worlds = read<Row>(worldsDir).sort((a, b) => a.seed - b.seed),
  trials = read<CardRow[]>(cardsDir).flat();
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length),
  median = (a: number[]) => {
    const s = [...a].sort((x, y) => x - y);
    return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0;
  };
const pct = (x: number) => `${Math.round(x * 100)}%`,
  share = <T>(a: T[], ok: (t: T) => boolean) => a.filter(ok).length / Math.max(1, a.length);

/* ---------- charts ---------- */
const INK = '#191919',
  SOFT = '#666666',
  GRID = '#e4e4e4',
  BLUE = '#257de0',
  ORANGE = '#f47230',
  GREY = '#b9b9b9';
const text = (x: number, y: number, s: string, o = '') =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${o}>${s.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
function save(name: string, w: number, h: number, title: string, body: string) {
  fs.writeFileSync(
    `${OUT}/${name}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="system-ui,sans-serif" font-size="12" fill="${SOFT}" role="img" aria-label="${title}"><rect width="${w}" height="${h}" fill="#fff"/>${text(16, 26, title, `font-size="15" font-weight="600" fill="${INK}"`)}${body}</svg>\n`,
  );
  return `![${title}](${name}.svg)`;
}
/** columns with rounded tops; those that meet the requirement are blue */
function columns(
  name: string,
  title: string,
  xLabel: string,
  bars: { label: string; n: number; good?: boolean }[],
  note?: { after: number; text: string },
) {
  const W = 640,
    H = 270,
    L = 48,
    B = 48,
    T = 56,
    top = Math.max(1, ...bars.map(b => b.n)),
    step = [1, 2, 5, 10, 20, 25, 50, 100, 200].find(s => top / s <= 5) ?? 500,
    max = Math.ceil(top / step) * step,
    w = (W - L - 16) / bars.length,
    y = (v: number) => H - B - (v / max) * (H - B - T);
  let s = '';
  for (let v = 0; v <= max; v += step)
    s += `<path d="M${L} ${y(v)}H${W - 16}" stroke="${GRID}"/>` + text(L - 8, y(v) + 4, String(v), 'text-anchor="end"');
  bars.forEach((b, i) => {
    const x = L + i * w + 1,
      bw = Math.min(56, w - 2),
      x0 = x + (w - 2 - bw) / 2,
      t = y(b.n),
      r = Math.min(4, H - B - t);
    if (b.n)
      s += `<path d="M${x0} ${H - B}V${t + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${H - B}z" fill="${b.good === false ? GREY : BLUE}"/>`;
    if (b.n && bars.length < 12) s += text(x0 + bw / 2, t - 5, String(b.n), `text-anchor="middle" fill="${INK}"`);
    if (b.label) s += text(x0 + bw / 2, H - B + 16, b.label, 'text-anchor="middle"');
  });
  if (note)
    s +=
      `<path d="M${L + note.after * w} ${T - 8}V${H - B}" stroke="${INK}" stroke-dasharray="3 3"/>` +
      text(L + note.after * w + 6, T, note.text, `fill="${INK}"`);
  return save(name, W, H, title, s + text((L + W) / 2, H - 10, xLabel, 'text-anchor="middle"'));
}
const histogram = (values: number[], edges: number[], label: (a: number, b: number) => string, good: (a: number) => boolean) =>
  edges
    .slice(0, -1)
    .map((a, i) => ({ label: label(a, edges[i + 1]), n: values.filter(v => v >= a && v < edges[i + 1]).length, good: good(a) }));

/* ---------- the arithmetic for the cards ---------- */
let state = 12345;
const random = () => {
  state = (Math.imul(state, 1103515245) + 12345) >>> 0;
  return state / 4294967296;
};
/** effect size in each island, averaged over the islands, and the chance of one as large when the labels are shuffled within every island */
function compare(groups: { a: number[]; b: number[] }[], rounds = 2000): { d: number; p: number } {
  const usable = groups.map(g => {
    const all = [...g.a, ...g.b],
      m = mean(all),
      sd = Math.sqrt(mean(all.map(v => (v - m) ** 2)));
    return { na: g.a.length, z: all.map(v => (sd > 1e-9 ? (v - m) / sd : 0)) };
  });
  const effect = (sets: { na: number; z: number[] }[]) => mean(sets.map(s => mean(s.z.slice(s.na)) - mean(s.z.slice(0, s.na)))),
    d = effect(usable);
  let hits = 0;
  for (let k = 0; k < rounds; k++) {
    for (const s of usable)
      for (let i = s.z.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1)),
          t = s.z[i];
        s.z[i] = s.z[j];
        s.z[j] = t;
      }
    if (Math.abs(effect(usable)) >= Math.abs(d) - 1e-12) hits++;
  }
  return { d, p: (hits + 1) / (rounds + 1) };
}

fs.mkdirSync(OUT, { recursive: true });
const N = worlds.length,
  gens = worlds[0]?.gens ?? 0,
  checks: { name: string; need: string; got: string; ok: boolean }[] = [];
const rich = share(worlds, w => w.alive >= 3 && w.eggs === 0),
  even = share(worlds, w => w.dom <= 200),
  nights = worlds.flatMap(w => w.nights),
  news = median(nights),
  churn = share(worlds, w => w.born > 0 && w.died > 0);
checks.push({
  name: `Three or more species after ${gens.toLocaleString('en-GB')} generations, without dormant eggs or strangers drifting ashore`,
  need: 'at least 80% of worlds',
  got: pct(rich),
  ok: rich >= 0.8,
});
checks.push({
  name: 'No species above 70% of the population for longer than 200 generations',
  need: 'at least 80% of worlds',
  got: pct(even),
  ok: even >= 0.8,
});
checks.push(
  { name: 'Events worth reporting in the median night', need: 'at least 3', got: String(news), ok: news >= 3 },
  { name: 'Species both appear and disappear', need: 'the typical world', got: `${pct(churn)} of worlds`, ok: churn >= 0.8 },
);

const gap = (a: number[], b: number[]) => a.reduce((s, v, i) => s + (i < 5 ? Math.abs(v - (b[i] ?? 0)) : 0), 0) / 2,
  between: number[] = [],
  within = worlds.map(w => gap(w.niche, w.mid));
for (let i = 0; i < N; i++)
  for (let j = i + 1; j < N; j++) if (worlds[i].island === worlds[j].island) between.push(gap(worlds[i].niche, worlds[j].niche));
const kinds = new Set(
    worlds.map(w =>
      w.niche
        .slice(0, 5)
        .map((v, i) => [v, i])
        .filter(q => q[0] >= 0.15)
        .sort((a, b) => b[0] - a[0])
        .map(q => 'GBWRM'[q[1]])
        .join(''),
    ),
  ),
  differ = median(between) / Math.max(0.01, median(within));
checks.push({
  name: 'Different seeds, different ecosystems: share of the population that lives by something else, two seeds of the same island',
  need: 'at least 1.5 times what one world drifts in 40 generations',
  got: `${pct(median(between))} against ${pct(median(within))}, ${kinds.size} kinds of ecosystem`,
  ok: differ >= 1.5,
});
const bouts = worlds.flatMap(w => w.bouts),
  won = share(bouts, b => b.evolved > b.old),
  k = bouts.filter(b => b.evolved > b.old).length,
  z = (k - bouts.length / 2) / Math.sqrt(Math.max(1, bouts.length) / 4);
checks.push({
  name: `Evolved animals against the settlers they descend from, forty of each on a fresh island (${bouts.length} contests)`,
  need: 'win clearly more often than half',
  got: `${pct(won)} won`,
  ok: won >= 0.6 && z > 3,
});

const charts = [
  columns(
    'species',
    `Species alive after ${gens.toLocaleString('en-GB')} generations`,
    `species with five or more animals (${N} worlds)`,
    Array.from({ length: Math.max(6, ...worlds.map(w => w.alive)) + 1 }, (_, i) => ({
      label: String(i),
      n: worlds.filter(w => w.alive === i).length,
      good: i >= 3,
    })),
    { after: 3, text: 'required: three or more' },
  ),
  columns(
    'dominance',
    'Longest reign of one species above 70% of the population',
    'generations in a row',
    histogram(
      worlds.map(w => w.dom),
      [0, 25, 50, 100, 150, 201, 300, 500, 5000],
      (a, b) => (b > 1000 ? `${a}+` : `${a}–${b - 1}`),
      a => a <= 200,
    ),
    { after: 5, text: 'too long' },
  ),
  columns(
    'news',
    'Events worth reporting per night',
    `${nights.length} nights of 200 generations`,
    histogram(
      nights,
      [0, 3, 6, 10, 15, 20, 25, 30, 40, 1000],
      (a, b) => (b > 900 ? `${a}+` : `${a}–${b - 1}`),
      a => a >= 3,
    ),
    { after: 1, text: 'required for the median night: three' },
  ),
];

/* ---------- cards ---------- */
const cards = CARDS.map(card => {
  const groups = (m: number) =>
    ISLANDS.map(q => ({
      a: trials.filter(t => t.island === q.id && !t.card).map(t => t.values[m]),
      b: trials.filter(t => t.island === q.id && t.card === card.id).map(t => t.values[m]),
    })).filter(g => g.a.length > 1 && g.b.length > 1);
  const tests = MEASURES.map((name, m) => ({ name, ...compare(groups(m)) })).sort((x, y) => x.p - y.p || Math.abs(y.d) - Math.abs(x.d));
  let up = 0,
    down = 0,
    seen = 0;
  const population = ISLANDS.map((_, i) => {
    const g = groups(0)[i];
    return g ? mean(g.b) - mean(g.a) : 0;
  });
  for (const { id } of ISLANDS)
    for (const [sp] of trials.find(t => t.island === id)?.residents ?? []) {
      const size = (key: string) =>
          trials.filter(t => t.island === id && t.card === key).map(t => t.residents.find(r => r[0] === sp)?.[1] ?? 0),
        a = size(''),
        b = size(card.id);
      if (!a.length || !b.length) continue;
      seen++;
      const m = mean(a),
        sd = Math.sqrt(mean(a.map(v => (v - m) ** 2))) + 1e-9,
        change = mean(b) - m;
      if (change > sd * 0.7) up++;
      if (change < -sd * 0.7) down++;
    }
  return { card, best: tests[0], found: tests.filter(t => t.p < 0.05 / MEASURES.length), up, down, seen, population };
});
if (trials.length) {
  const strong = cards.filter(c => c.found.length),
    bestEverywhere = cards.filter(c => c.population.every((v, i) => v >= Math.max(...cards.map(q => q.population[i])))),
    harmless = cards.filter(c => c.down === 0),
    blessing = cards.filter(c => c.up > 0 && c.down === 0);
  checks.push({
    name: `Every card has a measurable effect against controls (${TREATED} treated against ${CONTROLS} untouched copies on each of five islands, 40 generations, threshold corrected for ${MEASURES.length} measures)`,
    need: `all ${CARDS.length}`,
    got: `${strong.length} of ${CARDS.length}${
      strong.length < CARDS.length
        ? `; not shown: ${cards
            .filter(c => !c.found.length)
            .map(c => c.card.name)
            .join(', ')}`
        : ''
    }`,
    ok: strong.length === CARDS.length,
  });
  checks.push({
    name: 'No card is always best, and none is always harmless: every one costs at least one resident species dearly somewhere',
    need: 'none',
    got: `${bestEverywhere.length} always best, ${harmless.length} always harmless${harmless.length ? ': ' + harmless.map(c => c.card.name).join(', ') : ''}`,
    ok: !bestEverywhere.length && !harmless.length,
  });
  void blessing;
  const W = 800,
    row = 20,
    T = 62,
    L = 200,
    H = T + CARDS.length * row + 40,
    x = (d: number) => L + 250 + Math.max(-1, Math.min(1, d / 2.2)) * 230;
  let s =
    `<path d="M${x(0)} ${T - 6}V${H - 36}" stroke="${SOFT}"/>` +
    text(x(-1.4), T - 14, 'less than on untouched copies', 'text-anchor="middle"') +
    text(x(1.4), T - 14, 'more', 'text-anchor="middle"');
  [...cards]
    .sort((a, b) => b.best.d - a.best.d)
    .forEach((c, i) => {
      const y = T + i * row + 6,
        X = x(c.best.d);
      s +=
        `<path d="M${L} ${y}H${L + 500}" stroke="${GRID}"/>` +
        text(L - 8, y + 4, c.card.name, `text-anchor="end" fill="${INK}"`) +
        `<path d="M${x(0)} ${y}H${X}" stroke="${c.best.d > 0 ? BLUE : ORANGE}" stroke-width="2"/><circle cx="${X}" cy="${y}" r="5" fill="${c.found.length ? (c.best.d > 0 ? BLUE : ORANGE) : '#fff'}" stroke="${c.found.length ? '#fff' : SOFT}" stroke-width="2"/>` +
        text(L + 510, y + 4, c.best.name, '');
    });
  charts.push(
    save(
      'cards',
      W,
      H,
      'What each card changes most, in standard deviations',
      s + text(L + 250, H - 12, 'hollow: not told from chance', 'text-anchor="middle"'),
    ),
  );
}
const per = median(worlds.map(w => w.ms / w.gens)),
  table = (head: string[], rows: string[][]) =>
    [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map(r => `| ${r.join(' | ')} |`)].join('\n');
const byIsland = ISLANDS.map(q => {
  const l = worlds.filter(w => w.island === q.id);
  return [
    q.name,
    String(l.length),
    pct(share(l, w => w.alive >= 3 && !w.eggs)),
    pct(share(l, w => w.dom <= 200)),
    mean(l.map(w => w.alive)).toFixed(1),
    String(median(l.flatMap(w => w.nights))),
    String(Math.round(mean(l.map(w => w.pop.at(-1)!)))),
  ];
});
const passed = checks.every(c => c.ok);
fs.writeFileSync(
  `${OUT}/gate.md`,
  `# Is the world interesting?

${N} worlds of ${gens.toLocaleString('en-GB')} generations, seeds ${worlds[0]?.seed} to ${worlds.at(-1)?.seed}, with no player touching them. **${passed ? 'Every requirement is met.' : 'Not every requirement is met.'}**

${table(
  ['Requirement', 'Needed', 'Measured', ''],
  checks.map(c => [c.name, c.need, c.got, c.ok ? 'met' : '**not met**']),
)}

${charts.slice(0, 3).join('\n\n')}

## By island

${table(['Island', 'Worlds', 'Three or more species', 'No long reign', 'Species, average', 'Events in the median night', 'Animals at the end'], byIsland)}

## Cards

Each card was played on a settled world (generation 300) of every island. The chart shows, for each card, the measure it moved most clearly. Sixteen measures were fixed beforehand: ${MEASURES.join(', ')}.

${charts[3] ?? ''}

${
  trials.length
    ? table(
        ['Card', 'Clearest effect', 'Size (sd)', 'Chance of this by luck', 'Other clear effects', 'Resident species helped / hurt / all'],
        cards.map(c => [
          c.card.name,
          `${c.best.name} ${c.best.d > 0 ? 'up' : 'down'}`,
          c.best.d.toFixed(2),
          c.best.p < 0.001 ? 'under 0.001' : c.best.p.toFixed(3),
          c.found
            .slice(1, 5)
            .map(f => `${f.name} ${f.d > 0 ? 'up' : 'down'}`)
            .join(', '),
          `${c.up} / ${c.down} / ${c.seen}`,
        ]),
      )
    : 'Not run.'
}

## Speed

The median world took ${per.toFixed(0)} ms per generation on the machine that ran this, one core: ${((per * 200) / 1000).toFixed(0)} seconds for a night. The page \`?bench\` measures the same on a phone.

Made by \`tools/gate.ts\`, \`tools/cards.ts\` and \`tools/report.ts\`.
`,
);
console.log(checks.map(c => `${c.ok ? 'ok  ' : 'FAIL'} ${c.name}: ${c.got}`).join('\n'));
if (!passed) process.exitCode = 1;
