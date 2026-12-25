import type { IslandDef } from '../contracts/index.ts';
// Grid coordinates: 0..63 with the middle at 32 and the glass at radius 30.
export const ISLANDS: IslandDef[] = [
  { id: 'firstholm', name: 'Firstholm', blurb: 'Mild and green, with a little of everything.', temp: 0.52, rain: 0.55, season: 0.1,
    peaks: [[20, 18, 10, 3.0], [48, 21, 7, 1.3]], bays: [[41, 57, 15, 10, 1.7], [3, 44, 7, 6, 1.0]],
    rivers: [[[23, 22], [29, 27], [28, 33], [35, 37], [36, 43], [40, 48]]], ridges: [[26, 14, 38, 8, 0.7]], base: 0.42, rough: 1.5, forest: 0.5, founders: ['a', 'b', 'c'] },
  { id: 'emberreach', name: 'Emberreach', blurb: 'Hot, dry and young. The mountain is not finished yet.', temp: 0.74, rain: 0.36, season: 0.06,
    peaks: [[32, 28, 12, 3.6]], bays: [[56, 44, 10, 12, 1.5], [8, 20, 8, 9, 1.4], [19, 47, 7, 5, 0.75]],
    rivers: [[[36, 33], [43, 36], [50, 41]]], ridges: [[32, 28, 30, 56, 1.1]], base: 0.5, rough: 1.7, forest: 0.35, founders: ['a', 'b', 'c'] },
  { id: 'palefold', name: 'Palefold', blurb: 'Cold uplands and long winters. Fur country.', temp: 0.4, rain: 0.5, season: 0.13,
    peaks: [[18, 34, 9, 2.4], [40, 14, 10, 2.8]], bays: [[52, 52, 13, 11, 1.5]],
    rivers: [[[37, 20], [33, 28], [36, 36], [43, 42], [47, 47]]], ridges: [[24, 40, 34, 58, 0.8]], base: 0.6, rough: 1.6, forest: 0.55, founders: ['a', 'b', 'c'] },
  { id: 'strands', name: 'The Strands', blurb: 'Low islets, brackish channels and a great deal of mud.', temp: 0.6, rain: 0.75, season: 0.07,
    peaks: [[17, 20, 6, 1.0], [46, 26, 6, 0.9], [27, 48, 6, 0.9]], bays: [[32, 5, 9, 9, 1.3], [58, 46, 10, 9, 1.4], [8, 38, 9, 7, 1.2], [36, 33, 6, 5, 0.9]],
    rivers: [[[19, 24], [26, 29], [33, 32]], [[36, 34], [44, 40], [52, 45]]], ridges: [], base: 0.24, rough: 0.8, forest: 0.5, founders: ['a', 'b', 'c'], lush: 0.56 },
  { id: 'twinmere', name: 'Twinmere', blurb: 'One wall of rock, two halves that seldom meet.', temp: 0.46, rain: 0.5, season: 0.12,
    peaks: [[32, 20, 6, 2.2], [32, 44, 6, 2.0]], bays: [[9, 34, 8, 8, 1.4], [56, 30, 8, 9, 1.4]],
    rivers: [[[28, 22], [22, 27], [14, 32]], [[37, 42], [45, 37], [52, 32]]], ridges: [[32, 4, 32, 60, 1.6]], base: 0.45, rough: 1.3, forest: 0.5, founders: ['a', 'b', 'c'] },
];
export const islandById = (id: string) => ISLANDS.find(i => i.id === id) ?? ISLANDS[0];
