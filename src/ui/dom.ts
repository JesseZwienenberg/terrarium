// Tiny DOM helpers, the sheet stack and the back button.
export type Kid = Node | string | number | null | undefined | false | Kid[];
type Props = Record<string, any>;
const SVGNS = 'http://www.w3.org/2000/svg';
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, p?: Props | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const [t, ...cls] = (tag as string).split('.') as [K, ...string[]],
    e = document.createElement(t);
  if (cls.length) e.className = cls.join(' ');
  set(e, p);
  add(e, kids);
  return e;
}
export const d = (cls: string, p?: Props | null, ...kids: Kid[]) => h('div', { class: cls, ...p }, ...kids);
function set(e: Element, p?: Props | null) {
  if (p)
    for (const [k, v] of Object.entries(p)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.setAttribute('class', ((e.getAttribute('class') ?? '') + ' ' + v).trim());
      else if (k === 'style' && typeof v === 'object')
        for (const [a, b] of Object.entries(v)) (e as HTMLElement).style.setProperty(a, String(b));
      else if (k === 'html') e.innerHTML = v;
      else if (k in e && typeof v !== 'string') (e as any)[k] = v;
      else e.setAttribute(k, v === true ? '' : String(v));
    }
}
export function add(e: Element, kids: Kid[]) {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) add(e, k);
    else e.append(k instanceof Node ? k : String(k));
  }
  return e;
}
export const clear = (e: Element) => {
  while (e.firstChild) e.firstChild.remove();
  return e;
};
export const svg = (html: string, vb = '0 0 24 24', cls = '') => {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', vb);
  s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  s.innerHTML = html;
  return s;
};
export const btn = (label: Kid, onclick: (e: Event) => void, cls = '', p: Props = {}) =>
  h('button', { class: 'btn ' + cls, type: 'button', onclick, ...p }, label);
export const $ = (id: string) => document.getElementById(id)!;

export interface Sheet {
  el: HTMLElement;
  body: HTMLElement;
  close: () => void;
  onclose?: () => void;
  title: HTMLElement;
}
const stack: Sheet[] = [];
export const open = () => stack.length;
export const top = () => stack[stack.length - 1];
export const onSheets: ((n: number) => void)[] = [];
const tell = () => onSheets.forEach(f => f(stack.length));
/** Everything the back button can close is one entry in the browser history. Going back is asynchronous, so a new entry waits until the old ones are really gone. */
export interface Entry {
  close: () => void;
  dead?: boolean;
}
const entries: Entry[] = [];
let popping = 0,
  owed = 0;
