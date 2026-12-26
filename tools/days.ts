// Plays many days without a screen and prints the newspapers. node tools/days.ts <days> [island] [seed] [quiet]
import fs from 'node:fs';
import { night, type NightResult } from '../src/engine/night.ts';
import { newWorld } from '../src/sim/start.ts';
import { absorb, befriend, newIsland, newSave } from '../src/game/core.ts';
import { Luck } from '../src/game/words.ts';
import { toB64 } from '../src/sim/math.ts';
import { packRaw, unpackRaw } from '../src/sim/save.ts';
import { GLEN } from '../src/contracts/index.ts';
import { scores } from '../src/game/bets.ts';
const [, , days = '5', island = 'firstholm', seed = '5', out = ''] = process.argv,
  S = newSave(new Date(2026, 5, 1, 20)),
  I = (S.islands[island] = newIsland(island, +seed, new Date(2026, 5, 1, 20)));
let w = newWorld(+seed, island);
const r = new Luck(+seed, 'player'),
  papers: string[] = [],
  dull: number[] = [],
  bad: string[] = [];
let run = 0,
  worst = 0;
for (let d = 0; d < +days; d++) {
  let R: NightResult | null = null;
  for (const m of night(w, 200, { frames: false })) if (m?.k === 'done') R = m.r;
  if (!R) throw new Error('no result');
  const bytes = packRaw(w);
  w = unpackRaw(bytes);
  if (w.hash() !== R.hash) throw new Error('save changed the world on day ' + d);
  const now = new Date(2026, 5, 1 + d, 8),
    M = absorb(S, I, R, now, { from: 'day:' + d });
  JSON.parse(JSON.stringify(S));
  const ns = M.facts.filter(f => f.w >= 3.4).length;
  run = ns < 2 ? run + 1 : 0;
  worst = Math.max(worst, run);
  dull.push(ns);
  papers.push(
    `=== Day ${M.paper.day} · ${M.paper.date} · “${M.paper.motto}” · ${M.paper.stats}\n` +
      M.paper.articles
        .map(
          a =>
            `[${a.k}] ${a.head.toUpperCase()}\n${a.body}${a.theories ? '\n' + a.theories.map(t => `   — ${t.by}: ${t.text}  <<${t.told}>>`).join('\n') : ''}`,
        )
        .join('\n') +
      `\nWEATHER: ${M.paper.weather}\nADS: ${M.paper.ads.join(' // ')}\nBETS: ${I.bets
        .slice(-3)
        .map(b => b.text)
        .join(
          ' / ',
        )}${M.marks.length ? '\nMARKS: ' + M.marks.map(m => m.m.name + ' (' + m.note + ')').join(', ') : ''}${M.orders.length ? '\nORDERS: ' + M.orders.map(o => o.name).join(', ') : ''}`,
  );
  for (const b of I.bets) if (b.day === I.day) b.p = Math.max(0.05, Math.min(0.95, b.naive + (r.f() - 0.5) * 0.2));
  const id = r.pick(I.hand.ids);
  if (id && r.chance(0.8)) {
    w.input({ t: 0, k: 'card', id });
    I.hand.done = id;
    I.played.push({ day: I.day, id, t: w.tick });
  }
  if (d % 4 === 0) {
    let k = r.int(Math.max(1, w.n)),
      i = 0;
    for (; i < w.hi; i++) if (w.alive[i] && k-- === 0) break;
    if (w.alive[i]) {
      w.input({ t: 0, k: 'house', id: w.id[i] });
      w.applyDue();
      befriend(
        I,
        { id: w.id[i], sp: w.sp[i], born: w.born[i], genome: toB64(w.genome.slice(i * GLEN, i * GLEN + GLEN)) },
        w.house[i],
        'Friend ' + d,
      );
    }
  }
  w.input({ t: 0, k: 'light', v: 0.8 });
  w.run(120);
  if (!w.n) bad.push('empty on ' + d);
  if (d % 10 === 9 && out) fs.writeFileSync(out, papers.join('\n\n'));
}
if (out) fs.writeFileSync(out, papers.join('\n\n'));
else console.log(papers.join('\n\n'));
const heads = I.papers.flatMap(p => p.articles.filter(a => !['letters', 'fix', 'marks'].includes(a.k)).map(a => a.head)),
  sent = I.papers.flatMap(p => p.articles.flatMap(a => a.body.split(/(?<=[.!?]) /))),
  c = new Map<string, number>();
for (const s of sent) c.set(s, (c.get(s) ?? 0) + 1);
console.log(
  JSON.stringify({
    days: I.day,
    species: I.sp.length,
    alive: I.sp.filter(s => s.gone === undefined).length,
    eggs: w.eggsHatched,
    heads: heads.length,
    uniqueHeads: new Set(heads).size,
    sentences: sent.length,
    unique: new Set(sent).size,
    most: [...c].sort((a, b) => b[1] - a[1]).slice(0, 5),
    dullRun: worst,
    newsPerDay: dull.join(','),
    marks: Object.keys(S.marks).length,
    bets: scores(I.bets),
    save: JSON.stringify(S).length,
    bad,
  }),
);
