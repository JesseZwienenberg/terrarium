# Terrarium

A living miniature world under a glass dome, for one Android phone. The brief is `docs/BRIEF.md`; choices it left open are in `DECISIONS.md`.

## Commands

- `npm run dev` / `npm run build` / `npm run preview`
- `npm test`: simulation, saves, calendar, sixty small days of the Courier (a few minutes)
- `npm run e2e -- --trace off`: the built game by touch in Chromium (first evening, three days, flight mode, crashes). `SHOTS=dir` keeps pictures.
- `node tools/gate.ts par 0 16 1000 .cache/gate` runs worlds, `node tools/cards.ts 0 1` tests the cards, `node tools/report.ts` writes `reports/gate.md`. The full gate runs on GitHub: change `.github/gate-run`.
- `.github/grow-run` (words: `old starts explore solve`) grows the Old Dome and the challenge worlds on GitHub.
- `node tools/days.ts 60 firstholm 5 out.txt` plays sixty days without a screen and prints every newspaper.
- URL parameters: `?bench` (speed), `?tier=0..3` (picture), `?lite` (tests), `?seed=7`.

## Who owns what

- `src/contracts`: types and constants shared by all. No logic.
- `src/sim`: the world. Pure, no DOM, no Three.js, no `Math.sin` and friends.
- `src/engine`: worker, nights, trials. The only code that advances a world.
- `src/game`: facts, the Courier, species names, predictions, laws, milestones, commissions, challenges. Pure.
- `src/render`: the dome and the animals. Shows state, never changes it.
- `src/ui`: screens, storage, sound. `app.ts` holds the state, `start.ts` the flow of a day.

## Never

- Never let the view, a random call or the clock influence a world. Everything goes through `World.input`.
- Never change the simulation without running the gate again, and change the world's rules, not the gate.
- Never break an old save: raise `SAVE_VERSION` or `GAME_VERSION` and add a step.
- Never let a text say why something happened. Only named people in the letters may guess.
- Never commit personal data. Weather places stay on the phone.
- Never load anything from the network at run time, except Open-Meteo when the player asks for it.
- Changed anything in `src/sim`? The Old Dome and the challenge starts are saved worlds and keep working, but verify the challenges again (`solve`).
