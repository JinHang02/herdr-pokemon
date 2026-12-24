# End-to-end tests

    npm run e2e -- smoke

Runs scenarios from `scenarios/` in a second, throwaway Herdr beside your own. Several names run one after the other, up to the first failure. Captures land in `captures/`, emptied at each start. Start one run at a time. A scenario is one async function; it gets:

- `run(command, args)`: `herdr-app do`. `<mod>.<command>` reaches the mod's `nextCommand()`.
- `state()`: what mods published with `setShared`.
- `until(check, ms)`: waits at most 30 s. `shot(name)`: a capture of the window, never of the desktop.
- `status()`: what Herdr says of itself, with the names of its open windows in `overlays`.
- `doc`, the shared party in this Herdr's core (`get`, `put`, `store`), and `second(name)`: another core as a machine, `den` without a name, with a `doc` of its own, `cut()`, `mend()` and `rename(name)`.
- `restart()`, `quit()`, `start()`, and the paths `root`, `home`, `app`. The window must be open at the end: a crash fails the run, and so does an error in Herdr's log. That is where a mod's `console.error`, timers and `cx.spawn` errors go, and where this mod says that Herdr stopped a render of its for taking too long (some 60 ms), after which command and under which sky: a person then sees a red bar over the strip, and Herdr itself reports nothing. On a locked screen it renders at half the speed once some 40 s have passed, so a short scenario can miss one. Herdr drops the rejection of any other promise nobody awaits, so a mod must catch those and `console.error` them.

It may export `mod` (a mod folder; the built game without it) `store` (the game's `store.json`), `claude` (the store of the Claude Code mod), `vars` (more environment variables; `POKEMON_E2E` is how many ms ahead the game's clock runs) and `cap` (how many ms it may take, if not 3 minutes), `isCold` (start without `.cache/`, the downloads of earlier runs) and `isEmpty` (a Herdr home with no mod, layout or save of ours in it). The game takes commands in place of clicks and keys, `pokemon.click x y` in sprite pixels, `pokemon.press shop`, `pokemon.down x y` and `pokemon.key enter` in the screen over the chat, `pokemon.run pokemon size small` and more (`listen` in `src/herdr/main.ts`), and shares its state as `pokemon.state`, with the screen's `lines` and `hits`, and as `late` how many pictures of rain, snow, fog or glints are to be seen, of how many. `pokemon.dex`, `box`, `mart` and `region` open their window, and the same again closes it; in it `pokemon.desk press undo`, `pokemon.desk choose x5` and `pokemon.desk key down` stand in for clicks and keys, and `desk` in the state says what it shows. `pokemon.dice 0.1` fixes every chance the game takes until `pokemon.dice`. `pokemon.type party` and `pokemon.key tab` go to the command box while it is open (`mod.open pokemon`), `pokemon.row 0` clicks a suggestion and `pokemon.ball` the button in the bar; the state has the box's line, rows and answer as `box`. `person.mjs` finds words on the screen, clicks them, types, and reads the save. `pokemon.later 300000` puts its clock 5 minutes on. `pokemon.watched yes` keeps it going while no one can see the window. `root/agent.sh working blocked done` stands in for an agent: one state per Enter.

`crew.mjs` starts such agents, commits in their folders and adds up what the save says they earned: `agents` has their turns, `rest` their sleep, campfire, start and end. `commands` types every word the game knows into the box, `box` tries the box itself and the palette's entries, `button` the ball. `connect` goes through the dialog that connects Claude Code and Codex; `hooks` and `hooks-codex` then run the entries it wrote in an agent's terminal, on payloads as the agents' documentation has them (`tests/herdr/payloads.ts`). No agent is started. `share` uses the party of a second machine, loses it, gets it back and stops, then shares this one's; the restarts the mod asks Herdr for are only counted (`restarts`), and the scenario makes them. `install` follows the main README from an empty home to a running game to a clean removal, on Herdr's own layout and on `zed.json`, and tries the layouts the dialog must leave alone.

`pictures` shows the windows' large pictures in a window of its own mod, from a server on this Mac that stands in for both sites: the throwaway home's `.curlrc` sends every request there. `cpu`, and `cpu-lake` and `cpu-forest` for more skies, need the screen unlocked and the window in sight for some 4 and a half minutes each; they fail when the strip costs more than it may. `cost` needs the same and sets no limit: it prints what Herdr charges for each way of drawing. `kit` draws the parts of the four windows (`src/herdr/kit.ts`) on sample pages, in light and dark and at three sizes. `plays` shows every sky and animation, and fails when one doesn't come or Herdr stops its render. What checks which feature is in [docs/CHECKLIST.md](../docs/CHECKLIST.md).

## What it keeps apart

One folder, `/private/tmp/herdr-e2e-*`, holds its Herdr home, OS home, Claude folder, core state and temporary files, and its core runs in a session of that name. Sounds, updates and telemetry are off. Programs that mods and terminals start get that home too, so an import never sees your save, and the dialog of the agents never reaches your `~/.claude` or `~/.codex`: `CLAUDE_CONFIG_DIR` and `CODEX_HOME` are in there as well. There is no `node` in its `PATH` unless a scenario puts one in `root/bin`. The app and core programs are the installed ones, only run.

It quits what it started and deletes the folder after success, failure, Ctrl+C or 3 minutes (`install`, `plays` and `evolve`: 4; `share`: 8; `commands`, `journey`, `cost` and the three `cpu`: almost 5), and fails if your own Herdr stopped, or your layouts, keys, settings or mods changed, meanwhile. Only `kill -9` leaves things behind.

## What you see

A second Herdr window and Dock icon for a few seconds. It opens behind the app in use, but Herdr asks for the keyboard when it starts, and macOS may grant it: don't type meanwhile. While it is covered, or the screen is locked, `window().visible` is false and mods render only for a capture; their timers go on.

## In a browser

    node e2e/web/serve.mjs

The built game on a page at http://127.0.0.1:8123, for real clicks and keys, which nothing can send to a mod in Herdr. It draws what the game gives Herdr's views; the command box, the dialogs of the agents and of the layout and the button are the mod's own files, on the little of Herdr that `gpui.mjs` has. `window.e2e` has its state, files, toasts and commands, and the `agents` it sees.
