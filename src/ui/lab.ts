// The lab: branch any saved evening, ask a question, run both halves in parallel, and let the numbers answer.
import { type Input } from '../contracts/index.ts';
import type { Measure, Op, TrialResult, What } from '../engine/trial.ts';
import { Pool } from '../engine/client.ts';
import { addLaw, checkOrders, lawOf } from '../game/core.ts';
import { causeText, dietIn, judge, lawText, objections } from '../game/stats.ts';
import { measureLabel, opLabel } from '../game/theory.ts';
import { met, goalMeasure, NEED, pickWho, PUZZLES, SALTS, STARTS, type Puzzle } from '../game/puzzles.ts';
import type { Design, Outcome, Trial } from '../game/types.ts';
import { BIO, cap, speciesName, TRAIT, traitOf } from '../game/words.ts';
import { CARD_BY_ID, CARDS } from '../sim/cards.ts';
import { islandById } from '../sim/islands.ts';
import { unpack } from '../sim/save.ts';
import type { App } from './app.ts';
import { btn, closeAll, d, h, refill, sheet, svg, toast, type Kid, type Sheet } from './dom.ts';
import { dots, line } from './charts.ts';
import { I as ICON } from './icons.ts';
import * as db from './db.ts';
import { Bench } from './bench.ts';

const BLUE = '#2f6487',
  RED = '#b4502e';
type Opt = [string, string];
const select = (label: string, opts: Opt[], v: string, f: (v: string) => void) =>
  h(
    'select',
    { class: 'field', 'aria-label': label, onchange: (e: Event) => f((e.target as HTMLSelectElement).value) },
    opts.map(([k, t]) => h('option', { value: k, selected: k === v }, t)),
  );
