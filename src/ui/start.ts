// Puts the pieces together: the first evening, every morning, and what the dock opens.
import type { Morning } from '../game/core.ts';
import type { Theory } from '../game/types.ts';
import { islandById, ISLANDS } from '../sim/islands.ts';
import { App, type NightJob } from './app.ts';
import { bookSheet } from './book.ts';
import { closeAll, open, onSheets, toast, $ } from './dom.ts';
import { caption, Coach, emptyDome, farewell } from './first.ts';
import { digSheet } from './fossil.ts';
import { Hud } from './hud.ts';
import { islandsSheet } from './islands.ts';
import { Lab } from './lab.ts';
import { lapse } from './lapse.ts';
import { Lens } from './lens.ts';
import { paperSheet } from './paper.ts';
import { settingsSheet } from './settings.ts';
import { todaySheet } from './today.ts';

export class Bones {
  a = new App();
  hud!: Hud;
  lab!: Lab;
  coach!: Coach;
  async start() {
    const a = this.a;
    (window as any).terrarium = a;
    const had = await a.start($('c') as HTMLCanvasElement);
    document.documentElement.classList.toggle('big', a.S.settings.big);
    this.lab = new Lab(a);
    const test = (t: Theory) => this.lab.design(t.exp);
    this.hud = new Hud(a, {
      paper: () => paperSheet(a, a.S.islands[a.S.here]?.papers.at(-1), { test }),
      today: () => (a.bench ? toast('Put the lab copy away first.') : todaySheet(a, this.hud)),
      lab: () => this.lab.home(),
      book: () => bookSheet(a, this.lab, { test }),
      islands: () => islandsSheet(a),
      settings: () => settingsSheet(a),
    });
    this.hud.lens = new Lens(a);
    this.hud.onCut = () => digSheet(a);
    this.coach = new Coach();
    a.unpack = id => void this.found(id);
    a.listeners.night = (p, job) => void this.morning(p, job, test);
    a.listeners.extinct = (e, s) => {
      if (!a.covered() && !a.bench) farewell(a, e, s);
    };
    a.subs.add(() => this.next());
    onSheets.push(n => {
      document.body.classList.toggle('covered', n > 0);
      a.paused = n > 0 && !document.querySelector('.sheet.small.in');
      this.next();
    });
    addEventListener(
      'pointerdown',
      () => {
        a.sound.wake();
        a.sound.volume(a.S.settings.sound, a.S.settings.music);
      },
      { once: true },
    );
    $('boot').classList.add('off');
    setTimeout(() => $('boot').remove(), 1200);
    if (!had || !Object.keys(a.S.islands).length) await this.found('firstholm');
    else {
      try {
        await a.enter(a.S.here);
      } catch (e) {
        await this.rescue(e as Error);
      }
      // closed before the first night: it is still to come
      if (a.I.day === 0) {
        a.S.intro = Math.max(1, a.S.intro);
        await this.firstNight();
      }
    }
  }
  /** a damaged world: go back to the latest evening that can still be read */
  async rescue(e: Error) {
    const a = this.a,
      db = await import('./db.ts'),
      k = a.S.here,
      eves = (await db.keys(`eve:${k}:`)).map(x => +x.split(':')[2]).sort((x, y) => y - x);
    console.warn(e);
    for (const n of eves) {
      const b = await db.get<Uint8Array>(`eve:${k}:${n}`);
      if (!b) continue;
      try {
        await a.eng.load('probe', b);
        await a.eng.call('drop', { key: 'probe' });
      } catch {
        continue;
      }
      const I = a.S.islands[k];
      await db.put({ ['world:' + k]: b, ['part:' + k]: undefined });
      a.busy = 'load';
      void I;
      await a.enter(k);
      toast('The last save was damaged, so the island was restored from an earlier evening.', 7000);
      return;
    }
    toast('This island could not be read. You can open a saved copy in Settings.', 9000);
    a.busy = '';
  }
  /** a new island: bare soil, one touch, and the first animals come out */
  async found(id: string) {
    const a = this.a,
      first = !Object.keys(a.S.islands).length,
      q = new URLSearchParams(location.search),
      seed = q.has('seed') ? +q.get('seed')! : crypto.getRandomValues(new Uint32Array(1))[0] >>> 4;
    if (first) a.S.intro = 0;
    document.body.classList.add('bare');
    await a.found(id, seed);
    a.busy = 'load';
    const L = a.land!,
      F = a.f!,
      bare = { ...L, grass: new Uint8Array(L.grass.length), trees: new Uint8Array(L.trees.length) };
    a.view.actors.clear();
    a.view.setLand(bare, 1, 0);
    a.view.setFrame({ ...F, n: 0, c: new Float32Array(0) }, 500);
    const night0 = a.S.settings.light;
    if (first) a.S.settings.light = 'day';
    await emptyDome(first, islandById(id).name);
    a.sound.wake();
    a.sound.volume(a.S.settings.sound, a.S.settings.music);
    a.sound.glass();
    let k = 0;
    const steps = a.reduced ? 1 : 26;
    await new Promise<void>(ok => {
      const go = () => {
        a.view.setLand(
          { ...L, grass: L.grass.map(v => v * Math.min(1, (k + 1) / steps)), trees: L.trees.map(v => v * Math.min(1, (k + 1) / steps)) },
          1,
          0,
        );
        if (++k < steps) setTimeout(go, 110);
        else ok();
      };
      go();
    });
    a.view.setFrame(F, 800);
    a.sound.bell(2);
    a.S.settings.light = night0;
    a.busy = '';
    document.body.classList.remove('bare');
    a.S.intro = Math.max(1, a.S.intro);
    await a.save();
    a.emit();
    await caption(`${F.n} animals of four kinds, simple and hungry.`, 4600);
    await caption('They will eat, wander, and find each other. You never steer them.', 4600);
    if (first || a.I.day === 0) await this.firstNight();
  }
  async firstNight() {
    const a = this.a;
    while (a.busy) await new Promise(r => setTimeout(r, 50));
    void caption('Now let two hundred generations go by.', 3800);
    await a.night(1, 1, true).catch(e => toast((e as Error).message));
  }
  /** the night plays, the paper lands on the mat, then today's card */
  async morning(p: Promise<Morning[]>, job: NightJob, test: (t: Theory) => void) {
    const a = this.a;
    closeAll();
    this.coach.say('', null);
    let ok = true;
    const quiet = p.catch(() => {
      ok = false;
    });
    await lapse(a, job, job.nights > 1 ? 56 : 46);
    await quiet;
    if (!ok) {
      a.busy = '';
      a.emit();
      return;
    }
    const m = await p;
    await a.look();
    a.busy = '';
    if (a.S.intro === 1) {
      a.S.intro = 2;
      await a.saveBook();
    }
    a.emit();
    if (!m.length) return;
    for (const x of m)
      for (const o of x.orders)
        toast(
          `Commission fulfilled: “${o.name}”. ${o.gives.island ? `The Society lends you ${ISLANDS.find(i => i.id === o.gives.island)?.name}.` : ''}`,
          6000,
        );
    await new Promise(r => setTimeout(r, 900));
    if (open()) return;
    paperSheet(a, m[m.length - 1].paper, {
      test,
      done: () => {
        if (a.S.intro > 3)
          setTimeout(() => {
            if (!open() && !a.busy) todaySheet(a, this.hud);
          }, 420);
        else this.next();
      },
    });
  }
  /** one idea at a time */
  next() {
    const a = this.a,
      S = a.S,
      c = this.coach;
    if (!c || a.busy || !S?.islands[S.here] || a.bench || open()) {
      if (open() || a.busy) c?.say('', null);
      return;
    }
    if (a.follow && S.intro !== 2) {
      c.say('', null);
      return;
    }
    const I = a.I;
    if (S.intro === 2 && I.friends.length) {
      S.intro = 3;
      void a.saveBook();
    }
    if (S.intro === 3 && I.hand.done !== undefined) {
      S.intro = 4;
      void a.saveBook();
    }
    if (S.intro === 4 && I.bets.some(b => b.p !== undefined)) {
      S.intro = 5;
      void a.saveBook();
    }
    if (S.intro === 5 && S.seenHelp.includes('guided')) {
      S.intro = 6;
      void a.saveBook();
    }
    if (S.intro === 2) {
      if (!I.papers.at(-1)?.read) return;
      if (a.follow) c.say('name', 'Give it a name. Its family will carry on without it, and the Courier will tell you how they fare.');
      else c.say('follow', 'Tap an animal to follow it.');
    } else if (S.intro === 3 && !a.follow)
      c.say('card', 'You cannot steer an animal, but you can change its world. One card a day.', {
        t: 'See the cards',
        f: () => todaySheet(a, this.hud),
      });
    else if (S.intro === 4 && !a.follow)
      c.say('bet', 'What will it lead to? Say how sure you are.', { t: 'Predict', f: () => todaySheet(a, this.hud) });
    else if (S.intro === 5 && !a.follow && !S.seenHelp.includes('labhint'))
      c.say('lab', 'Want to know why, not only what? The lab is open.', {
        t: 'To the lab',
        f: () => {
          S.seenHelp.push('labhint');
          this.lab.home();
        },
      });
    else if (S.intro >= 5 && S.seenHelp.includes('guided') && !S.seenHelp.includes('old') && !S.seenHelp.includes('oldhint') && !a.follow) {
      c.say('old', 'There is an old dome in the lab, more than five thousand generations deep.', {
        t: 'Look',
        f: () => {
          S.seenHelp.push('oldhint');
          void this.lab.old();
        },
      });
    } else if (S.intro >= 5) c.say('', null);
  }
}
