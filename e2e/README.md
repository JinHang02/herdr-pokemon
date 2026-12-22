# End-to-end tests

    npm run e2e -- smoke

Runs scenarios from `scenarios/` in a second, throwaway Herdr beside your own. Several names run one after the other, up to the first failure. Captures land in `captures/`, emptied at each start. Start one run at a time. A scenario is one async function; it gets:

- `run(command, args)`: `herdr-app do`. `<mod>.<command>` reaches the mod's `nextCommand()`.
- `state()`: what mods published with `setShared`.
- `until(check, ms)`: waits at most 30 s. `shot(name)`: a capture of the window, never of the desktop.
- `restart()`, `quit()`, `start()`, and the paths `root`, `home`, `app`. The window must be open at the end: a crash fails the run, and so does an error in Herdr's log. That is where a mod's `console.error`, timers and `cx.spawn` errors go. Herdr drops the rejection of any other promise nobody awaits, so a mod must catch those and `console.error` them.

It may export `mod` (a mod folder; the built game without it) and `store` (the game's `store.json`). `root/agent.sh working blocked done` stands in for an agent: one state per Enter.

## What it keeps apart

One folder, `/private/tmp/herdr-e2e-*`, holds its Herdr home, OS home, Claude folder, core state and temporary files, and its core runs in a session of that name. Sounds, updates and telemetry are off. Programs that mods and terminals start get that home too, so an import never sees your save. The app and core programs are the installed ones, only run.

It quits what it started and deletes the folder after success, failure, Ctrl+C or 3 minutes, and fails if your own Herdr stopped, or your layouts, keys, settings or mods changed, meanwhile. Only `kill -9` leaves things behind.

## What you see

A second Herdr window and Dock icon for a few seconds. It opens behind the app in use, but Herdr asks for the keyboard when it starts, and macOS may grant it: don't type meanwhile. While it is covered, or the screen is locked, `window().visible` is false and mods render only for a capture; their timers go on.
