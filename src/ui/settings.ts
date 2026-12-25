// Quiet page with everything that is not the island.
import { dayKey, migrate } from '../game/core.ts';
import { fromB64, toB64 } from '../sim/math.ts';
import { gunzip, gzip } from '../sim/save.ts';
import type { App } from './app.ts';
import { ask, btn, closeAll, d, h, refill, sheet, toast } from './dom.ts';
import * as db from './db.ts';
import * as sky from './weather.ts';

/** one file with the book and every living world, plus last evening as a fallback */
export async function exportAll(a: App): Promise<Blob> {
  await a.leaveBench();
  await a.save();
  const worlds: Record<string, string> = {};
  for (const [id, I] of Object.entries(a.S.islands))
    for (const k of ['world:' + id, `eve:${id}:${I.day}`]) {
      const b = await db.get<Uint8Array>(k);
      if (b) worlds[k] = toB64(b);
    }
  return new Blob(
    [(await gzip(new TextEncoder().encode(JSON.stringify({ app: 'terrarium', v: 1, book: a.S, worlds })))) as Uint8Array<ArrayBuffer>],
    { type: 'application/gzip' },
  );
}
export async function importAll(f: Blob): Promise<void> {
  let j: any;
  try {
    j = JSON.parse(new TextDecoder().decode(await gunzip(new Uint8Array(await f.arrayBuffer()))));
  } catch {
    throw new Error('This is not a Terrarium file.');
  }
  if (j?.app !== 'terrarium' || !j.book || !j.worlds) throw new Error('This is not a Terrarium file.');
  const book = migrate(j.book),
    put: Record<string, unknown> = { book };
  for (const id of Object.keys(book.islands)) if (!j.worlds['world:' + id]) throw new Error('This file is missing one of its worlds.');
  for (const [k, v] of Object.entries<string>(j.worlds)) if (/^(world|eve):/.test(k)) put[k] = fromB64(v);
  await db.wipe();
  await db.put(put);
}
export function settingsSheet(a: App) {
  const S = a.S.settings,
    s = sheet('settings', 'Settings', () => null),
    save = () => {
      void a.saveBook();
    };
  let used = 0;
  void db.used().then(n => {
    used = n;
    re();
  });
  const slide = (l: string, k: 'sound' | 'music') => {
      const r = h('input', {
        type: 'range',
        min: '0',
        max: '100',
        value: String(Math.round(S[k] * 100)),
        'aria-label': l,
      }) as HTMLInputElement;
      r.addEventListener('input', () => {
        S[k] = +r.value / 100;
        a.sound.wake();
        a.sound.volume(S.sound, S.music);
      });
      r.addEventListener('change', save);
      return d('opt', null, h('span', null, l), r);
    },
    pick = <T extends string | number>(l: string, v: T, o: [T, string][], f: (v: T) => void) =>
      d(
        'opt col',
        null,
        h('span', null, l),
        d(
          'steps',
          { role: 'group', 'aria-label': l },
          o.map(([k, t]) =>
            h(
              'button',
              {
                type: 'button',
                class: 'step' + (k === v ? ' on' : ''),
                'aria-pressed': String(k === v),
                onclick: () => {
                  f(k);
                  save();
                  re();
                },
              },
              t,
            ),
          ),
        ),
      );
  const re = () => {
    const p = sky.place();
    refill(s, [
      slide('Animals, wind and wood', 'sound'),
      slide('Music', 'music'),
      pick(
        'Light on the dome',
        S.light,
        [
          ['local', 'As outside'],
          ['day', 'Day'],
          ['night', 'Night'],
        ],
        v => {
          S.light = v;
        },
      ),
      pick(
        'Movement',
        S.reduced ? 1 : 0,
        [
          [0, 'Normal'],
          [1, 'Reduced'],
        ],
        v => {
          S.reduced = !!v;
          a.view.reduced = a.reduced;
        },
      ),
      pick(
        'Letters',
        S.big ? 1 : 0,
        [
          [0, 'Normal'],
          [1, 'Larger'],
        ],
        v => {
          S.big = !!v;
          document.documentElement.classList.toggle('big', S.big);
        },
      ),
      pick(
        'Picture',
        S.tier,
        [
          [-1, 'By itself'],
          [0, 'Light'],
          [1, 'Fair'],
          [2, 'Fine'],
          [3, 'Finest'],
        ],
        v => {
          S.tier = v;
          if (v >= 0) a.view.setTier(v);
        },
      ),
      h('h2', null, 'Real weather'),
      h(
        'p',
        { class: 'dim' },
        'If you like, the weather where you live touches the island at night, a little exaggerated. The place stays on this phone. Only its rounded coordinates go to Open-Meteo, a free weather service.',
      ),
      p
        ? d(
            'row between',
            null,
            h('p', null, `Using ${p.name === 'here' ? 'the place where you are' : p.name}. ${sky.lastSky() ?? ''}`),
            btn(
              'Stop',
              () => {
                sky.setPlace(null);
                S.weather = false;
                save();
                re();
              },
              'quiet slim',
            ),
          )
        : wx(),
      h('h2', null, 'Your world as a file'),
      h(
        'p',
        { class: 'dim' },
        `Everything lives on this phone${used ? `, ${(used / 1e6).toFixed(0)} MB so far` : ''}. A file keeps it safe if the phone is lost.`,
      ),
      d(
        'row wrap',
        null,
        btn(
          'Save a copy',
          async () => {
            try {
              const b = await exportAll(a),
                n = `terrarium-${dayKey(a.now())}.terrarium`,
                f = new File([b], n, { type: 'application/gzip' });
              a.S.exported = dayKey(a.now());
              save();
              if ((navigator as any).canShare?.({ files: [f] }) && matchMedia('(pointer: coarse)').matches) {
                try {
                  await navigator.share({ files: [f], title: 'Terrarium' });
                  return;
                } catch (e) {
                  if ((e as Error).name === 'AbortError') return;
                }
              }
              const u = URL.createObjectURL(b),
                l = h('a', { href: u, download: n });
              document.body.append(l);
              l.click();
              l.remove();
              setTimeout(() => URL.revokeObjectURL(u), 9000);
              toast('Saved.');
            } catch (e) {
              toast((e as Error).message);
            }
          },
          'main slim',
        ),
        btn(
          'Open a copy',
          () => {
            const i = h('input', { type: 'file', accept: '.terrarium,application/gzip,application/octet-stream' }) as HTMLInputElement;
            i.onchange = async () => {
              const f = i.files?.[0];
              if (!f) return;
              if (!(await ask('Replace this world?', 'The islands on this phone make way for those in the file.', 'Replace'))) return;
              try {
                a.stopped = true;
                await importAll(f);
                location.reload();
              } catch (e) {
                a.stopped = false;
                toast((e as Error).message, 5000);
              }
            };
            i.click();
          },
          'quiet slim',
        ),
      ),
      h('h2', null, 'Good to know'),
      h(
        'p',
        { class: 'dim' },
        'Life cannot end here. When almost everything is dead, dormant eggs deep in the soil hatch, laid by animals of long ago. It is the only safety net in the game, and the Courier will say so when it happens.',
      ),
      h(
        'p',
        { class: 'dim' },
        'One night is 200 generations. It is computed on this phone when you open the game after six in the morning. Stay away longer, and at most three nights pass.',
      ),
      a.I?.nightMs ? h('p', { class: 'dim' }, `Last night took this phone ${(a.I.nightMs / 1000).toFixed(0)} seconds.`) : null,
      btn(
        'Start all over',
        async () => {
          if (
            !(await ask(
              'Empty the shelf?',
              'All islands, laws, friends and newspapers on this phone will be gone for good.',
              'Empty it',
              'Keep everything',
              'danger',
            ))
          )
            return;
          a.stopped = true;
          await db.wipe();
          location.reload();
        },
        'quiet slim',
      ),
      h('p', { class: 'dim small' }, 'Terrarium. No accounts, no adverts, no tracking.'),
    ]);
  };
  const wx = () => {
    const inp = h('input', {
        type: 'search',
        class: 'field',
        placeholder: 'Name of a town',
        'aria-label': 'Name of a town',
      }) as HTMLInputElement,
      out = d('list');
    const use = (p: sky.Place) => {
      sky.setPlace(p);
      S.weather = true;
      save();
      re();
    };
    return [
      d(
        'row',
        null,
        inp,
        btn(
          'Find',
          async () => {
            if (!inp.value.trim()) return;
            try {
              const r = await sky.find(inp.value.trim());
              out.replaceChildren(
                ...r.map(p => h('button', { class: 'row-b', type: 'button', onclick: () => use(p) }, h('b', null, p.name))),
              );
              if (!r.length) toast('No such place found.');
            } catch {
              toast('The weather service does not answer. Are you offline?');
            }
          },
          'slim',
        ),
      ),
      out,
      btn(
        'Use where I am',
        async () => {
          try {
            use(await sky.locate());
          } catch (e) {
            toast((e as Error).message);
          }
        },
        'quiet slim',
      ),
    ];
  };
  re();
  void closeAll;
}
