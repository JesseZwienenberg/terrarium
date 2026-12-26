import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Writes sw.js after the build: the worker from src/sw.js with the list of every file, so the whole game is on the phone after the first visit. */
function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    configResolved(c) {
      out = path.resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const files = (fs.readdirSync(out, { recursive: true }) as string[])
        .map(f => f.replaceAll('\\', '/'))
        .filter(f => fs.statSync(path.join(out, f)).isFile() && f !== 'sw.js')
        .sort();
      const list = files.map(f => [
        f,
        createHash('sha256')
          .update(fs.readFileSync(path.join(out, f)))
          .digest('hex')
          .slice(0, 12),
      ]);
      const version = createHash('sha256').update(JSON.stringify(list)).digest('hex').slice(0, 12);
      fs.writeFileSync(
        path.join(out, 'sw.js'),
        fs.readFileSync('src/sw.js', 'utf8').replace('__VERSION__', version).replace("['__FILES__']", JSON.stringify(list)),
      );
    },
  };
}

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
  worker: { format: 'es' },
  plugins: [offline()],
  server: { watch: { ignored: ['**/.cache/**', '**/reports/**', '**/tools/**', '**/tests/**', '**/e2e/**'] } },
});
