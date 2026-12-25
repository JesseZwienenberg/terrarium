# Build Terrarium

Build **Terrarium**, a game for my Android phone: a living miniature world under a glass dome, in which creatures really evolve, also while I am not looking. I am nature, not the boss. I never control an animal. I change its world, predict what evolution will do with that, and then find out why.

Build the complete game described here, not a demo or a first slice. After this one prompt I want to install it, play it tonight, and still be curious in a month. Everything the player reads is in English (British spelling).

`reference/style-prototype.js` in this repository is my working Three.js style test. It sets the minimum visual quality.

## How to work

- Work through to the finished game without asking me questions. When this brief leaves something open, choose what makes the better game and write one line about it in `DECISIONS.md`.
- **Fixed:** the pillars, the time model, permanence, "clues, not answers", determinism, the art direction, and free and offline. **Free:** everything else, including all numbers marked "start with". You may replace any mechanic here with a better one that serves the same purpose.
- Repository: this one, `JesseZwienenberg/terrarium`, public and published with GitHub Pages. This brief is `docs/BRIEF.md`. Keep a short `CLAUDE.md` with commands, module ownership and non-negotiables. Never commit personal data, including my location.
- Stack: TypeScript, Vite, Three.js, Vitest, Playwright. Bundle everything, fonts included. No runtime CDN.
- If you can run parallel threads, first write and merge `src/contracts` (types for genome, world state, events, snapshots, view data). Then split by folder: **Sim** (`src/sim`, `tools/`), **View** (`src/render`), **Interface** (`src/ui`, `src/audio`), **Chronicle** (`src/chronicle`: species, newspaper, lab statistics, content). One thread owns integration and plays the whole game before it is called done.
- Test your own work by looking at it. Take phone-sized screenshots of every screen and state, criticise them honestly, fix them, and repeat. Passing tests do not tell you that something is beautiful or fun.

## Pillars

1. **Nothing is faked.** Behaviour comes from evolved brains, bodies come from genes, news comes from measured events. If the game says a species hunts in groups, it does.
2. **Choosing, predicting, understanding.** Never quick reactions.
3. **Clues, not answers.** The game shows evidence. I find the cause and prove it in the lab.
4. **Consequences are permanent, but life goes on.** Extinct is extinct.
5. **Small and precious.** It should feel like an object on a table that I am fond of.

Four things must bring me back, and each needs real depth: being a scientist, steering towards goals, collecting and discovering, and stories I get attached to.

## Time model

This is the backbone, so get it right first.

- One **generation** is nominally 300 simulation ticks (start with this). One real day is worth **one night of 200 generations**, computed when I first open the game after 06:00 local time.
- Android will not run this reliably in the background, so the phone computes the night when I open the game. **Hide the computing inside the timelapse:** stream snapshots from the worker and start playing as soon as the first ones exist.
- **While I watch, time slows down.** A creature then lives about 15 minutes, so roughly 3 seconds per tick. The view must turn those coarse ticks into fluid life: buffer one tick, interpolate along curves, blend gaits, and act out events such as a chase, a meal, a courtship or a birth as small scenes that end in the state the simulation decided. The view never changes an outcome.
- Light on screen follows the real local time, with a gradual dusk and dawn. During the computed night the simulation runs its own fast light cycle, so eyes, glow and night activity are under real selection.
- If I stay away, compute at most three nights. For any longer absence the dome "stood still", and the newspaper mentions it.
- The world is a pure function of its seed plus a log of inputs (interventions, watched light, weather), each stamped with a tick. Replaying the log gives exactly the same world.

**Measured budget.** I benchmarked a plain JavaScript version (neighbour grid, brain with 24 inputs, 10 recurrent and 8 outputs) on a server core:

| Creatures | Brain every tick | Brain every 2nd tick |
|---|---|---|
| 300 | 27 s per night | 16 s |
| 600 | 79 s | 39 s |
| 1,000 | 218 s | 112 s |

A phone is perhaps 1.5 to 3 times slower. Aim for a night in under 45 seconds on a mid-range phone. Use typed arrays, no allocation in the loop, staggered thinking and Web Workers. Consider WebAssembly if it gains enough. More than 300 creatures makes for better evolution, because small populations are ruled by chance, so take the largest population that fits the budget. Include a `?bench` page that I can open on my phone.

