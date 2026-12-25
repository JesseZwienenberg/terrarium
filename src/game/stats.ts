// The arithmetic of an experiment: difference, uncertainty, effect size, and a verdict that follows from nothing else.
import type { Design, Outcome } from './types.ts';
import { Luck, cap, diet, traitOf } from './words.ts';
import { CARD_BY_ID } from '../sim/cards.ts';
import type { Op } from '../engine/trial.ts';

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length,
  vr = (a: number[], m = mean(a)) => (a.length < 2 ? 0 : a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1));
/** two-sided 95% point of Student's t */
export const t95 = (df: number) => {
  const T = [12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23];
  return df <= 10 ? T[Math.max(0, Math.round(df) - 1)] : 1.96 + 2.5 / df;
};
/** chance of a gap this large if the two groups were really the same, by reshuffling the islands between the groups */
export function shuffleTest(a: number[], b: number[], rounds = 4000): number {
  const all = [...a, ...b],
    d = Math.abs(mean(b) - mean(a)),
    r = new Luck(all.length, Math.round(all[0] * 1000), 'shuffle');
  let k = 0;
  for (let i = 0; i < rounds; i++) {
    for (let j = all.length - 1; j > 0; j--) {
      const q = r.int(j + 1),
        t = all[j];
      all[j] = all[q];
      all[q] = t;
    }
    let s = 0;
    for (let j = 0; j < a.length; j++) s += all[j];
    let u = 0;
    for (let j = a.length; j < all.length; j++) u += all[j];
    if (Math.abs(u / b.length - s / a.length) >= d - 1e-9) k++;
  }
  return (k + 1) / (rounds + 1);
}
export function judge(a: number[], b: number[], dir: 1 | -1 | 0): Omit<Outcome, 'a' | 'b' | 'sa' | 'sb'> {
  const ma = mean(a),
    mb = mean(b),
    d = mb - ma,
    va = vr(a, ma),
    vb = vr(b, mb);
  if (a.length < 2 || b.length < 2)
    return { d, lo: NaN, hi: NaN, es: NaN, p: NaN, verdict: d === 0 ? 'none' : dir === 0 ? 'unclear' : d * dir > 0 ? 'yes' : 'opposite' }; // one pair always "says" something. That is the trap.
  const ea = va / a.length,
    eb = vb / b.length,
    se = Math.sqrt(ea + eb),
    df = se > 0 ? (ea + eb) ** 2 / ((ea * ea) / (a.length - 1) + (eb * eb) / (b.length - 1) + 1e-12) : 2,
    q = t95(df) * se,
    sp = Math.sqrt(((a.length - 1) * va + (b.length - 1) * vb) / (a.length + b.length - 2)),
    es = sp > 1e-9 ? d / sp : d === 0 ? 0 : Math.sign(d) * 9,
    p = a.length + b.length < 6 ? NaN : shuffleTest(a, b),
    clear = Number.isNaN(p) ? Math.abs(d) > q : p < 0.05;
  let verdict: Outcome['verdict'] = 'unclear';
  if (dir === 0) verdict = clear ? 'opposite' : q < sp * 1.15 ? 'none' : 'unclear';
  else if (clear) verdict = d * dir > 0 ? 'yes' : 'opposite';
  return { d, lo: d - q, hi: d + q, es, p, verdict };
}
/** what a careful reader would object to; shown only to those who ask for it */
export function objections(D: Design, o: Outcome): string[] {
  const q: string[] = [];
  if (D.control === 'none')
    q.push(
      'There was no untreated group. The islands were compared with themselves before the change, but everything on an island drifts in time, with or without you.',
    );
  if (o.b.length < 3)
    q.push(
      `${o.b.length === 1 ? 'One island proves' : 'Two islands prove'} nothing. Two copies of the same world drift apart even when nothing at all is changed.`,
    );
  else if (o.b.length < 6) q.push('With so few islands, only very large effects can be told from luck.');
  if (D.ops.length > 1)
    q.push(`${D.ops.length} things were changed at once. If there is an effect, you cannot say which of them caused it.`);
  if (D.gens < 10 && D.m.what === 'gene') q.push('A body needs time to change. Fewer than ten generations is short for a gene.');
  if (D.gens > 80) q.push('Over so many generations chance has time to pile up, and the groups spread out.');
  if (o.verdict !== 'unclear' && o.verdict !== 'none' && Math.abs(o.es) < 0.8 && o.b.length > 2)
    q.push('The groups overlap a good deal. The average moved, but many treated islands look just like untreated ones.');
  if (o.verdict === 'unclear') q.push('Unclear is not the same as “no effect”. More islands would narrow the range.');
  if (Number.isFinite(o.p) && o.p < 0.05 && o.p > 0.01)
    q.push(
      `Chance alone would give a gap like this about once in ${Math.round(1 / o.p)} times. Do twenty such experiments, and one will fool you.`,
    );
  const lost = D.n - o.b.length;
  if (lost > 0 && D.m.sp)
    q.push(
      `On ${lost} treated ${lost === 1 ? 'island' : 'islands'} the animals died out, so ${lost === 1 ? 'it is' : 'they are'} missing from the average. The survivors may not be typical.`,
    );
  return q;
}
const effect = (D: Design, up: boolean, name: (id: number) => string, dt: (id: number) => string): string => {
  const m = D.m,
    who = m.sp ? dt(m.sp) + 's' : 'animals';
  void name;
  switch (m.what) {
    case 'pop':
      return `${up ? 'more' : 'fewer'} ${who}`;
    case 'species':
      return `${up ? 'more' : 'fewer'} species`;
    case 'lines':
      return `${up ? 'more' : 'fewer'} kinds of ${who}`;
    case 'water':
      return `${up ? 'more' : 'less'} water`;
    case 'share':
      return `${who} that are ${up ? 'more' : 'less'} dominant`;
    case 'gene': {
      const t = traitOf(m.gene ?? 0);
      return t ? `${who} with ${up ? t.up : t.down} ${t.noun}` : `changed ${who}`;
    }
    case 'plants':
      return `${up ? 'more' : 'less'} grass`;
    case 'trees':
      return `${up ? 'more' : 'fewer'} trees`;
    case 'hunters':
      return `${up ? 'more' : 'fewer'} meat-eaters`;
    case 'illness':
      return `${up ? 'more' : 'less'} illness`;
    case 'biome':
      return `${who} ${up ? 'moving into' : 'leaving'} ${['the sea', 'the shallows', 'the beach', 'the meadow', 'the forest', 'the marsh', 'dry land', 'the mountain'][m.biome ?? 3]}`;
    case 'alive':
      return `${who} that ${up ? 'survive' : 'die out'}`;
    case 'night':
      return `${who} that are ${up ? 'more' : 'less'} active at night`;
    case 'clump':
      return `${who} that ${up ? 'spread out' : 'crowd together'}`;
    case 'deathsBy':
      return `${up ? 'more' : 'fewer'} deaths ${['by hunger', 'of old age', 'by hunters', 'by disease', 'by cold', 'by heat', 'by drowning', 'in disasters'][m.cause ?? 0]}`;
    case 'burrows':
      return `${up ? 'more' : 'fewer'} burrows`;
    case 'calls':
      return `${up ? 'more' : 'less'} calling`;
    case 'camo':
      return `${up ? 'better' : 'worse'} camouflage`;
  }
};
export const causeText = (o: Op, dt: (id: number) => string): string => {
  if (o.k === 'card') return `“${CARD_BY_ID.get(o.id)?.name ?? o.id}”`;
  if (o.k === 'genome') return 'New arrivals';
  const q = o.op;
  switch (q.op) {
    case 'removeSpecies':
      return `The loss of a species of ${dt(q.sp)}s`;
    case 'climate':
      return `A ${[q.temp > 0.01 ? 'warmer' : q.temp < -0.01 ? 'colder' : '', q.rain > 0.01 ? 'wetter' : q.rain < -0.01 ? 'drier' : ''].filter(Boolean).join(', ')} climate`;
    case 'freeze':
      return `Holding ${traitOf(q.gene)?.noun ?? 'a gene'} fixed`;
    case 'mutation':
      return q.v < 0.01 ? 'Life without mutation' : 'More mutation';
    case 'paint':
      return `Reshaping the land`;
  }
};
export const lawText = (D: Design, o: Outcome, name: (id: number) => string, dt: (id: number) => string) =>
  `${cap(causeText(D.ops[0], dt))} ${/s$/.test(causeText(D.ops[0], dt)) && D.ops[0].k === 'genome' ? 'mean' : 'means'} ${effect(D, o.d > 0, name, dt)}.`;
export const dietIn = (sp: { last: number[] } | undefined) => (sp ? diet(sp.last) : 'stranger');
