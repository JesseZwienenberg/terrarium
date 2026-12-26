# Decisions

One line each, for what the brief left open.

## World
- The grid is 64 × 64 under a round glass; at most 720 animals, usually 300 to 650. More animals, better evolution, and the night still fits the budget.
- Plain JavaScript with typed arrays, thinking every fourth tick. WebAssembly would have split the simulation into two languages for a gain the timelapse hides anyway.
- Brains have 24 inputs, 8 recurrent and 8 outputs, plus direct connections, so simple reflexes can evolve first and thought later.
- Four plain plant-eaters settle every island. Whoever eats meat there has evolved it, or came on a raft.
- The settlers were bred by the same simulation from random brains (`tools/founders.ts`, `tools/harden.ts`), so the first evening does not start with everybody starving.
- Species are clusters of animals that can still breed together, looked for every three generations. Splits, mergers and extinctions follow from that and are never decided.
- Diseases carry a scent and spread among animals that smell alike, which punishes being common and keeps one species from taking over.
- Dormant eggs hatch only when an island is nearly empty. A gate world where that happened does not count as a success.
- The Strands grows everything at 56% of the usual pace. At full pace it was packed to the limit and its nights took twice as long.
- When one species has had an island to itself for 150 generations, three parties of strangers drift ashore. Sixty simulated days showed that such an island could otherwise stay empty-handed for ten days. A gate world that needed this does not count as a success.
- Slow climate swings and ice ages have their own phase in every world.

## Time and light
- The day changes at 06:00. Several nights away are computed one after the other, three at most.
- Dusk and dawn follow the season at middle latitudes. The clock tells which half of the world the phone is in, so no location is needed.
- A clock that is set back does nothing at all.

## Game
- Thirty-six cards; twelve at the start, the rest are earned with laws, commissions and challenges.
- Predictions are scored against a forecaster that knows only how often such things happened before.
- The letters page never says who is right. The lab may, and then the Courier prints it as a correction.
- The quarrel between the Professor and Sir Barnaby is told in 28 instalments, one each time they write about the same thing.
- At most two milestones a day are noticed; the others will still be true tomorrow.
- Returning a museum specimen costs that day's card and can be done once per species.
- Two islands can be awake. The second lives through its night out of sight.
- In the lab a single pair always "says" something. That is the trap the guided experiment is about.

## Phone
- Updates are fetched in the background and only take over when the game is next opened from scratch.
- Evenings are kept daily for two weeks, then weekly for a quarter, then monthly.
- The sound is made by the phone itself; there are no audio files.
- The place for the weather is rounded and kept on the phone, outside the save file that can be exported.
- Palefold stays a hard place: an ice age there can empty the island and wake the eggs, about once a fortnight of play in a test of sixty days.
- Twenty-five challenges on four grown islands. Each was solved by a search under the rules of the game before it went in.
