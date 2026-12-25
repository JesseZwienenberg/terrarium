import type { IslandDef } from '../contracts/index.ts';
import { fromB64 } from './math.ts';
import { STOCK } from './stock.ts';
import { World } from './world.ts';
/** How every island is settled: five plain kinds of animal, the hunters last and fewest. */
export const settlers = () => STOCK.founders.map((g, i) => ({ g: fromB64(g), n: i === STOCK.founders.length - 1 ? 26 : 40 }));
export const newWorld = (seed: number, island: string | IslandDef) => new World({ seed, island, founders: settlers() });
