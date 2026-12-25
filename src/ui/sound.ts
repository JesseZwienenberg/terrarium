// All sound is made here, from genes and weather. Nothing is recorded.
import { G, type ViewFrame } from '../contracts/index.ts';
import { Luck } from '../game/words.ts';
const SCALES: Record<string, number[]> = {
  firstholm: [0, 2, 4, 7, 9],
  emberreach: [0, 1, 5, 7, 8],
  palefold: [0, 2, 3, 7, 10],
  strands: [0, 2, 5, 7, 9],
  twinmere: [0, 3, 5, 7, 10],
};
export class Sound {
  c: AudioContext | null = null;
  private out!: GainNode;
  private fx!: GainNode;
  private music!: GainNode;
  private verb!: ConvolverNode;
  private wind!: GainNode;
  private windF!: BiquadFilterNode;
  private rain!: GainNode;
  private crick!: GainNode;
  private noise!: AudioBuffer;
  private root = 220;
  private scale = SCALES.firstholm;
  private r = new Luck(1);
  private last = 0;
  private next = 0;
  private quiet = false;
  vol = 0.7;
  mus = 0.35;
  private night = 0;
  private chirp = 0;
  /** browsers only allow sound after a touch */
  wake() {
    if (this.c) {
      if (this.c.state === 'suspended' && !this.quiet) void this.c.resume();
      return;
    }
    const C = (globalThis as any).AudioContext;
    if (!C) return;
    try {
      this.build(new C());
    } catch {
      this.c = null;
    }
  }
  private build(c: AudioContext) {
    this.c = c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    this.out = c.createGain();
    this.out.gain.value = this.vol;
    this.out.connect(comp).connect(c.destination);
    this.fx = c.createGain();
    this.fx.connect(this.out);
    this.music = c.createGain();
    this.music.gain.value = this.mus;
    this.music.connect(this.out);
    const len = c.sampleRate * 2.4,
      ir = c.createBuffer(2, len, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = ir.getChannelData(k);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4);
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    const vg = c.createGain();
    vg.gain.value = 0.32;
    this.verb.connect(vg).connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    {
      const d = this.noise.getChannelData(0);
      let b = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b = b * 0.985 + w * 0.07;
        d[i] = b * 1.6 + w * 0.12;
      }
    }
    const loop = (f: number, type: BiquadFilterType, q: number): [GainNode, BiquadFilterNode] => {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const fl = c.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(fl).connect(g).connect(this.fx);
      s.start(0, Math.random() * 3);
      return [g, fl];
    };
    [this.wind, this.windF] = loop(420, 'bandpass', 0.6);
    [this.rain] = loop(5200, 'highpass', 0.3);
    [this.crick] = loop(7400, 'bandpass', 14);
    this.next = c.currentTime + 4;
  }
  volume(v: number, m: number) {
    this.vol = v;
    this.mus = m;
    if (!this.c) return;
    this.out.gain.setTargetAtTime(v, this.c.currentTime, 0.1);
    this.music.gain.setTargetAtTime(m, this.c.currentTime, 0.1);
  }
  hush(q: boolean) {
    this.quiet = q;
    if (this.c) void (q ? this.c.suspend() : this.c.resume());
  }
  island(id: string, seed: number) {
    this.scale = SCALES[id] ?? SCALES.firstholm;
    this.root = 174.6 * Math.pow(2, (seed % 7) / 12);
  }
  private env(g: AudioParam, t: number, a: number, peak: number, d: number) {
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  private tone(f: number, t: number, d: number, v: number, type: OscillatorType = 'sine', to: AudioNode = this.fx, wet = 0.4) {
    const c = this.c!;
    const o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    this.env(g.gain, t, 0.008, v, d);
    o.connect(g).connect(to);
    if (wet) g.connect(this.verb);
    o.start(t);
    o.stop(t + d + 0.1);
    return o;
  }
  /** the voice of one animal: body size sets the pitch, other genes the shape */
  call(g: Uint8Array, near = 0, at = 0) {
    const c = this.c;
    if (!c || this.vol <= 0) return;
    const q = (k: number) => g[k] / 255,
      size = 0.68 + 1.12 * q(G.size),
      f0 = ((150 + 900 * Math.pow(q(G.callPitch), 1.4)) / Math.pow(size, 1.7)) * 1.5,
      n = 1 + Math.floor(q(G.callRhythm) * 5),
      gap = 0.07 + 0.16 * (1 - q(G.callRhythm)) * size,
      v = (0.02 + 0.05 * q(G.voice)) * (near ? 1.6 : 0.55),
      t0 = c.currentTime + at,
      bend = (q(G.neck) - 0.4) * 0.9,
      rough = q(G.jaws),
      pan = c.createStereoPanner();
    pan.pan.value = near ? 0 : Math.random() * 1.4 - 0.7;
    const form = c.createBiquadFilter();
    form.type = 'bandpass';
    form.frequency.value = 500 + (1800 * (1 - q(G.snout))) / size;
    form.Q.value = 0.8 + 3 * q(G.crest);
    form.connect(pan);
    pan.connect(this.fx);
    pan.connect(this.verb);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * gap,
        d = gap * (0.55 + 0.5 * q(G.care)),
        o = c.createOscillator(),
        a = c.createGain();
      o.type = rough > 0.6 ? 'sawtooth' : rough > 0.3 ? 'triangle' : 'sine';
      const f = f0 * (1 + 0.12 * (i % 2) * (q(G.sig0) - 0.3));
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, f * (1 + bend)), t + d);
      this.env(a.gain, t, 0.012, v, d);
      o.connect(a).connect(form);
      if (rough > 0.35 || q(G.fur) > 0.6) {
        const m = c.createOscillator(),
          mg = c.createGain();
        m.frequency.value = 22 + 60 * q(G.sig1);
        mg.gain.value = f * 0.12 * (rough + q(G.fur) * 0.4);
        m.connect(mg).connect(o.frequency);
        m.start(t);
        m.stop(t + d + 0.1);
      }
      o.start(t);
      o.stop(t + d + 0.1);
    }
  }
  /** once per tick: weather, night insects, a few of the calls that really happened, and now and then a note */
  scene(calls: { sp: number; g: Uint8Array | undefined; near: number }[], f: ViewFrame, night: number, id: string) {
    const c = this.c;
    if (!c || this.quiet) return;
    const t = c.currentTime;
    this.night = night;
    const w = 0.02 + 0.05 * Math.abs(f.season) + 0.05 * f.ice + 0.04 * f.ash;
    this.wind.gain.setTargetAtTime(w * (0.6 + 0.8 * Math.random()), t, 1.6);
    this.windF.frequency.setTargetAtTime(260 + 420 * Math.random() + 200 * f.ice, t, 2.2);
    this.rain.gain.setTargetAtTime(Math.max(0, f.rain - 0.55) * 0.045, t, 2);
    this.crick.gain.setTargetAtTime(
      night * Math.max(0, f.temp - 0.3) * (id === 'strands' ? 0.09 : 0.05) * (this.chirp++ % 3 ? 1 : 0.2),
      t,
      0.5,
    );
    const seen = new Set<number>();
    let k = 0;
    for (const q of calls.sort((a, b) => b.near - a.near)) {
      if (!q.g || (seen.has(q.sp) && !q.near) || k >= 4) continue;
      seen.add(q.sp);
      this.call(q.g, q.near, k * 0.55 + Math.random() * 0.4);
      k++;
    }
    if (t > this.next && this.mus > 0) {
      this.phrase();
      this.next = t + 9 + Math.random() * 16;
    }
  }
  private phrase() {
    const c = this.c!,
      n = 2 + this.r.int(4);
    let t = c.currentTime + 0.2,
      d = this.r.int(this.scale.length);
    for (let i = 0; i < n; i++) {
      d = Math.max(0, Math.min(9, d + this.r.int(5) - 2));
      const f = this.root * Math.pow(2, (this.scale[d % 5] + 12 * Math.floor(d / 5) + (this.night > 0.5 ? 0 : 12)) / 12),
        v = 0.05 * (0.6 + 0.6 * this.r.f());
      this.tone(f, t, 2.8, v, 'sine', this.music, 1);
      this.tone(f * 2.76, t, 0.9, v * 0.18, 'sine', this.music, 1);
      if (this.r.chance(0.3)) this.tone(f / 2, t, 4, v * 0.6, 'triangle', this.music, 1);
      t += [0.45, 0.9, 1.35][this.r.int(3)];
    }
  }
  private burst(f: number, q: number, t: number, d: number, v: number, type: BiquadFilterType = 'bandpass') {
    const c = this.c!,
      s = c.createBufferSource(),
      fl = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    this.env(g.gain, t, 0.005, v, d);
    s.connect(fl).connect(g).connect(this.fx);
    g.connect(this.verb);
    s.start(t, Math.random() * 2);
    s.stop(t + d + 0.1);
  }
  tap() {
    if (!this.c) return;
    this.burst(1900, 3, this.c.currentTime, 0.05, 0.12);
    this.tone(310, this.c.currentTime, 0.07, 0.05, 'sine', this.fx, 0);
  }
  glass() {
    if (!this.c) return;
    const t = this.c.currentTime;
    for (const [f, v] of [
      [1864, 0.07],
      [3120, 0.035],
      [4710, 0.02],
    ])
      this.tone(f, t, 1.5, v);
  }
  paper() {
    if (!this.c) return;
    const t = this.c.currentTime;
    for (let i = 0; i < 4; i++) this.burst(2600 + 900 * i, 0.7, t + i * 0.055, 0.09, 0.1);
  }
  stamp() {
    if (!this.c) return;
    const t = this.c.currentTime;
    this.burst(170, 1.2, t, 0.16, 0.7);
    this.burst(1300, 1, t, 0.04, 0.14);
  }
  bell(n = 1) {
    if (!this.c) return;
    const t = this.c.currentTime;
    for (let i = 0; i < n; i++)
      for (const [m, v] of [
        [1, 0.09],
        [2.01, 0.045],
        [2.99, 0.03],
        [4.2, 0.014],
      ])
        this.tone(this.root * 2 * m, t + i * 0.5, 3.2 / m, v);
  }
  toll() {
    if (!this.c) return;
    const t = this.c.currentTime;
    for (const [m, v] of [
      [0.5, 0.12],
      [1.01, 0.06],
      [1.19, 0.05],
      [2.02, 0.02],
    ])
      this.tone(this.root * m, t, 6 / Math.sqrt(m), v);
  }
  rumble(d = 3) {
    if (!this.c) return;
    this.burst(70, 0.9, this.c.currentTime, d, 1.1, 'lowpass');
  }
  dig() {
    if (!this.c) return;
    const t = this.c.currentTime;
    for (let i = 0; i < 3; i++) this.burst(700 + 300 * Math.random(), 1.4, t + i * 0.13, 0.09, 0.35);
  }
  card(fam: string) {
    if (!this.c) return;
    const t = this.c.currentTime;
    this.stamp();
    if (fam === 'land') this.rumble(4);
    else if (fam === 'water') for (let i = 0; i < 9; i++) this.tone(700 + 900 * Math.random(), t + 0.3 + i * 0.11, 0.12, 0.03);
    else if (fam === 'climate') this.burst(500, 0.5, t + 0.2, 3, 0.35);
    else if (fam === 'plants') for (let i = 0; i < 6; i++) this.burst(3000 + 1500 * Math.random(), 1, t + 0.3 + i * 0.16, 0.12, 0.1);
    else if (fam === 'disease') this.tone(this.root * 1.06, t + 0.3, 2.4, 0.05, 'triangle');
    else if (fam === 'strange') {
      this.tone(this.root * 1.5, t + 0.2, 3, 0.05);
      this.tone(this.root * 1.515, t + 0.2, 3, 0.05);
    } else this.bell();
  }
}
