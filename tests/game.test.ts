import { beforeAll, describe, expect, it } from 'vitest';
import { night, type NightResult } from '../src/engine/night.ts';
import { scores } from '../src/game/bets.ts';
import { absorb, dayKey, migrate, newIsland, newSave, nightsDue, STEPS } from '../src/game/core.ts';
import { judge, shuffleTest } from '../src/game/stats.ts';
import { PUZZLES, STARTS } from '../src/game/puzzles.ts';
import { newWorld } from '../src/sim/start.ts';
import { GAME_VERSION, type Save } from '../src/game/types.ts';

const day = (d: number, h = 8) => new Date(2026, 5, d, h);

describe('the calendar', () => {
  const I = newIsland('firstholm', 1, day(1, 20));
  it('starts a new day at six in the morning', () => {
    expect(dayKey(day(2, 5))).toBe(dayKey(day(1, 20)));
    expect(dayKey(day(2, 6))).not.toBe(dayKey(day(1, 20)));
  });
  it('one night a day, three at most', () => {
    expect(nightsDue(I, day(1, 23)).nights).toBe(0);
    expect(nightsDue(I, day(2, 5)).nights).toBe(0);
    expect(nightsDue(I, day(2, 7)).nights).toBe(1);
    expect(nightsDue(I, day(3)).nights).toBe(2);
    expect(nightsDue(I, day(20))).toEqual({ nights: 3, away: 19 });
  });
  it('a clock set back does no harm', () => expect(nightsDue(I, new Date(2026, 3, 1)).nights).toBe(0));
});

describe('sixty small days', () => {
  // twelve generations a night instead of two hundred: enough to see whether the paper repeats itself or anything breaks
  let S: Save,
    dullest = 0;
  const heads: string[] = [],
    bodies: string[] = [];
  beforeAll(() => {
    S = newSave(day(1, 20));
    const I = (S.islands.firstholm = newIsland('firstholm', 5, day(1, 20))),
      w = newWorld(5, 'firstholm');
    for (let d = 0; d < 60; d++) {
      let R: NightResult | null = null;
      for (const m of night(w, 12, { frames: false })) if (m?.k === 'done') R = m.r;
      const M = absorb(S, I, R!, day(2 + d), { from: 'x' });
      dullest = Math.max(dullest, 0);
      for (const a of M.paper.articles) {
        if (!['letters', 'fix', 'marks', 'card'].includes(a.k)) heads.push(a.head);
        bodies.push(a.body);
      }
      for (const b of I.bets) if (b.day === I.day) b.p = 0.6;
      if (I.hand.ids[0]) {
        w.input({ t: 0, k: 'card', id: I.hand.ids[d % 3] });
        I.hand.done = I.hand.ids[d % 3];
      }
    }
  }, 600_000);
  it('gives a paper every morning, with three cards and up to three questions', () => {
    const I = S.islands.firstholm;
    expect(I.papers.length).toBe(60);
    expect(I.hand.ids.length).toBe(3);
    expect(I.papers.every(p => p.articles.length >= 2 && p.weather && p.ads.length)).toBe(true);
  });
  it('never leaves a hole in a sentence', () => {
    const all = [...heads, ...bodies].join('\n');
    expect(all.match(/undefined|NaN|\[object|\{\w+\}|\(\w+\|| {2}\S|\bs s\b/g) ?? []).toEqual([]);
  });
  it('does not repeat itself', () => {
    const n = new Map<string, number>();
    for (const b of bodies) n.set(b, (n.get(b) ?? 0) + 1);
    expect(Math.max(...n.values())).toBeLessThanOrEqual(2);
    expect(new Set(heads).size / heads.length).toBeGreaterThan(0.75);
  });
  it('the book survives being written down', () => {
    expect(migrate(JSON.parse(JSON.stringify(S))).islands.firstholm.papers.length).toBe(60);
  });
  it('scores the predictions', () => {
    const s = scores(S.islands.firstholm.bets);
    expect(s.n).toBeGreaterThan(20);
    expect(s.you).toBeGreaterThan(0);
    expect(s.you).toBeLessThan(1);
  });
});

describe('old books', () => {
  it('has a step for every version', () => {
    for (let v = 1; v < GAME_VERSION; v++) expect(STEPS[v], `step ${v}`).toBeTypeOf('function');
  });
  it('opens a book of version 1', () => {
    const s: any = structuredClone(newSave(day(1)));
    s.islands.firstholm = newIsland('firstholm', 1, day(1));
    s.v = 1;
    delete s.settings;
    delete s.solved;
    delete s.opened;
    delete s.tools;
    delete s.seenHelp;
    delete s.islands.firstholm.layers;
    delete s.islands.firstholm.press;
    const q = migrate(s);
    expect(q.v).toBe(GAME_VERSION);
    expect(q.opened).toContain('firstholm');
    expect(q.islands.firstholm.layers).toEqual([]);
    expect(q.settings.sound).toBeGreaterThan(0);
  });
  it('refuses nonsense and the future', () => {
    expect(() => migrate(null)).toThrow();
    expect(() => migrate({ v: 999 })).toThrow(/newer/);
  });
});

describe('the arithmetic of the lab', () => {
  it('sees a real effect and does not see one that is not there', () => {
    expect(judge([10, 11, 9, 10, 12, 11, 10, 9], [15, 16, 14, 15, 17, 15, 16, 14], 1).verdict).toBe('yes');
    expect(judge([10, 11, 9, 10, 12, 11, 10, 9], [15, 16, 14, 15, 17, 15, 16, 14], -1).verdict).toBe('opposite');
    expect(judge([10, 14, 6, 11, 9, 13, 7, 10], [11, 13, 7, 10, 8, 14, 9, 10], 1).verdict).toBe('unclear');
  });
  it('is fooled about one time in twenty, as promised', () => {
    let s = 7,
      k = 0;
    const r = () => {
      s = (s * 48271) % 2147483647;
      return s / 2147483647;
    };
    for (let i = 0; i < 300; i++) {
      const a = Array.from({ length: 8 }, r),
        b = Array.from({ length: 8 }, r);
      if (shuffleTest(a, b, 400) < 0.05) k++;
    }
    expect(k / 300).toBeLessThan(0.1);
    expect(k).toBeGreaterThan(2);
  });
  it('lets a single pair mislead', () => expect(judge([10], [11], 1).verdict).toBe('yes'));
});

describe('challenges', () => {
  it('are at least twenty, all different, on known worlds', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(PUZZLES.map(p => p.id)).size).toBe(PUZZLES.length);
    for (const p of PUZZLES) {
      expect(STARTS[p.start], p.id).toBeTruthy();
      expect(p.goals.length).toBeGreaterThan(0);
    }
  });
});
