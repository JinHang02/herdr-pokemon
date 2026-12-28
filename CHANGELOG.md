# Changelog

## Unreleased

- Pokémon Journey as a mod for the Herdr desktop app, from [the one for Claude Code](https://github.com/JinHang02/claude-code-pokemon): the strip under the terminals, every screen and every command.
- Your party, the Pokédex, the PC Box, the Mart and a map of the regions have a window of their own. Menu on the strip opens into the five, and stays open for a moment when the pointer slips off. A right click on the Poké Ball, the palette and `dex`, `box` and `mart` in the command box open them too. It works by mouse and by keys, with links from one to the next and back.
- The Party window shows your three with all you can do with each. An evolution you ask for in a window plays over it.
- Your money stands at the right of the strip, with what you just earned beside it.
- In the PC Box window you find a Pokémon by its name or nickname and swap it into the party by a click, a key or a drag. In a window's search, Enter goes to the first one found. Undo takes back the last swap or move.
- The Pokédex window shows how far each region is, the family of each Pokémon and how it evolves, and where to look for one you miss. The Mart shows what an item does for yours. The map has the tickets, the crossing and the first partners.
- The windows have large pictures of Pokémon and items, loaded when they are first seen, 100 MB at most. All 43 items have their real pictures.
- Wild Pokémon wait while a window is open. A window takes the game's last message off the screen, and tells it again after it closes when there was no time to read it.
- From the windows a Pokémon evolves without a net too: what evolves into what is in the mod.
- Computers that share a party have to be updated together: see docs/UPDATE.md.
- The mod says when there is a newer version: it looks on GitHub once a day, and a click on the message copies the line to paste to an agent. It installs nothing by itself. "Pokemon: about" says which version is here, and "Pokemon: update check on / off" turns the look off.
- Guides for agents, each with one line to paste: docs/INSTALL.md, UPDATE.md, MIGRATE.md, SHARE.md and UNINSTALL.md. docs/PLAY.md is for the person who plays.
- Every agent Herdr shows feeds the party. Claude Code, Codex and Pi can be connected for more: tests, pushes, installs. Codex and Pi were tried with the real programs: with Codex, failed and long commands are told right, and with several open each one's calls go to its own terminal.
- Claude Code, once connected, earns for each finished reply, also while it has background jobs. Commits are found once a minute during a turn, for every agent.
- Tests that a subagent ran and that passed earn as the agent's own do, 5 XP and ₽50, and the party cheers: one run in 5 minutes at most for each terminal. For that the agent has to be connected.
- More ways to run tests earn: `node --test`, Django, Swift, `just`, Bazel, Turborepo, Nx, Rails, CTest, `npm exec` and `node --run`, a runner behind options such as `npx -y` or `uv run --extra dev`, or behind `uvx` or `pipx run`, one that yarn, pnpm, coverage or nyc starts, one behind `nice -n 15` or `timeout -k 5 60`, in a loop or an `if`, and Maven, Gradle and tox behind a pipe. On Windows so do `.\gradlew.bat`, `npm.cmd` and `py -m pytest`. A run in which every test was skipped, or that only lists them, earns nothing.
- "Pokemon: add to my layout" and "Pokemon: remove from my layout", and a Poké Ball that hides the strip.
- Runs on Windows too, with Git for Windows; the windows haven't been tried there yet. What the mod says suits each system: "computer", not "Mac", and your system's own keys.
- One party on several computers that Herdr connects: "Pokemon: share this party", "use a shared party" and "stop sharing". While the computer that keeps it can't be reached, the strip says so and the Pokémon wait there. The XP and ₽ your agents earn meanwhile are saved and paid once when it is back.
- EVOLVE in the menu names the form it gives, such as Weezing (Galar) with the region set to Galar, and gives that one.
- The Bag in the menu names the form a stone gives in your region, such as Raichu (Alola).
- The menu's search finds Mr. Mime, Flabébé, Ho-Oh and Nidoran♀ however you type them, and `add unown ?` and `!` bring those two.
- A click on a Pokémon beside the open Mart or a question no longer opens its menu later by itself.
- With an empty party a wild Pokémon has its normal size, and after `restart yes` the old party is gone from the strip at once.
- A shiny Pokémon stays shiny when the site with the pictures is busy, and the message says so and to try again in a minute.
- A Poké Ball flies, falls and wobbles smoothly, and a wild Pokémon steps out, breaks free and runs the same way: Herdr moves them between the game's pictures, of which a throw now has 20 a second instead of 10.
- The ball wobbles on until the catch is saved, so "Gotcha!" is always true, and a catch that can't be saved gives the Pokémon back.
- A thrown ball flies at once, and a visitor can be aimed at as soon as it stands still, however slow the network is.
- Tests pay only when nothing in what they print looks like a failure: not one before a later pass, nor when a pipe cut the failures away, nor when no test ran.
- Wild Pokémon still come after the computer's clock was set back, and time together counts once on two computers whose clocks differ.
- A new landscape and a new pose take Herdr a few short drawings and no longer one long one, over which a slow computer stumbled. Rain, snow and the glints on a lake come in a moment after their landscape.
- The weather no longer comes round every 11 days: for a year at a time, an hour of the day could have fog on every third day and never rain.
- With a full PC Box, an open menu and a catch are as quick as with an empty one.
- The game starts too when Herdr was held up in the middle of its very first start, and never waits for ever for the computer with the shared party while that one answers.
- A change made in a window is known as saved also when its answer was lost and many more were made on other computers meanwhile.
