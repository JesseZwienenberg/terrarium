// The field book: laws with their evidence, milestones, commissions, and the way to the tree, the museum and the old papers.
import { MARKS } from '../game/marks.ts';
import { ORDERS } from '../game/orders.ts';
import type { Theory } from '../game/types.ts';
import { islandById } from '../sim/islands.ts';
import { CARD_BY_ID } from '../sim/cards.ts';
import type { App } from './app.ts';
import { d, h, sheet, svg, type Kid } from './dom.ts';
import { archive } from './paper.ts';
import { digSheet } from './fossil.ts';
import { I as ICON } from './icons.ts';
import { TOOLS, type Lab } from './lab.ts';
import { museumSheet } from './museum.ts';
import { treeSheet } from './tree.ts';
import { calibration } from './today.ts';
import { speciesSheet } from './creature.ts';
import { firstName } from '../game/words.ts';

export function bookSheet(a: App, lab: Lab, go: { test: (t: Theory) => void }) {
  const S = a.S,
    tile = (icon: string, t: string, sub: string, f: () => void) =>
      h(
        'button',
        {
          class: 'tile',
          type: 'button',
          onclick: () => {
            a.sound.paper();
            f();
          },
        },
        svg(icon),
        d('', null, h('b', null, t), h('span', null, sub)),
      ),
    all = Object.values(S.islands),
    gone = all.reduce((n, i) => n + i.sp.filter(s => s.gone !== undefined && s.peak >= 12).length, 0),
    open = S.orders.filter(o => o.done === undefined).length;
  sheet('note book', 'Field book', () => [
    tile(ICON.tree, 'Tree of life', `${a.I.sp.length} species so far`, () => treeSheet(a)),
    tile(ICON.jar, 'Museum', `${gone} on their stands`, () => museumSheet(a)),
    tile(ICON.bone, 'The cut bank', a.I.digs.length === 1 ? 'One bone found' : `${a.I.digs.length} bones found`, () => digSheet(a)),
    tile(ICON.lab, 'Laws', S.laws.length ? `${S.laws.length} so far` : 'none yet', () => laws(a, lab)),
    tile(ICON.pen, 'Commissions', `${open} open, ${S.orders.length - open} fulfilled`, () => orders(a)),
    tile(ICON.star, 'Milestones', `${Object.keys(S.marks).length} of ${MARKS.length}`, () => marksSheet(a)),
    tile(ICON.heart, 'Friends and houses', `${a.I.friends.length} named`, () => friends(a)),
    tile(ICON.eye, 'My predictions', 'How well do I know this island?', () => calibration(a)),
    tile(ICON.paper, 'Old newspapers', a.I.papers.length === 1 ? 'One edition' : `${a.I.papers.length} editions`, () => archive(a, go)),
  ]);
}
export function laws(a: App, lab: Lab) {
  sheet('note', 'Laws', () => [
    h(
      'p',
      { class: 'prose' },
      'A law is an experiment that gave a clear answer. It is only as good as its evidence. One that also holds on another island counts for more.',
    ),
    a.S.laws.length
      ? a.S.laws
          .slice()
          .reverse()
          .map(
            l =>
              h(
                'article',
                { class: 'law' + (l.strong ? ' strong' : '') },
                h('p', { class: 'hand big' }, l.text),
                h(
                  'p',
                  { class: 'dim' },
                  `${l.strong ? '★ ' : ''}Seen on ${l.islands.map(i => islandById(i).name).join(' and ')}. ${l.tests.length} ${l.tests.length === 1 ? 'experiment' : 'experiments'}${l.against ? `, and ${l.against} that ${l.against === 1 ? 'says' : 'say'} the opposite` : ''}.`,
                ),
                d(
                  'row wrap',
                  null,
                  l.tests.slice(-4).map(id => {
                    const t = a.S.trials.find(q => q.id === id);
                    return t ? h('button', { class: 'plink', type: 'button', onclick: () => lab.result(t) }, `Experiment ${id}`) : null;
                  }),
                ),
              ) as Kid,
          )
      : h('p', { class: 'hand' }, 'No laws yet. Run an experiment in the lab.'),
    h('h2', null, 'What laws have brought you'),
    h(
      'p',
      { class: 'prose' },
      `Instruments: ${a.S.tools
        .map(t => TOOLS[t])
        .filter(Boolean)
        .join(', ')}. Cards: ${a.S.cards.length} of ${CARD_BY_ID.size}.`,
    ),
  ]);
}
export function orders(a: App) {
  const S = a.S,
    find = (id: string) => ORDERS.find(o => o.id === id)!,
    gives = (id: string) => {
      const g = find(id).gives,
        o: string[] = [];
      if (g.island) o.push(`a new island, ${islandById(g.island).name}`);
      if (g.tool) o.push(TOOLS[g.tool] ?? 'an instrument');
      if (g.cards?.length) o.push(g.cards.length === 1 ? 'a new card' : `${g.cards.length} new cards`);
      if (g.wing) o.push(`a museum room, “${g.wing}”`);
      return o.join(', ');
    };
  const open = S.orders.filter(o => o.done === undefined),
    done = S.orders.filter(o => o.done !== undefined);
  sheet('note', 'Commissions', () => [
    h('p', { class: 'prose' }, 'From the Society for Small Worlds, which meets on Thursdays. Nothing is lost if you ignore them.'),
    open.map(o => {
      const q = find(o.id);
      return h(
        'article',
        { class: 'order' },
        h('h3', null, q.name),
        h('p', { class: 'hand' }, q.text),
        h('p', { class: 'by' }, q.from),
        o.streak ? h('p', { class: 'dim' }, `${o.streak} of ${q.days} mornings`) : null,
        h('p', { class: 'dim' }, `Reward: ${gives(o.id)}.`),
      );
    }),
    done.length ? [h('h2', null, 'Fulfilled'), done.map(o => h('p', { class: 'hand' }, `✓ ${find(o.id)?.name}, day ${o.done}`))] : null,
  ]);
}
export function marksSheet(a: App) {
  const S = a.S;
  sheet('note', 'Milestones', () => [
    h('p', { class: 'prose' }, 'Nobody switches these on. They are found by measuring.'),
    d(
      'marks',
      null,
      MARKS.map(m => {
        const q = S.marks[m.id];
        return d(
          'mark' + (q ? ' got' : ''),
          null,
          h('b', null, q || !m.secret ? `${q ? '✓ ' : ''}${m.name}` : '?'),
          h(
            'span',
            null,
            q ? `${m.how} ${islandById(q.island).name}, day ${q.day}: ${q.note}.` : m.secret ? 'Something nobody has seen yet.' : m.how,
          ),
        );
      }),
    ),
  ]);
}
export function friends(a: App) {
  const I = a.I;
  sheet('note', 'Friends and houses', () =>
    I.friends.length
      ? [
          I.houses
            .slice()
            .reverse()
            .map(q =>
              h(
                'article',
                { class: 'law' },
                h('h3', null, `House of ${q.name}`),
                h(
                  'p',
                  { class: 'hand' },
                  q.gone !== undefined
                    ? `Began with ${q.of} on day ${q.day}. The name died out on day ${q.gone}. At most ${q.peak} members.`
                    : `Began with ${q.of} on day ${q.day}. ${q.n} living members${q.peak > q.n ? `, once ${q.peak}` : ''}.`,
                ),
              ),
            ),
          h('h2', null, 'Animals you named'),
          d(
            'list',
            null,
            I.friends
              .slice()
              .reverse()
              .map(f =>
                h(
                  'button',
                  { class: 'row-b', type: 'button', onclick: () => speciesSheet(a, f.sp) },
                  h('b', null, f.name),
                  h(
                    'span',
                    null,
                    `${a.name(f.sp)}, ${f.dead ? `died aged ${Math.round(f.dead.age / 60)} days, ${f.dead.kids} young` : 'alive when last seen'}`,
                  ),
                ),
              ),
          ),
        ]
      : h('p', { class: 'hand' }, `Follow an animal and give it a name. ${firstName(7, I.seed)}, for example.`),
  );
}
