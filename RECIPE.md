# Pokémon Journey

A strip of pixel art under the terminals, in which up to three Pokémon walk through a small landscape. They run while a coding agent works, cheer at a commit, sleep when nothing happens, and earn XP, levels and money from the work. A Poké Ball in the status row hides the strip.

![Pokémon Journey](preview.png)

## What you see

- **The strip:** a block as wide as the terminals, 197 px high (small: 127 px). Its top line is 1 px; the rest is a scene of sprite pixels, each exactly 7 px, standing on the block's lower edge. Behind the party: five landscapes at four times of day, weather, and the real phase of the moon.
- **Two signs on it**, dark pills of 26 px with 13 px text, 6 px from the edges. Top left **Menu**: it slides open into Party, Pokédex, PC Box, Mart and Region, on a narrow strip into their icons alone. Top right a gold coin and the money (`15,345`), with what was just earned beside it for a moment; away while a wild Pokémon is there.
- **One window with five tabs** over the chat, for those five pages: at most 1180 by 800 points, light or dark as the theme is. Its pictures are large renders, not pixels.
- **The Poké Ball:** a block of 34 px at the right end of a bottom row, a 16-pixel picture. In colour while the strip is shown, its outline alone while it is hidden.
- **Pixel screens over the chat:** the party menu beside the Pokémon clicked; first partner, questions, evolution and ferry in the middle, left of the notifications, at most 100 by 24 character cells. An evolution asked for in the window plays over it.
- **The command box and the dialogs:** 640 px wide, in the theme's colours.

## How it behaves

- **Working:** the party runs. After 10 minutes of one turn it makes a campfire.
- **Blocked, or an error:** the party stops, alert: for any agent that waits, in view or not, and for the one looked at last when it failed.
- **Done:** 2 XP for each of the party; 10 more for each new commit in the agent's folder, and 5 when tests pass, if the agent is connected: of its subagents' tests one run in 5 minutes for each terminal. ₽10 come with each XP.
- **Idle:** the party strolls; after 5 minutes without any work it sleeps.
- While none waits, the party follows the agent looked at last. Every agent earns.
- A click on a Pokémon opens its menu, on a wild one throws a ball, on the coin opens the Mart. Menu opens under the pointer and closes 1.5 s after it left; pressed, it stays until it or the strip is pressed. A right click on the Poké Ball opens the window where it was left.
- In a screen, arrows choose, Enter presses, Escape closes. In the window Tab, letters to search, Backspace and Undo work too.
- Dragged by its upper edge, the strip snaps to the nearer size after 0.4 s.
- Optional entries in Claude Code's and Codex's own hook files, and an optional extension for Pi, add reactions to tests, pushes, installs and more. Codex can't be connected on Windows.

## Built from

