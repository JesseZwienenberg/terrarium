// Pages about one animal and one species: genes, brain, family, history.
import { G, GENE_LABEL, GENES, GEN_TICKS, IN_NAMES, NG, NH, NIN, NOUT, OUT_NAMES, V, VF, type CreatureInfo } from '../contracts/index.ts';
import { TRAIT, colour, diet, firstName, home, houseName, marks, place, sketch, causeOf, cap, an } from '../game/words.ts';
import { legCount } from '../sim/body.ts';
import { fromB64, toB64 } from '../sim/math.ts';
import type { App } from './app.ts';
import { add, btn, clear, d, h, refill, sheet, toast } from './dom.ts';
import { draw, Turntable } from './portrait.ts';
import { line } from './charts.ts';
import type { SpArch } from '../game/types.ts';
import { specimenFrom } from './museum.ts';

const OFFS = { h: 0, hh: NIN * NH, ho: NIN * NH + NH * NH, io: NIN * NH + NH * NH + NH * NOUT };
export const geneLabel = (g: number) => GENE_LABEL[GENES[g]] ?? TRAIT.find(t => t.g === g)?.noun ?? '';
export function geneBars(m: ArrayLike<number>, other?: ArrayLike<number>, label = 'species average') {
  return d(
    'genes',
    null,
    TRAIT.map(t => {
      const v = m[t.g] / 255,
        o = other ? other[t.g] / 255 : null;
      return d(
        'gene',
        { role: 'img', 'aria-label': `${t.noun}: ${Math.round(v * 100)} of 100${o !== null ? `, ${label} ${Math.round(o * 100)}` : ''}` },
        h('span', null, cap(geneLabel(t.g))),
        h('b', { style: { '--v': v, '--o': o ?? -1 } }, h('i'), o !== null ? h('u') : null),
        h('em', null, String(Math.round(v * 100))),
      );
    }),
  );
}
export function genesSheet(a: App, i: CreatureInfo) {
  const s = a.sp(i.sp),
    g = i.genome;
  sheet('note', 'Genes', () => [
    h(
      'p',
      { class: 'prose' },
      `Every bar is a gene. The small mark is the average of ${s ? 'the ' + s.name + 's' : 'its kind'}. Nothing here was chosen by anyone.`,
    ),
    geneBars(g, s?.last),
    h(
      'p',
      { class: 'hand' },
      `${legCount(g[G.legs]) || 'No'} legs. ${cap(colour(g))}. Likes it ${g[G.tempPref] > 150 ? 'warm' : g[G.tempPref] < 95 ? 'cold' : 'neither hot nor cold'}. ${g[G.nocturnal] > 140 ? 'Built for the night.' : 'Built for the day.'} Prefers partners ${g[G.choosy] < 70 ? 'of any description' : `that are ${colour({ ...Array.from(g), [G.hue]: g[G.prefHue], [G.sat]: 180, [G.light]: 130 } as any)}`}.`,
    ),
  ]);
}
export function brainSheet(a: App, id: number) {
  let on = true;
  sheet(
    'note brain',
    'Brain',
    () => {
      const c = h('canvas', { class: 'fill' }),
        note = h(
          'p',
          { class: 'hand', 'aria-live': 'polite' },
          'Left: what it senses. Middle: eight cells with a memory. Right: what it does.',
        );
      let info: CreatureInfo | null = a.info;
      const W = Math.min(innerWidth - 32, 560),
        H = Math.min(innerHeight * 0.68, 640),
        dpr = Math.min(2, devicePixelRatio || 1);
      c.width = W * dpr;
      c.height = H * dpr;
      c.style.height = H + 'px';
      const x = c.getContext('2d')!;
      let pick = -1;
      const paint = () => {
        if (!on || !c.isConnected) return;
        if (a.info?.id === id) info = a.info;
        if (!info) return;
        const w = info.genome.subarray(NG),
          I = info.inputs,
          B = info.hidden,
          O = info.outputs,
          yi = (k: number) => 14 + (k * (H - 28)) / (NIN - 1),
          yh = (k: number) => 40 + (k * (H - 80)) / (NH - 1),
          yo = (k: number) => 40 + (k * (H - 80)) / (NOUT - 1),
          xi = W * 0.36,
          xh = W * 0.58,
          xo = W * 0.78;
        x.setTransform(dpr, 0, 0, dpr, 0, 0);
        x.clearRect(0, 0, W, H);
        x.lineCap = 'round';
        const ln = (x0: number, y0: number, x1: number, y1: number, v: number, hot: boolean) => {
          const s = Math.min(1, Math.abs(v));
          if (s < 0.09 && !hot) return;
          x.globalAlpha = hot ? 0.95 : Math.min(0.75, s * 0.8);
          x.strokeStyle = v > 0 ? '#b4502e' : '#2f6487';
          x.lineWidth = 0.6 + s * 2.6;
          x.beginPath();
          x.moveTo(x0, y0);
          x.bezierCurveTo((x0 + x1) / 2, y0, (x0 + x1) / 2, y1, x1, y1);
          x.stroke();
        };
        for (let i = 0; i < NIN; i++)
          for (let k = 0; k < NH; k++)
            ln(xi, yi(i), xh, yh(k), (I[i] * (w[i * NH + k] - 128)) / 60, pick === i && Math.abs(w[i * NH + k] - 128) > 25);
        for (let k = 0; k < NH; k++)
          for (let o = 0; o < NOUT; o++)
            ln(
              xh,
              yh(k),
              xo,
              yo(o),
              (B[k] * (w[OFFS.ho + k * NOUT + o] - 128)) / 60,
              pick === 100 + o && Math.abs(w[OFFS.ho + k * NOUT + o] - 128) > 25,
            );
        x.globalAlpha = 1;
        const dot = (X: number, Y: number, v: number, r: number) => {
          x.fillStyle = v > 0 ? '#b4502e' : '#2f6487';
          x.beginPath();
          x.arc(X, Y, r * (0.35 + 0.65 * Math.min(1, Math.abs(v))), 0, 7);
          x.fill();
          x.strokeStyle = '#3a2a24';
          x.lineWidth = 1;
          x.beginPath();
          x.arc(X, Y, r, 0, 7);
          x.stroke();
        };
        x.font = '600 12.5px "Alegreya Sans",sans-serif';
        x.fillStyle = '#3a2a24';
        x.textBaseline = 'middle';
        for (let i = 0; i < NIN; i++) {
          dot(xi, yi(i), I[i], 5);
          x.fillStyle = '#3a2a24';
          x.textAlign = 'right';
          x.fillText(IN_NAMES[i], xi - 9, yi(i));
        }
        for (let k = 0; k < NH; k++) dot(xh, yh(k), B[k], 9);
        for (let o = 0; o < NOUT; o++) {
          dot(xo, yo(o), O[o], 7);
          x.fillStyle = '#3a2a24';
          x.textAlign = 'left';
          x.fillText(OUT_NAMES[o], xo + 12, yo(o));
        }
        requestAnimationFrame(() => setTimeout(paint, 160));
      };
      requestAnimationFrame(paint);
      c.addEventListener('click', e => {
        const y = e.offsetY,
          X = e.offsetX;
        if (X < W * 0.42) {
          pick = Math.round(((y - 14) / (H - 28)) * (NIN - 1));
          note.textContent = `Lines from “${IN_NAMES[Math.max(0, Math.min(NIN - 1, pick))]}”: red pushes a cell on, blue holds it back.`;
        } else if (X > W * 0.7) {
          const o = Math.max(0, Math.min(NOUT - 1, Math.round(((y - 40) / (H - 80)) * (NOUT - 1))));
          pick = 100 + o;
          note.textContent = `Everything that decides “${OUT_NAMES[o]}”.`;
        } else pick = -1;
      });
      return [c, note];
    },
    {
      onclose: () => {
        on = false;
      },
    },
  );
}
export function familySheet(a: App, i: CreatureInfo) {
  const I = a.I,
    hs = I.houses.find(q => q.id === i.house),
    nm = hs?.name ?? houseName(i.house, I.seed);
  const s = sheet('note', `House of ${nm}`, () => h('p', { class: 'prose' }, 'Looking through the parish books…'));
  void a.eng.call<{ id: number; sp: number; age: number; kids: number }[]>('members', { key: a.key, house: i.house }).then(m => {
    m.sort((x, y) => y.age - x.age);
    const row = (q: (typeof m)[0]) =>
      h(
        'button',
        {
          class: 'row-b',
          type: 'button',
          onclick: () => {
            s.close();
            void a.setFollow(q.id);
          },
        },
        h('b', null, `${a.friend(q.id)?.name ?? firstName(q.id, I.seed)}${q.id === i.id ? ' (this one)' : ''}`),
        h('span', null, `${a.name(q.sp)}, ${Math.round(q.age / 60)} days old, ${q.kids} young`),
      );
    refill(s, [
      h(
        'p',
        { class: 'prose' },
        `The name goes from mother to child. ${m.length === 1 ? 'One member is alive' : `${m.length} members are alive`} now.${hs ? ` You have followed this house since day ${hs.day}, when it began with ${hs.of}.` : ''}`,
      ),
      hs && hs.hist.length > 1
        ? d(
            'card-paper',
            null,
            h('h3', null, 'Living members, by morning'),
            line([{ y: hs.hist, c: '#8d3b2b' }], { h: 110, from: hs.day, label: 'Living members of the house' }),
          )
        : null,
      h('h3', null, 'Parents'),
      h(
        'p',
        { class: 'hand' },
        i.mother
          ? `Mother: ${firstName(i.mother, I.seed)}. Father: ${firstName(i.father, I.seed)}.${m.some(q => q.id === i.mother) ? ' The mother is still alive.' : ''}`
          : 'One of the first settlers. No parents on record.',
      ),
      h('h3', null, 'Living members'),
      d('list', null, m.slice(0, 40).map(row)),
      !hs ? h('p', { class: 'prose' }, 'Give this animal a name, and the Courier will follow its house.') : null,
    ]);
  });
}
export function speciesSheet(a: App, id: number, o: { stay?: boolean } = {}) {
  const s = a.sp(id);
  if (!s) {
    toast('This animal belongs to no species we know of yet.');
    return;
  }
  s.seen = true;
  const I = a.I,
    now = a.pop().find(q => q[0] === id)?.[1] ?? 0,
    rec = a.rec?.sp.find(q => q.id === id),
    kids = I.sp.filter(q => q.parent === id),
    par = I.sp.find(q => q.id === s.parent),
    w = Math.min(innerWidth - 40, 520),
    days = s.days,
    gone = s.gone !== undefined;
  const sh = sheet('note species', s.name, () => {
    const tt = new Turntable(s.genome, w, Math.round(w * 0.72), { still: a.reduced, night: a.view.night > 0.7 });
    let px = 0;
    tt.el.style.touchAction = 'pan-y';
    tt.el.addEventListener('pointerdown', e => {
      px = e.clientX;
      tt.spin = 0;
      tt.el.setPointerCapture(e.pointerId);
    });
    tt.el.addEventListener('pointermove', e => {
      if (e.buttons || e.pointerType === 'touch') {
        tt.turn -= (e.clientX - px) * 0.012;
        px = e.clientX;
      }
    });
    const traits = TRAIT.map(t => ({ t, d: s.last[t.g] - s.first[t.g] }))
        .filter(q => Math.abs(q.d) > 15)
        .sort((x, y) => Math.abs(y.d) - Math.abs(x.d))
        .slice(0, 4),
      pick = d('trait-pick');
    let sel = traits[0]?.t.g ?? TRAIT[0].g;
    const chart = d('chart');
    const redraw = () => {
      clear(chart);
      if (days.length > 1)
        add(chart, [
          line([{ y: days.map(q => q[2][sel] / 2.55), c: '#8d3b2b' }], {
            h: 120,
            from: days[0][0],
            min: 0,
            max: 100,
            label: 'Average by morning',
          }),
        ]);
    };
    const sl = h(
      'select',
      {
        class: 'field',
        'aria-label': 'Which gene',
        onchange: (e: Event) => {
          sel = +(e.target as HTMLSelectElement).value;
          redraw();
        },
      },
      TRAIT.map(t => h('option', { value: t.g, selected: t.g === sel }, cap(geneLabel(t.g)))),
    );
    redraw();
    void pick;
    return [
      d('turn', null, tt.el),
      h('p', { class: 'latin' }, s.latin),
      h('p', { class: 'hand big' }, `${cap(sketch(s.last, s.biome, rec?.meat))}.`),
      d(
        'facts',
        null,
        fact('Alive now', gone ? 'none' : String(now)),
        fact('Most ever', String(s.peak)),
        fact('First seen', 'gen. ' + Math.max(1, Math.round(s.born / GEN_TICKS))),
        fact(gone ? 'Died out' : 'Lives in', gone ? 'gen. ' + Math.round(s.died / GEN_TICKS) : cap(place(home(s.biome)).slice(4))),
      ),
      par
        ? h(
            'p',
            { class: 'prose' },
            'Split from the ',
            h(
              'a',
              {
                href: '#',
                onclick: (e: Event) => {
                  e.preventDefault();
                  speciesSheet(a, par.id);
                },
              },
              par.name + 's',
            ),
            '.',
          )
        : h('p', { class: 'prose' }, s.how === 'arrival' ? 'Came ashore from somewhere else.' : 'One of the first settlers.'),
      kids.length
        ? h(
            'p',
            { class: 'prose' },
            'Gave rise to ',
            kids.map((k, i) => [
              i ? ', ' : '',
              h(
                'a',
                {
                  href: '#',
                  onclick: (e: Event) => {
                    e.preventDefault();
                    speciesSheet(a, k.id);
                  },
                },
                k.name + 's',
              ),
            ]),
            '.',
          )
        : null,
      s.cause && s.cause.some(v => v)
        ? h('p', { class: 'prose' }, `Most of them ${gone ? 'died' : 'die'} ${causeOf(s.cause.indexOf(Math.max(...s.cause)))}.`)
        : null,
      traits.length
        ? [
            h('h3', null, 'Changed since it began'),
            h(
              'ul',
              { class: 'hand' },
              traits.map(q =>
                h(
                  'li',
                  null,
                  `${cap(geneLabel(q.t.g))}: ${Math.round(s.first[q.t.g] / 2.55)} then, ${Math.round(s.last[q.t.g] / 2.55)} now`,
                ),
              ),
            ),
          ]
        : null,
      days.length > 1 ? d('card-paper', null, d('row', null, h('h3', null, 'One gene, day by day'), sl), chart) : null,
      d('card-paper', null, h('h3', null, 'All genes, now and at the start'), geneBars(s.last, s.first, 'at the start')),
      d(
        'row wrap',
        null,
        !gone && now
          ? btn(
              'Find one',
              async () => {
                const f = a.f;
                if (!f) return;
                let b = 0,
                  v = -1;
                for (let k = 0; k < f.n; k++)
                  if (f.c[k * VF + V.sp] === id && f.c[k * VF + V.scale] > v) {
                    v = f.c[k * VF + V.scale];
                    b = f.c[k * VF];
                  }
                if (b) {
                  closeAllBut();
                  await a.setFollow(b);
                }
              },
              'main',
            )
          : null,
        btn('Hear it', () => {
          a.sound.wake();
          a.sound.call(fromB64(s.genome), 1);
        }),
        !gone ? btn('Take a specimen', () => specimenFrom(a, s)) : null,
        a.S.tools.includes('pressure') && !gone ? btn('What is selected?', () => pressure(a, s)) : null,
      ),
    ];
  });
  void sh;
  void o;
  void marks;
  void diet;
  void an;
  void GENES;
  void toB64;
}
import { closeAll } from './dom.ts';
const closeAllBut = () => closeAll();
const fact = (k: string, v: string) => d('fact', null, h('span', null, k), h('b', null, v));
export function pressure(a: App, s: SpArch) {
  const sh = sheet('note', 'Selection, now', () => h('p', { class: 'prose' }, 'Counting children…'));
  void a.eng.call<{ gene: number; d: number }[]>('pressure', { key: a.key, sp: s.id }).then(q => {
    const r = q.filter(x => TRAIT.some(t => t.g === x.gene)).slice(0, 10);
    refill(sh, [
      h(
        'p',
        { class: 'prose' },
        `Among the ${s.name}s alive now: how do the parents of many differ from the rest? A bar to the right means that those with more of it have more young. Small groups give noisy bars.`,
      ),
      r.length
        ? d(
            'push',
            null,
            r.map(x => {
              const t = TRAIT.find(t => t.g === x.gene)!,
                v = Math.max(-1, Math.min(1, x.d / 0.8));
              return d(
                'push-r',
                { role: 'img', 'aria-label': `${t.noun}: ${x.d > 0 ? 'more' : 'less'} is favoured` },
                h('span', null, cap(geneLabel(t.g))),
                h('b', { style: { '--v': v } }, h('i', { class: v < 0 ? 'neg' : '' })),
                h('em', null, x.d > 0 ? t.up : t.down),
              );
            }),
          )
        : h('p', { class: 'hand' }, 'Too few parents to say anything.'),
    ]);
  });
}