export class Lab {
  a: App;
  pool: Pool | null = null;
  bench: Bench;
  private wake: any = null;
  constructor(a: App) {
    this.a = a;
    this.bench = new Bench(a, this);
  }
  name = (id: number) => this.a.sp(id)?.name ?? 'strangers';
  names = (id: number) => (this.a.sp(id)?.name ?? 'stranger') + 's';
  dt = (id: number) => dietIn(this.a.sp(id));
  /* ---------- entrance ---------- */
  home() {
    const a = this.a;
    if (!a.S.islands[a.S.here]?.day) {
      toast('The lab opens after the first night.');
      return;
    }
    const s = sheet('lab', 'The lab', () => {
      const T = a.S.trials
          .filter(t => t.design.island === a.I.id || true)
          .slice()
          .reverse(),
        solved = Object.keys(a.S.solved).length;
      const tile = (icon: string, t: string, sub: string, f: () => void, cls = '') =>
        h(
          'button',
          {
            class: 'tile ' + cls,
            type: 'button',
            onclick: () => {
              a.sound.tap();
              f();
            },
          },
          svg(icon),
          d('', null, h('b', null, t), h('span', null, sub)),
        );
      return [
        h('p', { class: 'prose' }, 'Here nothing is permanent. Copies of the island can be flooded, frozen and started over.'),
        a.S.seenHelp.includes('guided')
          ? null
          : tile(
              ICON.star,
              'Your first experiment',
              'Five minutes with a guide: why one pair of worlds proves nothing',
              () => {
                s.close();
                this.guided();
              },
              'hot',
            ),
        tile(ICON.lab, 'New experiment', 'State what you expect, then let two groups of islands decide', () => this.design()),
        tile(ICON.dome, 'Take a copy to the bench', 'Any saved evening, under the glass, to change and run ahead', () =>
          this.pickEvening(),
        ),
        tile(ICON.star, 'Challenges', `${solved} of ${PUZZLES.length} solved`, () => this.puzzles()),
        tile(ICON.tree, 'The Old Dome', 'A world that has been left alone for more than five thousand generations', () => void this.old()),
        T.length
          ? [
              h('h2', null, 'Earlier experiments'),
              d(
                'list',
                null,
                T.slice(0, 60).map(t =>
                  h(
                    'button',
                    { class: 'row-b', type: 'button', onclick: () => this.result(t) },
                    h('b', null, t.design.claim),
                    h(
                      'span',
                      null,
                      `${VERDICT[t.out.verdict]}, ${t.out.a.length} against ${t.out.b.length}, ${islandById(t.design.island).name}`,
                    ),
                  ),
                ),
              ),
            ]
          : null,
      ];
    });
  }
  /* ---------- experiments ---------- */
  fresh(): Design {
    const top = this.a.pop()[0]?.[0] ?? 0;
    return {
      island: this.a.S.here,
      from: 'now',
      ops: [{ k: 'card', id: 'blight' }],
      label: '',
      control: 'same',
      n: 8,
      gens: 20,
      m: { what: 'pop', sp: top },
      dir: -1,
      claim: '',
      mlabel: '',
    };
  }
  finish(D: Design): Design {
    D.label = D.ops.map(o => opLabel(o, this.names)).join(' + ');
    D.mlabel = measureLabel(D.m, this.names);
    D.claim = `${D.ops.length ? D.ops.map(o => causeText(o, this.dt)).join(' and ') : 'Doing nothing'}: the ${D.mlabel.replace(/ \(.*\)$/, '')} will end ${D.dir > 0 ? 'higher' : D.dir < 0 ? 'lower' : 'the same'}.`;
    return D;
  }
  causes(): Opt[] {
    const S = this.a.S,
      live = this.a.pop().filter(q => q[1] >= 3 && this.a.sp(q[0]));
    return [
      ...CARDS.filter(c => S.cards.includes(c.id)).map(c => ['card:' + c.id, 'Card: ' + c.name] as Opt),
      ['climate:0.13:0', 'A warmer climate, for good'],
      ['climate:-0.13:0', 'A colder climate, for good'],
      ['climate:0:0.22', 'A wetter climate, for good'],
      ['climate:0:-0.22', 'A drier climate, for good'],
      ['mutation:0', 'No mutations at all'],
      ['mutation:3', 'Three times as many mutations'],
      ...live.map(q => ['remove:' + q[0], `Take away all ${this.names(q[0])}`] as Opt),
      ...live
        .slice(0, 5)
        .flatMap(q =>
          (['eyes', 'glow', 'size', 'fur', 'armour', 'neck'] as const).map(n => {
            const t = TRAIT.find(t => t.noun.includes(n)) ?? TRAIT[0];
            return [`freeze:${t.g}:${q[0]}`, `Freeze the ${t.noun} of the ${this.names(q[0])}`] as Opt;
          }),
        )
        .filter((x, i, l) => l.findIndex(y => y[0] === x[0]) === i),
    ];
  }
  opOf(k: string): Op {
    const [t, a, b] = k.split(':');
    return t === 'card'
      ? { k: 'card', id: a }
      : t === 'climate'
        ? { k: 'lab', op: { op: 'climate', temp: +a, rain: +b } }
        : t === 'mutation'
          ? { k: 'lab', op: { op: 'mutation', v: +a } }
          : t === 'remove'
            ? { k: 'lab', op: { op: 'removeSpecies', sp: +a } }
            : { k: 'lab', op: { op: 'freeze', gene: +a, sp: +b, v: Math.round(this.a.sp(+b)?.last[+a] ?? 128) } };
  }
  keyOf(o: Op): string {
    return o.k === 'card'
      ? 'card:' + o.id
      : o.k === 'genome'
        ? 'add'
        : o.op.op === 'climate'
          ? `climate:${o.op.temp}:${o.op.rain}`
          : o.op.op === 'mutation'
            ? 'mutation:' + o.op.v
            : o.op.op === 'removeSpecies'
              ? 'remove:' + o.op.sp
              : o.op.op === 'freeze'
                ? `freeze:${o.op.gene}:${o.op.sp ?? 0}`
                : 'paint';
  }
  minutes(D: Design) {
    const per = this.a.msGen || this.a.I.nightMs! / 200 || 150,
      jobs = D.n * (D.control === 'same' ? 2 : 1),
      lanes = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    return (Math.ceil(jobs / lanes) * D.gens * per * 1.25) / 1000;
  }
  async evenings(): Promise<Opt[]> {
    const k = (await db.keys(`eve:${this.a.S.here}:`)).map(x => +x.split(':')[2]).sort((a, b) => b - a);
    return [
      ['now', this.a.bench ? 'the bench, as it is' : 'the island as it is now'],
      ...k.map(n => [`eve:${this.a.S.here}:${n}`, n === 1 ? 'the very beginning' : `the evening of day ${n - 1}`] as Opt),
    ];
  }
  design(D0?: Design) {
    const D: Design = D0 ? structuredClone(D0) : this.fresh(),
      a = this.a;
    let eves: Opt[] = [[D.from, D.from === 'now' ? 'the island as it is now' : 'a saved evening']];
    const s = sheet('lab', 'New experiment', () => null);
    const re = () => refill(s, body());
    void this.evenings().then(e => {
      eves = e;
      if (!e.some(q => q[0] === D.from)) D.from = 'now';
      re();
    });
    const WH: Opt[] = [
        ['pop', 'the number'],
        ['gene', 'a trait'],
        ['biome', 'the home'],
        ['alive', 'survival'],
        ['share', 'the share of the population'],
        ['deathsBy', 'a cause of death'],
        ['night', 'night activity'],
        ['clump', 'crowding'],
        ['camo', 'camouflage'],
        ['species', 'the number of species'],
        ['plants', 'the grass'],
        ['trees', 'the trees'],
        ['illness', 'illness'],
      ],
      own = (w: What) => !['species', 'plants', 'trees', 'illness', 'hunters', 'burrows'].includes(w);
    const body = (): Kid => {
      const live = a.pop().filter(q => a.sp(q[0]));
      this.finish(D);
      const secs = this.minutes(D),
        num = (l: string, v: number, set: (n: number) => void, list: number[]) =>
          d(
            'steps',
            { role: 'group', 'aria-label': l },
            list.map(n =>
              h(
                'button',
                {
                  type: 'button',
                  class: 'step' + (n === v ? ' on' : ''),
                  'aria-pressed': String(n === v),
                  onclick: () => {
                    set(n);
                    re();
                  },
                },
                String(n),
              ),
            ),
          );
      return [
        d0(D0),
        h('h2', null, 'I expect that'),
        D.ops.map((o, i) =>
          d(
            'row',
            null,
            select(
              'Cause',
              this.keyOf(o) === 'paint' || o.k === 'genome' ? [[this.keyOf(o), opLabel(o, this.names)], ...this.causes()] : this.causes(),
              this.keyOf(o),
              v => {
                D.ops[i] = this.opOf(v);
                re();
              },
            ),
            D.ops.length > 1
              ? h(
                  'button',
                  {
                    class: 'round small',
                    type: 'button',
                    'aria-label': 'Remove this cause',
                    onclick: () => {
                      D.ops.splice(i, 1);
                      re();
                    },
                  },
                  svg(ICON.close),
                )
              : null,
          ),
        ),
        D.ops.length < 3
          ? btn(
              'and also…',
              () => {
                D.ops.push({ k: 'card', id: a.S.cards.find(c => !D.ops.some(o => o.k === 'card' && o.id === c)) ?? 'warm' });
                re();
              },
              'quiet slim',
            )
          : null,
        h('h2', null, 'will change'),
        d(
          'row wrap',
          null,
          select('What changes', WH, D.m.what, v => {
            D.m = {
              what: v as What,
              sp: own(v as What) ? D.m.sp || live[0]?.[0] : 0,
              gene: D.m.gene ?? TRAIT[0].g,
              biome: D.m.biome ?? 5,
              cause: D.m.cause ?? 0,
            };
            re();
          }),
          D.m.what === 'gene'
            ? select(
                'Which trait',
                TRAIT.map(t => [String(t.g), t.noun]),
                String(D.m.gene),
                v => {
                  D.m.gene = +v;
                  re();
                },
              )
            : null,
          D.m.what === 'biome'
            ? select(
                'Where',
                BIO.map((b, i) => [String(i), b]),
                String(D.m.biome),
                v => {
                  D.m.biome = +v;
                  re();
                },
              )
            : null,
          D.m.what === 'deathsBy'
            ? select(
                'Which cause',
                ['hunger', 'old age', 'hunters', 'disease', 'cold', 'heat', 'drowning'].map((b, i) => [String(i), b]),
                String(D.m.cause),
                v => {
                  D.m.cause = +v;
                  re();
                },
              )
            : null,
          own(D.m.what)
            ? select(
                'Of which animals',
                [...live.map(q => [String(q[0]), 'of the ' + this.names(q[0])] as Opt), ['0', 'of all animals']],
                String(D.m.sp ?? 0),
                v => {
                  D.m.sp = +v;
                  re();
                },
              )
            : null,
        ),
        h('h2', null, 'so that it ends'),
        d(
          'steps three',
          null,
          (
            [
              [1, 'higher ↑'],
              [-1, 'lower ↓'],
              [0, 'the same ='],
            ] as [1 | -1 | 0, string][]
          ).map(([v, t]) =>
            h(
              'button',
              {
                type: 'button',
                class: 'step' + (v === D.dir ? ' on' : ''),
                'aria-pressed': String(v === D.dir),
                onclick: () => {
                  D.dir = v;
                  re();
                },
              },
              t,
            ),
          ),
        ),
        h('h2', null, 'How I will test it'),
        d(
          'opt',
          null,
          h('span', null, 'Copies of'),
          select('Start from', eves, D.from, v => {
            D.from = v;
            re();
          }),
        ),
        d(
          'opt',
          null,
          h('span', null, 'Treated islands'),
          num(
            'Treated islands',
            D.n,
            n => {
              D.n = n;
            },
            [1, 2, 4, 8, 12],
          ),
        ),
        d(
          'opt',
          null,
          h('span', null, 'Compared with'),
          select(
            'Compared with',
            [
              ['same', `${D.n} untouched ${D.n === 1 ? 'copy' : 'copies'}`],
              ['none', 'themselves, before the change'],
            ],
            D.control,
            v => {
              D.control = v as 'same' | 'none';
              re();
            },
          ),
        ),
        d(
          'opt',
          null,
          h('span', null, 'Generations'),
          num(
            'Generations',
            D.gens,
            n => {
              D.gens = n;
            },
            [5, 10, 20, 40, 80],
          ),
        ),
        d('claim', null, D.claim),
        d(
          'row between',
          null,
          h(
            'span',
            { class: 'dim' },
            `About ${secs < 50 ? Math.max(5, Math.round(secs / 5) * 5) + ' seconds' : Math.max(1, Math.round(secs / 60)) + ' min'} on this phone`,
          ),
          btn(
            'Run it',
            () => {
              s.close();
              void this.run(D);
            },
            'main',
          ),
        ),
      ];
    };
    re();
  }
  /** run the islands of both groups and show them arriving */
  async run(D: Design, o: { guided?: (t: Trial) => void } = {}): Promise<Trial | null> {
    const a = this.a;
    this.finish(D);
    let bytes: Uint8Array;
    try {
      bytes = await a.bytes(D.from, D.island);
    } catch (e) {
      toast((e as Error).message);
      return null;
    }
    const both = D.control === 'same',
      total = both ? D.n * 2 : D.n,
      jobs = Array.from({ length: total }, (_, i) => ({ ops: both && i < D.n ? [] : D.ops, salt: 1000 + a.S.nextTrial * 100 + i })),
      order = jobs.map((j, i) => ({ j, i })).sort((x, y) => (x.i % D.n) - (y.i % D.n) || x.i - y.i); // pairs side by side, so both groups fill up together
    let off = false;
    const bar = h('i'),
      txt = h('p', { class: 'dim', 'aria-live': 'polite' }, 'Making copies of the island…'),
      pool = (this.pool = new Pool());
    void this.awake(true);
    const s = sheet(
      'lab',
      'Running',
      () => [
        d('claim', null, D.claim),
        d(
          'group',
          null,
          both
            ? [
                h('span', null, 'Untouched'),
                d(
                  'domes',
                  null,
                  jobs.slice(0, D.n).map(() => svg(ICON.dome, undefined, 'mini a')),
                ),
              ]
            : null,
          h('span', null, D.label),
          d(
            'domes',
            null,
            jobs.slice(both ? D.n : 0).map(() => svg(ICON.dome, undefined, 'mini b')),
          ),
        ),
        d('progress', null, bar),
        txt,
        btn('Stop', () => s.close(), 'quiet'),
      ],
      {
        onclose: () => {
          off = true;
          pool.stop();
          void this.awake(false);
        },
      },
    );
    const domes = [...s.body.querySelectorAll('.mini')],
      shown = both ? jobs.map((_, i) => domes[i]) : domes,
      t0 = performance.now();
    let res: (TrialResult[] | null)[] = [];
    const paint = (f: number) => {
      bar.style.setProperty('--v', String(f));
      const left = f > 0.08 ? (((performance.now() - t0) / f) * (1 - f)) / 1000 : 0;
      txt.textContent =
        f < 0.08
          ? 'The islands are under way.'
          : left < 4
            ? 'Nearly there.'
            : `About ${left > 90 ? Math.round(left / 60) + ' minutes' : Math.round(left) + ' seconds'} to go.`;
      const k = Math.floor(f * total);
      order.slice(0, k).forEach(q => shown[q.i]?.classList.add('full'));
    };
    try {
      res = await pool.run(
        bytes,
        order.map(q => q.j),
        D.gens,
        [D.m],
        paint,
      );
    } catch (e) {
      if (!off) toast('The experiment stopped: ' + (e as Error).message);
      s.close();
      return null;
    }
    if (off) return null;
    const R: (TrialResult | undefined)[] = [];
    order.forEach((q, i) => {
      R[q.i] = res[i]?.[0];
    });
    a.msGen = ((performance.now() - t0) * Math.min(pool.size, total)) / total / D.gens;
    pool.stop();
    const val = (r?: TrialResult) => r?.end,
      A = both ? R.slice(0, D.n) : R,
      B = both ? R.slice(D.n) : R,
      av = both ? A.map(val) : A.map(r => r?.series.find(v => v !== null)),
      ok = (x: (number | null | undefined)[]) => x.filter((v): v is number => typeof v === 'number');
    const x = ok(av),
      y = ok(B.map(val));
    if (!x.length || !y.length) {
      s.close();
      toast(
        'Every one of these animals died out in one of the groups, so there is nothing to compare. Try “survival” or “the number” instead.',
      );
      return null;
    }
    const out: Outcome = {
        a: x,
        b: y,
        sa: both ? A.map(r => r?.series ?? []) : [],
        sb: B.map(r => r?.series ?? []),
        ...judge(x, y, D.dir),
      },
      t: Trial = { id: a.S.nextTrial++, day: a.S.islands[a.S.here].day, design: D, out };
    let news: Kid = null;
    if (!o.guided) {
      a.S.trials.push(t);
      if (a.S.trials.length > 300) a.S.trials.shift();
      const l = lawOf(D, out, this.name, this.dt);
      if (l) {
        const cards = a.S.cards.length,
          tools = a.S.tools.length,
          r = addLaw(a.S, a.I, t, lawText(D, out, this.name, this.dt), l.key, t.day);
        const got =
          a.S.cards.length > cards
            ? `A new card: “${CARD_BY_ID.get(a.S.cards[a.S.cards.length - 1])?.name}”.`
            : a.S.tools.length > tools
              ? `A new instrument: ${TOOLS[a.S.tools[a.S.tools.length - 1]] ?? 'see your instruments'}.`
              : '';
        if (r.fresh)
          news = d(
            'law new',
            null,
            h('b', null, 'A law for the field book'),
            h('p', null, r.law.text),
            got ? h('p', { class: 'got' }, got) : null,
          );
        else if (r.stronger)
          news = d(
            'law new',
            null,
            h('b', null, 'An old law, now stronger'),
            h('p', null, `${r.law.text} It holds on ${r.law.islands.length} islands.`),
          );
      }
      for (const q of checkOrders(a.S, null)) toast(`Commission fulfilled: “${q.name}”.`, 5000);
      await a.saveBook();
      a.emit();
    }
    s.close();
    a.sound.stamp();
    setTimeout(() => {
      if (o.guided) o.guided(t);
      else this.result(t, news);
    }, 80);
    return t;
  }
  result(t: Trial, news: Kid = null, foot: Kid = null) {
    const D = t.design,
      o = t.out,
      both = D.control === 'same',
      f = (v: number) => (Number.isFinite(v) ? (Math.abs(v) >= 20 ? String(Math.round(v)) : v.toFixed(1)) : '?');
    const s = sheet('lab', 'Result', () => {
      const la = both ? 'Untouched' : 'Before',
        lb = D.label.length > 26 ? 'Treated' : cap(D.label),
        one = o.b.length < 2,
        obj = objections(D, o),
        box = d(
          'careful',
          { hidden: true },
          h(
            'ul',
            null,
            obj.map(q => h('li', null, q)),
          ),
          !obj.length ? h('p', null, 'A fair design. Nothing to object to.') : null,
        );
      return [
        d('claim', null, D.claim),
        d('stamp ' + o.verdict, { role: 'status' }, VERDICT[o.verdict]),
        d(
          'card-paper graph',
          null,
          dots(o.a, o.b, { la, lb, unit: '' }),
          h('p', { class: 'axis' }, `${cap(D.mlabel)}. Every mark is one island, after ${D.gens} generations.`),
        ),
        one
          ? h('p', { class: 'hand big' }, `Difference: ${f(o.d)}. With one island a side there is no way to say how much of that is luck.`)
          : [
              interval(o),
              h(
                'p',
                { class: 'hand big' },
                `The treated islands ended ${f(Math.abs(o.d))} ${o.d >= 0 ? 'higher' : 'lower'} on average, somewhere between ${f(o.lo)} and ${f(o.hi)}. ${size(o.es)}`,
              ),
            ],
        d(
          'card-paper graph',
          null,
          line([...o.sa.map(y => ({ y, c: BLUE, w: 1.2, o: 0.55 })), ...o.sb.map(y => ({ y, c: RED, w: 1.2, o: 0.6 }))], {
            from: 1,
            h: 150,
            label: `The course of every island`,
          }),
          h('p', { class: 'axis' }, `The course of every island. Blue: ${la.toLowerCase()}. Red: treated.`),
        ),
        news,
        btn(
          'Look at it carefully',
          e => {
            box.hidden = !box.hidden;
            (e.currentTarget as HTMLElement).setAttribute('aria-expanded', String(!box.hidden));
          },
          'quiet',
        ),
        box,
        foot ??
          d(
            'row between',
            null,
            btn(
              'Change and repeat',
              () => {
                s.close();
                setTimeout(() => this.design(D), 60);
              },
              'quiet',
            ),
            btn('Done', () => s.close(), 'main'),
          ),
      ];
    });
    return s;
  }
  /** keep the phone awake while the islands run */
  private async awake(on: boolean) {
    try {
      if (on) this.wake = await (navigator as any).wakeLock?.request('screen');
      else {
        await this.wake?.release();
        this.wake = null;
      }
    } catch {
      /* not allowed, not needed */
    }
  }
  /* ---------- the first experiment ---------- */
  guided() {
    const a = this.a,
      top = a.pop()[0]?.[0] ?? 0,
      nm = this.names(top),
      D: Design = this.finish({ ...this.fresh(), ops: [{ k: 'card', id: 'pox' }], m: { what: 'pop', sp: top }, dir: -1, n: 1, gens: 15 });
    const page = (title: string, kids: Kid, go: string, f: () => void) => {
      const s = sheet('lab', title, () => [
        kids,
        d(
          'row end',
          null,
          btn(
            go,
            () => {
              s.close();
              setTimeout(f, 80);
            },
            'main',
          ),
        ),
      ]);
    };
    const pair = (t: Trial) =>
      d(
        'card-paper graph',
        null,
        line(
          [
            { y: t.out.sa[0], c: BLUE, w: 2.6 },
            { y: t.out.sb[0], c: RED, w: 2.6 },
          ],
          { from: 1, label: 'Two islands' },
        ),
        h('p', { class: 'axis' }, `Number of ${nm}, generation by generation`),
      );
    page(
      'Your first experiment',
      [
        h(
          'p',
          { class: 'prose' },
          `Say you want to know whether a stray pox leaves fewer ${nm}. The obvious test: make two copies of your island, let the pox loose on one, and compare.`,
        ),
        h('p', { class: 'prose' }, 'Let us do exactly that.'),
      ],
      'Make two copies',
      () =>
        void this.run(D, {
          guided: t1 => {
            page(
              'One pair',
              [
                pair(t1),
                h(
                  'p',
                  { class: 'prose' },
                  `Blue was left alone. Red got the pox. After ${D.gens} generations red has ${Math.abs(Math.round(t1.out.d))} ${t1.out.d < 0 ? 'fewer' : 'more'}. ${t1.out.d < 0 ? 'So the pox did it. Case closed?' : 'So the pox is good for them. Case closed?'}`,
                ),
                h('p', { class: 'prose' }, 'Before you believe it, one more pair. This time nothing at all is different between the two.'),
              ],
              'Two untouched copies',
              () =>
                void this.run(
                  { ...D, ops: [], claim: '' },
                  {
                    guided: t2 => {
                      page(
                        'The same island, twice',
                        [
                          pair(t2),
                          h(
                            'p',
                            { class: 'prose' },
                            `Nobody touched either of these, and still they ended ${Math.abs(Math.round(t2.out.d))} apart. One animal turns left instead of right, another starves, and a few generations later it is a different island.`,
                          ),
                          h(
                            'p',
                            { class: 'prose' },
                            'So a single pair can “prove” anything. The way out is to use many copies on each side, and to look at whether the groups differ more than the islands within a group.',
                          ),
                        ],
                        'Eight against eight',
                        () =>
                          void this.run(
                            { ...D, n: 8 },
                            {
                              guided: t3 => {
                                a.S.trials.push(t3);
                                if (!a.S.seenHelp.includes('guided')) a.S.seenHelp.push('guided');
                                a.S.intro = Math.max(a.S.intro, 9);
                                const l = lawOf(t3.design, t3.out, this.name, this.dt);
                                let news: Kid = null;
                                if (l) {
                                  const r = addLaw(a.S, a.I, t3, lawText(t3.design, t3.out, this.name, this.dt), l.key, t3.day);
                                  news = d(
                                    'law new',
                                    null,
                                    h('b', null, 'Your first law'),
                                    h('p', null, r.law.text),
                                    h('p', { class: 'got' }, 'Laws go into the field book. This one brings you a new instrument.'),
                                  );
                                }
                                void a.saveBook();
                                a.emit();
                                this.result(t3, [
                                  h(
                                    'p',
                                    { class: 'prose' },
                                    t3.out.verdict === 'unclear'
                                      ? 'Now you can see it: the two groups overlap too much. Whatever the pox did, it is smaller than ordinary luck. “Unclear” is an honest result, and a common one.'
                                      : 'Now the groups can be told apart, and the range below the dots does not touch zero. This you may believe, until someone repeats it and finds otherwise.',
                                  ),
                                  news,
                                ]);
                              },
                            },
                          ),
                      );
                    },
                  },
                ),
            );
          },
        }),
    );
  }
  /* ---------- evenings and the bench ---------- */
  async pickEvening() {
    const e = await this.evenings(),
      s = sheet('lab', 'Which evening?', () => [
        h('p', { class: 'prose' }, 'A copy goes under the glass. The real island is put aside until you come back.'),
        d(
          'list',
          null,
          e.map(([k, t]) =>
            h(
              'button',
              {
                class: 'row-b',
                type: 'button',
                onclick: async () => {
                  closeAll();
                  void s;
                  try {
                    await this.bench.open(await this.a.bytes(k), this.a.S.islands[this.a.S.here], k === 'now' ? 'A copy of today' : cap(t));
                  } catch (x) {
                    toast((x as Error).message);
                  }
                },
              },
              h('b', null, cap(t)),
            ),
          ),
        ),
      ]);
  }
  async old() {
    closeAll();
    const a = this.a;
    toast('The Old Dome is being carried in…');
    try {
      const [b, j] = await Promise.all([
        fetch('old/world.bin').then(r => {
          if (!r.ok) throw new Error('missing');
          return r.arrayBuffer();
        }),
        fetch('old/book.json').then(r => r.json()),
      ]);
      await this.bench.open(new Uint8Array(b), j, 'The Old Dome', true);
      if (!a.S.seenHelp.includes('old')) {
        a.S.seenHelp.push('old');
        void a.saveBook();
      }
    } catch {
      toast('The Old Dome could not be opened. It needs one visit with a connection.');
    }
  }
  /* ---------- challenges ---------- */
  puzzles() {
    const a = this.a;
    sheet('lab', 'Challenges', () => [
      h(
        'p',
        { class: 'prose' },
        'Each is a world of its own with one thing to bring about. You choose what to change at the start; after that it is out of your hands. Three islands run at once, and two must get there.',
      ),
      d(
        'list',
        null,
        PUZZLES.map(p => {
          const q = a.S.solved[p.id];
          return h(
            'button',
            { class: 'row-b' + (q ? ' ok' : ''), type: 'button', onclick: () => void this.puzzle(p) },
            h('b', null, `${q ? '✓ ' : ''}${p.name}`),
            h('span', null, `${'●'.repeat(p.level)}${'○'.repeat(5 - p.level)}  ${STARTS[p.start].text.toLowerCase()}`),
          );
        }),
      ),
    ]);
  }
  async puzzle(p: Puzzle) {
    const a = this.a;
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await (await fetch(`starts/${p.start}.bin`)).arrayBuffer());
    } catch {
      toast('This challenge needs one visit with a connection.');
      return;
    }
    const w = await unpack(bytes),
      rec = w.recs[w.recs.length - 1],
      who: number[] = [];
    for (const q of p.who ?? []) who.push(pickWho(q, rec, who));
    const taken = new Set<string>(),
      nm = new Map<number, string>();
    for (const s of w.species.filter(s => s.died < 0 && s.n >= 5)) {
      const n = speciesName({ id: s.id, first: s.first, biome: s.biome }, w.seed, taken);
      taken.add(n);
      nm.set(s.id, n);
    }
    const N = (id: number) => (nm.get(id) ?? 'stranger') + 's',
      fill = (t: string) => t.replaceAll('{a}', N(who[0])).replaceAll('{b}', N(who[1]));
    const ops: Op[] = [];
    const s = sheet('lab', p.name, () => null),
      live = rec.sp.filter(q => q.n >= 5),
      opts = (): Opt[] => [
        ['', 'Choose a change…'],
        ...(p.tools.includes('cards')
          ? CARDS.filter(c => (!p.cards || p.cards.includes(c.id)) && !p.not?.includes(c.id)).map(
              c => ['card:' + c.id, 'Card: ' + c.name] as Opt,
            )
          : []),
        ...(p.tools.includes('climate')
          ? ([
              ['climate:0.13:0', 'Warmer, for good'],
              ['climate:-0.13:0', 'Colder, for good'],
              ['climate:0:0.22', 'Wetter, for good'],
              ['climate:0:-0.22', 'Drier, for good'],
            ] as Opt[])
          : []),
        ...(p.tools.includes('mutation')
          ? ([
              ['mutation:0', 'No mutations'],
              ['mutation:3', 'Three times the mutations'],
            ] as Opt[])
          : []),
        ...(p.tools.includes('remove') ? live.map(q => ['remove:' + q.id, 'Take away the ' + N(q.id)] as Opt) : []),
      ];
    let last: { r: TrialResult[][]; ok: boolean } | null = null;
    const label = (o: Op) => opLabel(o, N);
    const re = () =>
      refill(s, [
        h('p', { class: 'prose big' }, fill(p.text)),
        d(
          'facts',
          null,
          d('fact', null, h('span', null, 'Time'), h('b', null, `${p.gens} generations`)),
          d('fact', null, h('span', null, 'Changes'), h('b', null, `${p.moves} at most`)),
        ),
        h('h2', null, 'Goal'),
        h(
          'ul',
          { class: 'goals' },
          p.goals.map(g => h('li', null, fill(g.label))),
        ),
        h('h2', null, 'Who lives there'),
        d(
          'row wrap',
          null,
          live.map(q => d('chip', null, `${N(q.id)}: ${q.n}`)),
        ),
        h('h2', null, 'What will you change?'),
        ops.map((o, i) =>
          d(
            'row between chosen',
            null,
            h('b', null, label(o)),
            h(
              'button',
              {
                class: 'round small',
                type: 'button',
                'aria-label': 'Take back',
                onclick: () => {
                  ops.splice(i, 1);
                  re();
                },
              },
              svg(ICON.close),
            ),
          ),
        ),
        ops.length < p.moves
          ? select('Add a change', opts(), '', v => {
              if (v) {
                ops.push(this.opOfW(v, w));
                re();
              }
            })
          : null,
        last
          ? [
              h('h2', null, last.ok ? 'Solved' : 'Not yet'),
              last.r[0].map((_, gi) => {
                const g = p.goals[gi];
                return d(
                  'card-paper graph',
                  null,
                  line(
                    last!.r.map((r, i) => ({ y: r[gi].series, c: [BLUE, RED, '#4d6b2c'][i], w: 2 })),
                    { from: 1, label: g.label, max: g.what === 'gene' ? 100 : undefined, min: 0 },
                  ),
                  h('p', { class: 'axis' }, `${fill(g.label)}: ${last!.r.filter(r => met(g, r[gi])).length} of 3 islands`),
                );
              }),
            ]
          : null,
        d(
          'row end',
          null,
          btn(last ? 'Try again' : 'Start', () => void go(), 'main', { disabled: !ops.length }),
        ),
      ]);
    re();
    const go = async () => {
      const bar = h('i'),
        pool = new Pool();
      let off = false;
      const q = sheet(
        'lab',
        'Three islands',
        () => [h('p', { class: 'prose' }, ops.map(label).join(', ')), d('progress', null, bar), btn('Stop', () => q.close(), 'quiet')],
        {
          onclose: () => {
            off = true;
            pool.stop();
          },
        },
      );
      void this.awake(true);
      try {
        const r = await pool.run(
          bytes,
          SALTS.map(salt => ({ ops: [...(p.given ?? []), ...ops], salt })),
          p.gens,
          p.goals.map(g => goalMeasure(g, who)),
          f => bar.style.setProperty('--v', String(f)),
        );
        if (off) return;
        const R = r.filter((x): x is TrialResult[] => !!x),
          ok = R.filter(x => x.every((y, i) => met(p.goals[i], y))).length >= NEED;
        last = { r: R, ok };
        q.close();
        if (ok) {
          a.sound.bell(3);
          a.S.solved[p.id] = { day: a.I.day, best: Math.min(ops.length, a.S.solved[p.id]?.best ?? 99) };
          const n = Object.keys(a.S.solved).length;
          if (n % 4 === 0) {
            const c = CARDS.find(c => !a.S.cards.includes(c.id));
            if (c) {
              a.S.cards.push(c.id);
              toast(`Solved. And a new card: “${c.name}”.`, 5000);
            }
          } else toast('Solved.');
          await a.saveBook();
        } else a.sound.glass();
        re();
        s.body.scrollTo({ top: 1e5, behavior: a.reduced ? 'auto' : 'smooth' });
      } catch (e) {
        if (!off) toast((e as Error).message);
      } finally {
        void this.awake(false);
      }
    };
  }
  private opOfW(k: string, _w: unknown): Op {
    const [t, x] = k.split(':');
    return t === 'remove' ? { k: 'lab', op: { op: 'removeSpecies', sp: +x } } : this.opOf(k);
  }
}
export const TOOLS: Record<string, string> = {
  scent: 'the scent map',
  hunter: 'the hunter map',
  pressure: 'the selection gauge',
  flow: 'gene-flow arrows',
  brain: 'the brain viewer',
  scentmap2: 'the President’s loupe',
};
const VERDICT = { yes: 'Supported', opposite: 'Contradicted', unclear: 'Inconclusive', none: 'No difference' };
const size = (e: number) => {
  const v = Math.abs(e);
  return v > 8
    ? 'Every treated island differs from every other.'
    : `That is ${v.toFixed(1)} times the usual spread between islands: ${v < 0.3 ? 'next to nothing' : v < 0.7 ? 'a small effect' : v < 1.3 ? 'a sizeable effect' : 'a large effect'}.`;
};
/** the difference and its range on a line with zero marked */
function interval(o: Outcome) {
  const m = Math.max(Math.abs(o.lo), Math.abs(o.hi)) * 1.15 || 1,
    X = (v: number) => 170 + (v / m) * 156;
  const e = svg(
    `<path d="M14 26H326" stroke="currentColor" opacity=".25"/><path d="M170 8V44" stroke="currentColor" stroke-width="1.500" stroke-dasharray="3 3"/><rect x="${X(o.lo)}" y="19" width="${Math.max(2, X(o.hi) - X(o.lo))}" height="14" rx="7" fill="${RED}" opacity=".3"/><circle cx="${X(o.d)}" cy="26" r="7" fill="${RED}"/><text x="170" y="58" text-anchor="middle">no difference</text><text x="16" y="58">lower</text><text x="324" y="58" text-anchor="end">higher</text>`,
    '0 0 340 62',
    'chart-svg',
  );
  e.removeAttribute('aria-hidden');
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', `Difference ${o.d.toFixed(1)}, range ${o.lo.toFixed(1)} to ${o.hi.toFixed(1)}`);
  return d('card-paper', null, e);
}
const d0 = (D: Design | undefined) =>
  D?.key === 'letter' ? h('p', { class: 'dim' }, 'Filled in from the letter. Change what you like.') : null;
void traitOf;
export type { Sheet, Input, Measure };