- **Layout:** `{ "id": "pokemon", "type": "block", "size": { "px": 197 }, "content": { "mod": "pokemon" } }` right after the block with `"tab": "active"`. If that block is not in a resizable column, both go into a new one, `pokemon-column`. `{ "id": "pokemon-ball", "type": "block", "size": { "px": 34 }, "content": { "mod": "pokemon", "props": { "view": "button" } } }` goes last in a row of 20 to 44 px that ends a column.
- **`mods/pokemon`**, `"place": "none"`. One mod whose `props().view` says which part a copy is: none (strip, or the command box as an overlay), `button`, `screen`, `desk` (the window with five tabs), `connect` (every dialog). All copies share one game in module scope. Built from TypeScript in `src/` by `build.mjs`; its `mod.json` and `version.txt` are written by hand.
- **`mods/pokemon-add`:** opens the dialog that adds the strip, for the palette. Written by hand.
- **From `herdr`:** `agents`, `machines`, `panes`, `terminals`, `layout`, `shared`, `setShared`, `settings`, `theme`, `window`, `props`, `home`, `appHome`, `run`, `checking`, `focused`, `openOverlay`, `closeOverlay`, `notify`, `nextCommand`, `exec`, `readTextFile`, `writeTextFile`; commands `layout.clone`, `layout.resize`, `layout.show`, `layout.hide`, `layout.toggle`, `mod.open`, `pane.focus`, `app.restart` (to share a party, after a yes).
- **Programs:** `git log` in the agents' folders, started through `env`; `curl` for the large pictures; `herdr-core` at each start and for a shared party; `sh` with small ones of the system, such as `date`, `ls`, `rm` and `base64`; on Windows all of them through the `sh.exe` of Git for Windows, which `git --exec-path` finds: the only one run directly. For the agents' hooks only: Node.js 22.18 or newer, which `node --version` checks first.
- **Art:** the strip's sprites are downloaded from pokemon-colorscripts and kept in `data/pokemon/claude-code-pokemon`. The windows' large pictures come from PokeAPI/sprites when they are first seen: 100 MB at most, in `art` beside them. Small item pictures are in the mod, from PokeAPI/sprites, PokéSprite and PokéRogue assets. Landscapes are drawn by the code.
- **Hosts it asks:** gitlab.com, pokeapi.co, cdn.jsdelivr.net and raw.githubusercontent.com, the last one also for the newest version of the mod: once a day at most, until the person turns it off. It installs nothing, and sends nothing about the person.
- **Outside its own folders** (`mods/pokemon`, `mods/pokemon-add`, `mods/pokemon-pictures`, `data/pokemon`):
  - It reads the Claude Code mod's save in `~/.claude/plugins/store` while there is no party here, to take that one over. It never writes there.
  - It reads Herdr's `installed.json` and the shown layout, `layouts/*.json`, and writes the layout, or a copy of Herdr's own, after a yes.
  - It reads `~/.claude/settings.json` and `~/.codex/hooks.json` for the dialogs that connect and disconnect agents, and writes them after a yes. `CLAUDE_CONFIG_DIR` and `CODEX_HOME` are used in place of `~/.claude` and `~/.codex` where they are set.
  - For Pi it writes `~/.pi/agent/extensions/pokemon-herdr.js` after a yes, or deletes it after another. `PI_CODING_AGENT_DIR` is used in place of `~/.pi/agent` where it is set.
  - The agents' hooks write their notes in `~/.local/state/pokemon-herdr`, and the mod reads them. For Codex the hook also reads the end of Codex's own log of the session.
  - A shared party is a document called `pokemon` in a `herdr-core`, on this computer or another.

## Watch out

- **Raise the number in `mods/pokemon/version.txt` by one in each push that players should get**, and always when computers with and without the change can't share a party. Only a greater number on GitHub is told as an update, and the guides compare it. For comments, tests or guides alone, leave it. `npm run build` prints it.
- The folders must be called `pokemon` and `pokemon-add`: the layout's blocks, the palette's commands and the agents' hooks name them. If a name is taken, stop and ask.
- Every redraw of a mod redraws the window: at most 10 frames a second at work, 5 strolling, 3.3 asleep, 20 while a ball flies, none while hidden or when nothing changed. Between two frames Herdr itself moves the ball and the wild Pokémon.
- Hundreds of small blocks a frame cost too much, and Herdr stops a render that takes some 50 ms. Big still parts become SVG files, in `mods/pokemon-pictures`, each in a folder of its own as long as there are any (on Windows a new file makes Herdr drop every picture of its folder for a frame): Herdr frees a picture's memory only when a file under `mods/` is deleted, and a file saved in the mod's own folder would reload it.
- The save must not be in `mods/`, for the same reason: it is `data/pokemon/store.json`.
- Herdr sends a mod's own commands only to copies in sight, so a mod in no layout hears none, and `mod.open` passes no props. That is why `pokemon-add` exists.
- Herdr puts its own layouts back at every start: clone one before adding a block.
- Herdr drops the timers and pending calls of a copy that closes: a game that lives on must repeat them.
- Agents on other machines earn for turns only, unless the mod is there too and shares the party.
- Tried with Herdr 0.1.21 on macOS, and on Windows all but the window with five tabs. Not tried on Linux.

## Done when

- From an empty Herdr home, the palette's "Pokemon: add to my layout" asks, with No chosen first. After a yes the strip asks for a first partner, and that one then walks in it.
- "Pokemon: remove from my layout" leaves a layout file with the same contents as before (the order of keys can differ), and the save where it was.
- An agent's finished turn adds 2 XP to each of the party in the save, and a commit 10, also with the strip hidden and after a restart.
- Menu opens each of the five pages, the coin opens the Mart, and a swap or a purchase there is in the save.
- The ball and the palette's "hide / show" stay in step.
- `npm test` passes, and `npm run e2e -- install connect button strip-signs windows` prints `ok` for each. [e2e/README.md](e2e/README.md) says what these runs need.