## Simulation

A pure TypeScript package with no DOM and no Three.js, running in Node and in a worker.

**Determinism.** Same seed and log, same world, on every device. Only `+ - * /` and `sqrt` are exact across engines, so write your own approximations for anything like `sin`, `exp` or `tanh`. Use a splittable random generator with separate streams per subsystem. Test with state hashes in both Node and Chromium.

**Island.** A grid with height, moisture, temperature, soil nutrients, vegetation and wear. Beach, forest, marsh and mountain each reward a different body. Rivers and ridges are real barriers that can open and close, so groups separate and new species arise.

**Energy.** Plants turn light, water and nutrients into energy, animals eat plants or each other, and the dead feed the soil. Audit the balance in tests, so no creature ever gains energy from nothing.

**Genome.**
- *Body:* size, elongation, neck, leg count and length, tail, jaws, armour, spines, fur, eyes, ears, webbing, gliding membrane.
- *Display:* base colour, pattern, crest, glow colour and strength, call.
- *Life history:* diet, clutch size against care per child, maturity, lifespan, preferred temperature, day or night activity, mate preferences.
- Every trait costs something and pays only in some situations. Armour is heavy. Fur overheats. Eyes cost energy and are worth less in the dark. Glow attracts partners and predators. Gliding needs a light body.

**Brain.** A small recurrent network whose weights are inherited with mutation. Inputs: energy, food, kin, strangers, larger and smaller animals, temperature, light, water, calls heard, and scent left on the ground, each limited by the body's own senses. Outputs: turn, speed, bite, mate, call, dig, carry or drop, rest.

**No scripted behaviour, anywhere.** Random brains mostly die at once, so produce the founders with the same simulation in a build tool, under gentle conditions, and ship those evolved genomes. Record how you made them.

**Reproduction.** Two parents, crossover and mutation. Compatibility falls gradually with genetic distance, and mate preference is heritable, so species split because of isolation and taste.

**Species.** Detect them from actual gene flow and genetic distance, with identities that stay stable over time. Require a minimum population and persistence before announcing one, so the news is not full of flicker.

**Animals change the land.** Digging, carrying, trampling and dropping leave lasting marks: trails that are faster to walk but bare, burrows that shelter from cold and hunters, nests, and heaps that can slow a stream and flood its banks. These marks feed back into selection. Make dams possible, never guaranteed.

**Deep history.** Slow climate cycles with ice ages, rare volcanic events, changing sea level and seasons. Dead bodies sometimes become fossils: hard parts and marsh soil preserve best, so the fossil record is honestly incomplete.

**Against boring evolution.** Use ecology rather than rubber bands: diseases that spread best through common and genetically similar hosts, predators that switch to common prey, refuges, patchy resources, trade-offs with no best answer. Dormant eggs in deep soil hatch only when almost everything is dead. That is how life always survives, and the game openly explains it.

### Gate: prove the world is interesting before building on it

Write a headless runner and a report. Tune on small batches, then run at least 200 worlds of 1,000 generations. That costs hours on one core, so use a GitHub Actions matrix. Required:

- At least 80% of worlds still have three or more species after 1,000 generations, without the dormant eggs having hatched.
- No single species holds more than 70% of the population for longer than 200 generations in at least 80% of worlds.
- The median night has at least three events worth reporting, and species both appear and disappear over the 1,000 generations.
- Different seeds lead to clearly different ecosystems. Evolved animals beat their own ancestors when placed together, which shows real adaptation and not only drift.
- Every intervention card has a measurable effect against controls, and no card is always best or always harmless.

If a gate fails, change the rules of the world, not the gate. Commit the report with its charts.

## My day, about five minutes

1. **Dawn timelapse.** The night in 40 to 60 seconds: vegetation breathes, herds shift, colours drift, the climate moves. The camera glides to moments that matter. I can scrub, pause or skip.
2. **The newspaper.** See below.
3. **One intervention out of three cards.** Around 30 cards in families: climate, water, land, plants, disease, arrivals, light, and strange. Each card says exactly what will physically happen and never what evolution will do. "Leave it alone" is always an option. The change happens visibly under the dome: a drought cracks the mud, a land bridge rises.
4. **Predictions.** Three questions generated from the actual world, such as which species grows, whether one survives, or which way a trait moves. I answer with a probability. Score with the Brier score against a sensible naive forecaster, and show my calibration curve over time. Resolve yesterday's predictions first.
5. **Wander.** Watch, follow, dig, listen.

