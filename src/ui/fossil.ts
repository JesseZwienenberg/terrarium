// Digging in the cut-away side. The layers are the island's own days; the bones are of animals that really lived. Putting them together is up to you.
import { GEN_TICKS } from '../contracts/index.ts';
import { checkOrders } from '../game/core.ts';
import type { Dig, IslandState } from '../game/types.ts';
import { cap, Luck, marks, ord } from '../game/words.ts';
import { fromB64 } from '../sim/math.ts';
import type { App } from './app.ts';
import { btn, clear, d, h, refill, sheet, toast, type Kid } from './dom.ts';
import { draw } from './portrait.ts';

export const DIGS = 3,
  PARTS = ['skull', 'neck and shoulders', 'ribs', 'legs', 'tail'];
/** where on the drawing each part sits: x0 y0 x1 y1, with the head on the right */
const BOX = [
  [0.62, 0, 1, 0.72],
  [0.46, 0.05, 0.7, 0.62],
  [0.26, 0.12, 0.56, 0.68],
  [0.12, 0.6, 0.86, 1],
  [0, 0.1, 0.32, 0.7],
];
export function bonePic(g: string, part: number, w: number, hh: number) {
  const src = draw(g, 240, 190, 'bone'),
    c = h('canvas', { class: 'portrait bone', width: w * 2, height: hh * 2, role: 'img', 'aria-label': PARTS[part] });
  c.style.width = w + 'px';
  c.style.height = hh + 'px';
  const go = (n: number) => {
    if (!src.classList.contains('ready')) {
      if (n < 200) setTimeout(() => go(n + 1), 60);
      return;
    }
    const b = BOX[part],
      x = c.getContext('2d')!,
      sw = (b[2] - b[0]) * 240,
      sh = (b[3] - b[1]) * 190,
      k = Math.min((w * 2) / sw, (hh * 2) / sh);
    x.drawImage(src, b[0] * 240, b[1] * 190, sw, sh, (w * 2 - sw * k) / 2, (hh * 2 - sh * k) / 2, sw * k, sh * k);
    c.classList.add('ready');
  };
  go(0);
  return c;
}
const left = (I: IslandState) => (I.dug.day === I.day ? DIGS - I.dug.n : DIGS);
/** one stroke of the trowel at a layer: a bone from an animal that sank into the mud around that day, or nothing */
export function digAt(I: IslandState, layer: number): Dig | null {
  if (I.dug.day !== I.day) I.dug = { day: I.day, n: 0 };
  I.dug.n++;
  const r = new Luck(I.seed, I.day, I.dug.n, layer, 'dig'),
    near = I.bones.filter(b => Math.abs(b.day - layer) <= 1 && (b.taken ?? 0) < 5),
    wet = I.layers.find(q => q.day === layer)?.wet ?? 0.5;
  if (!near.length || r.chance(0.3 - wet * 0.25)) return null;
  const b = r.pick(near),
    have = I.digs.filter(q => q.g === b.g).map(q => q.part),
    free = [0, 1, 2, 3, 4].filter(p => !have.includes(p));
  if (!free.length) return null;
  b.taken = (b.taken ?? 0) + 1;
  const f: Dig = { layer: b.day, g: b.g, part: r.pick(free), sp: b.sp, t: b.t, day: I.day, id: (I.digs.at(-1)?.id ?? 0) + 1 };
  I.digs.push(f);
  return f;
}
/** does newer evidence speak for or against an assembled skeleton? */
export function weigh(I: IslandState): string[] {
  const say: string[] = [];
  for (const b of I.built) {
    if (b.right !== undefined) continue;
    const P = b.parts.map(id => I.digs.find(q => q.id === id)!).filter(Boolean),
      c = new Map<number, number>();
    for (const p of P) c.set(p.sp, (c.get(p.sp) ?? 0) + 1);
    const main = [...c].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0,
      odd = P.filter(p => p.sp !== main),
      proof = I.digs.filter(q => q.day >= b.day && !b.parts.includes(q.id));
    if (!odd.length && (P.length >= 5 || proof.some(q => q.sp === main))) {
      b.right = true;
      b.sp = main;
      say.push('New finds from the same bed agree with your reconstruction. The Keeper of Bones confirms it.');
    } else if (odd.length && proof.some(q => odd.some(o => o.sp === q.sp) || q.sp === main)) {
      b.right = false;
      const o = odd[0];
      say.push(
        `A new find shows that the ${PARTS[o.part]} in your reconstruction ${o.part === 3 || o.part === 2 ? 'belong' : 'belongs'} to a different animal. The pieces are back in the drawer.`,
      );
    }
  }
  I.built = I.built.filter(b => b.right !== false);
  return say;
}
export function digSheet(a: App) {
  if (a.bench) {
    toast('You can only dig at home.');
    return;
  }
  const I = a.I;
  if (I.layers.length < 1) {
    toast('The ground is too young. Wait for the first night to settle.');
    return;
  }
  let pick = I.layers.length - 1,
    found: Kid = null;
  const s = sheet('note dig', 'The cut bank', () => null),
    W = Math.min(innerWidth - 40, 520);
  const wall = () => {
    const n = I.layers.length,
      H = Math.min(420, Math.max(220, n * 26)),
      c = h('canvas', { class: 'wall', width: W * 2, height: H * 2, role: 'img', 'aria-label': `${n} layers, the youngest on top` });
    c.style.width = W + 'px';
    c.style.height = H + 'px';
    const x = c.getContext('2d')!;
    x.scale(2, 2);
    const tot = I.layers.reduce((q, l) => q + l.d, 0),
      k = (H - 14) / tot;
    let y = 14;
    const ys: number[] = [];
    x.fillStyle = '#5d6b33';
    x.fillRect(0, 0, W, 15);
    for (let i = n - 1; i >= 0; i--) {
      const l = I.layers[i],
        hh = l.d * k,
        wob = (u: number) => Math.sin(u * 0.021 + i) * Math.min(3, hh * 0.18) + Math.sin(u * 0.07 + i * 2) * Math.min(1.4, hh * 0.1);
      const ice = I.pop.some(p => p.i && Math.ceil(p.g / 200) === l.day);
      x.beginPath();
      x.moveTo(0, y);
      for (let u = 0; u <= W; u += 6) x.lineTo(u, y + wob(u));
      x.lineTo(W, H);
      x.lineTo(0, H);
      x.closePath();
      x.fillStyle = l.ash
        ? '#4a4648'
        : ice
          ? '#d9d2c2'
          : `oklch(${0.56 + 0.16 * l.hue - 0.12 * l.wet} ${0.06 + 0.03 * l.hue} ${62 + 14 * l.hue})`;
      x.fill();
      const r = new Luck(I.seed, l.day, 'grit');
      for (let q = 0; q < (W * hh) / 90; q++) {
        x.fillStyle = r.chance(0.5) ? 'rgba(40,25,15,.25)' : 'rgba(255,240,210,.2)';
        x.beginPath();
        x.arc(r.f() * W, y + r.f() * hh, 0.6 + r.f() * 1.3, 0, 7);
        x.fill();
      }
      ys[i] = y;
      if (i === pick) {
        x.strokeStyle = '#fff3d6';
        x.lineWidth = 2.5;
        x.strokeRect(2, y + 1, W - 4, Math.max(5, hh - 2));
      }
      if (hh > 13) {
        x.fillStyle = l.ash || (!ice && l.wet > 0.5) ? '#fff3d6' : '#3a2a24';
        x.font = '600 14px Caveat,cursive';
        x.fillText(`day ${l.day}${l.ash ? ', ash' : ice ? ', ice' : ''}`, 9, y + Math.min(hh - 3, 15));
      }
      y += hh;
    }
    c.addEventListener('click', e => {
      for (let i = 0; i < n; i++) if (e.offsetY >= ys[i] && e.offsetY < ys[i] + I.layers[i].d * k) pick = i;
      a.sound.tap();
      found = null;
      re();
    });
    return c;
  };
  const re = () =>
    refill(s, [
      h(
        'p',
        { class: 'prose' },
        'Each band is a day of your island: dark for ash, pale for ice. Bodies last best in wet ground, so the record has holes.',
      ),
      wall(),
      n0(),
      found,
      bones(),
      built(),
    ]);
  const n0 = () => {
    const l = I.layers[pick],
      q = left(I);
    return d(
      'row between',
      null,
      h('p', { class: 'hand' }, `The bed of day ${l.day}. ${q ? `${q} ${q === 1 ? 'try' : 'tries'} left today.` : 'Enough for today.'}`),
      btn(
        'Dig here',
        () => {
          a.sound.dig();
          const f = digAt(I, l.day);
          found = f
            ? d(
                'found',
                null,
                bonePic(f.g, f.part, 150, 116),
                h('p', { class: 'hand big' }, `${cap(PARTS[f.part])}, from about generation ${Math.round(f.t / GEN_TICKS)}. ${note(f)}`),
              )
            : h(
                'p',
                { class: 'hand big' },
                new Luck(I.dug.n, I.day, l.day).pick([
                  'Nothing but clay.',
                  'A stone that looked like a tooth.',
                  'Roots. Only roots.',
                  'A beetle, much alive.',
                  'Gravel.',
                ]),
              );
          const w = weigh(I);
          if (w.length) toast(w[0], 6500);
          after();
          re();
        },
        'main',
        { disabled: !q },
      ),
    );
  };
  const after = () => {
    for (const q of checkOrders(a.S, null)) toast(`Commission fulfilled: “${q.name}”.`, 5000);
    void a.saveBook();
  };
  const note = (f: Dig) => {
    const m = marks(fromB64(f.g))[0];
    return f.part === 0 && m ? `Something about it says “${m}”.` : f.part === 3 ? 'Well worn.' : '';
  };
  let on: number[] = [];
  const bones = (): Kid => {
    const used = new Set(I.built.flatMap(b => b.parts)),
      free = I.digs.filter(q => !used.has(q.id));
    on = on.filter(id => free.some(q => q.id === id));
    return free.length
      ? [
          h('h2', null, 'The drawer'),
          h('p', { class: 'prose' }, 'Tap the pieces that you think belong to one animal: three or more, each a different part.'),
          d(
            'drawer',
            null,
            free.map(f =>
              h(
                'button',
                {
                  type: 'button',
                  class: 'bone-b' + (on.includes(f.id) ? ' on' : ''),
                  'aria-pressed': String(on.includes(f.id)),
                  onclick: () => {
                    on = on.includes(f.id)
                      ? on.filter(q => q !== f.id)
                      : [...on.filter(q => free.find(z => z.id === q)!.part !== f.part), f.id];
                    re();
                  },
                },
                bonePic(f.g, f.part, 84, 66),
                h('span', null, `${PARTS[f.part].split(' ')[0]}, day ${f.layer}`),
              ),
            ),
          ),
          btn(
            'Put them together',
            () => {
              I.built.push({ sp: 0, day: I.day, parts: on.slice() });
              on = [];
              a.sound.stamp();
              const w = weigh(I);
              toast(w[0] ?? 'Mounted, for now. A later find may confirm it, or make a fool of you.', 6000);
              after();
              re();
            },
            'main',
            { disabled: on.length < 3 },
          ),
        ]
      : null;
  };
  const built = (): Kid =>
    I.built.length
      ? [
          h('h2', null, 'Reconstructions'),
          I.built
            .slice()
            .reverse()
            .map((b, i) => {
              const P = b.parts.map(id => I.digs.find(q => q.id === id)!).filter(Boolean),
                nm = b.right ? a.sp(b.sp)?.name : undefined;
              return d(
                'mount',
                null,
                d(
                  'skeleton',
                  null,
                  P.map(p => {
                    const c = bonePic(p.g, p.part, (BOX[p.part][2] - BOX[p.part][0]) * 260, (BOX[p.part][3] - BOX[p.part][1]) * 206);
                    c.style.position = 'absolute';
                    c.style.left = BOX[p.part][0] * 100 + '%';
                    c.style.top = BOX[p.part][1] * 100 + '%';
                    return c;
                  }),
                ),
                h(
                  'p',
                  { class: 'hand big' },
                  b.right
                    ? `${cap(nm ?? 'an animal without a name')}, confirmed.`
                    : `${ord(I.built.length - i)} reconstruction. Not yet confirmed.`,
                ),
                !b.right
                  ? btn(
                      'Take it apart',
                      () => {
                        I.built = I.built.filter(q => q !== b);
                        after();
                        re();
                      },
                      'quiet slim',
                    )
                  : null,
              );
            }),
        ]
      : null;
  void clear;
  re();
}
