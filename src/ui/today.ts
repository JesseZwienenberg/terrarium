// One intervention out of three cards, and three predictions. Yesterday's predictions are settled first.
import { CARD_BY_ID, type Card } from '../sim/cards.ts';
import { scores } from '../game/bets.ts';
import type { Bet } from '../game/types.ts';
import type { App } from './app.ts';
import type { Hud } from './hud.ts';
import { btn, closeAll, d, h, refill, sheet, svg, toast, type Kid } from './dom.ts';
import { ART } from './icons.ts';

const FAM: Record<string, string> = {
  climate: 'Climate',
  water: 'Water',
  land: 'Land',
  plants: 'Plants',
  disease: 'Disease',
  arrivals: 'Arrivals',
  light: 'Light',
  strange: 'Strange',
};
export const cardFace = (c: Card, small = false) =>
  d(
    'cardf ' + c.family + (small ? ' mini' : ''),
    null,
    d('fam', null, FAM[c.family]),
    svg(ART[c.id] ?? '', '0 0 120 84', 'lino'),
    h('h3', null, c.name),
    small ? null : h('p', null, c.text),
    small ? null : d('dur', null, c.gens ? `${c.gens} generations` : /for good|It stays/.test(c.text) ? 'For good' : 'At once'),
  );
const pct = (p: number) => Math.round(p * 100) + '%';
export function todaySheet(a: App, hud: Hud) {
  const I = a.I;
  if (!I.day) {
    toast('Your first card comes after the first night.');
    return;
  }
  let sel = -1;
  const s = sheet('today', 'Today', () => null),
    draw = () => {
      const y = I.bets.filter(b => b.day === I.day - 1),
        open = I.bets.filter(b => b.day === I.day),
        out: Kid[] = [];
      if (y.length && y.some(b => b.p !== undefined)) {
        const sc = scores(I.bets);
        out.push(
          h('h2', null, 'Yesterday you said'),
          d(
            'bets',
            null,
            y.map(b => settled(b)),
          ),
          h(
            'p',
            { class: 'dim' },
            sc.n >= 6
              ? `Over ${sc.n} predictions your average error is ${sc.you.toFixed(3)}. The naive forecaster: ${sc.naive.toFixed(3)}. ${sc.you < sc.naive ? 'You are ahead.' : 'Lower is better; it is ahead.'}`
              : 'After six predictions you can compare yourself with a naive forecaster.',
          ),
          btn('How good are my predictions?', () => calibration(a), 'quiet'),
        );
      }
      out.push(
        h('h2', null, I.hand.done === undefined ? 'One card, if you like' : I.hand.done === 'none' ? 'You left it alone' : 'Played today'),
      );
      if (I.hand.done === undefined) {
        out.push(
          h(
            'p',
            { class: 'dim' },
            'The card tells you what will happen to the island. What the animals make of it is up to them. It cannot be undone.',
          ),
          d(
            'cards',
            { role: 'list' },
            I.hand.ids.map((id, i) => {
              const c = CARD_BY_ID.get(id)!;
              return h(
                'button',
                {
                  class: 'cardb' + (sel === i ? ' sel' : ''),
                  type: 'button',
                  'aria-pressed': String(sel === i),
                  onclick: () => {
                    sel = sel === i ? -1 : i;
                    a.sound.tap();
                    re();
                  },
                },
                cardFace(c),
              );
            }),
          ),
          d(
            'row between',
            null,
            btn(
              'Leave it alone',
              async () => {
                I.hand.done = 'none';
                await a.saveBook();
                a.emit();
                re();
              },
              'quiet',
            ),
            btn(
              sel < 0 ? 'Choose a card' : `Play “${CARD_BY_ID.get(I.hand.ids[sel])!.name}”`,
              () => play(CARD_BY_ID.get(I.hand.ids[sel])!),
              'main',
              { disabled: sel < 0 },
            ),
          ),
        );
      } else if (I.hand.done !== 'none') out.push(d('played', null, cardFace(CARD_BY_ID.get(I.hand.done)!)));
      if (open.length)
        out.push(
          h('h2', null, 'What will tomorrow bring?'),
          h('p', { class: 'dim' }, 'Slide to how likely you think it is. Being honestly unsure costs less than being surely wrong.'),
          d(
            'bets',
            null,
            open.map(b => betRow(b)),
          ),
        );
      return out;
    };
  const re = () => refill(s, draw());
  const settled = (b: Bet) =>
    d(
      'bet done' + (b.hit ? ' yes' : ' no'),
      null,
      h('p', null, b.text),
      d('verdict', null, h('b', null, b.hit ? '✓ It came true.' : '✗ It did not.'), h('span', null, b.note ?? '')),
      b.p !== undefined
        ? d(
            'scale',
            { 'aria-label': `You said ${pct(b.p)}` },
            h('i', { style: { '--p': b.p } }),
            h('span', null, `You: ${pct(b.p)}, forecaster: ${pct(b.naive)}`),
          )
        : h('span', { class: 'dim' }, 'You gave no answer.'),
    );
  const word = (p: number) =>
    p < 0.05
      ? 'surely not'
      : p < 0.2
        ? 'very unlikely'
        : p < 0.4
          ? 'unlikely'
          : p < 0.6
            ? 'could go either way'
            : p < 0.8
              ? 'likely'
              : p < 0.95
                ? 'very likely'
                : 'as good as certain';
  const betRow = (b: Bet) => {
    const lab = h('output', null, b.p === undefined ? 'slide to answer' : `${pct(b.p)}, ${word(b.p)}`),
      r = h('input', {
        type: 'range',
        min: '1',
        max: '99',
        value: String(Math.round((b.p ?? 0.5) * 100)),
        class: 'prob' + (b.p === undefined ? ' unset' : ''),
        'aria-label': b.text,
      }) as HTMLInputElement;
    const set = () => {
      b.p = +r.value / 100;
      r.classList.remove('unset');
      lab.textContent = `${pct(b.p)}, ${word(b.p)}`;
      r.style.setProperty('--p', String(b.p));
      r.setAttribute('aria-valuetext', lab.textContent!);
    };
    r.addEventListener('input', set);
    const keep = () => {
      set();
      void a.saveBook();
      a.emit();
    };
    r.addEventListener('change', keep);
    for (const e of ['pointerup', 'touchend', 'click'])
      r.addEventListener(e, () => {
        if (b.p === undefined) keep();
      });
    r.style.setProperty('--p', String(b.p ?? 0.5));
    return d('bet', null, h('p', null, b.text), r, lab);
  };
  const play = async (c: Card) => {
    closeAll();
    const go = async (x?: number, y?: number) => {
      a.view.focus = x !== undefined ? { x: ((x - 32) * 9.2) / 30, z: ((y! - 32) * 9.2) / 30, k: 0.55 } : null;
      a.view.tp = Math.max(a.view.tp, 0.5);
      await a.play(c.id, x, y);
      toast(`${c.name}. It is done.`, 4500);
      setTimeout(() => {
        if (!a.follow) a.view.focus = null;
      }, 6000);
      if (a.S.intro < 9) a.emit();
    };
    if (c.aim) hud.aimAt(`${c.name}: tap a spot on the island.`, (x, y) => void go(x, y));
    else setTimeout(() => void go(), 350);
  };
  re();
}
export function calibration(a: App) {
  const all = Object.values(a.S.islands).flatMap(i => i.bets),
    s = scores(all);
  sheet('note', 'My predictions', () => {
    const W = 320,
      X = (v: number) => 34 + v * 270,
      Y = (v: number) => 280 - v * 262,
      pts = s.curve.filter(c => c.n);
    const g = svg(
      `<path d="M34 18V280H304" fill="none" stroke="currentColor" opacity=".5"/><path d="M34 280L304 18" stroke="currentColor" stroke-dasharray="4 5" opacity=".5"/>` +
        [0, 0.5, 1]
          .map(
            v =>
              `<text x="28" y="${Y(v) + 4}" text-anchor="end">${v * 100}</text><text x="${X(v)}" y="297" text-anchor="middle">${v * 100}</text>`,
          )
          .join('') +
        (pts.length > 1
          ? `<path d="M${pts.map(c => X(c.p) + ' ' + Y(c.hit)).join('L')}" fill="none" stroke="#8d3b2b" stroke-width="2"/>`
          : '') +
        pts
          .map(
            c =>
              `<circle cx="${X(c.p)}" cy="${Y(c.hit)}" r="${4 + Math.min(9, Math.sqrt(c.n) * 1.6)}" fill="#8d3b2b" opacity=".85"/><text x="${X(c.p) + 14}" y="${Y(c.hit) + 4}">${c.n}×</text>`,
          )
          .join(''),
      `0 0 ${W} 302`,
      'chart-svg',
    );
    g.removeAttribute('aria-hidden');
    g.setAttribute('role', 'img');
    g.setAttribute(
      'aria-label',
      pts.map(c => `When you said about ${pct(c.p)}, it happened ${pct(c.hit)} of the time, ${c.n} times`).join('. '),
    );
    return [
      h(
        'p',
        { class: 'prose' },
        'If you say 70% ten times, it should come true about seven times. Then your dots lie on the dashed line. Below it you are too sure; above it you are too careful.',
      ),
      d(
        'card-paper',
        null,
        h('p', { class: 'axis' }, 'How often it came true (%)'),
        g,
        h('p', { class: 'axis right' }, 'What you said (%)'),
      ),
      h(
        'p',
        { class: 'hand big' },
        s.n
          ? `${s.n} predictions. Your average error: ${s.you.toFixed(3)}. The naive forecaster: ${s.naive.toFixed(3)}.`
          : 'No settled predictions yet.',
      ),
      h(
        'p',
        { class: 'prose' },
        'The error is the Brier score: the square of the gap between what you said and what happened. The naive forecaster knows only how often such questions came true before.',
      ),
    ];
  });
}
