# Baseline

Source: claude-code-pokemon at 476dafb, `claude plugin test plugin`: 1577 pass, 0 fail, 58 files.
`npm test` must match these counts file by file for every file copied to `tests/game/`.

| File                           | Pass |
| ------------------------------ | ---- |
| aim-strips.test.tsx            | 5    |
| backdrop.test.ts               | 6    |
| camp.test.tsx                  | 1    |
| catch.test.ts                  | 10   |
| clear.test.tsx                 | 3    |
| commands.test.tsx              | 151  |
| coverage.test.ts               | 3    |
| dex-entry.test.tsx             | 7    |
| dialog-client.test.tsx         | 19   |
| dialogs.test.ts                | 43   |
| encounter.test.ts              | 21   |
| every-evolution.test.tsx       | 515  |
| evolution-screen-band.test.tsx | 22   |
| evolution-screen.test.ts       | 16   |
| evolution.test.ts              | 17   |
| evolve-queue.test.tsx          | 4    |
| ferry-screen.test.ts           | 27   |
| find.test.tsx                  | 7    |
| friendship.test.tsx            | 5    |
| fullwidth.test.tsx             | 1    |
| help-regions.test.ts           | 7    |
| idle.test.tsx                  | 4    |
| items.test.ts                  | 3    |
| journey.test.ts                | 32   |
| lookup.test.ts                 | 9    |
| manual-evolution.test.tsx      | 30   |
| mart-keys.test.tsx             | 13   |
| mart.test.tsx                  | 24   |
| members.test.ts                | 19   |
| menu-actions.test.tsx          | 8    |
| moments.test.tsx               | 21   |
| moon.test.tsx                  | 10   |
| names.test.tsx                 | 27   |
| nickname.test.tsx              | 8    |
| party-menu-flow.test.tsx       | 33   |
| party-menu-view.test.ts        | 22   |
| party-menu.test.ts             | 17   |
| preview.test.tsx               | 8    |
| reactions.test.ts              | 17   |
| region-fresh.test.tsx          | 39   |
| region-pill.test.tsx           | 18   |
| region-starters.test.tsx       | 35   |
| region.test.tsx                | 13   |
| regressions.test.tsx           | 20   |
| save.test.ts                   | 48   |
| scene.test.ts                  | 42   |
| spinner.test.ts                | 3    |
| sprite.test.ts                 | 9    |
| timing.test.tsx                | 11   |
| travel-copy.test.tsx           | 13   |
| travel-regions.test.ts         | 22   |
| travel-tickets.test.tsx        | 27   |
| travel-voyage.test.tsx         | 31   |
| travel-wild.test.tsx           | 19   |
| two-windows.test.tsx           | 7    |
| typing.test.ts                 | 7    |
| wake.test.tsx                  | 10   |
| weather.test.tsx               | 8    |

## Not ported

`npm test` skips these by name; the copied files keep them as they were.

- aim-strips.test: "the cost of a run never comes in under what the tree holds" (so 4 here, not 5). It checks Claude
  Code itself: that `runCost` never underestimates the JSON of the tree Claude Code builds, which it unmounts past
  100,000 characters. Its trees drop a Text's `key` and hold the children beside the props; ours keep the key, so the
  same run is longer, and nothing here has that limit.

- commands.test: "the spinner keeps Claude Code's own line with a Pokémon word; the closing line is all Pokémon" (so 150
  here, not 151). Its hooks, `Spinner` and `TurnDuration`, are gone: Herdr draws no spinner and no closing line.

## Dice

The game's `Math.random` is pinned per test (`src/engine/testing.ts`): four tests lose to an unlucky roll, in the source
suite under `claude plugin test` too.

- timing.test, "a command held up by a stalled download…": the caught Eevee is shiny (1 in 32).
- travel-voyage.test, "the timer's visitor due during the voyage…": the visitor is shiny (1 in 32).
- travel-voyage.test, "a random Kanto visitor out at travel…": a Pikachu, which its pattern leaves out (3 of 30 runs).
- evolution-screen-band.test, "the timer's visitor still downloading…": an Eevee, whose sprite needs no download (5% to
  14% of visitors by day, by landscape).

camp.test loses to one too, when the walker stands in front of the fire as it is looked for (about 1 in 20 here; not
seen in 30 runs of the source suite's own test, but its fire is hidden about as often).
