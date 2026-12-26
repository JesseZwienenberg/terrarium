// Instruments: earned with laws, laid over the living island.
import { V, VF } from '../contracts/index.ts';
import { TRAIT, cap } from '../game/words.ts';
import type { App } from './app.ts';
import { btn, closeAll, d, h, sheet, svg, toast, $ } from './dom.ts';
import { pressure } from './creature.ts';
import { speciesHue } from './tint.ts';
import { TOOLS } from './lab.ts';
import { I as ICON } from './icons.ts';

const HOW: Record<string, [string, string]> = {
  scent: ['Scent map', 'Where plant-eaters have walked. Hunters follow this.'],
  hunter: ['Hunter map', 'Where meat-eaters have left their smell. Others keep away from it.'],
  pressure: ['Selection gauge', 'Which genes the parents of many children have in common.'],
  flow: [
    'Gene-flow arrows',
    'From where fathers live to where mothers live. Two clouds without arrows between them are on their way to becoming two species.',
  ],
  brain: ['Brain viewer', 'What an animal senses, thinks and does. Follow one first.'],
};
const NEED: Record<string, string> = {
  hunter: 'your first law',
  pressure: 'two laws, or the commission “A question, properly asked”',
  flow: 'four laws',
  brain: 'six laws',
};
export class Lens {
  a: App;
  on = '';
  private cv = h('canvas', { class: 'over', 'aria-hidden': 'true' });
  private raf = 0;
  private flow: number[][] = [];
  private at = 0;
  constructor(a: App) {
    this.a = a;
    $('hud').prepend(this.cv);
  }
  set(k: string) {
    this.on = this.on === k ? '' : k;
    const v = this.a.view;
    v.U.uOver.value = this.on === 'scent' ? 1 : this.on === 'hunter' ? 2 : 0;
    document.body.classList.toggle('lensing', !!this.on);
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    const x = this.cv.getContext('2d')!;
    x.clearRect(0, 0, this.cv.width, this.cv.height);
    if (this.on === 'flow') {
      this.at = 0;
      this.loop();
    }
    this.a.emit();
  }
  private loop = () => {
    if (this.on !== 'flow') return;
    this.raf = requestAnimationFrame(this.loop);
    const a = this.a,
      now = performance.now();
    if (document.hidden) return;
    if (now - this.at > 4000 && !a.busy) {
      this.at = now;
      void a.eng.call<number[][]>('flow', { key: a.key }).then(f => {
        this.flow = f;
      });
    }
    const c = this.cv,
      W = innerWidth,
      H = innerHeight,
      k = Math.min(2, devicePixelRatio || 1);
    if (c.width !== W * k) {
      c.width = W * k;
      c.height = H * k;
    }
    const x = c.getContext('2d')!;
    x.setTransform(k, 0, 0, k, 0, 0);
    x.clearRect(0, 0, W, H);
    if (a.covered()) return;
    x.lineCap = 'round';
    const u = (now / 1600) % 1;
    for (const [x0, y0, x1, y1, sp] of this.flow) {
      const p = a.view.screenOf(x0, y0),
        q = a.view.screenOf(x1, y1),
        s = a.sp(sp),
        L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 7) continue;
      const col = s ? speciesHue(s.genome, 0.95) : '#fff',
        mx = (p[0] + q[0]) / 2,
        my = (p[1] + q[1]) / 2 - L * 0.22;
      x.strokeStyle = col;
      x.globalAlpha = 0.5;
      x.lineWidth = 1.6;
      x.beginPath();
      x.moveTo(p[0], p[1]);
      x.quadraticCurveTo(mx, my, q[0], q[1]);
      x.stroke();
      const X = (1 - u) ** 2 * p[0] + 2 * u * (1 - u) * mx + u * u * q[0],
        Y = (1 - u) ** 2 * p[1] + 2 * u * (1 - u) * my + u * u * q[1];
      x.globalAlpha = 1;
      x.fillStyle = col;
      x.beginPath();
      x.arc(X, Y, 2.4, 0, 7);
      x.fill();
    }
  };
}
export function lensSheet(a: App, L: Lens) {
  const s = sheet('small', 'Instruments', () => [
    d(
      'list',
      null,
      Object.entries(HOW).map(([k, [n, t]]) => {
        const own = a.S.tools.includes(k) || !!a.bench;
        return h(
          'button',
          {
            class: 'row-b tool' + (L.on === k ? ' ok' : '') + (own ? '' : ' locked'),
            type: 'button',
            'aria-pressed': String(L.on === k),
            onclick: () => {
              if (!own) {
                toast(`Earned with ${NEED[k] ?? 'more laws'}.`);
                return;
              }
              if (k === 'brain') {
                closeAll();
                toast(a.follow ? 'Tap “Brain” in the panel below.' : 'Follow an animal, then tap “Brain”.');
                return;
              }
              if (k === 'pressure') {
                s.close();
                setTimeout(() => pick(a), 60);
                return;
              }
              L.set(k);
              s.close();
            },
          },
          svg(own ? ICON.lens : ICON.lock),
          d('', null, h('b', null, n + (L.on === k ? ' (on)' : '')), h('span', null, own ? t : `Earned with ${NEED[k] ?? 'more laws'}.`)),
        );
      }),
    ),
    L.on
      ? btn(
          'Put it away',
          () => {
            L.set(L.on);
            s.close();
          },
          'quiet',
        )
      : null,
  ]);
  void TOOLS;
  void TRAIT;
  void cap;
  void V;
  void VF;
}
function pick(a: App) {
  const s = sheet('small', 'Which species?', () =>
    d(
      'list',
      null,
      a
        .pop()
        .filter(q => q[1] >= 8 && a.sp(q[0]))
        .map(([id, n]) =>
          h(
            'button',
            {
              class: 'row-b',
              type: 'button',
              onclick: () => {
                s.close();
                setTimeout(() => pressure(a, a.sp(id)!), 60);
              },
            },
            h('b', null, a.name(id)),
            h('span', null, `${n} animals`),
          ),
        ),
    ),
  );
}
