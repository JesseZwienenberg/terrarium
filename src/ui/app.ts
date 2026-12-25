// The game's spine: loads the book, owns the dome, the engine and the clock, and decides when a night is due.
import {
  ACT,
  G,
  GEN_TICKS,
  V,
  VF,
  type CreatureInfo,
  type Ev,
  type GenRec,
  type Input,
  type LandFrame,
  type ViewFrame,
} from '../contracts/index.ts';
import { Engine, type About, type Part, type TickOut } from '../engine/client.ts';
import type { NightResult } from '../engine/night.ts';
import { absorb, befriend, dayKey, migrate, newIsland, newSave, nightsDue, register, type Morning } from '../game/core.ts';
import type { Friend, IslandState, Save, SpArch } from '../game/types.ts';
import { View } from '../render/view.ts';
import { fromB64, toB64 } from '../sim/math.ts';
import { islandById } from '../sim/islands.ts';
import { CARD_BY_ID } from '../sim/cards.ts';
import * as db from './db.ts';
import { open as openSheets, toast } from './dom.ts';
import { Sound } from './sound.ts';
import { weatherNow } from './weather.ts';

export const TICK_MS = 3000;
export type Listener = () => void;
/** About when the sun rises and sets on this day of the year at middle latitudes. The clock itself tells which half of the world we are in, so nobody has to be asked where they live. */
export function sun(d: Date) {
  const y = d.getFullYear(),
    day = (d.getTime() - new Date(y, 0, 1).getTime()) / 864e5,
    south = new Date(y, 0, 1).getTimezoneOffset() < new Date(y, 6, 1).getTimezoneOffset(),
    summer = Math.cos(((day - 172) / 365.25) * 2 * Math.PI) * (south ? -1 : 1);
  return { rise: 7 - 1.4 * summer, set: 19 + 2.5 * summer };
}
export class App {
  S!: Save;
  view!: View;
  eng = new Engine();
  side: Engine | null = null;
  sound = new Sound();
  at: About | null = null;
  info: CreatureInfo | null = null;
  follow = 0;
  rec?: GenRec;
  f?: ViewFrame;
  land?: LandFrame;
  busy: '' | 'night' | 'load' | 'lapse' = 'load';
  ticks = 0;
  subs = new Set<Listener>();
  listeners = {
    night: null as null | ((p: Promise<Morning[]>, a: NightJob) => void),
    extinct: null as null | ((e: Ev, s: SpArch) => void),
    morning: null as null | ((m: Morning[]) => void),
  };
  dirty = false;
  private lastTick = 0;
  private ticking = false;
  private lastSave = 0;
  private lastLight = -2;
  private raf = 0;
  private prev = 0;
  paused = false;
  aim: null | ((x: number, y: number) => void) = null;
  unpack: (id: string) => void = () => {};
  brush: null | ((x: number, y: number) => void) = null;
  showSenses = true;
  lastFaces = new Map<number, string>();
  lite = false;
  private nextLite = 0;
  stopped = false;
  private saving: Promise<void> | null = null;
  onLand: Listener[] = [];
  /** a branch from the lab under the glass; the real island waits, untouched */
  bench: IslandState | null = null;
  benchName = '';
  msGen = 0;
  get I(): IslandState {
    return this.bench ?? this.S.islands[this.S.here];
  }
  get key() {
    return this.bench ? 'bench' : this.S.here;
  }
  now() {
    return new Date();
  }
  emit() {
    for (const f of this.subs) f();
  }
  sp(id: number) {
    return this.I.sp.find(s => s.id === id);
  }
  name(id: number) {
    return this.sp(id)?.name ?? 'stranger';
  }
  /* ---------- start ---------- */
  async start(canvas: HTMLCanvasElement) {
    const raw = await db.get<any>('book');
    this.S = raw ? migrate(raw) : newSave(this.now());
    const q = new URLSearchParams(location.search),
      t = q.has('tier') ? +q.get('tier')! : this.S.settings.tier >= 0 ? this.S.settings.tier : guessTier();
    this.lite = q.has('lite');
    this.view = new View(canvas, t);
    this.view.reduced = this.reduced;
    this.view.onTier = n => {
      this.S.settings.tier = n;
      this.dirty = true;
    };
    this.view.setNight(this.nightNow());
    if (this.lite) this.view.R.setPixelRatio(0.5);
    addEventListener('resize', () => this.view.size());
    document.addEventListener('visibilitychange', () => (document.hidden ? this.hide() : this.show()));
    addEventListener('pagehide', () => {
      void this.save();
    });
    setInterval(() => {
      if (!document.hidden) this.due();
    }, 30000);
    this.loop(performance.now());
    return !!raw;
  }
  get reduced() {
    return this.S.settings.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  nightNow(d = this.now()) {
    const s = this.S.settings.light;
    if (s === 'day') return 0;
    if (s === 'night') return 1;
    const h = d.getHours() + d.getMinutes() / 60,
      sm = (a: number, b: number) => {
        const x = Math.min(1, Math.max(0, (h - a) / (b - a)));
        return x * x * (3 - 2 * x);
      };
    const { rise, set } = sun(d);
    return h < 12 ? 1 - sm(rise - 1, rise + 1.2) : sm(set - 1.7, set + 1.4);
  }
  /* ---------- worlds ---------- */
  /** bring an island under the glass */
  async enter(id: string) {
    this.busy = 'load';
    this.setFollow(0);
    if (this.S.here !== id && this.S.islands[this.S.here]) await this.save();
    this.S.here = id;
    const b = await db.get<Uint8Array>('world:' + id);
    if (!b) throw new Error('This world could not be found.');
    this.at = await this.eng.load(id, b);
    this.lastLight = -2;
    await this.look(true);
    this.busy = '';
    this.sound.island(id, this.S.islands[id].seed);
    this.emit();
    this.due();
  }
  async look(reset = false) {
    const v = await this.eng.call<{ f: ViewFrame; l: LandFrame; sea: number; faces: [number, string][] }>('view', { key: this.key });
    this.applyFaces(v.faces);
    if (reset) {
      this.view.actors.clear();
      this.view.species.forEach(s => {
        this.view.S.remove(s.crowd.mesh);
        s.crowd.dispose();
      });
      this.view.species.clear();
      this.view.setClimate(this.at!.climate);
      this.view.reset(v.l, v.sea);
      this.strata();
    } else this.view.setLand(v.l, 1, v.sea);
    this.view.setFrame(v.f, 600);
    this.f = v.f;
    this.land = v.l;
    this.plaque();
  }
  strata() {
    const L = this.I.layers.slice(-40),
      out: [number, number, number, number][] = [];
    let left = 1.05;
    for (let i = L.length - 1; i >= 0 && left > 0; i--) {
      const q = L[i],
        t = Math.min(left, 0.03 * q.d + (q.ash ? 0.02 : 0));
      left -= t;
      const k = 0.62 + 0.5 * q.hue;
      out.push(q.ash ? [t, 0.12, 0.115, 0.12] : [t, 0.36 * k - 0.1 * q.wet, 0.2 * k - 0.05 * q.wet, 0.1 * k - 0.02 * q.wet]);
    }
    this.view.setStrata(out);
  }
  plaque() {
    this.view.stage.plaque(`${this.bench ? this.benchName : islandById(this.key).name} · day ${Math.max(1, this.I.day)}`);
  }
  applyFaces(q: [number, string][]) {
    for (const [id, g] of q)
      if (this.lastFaces.get(id) !== g) {
        this.lastFaces.set(id, g);
        this.view.setGenome(id, fromB64(g));
      }
  }
  async found(id: string, seed: number) {
    this.busy = 'load';
    const I = newIsland(id, seed, this.now());
    this.S.islands[id] = I;
    this.S.here = id;
    this.at = await this.eng.create(id, seed, id);
    await db.put({ ['world:' + id]: await this.eng.save(id), book: this.S });
    this.lastFaces.clear();
    await this.look(true);
    this.busy = '';
    this.sound.island(id, seed);
    void db.persist();
  }
  /* ---------- the clock ---------- */
  hide() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.sound.hush(true);
    void this.save();
  }
  show() {
    if (!this.raf) {
      this.prev = performance.now();
      this.loop(this.prev);
    }
    this.sound.hush(false);
    this.due();
  }
  due() {
    if (this.busy || this.bench || !this.S.islands[this.S.here] || this.S.intro < 2 || this.stopped) return;
    const q = nightsDue(this.I, this.now());
    if (q.nights > 0) void this.night(q.nights, q.away);
  }
  private loop = (t: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const ms = t - this.prev;
    this.prev = t;
    const dt = Math.min(0.07, Math.max(0.001, ms / 1000));
    if (this.lite && t < this.nextLite) return;
    if (!this.busy && t - this.lastTick > TICK_MS && !this.ticking && this.S?.islands[this.S.here]) {
      this.lastTick = t;
      void this.tick();
    }
    if (this.paused) return;
    if (this.busy !== 'lapse') {
      const n = this.nightNow();
      if (Math.abs(n - this.view.night) > 0.002) this.view.setNight(this.view.night + (n - this.view.night) * Math.min(1, dt * 1.5));
    }
    if (this.lite) {
      // for tests without a graphics card: wait until the picture is really drawn, then leave four fifths of the time to everything else
      const from = performance.now(),
        gl = this.view.R.getContext();
      this.view.frame(0.06);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      const now = performance.now();
      this.nextLite = now + Math.max(80, (now - from) * 4);
      return;
    }
    this.view.frame(dt);
    if (this.S.settings.tier < 0) this.view.pace(ms);
  };
  private async tick() {
    this.ticking = true;
    try {
      const l = Math.round((1 - this.nightNow()) * 20) / 20;
      if (Math.abs(l - this.lastLight) >= 0.05) {
        this.lastLight = l;
        await this.eng.input(this.key, { t: 0, k: 'light', v: l });
      }
      const land = this.ticks++ % 3 === 0,
        o = await this.eng.tick(this.key, 1, land, this.follow);
      if (this.busy) return;
      this.onTick(o);
      if (performance.now() - this.lastSave > 90000) void this.save();
    } catch (e) {
      console.warn(e);
    } finally {
      this.ticking = false;
    }
  }
  private onTick(o: TickOut) {
    this.f = o.f;
    this.applyFaces(o.faces);
    if (o.l) {
      this.land = o.l;
      this.view.setLand(o.l, 0.6, o.sea);
      for (const f of this.onLand) f();
    }
    this.view.setFrame(o.f, this.reduced ? 900 : TICK_MS);
    this.sound.scene(this.calls(o.f), o.f, this.view.night, this.key);
    if (this.follow) {
      if (o.info) {
        this.info = o.info;
        this.view.senses = this.showSenses ? o.info.senses : [];
      } else {
        const was = this.info;
        this.setFollow(0);
        if (was) toast(`${this.friend(was.id)?.name ?? 'The ' + this.name(was.sp)} has died.`);
      }
    }
    for (const e of o.evs) {
      if (e.k === 'extinct' && (e.w ?? 0) >= 12) {
        const s = this.sp(e.sp!);
        if (s) {
          s.gone = this.I.day;
          s.died = e.t;
          this.listeners.extinct?.(e, s);
        }
      }
      if (e.k === 'fate') {
        const q = this.I.friends.find(x => x.id === e.id);
        if (q && !q.dead) q.dead = { t: e.t, cause: +(e.s ?? 0), kids: e.w ?? 0, x: e.x ?? 32, y: e.y ?? 32, age: e.v ?? 0 };
      }
      if (e.k === 'split' || e.k === 'arrival') void this.refresh();
    }
    this.dirty = true;
    this.emit();
  }
  calls(f: ViewFrame) {
    const o: { sp: number; g: Uint8Array | undefined; near: number }[] = [];
    for (let k = 0; k < f.n; k++)
      if (f.c[k * VF + V.act] === ACT.call) {
        const sp = f.c[k * VF + V.sp];
        o.push({ sp, g: this.view.genomes.get(sp), near: this.follow === f.c[k * VF] ? 1 : 0 });
      }
    return o;
  }
  /** species records after something changed in the live world */
  async refresh() {
    this.at = await this.eng.call<About>('about', { key: this.key });
    register(this.I, this.at.species, this.I.day, 4);
    if (this.at.rec) this.rec = this.at.rec;
    this.dirty = true;
    this.emit();
  }
  async save() {
    if (this.bench || !this.S?.islands[this.S.here] || this.busy === 'night' || this.busy === 'lapse') return;
    if (this.saving) return this.saving;
    this.lastSave = performance.now();
    this.saving = (async () => {
      try {
        const k = this.key,
          b = await this.eng.save(k);
        await db.put({ ['world:' + k]: b, book: this.S });
        this.dirty = false;
      } catch (e) {
        console.warn('save', e);
      } finally {
        this.saving = null;
      }
    })();
    return this.saving;
  }
  async saveBook() {
    try {
      await db.put({ book: this.S });
    } catch (e) {
      console.warn(e);
    }
  }
  /* ---------- nights ---------- */
  async night(nights: number, away = nights, firstEver = false): Promise<Morning[]> {
    this.busy = 'night';
    this.setFollow(0);
    const job = new NightJob(this, nights),
      p = this.compute(job, nights, away, firstEver);
    this.listeners.night?.(p, job);
    try {
      const m = await p;
      void this.others();
      return m;
    } catch (e) {
      this.busy = '';
      toast('The night was interrupted. It will be finished next time you open the game.');
      throw e;
    }
  }
  private async compute(job: NightJob, nights: number, away: number, firstEver: boolean): Promise<Morning[]> {
    const k = this.key,
      I = this.I,
      out: Morning[] = [];
    while (this.ticking) await new Promise(r => setTimeout(r, 30));
    if (this.S.settings.weather && !firstEver) {
      const w = await weatherNow();
      if (w) await this.eng.input(k, { t: 0, k: 'weather', rain: w.rain, temp: w.temp, gens: 200 });
    }
    const part = await db.get<Part & { day: number; nights: number }>('part:' + k);
    let resume: number | undefined;
    if (part && part.day === I.day) {
      await this.eng.load(k, part.bytes);
      resume = part.from;
    } else if (!firstEver) await db.put({ ['eve:' + k + ':' + (I.day + 1)]: await this.eng.save(k) });
    else await db.put({ ['eve:' + k + ':1']: await this.eng.save(k) });
    for (let i = 0; i < nights; i++) {
      if (i > 0) await db.put({ ['eve:' + k + ':' + (I.day + 1)]: await this.eng.save(k) });
      let R: NightResult | null = null;
      job.index = i;
      const day = I.day;
      const r = await this.eng.night(
        k,
        { frames: !this.lite || i === nights - 1, resume },
        m => {
          if (m.k === 'done') R = m.r;
          else job.push(m);
        },
        p => {
          void db.put({ ['part:' + k]: { ...p, day } });
        },
      );
      resume = undefined;
      if (!r || !R) throw new Error('stopped');
      const key = dayKey(this.now()),
        m = absorb(this.S, I, R, this.now(), { from: `eve:${k}:${I.day + 1}`, still: i === nights - 1 && away > 3 ? away : undefined });
      I.last = dayKey(new Date(this.now().getTime() - (nights - 1 - i) * 864e5));
      if (firstEver) I.last = key;
      this.msGen = r.ms / 200;
      I.nightMs = Math.round(r.ms);
      out.push(m);
      this.at = r.about;
      this.rec = r.about.rec;
      const old = (await db.keys(`eve:${k}:`)).map(x => +x.split(':')[2]),
        drop = Object.fromEntries(db.thin(old, I.day).map(d => [`eve:${k}:${d}`, undefined]));
      await db.put({ ['world:' + k]: r.bytes, book: this.S, ['part:' + k]: undefined, ...drop });
    }
    this.lastLight = -2;
    job.end();
    return out;
  }
  /** a second island lives through its night out of sight */
  async others() {
    for (const [id, I] of Object.entries(this.S.islands)) {
      if (id === this.key || !I.awake) continue;
      const q = nightsDue(I, this.now());
      if (!q.nights) continue;
      const e = (this.side ??= new Engine());
      const b = await db.get<Uint8Array>('world:' + id);
      if (!b) continue;
      await e.load(id, b);
      for (let i = 0; i < q.nights; i++) {
        await db.put({ [`eve:${id}:${I.day + 1}`]: await e.save(id) });
        let R: NightResult | null = null;
        const r = await e.night(id, { frames: false }, m => {
          if (m.k === 'done') R = m.r;
        });
        if (!r || !R) return;
        absorb(this.S, I, R, this.now(), { from: `eve:${id}:${I.day + 1}`, still: q.away > 3 && i === q.nights - 1 ? q.away : undefined });
        if (i === q.nights - 1) I.last = dayKey(this.now());
        const old = (await db.keys(`eve:${id}:`)).map(x => +x.split(':')[2]);
        await db.put({
          ['world:' + id]: r.bytes,
          book: this.S,
          ...Object.fromEntries(db.thin(old, I.day).map(d => [`eve:${id}:${d}`, undefined])),
        });
      }
      await e.call('drop', { key: id });
      this.emit();
    }
    this.side?.end();
    this.side = null;
  }
  /* ---------- the player's hand ---------- */
  async setFollow(id: number) {
    if (this.view) {
      if (!id) {
        this.follow = 0;
        this.info = null;
        this.view.setHero(0, null);
        this.view.senses = [];
        this.emit();
        return;
      }
    }
    const i = await this.eng.info(this.key, id);
    if (!i) return;
    this.follow = id;
    this.info = i;
    this.view.setHero(id, i.genome);
    this.view.senses = this.showSenses ? i.senses : [];
    const s = this.sp(i.sp);
    if (s && !s.seen) {
      s.seen = true;
    } else if (!s) await this.refresh();
    this.sound.call(i.genome, 1);
    this.emit();
  }
  friend(id: number): Friend | undefined {
    return this.I.friends.find(f => f.id === id);
  }
  async befriend(name: string) {
    const i = this.info;
    if (!i) return null;
    const had = this.friend(i.id);
    if (had) {
      had.name = name;
      await this.saveBook();
      this.emit();
      return had;
    }
    await this.eng.input(this.key, { t: 0, k: 'house', id: i.id });
    const j = await this.eng.info(this.key, i.id);
    const f = befriend(this.I, { id: i.id, sp: i.sp, born: i.born, genome: toB64(i.genome) }, j?.house ?? i.house, name);
    if (j) this.info = j;
    await this.save();
    this.emit();
    return f;
  }
  async play(id: string, x?: number, y?: number) {
    const I = this.I;
    const input: Input = { t: 0, k: 'card', id, x, y };
    this.at = await this.eng.input(this.key, input);
    I.hand.done = id;
    I.hand.at = x !== undefined ? [x, y!] : undefined;
    I.played.push({ day: I.day, id, t: this.at.tick });
    const v = await this.eng.call('view', { key: this.key });
    this.view.setClimate(this.at.climate);
    let k = 0;
    const go = () => {
      this.view.setLand(v.l, 0.22, v.sea);
      if (++k < 14) setTimeout(go, 90);
      else {
        this.view.setLand(v.l, 1, v.sea);
      }
    };
    go();
    this.view.raining = id === 'rains';
    setTimeout(() => {
      this.view.raining = false;
    }, 14000);
    this.sound.card(CARD_BY_ID.get(id)!.family);
    await this.refresh();
    await this.save();
  }
  /* ---------- the lab bench ---------- */
  /** put a copy of any saved evening under the glass. Nothing that happens to it touches the real island. */
  async branch(bytes: Uint8Array, from: IslandState, opt: { salt?: number } = {}) {
    await this.save();
    this.busy = 'load';
    void this.setFollow(0);
    const B: IslandState = {
      ...newIsland(from.id, from.seed, this.now()),
      day: from.day,
      sp: structuredClone(from.sp),
      pop: from.pop.slice(),
      layers: from.layers,
    };
    this.at = await this.eng.load('bench', bytes);
    if (opt.salt) {
      this.at = await this.eng.call('copy', { from: 'bench', key: 'bench', salt: opt.salt });
    }
    const at = this.at!;
    this.bench = B;
    B.tick = at.tick;
    B.pop = B.pop.filter(p => p.g * GEN_TICKS <= at.tick);
    register(B, at.species, B.day, 4);
    this.lastFaces.clear();
    this.lastLight = -2;
    await this.look(true);
    this.busy = '';
    this.emit();
  }
  async leaveBench() {
    if (!this.bench) return;
    await this.setFollow(0);
    this.busy = 'load';
    this.bench = null;
    void this.eng.call('drop', { key: 'bench' });
    this.at = await this.eng.call<About>('about', { key: this.key });
    this.rec = this.at.rec;
    this.lastFaces.clear();
    await this.look(true);
    this.busy = '';
    this.emit();
    this.due();
  }
  /** run the bench world ahead; the caller shows the timelapse */
  async ahead(gens: number, show: (j: NightJob) => Promise<void>): Promise<NightResult | null> {
    const B = this.bench;
    if (!B) return null;
    this.busy = 'night';
    await this.setFollow(0);
    while (this.ticking) await new Promise(r => setTimeout(r, 30));
    const job = new NightJob(this, 1);
    let R: NightResult | null = null;
    const s = show(job);
    const r = await this.eng.night('bench', { gens, frames: true }, m => {
      if (m.k === 'done') R = m.r;
      else job.push(m);
    });
    job.end();
    if (r) {
      this.msGen = r.ms / gens;
      this.at = r.about;
      this.rec = r.about.rec;
    }
    const q = R as NightResult | null;
    if (q) {
      register(B, q.species, B.day, 8);
      B.tick = q.to;
      for (const c of q.recs)
        if (c.gen % 10 === 0 && (!B.pop.length || c.gen > B.pop[B.pop.length - 1].g))
          B.pop.push({
            g: c.gen,
            s: c.sp.filter(s => s.n >= 5).map(s => [s.id, s.n]),
            t: Math.round(c.temp * 100),
            v: c.grass + c.trees,
            r: Math.round(c.rain * 100),
            ...(c.ice ? { i: 1 as const } : {}),
          });
    }
    await s;
    this.lastLight = -2;
    this.busy = '';
    await this.look();
    this.emit();
    return q;
  }
  async tamper(input: Input) {
    this.at = await this.eng.input(this.key, input);
    this.view.setClimate(this.at.climate);
    await this.look();
    await this.refresh();
  }
  /** a saved evening: 'now' is the living world of an island, anything else is a key in the store */
  async bytes(from: string, island = this.S.here): Promise<Uint8Array> {
    if (from === 'now') {
      if (this.bench) return this.eng.save('bench');
      if (island === this.S.here) return this.eng.save(island);
      return (await db.get<Uint8Array>('world:' + island))!;
    }
    const b = await db.get<Uint8Array>(from);
    if (!b) throw new Error('That evening is no longer kept.');
    return b;
  }
  gen() {
    return Math.floor((this.f?.t ?? this.I?.tick ?? 0) / GEN_TICKS);
  }
  pop() {
    const c = new Map<number, number>();
    const f = this.f;
    if (f)
      for (let k = 0; k < f.n; k++) {
        const s = f.c[k * VF + V.sp];
        c.set(s, (c.get(s) ?? 0) + 1);
      }
    return [...c].sort((a, b) => b[1] - a[1]);
  }
  covered() {
    return openSheets() > 0;
  }
}
export const guessTier = () => {
  const m = (navigator as any).deviceMemory ?? 4,
    c = navigator.hardwareConcurrency ?? 4;
  return m >= 8 && c >= 8 ? 3 : m >= 4 && c >= 6 ? 2 : 1;
};
/** What a night sends to the timelapse while it is still being computed. */
type Msg = Exclude<import('../engine/night.ts').NightMsg, { k: 'done' }>;
export class NightJob {
  msgs: Msg[] = [];
  nights: number;
  index = 0;
  gens = 0;
  done = false;
  app: App;
  on: Listener | null = null;
  constructor(app: App, nights: number) {
    this.app = app;
    this.nights = nights;
  }
  push(m: Msg) {
    if (m.k === 'gen') {
      this.gens = this.index * 200 + m.g;
    }
    this.msgs.push(m);
    this.on?.();
  }
  end() {
    this.done = true;
    this.on?.();
  }
}
void G;
