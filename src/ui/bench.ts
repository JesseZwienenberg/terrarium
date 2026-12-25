// A branch under the glass: run it ahead, reshape it, compare it. The real island waits on the shelf.
import { islandById } from '../sim/islands.ts';
import type { Input, LabOp } from '../contracts/index.ts';
import type { IslandState, Specimen } from '../game/types.ts';
import { cap, TRAIT } from '../game/words.ts';
import { CARD_BY_ID, CARDS } from '../sim/cards.ts';
import type { App } from './app.ts';
import type { Lab } from './lab.ts';
import { add, ask, btn, clear, d, h, refill, sheet, svg, toast, $, type Kid } from './dom.ts';
import { I as ICON } from './icons.ts';
import { lapse } from './lapse.ts';
import { treeSheet } from './tree.ts';
import { speciesSheet } from './creature.ts';
import { bands } from './charts.ts';
import { speciesHue } from './tint.ts';

type Brush = Extract<LabOp, { op: 'paint' }>['what'];
const BRUSH: [Brush, string][] = [
  ['raise', 'Raise'],
  ['lower', 'Lower'],
  ['wet', 'Water'],
  ['dry', 'Dry out'],
  ['plant', 'Plant'],
  ['bare', 'Clear'],
];
export class Bench {
  a: App;
  lab: Lab;
  el = d('bench');
  title = '';
  private brush: Brush = 'raise';
  constructor(a: App, lab: Lab) {
    this.a = a;
    this.lab = lab;
  }
  async open(bytes: Uint8Array, from: IslandState, title: string, old = false) {
    this.title = title;
    this.a.benchName = old ? title : `Copy of ${islandById(from.id).name}`;
    await this.a.branch(bytes, from);
    document.body.classList.add('benching');
    if (!this.el.isConnected) $('hud').append(this.el);
    this.draw();
    if (old) toast('This world has been left alone for thousands of generations. Tap anything.', 5500);
  }
  private item(icon: string, t: string, f: () => void) {
    return h(
      'button',
      {
        class: 'dock-b',
        type: 'button',
        onclick: () => {
          this.a.sound.tap();
          f();
        },
      },
      svg(icon),
      h('span', null, t),
    );
  }
  draw() {
    clear(this.el);
    add(this.el, [
      d('bench-t', null, h('b', null, this.title), h('span', null, 'Lab copy. Nothing here touches your island.')),
      h(
        'nav',
        { class: 'dock on', 'aria-label': 'Lab bench' },
        this.item(ICON.next, 'Run ahead', () => this.ahead()),
        this.item(ICON.hand, 'Change', () => this.change()),
        this.item(ICON.star, 'Species', () => this.species()),
        this.item(ICON.lab, 'Test', () => this.lab.design()),
        this.item(ICON.close, 'Put away', () => void this.close()),
      ),
    ]);
  }
  async close() {
    this.a.brush = null;
    this.el.remove();
    document.body.classList.remove('benching', 'painting');
    await this.a.leaveBench();
  }
  ahead() {
    const s = sheet('small lab', 'Run ahead', () => [
      h('p', { class: 'prose' }, 'How many generations?'),
      d(
        'steps',
        null,
        [10, 25, 50, 100, 200].map(n =>
          h(
            'button',
            {
              class: 'step',
              type: 'button',
              onclick: () => {
                s.close();
                setTimeout(() => void this.run(n), 60);
              },
            },
            String(n),
          ),
        ),
      ),
    ]);
  }
  async run(n: number) {
    const a = this.a;
    try {
      await a.ahead(n, j => lapse(a, j, 6 + n * 0.17, n));
      this.draw();
    } catch (e) {
      a.busy = '';
      toast((e as Error).message);
    }
  }
  species() {
    const a = this.a;
    sheet('lab', 'Who lives here', () => {
      const P = a.I.pop.slice(-40);
      return [
        P.length > 3
          ? d(
              'card-paper',
              null,
              bands(
                P,
                id => {
                  const s = a.sp(id);
                  return s ? speciesHue(s.genome, 0.6) : '#999';
                },
                { label: 'Numbers of every species over time' },
              ),
              h('p', { class: 'axis' }, `Numbers over the last ${P.length * 10} generations`),
            )
          : null,
        d(
          'list',
          null,
          a.pop().map(([id, n]) => {
            const s = a.sp(id);
            return s
              ? h(
                  'button',
                  { class: 'row-b', type: 'button', onclick: () => speciesSheet(a, id) },
                  h('b', null, h('i', { class: 'dotc', style: { background: speciesHue(s.genome, 0.6) } }), s.name),
                  h('span', null, `${n} animals`),
                )
              : null;
          }),
        ),
        btn('Tree of life', () => treeSheet(a), 'quiet'),
      ];
    });
  }
  private async op(op: LabOp, say: string) {
    await this.a.tamper({ t: 0, k: 'lab', op } as Input);
    toast(say);
  }
  change() {
    const a = this.a;
    const s = sheet('lab', 'Change this copy', () => null),
      live = () => a.pop().filter(q => a.sp(q[0])),
      S = { sp: live()[0]?.[0] ?? 0, gene: TRAIT[0].g, v: 50, temp: 0, rain: 0 },
      sel = (l: string, o: [string, string][], v: string, f: (v: string) => void) =>
        h(
          'select',
          {
            class: 'field',
            'aria-label': l,
            onchange: (e: Event) => {
              f((e.target as HTMLSelectElement).value);
              re();
            },
          },
          o.map(([k, t]) => h('option', { value: k, selected: k === v }, t)),
        ),
      who = () =>
        sel(
          'Species',
          live().map(q => [String(q[0]), a.sp(q[0])!.name + 's']),
          String(S.sp),
          v => {
            S.sp = +v;
          },
        );
    const slide = (l: string, k: 'temp' | 'rain' | 'v', lo: number, hi: number, lab: (v: number) => string) => {
      const o = h('output', null, lab(S[k])),
        r = h('input', { type: 'range', min: String(lo), max: String(hi), value: String(S[k]), 'aria-label': l }) as HTMLInputElement;
      r.addEventListener('input', () => {
        S[k] = +r.value;
        o.textContent = lab(S[k]);
      });
      return d('opt', null, h('span', null, l), r, o);
    };
    const body = (): Kid => [
      h('h2', null, 'Reshape the land'),
      d(
        'row wrap',
        null,
        BRUSH.map(([k, t]) =>
          btn(
            t,
            () => {
              s.close();
              this.paint(k);
            },
            'quiet slim',
          ),
        ),
      ),
      h('h2', null, 'Play any card'),
      sel('Card', [['', 'Choose a card…'], ...CARDS.map(c => [c.id, c.name] as [string, string])], '', v => {
        if (v) {
          s.close();
          void a.tamper({ t: 0, k: 'card', id: v }).then(() => toast(CARD_BY_ID.get(v)!.name));
        }
      }),
      h('h2', null, 'Climate, for good'),
      slide('Warmth', 'temp', -30, 30, v => (v === 0 ? 'as it is' : v > 0 ? `+${v}` : String(v))),
      slide('Rain', 'rain', -45, 45, v => (v === 0 ? 'as it is' : v > 0 ? `+${v}` : String(v))),
      btn(
        'Set the climate',
        () => {
          s.close();
          void this.op({ op: 'climate', temp: S.temp / 100, rain: S.rain / 100 }, 'The climate changes.');
        },
        'quiet',
      ),
      h('h2', null, 'Animals'),
      who(),
      d(
        'row wrap',
        null,
        btn(
          'Take them all away',
          () => {
            s.close();
            void this.op({ op: 'removeSpecies', sp: S.sp }, `The ${a.name(S.sp)}s are gone from this copy.`);
          },
          'quiet slim',
        ),
        btn(
          'Bring in others…',
          () => {
            s.close();
            this.bring();
          },
          'quiet slim',
        ),
      ),
      h('h2', null, 'Hold one gene still'),
      sel(
        'Gene',
        TRAIT.map(t => [String(t.g), cap(t.noun)]),
        String(S.gene),
        v => {
          S.gene = +v;
          S.v = Math.round((a.sp(S.sp)?.last[+v] ?? 128) / 2.55);
        },
      ),
      slide('Fixed at', 'v', 0, 100, v => String(v)),
      btn(
        `Freeze it for the ${a.name(S.sp)}s`,
        () => {
          s.close();
          void this.op(
            { op: 'freeze', gene: S.gene, sp: S.sp, v: Math.round(S.v * 2.55) },
            'From now on this gene is the same in every child.',
          );
        },
        'quiet',
      ),
      h('h2', null, 'Mutation'),
      d(
        'row wrap',
        null,
        btn(
          'None at all',
          () => {
            s.close();
            void this.op({ op: 'mutation', v: 0 }, 'Children are now a plain mix of their parents.');
          },
          'quiet slim',
        ),
        btn(
          'Three times as much',
          () => {
            s.close();
            void this.op({ op: 'mutation', v: 3 }, 'Children differ more from their parents.');
          },
          'quiet slim',
        ),
        btn(
          'As usual',
          () => {
            s.close();
            void this.op({ op: 'mutation', v: 1 }, 'Back to normal.');
          },
          'quiet slim',
        ),
      ),
    ];
    const re = () => refill(s, body());
    re();
  }
  bring() {
    const a = this.a,
      all: { name: string; genome: string; from: string }[] = [
        ...a.S.museum.map((q: Specimen) => ({ name: q.name, genome: q.genome, from: 'museum' })),
        ...Object.values(a.S.islands).flatMap(i =>
          i.sp.filter(s => s.peak >= 20).map(s => ({ name: s.name, genome: s.genome, from: s.gone !== undefined ? 'extinct' : 'living' })),
        ),
      ].reverse();
    const s = sheet('lab', 'Bring in', () => [
      h('p', { class: 'prose' }, 'Thirty animals of a kind you know come ashore.'),
      d(
        'list',
        null,
        all.slice(0, 120).map(q =>
          h(
            'button',
            {
              class: 'row-b',
              type: 'button',
              onclick: () => {
                s.close();
                void a.tamper({ t: 0, k: 'genome', g: q.genome, n: 30, label: q.name }).then(() => toast(`${cap(q.name)}s come ashore.`));
              },
            },
            h('b', null, q.name),
            h('span', null, q.from),
          ),
        ),
      ),
    ]);
  }
  paint(k: Brush) {
    const a = this.a;
    this.brush = k;
    a.brush = (x, y) => {
      a.sound.dig();
      void a.tamper({ t: 0, k: 'lab', op: { op: 'paint', what: this.brush, x, y, r: 6 } });
    };
    document.body.classList.add('painting');
    const p = $('hud').querySelector('.panel')!;
    clear(p);
    add(p, [
      d(
        'aim',
        null,
        h('p', null, 'Tap the island to paint.'),
        d(
          'row wrap',
          null,
          BRUSH.map(([b, t]) =>
            h(
              'button',
              {
                type: 'button',
                class: 'step' + (b === this.brush ? ' on' : ''),
                onclick: (e: Event) => {
                  this.brush = b;
                  p.querySelectorAll('.step').forEach(q => q.classList.toggle('on', q === e.currentTarget));
                },
              },
              t,
            ),
          ),
        ),
        btn(
          'Done',
          () => {
            a.brush = null;
            p.classList.remove('in');
            document.body.classList.remove('painting');
          },
          'main',
        ),
      ),
    ]);
    p.classList.add('in');
  }
}
void ask;
