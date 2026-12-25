// The Dome Courier: one night of facts becomes a front page, short news, obituaries, weather, small ads, corrections and letters.
import { G, GEN_TICKS, type GenRec } from '../contracts/index.ts';
import { islandById } from '../sim/islands.ts';
import { CARD_BY_ID } from '../sim/cards.ts';
import { ADS, BEHAVE, COPY, FEUD, FIX, MOTTO, OBIT, PLAGUE, RECORDS } from './copy.ts';
import { expand, say, title, type Ctx } from './grammar.ts';
import { theories, WRITERS } from './theory.ts';
import type { Article, Edition, Fact, IslandState, Save, SpArch } from './types.ts';
import {
  cap,
  causeOf,
  colour,
  diet,
  firstName,
  home,
  houseName,
  list,
  Luck,
  num,
  place,
  plural,
  sketch,
  times,
  traitOf,
  TRAIT,
  where,
} from './words.ts';

export interface PressRoom {
  S: Save;
  I: IslandState;
  facts: Fact[];
  recs: GenRec[];
  date: Date;
  still?: number;
  from: string;
  tick: number;
}
const NOWHERE = 'somewhere on the island',
  bare = (s: string) => s.replace(/^the /, '');
export function context(f: Fact, I: IslandState, recs: GenRec[], day: number): Ctx {
  const by = new Map(I.sp.map(s => [s.id, s])),
    s = f.sp ? by.get(f.sp) : undefined,
    s2 = f.sp2 ? by.get(f.sp2) : undefined,
    last = recs[recs.length - 1],
    c: Ctx = {
      gen: Math.max(1, Math.round(f.t / GEN_TICKS)),
      n: f.n,
      a: f.a,
      b: f.b,
      total: last?.pop,
      species: last ? num(last.sp.filter(q => q.n >= 5).length) : undefined,
      island: islandById(I.id).name,
      where: f.x !== undefined && f.y !== undefined ? where(f.x, f.y) : undefined,
    };
  if (f.n !== undefined && f.n < 13) c.Nc = cap(num(f.n));
  if (f.x !== undefined && f.y !== undefined) c.where2 = where(f.x, f.y);
  if (s) {
    const m = s.last,
      st = last?.sp.find(q => q.id === s.id),
      rt = by.get(s.root);
    c.sp = s.name;
    c.sp1 = s.name;
    c.sps = s.name + 's';
    c.Sps = s.name + 's';
    c.latin = s.latin;
    c.sketch = sketch(m, s.biome, st?.meat);
    c.home = place(home(s.biome));
    c.Home = cap(place(home(s.biome)));
    c.colour = colour(m);
    if (rt && rt !== s) c.root = rt.name;
    if (!c.where && st) c.where = where(st.x, st.y);
    const cc = f.cause ?? (s.cause ? s.cause.reduce((k, v, i) => (v > (s.cause![k] ?? 0) ? i : k), 0) : undefined);
    if (cc !== undefined && f.k !== 'cause') c.mostly = causeOf(cc);
  }
  if (s2) {
    c.sps2 = s2.name + 's';
    c.sp21 = s2.name;
  }
  if (f.cause !== undefined && f.k !== 'extinct') c.cause = causeOf(f.cause);
  if (f.k === 'extinct') c.cause = causeOf(f.cause ?? 0);
  if (!c.where && f.k !== 'extinct') delete c.where;
  else if (!c.where) c.where = NOWHERE;
  switch (f.k) {
    case 'split':
      if (s && s2) {
        const d = TRAIT.map(t => ({ t, d: s.first[t.g] - (s2.last[t.g] ?? 0) })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0];
        c.diff = `${d.d > 0 ? d.t.up : d.t.down} ${d.t.noun}`;
      }
      break;
    case 'trait': {
      const t = traitOf(f.g!)!,
        up = (f.b ?? 0) > (f.a ?? 0);
      c.noun = t.noun;
      c.are = t.one ? 'is' : 'are';
      c.have = t.one ? 'has' : 'have';
      c.them = t.one ? 'it' : 'them';
      c.Noun = cap(t.noun);
      c.dir = up ? t.up : t.down;
      c.dirc = cap(up ? t.up : t.down);
      break;
    }
    case 'boom':
      c.times = f.a
        ? f.b! / f.a < 1.5
          ? 'nearly half as many again'
          : f.b! / f.a < 2.5
            ? 'twice'
            : num(Math.round(f.b! / f.a)) + ' times'
        : undefined;
      if (c.times === 'nearly half as many again') delete c.times;
      break;
    case 'move':
      c.old = place(f.a!);
      c.old2 = bare(place(f.a!));
      c.old3 = cap(place(f.a!));
      c.biome = place(f.biome!);
      c.biome2 = bare(place(f.biome!));
      break;
    case 'behaviour': {
      const B = BEHAVE[f.s!];
      const r = new Luck(day, f.t, f.sp ?? 0);
      if (B) {
        c.bhead = expand(r.pick(B[0]), c, r);
        c.blead = expand(r.pick(B[1].filter(t => !/\{where\}/.test(t) || c.where)), c, r);
        c.bmore = r.pick(B[2]);
      }
      break;
    }
    case 'outbreak': {
      const r = new Luck(I.seed, f.t, 'plague');
      c.plague = r.pick(PLAGUE);
      c.gen0 = Math.max(1, Math.round(f.t / GEN_TICKS) - 3 - r.int(4));
      break;
    }
    case 'climate':
      c.warm = (f.a! > 0 ? 'risen' : 'fallen') + (Math.abs(f.a!) > 0.12 ? ' a good deal' : ' a little');
      c.warmer = f.a! > 0 ? 'Warmer' : 'Colder';
      break;
    case 'cause':
      c.mostly = ['of hunger', 'of old age', 'the work of hunters', 'of disease', 'of cold', 'of heat', 'by drowning', 'in catastrophes'][
        f.cause!
      ];
      break;
    case 'record': {
      const R = RECORDS[f.s!],
        r = new Luck(day, f.id ?? 0, f.s!);
      c.name = firstName(f.id ?? 0, I.seed);
      c.house = nameOfHouse(I, f.house ?? 0);
      c.age = f.s === 'oldest' ? f.a : undefined;
      c.days = f.s === 'oldest' ? Math.round(f.a! / 60) : undefined;
      c.old = f.b;
      c.kids = f.n !== undefined ? num(f.n) : undefined;
      if (R) {
        c.rhead = expand(r.pick(R[0].filter(t => !/\{age\}/.test(t) || c.age)), c, r);
        c.rlead = expand(r.pick(R[1]), c, r);
      }
      if (f.s === 'oldest') delete c.age;
      if (f.s === 'kids') delete c.kids;
      break;
    }
    case 'house': {
      const h = I.houses.find(q => q.id === f.house);
      c.house = h?.name ?? nameOfHouse(I, f.house ?? 0);
      const r = new Luck(day, f.house ?? 0),
        n = f.n ?? 0,
        a = f.a ?? 0,
        H = c.house;
      if (!n) {
        c.hhead = r.pick([`The house of ${H} is no more`, `The last ${H}`, `${H}: the name dies out`, `No more ${H}s`]);
        c.hlead = r.pick([
          `There is nobody left of the house of ${H}. Yesterday there were ${num(a)}.`,
          `The house of ${H}, founded by ${h?.of ?? 'a friend of yours'}, died out in the night.`,
        ]);
        c.hmore = `At its best it counted ${num(h?.peak ?? a)}.`;
      } else {
        const up = n > a;
        c.hhead = r.pick(
          up
            ? [`The ${H}s prosper`, `${cap(num(n))} ${H}s and counting`, `A good night for the house of ${H}`]
            : [`News of the ${H}s`, `The house of ${H} in the morning`, `${H}: ${num(n)} left`, `How the ${H}s are doing`],
        );
        c.hlead = r.pick([
          `The house of ${H} counts ${num(n)} living members this morning. Yesterday it was ${num(a)}.`,
          `This morning ${plural(n, 'animal')} ${n === 1 ? 'carries' : 'carry'} the name of ${H}. It was ${num(a)} yesterday.`,
        ]);
        c.hmore = h ? r.pick([`All of them descend from ${h.of}.`, `It began with ${h.of}, on day ${h.day}.`]) : '';
      }
      break;
    }
    case 'fate': {
      const q = I.friends.find(x => x.id === f.id);
      c.name = q?.name;
      c.age = f.a;
      c.house = q ? nameOfHouse(I, q.house) : undefined;
      c.kids = f.n ? plural(f.n, 'child', 'children') : 'no children';
      const h = I.houses.find(x => x.id === q?.house);
      c.hstate = h
        ? h.gone !== undefined || !h.n
          ? 'has died out since'
          : h.n === 1
            ? 'has one member left'
            : `counts ${num(h.n)} members this morning`
        : 'is not in our books';
      const d = Math.round((f.a ?? 0) / 60);
      c.ageword = d < 3 ? 'very young' : d < 7 ? 'in the middle of life' : 'old, as these things go';
      break;
    }
    case 'card': {
      const k = CARD_BY_ID.get(f.card!);
      c.chead = k?.name;
      c.clead = k
        ? new Luck(day, 77).pick([
            `Yesterday the hand outside the glass chose: ${k.name.toLowerCase()}. ${k.text}`,
            `It came from outside, as these things do: ${k.name.toLowerCase()}. ${k.text}`,
            `${k.text} We take it that this was yesterday’s card.`,
            `The glass was tapped yesterday, and this is what followed. ${k.text}`,
            `Somebody out there has made up their mind. The order reads “${k.name}”. ${k.text}`,
          ])
        : undefined;
      break;
    }
    case 'arrival':
      if (f.s === 'hunt') c.sketch = c.sketch;
      break;
  }
  return c;
}
export const nameOfHouse = (I: IslandState, id: number) => I.houses.find(h => h.id === id)?.name ?? houseName(id, I.seed);
const WCOPY = {
  temp: [
    [0.25, ['bitter', 'raw', 'icy']],
    [0.38, ['cold', 'sharp', 'brisk']],
    [0.5, ['cool', 'fresh', 'mild-ish']],
    [0.62, ['mild', 'pleasant', 'soft']],
    [0.74, ['warm', 'close', 'sunny']],
    [9, ['hot', 'baking', 'stifling']],
  ] as [number, string[]][],
  rain: [
    [0.25, ['bone dry', 'dusty', 'not a drop']],
    [0.42, ['mostly dry', 'a stray shower', 'dry spells']],
    [0.6, ['showers', 'some rain', 'changeable']],
    [0.78, ['wet', 'steady rain', 'puddles']],
    [9, ['pouring', 'sodden', 'rain without end']],
  ] as [number, string[]][],
};
export function edition(P: PressRoom): Edition {
  const { S, I, facts, recs, date } = P,
    day = I.day,
    mem = I.press,
    r = new Luck(I.seed, day, 'edition'),
    by = new Map(I.sp.map(s => [s.id, s])),
    last = recs[recs.length - 1],
    first = recs[0],
    A: Article[] = [],
    done = new Set<Fact>();
  const boring = (f: Fact) => (mem.last[key(f)] !== undefined ? Math.max(0, 3.2 - (day - mem.last[key(f)]) * 0.55) : 0),
    key = (f: Fact) =>
      f.k + (f.k === 'trait' ? ':' + f.g : f.k === 'record' || f.k === 'behaviour' ? ':' + f.s : f.k === 'house' ? ':' + f.house : '');
  const ranked = facts
      .map(f => ({ f, w: f.w - boring(f) + r.f() * 0.5 }))
      .sort((a, b) => b.w - a.w)
      .map(q => q.f),
    usable = ranked.filter(f => COPY[f.k] && (!f.sp || by.has(f.sp)));
  const write = (f: Fact, long: boolean): Article | null => {
    const C = COPY[f.k]!,
      c = context(f, I, recs, day),
      h = say(C.head, c, r, mem, day),
      l = say(C.lead, c, r, mem, day, 25);
    if (!h || !l) return null;
    done.add(f);
    mem.last[key(f)] = day;
    const parts = [l],
      m1 = say(C.more, c, r, mem, day, 20);
    if (m1) parts.push(m1);
    if (long) {
      const m2 = say(C.more, c, r, mem, day, 20);
      if (m2 && m2 !== m1) parts.push(m2);
      const e = say(C.end, c, r, mem, day, 18);
      if (e) parts.push(e);
    } else if (r.chance(0.35)) {
      const e = say(C.end, c, r, mem, day, 18);
      if (e) parts.push(e);
    }
    const a: Article = { k: f.k, head: title(h), body: parts.join(' '), sp: f.sp, x: f.x, y: f.y, g: f.g, fact: f };
    if (f.genome) a.art = f.genome;
    else if (f.sp) a.art = by.get(f.sp)?.genome;
    return a;
  };
  // front page
  if (P.still) {
    const a = write({ k: 'still', w: 99, t: P.tick, n: P.still }, true);
    if (a) A.push(a);
  }
  if (day === 1) {
    const b = last?.sp[0];
    const a = write({ k: 'founded', w: 99, t: P.tick, sp: b?.id, n: Math.round(P.tick / GEN_TICKS) }, true);
    if (a) A.push(a);
  }
  for (const f of usable) {
    if (A.length) break;
    if (f.k === 'house' || f.k === 'card' || f.k === 'cause') continue;
    const a = write(f, true);
    if (a) A.push(a);
  }
  if (!A.length || (!P.still && day > 1 && (A[0].fact?.w ?? 9) < 2)) {
    const a = write({ k: 'quiet', w: 1, t: P.tick }, true);
    if (a) A.unshift(a);
  }
  const lead = A[0];
  if (lead && !lead.art && last?.sp[0]) {
    const s = by.get(last.sp[0].id);
    if (s) lead.art = s.genome;
  }
  // short news: no more than two of a kind, and the friends of the reader always get their line
  const kinds: Record<string, number> = {};
  if (lead?.fact) kinds[lead.fact.k] = 1;
  for (const f of usable)
    if (!done.has(f) && (f.k === 'fate' || f.k === 'house') && A.length < 5) {
      const a = write(f, false);
      if (a) A.push(a);
    }
  for (const f of usable) {
    if (A.length >= 8) break;
    if (done.has(f) || (kinds[f.k] ?? 0) >= 2 || (f.k === 'cause' && !r.chance(0.3))) continue;
    const a = write(f, A.length < 3);
    if (a) {
      A.push(a);
      kinds[f.k] = (kinds[f.k] ?? 0) + 1;
    }
  }
  // obituaries
  for (const f of facts
    .filter(q => q.k === 'extinct')
    .sort((a, b) => b.w - a.w)
    .slice(0, 2)) {
    const s = by.get(f.sp!);
    if (!s) continue;
    const heirs = I.sp.filter(q => q.gone === undefined && ancestor(by, q, s.id)),
      c: Ctx = {
        ...context(f, I, recs, day),
        born: Math.max(1, Math.round(s.born / GEN_TICKS)),
        heirs: heirs.length ? list(heirs.slice(0, 3).map(q => 'the ' + q.name + 's')) : undefined,
        heirsc: heirs.length ? `The ${list(heirs.slice(0, 3).map(q => q.name + 's'))} carry on the blood` : 'They leave no descendants',
        food: {
          grazer: 'grass',
          browser: 'leaves',
          'reed-eater': 'reeds',
          'root-digger': 'roots',
          hunter: 'their neighbours',
          scavenger: 'beetles and leftovers',
        }[diet(s.last)],
      };
    A.push({
      k: 'obituary',
      head: `The ${s.name}, generation ${c.born}–${c.gen}`,
      body: say(OBIT, c, r, mem, day, 40),
      sp: s.id,
      art: s.genome,
      by: 'Mrs O. Pym',
    });
  }
  // letters: two or three rival theories about one puzzle in this paper
  const puzzle = usable
    .filter(f => ['trait', 'crash', 'extinct', 'boom', 'move', 'overtake', 'rare', 'outbreak'].includes(f.k))
    .sort((a, b) => (A.some(q => q.fact === b) ? 1 : 0) - (A.some(q => q.fact === a) ? 1 : 0));
  for (const f of puzzle) {
    const t = theories(f, I, last, P.from, r, P.tick);
    if (t.length < 2) continue;
    const c = context(f, I, recs, day),
      q = say(
        [
          'Why {what}',
          'What is behind it: {what}',
          'Readers explain: {what}',
          'On the question of {on}',
          '(Concerning|Regarding) {on}: our readers know better',
          'More ink about {on}',
          'A word about {on}, or several',
          '{on}: the post is heavy',
          'Everybody has a theory about {on}',
          '“I blame…”: letters about {on}',
          'The matter of {on}, continued',
          'Our readers have looked into {on}',
        ],
        {
          what:
            f.k === 'trait'
              ? `the ${c.noun} of the ${c.sps} ${c.are} getting ${c.dir}`
              : f.k === 'crash' || f.k === 'rare'
                ? `the ${c.sps} are dwindling`
                : f.k === 'extinct'
                  ? `the ${c.sps} died out`
                  : f.k === 'move'
                    ? `the ${c.sps} moved`
                    : f.k === 'outbreak'
                      ? `the ${c.plague} came`
                      : `the ${c.sps} do so well`,
          on: f.k === 'trait' ? String(c.noun) : `the ${c.sps}`,
        },
        r,
        mem,
        day,
        12,
      );
    A.push({ k: 'letters', head: q, body: greet(t, r, mem, day, S), theories: t, sp: f.sp, fact: f });
    break;
  }
  const fixes: string[] = [];
  {
    const y = I.papers[I.papers.length - 1],
      bad = y?.articles.find(a => a.fact?.k === 'rare'),
      now = bad && last?.sp.find(s => s.id === bad.sp);
    if (bad && now && now.n > 40)
      fixes.push(
        `Yesterday we all but buried the ${by.get(bad.sp!)?.name}s. There are ${now.n} of them this morning. We apologise to every one.`,
      );
    const t = S.trials.filter(q => q.day === day - 1 && q.design.key === 'letter').pop();
    if (t && y) {
      const w = y.articles.find(a => a.k === 'letters')?.theories?.find(q => q.told === t.design.claim);
      if (w)
        fixes.push(
          t.out.verdict === 'yes'
            ? `The lab has tested yesterday’s letter from ${w.by}. The letter was right. We print this without enthusiasm.`
            : t.out.verdict === 'opposite'
              ? `The lab has tested yesterday’s letter from ${w.by}. The opposite turned out to be true.`
              : `The lab has tested yesterday’s letter from ${w.by}. The result was unclear, which will settle nothing.`,
        );
    }
    if (fixes.length < 1 && r.chance(0.7)) fixes.push(say(FIX, { vol: 3 + r.int(9) }, r, mem, day, 90));
  }
  if (fixes.length) A.push({ k: 'fix', head: 'Corrections', body: fixes.join(' ') });
  // small ads talk about real places and real animals
  const ads: string[] = [],
    alive = last?.sp.filter(s => s.n >= 8 && by.has(s.id)) ?? [];
  for (let i = 0; i < 4; i++) {
    const s = alive.length ? by.get(r.pick(alive).id)! : undefined,
      b = s ? home(s.biome) : 3,
      w = where(6 + r.int(52), 6 + r.int(52));
    const t = say(
      ADS,
      {
        homeA: place(b),
        whereA: w,
        spA: s?.name,
        SPA: s?.name.toUpperCase(),
        spsA: s ? s.name + 's' : undefined,
        foodA: s
          ? { grazer: 'grass', browser: 'heights', 'reed-eater': 'wet feet', 'root-digger': 'mud', hunter: 'blood', scavenger: 'beetles' }[
              diet(s.last)
            ]
          : undefined,
        Season: r.pick(['Reasonable offers', 'No timewasters', 'Must go before winter', 'Viewing by moonlight']),
        adname: r.pick([
          'Pettibone',
          'Mr Grubb',
          'Widow Latch',
          'E. Tansy',
          'the Misses Oakapple',
          'Old Hob',
          'Bartle & Rime',
          'Doxy Fenn',
          'P. Quarrel',
          'Inkerman',
        ]),
        vol: 3 + r.int(29),
      },
      r,
      mem,
      day,
      14,
    );
    if (t && !ads.includes(t)) ads.push(t);
  }
  const T = last?.temp ?? 0.5,
    W = last?.rain ?? 0.5,
    tw = r.pick(WCOPY.temp.find(q => T < q[0])![1]),
    rw = r.pick(WCOPY.rain.find(q => W < q[0])![1]),
    dT = last && first ? last.temp - first.temp : 0;
  const weather = `${cap(tw)}, ${rw}. ${last?.ice ? r.pick(['Ice in the shallows. ', 'The ice age continues. ', 'Mind the ice. ']) : ''}${Math.abs(dT) > 0.05 ? (dT > 0 ? r.pick(['Warmer than yesterday.', 'The glass is rising.']) : r.pick(['Colder than yesterday.', 'The glass is falling.'])) : r.pick(['Much like yesterday.', 'No great change.', 'Steady.'])} ${r.pick(['T. Rudge', 'T. R.', 'Rudge'])}`;
  return {
    day,
    no: S.trials.length * 0 + day,
    date: date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    title: 'The Dome Courier',
    articles: A,
    ads,
    weather,
    price: r.pick(['One acorn', 'Two beetles', 'A fair-sized leaf', 'Three snails', 'One good root', 'Half a moth']),
    motto: say(MOTTO, {}, r, mem, day, 9),
    stats: last
      ? `${last.pop} animals · ${last.sp.filter(s => s.n >= 5).length} species · generation ${Math.round(P.tick / GEN_TICKS)}`
      : '',
    still: P.still,
  };
}
const ancestor = (by: Map<number, SpArch>, s: SpArch, id: number) => {
  let q: SpArch | undefined = s;
  for (let k = 0; q && k < 60; k++) {
    if (q.parent === id) return true;
    q = by.get(q.parent);
  }
  return false;
};
function greet(t: { by: string }[], r: Luck, mem: IslandState['press'], day: number, S: Save): string {
  const [f, b] = [WRITERS[0], WRITERS[1]],
    both = t.some(q => q.by === f) && t.some(q => q.by === b);
  if (both) mem.feud++;
  void S;
  const n = mem.feud;
  if (both && n <= FEUD.length) return FEUD[n - 1];
  if (both)
    return say(
      [
        'Round {n} between the Professor and Sir Barnaby. (We have hidden the good china|The editor holds the coats).',
        'The Professor and Sir Barnaby write again. (Their letters crossed|Neither had read the other’s letter). It shows.',
        'Sir Barnaby and Professor Maudsley-Finch, once (co-authors|friends|engaged, some say), agree on nothing. This is no exception.',
        '{n} times now these two have written on opposite sides of a question. (We keep a tally|The postman keeps a tally).',
        'The Professor used green ink. Sir Barnaby used capital letters. We have corrected both.',
        'Both letters arrived by the same post. (Only one was damp|One smelt of pipe smoke).',
      ],
      { n: cap(num(n)) },
      r,
      mem,
      day,
      8,
    );
  return say(
    [
      'The post brought {k} letters. They cannot all be right.',
      '{K} readers, {k} explanations.',
      'We print {k} letters and take no side.',
      'The editor invites readers to settle this (in the laboratory|with an experiment) and not (in the corridor|with umbrellas).',
      'Opinions, as usual, are free. (Proof costs a little more|Proof is extra).',
      'These letters have been shortened. (They were long|You are welcome).',
      'We asked for facts and received {k} letters.',
      'The postman asked whether all {k} were from the same person. They were not.',
      '{K} answers to one question. The question has asked for some air.',
      'Below, {k} people who were not there explain what happened.',
      'One of the following may be right. We print them in the order in which they shouted.',
      'The laboratory is open to anybody who would rather know than write.',
      'Please read all {k} before breaking anything.',
      'We have removed the remarks about each other’s hats.',
      '{K} theories. The kettle was on throughout.',
      'The editor has read all {k} twice and is no wiser.',
    ],
    { k: num(t.length), K: cap(num(t.length)) },
    r,
    mem,
    day,
    24,
  );
}
void G;
void times;
