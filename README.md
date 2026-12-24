# Pokémon Journey for Herdr

Your Pokémon walk in a strip under your terminals in the [Herdr](https://herdr.dev) desktop app. They run while your coding agents work, earn XP for finished turns and commits, evolve, and meet wild Pokémon on the way.

![Pikachu, Charmander and Eevee in a strip under a terminal in Herdr, with a Poké Ball at the right end of the status row](preview.png)

- **One party for every agent:** Claude Code, Codex and any other agent that Herdr shows.
- **A whole little game:** levels, evolutions, 43 items, a PokéMart, a PC box, a Pokédex and travel to other regions.
- **Day and night, weather and the real phase of the moon** behind them.

![The menu of a Pikachu that was clicked: summary, item, pet, evolve, nickname, move to PC, release](docs/menu.png)

## Tasks

Copy a line and paste it to an agent in Herdr, on the computer it is for. The guide behind it is for the agent, and for you if you'd rather do it by hand.

**Install:** [the guide](docs/INSTALL.md)

```text
Install the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/INSTALL.md
```

**Update:** [the guide](docs/UPDATE.md). Your party stays.

```text
Update the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/UPDATE.md
```

**Move from Claude Code:** [the guide](docs/MIGRATE.md). For a party you have in the [Claude Code mod](https://github.com/JinHang02/claude-code-pokemon).

```text
Move my Pokémon from Claude Code to the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/MIGRATE.md
```

**Use one party on several computers:** [the guide](docs/SHARE.md)

```text
Set up one Pokémon party for my computers with the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/SHARE.md
```

**Uninstall:** [the guide](docs/UNINSTALL.md). You choose whether your Pokémon are kept.

```text
Uninstall the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/UNINSTALL.md
```

## Before you install

- **You need** a Mac or a Windows PC with the [Herdr](https://herdr.dev) desktop app, opened at least once. It was tried with Herdr 0.1.21. On Windows you also need [Git for Windows](https://gitforwindows.org), and with Herdr set to use WSL the mod doesn't work.
- **It runs** `git log` in your agents' folders, to find new commits, and a few small commands of the system.
- **It reads** the Claude Code mod's save, once, to bring your party over. It never writes there.
- **It writes** its save, pictures and notes in folders of its own. Your layout, the settings of Claude Code or Codex, and Pi's extensions change only after you say yes to what is shown. [What is recorded](docs/INSTALL.md#what-is-recorded) has the details.
- **It downloads** sprites and Pokémon data from gitlab.com and pokeapi.co, and the windows' large pictures from cdn.jsdelivr.net or, when that has none to give, raw.githubusercontent.com. These sites see which Pokémon and items are asked for. Apart from a party you share with your own computers, the mod sends nothing about you or your work.

## Play

| Do this                               | And                                                           |
| ------------------------------------- | ------------------------------------------------------------- |
| Click a Pokémon                       | its menu opens: summary, items, pet, evolve, nickname, PC box |
| Click a wild Pokémon                  | you throw a Poké Ball                                         |
| Click the ₽ sign                      | the PokéMart opens                                            |
| Click the region's sign               | the ferry tickets open                                        |
| Drag the strip's upper edge           | it snaps to small or normal                                   |
| Click the Poké Ball in the status row | the strip hides or shows; the agents still earn XP            |

The status row is the thin row at the bottom of the window or the sidebar, if your layout has one. In the menus the arrow keys choose, Enter presses and Escape closes. XP brings ₽ too (10 for each XP), to spend in the PokéMart. Wild Pokémon turn up by themselves. When a Pokémon glows gold, it is ready to evolve: click it and choose EVOLVE. With `evolve auto` in the command box they evolve by themselves.

While the strip can't be seen (hidden, behind another window, or on a locked screen), XP and time together go on, and wild Pokémon wait. Hiding the strip, or `off` in the command box, stops all motion; `on` brings your Pokémon back.

The command palette (⇧⌘P, on Windows Ctrl+Shift+P) has these. It spells them **Pokemon**, so that they are found as you type:

- **Pokémon…**: a box for commands. Try `party`, `evolve pikachu`, `bag` and `dex pikachu`. `dex`, `box` and `mart` open their window. `add pikachu`, or any other name, brings that Pokémon into the party while it has fewer than three. Then `buy thunder-stone` and `give thunder-stone pikachu`. `help` lists them all. No key is set for the box. In Herdr's `keys.json` you can give one to `mod.open:pokemon`.
- **Pokémon: Pokedex**, **PC box**, **Mart**, **regions**: one window with the four of them. The signs on the strip and a right click on the Poké Ball open it too, and the same again closes it.
- **Pokémon: hide / show**, **switch size**, **about**, **connect agents**, **disconnect agents**, **add to my layout**, **remove from my layout**, **share this party**, **use a shared party**, **stop sharing**

## Agents

Every agent that Herdr lists feeds the party, with nothing to set up: 2 XP for a finished turn and 10 for a commit, for each Pokémon in the party.

**Pokémon: connect agents** adds more for Claude Code and Pi, and for Codex on a Mac. The party cheers when tests pass (5 XP), faints when they fail, and reacts to pushes, installs, conflicts and more. It is optional and needs Node.js 22.18 or newer: [how to connect them](docs/INSTALL.md#5-connect-the-agents-if-they-want).

## Limits

- It costs some CPU while you can see it. On a MacBook Pro with an M2 Pro we measured 4 to 5% of one core while the party sleeps, 9 to 11% while it is at work, and about 0.5% while it is hidden. The Poké Ball hides it.
- The strip is in the layouts you added it to. While another layout is shown, the game stands still, and only what connected agents do is paid, once you are back.
- Each computer has a party of its own, unless you [share one](docs/SHARE.md).
- Herdr sends a mod's commands only to its parts in sight. "Switch size", "about", "connect", "disconnect" and "remove from my layout" need the strip or the Poké Ball in sight. "Hide / show" works whenever the strip is in the layout. There are a few [more limits](docs/INSTALL.md#more-limits).

## Contribute

Change `src/`, never `mods/`: it is built from `src/`. With Node.js 26, run `npm run build` and `npm test`, then commit both folders.

## Credits

- Sprites: [pokemon-colorscripts](https://gitlab.com/phoneybadger/pokemon-colorscripts) by phoneybadger (MIT), built from [PokéSprite](https://github.com/msikma/pokesprite)
- Item pictures: [PokeAPI/sprites](https://github.com/PokeAPI/sprites), PokéSprite, and [PokéRogue assets](https://github.com/pagefaultgames/pokerogue-assets) by Pagefault Games ([CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)). Linking Cord, Black Augurite, Peat Block, Scroll of Darkness and Scroll of Waters are changed from PokéRogue assets and stay under CC BY-NC-SA 4.0.
- Window artwork: Pokémon HOME renders, official artwork and item pictures, downloaded from [PokeAPI/sprites](https://github.com/PokeAPI/sprites) while the mod runs; © Nintendo, Creatures Inc. and GAME FREAK Inc.
- Evolutions: [PokeAPI](https://pokeapi.co)

This is an unofficial, free fan project. It's not affiliated with, endorsed or sponsored by Nintendo, Game Freak, Creatures Inc. or The Pokémon Company. Pokémon and all related names are trademarks of their respective owners. The Pokémon sprites are not in the mod: it downloads them while it runs. The small item pictures are in it. Images of Pokémon and items are © Nintendo, Creatures Inc. and GAME FREAK Inc.

The [MIT license](LICENSE) covers the code only, not the pictures. The tests are described in [e2e/README.md](e2e/README.md).
