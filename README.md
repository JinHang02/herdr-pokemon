# Pokémon Journey for Herdr

Your Pokémon walk in a strip under your terminals in the [Herdr](https://herdr.dev) desktop app. They run while your coding agents work, earn XP for finished turns and commits, evolve, and meet wild Pokémon on the way.

![Pikachu, Charmander and Eevee in a strip under a terminal in Herdr, with Menu open into its five pages at the left, the money at the right, and a Poké Ball at the right end of the status row](preview.png)

- **One party for every agent** that Herdr shows: Claude Code, Codex, Pi and any other.
- **A whole little game:** levels, evolutions, wild Pokémon to catch, 48 items, and windows for your party, the Pokédex, the PC Box, the Mart and a map of eight regions.
- **Day and night, weather and the real phase of the moon** behind them.

![The menu of a Pikachu that was clicked: summary, item, pet, evolve, swap, nickname, move to PC, release](docs/menu.png)

## Install, and the other guides

Paste this to an agent in Herdr, on the computer whose Herdr should show the Pokémon:

```text
Install the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/INSTALL.md
```

There is a guide for each task. It begins with the line to paste, and works by hand too.

| I want to                                                                                        | Guide                          |
| ------------------------------------------------------------------------------------------------ | ------------------------------ |
| install the mod                                                                                  | [Install](docs/INSTALL.md)     |
| get the newest version; the party stays                                                          | [Update](docs/UPDATE.md)       |
| bring my party over from the [Claude Code mod](https://github.com/JinHang02/claude-code-pokemon) | [Migrate](docs/MIGRATE.md)     |
| play with one party on several computers                                                         | [Share](docs/SHARE.md)         |
| take the mod off, and keep my Pokémon or not                                                     | [Uninstall](docs/UNINSTALL.md) |

**You need** the [Herdr](https://herdr.dev) desktop app, opened at least once. On a Mac it needs Apple silicon. The mod was tried with Herdr 0.1.21 on a Mac, and on a Windows PC all but the five windows. It is made for Linux too, but wasn't tried there. On Windows it needs [Git for Windows](https://gitforwindows.org), and it doesn't work with Herdr set to use WSL.

**What it does on your computer:** it looks for new commits with `git log`, keeps its save and pictures in folders of its own, and loads pictures of Pokémon and items, and how they evolve, from four sites. Once a day it looks on GitHub whether there is a newer version, and says so once: a click copies the line that updates it, and it installs nothing by itself. You can turn that off. It sends nothing about you or your work, and changes your layout or an agent's settings only after you say yes. [What is recorded](docs/INSTALL.md#what-is-recorded) and [what is loaded](docs/INSTALL.md#what-is-loaded-from-the-net) have the details.

## Play

| Do this                                                       | And                                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------- |
| Click a Pokémon                                               | its menu opens: summary, items, pet, evolve, nickname, PC Box |
| Click a wild Pokémon                                          | you throw a Poké Ball, or a better one you bought             |
| Click one of yours while a wild one is there                  | its moves come up: weaken the wild one to catch it easier     |
| Point at **Menu** on the strip                                | your Party, the Pokédex, the PC Box, the Mart and the map     |
| Click the Poké Ball in the status row, if your layout has one | the strip hides or shows; the agents still earn XP            |
| Type `help` in **Pokemon…**                                   | every command there is                                        |

**Pokemon…** and the mod's other commands are in Herdr's command palette: ⇧⌘P on a Mac, Ctrl+Shift+P elsewhere. [How to play](docs/PLAY.md) has catching, the five windows and their keys.

![The PC Box window: a grid of Pokémon with their pictures and levels, and beside it Kakuna from the party, with tiles to evolve it, give it an item or a Rare Candy](docs/box.png)

Every agent that Herdr lists feeds the party, with nothing to set up: 2 XP for a finished turn and 10 for a commit, for each Pokémon in the party. Claude Code, Codex and Pi [can be connected](docs/INSTALL.md#5-connect-the-agents-if-they-want) for more: 5 XP when tests pass, and a party that reacts to failures, pushes, installs and more.

## Limits

- It costs some CPU while you can see it. On a MacBook Pro with an M2 Pro we measured about 5% of one core while the party sleeps, 12% while it is at work and 15% when it rains too, and under 1% while it is hidden. With a wild Pokémon there it is about 25%, and up to 40% in a fight or while a ball flies.
- The strip is in the layouts you added it to. While another layout is shown, the game stands still, and only what connected agents do is paid, once you are back.
- Each computer has a party of its own, unless you [share one](docs/SHARE.md).
- There are a few [more limits](docs/INSTALL.md#more-limits).

## Contribute

Change `src/`: `npm run build` makes `mods/pokemon` from it. Only `mod.json` and `version.txt` in it, and `mods/pokemon-add`, are changed by hand; [RECIPE.md](RECIPE.md#watch-out) says when to raise the version. With Node.js 26, run `npm run build`, `npm test` and `npx prettier@3.9.9 --check .`, then commit `src/` and `mods/`. [e2e/README.md](e2e/README.md) has the tests in a real Herdr, and [RECIPE.md](RECIPE.md) how the mod is made.

## Credits

- Sprites: [pokemon-colorscripts](https://gitlab.com/phoneybadger/pokemon-colorscripts) by phoneybadger (MIT), built from [PokéSprite](https://github.com/msikma/pokesprite)
- Item pictures: [PokeAPI/sprites](https://github.com/PokeAPI/sprites), PokéSprite, and [PokéRogue assets](https://github.com/pagefaultgames/pokerogue-assets) by Pagefault Games ([CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)). Linking Cord, Black Augurite, Peat Block, Scroll of Darkness and Scroll of Waters are changed from PokéRogue assets and stay under CC BY-NC-SA 4.0.
- Window artwork: Pokémon HOME renders, official artwork and item pictures, downloaded from [PokeAPI/sprites](https://github.com/PokeAPI/sprites) while the mod runs; © Nintendo, Creatures Inc. and GAME FREAK Inc.
- Evolutions: [PokeAPI](https://pokeapi.co)

This is an unofficial, free fan project. It's not affiliated with, endorsed or sponsored by Nintendo, Game Freak, Creatures Inc. or The Pokémon Company. Pokémon and all related names are trademarks of their respective owners. The Pokémon sprites are not in the mod: it downloads them while it runs. The small item pictures are in it. Images of Pokémon and items are © Nintendo, Creatures Inc. and GAME FREAK Inc.

The [MIT license](LICENSE) covers the code only, not the pictures.
