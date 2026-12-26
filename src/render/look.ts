// Development page: one world, one moment. ?seed&island&gens&n=0..1&follow&yaw&pit&zoom&over&tier&rain
import { newWorld } from '../sim/start.ts';
import { fromB64 } from '../sim/math.ts';
import { GEN_TICKS, G, NG } from '../contracts/index.ts';
import { View } from './view.ts';
const Q = new URLSearchParams(location.search),
  q = (k: string, d: number) => +(Q.get(k) ?? d),
  w = newWorld(q('seed', 3), Q.get('island') ?? 'firstholm');
w.run(Math.round(q('gens', 1) * GEN_TICKS));
const v = new View(document.getElementById('c') as HTMLCanvasElement, q('tier', 3), true);
v.setClimate(w.t0);
v.reset(w.land(), w.sea ?? 0);
const push = () => {
  for (const s of w.species) if (s.n > 0 && s.genome) v.setGenome(s.id, fromB64(s.genome));
  v.setFrame(w.frame(), 800);
};
v.autoTurn = false;
push();
if (Q.has('follow')) {
  const s = [...w.species].filter(s => s.n > 0).sort((a, b) => b.n - a.n)[q('follow', 0)],
    F = w.frame();
  let id = 0,
    bs = 0;
  for (let k = 0; k < F.n; k++)
    if (F.c[k * 22 + 5] === s.id && F.c[k * 22 + 6] > bs) {
      bs = F.c[k * 22 + 6];
      id = F.c[k * 22];
    }
  const I = w.info(id)!;
  v.setHero(id, I.genome);
  console.log('follow', id, [...I.genome.slice(0, NG)].join());
}
v.ty = q('yaw', v.ty);
v.tp = q('pit', v.tp);
v.tz = q('zoom', v.tz);
v.U.uOver.value = q('over', 0);
v.raining = Q.has('rain');
v.setNight(q('n', 0));
v.stage.plaque(`Firstholm · day ${(q('gens', 1) / 200) | 0}`);
for (let i = 0; i < 60; i++) {
  v.time += 0.05;
  (v as any).step(0.05);
  if (i % 16 === 15) {
    w.step();
    push();
  }
}
if (v.raining) v.U.uRain.value = 1;
v.frame(0.03, true);
v.frame(0.03, true);
(window as any).ready = 1;
(window as any).v = v;
void G;
