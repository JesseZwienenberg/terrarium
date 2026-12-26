// Promise wrapper around the simulation worker, and a pool for experiments.
import type { Input, CreatureInfo, Ev, GenRec, LandFrame, Species, ViewFrame } from '../contracts/index.ts';
import type { NightMsg } from './night.ts';
import type { Measure, Op, TrialResult } from './trial.ts';

export interface About {
  tick: number;
  n: number;
  seed: number;
  island: string;
  climate: Float32Array;
  species: Species[];
  rec?: GenRec;
  faces: [number, string][];
}
export interface TickOut {
  f: ViewFrame;
  l: LandFrame | null;
  sea: number;
  faces: [number, string][];
  evs: Ev[];
  info: CreatureInfo | null;
}
export interface Part {
  bytes: Uint8Array;
  from: number;
  g: number;
}
interface Wait {
  ok: (v: any) => void;
  no: (e: Error) => void;
  stream?: (m: any) => void;
  part?: (p: Part) => void;
}
let nextId = 1;
export class Engine {
  private w: Worker;
  private wait = new Map<number, Wait>();
  busy = 0;
  constructor() {
    this.w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.w.onmessage = e => {
      const m = e.data,
        q = this.wait.get(m.id);
      if (!q) return;
      if ('stream' in m) q.stream?.(m.stream);
      else if ('part' in m) q.part?.(m.part);
      else {
        this.wait.delete(m.id);
        this.busy--;
        if ('err' in m) q.no(new Error(m.err));
        else q.ok(m.ok);
      }
    };
    this.w.onerror = e => {
      for (const q of this.wait.values()) q.no(new Error(e.message || 'The engine stopped.'));
      this.wait.clear();
      this.busy = 0;
    };
  }
  call<T = any>(
    op: string,
    a: Record<string, any> = {},
    on: { stream?: (m: any) => void; part?: (p: Part) => void; id?: (n: number) => void } = {},
  ): Promise<T> {
    const id = nextId++;
    this.busy++;
    on.id?.(id);
    return new Promise((ok, no) => {
      this.wait.set(id, { ok, no, ...on });
      this.w.postMessage({ ...a, id, op });
    });
  }
  create(key: string, seed: number, island: string) {
    return this.call<About>('create', { key, seed, island });
  }
  load(key: string, bytes: Uint8Array) {
    return this.call<About>('load', { key, bytes });
  }
  save(key: string) {
    return this.call<Uint8Array>('save', { key });
  }
  tick(key: string, n: number, land: boolean, info = 0) {
    return this.call<TickOut>('tick', { key, n, land, info });
  }
  input(key: string, input: Input) {
    return this.call<About>('input', { key, input });
  }
  info(key: string, who: number) {
    return this.call<CreatureInfo | null>('info', { key, who });
  }
  night(
    key: string,
    o: { gens?: number; frames?: boolean; resume?: number; carry?: any },
    stream: (m: NightMsg) => void,
    part?: (p: Part) => void,
  ) {
    return this.call<{ bytes: Uint8Array; ms: number; about: About } | null>('night', { key, ...o }, { stream, part });
  }
  end() {
    this.w.terminate();
    for (const q of this.wait.values()) q.no(new Error('stopped'));
    this.wait.clear();
  }
}
/** Experiments run on every core but one. */
export class Pool {
  private es: Engine[] = [];
  size = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  private group = 1e9;
  async run(
    bytes: Uint8Array,
    jobs: { ops: Op[]; salt: number }[],
    gens: number,
    ms: Measure[],
    progress: (f: number) => void,
    rules?: Record<string, number>,
  ): Promise<(TrialResult[] | null)[]> {
    const group = ++this.group;
    while (this.es.length < Math.min(this.size, jobs.length)) this.es.push(new Engine());
    const out: (TrialResult[] | null)[] = new Array(jobs.length).fill(null),
      part = new Float64Array(jobs.length);
    let k = 0;
    const tell = () => progress(part.reduce((a, b) => a + b, 0) / jobs.length);
    await Promise.all(
      this.es.map(async e => {
        let first = true;
        while (k < jobs.length && !this.halt) {
          const i = k++;
          out[i] = await e.call(
            'trial',
            { ...(first ? { bytes } : {}), ops: jobs[i].ops, salt: jobs[i].salt, gens, ms, group, rules },
            {
              stream: (f: number) => {
                part[i] = f;
                tell();
              },
            },
          );
          first = false;
          part[i] = 1;
          tell();
        }
      }),
    );
    return out;
  }
  halt = false;
  stop() {
    this.halt = true;
    for (const e of this.es) e.end();
    this.es = [];
    this.halt = false;
  }
}
