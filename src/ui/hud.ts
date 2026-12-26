// What lies on top of the dome: the dock, the plate with the day, and the panel of the animal you follow.
import { G, GEN_TICKS, MID } from '../contracts/index.ts';
import { islandById } from '../sim/islands.ts';
import { K } from '../render/plants.ts';
import type { App } from './app.ts';
import { add, btn, clear, d, drag, drop, entry, h, open, sheet, svg, toast, $, type Entry, type Sheet } from './dom.ts';
import { I } from './icons.ts';
import { draw } from './portrait.ts';
import { causeOf, firstName, houseName, latin, marks, sketch } from '../game/words.ts';
import { brainSheet, genesSheet, familySheet, speciesSheet } from './creature.ts';
import { lensSheet, type Lens } from './lens.ts';

export interface Go {
  paper: () => void;
  today: () => void;
  lab: () => void;
  book: () => void;
  islands: () => void;
  settings: () => void;
}
export class Hud {
  el = $('hud');
  plate = h('button', { class: 'plate', type: 'button' });
  dock = h('nav', { class: 'dock', 'aria-label': 'Main' });
  panel = d('panel');
  app: App;
  lens!: Lens;
  private btns: Record<string, HTMLElement> = {};
  private shown = 0;
  private last = '';
  constructor(app: App, go: Go) {
    this.app = app;
    const item = (k: string, icon: string, label: string, f: () => void) => {
      const b = h(
        'button',
        {
          class: 'dock-b',
          type: 'button',
          onclick: () => {
            app.sound.tap();
            f();
          },
        },
        svg(icon),
        h('span', null, label),
      );
      this.btns[k] = b;
      return b;
    };
    add(this.dock, [
      item('paper', I.paper, 'Courier', go.paper),
      item('today', I.hand, 'Today', go.today),
      item('lab', I.lab, 'Lab', go.lab),
      item('book', I.book, 'Book', go.book),
      item('islands', I.dome, 'Worlds', go.islands),
    ]);
    this.plate.onclick = () => {
      app.sound.tap();
      go.islands();
    };
    const right = d(
      'side',
      null,
      h(
        'button',
        {
          class: 'round',
          type: 'button',
          'aria-label': 'Settings',
          onclick: () => {
            app.sound.tap();
            go.settings();
          },
        },
        svg(I.gear),
      ),
      h(
        'button',
        {
          class: 'round lens-b',
          type: 'button',
          'aria-label': 'Instruments',
          onclick: () => {
            app.sound.tap();
            lensSheet(app, this.lens);
          },
        },
        svg(I.lens),
      ),
    );
    add(this.el, [this.plate, right, this.panel, this.dock]);
    this.touch();
    app.subs.add(() => this.draw());
    app.subs.add(() => {
      if (app.follow && !this.fe)
        this.fe = entry(() => {
          this.fe = null;
          void app.setFollow(0);
        });
      else if (!app.follow && this.fe) {
        const e = this.fe;
        this.fe = null;
        drop(e);
      }
    });
  }
  badge(k: string, on: boolean) {
    this.btns[k]?.classList.toggle('dot', on);
  }
  private touch() {
    const c = $('c'),
      v = this.app.view;
    drag(c, {
      move: (x, y) => {
        v.ty -= x * 0.0065;
        v.tp = Math.min(1.25, Math.max(0.08, v.tp + y * 0.005));
        v.autoTurn = false;
      },
      pinch: k => {
        v.tz = Math.min(1.25, Math.max(0.22, v.tz / k));
        if (!v.follow) this.app.view.focus = v.tz < 0.8 ? (v.focus ?? { x: 0, z: 0, k: 0 }) : null;
      },
      tap: (x, y) => this.tap(x, y),
    });
    c.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        v.tz = Math.min(1.25, Math.max(0.22, v.tz * Math.exp(e.deltaY * 0.001)));
      },
      { passive: false },
    );
  }
  private tap(x: number, y: number) {
    const a = this.app,
      v = a.view;
    a.sound.wake();
    if (a.busy === 'night' || a.busy === 'lapse' || a.busy === 'load') return;
    if (a.brush) {
      const g = v.ground(x, y);
      if (g) a.brush(g[0], g[1]);
      return;
    }
    if (a.aim) {
      const g = v.ground(x, y);
      if (g) {
        const f = a.aim;
        this.endAim();
        f(g[0], g[1]);
      }
      return;
    }
    const id = v.pick(x, y);
    if (id) {
      if (id === a.follow) return;
      void a.setFollow(id);
      return;
    }
    const cut = v.cut(x, y);
    if (cut && !a.follow) {
      a.sound.dig();
      this.onCut?.(cut.angle, cut.depth);
      return;
    }
    if (a.follow) {
      void a.setFollow(0);
      return;
    }
    a.sound.glass();
  }
  onCut: ((angle: number, depth: number) => void) | null = null;
  /** ask for a place on the island */
  aimAt(text: string, f: (x: number, y: number) => void) {
    this.app.aim = f;
    clear(this.panel);
    this.shown = -1;
    add(this.panel, [
      d(
        'aim',
        null,
        h('p', null, text),
        btn('Cancel', () => this.endAim(), 'quiet'),
      ),
    ]);
    this.panel.classList.add('in');
    document.body.classList.add('aiming');
    this.ae = entry(() => {
      this.ae = null;
      this.endAim();
    });
  }
  private fe: Entry | null = null;
  private ae: Entry | null = null;
  private endAim() {
    this.app.aim = null;
    if (this.ae) {
      const e = this.ae;
      this.ae = null;
      drop(e);
    }
    this.panel.classList.remove('in');
    document.body.classList.remove('aiming');
    this.shown = 0;
    this.draw();
  }
  draw() {
    const a = this.app;
    if (!a.S?.islands[a.S.here]) return;
    const pop = a.f?.n ?? 0;
    const name = a.bench ? a.benchName : islandById(a.key).name,
      t = `${name}|${a.I.day}|${a.gen()}|${pop}`;
    if (t !== this.last) {
      this.last = t;
      clear(this.plate);
      add(this.plate, [
        h('b', null, name),
        h('span', null, `Day ${Math.max(1, a.I.day)} · generation ${a.gen().toLocaleString('en-GB')}`),
        h('span', null, `${pop} animals`),
      ]);
    }
    const p = a.I.papers[a.I.papers.length - 1];
    this.badge('paper', !!p && !p.read);
    this.badge('today', a.I.day > 0 && (!a.I.hand.done || a.I.bets.some(b => b.day === a.I.day && b.p === undefined)));
    if (a.aim) return;
    if (!a.follow || !a.info) {
      if (this.shown) {
        this.panel.classList.remove('in');
        this.shown = 0;
        document.body.classList.remove('following');
      }
      return;
    }
    this.creature();
  }
  private bars!: { e: HTMLElement; h: HTMLElement; a: HTMLElement; now: HTMLElement; kin: HTMLElement; name: HTMLElement };
  private creature() {
    const a = this.app,
      i = a.info!,
      s = a.sp(i.sp),
      fr = a.friend(i.id);
    if (this.shown !== i.id) {
      this.shown = i.id;
      clear(this.panel);
      document.body.classList.add('following');
      const bar = (l: string) => {
          const f = h('i');
          return [d('bar', { 'aria-hidden': 'true' }, h('span', null, l), h('b', null, f)), f] as const;
        },
        [be, e] = bar('Energy'),
        [bh, hh] = bar('Health'),
        [ba, ag] = bar('Life');
      const now = h('p', { class: 'now' }),
        kin = h('p', { class: 'kin' }),
        name = h('h2');
      this.bars = { e, h: hh, a: ag, now, kin, name };
      add(this.panel, [
        d(
          'creature',
          null,
          d(
            'c-top',
            null,
            h(
              'button',
              { class: 'c-pic', type: 'button', 'aria-label': 'About this species', onclick: () => s && speciesSheet(a, i.sp) },
              draw(i.genome, 132, 116, a.view.night > 0.6 ? 'night' : 'photo'),
            ),
            d('c-txt', null, name, kin, now),
            h(
              'button',
              { class: 'round small', type: 'button', 'aria-label': 'Stop following', onclick: () => void a.setFollow(0) },
              svg(I.close),
            ),
          ),
          d('bars', null, be, bh, ba),
          d(
            'c-btns',
            null,
            btn([svg(I.pen), h('span', null, 'Name')], () => this.name()),
            btn([svg(I.star), h('span', null, 'Genes')], () => genesSheet(a, a.info!)),
            btn([svg(I.tree), h('span', null, 'Family')], () => familySheet(a, a.info!)),
            btn([svg(I.brain), h('span', null, 'Brain')], () =>
              a.S.tools.includes('brain')
                ? brainSheet(a, i.id)
                : toast('The brain viewer is an instrument you can earn: six laws in the field book.'),
            ),
            btn(
              [svg(I.eye), h('span', null, 'Senses')],
              e => {
                a.showSenses = !a.showSenses;
                (e.currentTarget as HTMLElement).classList.toggle('on', a.showSenses);
                a.view.senses = a.showSenses ? (a.info?.senses ?? []) : [];
              },
              a.showSenses ? 'on' : '',
            ),
          ),
        ),
      ]);
      requestAnimationFrame(() => this.panel.classList.add('in'));
    }
    const B = this.bars,
      house = a.I.houses.find(q => q.id === i.house)?.name ?? houseName(i.house, a.I.seed);
    B.name.textContent = fr ? `${fr.name} ${house}` : s ? s.name : 'A newcomer';
    clear(B.kin);
    add(B.kin, [fr && s ? s.name + ', ' : '', `house of ${house}${i.kids ? `, ${i.kids} young` : ''}`]);
    B.now.textContent = this.doing();
    const w = (e: HTMLElement, v: number) => e.style.setProperty('--v', String(Math.min(1, Math.max(0, v))));
    w(B.e, i.energy);
    w(B.h, i.health);
    w(B.a, i.age / i.life);
  }
  private doing(): string {
    const a = this.app,
      i = a.info!,
      f = a.f;
    let act = 0,
      tar = 0;
    if (f)
      for (let k = 0; k < f.n; k++)
        if (f.c[k * 22] === i.id) {
          act = f.c[k * 22 + 7];
          tar = f.c[k * 22 + 8];
        }
    void tar;
    const age = Math.max(0, Math.round(i.age / 60)),
      A = age < 1 ? 'less than a day old' : age === 1 ? 'one day old' : `${age} days old`;
    return `${i.sick ? 'Ill. ' : ''}${['Standing about', 'Walking', 'Eating', 'Attacking', 'With a partner', 'Calling', 'Digging', 'Resting', 'Building', 'Hurt'][act] ?? 'Alive'}, ${A}`;
  }
  name() {
    const a = this.app,
      i = a.info;
    if (!i) return;
    const f = a.friend(i.id),
      inp = h('input', {
        type: 'text',
        maxlength: '18',
        value: f?.name ?? firstName(i.id, a.I.seed),
        'aria-label': 'Name',
        autocomplete: 'off',
        class: 'field',
      }) as HTMLInputElement;
    const s: Sheet = sheet('small', f ? 'Rename' : 'Give it a name', () => [
      h(
        'p',
        { class: 'prose' },
        f
          ? 'A new name for an old friend.'
          : 'The family keeps its own name. It goes from mother to child, so you can follow the house long after this animal is gone. The Courier will keep you posted.',
      ),
      inp,
      d(
        'row end',
        null,
        btn(
          'Save',
          async () => {
            const n = inp.value.trim().slice(0, 18);
            if (!n) return;
            s.close();
            await a.befriend(n);
            this.shown = 0;
            this.draw();
            a.sound.bell();
            toast(`${n} is in the book.`);
          },
          'main',
        ),
      ),
    ]);
    setTimeout(() => inp.select(), 350);
  }
}
void G;
void GEN_TICKS;
void MID;
void K;
void causeOf;
void latin;
void marks;
void sketch;
void open;
