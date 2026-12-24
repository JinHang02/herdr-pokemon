# Install the mod: for an agent

For an agent that installs or updates [Pokémon Journey for Herdr](../README.md) for a person, on a Mac or a Windows PC. Paste this to one, on the computer whose Herdr should show the Pokémon:

```text
Clone https://github.com/JinHang02/herdr-pokemon, or run git pull in your copy of it. Read docs/INSTALL.md there and follow it to install the mod for me.
```

## Rules

- Write only to `mods/pokemon` and `mods/pokemon-add` in Herdr's folder, `~/.config/herdr-app`, or where `HERDR_APP_HOME` says. Never write to its `data` or `layouts`: the first holds the person's Pokémon.
- Don't rename the two folders. The mod finds itself by their names.
- **The person answers every Pokémon window**, and chooses what is written here in bold in Herdr's palette (⇧⌘P on a Mac, Ctrl+Shift+P on Windows). Tell them what to choose, then wait. The palette spells the names without the accent: **Pokemon: …**.
- The person quits and opens Herdr. The terminals keep running meanwhile, and you in one of them.
- If the clone is refused, ask the person to sign in to GitHub (`gh auth login`). If `git` or `python3` asks to install developer tools on a Mac, ask them to accept, then wait.
- If a check doesn't hold, stop and tell the person what you saw.

## 1. Look first

This only reads. The commands of this page are for a terminal inside Herdr.

1. `herdr-app status` answers: Herdr is open. If the command isn't found, ask the person to install the [Herdr](https://herdr.dev) desktop app and to open it once.
2. Herdr's folder has a `mods` folder. If not, Herdr was never opened: ask the person to open it.
3. Is `mods/pokemon` there already? Ask the person whether they ever added the strip. If they did, this is an [update](#update): skip items 4 and 5, do step 2, then go on at step 2 of Update. If they didn't, go on here.
4. **On Windows only:** `git --exec-path` must end in `/libexec/git-core`, as `C:/Program Files/Git/mingw64/libexec/git-core` does. If it doesn't, the person needs [Git for Windows](https://gitforwindows.org) with its usual settings, and has to open Herdr again after installing it. Ask the person whether Herdr is set to use WSL. If it is, stop: the mod doesn't work with it.
5. Has the person played the [Claude Code mod](https://github.com/JinHang02/claude-code-pokemon) on this computer? The game brings that party over as soon as the strip is there. So do [step 1 of MIGRATE.md](MIGRATE.md#1-look-at-both-saves) before step 3, then come back here. If it finds no Pokémon in Claude Code's files, or a DAMAGED `store.json` of Herdr's own with no strip yet, that is no reason to stop: go on with step 2. If it says to stop for anything else, stop.

## 2. Copy the two folders

In the folder of the clone. On a Mac:

```sh
git switch main && git pull
cp -R mods/pokemon mods/pokemon-add "${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/"
```

On Windows, in PowerShell:

```powershell
git switch main; git pull
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { "$HOME\.config\herdr-app" }
Copy-Item -Recurse -Force mods\pokemon, mods\pokemon-add "$app\mods\"
```

**Check:** `mods/pokemon/main.js` and `mods/pokemon-add/mod.json` are in Herdr's folder, and `herdr-app status` shows no error of `pokemon`.

## 3. The person adds the strip

Ask them to choose **Pokémon: add to my layout**, to read what goes into which file, and to choose **Yes, add**. If they use one of Herdr's own layouts, the window makes a copy of it and shows that.

**On Windows**, ask them to quit Herdr and to open it again now, once. Until then a turn can be paid twice.

**Check:** ask the person if they see the strip under the terminals. It downloads pictures at the first start, which can take a minute. If it shows a message instead, tell them what it says; it names what is missing.

## 4. Their Pokémon

One of these follows:

- **"Brought your party over from Claude Code."** Do step 4 of [MIGRATE.md](MIGRATE.md#4-check) to check that everyone came along.
- **The strip shows a party that Herdr had before.** Nothing is brought over. If they also played in Claude Code, go on with [step 3B of MIGRATE.md](MIGRATE.md#3-bring-the-party-over).
- **The strip asks for a first partner.** If they never played in Claude Code, they choose one. If they did play there, they choose none, and you go on with [MIGRATE.md](MIGRATE.md).
- **They want the party that a Mac of theirs keeps:** they choose no partner. Go on with [Use one party on several Macs](../README.md#use-one-party-on-several-macs).

## 5. Connect the agents, if they want

It is optional and needs Node.js 22.18 or newer (`node --version`). With it the party reacts to tests, pushes and installs of Claude Code and Codex; on Windows, of Claude Code only. Ask the person to choose **Pokémon: connect agents** and to answer it: it changes their agent's own settings file, so don't do that yourself.

## 6. Tell the person

- The strip is in the layout they added it to. The Poké Ball in the status row hides and shows it; so does **Pokémon: hide / show**.
- A click on a Pokémon opens its menu. **Pokémon…** in the palette opens a box for commands: `party`, `mart`, `help`.
- Finished turns and commits of any agent earn XP. Pokémon that glow gold are ready to evolve.
- What you did, and what is left for them to do.

## Update

1. Do steps 1 and 2 above. The Pokémon stay: they aren't in these folders.
2. Ask the person to quit Herdr and to open it again.
3. If they [share a party](../README.md#use-one-party-on-several-macs), tell them to update their other computers too.
4. **Check:** `herdr-app status` shows no error of `pokemon`, and the person sees the strip with their Pokémon. If they never added the strip, don't stop: go on with step 3.
