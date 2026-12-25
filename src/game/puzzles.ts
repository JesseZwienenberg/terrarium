// Self-contained lab puzzles. Each starts from a world grown at build time. tools/puzzles.ts searches for a solution to every one of them, so none is impossible.
import { G, type GenRec } from '../contracts/index.ts';
import type { Measure, Op, TrialResult, What } from '../engine/trial.ts';
import { diet, type Diet } from './words.ts';

export type Who = Diet | 'top' | 'least' | 'neck' | 'web' | 'big';
export interface Goal { what: What; gene?: number; biome?: number; cause?: number; who?: 0 | 1; cmp: '>' | '<'; v: number; label: string }
export interface Puzzle { id: string; level: 1 | 2 | 3 | 4 | 5; name: string; text: string; start: string; who?: Who[]; goals: Goal[]; gens: number; moves: number; tools: Tool[]; cards?: string[]; /** a known solution, so that tools/puzzles.ts can check it first */ answer?: Op[] }
export type Tool = 'cards' | 'climate' | 'remove' | 'mutation' | 'add';
export const STARTS: Record<string, { island: string; seed: number; gens: number; text: string }> = {
  meadow: { island: 'firstholm', seed: 4101, gens: 260, text: 'A mild island with a bit of everything' }, ember: { island: 'emberreach', seed: 4102, gens: 260, text: 'A hot, dry island under a volcano' }, pale: { island: 'palefold', seed: 4103, gens: 260, text: 'A cold upland' }, wet: { island: 'strands', seed: 4104, gens: 260, text: 'A low, wet island' },
};
/** which animals a puzzle is about, chosen by what they are and never by a fixed number */
export function pickWho(w: Who, rec: GenRec, not: number[] = []): number { const q = rec.sp.filter(s => s.n >= 5 && !not.includes(s.id)); if (!q.length) return 0; if (w === 'top') return q[0].id; if (w === 'least') return q[q.length - 1].id; const g = w === 'neck' ? G.neck : w === 'web' ? G.web : w === 'big' ? G.size : -1; if (g >= 0) return q.slice().sort((a, b) => b.mean[g] - a.mean[g])[0].id; return (q.find(s => diet(s.mean, s.meat) === w) ?? q[0]).id; }
export const goalMeasure = (g: Goal, who: number[]): Measure => ({ what: g.what, gene: g.gene, biome: g.biome, cause: g.cause, sp: g.who === undefined ? 0 : who[g.who] });
export const met = (g: Goal, r: TrialResult) => r.end !== null && (g.cmp === '>' ? r.end > g.v : r.end < g.v);
/** three islands with different luck; two must reach every goal */
export const SALTS = [11, 22, 33], NEED = 2;
export const allowed = (p: Puzzle, o: Op): boolean => o.k === 'card' ? p.tools.includes('cards') && (!p.cards || p.cards.includes(o.id)) : o.k === 'genome' ? p.tools.includes('add') : o.op.op === 'climate' ? p.tools.includes('climate') : o.op.op === 'mutation' ? p.tools.includes('mutation') : o.op.op === 'removeSpecies' && p.tools.includes('remove');
const gene = (g: number, cmp: '>' | '<', v: number, label: string, who: 0 | 1 = 0): Goal => ({ what: 'gene', gene: g, cmp, v, label, who });
export const PUZZLES: Puzzle[] = [];
void gene;
