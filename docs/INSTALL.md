# Install the mod

For an agent that installs [Pokémon Journey for Herdr](../README.md) for a person, on a Mac or a Windows PC. Paste this to one, on the computer whose Herdr should show the Pokémon:

```text
Install the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/INSTALL.md
```

By hand it works too: you are then "the person", and run the commands yourself. The mod is here already? Then follow [UPDATE.md](UPDATE.md).

## Rules

- Write only to `mods/pokemon` and `mods/pokemon-add` in Herdr's folder, `~/.config/herdr-app`, or where `HERDR_APP_HOME` says. Never write to its `data` or `layouts`: the first holds the person's Pokémon.
- Don't rename the two folders. The mod finds itself by their names. Another mod can have one of these names already: step 1 looks, before anything is written.
- **The person answers every Pokémon window**, and chooses what is written here in bold in Herdr's palette (⇧⌘P on a Mac, Ctrl+Shift+P on Windows). Tell them what to choose, then wait. The palette spells the names without the accent: **Pokemon: …**.
- The person quits and opens Herdr. The terminals keep running meanwhile, and you in one of them.
- If the clone is refused, ask the person to sign in to GitHub (`gh auth login`). If `git` or `python3` asks to install developer tools on a Mac, ask them to accept, then wait.
- If a check doesn't hold, stop and tell the person what you saw.

## 1. Look first

This only reads. The commands of this page are for a terminal inside Herdr.

1. `herdr-app status` answers: Herdr is open. If the command isn't found, ask the person to install the [Herdr](https://herdr.dev) desktop app and to open it once.
2. Herdr's folder has a `mods` folder. If not, Herdr was never opened: ask the person to open it.
3. Is `mods/pokemon` or `mods/pokemon-add` there already, and is it this mod? On a Mac:

   ```sh
   (cd "${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods" && ls -d pokemon pokemon-add; grep -H '^  "title"' pokemon/mod.json pokemon-add/mod.json)
   ```

   On Windows, in PowerShell:

   ```powershell
   $app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { "$HOME\.config\herdr-app" }
   "$app\mods\pokemon", "$app\mods\pokemon-add" | Where-Object { Test-Path $_ }
   Select-String -Pattern '^  "title"' -Path "$app\mods\pokemon\mod.json", "$app\mods\pokemon-add\mod.json" -ErrorAction SilentlyContinue | ForEach-Object { $_.Path + ' ' + $_.Line }
   ```

   The title of `pokemon` must be `Pokémon Journey` and that of `pokemon-add` must be `Pokémon Journey: add`. If a folder is there with another title or with none, it is someone else's mod: stop and tell the person, and write nothing to it. If neither folder is there, go on with 4.

   If they are this mod's, ask the person whether they ever added the strip. If they did, this is an update: follow [UPDATE.md](UPDATE.md) instead. If they didn't, go on here.

