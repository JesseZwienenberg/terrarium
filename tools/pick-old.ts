// Of all the old worlds that were grown, keep the one with the most life in it: species alive now, then species that ever lived.
import fs from 'node:fs';
import type { IslandState } from '../src/game/types.ts';
const found = (fs.existsSync('.cache') ? fs.readdirSync('.cache') : [])
  .filter(f => /^old-.*\.json$/.test(f))
  .map(f => ({ f: f.slice(0, -5), book: JSON.parse(fs.readFileSync('.cache/' + f, 'utf8')) as IslandState }));
const alive = (b: IslandState) => b.sp.filter(s => s.gone === undefined).length,
  score = (b: IslandState) => alive(b) * 1000 + b.sp.length;
found.sort((a, b) => score(b.book) - score(a.book));
for (const q of found) console.log(q.f, 'alive', alive(q.book), 'ever', q.book.sp.length, 'tick', q.book.tick);
if (found.length) {
  fs.mkdirSync('public/old', { recursive: true });
  fs.copyFileSync(`.cache/${found[0].f}.bin`, 'public/old/world.bin');
  fs.writeFileSync('public/old/book.json', JSON.stringify(found[0].book));
}
