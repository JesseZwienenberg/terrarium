import { describe, expect, it } from 'vitest';
import { GEN_TICKS } from '../src/contracts/index.ts';
import { night, type Bone, type NightResult } from '../src/engine/night.ts';
import { CARDS } from '../src/sim/cards.ts';
import { ISLANDS } from '../src/sim/islands.ts';
import { clone, MIGRATE, pack, packRaw, reseed, SAVE_VERSION, unpack, unpackRaw } from '../src/sim/save.ts';
import { newWorld } from '../src/sim/start.ts';
import type { World } from '../src/sim/world.ts';

const grown = (seed: number, island: string, gens: number) => {
  const w = newWorld(seed, island);
  w.run(gens * GEN_TICKS);
  return w;
};
/** how far the books are off, as a share of everything that ever came in */
const leak = (w: World) => Math.abs(w.ledgerIn - w.ledgerOut - w.stock()) / w.ledgerIn;

describe('determinism', () => {
  it('the same seed and the same inputs give the same world', () => {
    const play = () => {
      const w = newWorld(11, 'firstholm');
      w.run(700);
      w.input({ t: 0, k: 'card', id: 'drought' });
      w.run(500);
      w.input({ t: 0, k: 'card', id: 'raft' });
      w.input({ t: 0, k: 'light', v: 0.4 });
      w.run(900);
      return w.hash();
    };
    expect(play()).toBe(play());
  });
  it('another seed or another input gives another world', () => {
    const a = grown(11, 'firstholm', 3),
      b = grown(12, 'firstholm', 3),
      c = newWorld(11, 'firstholm');
    c.input({ t: 0, k: 'card', id: 'cold' });
    c.run(3 * GEN_TICKS);
    expect(new Set([a.hash(), b.hash(), c.hash()]).size).toBe(3);
  });
  it('replays from seed and log alone', () => {
    const a = newWorld(5, 'strands');
    a.run(333);
    a.input({ t: 0, k: 'card', id: 'rise' });
    a.run(444);
    a.input({ t: 0, k: 'card', id: 'pox' });
    a.run(555);
    const b = newWorld(5, 'strands');
    for (const i of structuredClone(a.log)) {
      b.run(i.t - b.tick);
      b.input(i);
    }
    b.run(a.tick - b.tick);
    expect(b.hash()).toBe(a.hash());
  });
  it('uses no function whose result differs between machines', async () => {
    const fs = await import('node:fs');
    for (const f of fs.readdirSync('src/sim')) {
      const s = fs.readFileSync('src/sim/' + f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(s.match(/Math\.(sin|cos|tan|exp|log|pow|hypot|atan2?|random|cbrt|tanh)\b|Date\.|\*\*/g) ?? [], f).toEqual([]);
    }
  });
});

describe('energy', () => {
  for (const { id } of ISLANDS)
    it(`balances on ${id}, whatever cards are played`, () => {
      const w = newWorld(21, id);
      let i = 0;
      for (const c of CARDS) {
        w.input({ t: 0, k: 'card', id: c.id });
        w.run(40);
        if (++i % 9 === 0) expect(leak(w), c.id).toBeLessThan(1e-5);
      }
      expect(leak(w)).toBeLessThan(1e-5);
      expect(w.n).toBeGreaterThan(0);
    });
  it('balances after everything the lab can do', () => {
    const w = newWorld(22, 'firstholm');
    w.run(600);
    for (const what of ['raise', 'lower', 'wet', 'dry', 'plant', 'bare'] as const) {
      w.input({ t: 0, k: 'lab', op: { op: 'paint', what, x: 34, y: 30, r: 7 } });
      w.run(60);
    }
    w.input({ t: 0, k: 'lab', op: { op: 'climate', temp: 0.2, rain: -0.2 } });
    w.input({ t: 0, k: 'lab', op: { op: 'removeSpecies', sp: 1 } });
    w.run(400);
    expect(leak(w)).toBeLessThan(1e-5);
  });
});

describe('saves', () => {
  it('a world goes on after loading as if it had never been put down', async () => {
    const w = grown(7, 'twinmere', 4),
      c = await unpack(await pack(w));
    expect(c.hash()).toBe(w.hash());
    w.run(900);
    c.run(900);
    expect(c.hash()).toBe(w.hash());
  });
  it('copies share nothing, and other luck means another future', () => {
    const w = grown(7, 'firstholm', 2),
      h = w.hash(),
      a = clone(w),
      b = reseed(clone(w), 3);
    a.run(300);
    b.run(300);
    expect(w.hash()).toBe(h);
    expect(a.hash()).not.toBe(b.hash());
  });
  it('reads a world of version 1', () => {
    const w = grown(9, 'firstholm', 2),
      raw = packRaw(w),
      n = new DataView(raw.buffer).getUint32(0, true),
      head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n)));
    head.v = 1;
    head.f.eggs = head.f.bank;
    delete head.f.bank;
    delete head.f.named;
    const js = new TextEncoder().encode(JSON.stringify(head)),
      old = new Uint8Array(4 + js.length + raw.length - 4 - n);
    new DataView(old.buffer).setUint32(0, js.length, true);
    old.set(js, 4);
    old.set(raw.subarray(4 + n), 4 + js.length);
    const c = unpackRaw(old);
    w.run(600);
    c.run(600);
    expect(c.hash()).toBe(w.hash());
    for (let v = 1; v < SAVE_VERSION; v++) expect(MIGRATE[v], `step ${v}`).toBeTypeOf('function');
  });
  it('refuses what is damaged or too new', async () => {
    const w = grown(9, 'firstholm', 1),
      raw = packRaw(w);
    expect(() => unpackRaw(raw.slice(0, raw.length >> 1))).toThrow(/damaged/);
    expect(() => unpackRaw(new Uint8Array(3))).toThrow();
    const s = new TextDecoder().decode(raw.subarray(0, 40));
    expect(s).toContain('"v"');
    await expect(unpack(new Uint8Array([1, 2, 3, 4]))).rejects.toThrow();
  });
});

describe('the night', () => {
  const finish = (w: World, gens: number, o: Parameters<typeof night>[2] = {}) => {
    let r: NightResult | null = null;
    for (const m of night(w, gens, { frames: false, ...o })) if (m?.k === 'done') r = m.r;
    return r!;
  };
  it('interrupted and resumed is the same night', async () => {
    const a = finish(grown(3, 'firstholm', 1), 6),
      w = grown(3, 'firstholm', 1),
      from = w.tick;
    let part: Uint8Array | null = null;
    const bones: Bone[] = [];
    for (const m of night(w, 6, { frames: true }))
      if (m?.k === 'gen' && m.g === 3) {
        part = await pack(w);
        break;
      }
    const again = await unpack(part!),
      b = finish(again, 6, { resumeFrom: from, carry: { bones, recs: [], evs: [] } });
    expect(b.hash).toBe(a.hash);
    expect(b.recs.length).toBe(a.recs.length);
    expect(b.evs).toEqual(a.evs);
  });
  it('watching it changes nothing', () => {
    const a = finish(grown(4, 'firstholm', 1), 3),
      b = finish(grown(4, 'firstholm', 1), 3, { frames: true });
    expect(b.hash).toBe(a.hash);
  });
});
