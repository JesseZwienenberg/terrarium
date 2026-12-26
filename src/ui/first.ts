// The first ten minutes, one idea at a time, and the quiet moments: an extinction, a new species.
import type { App } from './app.ts';
import type { SpArch } from '../game/types.ts';
import { add, btn, clear, d, h, svg, $, type Kid } from './dom.ts';
import { draw } from './portrait.ts';
import { cap, causeOf } from '../game/words.ts';
import { GEN_TICKS, type Ev } from '../contracts/index.ts';
import { I as ICON } from './icons.ts';

/** a line of text above the dock that says the next thing, and goes away when it is done */
export class Coach {
  el = d('coach', { role: 'status' });
  private now = '';
  constructor() {
    $('hud').append(this.el);
  }
  say(id: string, kids: Kid, act?: { t: string; f: () => void }) {
    if (this.now === id) return;
    this.now = id;
    clear(this.el);
    if (!id) {
      this.el.classList.remove('in');
      return;
    }
    add(this.el, [
      h('p', null, kids),
      act
        ? btn(act.t, act.f, 'main slim')
        : h('button', { class: 'round small', type: 'button', 'aria-label': 'Got it', onclick: () => this.say('', null) }, svg(ICON.close)),
    ]);
    this.el.classList.add('in');
  }
}
/** an empty dome in a warm room. Resolves when it has been touched. */
export function emptyDome(first: boolean, name: string): Promise<void> {
  return new Promise(ok => {
    const el = h(
      'button',
      { class: 'first', type: 'button' },
      first
        ? [h('span', { class: 'word' }, 'Terrarium'), h('span', { class: 'sub' }, 'An empty dome. Bare soil, a little water.')]
        : [h('span', { class: 'word' }, name), h('span', { class: 'sub' }, 'Another glass, another sky.')],
      h('span', { class: 'cta' }, 'Touch the glass'),
    );
    $('hud').append(el);
    requestAnimationFrame(() => el.classList.add('in'));
    el.onclick = () => {
      el.onclick = null;
      el.classList.remove('in');
      setTimeout(() => el.remove(), 900);
      ok();
    };
    el.focus();
  });
}
/** words over the dome that fade by themselves */
export function caption(t: string, ms = 5200): Promise<void> {
  return new Promise(ok => {
    const el = d('caption', { role: 'status' }, t);
    $('hud').append(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => el.remove(), 900);
      ok();
    }, ms);
  });
}
/** the last of a species has died while you were watching */
export function farewell(a: App, _e: Ev, s: SpArch) {
  a.sound.toll();
  const life = Math.max(1, Math.round((s.died - s.born) / GEN_TICKS));
  let k = 0;
  (s.cause ?? []).forEach((v, i) => {
    if (v > (s.cause![k] ?? 0)) k = i;
  });
  const el = h(
    'button',
    { class: 'farewell', type: 'button', 'aria-label': `The ${s.name} is extinct` },
    draw(s.genome, 520, 400, 'night'),
    h('span', { class: 'word' }, cap(s.name)),
    h(
      'span',
      { class: 'sub' },
      `The last one died just now, ${causeOf(k)}. They were here for ${life.toLocaleString('en-GB')} generations.`,
    ),
  );
  $('hud').append(el);
  document.body.classList.add('hushed');
  requestAnimationFrame(() => el.classList.add('in'));
  const off = () => {
    el.classList.remove('in');
    document.body.classList.remove('hushed');
    setTimeout(() => el.remove(), 1400);
  };
  el.onclick = off;
  setTimeout(off, 12000);
}
