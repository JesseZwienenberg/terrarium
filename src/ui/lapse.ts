// The dawn timelapse. It starts as soon as the first pictures arrive and quietly waits for the engine whenever it must, so computing is never seen as waiting.
import type { Ev, LandFrame, ViewFrame } from '../contracts/index.ts';
import { d, h, svg, toast, clear, add, $ } from './dom.ts';
import type { App, NightJob } from './app.ts';
import { MID } from '../contracts/index.ts';
import { K } from '../render/plants.ts';
interface Step {
  t: number;
  f?: ViewFrame;
  l?: LandFrame;
  sea?: number;
  faces?: [number, string][];
  m?: { x: number; y: number; ev: Ev };
  clip?: number;
  d: number;
  g: number;
}
/** plays a night; resolves when the player has seen it (or skipped it) and the engine is done */
export function lapse(app: App, job: NightJob, total = 46, gens = 200): Promise<void> {
  return new Promise(ok => {
    const steps: Step[] = [];
    let read = 0,
      gen = 0,
      at = 0,
      len = 0,
      i = -1,
      lastLand = -1,
      paused = false,
      skip = false,
      over = false,
      prev = performance.now(),
      hold = 0;
    const nf = job.nights,
      base = Math.max(0.02, total - (gens > 100 ? 14 : 2)) / (gens * 1.5 * nf),
      V = app.view,
      r = app.reduced;
    const bar = h('input', {
        type: 'range',
        min: '0',
        max: '1000',
        value: '0',
        'aria-label': 'Move through the night',
        class: 'scrub',
      }) as HTMLInputElement,
      fillEl = d('scrub-fill'),
      cap = d('lapse-cap', { 'aria-live': 'polite' }),
      count = d('lapse-gen'),
      pb = h('button', {
        class: 'round',
        type: 'button',
        'aria-label': 'Pause',
        onclick: () => {
          paused = !paused;
          icon();
        },
      }),
      icon = () => {
        clear(pb);
        pb.append(svg(paused ? '<path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none"/>' : '<path d="M8 5v14M16 5v14"/>'));
        pb.setAttribute('aria-label', paused ? 'Play' : 'Pause');
      };
    const sk = h(
        'button',
        {
          class: 'btn quiet',
          type: 'button',
          onclick: () => {
            skip = true;
            if (!job.done) toast('The presses are still running. The paper comes out in a moment.');
          },
        },
        'Skip',
      ),
      el = d('lapse', null, cap, d('lapse-bar', null, pb, d('scrub-wrap', null, fillEl, bar), sk), count);
    icon();
    $('hud').append(el);
    document.body.classList.add('lapsing');
    requestAnimationFrame(() => el.classList.add('in'));
    let sliding = false;
    bar.addEventListener('input', () => {
      sliding = true;
      const T = (+bar.value / 1000) * Math.max(len, total);
      at = Math.min(T, len - 0.01);
      seek();
    });
    bar.addEventListener('change', () => {
      sliding = false;
    });
    const auto = V.autoTurn,
      want = { p: V.tp, z: V.tz };
    V.autoTurn = true;
    app.busy = 'lapse';
    V.reduced = r;
    app.sound.bell(2);
    const pull = () => {
      for (; read < job.msgs.length; read++) {
        const m = job.msgs[read];
        if (m.k === 'gen') gen = Math.max(gen, m.rec.gen);
        else if (m.k === 'land') steps.push({ t: len, l: m.l, sea: m.sea, faces: m.genomes, d: 0, g: gen });
        else if (m.k === 'moment') {
          if (nf > 1 && !['volcano', 'split', 'eggs', 'extinct'].includes(m.ev.k)) continue;
          steps.push({ t: len, m, d: 0, g: gen, clip: m.clip });
        } else {
          const dd = m.clip ? 0.115 / nf : base;
          steps.push({ t: len, f: m.f, d: dd, g: gen, clip: m.clip });
          len += dd;
        }
        job.msgs[read] = undefined as any;
      }
    };
    job.on = pull;
    pull();
    const seek = () => {
      let k = 0;
      while (k < steps.length - 1 && steps[k + 1].t <= at) k++;
      let L = k;
      while (L >= 0 && !steps[L].l) L--;
      let F = k;
      while (F >= 0 && !steps[F].f) F--;
      if (L >= 0) {
        app.applyFaces(steps[L].faces!);
        V.setLand(steps[L].l!, 1, steps[L].sea!);
        lastLand = L;
      }
      if (F >= 0) V.setFrame(steps[F].f!, 200, true);
      V.focus = null;
      i = k;
    };
    const words = (e: Ev): string => {
      const n = e.sp && app.sp(e.sp) ? app.name(e.sp) : '',
        n2 = e.sp2 && app.sp(e.sp2) ? app.name(e.sp2) : '';
      switch (e.k) {
        case 'volcano':
          return 'The mountain erupts';
        case 'split':
          return n2 ? `Some ${n2}s no longer mix with the rest: a new species` : 'A new species';
        case 'last':
          return n ? `The last ${n}` : 'The last of its kind';
        case 'extinct':
          return n ? `The ${n}s are gone` : 'A species is gone';
        case 'eggs':
          return 'Old eggs hatch in the mud';
        case 'outbreak':
          return n ? `Sickness among the ${n}s` : 'An illness spreads';
        case 'fate': {
          const f = app.friend(e.id!);
          return f ? `${f.name} dies` : '';
        }
        case 'iceStart':
          return 'The cold sets in';
        case 'arrival':
          return 'Strangers come ashore';
        default:
          return '';
      }
    };
    const show = (t: string) => {
      clear(cap);
      add(cap, [t]);
      cap.classList.toggle('in', !!t);
    };
    const end = () => {
      if (over) return;
      over = true;
      V.focus = null;
      V.tp = want.p;
      V.tz = 1;
      V.autoTurn = auto;
      job.on = null;
      el.classList.remove('in');
      document.body.classList.remove('lapsing');
      setTimeout(() => el.remove(), 500);
      app.busy = 'night';
      ok();
    };
    const tick = (now: number) => {
      if (over) return;
      requestAnimationFrame(tick);
      const dt = Math.min(0.6, (now - prev) / 1000);
      prev = now;
      pull();
      if (skip && job.done) {
        const F = steps.filter(s => s.l).pop();
        if (F) V.setLand(F.l!, 1, F.sea!);
        end();
        return;
      }
      // stay a little behind the engine: slow down smoothly instead of stopping
      const lead = len - at,
        pace = job.done ? 1 : Math.min(1, Math.max(0, lead - 0.12) / 1.6);
      if (!paused && !sliding) at = Math.min(len, at + dt * pace * (skip ? 6 : 1));
      while (i < steps.length - 1 && steps[i + 1].t <= at) {
        i++;
        const s = steps[i];
        if (s.l) {
          lastLand = i;
          app.applyFaces(s.faces!);
          V.setLand(s.l, r ? 1 : 0.55, s.sea!);
        } else if (s.f) {
          V.setFrame(s.f, Math.max(60, (s.d * 1000) / Math.max(0.35, pace)), true);
          app.f = s.f;
          V.raining = s.f.rain > 0.72;
          if (!s.clip && V.focus && now > hold) {
            V.focus = null;
            show('');
          }
        } else if (s.m) {
          const e = s.m.ev,
            w = words(e);
          if (w) {
            show(w);
            hold = now + 2600;
            if (!r) {
              V.focus = { x: (s.m.x - MID) * K, z: (s.m.y - MID) * K, k: e.k === 'volcano' ? 0.3 : 0.62 };
            }
            if (e.k === 'volcano') app.sound.rumble(3);
            else if (e.k === 'last' || e.k === 'extinct') app.sound.toll();
            else app.sound.glass();
          }
        }
      }
      const done = Math.min(1, at / Math.max(total * 0.9, len)),
        n0 = 1 - done;
      V.setNight(Math.max(app.nightNow(), 0) * done ** 6 + (1 - done ** 6) * (0.12 + 0.88 * Math.min(1, n0 * 1.35)));
      if (!sliding) bar.value = String(Math.round(done * 1000));
      fillEl.style.setProperty('--have', String(Math.min(1, len / Math.max(total * 0.9, len))));
      count.textContent = `generation ${(steps[Math.max(0, i)]?.g ?? 0).toLocaleString('en-GB')}`;
      void lastLand;
      if (job.done && at >= len - 0.02 && !paused && !sliding) {
        setTimeout(end, 500);
        over = false;
        at = len;
        if (!el.dataset.end) {
          el.dataset.end = '1';
        }
      }
    };
    requestAnimationFrame(tick);
  });
}
