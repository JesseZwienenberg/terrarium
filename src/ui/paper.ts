// The Dome Courier on the screen: letterpress, one column, thumb-sized. Every item leads to the place, the species or the graph it speaks of.
import { G } from '../contracts/index.ts';
import type { App } from './app.ts';
import type { Article, Edition, Theory } from '../game/types.ts';
import { TRAIT, cap } from '../game/words.ts';
import { btn, closeAll, d, h, sheet, svg, toast, type Kid, type Sheet } from './dom.ts';
import { draw } from './portrait.ts';
import { I as ICON } from './icons.ts';
import { line } from './charts.ts';
import { speciesSheet } from './creature.ts';
import { speciesHue } from './tint.ts';
import { K } from '../render/plants.ts';
import { MID } from '../contracts/index.ts';

const rule = (cls = '') => h('hr', { class: 'rule ' + cls }),
  ornament = () => d('orn', { 'aria-hidden': 'true' }, '❦');
export function paperSheet(a: App, ed: Edition | undefined, go: { test: (t: Theory) => void; done?: () => void }) {
  if (!ed) {
    toast('The first edition comes out after the first night.');
    return;
  }
  const fresh = !ed.read;
  ed.read = true;
  if (fresh) void a.saveBook();
  a.sound.paper();
  a.emit();
  let s!: Sheet;
  const w = Math.min(innerWidth, 620) - 40,
    dpr = Math.min(2, devicePixelRatio || 1);
  const cut = (g: string, ww: number, hh: number, label: string) => {
    const c = draw(g, Math.round(ww * dpr), Math.round(hh * dpr), 'ink', { label });
    c.style.width = ww + 'px';
    c.style.height = hh + 'px';
    return c;
  };
  const links = (q: Article): Kid => {
    const o: Kid[] = [],
      sp = q.sp ? a.sp(q.sp) : undefined;
    if (sp) o.push(h('button', { class: 'plink', type: 'button', onclick: () => speciesSheet(a, sp.id) }, `The ${sp.name}`));
    if (q.x !== undefined && q.y !== undefined)
      o.push(
        h(
          'button',
          {
            class: 'plink',
            type: 'button',
            onclick: () => {
              closeAll();
              lookAt(a, q.x!, q.y!);
            },
          },
          'The place',
        ),
      );
    if (
      sp &&
      (q.k === 'trait' ||
        q.k === 'boom' ||
        q.k === 'crash' ||
        q.k === 'rare' ||
        q.k === 'overtake' ||
        q.k === 'extinct' ||
        q.k === 'obituary')
    )
      o.push(h('button', { class: 'plink', type: 'button', onclick: () => graph(a, q, sp.id) }, 'The graph'));
    if (q.k === 'climate' || q.k === 'greener' || q.k === 'barer' || q.k === 'iceStart' || q.k === 'iceEnd' || q.k === 'volcano')
      o.push(h('button', { class: 'plink', type: 'button', onclick: () => graph(a, q) }, 'The graph'));
    return o.length ? d('plinks', null, o) : null;
  };
  s = sheet(
    'paper',
    'The Dome Courier',
    () => {
      const [lead, ...rest] = ed.articles,
        obit = rest.filter(q => q.k === 'obituary'),
        letters = rest.find(q => q.k === 'letters'),
        marks = rest.find(q => q.k === 'marks'),
        fix = rest.find(q => q.k === 'fix'),
        news = rest.filter(q => !['obituary', 'letters', 'marks', 'fix'].includes(q.k));
      return [
        h(
          'header',
          { class: 'mast' },
          d('ears', null, h('span', null, `No. ${ed.no}`), h('span', null, `Price: ${ed.price.toLowerCase()}`)),
          h('h2', { class: 'mast-t' }, 'The Dome Courier'),
          h('p', { class: 'motto' }, `“${ed.motto}”`),
          d('date', null, h('span', null, ed.date), h('span', null, `Day ${ed.day}`)),
        ),
        lead
          ? h(
              'article',
              { class: 'lead' },
              h('h2', null, lead.head),
              lead.art
                ? h(
                    'figure',
                    null,
                    cut(lead.art, w, Math.round(w * 0.6), lead.sp ? `Engraving of a ${a.name(lead.sp)}` : 'Engraving of a resident'),
                    h(
                      'figcaption',
                      null,
                      lead.sp && a.sp(lead.sp)
                        ? `${cap(a.name(lead.sp))}. Drawn from life by our engraver.`
                        : 'A resident. Drawn from life by our engraver.',
                    ),
                  )
                : null,
              h('p', { class: 'drop' }, lead.body),
              links(lead),
            )
          : null,
        d('stats', null, ed.stats),
        news.map((q, i) => [
          i ? rule() : null,
          h(
            'article',
            { class: i % 3 === 1 && q.art ? 'pic' : '' },
            i % 3 === 1 && q.art && q.sp ? h('span', { class: 'thumb' }, cut(q.art, 112, 92, `Engraving of a ${a.name(q.sp)}`)) : null,
            h('h3', null, q.head),
            h('p', null, q.body),
            links(q),
          ),
        ]),
        marks ? h('article', { class: 'boxed' }, h('h3', null, marks.head), h('p', null, marks.body)) : null,
        obit.length
          ? [
              d('sect', null, 'Obituaries'),
              obit.map(q =>
                h(
                  'article',
                  { class: 'obit' },
                  q.art ? h('span', { class: 'thumb oval' }, cut(q.art, 104, 104, 'Portrait of the departed')) : null,
                  h('h3', null, q.head),
                  h('p', null, q.body),
                  h('p', { class: 'by' }, q.by ?? ''),
                  links(q),
                ),
              ),
            ]
          : null,
        letters
          ? [
              d('sect', null, 'Letters to the editor'),
              h(
                'article',
                { class: 'letters' },
                h('h3', null, letters.head),
                h('p', { class: 'ed' }, letters.body),
                (letters.theories ?? []).map(t =>
                  h(
                    'blockquote',
                    null,
                    h(
                      'p',
                      null,
                      'Sir, ',
                      /^(I|The|It|There|They|You|Everybody|Everyone|Follow|Look|Has|Did|Had|Nothing|A|In|Two|Ask|Sweep|Forbid|Make)\b(?!’)/.test(
                        t.text,
                      ) && !/^I\b/.test(t.text)
                        ? t.text[0].toLowerCase() + t.text.slice(1)
                        : t.text,
                    ),
                    h('footer', null, t.by),
                    h(
                      'button',
                      {
                        class: 'plink try',
                        type: 'button',
                        onclick: () => {
                          s.close();
                          setTimeout(() => go.test(t), 60);
                        },
                      },
                      svg(ICON.lab),
                      'Test this in the lab',
                    ),
                  ),
                ),
              ),
            ]
          : null,
        ornament(),
        d('sect', null, 'Weather'),
        h('p', { class: 'weather' }, ed.weather),
        ed.ads.length
          ? [
              d('sect', null, 'Small ads'),
              d(
                'ads',
                null,
                ed.ads.map(q => h('p', null, q)),
              ),
            ]
          : null,
        fix ? [d('sect', null, 'Corrections'), h('p', { class: 'fix' }, fix.body)] : null,
        h(
          'p',
          { class: 'colophon' },
          `Printed under glass on ${a.I.id === a.S.here ? 'the premises' : 'the island'}. Facts are recorded; opinions are not.`,
        ),
        d(
          'paper-foot',
          null,
          btn(
            go.done ? 'Fold the paper' : 'Close',
            () => {
              s.close();
            },
            'ink',
          ),
        ),
      ];
    },
    {
      onclose: () => {
        a.sound.paper();
        go.done?.();
      },
    },
  );
}
export function lookAt(a: App, x: number, y: number) {
  const v = a.view;
  v.focus = { x: (x - MID) * K, z: (y - MID) * K, k: 0.5 };
  setTimeout(() => {
    if (!a.follow) v.focus = null;
  }, 9000);
}
/** old editions */
export function archive(a: App, go: { test: (t: Theory) => void }) {
  sheet('note', 'Old newspapers', () => [
    d(
      'list',
      null,
      a.I.papers
        .slice()
        .reverse()
        .map(p =>
          h(
            'button',
            { class: 'row-b', type: 'button', onclick: () => paperSheet(a, p, go) },
            h('b', null, p.articles[0]?.head ?? 'The Dome Courier'),
            h('span', null, `Day ${p.day}, ${p.date}`),
          ),
        ),
    ),
    !a.I.papers.length ? h('p', { class: 'hand' }, 'Nothing printed yet.') : null,
  ]);
}
/** the numbers behind an article */
export function graph(a: App, q: Article, sp?: number) {
  const P = a.I.pop.slice(-61),
    s = sp ? a.sp(sp) : undefined;
  sheet('note', s ? s.name : 'The island', () => {
    const g0 = P[0]?.g ?? 0,
      out: Kid[] = [];
    if (s) {
      const [h0] = [speciesHue(s.genome)];
      out.push(
        h('h3', null, 'Animals alive'),
        d(
          'card-paper',
          null,
          line([{ y: P.map(p => p.s.find(x => x[0] === s.id)?.[1] ?? 0), c: h0 }], {
            from: g0,
            every: 10,
            label: `Number of ${s.name}s over the last ${P.length * 10} generations`,
          }),
        ),
        h('p', { class: 'hand small' }, 'Along the bottom: generations.'),
      );
      const t = TRAIT.find(t => t.g === (q.g ?? G.size));
      if (t && s.days.length > 1)
        out.push(
          h('h3', null, cap(t.noun) + ', average each morning'),
          d(
            'card-paper',
            null,
            line([{ y: s.days.map(x => x[2][t.g] / 2.55), c: h0 }], { from: s.days[0][0], min: 0, max: 100, label: t.noun }),
          ),
        );
    } else
      out.push(
        h('h3', null, 'Temperature'),
        d(
          'card-paper',
          null,
          line([{ y: P.map(p => p.t), c: '#b4502e' }], { from: g0, every: 10, min: 0, max: 100, label: 'Temperature' }),
        ),
        h('h3', null, 'Grass and trees'),
        d('card-paper', null, line([{ y: P.map(p => p.v), c: '#4d6b2c' }], { from: g0, every: 10, label: 'Plants' })),
        h('h3', null, 'Rain'),
        d('card-paper', null, line([{ y: P.map(p => p.r), c: '#2f6487' }], { from: g0, every: 10, min: 0, max: 100, label: 'Rain' })),
      );
    return out;
  });
}