### The newspaper

*The Dome Courier* is a dry, witty local paper that takes tiny island news far too seriously. It has a front page with an engraved-style portrait of the real creature, shorter news, births and extinctions, obituaries of notable individuals, weather, small ads, and corrections of its own mistakes.

- Every factual statement comes from a recorded event. Tapping an item takes me to the place, the species or the graph.
- It reports *what* happened, never why. The **letters page** is where residents argue about why: two or three rival theories, sometimes one of them right, often confidently wrong. Each can be sent to the lab as a starting hypothesis.
- Write enough material that it stays funny after 60 days, with combinatorial grammar, running characters and long-running feuds between letter writers. Test for repetition by generating 60 editions and reading them.

### Attachment

- Tap a creature to follow it. Plants in the way move aside. Show its genes, senses (what it notices right now, drawn in the world), energy, family and life so far.
- I can name creatures. Every animal carries the **house** of its mother's line, a family name passed from mother to child, so I can follow a named creature's house for months. By morning my friend from last night is long dead, and the paper tells me what became of the house.
- Notice remarkable individuals: the oldest, the one with most descendants, the one that crossed the mountain, the last of its kind. An extinction deserves a quiet moment, not a pop-up.

## The lab

The main world is a calm daily ritual. The lab has no limits and must be good enough for whole evenings.

- **Branch** any world, from now or from an earlier saved day ("what if the volcano never erupted?"). Fast-forward, repaint terrain, set the climate, add or remove species, freeze a single gene, play any card.
- **Experiments.** Evolution is chaotic: two copies drift apart after any change, so one pair proves nothing. This is the heart of the lab. I state a hypothesis in structured form (*this factor* causes *this change* in *this species*), choose what differs between the groups, the number of replicates and the duration, and run treated and control worlds in parallel workers. Start with 8 against 8 for 20 generations.
- Show the result as distributions for both groups with effect size and uncertainty, in a form that is a pleasure to read. The verdict follows from my data: supported, contradicted or inconclusive. A badly designed experiment should be able to mislead me, and a careful look should reveal how.
- A supported hypothesis becomes a **law** in my field book, with its evidence. Laws unlock instruments (a scent map, a selection-pressure overlay, gene-flow arrows, a brain viewer) and new cards. Knowledge is the progression system. Laws that also hold on another island become stronger.
- **Challenges:** at least 20 self-contained lab puzzles that rise in difficulty, such as "make this species lose its eyes", "get two species from one within 150 generations" or "save the marsh with one change". Verify by search that each is solvable.

## Goals and collecting

- **Commissions** from the *Society for Small Worlds*: long goals for the main world with a time limit, such as a gliding predator within 30 days or four species in the marsh at once. I choose which to accept, and only commissions that are plausible for this world are offered.
- **Milestones**, detected by statistics and never by a flag: first hunter, first herd (closer together than food alone explains), first camouflage, first glowing species, first night animal, first builder, first call that others answer, and around 30 more, some secret.
- **Tree of life** of every species that ever lived: zoomable, with portraits, time and climate alongside. It has to stay readable with hundreds of species.
- **Museum** of the extinct, with mounted specimens I can turn, and their story. Later I can return one species to another world, once, at a cost.
- **Fossils.** The cut-away side of the island is a real timeline: layers are deposited as time passes, with ash from eruptions and pale bands from ice ages. I dig in it, a few finds a day, and assemble incomplete fossils into a species, sometimes wrongly until better evidence turns up.
- **New islands** with other climates, each a dome on a shelf: start with five. At most two are awake at a time and the others rest safely, which keeps the computing affordable.
- **Real weather**, optional and exaggerated on the island. Ask for a place name or permission, store it only on the phone, use a free service without a key such as Open-Meteo, and simply do without it when offline.

## Look

**Day:** a real terrarium. An island with visible soil layers under a glass dome, on a wooden base with a brass rim, in a warm room. Soft shadows and shallow depth of field, so it feels small and touchable.
**Night:** the same object in the dark. Animals, mushrooms and shorelines glow in cyan, magenta and orange, against real darkness. Dome and base stay faintly visible.

