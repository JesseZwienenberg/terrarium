import { G } from '../contracts/index.ts';
import { fromB64 } from '../sim/math.ts';
/** a species' own colour, held dark enough to read on paper */
export function speciesHue(genome: string | ArrayLike<number>, light = 0.5) {
  const g = typeof genome === 'string' ? fromB64(genome) : genome,
    l = Math.min(0.62, Math.max(0.36, light * 0.7 + (g[G.light] / 255) * 0.3)),
    c = 0.05 + (0.1 * g[G.sat]) / 255;
  return `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${Math.round((g[G.hue] / 255) * 360)})`;
}