4. **On Windows only:** `git --exec-path` must end in `/libexec/git-core`, as `C:/Program Files/Git/mingw64/libexec/git-core` does. If it doesn't, the person needs [Git for Windows](https://gitforwindows.org) with its usual settings, and has to open Herdr again after installing it. Ask the person whether Herdr is set to use WSL. If it is, stop: the mod doesn't work with it.
5. Is there a party of the [Claude Code mod](https://github.com/JinHang02/claude-code-pokemon) on this computer? The game brings it over as soon as the strip is there. Don't ask the person: [step 1 of MIGRATE.md](MIGRATE.md#1-look-at-both-saves) shows it. Do that step now, then come back here. If it lists no file of Claude Code, they have no party there. If it finds no Pokémon in Claude Code's files, or a DAMAGED `store.json` of Herdr's own with no strip yet, that is no reason to stop: go on with step 2. If it says to stop for anything else, stop.
6. Tell the person what the mod runs, reads, writes and downloads: see [What is recorded](#what-is-recorded).

## 2. Copy the two folders

Clone the repo in a folder the person can keep, such as their home folder, and not inside another project. If there is a copy of it already, bring that up to date as in [step 2 of UPDATE.md](UPDATE.md#2-get-the-newest-version). On a Mac:

```sh
git clone https://github.com/JinHang02/herdr-pokemon.git
cd herdr-pokemon
cp -R mods/pokemon mods/pokemon-add "${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/"
```

On Windows, in PowerShell:

```powershell
git clone https://github.com/JinHang02/herdr-pokemon.git
cd herdr-pokemon
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { "$HOME\.config\herdr-app" }
New-Item -ItemType Directory -Force "$app\mods"
Copy-Item -Recurse -Force mods\pokemon, mods\pokemon-add "$app\mods\"
```

Herdr sees the folders at once; no restart.

**Check:** `mods/pokemon/main.js` and `mods/pokemon-add/mod.json` are in Herdr's folder, and `herdr-app status` shows no error of `pokemon`.

## 3. The person adds the strip

Ask them to choose **Pokémon: add to my layout**, to read what goes into which file, and to choose **Yes, add**. No is chosen first, and nothing is written before a yes. Herdr's own layouts can't be changed: if they use one of Herdr's own layouts, the window makes a copy of it, shows the copy and adds the strip there.

**On Windows**, ask them to quit Herdr and to open it again now, once. Their terminals keep running. Until then two copies of the game can run side by side, and a turn can be paid twice.

**Check:** ask the person if they see the strip under the terminals. It downloads pictures at the first start, which can take a minute. If it shows a message instead, tell them what it says; it names what is missing.

## 4. Their Pokémon

Who played in Claude Code gets that party by itself, the first time the game starts. Its save is only read, and from then on the two are separate. One of these follows:

- **"Brought your party over from Claude Code."** Do step 4 of [MIGRATE.md](MIGRATE.md#4-check) to check that everyone came along.
- **The strip shows a party that Herdr had before.** Nothing is brought over. If step 1 found a party in Claude Code too, go on with [step 3B of MIGRATE.md](MIGRATE.md#3-bring-the-party-over).
- **The strip asks for a first partner.** If step 1 found no party in Claude Code, they choose one: Bulbasaur, Charmander or Squirtle. If it did, they choose none, and you go on with [MIGRATE.md](MIGRATE.md).
- **They want the party that a Mac of theirs keeps:** they choose no partner. Go on with [SHARE.md](SHARE.md).

## 5. Connect the agents, if they want

It is optional and needs Node.js 22.18 or newer (`node --version`). With it the party reacts to tests, pushes and installs of Claude Code, Codex and Pi; on Windows, of Claude Code and Pi. Ask the person to choose **Pokémon: connect agents** and to answer it: it changes a file of their agent's, so don't do that yourself. The dialog shows what it adds and where, and asks for each agent on a page of its own: Claude Code, Codex, then Pi. For Pi alone, or with another connected already, a No or **Next** goes on to the next page.

- **Claude Code:** its turns are then paid at each finished reply, while it has background jobs too. It was tried in one short live session (2.1.355: a test run and a commit). On Windows it works for the commands it runs with Bash and with PowerShell.
- **Codex** also has to trust the entries. At its next start it says "Hooks need review": the person looks at them there and presses `t`, or does it later with `/hooks`. It was tried with the real Codex 0.180.0 on a Mac, with a stand-in for OpenAI's model.
- **Codex** trusts each hook by its place in the file. Connecting again and disconnecting leave the person's own hooks in their places: where one stands after an entry of the mod, that entry stays, emptied. The dialog says so when a place can't be kept: Codex then runs that hook only once the person trusts it again.
- **Pi** gets one small file, `pokemon-herdr.js`, in the `extensions` folder of `~/.pi/agent`, or of the folder that `PI_CODING_AGENT_DIR` names. The person then types `/reload` in each Pi that is open, or starts it again. It was tried on a Mac with Pi 1.11.0 and a stand-in for the model, not yet on Windows. A Pi started with `--agent-dir` doesn't load it.
- **Codex on Windows** can't be connected: it runs hooks with PowerShell, and the mod's entries are for a Mac's shell. Its finished turns and commits still earn XP.

**Check, for Pi:** this prints the path of the file once Pi is connected, and nothing if it isn't. On a Mac:

```sh
grep -l '/mods/pokemon/pi\.mjs' "${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}/extensions/pokemon-herdr.js" 2>/dev/null
```

On Windows, in PowerShell:

```powershell
$pi = if ($env:PI_CODING_AGENT_DIR) { $env:PI_CODING_AGENT_DIR } else { "$HOME\.pi\agent" }
Select-String -List -Pattern '/mods/pokemon/pi\.mjs' -Path "$pi\extensions\pokemon-herdr.js" -ErrorAction SilentlyContinue | ForEach-Object { $_.Path }
```

Then the person lets Pi run a test that passes, in Herdr: the party cheers.

## 6. Tell the person

- The strip is in the layout they added it to. The Poké Ball in the status row hides and shows it; so does **Pokémon: hide / show**.
- A click on a Pokémon opens its menu. **Pokémon…** in the palette opens a box for commands: `party`, `mart`, `help`.
- Finished turns and commits of any agent earn XP. Pokémon that glow gold are ready to evolve.
- What you did, and what is left for them to do.
- To get a newer version later, they paste the update line of the [README](../README.md#tasks).

## What is recorded

Where this guide or the mod says "Mac", a Windows PC works too, unless it says otherwise. On Windows `~` is the person's own folder (`$HOME`).

- The mod runs small commands of the system: `sh`, `date`, `ls`, `printenv`, `rm` for pictures it drew and for its file in Pi's folder, `node --version` before it connects an agent, and Herdr's own `herdr-core` for a shared party. On Windows it takes them from Git for Windows.
- For any agent on this Mac, the mod runs `git log` in its folder when a turn ends, and once a minute while one goes on, to find new commits. The save keeps the ids of the last 200, and nothing else of them.
- A connected agent also tells a script on your Mac each shell command and its result, subagents and compactions; Claude Code and Pi tell it failed edits too, and Claude Code each finished reply. The script keeps none of the text, only what happened (such as "tests passed" or a finished reply), when, in which terminal, failures in a row and a commit's short id. For Codex it also reads the end of Codex's own log of the session, to learn whether the command failed, and keeps a short code made from the folder.
- The notes are in `~/.local/state/pokemon-herdr`, your save in `~/.config/herdr-app/data/pokemon`. Beside it is a copy (`store.json.last`), made at each start and once an hour: should the save ever be damaged, the game goes on from that and tells you.
- If you share a party, Herdr on the main Mac keeps it, and the Macs that use it read and write it: Pokémon, items, ₽, Pokédex, journey, how much XP each Mac earned and when, and an id for each Mac. No folder, command, commit or prompt is in it. Each Mac also has `shared.json.last` (a copy) and `request.json` (the last request, often the whole party) beside your save.
- Apart from a party you share with your own Macs, the mod sends nothing about you or your work. It downloads sprites and Pokémon data from gitlab.com and pokeapi.co, and the windows' large pictures from cdn.jsdelivr.net or raw.githubusercontent.com. These sites see which Pokémon and items are asked for.

## More limits

- Unless you connect the agent, only commits in the folder it was started in count: not those in another worktree or a submodule.
- Claude Code shows as working in Herdr for as long as it has background jobs. Unless you connect it, all its replies till then count as one turn.
- The party lives on the Mac whose Herdr window you look at. Other machines connected to that Herdr need nothing installed.
- Commits and connected agents count on the Mac they run on, with the Herdr app open there. Agents on machines without the mod earn XP for their turns.
- Codex's windows share one server in the background, so a call is known by its folder. With two Codex in one folder, a reaction can show for the other one. With `codex -C` or `--worktree` the folder is another, and the call isn't counted.
- If that server was started outside Herdr, the party hears nothing from Codex: run `codex app-server daemon restart` in a terminal of Herdr. It can cut off what Codex is doing, so do it when it rests.
- Codex doesn't tell failed edits, nor how a command ended that you stopped. In a session of which Codex keeps no log (`--ephemeral`, or one from an older Codex that you go on with), tests that pass earn nothing and some failed commands go unnoticed.
- Of a long output an agent hands on only a part: Claude Code the first 30,000 characters, or 10,000 when the command failed, and Codex 64 KB. Tests that pass still earn XP in it when they end the command. With something after them, such as `npm test; ls`, they earn nothing then, for a failure could be in what is missing.
- Pi tells only what the Pi on the screen does: not `pi -p`, not the Pi that a subagent runs in, and not commands you type yourself after `!`. Pi has no subagents of its own: one shows when an extension's tool is called `subagent`.
- The Poké Ball needs a row at the bottom of the window or the sidebar. Herdr's own layouts have none: use "hide / show" there.
- If the strip is inside a column you hid, "show" can't bring it into sight. Show the column first.
