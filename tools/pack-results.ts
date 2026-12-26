// Keeps the raw results of a gate run next to its report, one small gzipped file, so every number can be checked again.
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
const all = (dir: string) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter(f => f.endsWith('.json'))
        .map(f => JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')))
    : [];
fs.mkdirSync('reports', { recursive: true });
fs.writeFileSync(
  'reports/gate-data.json.gz',
  gzipSync(JSON.stringify({ worlds: all('.cache/gate'), cards: all('.cache/cards').flat() }), { level: 9 }),
);