export function entry(close: () => void): Entry {
  const e: Entry = { close };
  entries.push(e);
  if (popping) owed++;
  else history.pushState({ n: entries.length }, '');
  return e;
}
export function drop(e: Entry) {
  if (e.dead) return;
  e.dead = true;
  collapse();
}
function collapse() {
  let n = 0;
  while (entries.length && entries[entries.length - 1].dead) {
    entries.pop();
    if (owed > 0) owed--;
    else n++;
  }
  if (n) {
    popping++;
    history.go(-n);
  }
}
addEventListener('popstate', () => {
  if (popping > 0) {
    if (--popping === 0) for (; owed > 0; owed--) history.pushState({ n: entries.length }, '');
    return;
  }
  const e = entries.pop();
  if (!e) return;
  const was = e.dead;
  e.dead = true;
  if (was) {
    history.back();
    return;
  }
  e.close();
  collapse();
});
/** A page that slides over the dome. The phone's back button closes the topmost one. */
export function sheet(cls: string, title: string, fill: (s: Sheet) => Kid, o: { onclose?: () => void; bare?: boolean } = {}): Sheet {
  const body = d('sheet-body'),
    tt = h('h1', { class: 'sheet-title', id: 'st' + Math.round(performance.now()) }, title),
    el = h(
      'section',
      { class: 'sheet ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
      o.bare
        ? null
        : d(
            'sheet-head',
            null,
            h(
              'button',
              { class: 'round close', type: 'button', 'aria-label': 'Close', onclick: () => s.close() },
              svg('<path d="M5 9l7 7 7-7"/>'),
            ),
            tt,
          ),
      body,
    ),
    before = document.activeElement as HTMLElement | null;
  const e = entry(() => shut(s)),
    s: Sheet = {
      el,
      body,
      title: tt,
      onclose: o.onclose,
      close: () => {
        if (stack.includes(s)) {
          shut(s);
          drop(e);
        }
      },
    };
  stack.push(s);
  (el as any)._before = before;
  $('sheets').append(el);
  add(body, [fill(s)]);
  requestAnimationFrame(() => {
    el.classList.add('in');
  });
  el.focus({ preventScroll: true });
  tell();
  return s;
}
function shut(s: Sheet) {
  const i = stack.indexOf(s);
  if (i < 0) return;
  for (const above of stack.slice(i + 1).reverse()) above.close();
  stack.splice(i, 1);
  s.onclose?.();
  s.el.classList.remove('in');
  s.el.inert = true;
  setTimeout(() => s.el.remove(), 320);
  ((s.el as any)._before as HTMLElement | null)?.focus?.({ preventScroll: true });
  tell();
}
export const refill = (s: Sheet, kids: Kid) => {
  const y = s.body.scrollTop;
  clear(s.body);
  add(s.body, [kids]);
  s.body.scrollTop = y;
};
export const closeAll = () => {
  while (stack.length) stack[stack.length - 1].close();
};
window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    if (entries.length) history.back();
  }
});
let tt = 0;
export function toast(text: Kid, ms = 3600) {
  const t = $('toast');
  clear(t);
  add(t, [text]);
  t.classList.add('in');
  clearTimeout(tt);
  tt = setTimeout(() => t.classList.remove('in'), ms) as unknown as number;
}
export const ask = (title: string, text: Kid, yes: string, no = 'Not now', cls = ''): Promise<boolean> =>
  new Promise(ok => {
    let done = false;
    const fin = (v: boolean) => {
      if (done) return;
      done = true;
      ok(v);
    };
    const s = sheet(
      'small ' + cls,
      title,
      s => [
        h('div', { class: 'prose' }, text),
        d(
          'row end',
          null,
          btn(
            no,
            () => {
              s.close();
            },
            'quiet',
          ),
          btn(
            yes,
            () => {
              fin(true);
              s.close();
            },
            'main',
          ),
        ),
      ],
      { onclose: () => fin(false) },
    );
    void s;
  });
/** drag and tap on a canvas, with inertia-free and thumb-friendly thresholds */
export function drag(
  el: HTMLElement,
  f: {
    move?: (dx: number, dy: number) => void;
    pinch?: (k: number, cx: number, cy: number) => void;
    tap?: (x: number, y: number) => void;
    end?: () => void;
  },
) {
  const pts = new Map<number, [number, number]>();
  let moved = 0,
    pd = 0,
    t0 = 0;
  const at = (e: PointerEvent): [number, number] => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  el.addEventListener('pointerdown', e => {
    if (!pts.size) {
      moved = 0;
      t0 = performance.now();
    }
    pts.set(e.pointerId, at(e));
    pd = 0;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* gone already */
    }
  });
  el.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const q = at(e),
      dx = q[0] - p[0],
      dy = q[1] - p[1];
    moved += Math.abs(dx) + Math.abs(dy);
    p[0] = q[0];
    p[1] = q[1];
    if (pts.size === 1) {
      if (moved > 7) f.move?.(dx, dy);
    } else {
      const [a, b] = [...pts.values()],
        D = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pd) f.pinch?.(D / pd, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pd = D;
      moved += 9;
    }
  });
  for (const n of ['pointerup', 'pointercancel'] as const)
    el.addEventListener(n, e => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      pts.delete(e.pointerId);
      pd = 0;
      if (n === 'pointerup' && moved < 10 && performance.now() - t0 < 600 && !pts.size) f.tap?.(p[0], p[1]);
      if (!pts.size) f.end?.();
    });
}
