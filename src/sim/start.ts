import type { IslandDef } from '../contracts/index.ts';
import { fromB64 } from './math.ts';
import { STOCK } from './stock.ts';
import { World } from './world.ts';
/** How every island is settled: four plain kinds of plant-eater. Whoever eats meat here has to evolve it first. */
export const settlers = () => STOCK.founders.slice(0, -1).map(b => ({ g: fromB64(b), n: 45 }));
export const newWorld = (seed: number, island: string | IslandDef) => new World({ seed, island, founders: settlers() });
