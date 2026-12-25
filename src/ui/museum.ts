// The museum: everyone who is gone, on a stand you can turn. And one way back, once per species, into another world.
import { GEN_TICKS } from '../contracts/index.ts';
import type { SpArch, Specimen } from '../game/types.ts';
import { ORDERS } from '../game/orders.ts';
import { cap, causeOf, home, place, sketch } from '../game/words.ts';
import { islandById } from '../sim/islands.ts';
import type { App } from './app.ts';
import { ask, btn, d, h, sheet, svg, toast } from './dom.ts';
import { draw, Turntable } from './portrait.ts';
import * as db from './db.ts';
import { I as ICON } from './icons.ts';

/** a model of a living species, kept with your own note */
export function specimenFrom(a: App, s: SpArch) {
  if (a.bench) {
    toast('Only animals from your own islands go into the museum.');
    return;
  }
  if (a.S.museum.some(q => q.sp === s.id && q.island === a.I.id)) {
    toast(`There is already a ${s.name} in the museum.`);
    return;
  }
  a.S.museum.push({
    id: a.S.nextSpecimen++,
    name: s.name,
    latin: s.latin,
    genome: s.genome,
    island: a.I.id,
    day: a.I.day,
    sp: s.id,
    note: `Modelled from life on day ${a.I.day}.`,
  });
  void a.saveBook();
  a.sound.stamp();
  toast(`A model of the ${s.name} goes into the museum.`);
}
interface Piece {
  s: SpArch;
  island: string;
  model?: Specimen;
}
export function museumSheet(a: App) {
  const all: Piece[] = Object.values(a.S.islands)
      .flatMap(i => i.sp.filter(s => s.gone !== undefined && s.peak >= 12).map(s => ({ s, island: i.id })))
      .sort((x, y) => y.s.gone! - x.s.gone! || y.s.id - x.s.id),
    models: Piece[] = a.S.museum.flatMap(m => {
      const s = a.S.islands[m.island]?.sp.find(q => q.id === m.sp);
      return s && s.gone === undefined ? [{ s: { ...s, genome: m.genome }, island: m.island, model: m }] : [];
    }),
    wings = a.S.orders
      .filter(o => o.done !== undefined)
      .map(o => ORDERS.find(q => q.id === o.id)?.gives.wing)
      .filter(Boolean) as string[];
  let n = 24;
  const stand = (p: Piece) =>
    h(
      'button',
      { class: 'stand', type: 'button', onclick: () => specimen(a, p) },
      draw(p.s.genome, 236, 190, 'note', { label: p.s.name }),
      h('b', null, p.s.name),
      h('span', null, p.model ? `model, day ${p.model.day}` : `${islandById(p.island).name}, † day ${p.s.gone}`),
    );
  const grid = d('stands', null, all.slice(0, n).map(stand));
  const more = btn(
    'Next room',
    () => {
      all.slice(n, n + 24).forEach(p => grid.append(stand(p)));
      n += 24;
      if (n >= all.length) more.remove();
    },
    'quiet',
  );
  sheet('note museum', 'Museum', () => [
    h(
      'p',
      { class: 'prose' },
      all.length
        ? `${all.length} species that are no longer with us. Tap one to turn it round.`
        : 'Nobody has died out yet. The stands are ready.',
    ),
    wings.length
      ? d(
          'row wrap',
          null,
          wings.map(w => d('chip', null, w)),
        )
      : null,
    grid,
    all.length > n ? more : null,
    models.length ? [h('h2', null, 'Models of the living'), d('stands', null, models.map(stand))] : null,
  ]);
}
export function specimen(a: App, p: Piece) {
  const s = p.s,
    w = Math.min(innerWidth - 40, 480),
    used = a.S.museum.some(q => q.sp === s.id && q.island === p.island && q.sent),
    life = Math.round((s.died - s.born) / GEN_TICKS);
  sheet('note specimen', s.name, () => {
    const t = new Turntable(s.genome, w, Math.round(w * 0.82), { still: a.reduced });
    let px = 0;
    t.el.style.touchAction = 'pan-y';
    t.el.addEventListener('pointerdown', e => {
      px = e.clientX;
      t.spin = 0;
      t.el.setPointerCapture(e.pointerId);
    });
    t.el.addEventListener('pointermove', e => {
      if (e.buttons || e.pointerType === 'touch') {
        t.turn -= (e.clientX - px) * 0.012;
        px = e.clientX;
      }
    });
    let k = 0;
    (s.cause ?? []).forEach((v, i) => {
      if (v > (s.cause![k] ?? 0)) k = i;
    });
    return [
      d(
        'case',
        null,
        t.el,
        d(
          'brass',
          null,
          h('b', null, cap(s.name)),
          h('i', null, s.latin),
          h(
            'span',
            null,
            `${islandById(p.island).name}${p.model ? '' : `, generation ${Math.max(1, Math.round(s.born / GEN_TICKS))} to ${Math.round(s.died / GEN_TICKS)}`}`,
          ),
        ),
      ),
      h('p', { class: 'hand big' }, `${cap(sketch(s.last, s.biome))}.`),
      h(
        'p',
        { class: 'prose' },
        p.model
          ? p.model.note
          : `It lasted ${life} generations and never counted more than ${s.peak}. Most of them died ${causeOf(k)}. It lived mainly in ${place(home(s.biome))}.`,
      ),
      d(
        'row wrap',
        null,
        btn('Hear its call', () => {
          a.sound.wake();
          a.sound.call(
            Uint8Array.from(atob(s.genome), c => c.charCodeAt(0)),
            1,
          );
        }),
        !p.model
          ? used
            ? h('p', { class: 'dim' }, 'This one has been sent back into the world. It can only be done once.')
            : btn('Return it to another world', () => void send(a, p))
          : null,
      ),
    ];
  });
}
/** the price: today's card. And it can be done once for every species. */
async function send(a: App, p: Piece) {
  if (a.bench) {
    toast('Put the lab copy away first.');
    return;
  }
  const to = Object.values(a.S.islands).filter(i => i.id !== p.island && i.awake);
  if (!to.length) {
    toast('You need another awake island for this. The Society lends them out with its commissions.');
    return;
  }
  const t = to.find(i => i.id === a.S.here) ?? to[0];
  if (t.hand.done !== undefined) {
    toast(`This costs the day’s card on ${islandById(t.id).name}, and you have already used it. Come back tomorrow.`);
    return;
  }
  if (
    !(await ask(
      `Return the ${p.s.name}?`,
      `Thirty of them will be set ashore on ${islandById(t.id).name}. It costs today’s card there, and it can be done only once for this species. Nobody can say whether they will make it.`,
      'Set them ashore',
    ))
  )
    return;
  const inp = { t: 0, k: 'genome' as const, g: p.s.genome, n: 30, label: p.s.name };
  if (t.id === a.S.here) await a.eng.input(t.id, inp);
  else {
    const e = 'side:' + t.id,
      b = await db.get<Uint8Array>('world:' + t.id);
    if (!b) return;
    await a.eng.load(e, b);
    await a.eng.input(e, inp);
    await db.put({ ['world:' + t.id]: await a.eng.save(e) });
    await a.eng.call('drop', { key: e });
  }
  t.hand.done = 'return';
  a.S.museum.push({
    id: a.S.nextSpecimen++,
    name: p.s.name,
    latin: p.s.latin,
    genome: p.s.genome,
    island: p.island,
    day: a.I.day,
    sp: p.s.id,
    note: '',
    sent: t.id,
  });
  await a.refresh();
  await a.save();
  a.sound.bell();
  toast(`The ${p.s.name}s are ashore on ${islandById(t.id).name}. Good luck to them.`, 5000);
}
void svg;
void ICON;
