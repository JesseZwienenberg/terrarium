// The tree of life: every species that ever lived, time running upwards, drawn in ink and watercolour. Drag to move, pinch to zoom.
import { GEN_TICKS } from '../contracts/index.ts';
import type { SpArch } from '../game/types.ts';
import { islandById } from '../sim/islands.ts';
import type { App } from './app.ts';
import { d, drag, h, sheet, toast } from './dom.ts';
import { draw } from './portrait.ts';
import { speciesHue } from './tint.ts';
import { speciesSheet } from './creature.ts';

interface Node {
  s: SpArch;
  lane: number;
  t0: number;
  t1: number;
  w: [number, number][];
  kids: Node[];
}
/** a lane for every species: near its parent, never on top of somebody who lived at the same time */
export function lanes(list: SpArch[], now: number): Node[] {
  const by = new Map<number, Node>(),
    all: Node[] = list
      .map(s => ({ s, lane: 0, t0: s.born / GEN_TICKS, t1: (s.died >= 0 ? s.died : now) / GEN_TICKS, w: [], kids: [] }))
      .sort((a, b) => a.t0 - b.t0 || a.s.id - b.s.id);
  for (const n of all) by.set(n.s.id, n);
  const used = new Map<number, [number, number][]>(),
    free = (l: number, a: number, b: number) => !(used.get(l) ?? []).some(q => q[0] < b && q[1] > a),
    pad = Math.max(12, (now / GEN_TICKS) * 0.02);
  let roots = 0;
  for (const n of all) {
    const p = by.get(n.s.parent);
    if (p) p.kids.push(n);
    let base = p ? p.lane : (roots % 2 ? -1 : 1) * Math.ceil(roots / 2) * 4;
    if (!p) roots++;
    const dir = p ? (p.kids.length % 2 ? 1 : -1) : 1;
    let l = base;
    for (let k = p ? 1 : 0; k < 400; k++) {
      const c = [base + dir * k, base - dir * k];
      const ok = c.find(q => free(q, n.t0 - pad, n.t1 + pad));
      if (ok !== undefined) {
        l = ok;
        break;
      }
    }
    n.lane = l;
    let u = used.get(l);
    if (!u) used.set(l, (u = []));
    u.push([n.t0 - pad, n.t1 + pad]);
  }
  const lo = Math.min(0, ...all.map(n => n.lane));
  for (const n of all) n.lane -= lo;
  return all;
}
export function treeSheet(a: App) {
  const I = a.I,
    list = I.sp;
  if (!list.length) {
    toast('The tree starts to grow after the first night.');
    return;
  }
  const now = Math.max(a.f?.t ?? 0, I.tick),
    G1 = Math.max(60, now / GEN_TICKS),
    N = lanes(list, now),
    wide = Math.max(...N.map(n => n.lane)) + 1;
  for (const p of I.pop)
    for (const [id, n] of p.s) {
      const q = N.find(z => z.s.id === id);
      if (q) q.w.push([p.g, n]);
    }
  sheet('note tree', 'Tree of life', () => {
    const c = h('canvas', {
        class: 'fill',
        role: 'img',
        'aria-label': `${list.length} species, ${list.filter(s => s.gone === undefined).length} alive. A list follows below.`,
        tabindex: '0',
      }),
      W = Math.min(innerWidth, 900),
      H = Math.max(360, innerHeight - 132),
      k = Math.min(2, devicePixelRatio || 1);
    c.width = W * k;
    c.height = H * k;
    c.style.height = H + 'px';
    c.style.width = W + 'px';
    const x = c.getContext('2d')!;
    const L = 46;
    let sx = Math.max(60, (W - L - 30) / Math.min(wide, 5)),
      sy = (H - 70) / G1,
      ox = 0,
      oy = 0;
    const minX = () => Math.min(0, W - L - 20 - wide * sx),
      fit = Math.min(1, (W - L - 20) / (wide * sx)),
      zoom0 = { sx, sy };
    if (fit < 0.999) sx = Math.max(15, sx * fit);
    ox = Math.max(0, (W - L - 20 - wide * sx) / 2);
    const X = (l: number) => L + ox + (l + 0.5) * sx,
      Y = (g: number) => H - 34 + oy - g * sy;
    const pics = new Map<number, HTMLCanvasElement>();
    let dirty = true,
      hits: [number, number, number, number, SpArch][] = [];
    const paint = () => {
      if (!c.isConnected) return;
      requestAnimationFrame(paint);
      const wait = [...pics.values()].some(p => !p.dataset.ok && p.classList.contains('ready') && (p.dataset.ok = '1'));
      if (!dirty && !wait) return;
      dirty = false;
      x.setTransform(k, 0, 0, k, 0, 0);
      x.clearRect(0, 0, W, H);
      hits = [];
      // climate: warmth down the left edge, ice as pale bands across
      for (let i = 0; i < I.pop.length; i++) {
        const p = I.pop[i],
          y1 = Y(p.g),
          y0 = Y(I.pop[i + 1]?.g ?? p.g + 10);
        if (y1 < 0 || y0 > H) continue;
        const t = Math.min(1, Math.max(0, (p.t - 15) / 70));
        x.fillStyle = `oklch(${0.72 - 0.1 * t} ${0.05 + 0.09 * t} ${250 - 205 * t})`;
        x.fillRect(L - 13, y0, 8, y1 - y0 + 0.6);
        if (p.i) {
          x.fillStyle = 'rgba(120,160,190,.18)';
          x.fillRect(L, y0, W, y1 - y0 + 0.6);
        }
      }
      x.font = '600 12px "Alegreya Sans",sans-serif';
      x.textBaseline = 'middle';
      x.textAlign = 'right';
      const step = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(q => q * sy > 44) ?? 10000;
      for (let g = 0; g <= G1; g += step) {
        const y = Y(g);
        if (y < 4 || y > H - 4) continue;
        x.fillStyle = 'rgba(58,42,36,.75)';
        x.fillText(g >= 1000 ? (g / 1000).toString().replace(/(\.\d).*/, '$1') + 'k' : String(g), L - 17, y);
        x.fillStyle = 'rgba(58,42,36,.12)';
        x.fillRect(L, y, W, 1);
      }
      for (const y of I.layers.filter(q => q.ash)) {
        const q = Y(y.day * 200 - 100);
        x.fillStyle = 'rgba(90,60,50,.55)';
        x.fillText('ash', L - 17, q);
      }
      const big = sx > 58,
        half = (n: number) => Math.min(sx * 0.42, 1.6 + (Math.sqrt(n) * sx) / 34);
      for (const n of N) {
        const X0 = X(n.lane),
          y0 = Y(n.t0),
          y1 = Y(n.t1);
        if (X0 < -80 || X0 > W + 80 || y1 > H + 60 || y0 < -60) continue;
        const p = N.find(q => q.s.id === n.s.parent),
          col = speciesHue(n.s.genome, 0.62),
          gone = n.s.died >= 0;
        if (p) {
          x.strokeStyle = '#4a372e';
          x.lineWidth = big ? 1.6 : 1;
          x.beginPath();
          const xp = X(p.lane),
            b = Math.min(26, Math.abs(X0 - xp) * 0.5 + 6);
          x.moveTo(xp, y0 + b);
          x.bezierCurveTo(xp, y0 + b * 0.2, X0, y0 + b * 0.5, X0, y0);
          x.stroke();
        }
        const pts = n.w.length
          ? n.w
          : ([
              [n.t0, 14],
              [n.t1, 14],
            ] as [number, number][]);
        x.beginPath();
        x.moveTo(X0, y0);
        for (const [g, v] of pts) x.lineTo(X0 - half(v) + Math.sin(g * 0.13 + n.s.id) * 0.6, Y(g));
        x.lineTo(X0, y1);
        for (let i = pts.length - 1; i >= 0; i--)
          x.lineTo(X0 + half(pts[i][1]) + Math.sin(pts[i][0] * 0.11 + n.s.id * 2) * 0.6, Y(pts[i][0]));
        x.closePath();
        x.fillStyle = col;
        x.globalAlpha = 0.62;
        x.fill();
        x.globalAlpha = 1;
        x.strokeStyle = 'rgba(58,42,36,.8)';
        x.lineWidth = big ? 1 : 0.6;
        x.stroke();
        if (gone) {
          x.strokeStyle = '#4a372e';
          x.lineWidth = 1.4;
          x.beginPath();
          x.moveTo(X0 - 4, y1 - 3);
          x.lineTo(X0 + 4, y1 + 3);
          x.moveTo(X0 + 4, y1 - 3);
          x.lineTo(X0 - 4, y1 + 3);
          x.stroke();
        }
        hits.push([X0 - Math.max(22, half(60)), y1 - 24, X0 + Math.max(22, half(60)), Math.max(y0, y1 + 24), n.s]);
      }
      // portraits and names wherever there is room, the living and the long-lived first
      const boxes: number[][] = [],
        order = N.slice().sort((p, q) => (q.s.died < 0 ? 1e6 : 0) + (q.t1 - q.t0) - (p.s.died < 0 ? 1e6 : 0) - (p.t1 - p.t0));
      for (const n of order) {
        const X0 = X(n.lane),
          y1 = Y(n.t1),
          w = sx > 80 ? 74 : 56,
          hh = w * 0.8;
        let by = y1 - hh - 4;
        if (n.s.died >= 0) by = y1 - 6 - hh;
        by = Math.max(n.s.died < 0 ? 4 : by, by);
        const bx = Math.min(W - w - 2, Math.max(L + 2, X0 - w / 2));
        if (X0 < L - 10 || X0 > W + 20 || by > H - 20 || by < -hh * 0.4) continue;
        const box = [bx - 2, by - 2, bx + w + 2, by + hh + 15];
        if (boxes.some(b => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) continue;
        boxes.push(box);
        let p = pics.get(n.s.id);
        if (!p) {
          p = draw(n.s.genome, 148, 118, 'note');
          pics.set(n.s.id, p);
        }
        if (p.classList.contains('ready')) x.drawImage(p, bx, by, w, hh);
        x.textAlign = 'center';
        x.font = '600 15px Caveat,cursive';
        x.fillStyle = '#3a2a24';
        x.strokeStyle = 'rgba(243,234,214,.9)';
        x.lineWidth = 3;
        const nm = n.s.name.length * 6 > w + 24 && !big ? n.s.name.split(' ').pop()! : n.s.name;
        x.strokeText(nm, bx + w / 2, by + hh + 5);
        x.fillText(nm, bx + w / 2, by + hh + 5);
        hits.unshift([box[0], box[1], box[2], box[3], n.s]);
      }
    };
    requestAnimationFrame(paint);
    const clampAll = () => {
      ox = Math.min(Math.max(ox, Math.min(minX(), 0) - 20), Math.max(20, (W - L - 20 - wide * sx) / 2 + 20));
      oy = Math.min(Math.max(0, G1 * sy - H + 110), Math.max(0, oy));
      dirty = true;
    };
    drag(c, {
      move: (dx, dy) => {
        ox += dx;
        oy += dy;
        clampAll();
      },
      pinch: (z, cx, cy) => {
        const l = (cx - L - ox) / sx,
          g = (H - 34 + oy - cy) / sy,
          q = Math.min(170, Math.max(9, sx * z)),
          r = Math.min(3, Math.max(zoom0.sy, sy * z));
        sx = q;
        sy = r;
        ox = cx - L - l * sx;
        oy = cy - H + 34 + g * sy;
        clampAll();
      },
      tap: (px, py) => {
        const q = hits.find(b => px >= b[0] && px <= b[2] && py >= b[1] && py <= b[3]);
        if (q) {
          a.sound.tap();
          speciesSheet(a, q[4].id);
        }
      },
    });
    c.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        const z = Math.exp(-e.deltaY * 0.0012),
          g = (H - 34 + oy - e.offsetY) / sy,
          l = (e.offsetX - L - ox) / sx;
        sy = Math.min(3, Math.max(zoom0.sy, sy * z));
        sx = Math.min(170, Math.max(9, sx * z));
        ox = e.offsetX - L - l * sx;
        oy = e.offsetY - H + 34 + g * sy;
        clampAll();
      },
      { passive: false },
    );
    return [
      c,
      h(
        'p',
        { class: 'hand small tree-n' },
        `${islandById(I.id).name}: ${list.length} species in ${Math.round(G1).toLocaleString('en-GB')} generations, ${list.filter(s => s.gone === undefined).length} alive. Thickness is number. Pinch to come closer.`,
      ),
      h(
        'details',
        null,
        h('summary', null, 'As a list'),
        d(
          'list',
          null,
          list
            .slice()
            .reverse()
            .map(s =>
              h(
                'button',
                { class: 'row-b', type: 'button', onclick: () => speciesSheet(a, s.id) },
                h('b', null, s.name),
                h(
                  'span',
                  null,
                  `from generation ${Math.max(1, Math.round(s.born / GEN_TICKS))}${s.gone !== undefined ? ` to ${Math.round(s.died / GEN_TICKS)}` : ', alive'}`,
                ),
              ),
            ),
        ),
      ),
    ];
  });
}
