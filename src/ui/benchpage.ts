// ?bench: how long does a night take on this phone, and how fast does the dome draw?
import { Engine } from '../engine/client.ts';
import { btn, d, h, $ } from './dom.ts';
import type { NightMsg } from '../engine/night.ts';
export async function bench() {
  $('boot').remove();
  document.body.classList.add('benchpage');
  const out = d('prose'),
    say = (t: string) => out.append(h('p', null, t)),
    run = btn(
      'Start',
      async () => {
        run.disabled = true;
        out.replaceChildren();
        const e = new Engine();
        say(`${navigator.hardwareConcurrency ?? '?'} cores reported.`);
        await e.create('b', 5, 'firstholm');
        const t0 = performance.now();
        let last = 0,
          pop = 0;
        const line = h('p', null, 'Computing 40 generations…');
        out.append(line);
        await e.night('b', { gens: 40, frames: true }, (m: NightMsg) => {
          if (m.k === 'gen') {
            last = m.g;
            pop = m.rec.pop;
            line.textContent = `Generation ${last} of 40, ${pop} animals, ${((performance.now() - t0) / last).toFixed(0)} ms each.`;
          }
        });
        const per = (performance.now() - t0) / 40;
        say(`One night of 200 generations takes about ${(per * 0.2).toFixed(0)} seconds here. The goal is under 45.`);
        const h1 = await e.call<string>('hash', { key: 'b' });
        say(`Fingerprint of this world: ${h1}. It should be the same on every device.`);
        e.end();
        say('Now the picture, ten seconds.');
        const { App } = await import('./app.ts');
        void App;
        const c = $('c') as HTMLCanvasElement,
          { View } = await import('../render/view.ts'),
          { newWorld } = await import('../sim/start.ts');
        const w = newWorld(5, 'firstholm');
        w.run(300);
        const { guessTier } = await import('./app.ts');
        for (const tier of [guessTier()]) {
          const v = new View(c, tier);
          for (const s of w.species) if (s.n > 0) v.setGenome(s.id, w.genome.slice(0, 576));
          v.setClimate(w.t0);
          v.reset(w.land(), 0);
          v.setFrame(w.frame(), 3000);
          let n = 0,
            p = performance.now();
          const t1 = p;
          await new Promise<void>(ok => {
            const f = (t: number) => {
              v.frame(Math.min(0.05, (t - p) / 1000));
              p = t;
              n++;
              if (t - t1 > 10000) ok();
              else requestAnimationFrame(f);
            };
            requestAnimationFrame(f);
          });
          say(`Quality step ${tier} of 3: ${((n / (performance.now() - t1)) * 1000).toFixed(0)} pictures a second with ${w.n} animals.`);
        }
        run.disabled = false;
      },
      'main',
    );
  document.body.append(
    d(
      'benchbox',
      null,
      h('h1', null, 'How fast is this phone?'),
      h('p', null, 'This takes about half a minute and touches nothing in your game.'),
      run,
      out,
      h('p', null, h('a', { href: './' }, 'Back to the dome')),
    ),
  );
}
