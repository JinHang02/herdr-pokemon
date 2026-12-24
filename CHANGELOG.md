# Changelog

## Unreleased

- Pokémon Journey as a mod for the Herdr desktop app, from [the one for Claude Code](https://github.com/JinHang02/claude-code-pokemon): the strip under the terminals, every screen and every command.
- Guides for agents, each with one line to paste: docs/INSTALL.md, UPDATE.md, MIGRATE.md, SHARE.md and UNINSTALL.md.
- Every agent Herdr shows feeds the party. Claude Code, Codex and Pi can be connected for more: tests, pushes, installs. Codex and Pi were tried with the real programs: with Codex, failed and long commands are told right, and with several open each one's calls go to its own terminal.
- Claude Code, once connected, earns for each finished reply, also while it has background jobs. Commits are found once a minute during a turn, for every agent.
- "Pokémon: add to my layout" and "Pokémon: remove from my layout", and a Poké Ball that hides the strip.
- Windows, with Git for Windows.
- One party on several Macs that Herdr connects: "Pokémon: share this party", "use a shared party" and "stop sharing". While the Mac that keeps it can't be reached, the strip says so and the Pokémon wait there.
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
- Wild Pokémon still come after the computer's clock was set back, and time together counts once on two Macs whose clocks differ.
- The weather no longer comes round every 11 days: for a year at a time, an hour of the day could have fog on every third day and never rain.
- With a full PC box, an open menu and a catch are as quick as with an empty one.
- The game starts too when Herdr was held up in the middle of its very first start, and never waits for ever for the Mac with the shared party while that one answers.
- A change made in a window is known as saved also when its answer was lost and many more were made on other Macs meanwhile.
