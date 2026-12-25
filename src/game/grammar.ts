// A small grammar. "(a|b)" picks one, "{x}" fills in a fact. A template whose facts are missing is simply not eligible, so nothing can be made up.
import { Luck, cap } from './words.ts';
export type Ctx = Record<string, string | number | undefined>;
export interface Memory {
  used: Record<string, number>;
}
const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};
const need = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map(m => m[1]);
export const fits = (t: string, c: Ctx) => need(t).every(k => c[k] !== undefined && c[k] !== '');
export function expand(t: string, c: Ctx, r: Luck): string {
  let s = t;
  for (let k = 0; k < 40; k++) {
    const m = /\(([^()]*\|[^()]*)\)/.exec(s);
    if (!m) break;
    const o = m[1].split('|').filter(q => fits(q, c));
    s = s.slice(0, m.index) + (o.length ? r.pick(o) : '') + s.slice(m.index + m[0].length);
  }
  s = s.replace(/\{(\w+)\}/g, (_, k) => String(c[k] ?? ''));
  s = s.replace(/(^|[^\d,.])1 (generation|animal|tick|lap)s\b/g, '$1one $2');
  s = s
    .replace(/\s+/g, ' ')
    .replace(/ ([,.;:!?])/g, '$1')
    .replace(/\.\./g, '.')
    .trim();
  return s.replace(/(^|[.!?]["”’]? )([a-z])/g, (_, p, q) => p + q.toUpperCase());
}
/** pick the eligible template that has rested longest, with a little chance among the well rested */
export function choose(ts: string[], c: Ctx, r: Luck, mem: Memory, day: number, rest = 60): string | null {
  const ok = ts.filter(t => fits(t.replace(/\(([^()]*\|[^()]*)\)/g, ''), c));
  if (!ok.length) return null;
  const w = ok.map(t => ({ t, k: hash(t), d: day - (mem.used[hash(t)] ?? -999) })),
    fresh = w.filter(q => q.d > rest),
    pool = fresh.length ? fresh : w.sort((a, b) => b.d - a.d).slice(0, Math.max(1, Math.ceil(w.length / 5)));
  const p = r.pick(pool);
  mem.used[p.k] = day;
  return p.t;
}
export const say = (ts: string[], c: Ctx, r: Luck, mem: Memory, day: number, rest?: number) => {
  const t = choose(ts, c, r, mem, day, rest);
  return t ? expand(t, c, r) : '';
};
export const title = (s: string) => cap(s.replace(/\.$/, ''));