From the prototype, use modes 0 (*Miniatuur*, day) and 2 (*Gloed*, night). Its terrain, water, soil section, plants, wood, dome, glow and the way plants shrink away in front of a followed animal are the standard to reach or beat. What it does not solve:

- Its five species are hand-modelled. Yours must be grown from genes.
- It has 43 animals with all-pairs loops. You need at least 300 on screen.
- It switches between modes and hides the dome at night. You need one continuous transition.
- It loads Three.js and a font from a CDN, and its text is Dutch.

**Creatures** are the biggest visual risk: random genes easily give ugly or identical animals. Build a body generator with taste.

- One continuous skin over a skeleton, with good proportions for every gene combination, harmonious palettes derived from genes, expressive eyes, and patterns that follow the body.
- They start simple and endearing, and become stranger as evolution moves on. Genetic distance should be visible: two species must be distinguishable by silhouette at normal zoom.
- Movement comes from the body: gait from leg count and length, weight, breathing, looking around, sleeping, juveniles with young proportions.
- For speed, instance per species with individual variation in the shader, and give the followed animal its own detailed mesh.
- Make contact sheets of at least 200 genomes: random ones, extreme ones and actually evolved ones. Repair what looks broken or alike, and repeat until I would want any of them on my shelf.

**Tree, museum notes and field book** look like a naturalist's drawn notebook: ink, watercolour, paper and handwriting. Render the drawings from the real creature models. The newspaper looks like letterpress. Everything else in the interface stays quiet, because the dome is the star.

**Sound**, made with Web Audio. Each species has a call built from its genes, with large bodies sounding low, and calls really carry information between animals. Together they form a soundscape that differs per island, per hour and per month. Add glass, wood, wind and rain, plus sparse generative music. All of it can be muted.

## Phone

- Portrait, one thumb, readable on a 6-inch screen. Drag to turn, pinch to zoom, tap to follow. Touch targets of at least 48 px. Handle the Android back button and safe areas.
- Installable, and fully offline after the first visit. Updates never interrupt or lose a world.
- 60 frames per second as the target and 30 as the minimum, with automatic quality steps for resolution, shadows, depth of field, crowd detail and vegetation. Limit heat and battery use, and stop rendering when hidden.
- Saves in IndexedDB with persistent storage requested, saving safely in the middle of a night, versioned migrations, and export and import as a file. Keep daily snapshots for two weeks and thin out older ones, so a year stays under about 100 MB. New simulation rules must never destroy an old world: it continues from its state.
- Respect reduced motion, and do not rely on colour alone.

## The first evening

The game has to win me over in ten minutes, before any night has passed.

1. An empty dome in a warm room, bare soil, one tap to begin. The founders hatch, few and simple.
2. The first 200 generations run as a timelapse straight away. I see them spread and change.
3. The first edition of the *Courier*, my first follow and name, my first card and my first prediction. Teach by doing, one idea at a time, without a tutorial wall.
4. The lab opens with one guided experiment that shows why a single pair of worlds proves nothing.
5. The lab also holds **The Old Dome**, a world you evolved at build time for at least 5,000 generations, so that on day one I can already see how strange things may become.

## Order

1. Contracts, simulation, headless runner and the gate above. Also measure the time per night.
2. Creature generator, with contact sheets.
3. The island with day, night, live view, following and the timelapse.
4. Daily loop: newspaper, cards, predictions, species, tree, saving.
5. Lab, laws, challenges, commissions, museum, fossils, islands, weather, sound.
6. A polish round on the whole. Simulate 60 days of play with a script, read the newspapers, look at the screenshots, and improve what is dull, ugly, confusing or slow.

Steps 2 and 3 can start alongside step 1 on fixed test data, but do not tune content on a world that has not passed the gate.

## Done means

- The game is live on GitHub Pages, installs on Android, and works in flight mode.
- The gate report passes and is in the repo. Determinism, energy balance, migrations and save recovery are tested in CI.
- Playwright plays the first evening and three further days by touch, using a controllable clock.
- 60 simulated days pass without a crash, a corrupted save or a stretch of more than two dull days.
- You have looked at every screen by day and by night at phone size, and you would be proud to show them.

Finish with a short message to me: the link, what to try first, the measured results of the gate, what you could not verify without a real phone, and the three weakest points of the game in your honest opinion.
