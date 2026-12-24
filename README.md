# Pokémon Journey for Herdr

Your Pokémon walk in a strip under your terminals in the [Herdr](https://herdr.dev) desktop app. They run while your coding agents work, earn XP for finished turns and commits, evolve, and meet wild Pokémon on the way.

![Pikachu, Charmander and Eevee in a strip under a terminal in Herdr, with a Poké Ball at the right end of the status row](preview.png)

- **One party for every agent:** Claude Code, Codex and any other agent that Herdr shows.
- **A whole little game:** levels, evolutions, 43 items, a PokéMart, a PC box, a Pokédex and travel to other regions.
- **Day and night, weather and the real phase of the moon** behind them.

![The menu of a Pikachu that was clicked: summary, item, pet, evolve, nickname, move to PC, release](docs/menu.png)

## Install

You need a Mac or a Windows PC with the [Herdr](https://herdr.dev) desktop app, opened at least once. It was tried with Herdr 0.1.21. On Windows, see [Windows](#windows) for what differs.

### 1. Get the mod

On a Mac, in a terminal:

```sh
git clone https://github.com/JinHang02/herdr-pokemon.git
cd herdr-pokemon
cp -R mods/pokemon mods/pokemon-add ~/.config/herdr-app/mods/
```

Or let an agent do it, on a Mac or a PC. It follows [a guide of its own](docs/INSTALL.md), which also covers updates. Paste this to one in Herdr:

```text
Clone https://github.com/JinHang02/herdr-pokemon, or run git pull in your copy of it. Read docs/INSTALL.md there and follow it to install the mod for me.
```

Herdr sees the folders at once; no restart.

### 2. Add the strip

In Herdr:

1. Open the command palette (⇧⌘P) and choose **Pokémon: add to my layout**. The palette spells the names without the accent: **Pokemon: …**.
2. Read what goes into which file, and choose **Yes, add**. No is chosen first, and nothing is written before a yes.

Herdr's own layouts can't be changed. If you use one, the dialog makes a copy of it, shows the copy and adds the strip there.

### 3. Connect Claude Code or Codex, if you use them

Choose **Pokémon: connect agents** in the palette. It's optional: [Agents](#agents) says what it adds.

### Update

On a Mac, in the `herdr-pokemon` folder:

```sh
git pull
cp -R mods/pokemon mods/pokemon-add ~/.config/herdr-app/mods/
```

Then quit Herdr and open it again. Your terminals keep running.

Or paste the text of [step 1](#1-get-the-mod) to an agent again.

Your party stays. It isn't in these folders.

### Your party

- **You have the Claude Code mod:** your party comes along by itself the first time the game starts. Its save is only read. From then on the two are separate. [Move a party from Claude Code to Herdr](docs/MIGRATE.md) has the steps, also for when Herdr has a party already. An agent can follow it for you, on a Mac or a PC.
- **You start fresh:** the game asks you to choose your first partner: Bulbasaur, Charmander or Squirtle.
- **You use Herdr on several Macs:** each has a party of its own, until you [share one](#use-one-party-on-several-macs).

### Windows

You also need [Git for Windows](https://gitforwindows.org), with its usual settings: the mod runs its small commands with the `sh` that comes with it.

1. Get the mod, in PowerShell:

   ```powershell
   git clone https://github.com/JinHang02/herdr-pokemon.git
   cd herdr-pokemon
   New-Item -ItemType Directory -Force $HOME\.config\herdr-app\mods
   Copy-Item -Recurse -Force mods\pokemon, mods\pokemon-add $HOME\.config\herdr-app\mods\
   ```

2. Add the strip, as in [step 2](#2-add-the-strip) above. The palette opens with Ctrl+Shift+P.
3. **Quit Herdr and open it again, once.** Your terminals keep running. Until then two copies of the game can run side by side, and a turn can be paid twice.

To update, run `git pull` and the `Copy-Item` line again, then quit Herdr and open it again.

To remove it, follow [Remove it](#remove-it), with this for its step 4:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $HOME\.config\herdr-app\mods\pokemon, $HOME\.config\herdr-app\mods\pokemon-add, $HOME\.config\herdr-app\mods\pokemon-pictures
```

Good to know:

- Where this README or the mod says "Mac", a PC works too: it can use a party that a Mac shares. The steps in **System Settings** and those marked for a Mac are for Macs only.
- **Connect agents** works with Claude Code, for the commands it runs with Bash and with PowerShell. Codex can't be connected on Windows: it runs hooks in a way the mod's don't work with. Its finished turns and commits still earn XP.
- With Herdr set to use WSL, the mod doesn't work.

## Use one party on several Macs

You leave one Mac on, go home, and open Herdr on another. Both can show and play with the same Pokémon, items, ₽ and Pokédex. One Mac keeps the party, and the others use it over the connection Herdr already has.

### 1. Pick the Mac that keeps the party

Take the one that stays on. All Macs then play its party: two parties can't be merged, but each Mac's own is kept aside. Below, `studio` stands for this Mac. Use its real name in the commands.

Do this while you sit at it:

- Turn on **System Settings → General → Sharing → Remote Login**. The panel shows how to reach it, such as `ssh you@studio.local`.
- Keep it plugged in and awake. On a MacBook: **System Settings → Battery → Options → Prevent automatic sleeping on power adapter when the display is off**, and leave the lid open. On a desktop Mac: **Energy → Prevent automatic sleeping when the display is off**. The screen may go dark or be locked.

An address that ends in `.local` works only in the same network. To use the party from elsewhere, such as from home while `studio` is at work, take an address that works there, such as its name in your VPN.

An agent can do steps 2 and 3 on the other Macs for you. Put in your own address and name, then paste this to an agent in Herdr, on the Mac that will use the party:

```text
Read "Use one party on several Macs" in https://github.com/JinHang02/herdr-pokemon. Do only its steps 2 and 3, only on this Mac. The Mac that keeps the party: address you@studio.local, name studio. If these are still the README's examples, ask me for the real ones; never guess. First run `hc machine ls`: if that Mac is listed, don't add it again. Give me every command that may ask something (ssh, `hc machine add`, `hc machine login`) to run myself, and wait. Never answer a question or type a password for me, make or change ssh keys or ssh settings, or skip ssh's host key check. I add the strip and answer every Pokémon window myself. Don't run Herdr's share, use, stop, quit or restart, and don't touch ~/.config/herdr-app/data. If something differs from the README, stop and tell me what you saw. At the end, tell me what is left to do on which Mac, installing the mod on the other one included.
```

### 2. Install the mod on each Mac

Follow [Install](#install) on every Mac where you open the Herdr app, or [Update](#update) where the mod is already. You have the right version when the palette lists **Pokémon: share this party**. A server you only connect to needs nothing; its agents earn if the Mac that keeps the party is connected to it too.

### 3. Connect the other Macs to it

On each other Mac, in a terminal inside Herdr:

1. Run `ssh you@studio.local` once. Say `yes` to the question about the host key, log in, then type `exit`. If this doesn't work, Herdr can't connect either.
2. Add it, and look at the list:

   ```sh
   hc machine add you@studio.local --name studio
   hc machine ls
   ```

If macOS asks whether Herdr or `herdr-core` may find devices on your local network, choose Allow. Go on when the list says `connected`. If it says that it needs a login, run `hc machine login studio`. You can also add it under **Settings → Machines**.

### 4. Share the party

On `studio`, with the strip or the Poké Ball in sight, open the command palette (⇧⌘P), choose **Pokémon: share this party**, then **Yes, share**. Herdr closes and comes back by itself; your agents and terminals keep running. A message says "Your party is shared."

### 5. Use it on the other Macs

On each of them, also with the strip or the Poké Ball in sight, choose **Pokémon: use a shared party**. If the strip asks a new Mac for a first partner, you don't have to choose one. The window shows whose party it is, such as `studio · Squirtle, Persian, Geodude · 8 in the box`. Choose **Yes, use it**. If more than one Mac shares, **No** shows the next one. Herdr restarts here too, and a message says "This Mac now plays with the party on studio."

![The window “Use the party on den”: Squirtle, Persian, Geodude, 8 in the box, with the buttons No and Yes, use it](docs/share.png)

In the picture the Mac that keeps the party is called `den`.

It worked when both Macs show the same Pokémon and the same ₽. What you do on one shows on the other within about 15 seconds.

### Good to know

- **This Mac's own party is kept.** It is put aside when you use a shared one, and comes back with **Pokémon: stop sharing**.
- **"Waiting for studio":** that Mac is off, asleep or can't be reached. Your Pokémon are safe there. The strip comes back by itself; until then this Mac's agents earn nothing. If `studio` is on, `hc machine ls` tells why.
- **"studio needs a login":** run `hc machine login studio`. If your ssh key has a passphrase, on a Mac `ssh-add --apple-use-keychain ~/.ssh/id_ed25519` (or your key's name) before that saves you from typing it each time.
- **After `studio` restarts**, such as for a macOS update, someone has to log in there and open Herdr before its agents earn again. To choose the time yourself, turn off **System Settings → General → Software Update → Automatic Updates → Install macOS updates**.
- **XP:** each Mac pays for the agents that run on it, so nothing is paid twice. For that the Herdr app must be open on it, with the strip or the Poké Ball in its layout. A locked screen is fine. [Connect agents](#agents) on each Mac by itself.
- **Each Mac has its own** strip size, `off` and wild Pokémon. The region is the same everywhere.
- **Another address or name:** `hc machine rm studio`, then add it again with the new address; or `hc machine rename studio den`. A name has small letters, digits, `-`, `_` and `.`, and no spaces. The party is found again.
- **Update** the mod on all Macs together.
- **Stop:** **Pokémon: stop sharing** on a Mac that uses the party gives it its own one back. On the Mac that keeps it, the party stays there alone. Do this before you remove the mod from a Mac.
- **You stopped on a Mac while `studio` was away?** Then `studio` doesn't know, and doesn't pay for that Mac's agents. Choose **Pokémon: stop sharing** and then **Pokémon: share this party** on `studio` once.

### Move the party to another Mac by hand

These steps are for a Mac. For when `studio` is gone for good, or another Mac should keep the party. Each Mac that uses the party has a copy of it, made at each start and once an hour.

1. If `studio` still works: quit and open Herdr on the new Mac and wait for your Pokémon, which makes a fresh copy. Then choose **Pokémon: stop sharing** on `studio`, and don't play or let agents work in between. Without `studio`, the copy can be an hour old or more.
2. On the new Mac choose **Pokémon: stop sharing**, wait until Herdr is back, then quit it.
3. In the Terminal app, put this Mac's own party aside and the copy in its place:

   ```sh
   cd ~/.config/herdr-app/data/pokemon && test -f shared.json.last &&
     mv store.json "own-party-$(date +%Y%m%d-%H%M%S).json" && cp shared.json.last store.json
   ```

4. Open Herdr, check your Pokémon, then choose **Pokémon: share this party**. On every other Mac choose **Pokémon: stop sharing**, then **Pokémon: use a shared party** again.

## Play

| Do this                               | And                                                           |
| ------------------------------------- | ------------------------------------------------------------- |
| Click a Pokémon                       | its menu opens: summary, items, pet, evolve, nickname, PC box |
| Click a wild Pokémon                  | you throw a Poké Ball                                         |
| Click the ₽ sign                      | the PokéMart opens                                            |
| Click the region's sign               | the ferry tickets open                                        |
| Drag the strip's upper edge           | it snaps to small or normal                                   |
| Click the Poké Ball in the status row | the strip hides or shows; the agents still earn XP            |

The status row is the thin row at the bottom of the window or the sidebar, if your layout has one.

In the menus the arrow keys choose, Enter presses and Escape closes. XP brings ₽ too (10 for each XP), to spend in the PokéMart. Wild Pokémon turn up by themselves.

When a Pokémon glows gold, it is ready to evolve: click it and choose EVOLVE. With `evolve auto` in the command box they evolve by themselves.

While the strip can't be seen (hidden, behind another window, or on a locked screen), XP and time together go on, and wild Pokémon wait. Hiding the strip, or `off` in the command box, stops all motion; `on` brings your Pokémon back.

### Commands

The palette has these. It spells them **Pokemon**, so that they are found as you type:

- **Pokémon…**: a box for commands. Try `party`, `evolve pikachu`, `bag`, `mart`, `dex pikachu` and `box`. `add pikachu`, or any other name, brings that Pokémon into the party while it has fewer than three. Then `buy thunder-stone` and `give thunder-stone pikachu`. `help` lists them all.
- **Pokémon: hide / show**, **switch size**, **about**
- **Pokémon: connect agents**, **disconnect agents**
- **Pokémon: add to my layout**, **remove from my layout**
- **Pokémon: share this party**, **use a shared party**, **stop sharing**: [one party on several Macs](#use-one-party-on-several-macs)

No key is set for the box. In Herdr's `keys.json` you can give one to `mod.open:pokemon`.

## Agents

Every agent that Herdr lists feeds the party, with nothing to set up: 2 XP for a finished turn and 10 for a commit, for each Pokémon in the party.

**Pokémon: connect agents** adds more for Claude Code and Codex. The party cheers when tests pass (5 XP), faints when they fail, and reacts to pushes, installs, conflicts and more. Claude Code's turns are then paid at each finished reply, while it has background jobs too. It needs Node.js 22.18 or newer. The dialog shows the entries it adds to the agent's own file, and asks for each agent. Codex also has to trust them: type `/hooks` in Codex.

Claude Code was tried in one short live session (2.1.355: a test run and a commit). Codex was tried only with the messages its documentation describes.

### What is recorded

- For any agent on this Mac, the mod runs `git log` in its folder when a turn ends, and once a minute while one goes on, to find new commits. The save keeps the ids of the last 200, and nothing else of them.
- A connected agent also tells a script on your Mac each shell command and its result, subagents and compactions; Claude Code tells it failed edits and each finished reply too. The script keeps none of the text, only what happened (such as "tests passed" or a finished reply), when, in which terminal, failures in a row and a commit's short id.
- The notes are in `~/.local/state/pokemon-herdr`, your save in `~/.config/herdr-app/data/pokemon`. Beside it is a copy (`store.json.last`), made at each start and once an hour: should the save ever be damaged, the game goes on from that and tells you.
- If you share a party, Herdr on the main Mac keeps it, and the Macs that use it read and write it: Pokémon, items, ₽, Pokédex, journey, how much XP each Mac earned and when, and an id for each Mac. No folder, command, commit or prompt is in it. Each Mac also has `shared.json.last` (a copy) and `request.json` (the last request, often the whole party) beside your save.
- Apart from a party you share with your own Macs, the mod sends nothing about you or your work. It downloads sprites and Pokémon data from gitlab.com and pokeapi.co. The two sites see which Pokémon are asked for.

## Remove it

Show the strip first (**Pokémon: hide / show**): with neither it nor the Poké Ball in sight, Herdr doesn't pass these commands on, and nothing happens.

1. **Pokémon: stop sharing**, if you share a party. Wait until Herdr is back and says that the party is no longer shared, or that this Mac's own is back. Herdr on the main Mac still keeps the last shared copy after that.
2. **Pokémon: disconnect agents**, if you connected any. Only the mod can take its entries out for you.
3. **Pokémon: remove from my layout**, in each layout that has the strip. This also deletes the pictures the mod drew.
4. Delete the folders, on a Mac with:

   ```sh
   rm -rf ~/.config/herdr-app/mods/pokemon ~/.config/herdr-app/mods/pokemon-add ~/.config/herdr-app/mods/pokemon-pictures
   ```

Your save and the notes stay. Delete `~/.config/herdr-app/data/pokemon` and `~/.local/state/pokemon-herdr` yourself if you want them gone. A copy of Herdr's layout stays too: go back to Herdr's own with Ctrl+Shift+L, which steps through your layouts, then delete the copy (`main-copy.json` or the like) in `~/.config/herdr-app/layouts`.

## Limits

- It costs some CPU while you can see it. On a MacBook Pro with an M2 Pro we measured about 5 to 8% of one core while the party strolls, 9 to 15% while it runs (most in rain), and under 1% while it is hidden. The Poké Ball hides it.
- The strip is in the layouts you added it to. While another layout is shown, the game stands still, and only what connected agents do is paid, once you are back.
- Unless you connect the agent, only commits in the folder it was started in count: not those in another worktree or a submodule.
- Claude Code shows as working in Herdr for as long as it has background jobs. Unless you connect it, all its replies till then count as one turn.
- A `claude -p` run from a connected agent's terminal is paid as a reply of its own.
- The party lives on the Mac whose Herdr window you look at. Other machines connected to that Herdr need nothing installed. If you open the Herdr app on two Macs, each has a party of its own, unless you [share one](#use-one-party-on-several-macs).
- Commits and connected agents count on the Mac they run on, with the Herdr app open there. Agents on machines without the mod earn XP for their turns; with a shared party, only those the main Mac is connected to.
- A Mac that uses a shared party reads it every 10 seconds: about 3 MB an hour for a small party, 120 MB with a full PC box.
- Codex doesn't say whether a command failed, so some failed tests, builds and linters go unnoticed.
- Herdr sends a mod's commands only to its parts in sight. "Switch size", "about", "connect", "disconnect" and "remove from my layout" need the strip or the Poké Ball in sight. "Hide / show" works whenever the strip is in the layout.
- The Poké Ball needs a row at the bottom of the window or the sidebar. Herdr's own layouts have none: use "hide / show" there.
- If the strip is inside a column you hid, "show" can't bring it into sight. Show the column first.

## Contribute

Change `src/`, never `mods/`: it is built from `src/`. With Node.js 26, run `npm run build` and `npm test`, then commit both folders.

## Credits

- Sprites: [pokemon-colorscripts](https://gitlab.com/phoneybadger/pokemon-colorscripts) by phoneybadger (MIT), built from [PokéSprite](https://github.com/msikma/pokesprite)
- Item pictures: [PokeAPI/sprites](https://github.com/PokeAPI/sprites), PokéSprite, and [PokéRogue assets](https://github.com/pagefaultgames/pokerogue-assets) by Pagefault Games ([CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)). Linking Cord, Black Augurite, Peat Block, Scroll of Darkness and Scroll of Waters are changed from PokéRogue assets and stay under CC BY-NC-SA 4.0.
- Evolutions: [PokeAPI](https://pokeapi.co)

This is an unofficial, free fan project. It's not affiliated with, endorsed or sponsored by Nintendo, Game Freak, Creatures Inc. or The Pokémon Company. Pokémon and all related names are trademarks of their respective owners. The Pokémon sprites are not in the mod: it downloads them while it runs. The small item pictures are in it. Images of Pokémon and items are © Nintendo, Creatures Inc. and GAME FREAK Inc.

The [MIT license](LICENSE) covers the code only, not the pictures. The tests are described in [e2e/README.md](e2e/README.md).
