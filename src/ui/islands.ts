// The shelf with five domes. At most two islands are awake; the others rest and lose nothing.
import { dayKey, newIsland } from '../game/core.ts';
import { ORDERS } from '../game/orders.ts';
import { ISLANDS } from '../sim/islands.ts';
import type { App } from './app.ts';
import { ask, btn, closeAll, d, h, refill, sheet, svg, toast } from './dom.ts';
import { draw } from './portrait.ts';
import { I as ICON } from './icons.ts';
import { bands } from './charts.ts';
import { speciesHue } from './tint.ts';

export function islandsSheet(a: App) {
  if (a.bench) {
    toast('Put the lab copy away first.');
    return;
  }
  const S = a.S,
    s = sheet('shelf', 'The shelf', () => null),
    awake = () => Object.values(S.islands).filter(i => i.awake);
  const re = () =>
    refill(s, [
      h(
        'p',
        { class: 'dim' },
        'Two islands can be awake at a time. The others rest under a cloth. Nothing happens to them, and nothing is lost.',
      ),
      ISLANDS.map(q => {
        const I = S.islands[q.id],
          open = S.opened.includes(q.id),
          here = S.here === q.id,
          need = ORDERS.find(o => o.gives.island === q.id),
          top = I?.sp.filter(x => x.gone === undefined).sort((x, y) => (y.days.at(-1)?.[1] ?? 0) - (x.days.at(-1)?.[1] ?? 0))[0];
        const climate = `oklch(0.62 0.09 ${Math.round(250 - 205 * q.temp)})`;
        return h(
          'article',
          { class: 'isle' + (here ? ' here' : '') + (open ? '' : ' locked') + (I && !I.awake ? ' rest' : '') },
          d(
            'isle-dome',
            { style: { '--c': climate, '--w': q.rain } },
            top ? draw(top.genome, 150, 120, 'photo') : open ? null : svg(ICON.lock),
          ),
          d(
            'isle-txt',
            null,
            h('h3', null, q.name),
            h('p', null, open ? q.blurb : `Lent out for the commission “${need?.name ?? ''}”.`),
            I
              ? h(
                  'p',
                  { class: 'dim' },
                  `Day ${Math.max(1, I.day)}, ${I.sp.filter(x => x.gone === undefined).length} species alive. ${here ? 'Under the glass now.' : I.awake ? 'Awake.' : 'Resting.'}`,
                )
              : null,
            open
              ? d(
                  'row wrap',
                  null,
                  !I
                    ? btn(
                        'Unpack it',
                        async () => {
                          if (awake().length >= 2) {
                            toast('Two islands are awake. Let one rest first.');
                            return;
                          }
                          closeAll();
                          await a.save();
                          a.unpack(q.id);
                        },
                        'main slim',
                      )
                    : null,
                  I && !here && I.awake
                    ? btn(
                        'Put it under the glass',
                        async () => {
                          closeAll();
                          await a.enter(q.id);
                        },
                        'main slim',
                      )
                    : null,
                  I && !I.awake
                    ? btn(
                        'Wake it',
                        async () => {
                          if (awake().length >= 2) {
                            toast('Two islands are awake. Let one rest first.');
                            return;
                          }
                          I.awake = true;
                          I.last = dayKey(a.now());
                          await a.saveBook();
                          re();
                        },
                        'main slim',
                      )
                    : null,
                  I && I.awake && !here
                    ? btn(
                        'Let it rest',
                        async () => {
                          I.awake = false;
                          await a.saveBook();
                          re();
                        },
                        'quiet slim',
                      )
                    : null,
                )
              : null,
          ),
        );
      }),
      a.I.pop.length > 4
        ? [
            h('h2', null, 'This island so far'),
            d(
              'card-paper',
              null,
              bands(
                a.I.pop.slice(-120),
                id => {
                  const s = a.sp(id);
                  return s ? speciesHue(s.genome, 0.6) : '#998';
                },
                { label: 'Numbers of every species over time' },
              ),
              h('p', { class: 'axis' }, 'Every band is a species, as thick as it is numerous'),
            ),
          ]
        : null,
    ]);
  re();
  void ask;
  void newIsland;
}
