// Small charts drawn as SVG in the ink of the page they stand on.
import { svg } from './dom.ts';
export interface Line {
  y: (number | null)[];
  c: string;
  w?: number;
  o?: number;
  name?: string;
}
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const nice = (v: number) =>
  Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-GB') : Math.abs(v) >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
export function line(
  L: Line[],
  o: {
    h?: number;
    w?: number;
    from?: number;
    min?: number;
    max?: number;
    label: string;
    unit?: string;
    every?: number;
    marks?: { x: number; t: string }[];
  },
) {
  const W = o.w ?? 340,
    H = o.h ?? 130,
    l = 34,
    r = 8,
    t = 8,
    b = 20,
    all = L.flatMap(q => q.y.filter((v): v is number => v !== null && Number.isFinite(v))),
    n = Math.max(2, ...L.map(q => q.y.length));
  let lo = o.min ?? Math.min(...all, 0),
    hi = o.max ?? Math.max(...all, 1);
  if (hi - lo < 1e-6) hi = lo + 1;
  const X = (i: number) => l + (i / (n - 1)) * (W - l - r),
    Y = (v: number) => t + (1 - (v - lo) / (hi - lo)) * (H - t - b),
    from = o.from ?? 0,
    ev = o.every ?? 1;
  let s =
    [lo, (lo + hi) / 2, hi]
      .map(
        v =>
          `<path d="M${l} ${Y(v)}H${W - r}" stroke="currentColor" opacity=".16"/><text x="${l - 5}" y="${Y(v) + 4}" text-anchor="end">${nice(v)}</text>`,
      )
      .join('') +
    `<text x="${l}" y="${H - 5}">${nice(from)}</text><text x="${W - r}" y="${H - 5}" text-anchor="end">${nice(from + (n - 1) * ev)}</text>`;
  for (const q of L) {
    let p = '',
      pen = false;
    q.y.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        pen = false;
        return;
      }
      p += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`;
      pen = true;
    });
    s += `<path d="${p}" fill="none" stroke="${q.c}" stroke-width="${q.w ?? 2.2}" opacity="${q.o ?? 1}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  for (const m of o.marks ?? [])
    s += `<path d="M${X(m.x)} ${t}V${H - b}" stroke="currentColor" opacity=".4" stroke-dasharray="3 3"/><text x="${X(m.x) + 3}" y="${t + 9}">${esc(m.t)}</text>`;
  const e = svg(s, `0 0 ${W} ${H}`, 'chart-svg');
  e.removeAttribute('aria-hidden');
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', o.label);
  return e;
}
/** stacked populations over time, each band a species */
export function bands(
  rows: { g: number; s: [number, number][] }[],
  col: (id: number) => string,
  o: { w?: number; h?: number; label: string },
) {
  const W = o.w ?? 340,
    H = o.h ?? 160,
    ids = [...new Set(rows.flatMap(r => r.s.map(q => q[0])))],
    mx = Math.max(1, ...rows.map(r => r.s.reduce((a, q) => a + q[1], 0))),
    X = (i: number) => (i / Math.max(1, rows.length - 1)) * W,
    base = new Array(rows.length).fill(0);
  let s = '';
  for (const id of ids) {
    let up = '',
      dn = '';
    rows.forEach((r, i) => {
      const v = r.s.find(q => q[0] === id)?.[1] ?? 0;
      dn = `L${X(i).toFixed(1)} ${(H - (base[i] / mx) * H).toFixed(1)}` + dn;
      base[i] += v;
      up += `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${(H - (base[i] / mx) * H).toFixed(1)}`;
    });
    s += `<path d="${up}${dn}Z" fill="${col(id)}" stroke="#f3ead6" stroke-width=".7" data-id="${id}"/>`;
  }
  const e = svg(s, `0 0 ${W} ${H}`, 'chart-svg bands');
  e.removeAttribute('aria-hidden');
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', o.label);
  return e;
}
/** two groups of islands as dots, with means and the interval of the difference */
export function dots(a: number[], b: number[], o: { la: string; lb: string; unit: string }) {
  const W = 340,
    H = 132,
    all = [...a, ...b],
    lo0 = Math.min(...all),
    hi0 = Math.max(...all),
    pad = (hi0 - lo0 || 1) * 0.08,
    lo = lo0 - pad,
    hi = hi0 + pad,
    X = (v: number) => 14 + ((v - lo) / (hi - lo)) * (W - 28),
    mean = (q: number[]) => q.reduce((x, y) => x + y, 0) / q.length,
    row = (q: number[], y: number, c: string, shape: string, n: string) =>
      `<text x="14" y="${y - 17}" font-weight="700">${esc(n)}</text><path d="M14 ${y}H${W - 14}" stroke="currentColor" opacity=".15"/>` +
      q
        .map((v, i) =>
          shape === 'o'
            ? `<circle cx="${X(v)}" cy="${y + ((i % 3) - 1) * 4}" r="5" fill="${c}" opacity=".78"/>`
            : `<rect x="${X(v) - 4.5}" y="${y - 4.5 + ((i % 3) - 1) * 4}" width="9" height="9" fill="${c}" opacity=".78"/>`,
        )
        .join('') +
      (q.length ? `<path d="M${X(mean(q))} ${y - 13}V${y + 13}" stroke="${c}" stroke-width="3"/>` : '');
  const e = svg(
    row(a, 36, '#2f6487', 'o', o.la) +
      row(b, 88, '#b4502e', 's', o.lb) +
      `<text x="14" y="${H - 6}">${nice(lo)}</text><text x="${W - 14}" y="${H - 6}" text-anchor="end">${nice(hi)} ${esc(o.unit)}</text>`,
    `0 0 ${W} ${H}`,
    'chart-svg',
  );
  e.removeAttribute('aria-hidden');
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', `${o.la}: average ${nice(mean(a))}. ${o.lb}: average ${nice(mean(b))}.`);
  return e;
}
