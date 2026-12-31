# Install the mod

For an agent that installs [Pokémon Journey for Herdr](../README.md) for a person, on macOS, Linux or Windows. Paste this to one, on the computer whose Herdr should show the Pokémon:

```text
Install the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/INSTALL.md
```

By hand it works too: you are then "the person", and run the commands yourself. The mod is here already? Then follow [UPDATE.md](UPDATE.md).

The mod was tried on a Mac with Herdr 0.1.21, and on a Windows PC all but the five windows. It is made for Linux too, but wasn't tried there. Tell the person so if it is theirs. Commands marked "On a Mac or Linux" are for `sh`, `bash` or `zsh`.

## If `XDG_CONFIG_HOME` is set

A Herdr opened from the Dock doesn't see what your shell sets: its folder is `~/.config/herdr-app` all the same. So on a Mac or Linux begin each command for `herdr-app` or Herdr's folder with this, which takes that folder if there is none of Herdr's in `XDG_CONFIG_HOME`:

```sh
[ "$HERDR_APP_HOME" ] || [ -d "$XDG_CONFIG_HOME/herdr-app" ] || export HERDR_APP_HOME="$HOME/.config/herdr-app"
```

If both are there, it takes the one in `XDG_CONFIG_HOME`. If `herdr-app status` then finds no window although Herdr is open, use only the part from `export` on.

## Rules

- Write only to `mods/pokemon` and `mods/pokemon-add` in Herdr's folder, `~/.config/herdr-app`, or where `HERDR_APP_HOME` or `XDG_CONFIG_HOME` says. Never write to its `data` or `layouts`: the first holds the person's Pokémon.
- Don't rename the two folders. The mod finds itself by their names. Another mod can have one of these names already: step 1 looks, before anything is written.
- **The person answers every Pokémon window**, and chooses what is written here in bold in Herdr's palette (⇧⌘P on a Mac, Ctrl+Shift+P elsewhere). Tell them what to choose, then wait. Typing `pokemon`, without the accent, finds them.
- The person quits and opens Herdr. The terminals keep running meanwhile, and you in one of them.
- If `git` or `python3` asks to install developer tools on a Mac, ask them to accept, then wait.
- If a check doesn't hold, stop and tell the person what you saw.

## 1. Look first

This only reads. The commands of this page are for a terminal inside Herdr.

1. `herdr-app status` answers: Herdr is open. If the command isn't found, ask the person whether they have the Herdr desktop app. If not, they install it from [herdr.dev](https://herdr.dev) and open it once: there is one for a Mac with Apple silicon, for Linux and for Windows. Then give them the line at the top of this page, to paste to an agent in a terminal inside Herdr, and stop here.
2. Herdr's folder has a `mods` folder. If not, Herdr was never opened: ask the person to open it.
3. Is `mods/pokemon` or `mods/pokemon-add` there already, and is it this mod? On a Mac or Linux:

   ```sh
   (cd "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/mods" && ls -d pokemon pokemon-add; grep -H '^  "title"' pokemon/mod.json pokemon-add/mod.json)
   ```

   On Windows, in PowerShell:

   ```powershell
   $app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
   "$app\mods\pokemon", "$app\mods\pokemon-add" | Where-Object { Test-Path $_ }
   Get-Item "$app\mods\pokemon\mod.json", "$app\mods\pokemon-add\mod.json" -ErrorAction SilentlyContinue | Select-String -Pattern '^  "title"' | ForEach-Object { $_.Path + ' ' + $_.Line }
   ```

   The title of `pokemon` must be `Pokémon Journey` and that of `pokemon-add` must be `Pokémon Journey: add`. If a folder is there with another title or with none, it is someone else's mod: stop and tell the person, and write nothing to it. If neither folder is there, go on with 4.

   If `pokemon` is there and is this mod's, ask the person whether they ever added the strip. If they did, this is an update: follow [UPDATE.md](UPDATE.md) instead. Otherwise go on here.

4. **On Windows only:** `git --exec-path` must end in `/libexec/git-core`, as `C:/Program Files/Git/mingw64/libexec/git-core` does. If it doesn't, the person needs [Git for Windows](https://gitforwindows.org) with its usual settings, and has to open Herdr again after installing it. Ask the person whether Herdr is set to use WSL. If it is, stop: the mod doesn't work with it.
5. Is there a party of the [Claude Code mod](https://github.com/JinHang02/claude-code-pokemon) on this computer? The game brings it over as soon as the strip is there. Don't ask the person: [step 1 of MIGRATE.md](MIGRATE.md#1-look-at-both-saves) shows it. Do that step now, then come back here. If it lists no file of Claude Code, they have no party there. If it finds no Pokémon in Claude Code's files, or if Herdr's own `store.json` is DAMAGED or SHARED and there is no strip yet, that is no reason to stop: go on with step 2. With SHARED, first see that the other computers have the same version, as in [step 2 of SHARE.md](SHARE.md#2-the-same-version-of-the-mod-on-each-mac). If it says to stop for anything else, stop.
6. Tell the person what the mod runs, reads, writes and downloads: see [What is recorded](#what-is-recorded).

## 2. Copy the two folders

Clone the repo in a folder the person can keep, such as their home folder, and not inside another project. Is there a copy of it already, or does `git clone` say so? Bring that up to date as in [step 2 of UPDATE.md](UPDATE.md#2-get-the-newest-version), then copy the two folders as in [3A](UPDATE.md#3a-the-party-isnt-shared) there. On a Mac or Linux:

```sh
git clone https://github.com/JinHang02/herdr-pokemon.git && cd herdr-pokemon &&
cp -R mods/pokemon mods/pokemon-add "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/mods/"
```

On Windows, in PowerShell:

```powershell
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
git clone https://github.com/JinHang02/herdr-pokemon.git
if ($LASTEXITCODE) { 'Not cloned: nothing was copied' } else {
  cd herdr-pokemon
  New-Item -ItemType Directory -Force "$app\mods"
  Copy-Item -Recurse -Force -ErrorAction Stop mods\pokemon, mods\pokemon-add "$app\mods\"
}
```

Herdr sees the folders at once; no restart.

**Check:** `mods/pokemon/main.js` and `mods/pokemon-add/mod.json` are in Herdr's folder, and `herdr-app status` shows no error of `pokemon`.

## 3. The person adds the strip

Ask them to choose **Pokemon: add to my layout**, to read what goes into which file, and to choose **Yes, add**. No is chosen first, and nothing is written before a yes. Herdr's own layouts can't be changed: if they use one of Herdr's own layouts, the window makes a copy of it, shows the copy and adds the strip there.

**On Windows**, ask them to quit Herdr and to open it again now, once. Their terminals keep running. Until then two copies of the game can run side by side, and a turn can be paid twice.

**Check:** ask the person if they see the strip under the terminals. It downloads pictures at the first start, which can take a minute. If it shows a message instead, tell them what it says; it names what is missing.

## 4. Their Pokémon

Who played in Claude Code gets that party by itself, the first time the game starts. Its save is only read, and from then on the two are separate. One of these follows:

- **"Brought your party over from Claude Code."** Do step 4 of [MIGRATE.md](MIGRATE.md#4-check) to check that everyone came along.
- **The strip shows a party that Herdr had before.** Nothing is brought over. If step 1 found a party in Claude Code too, go on with [step 3B of MIGRATE.md](MIGRATE.md#3-bring-the-party-over).
- **The strip asks for a first partner.** If step 1 found no party in Claude Code, they choose one: Bulbasaur, Charmander or Squirtle. If it did, they choose none, and you go on with [MIGRATE.md](MIGRATE.md).
- **They want the party that another computer of theirs keeps:** they choose no partner. Go on with [SHARE.md](SHARE.md). That computer needs the same version of the mod first.

## 5. Connect the agents, if they want

Every agent that Herdr shows earns without this. Connected, Claude Code, Codex and Pi earn for more, and the party reacts to what they do:

| What                                                                       | XP for each in the party | ₽   | Needs the connection |
| -------------------------------------------------------------------------- | ------------------------ | --- | -------------------- |
| A finished turn                                                            | 2                        | 20  | no                   |
| A new commit in the folder the agent was started in                        | 10                       | 100 | no                   |
| A run of tests that pass                                                   | 5                        | 50  | yes                  |
| The same by a subagent or teammate, one run in 5 minutes for each terminal | 5                        | 50  | yes                  |
| Failed tests, pushes, installs, conflicts, subagents and more              | none, but the party acts | 0   | yes                  |

It is optional and needs Node.js 22.18 or newer (`node --version`). Ask the person to choose **Pokemon: connect agents**, with the strip or the Poké Ball in sight, and to answer it: it changes a file of their agent's, so don't do that yourself. The window asks for each agent on a page of its own: Claude Code, Codex, then Pi. Each page shows what is read, kept and changed, with the file and the entries. For Pi alone, or with another connected already, a No or **Next** goes on to the next page. **Pokemon: disconnect agents** takes it all out again.

- **Claude Code** (`~/.claude/settings.json`, or in the folder of `CLAUDE_CONFIG_DIR`): nothing more to do. Its turns are then paid at each finished reply, while it has background jobs too. On Windows the entries are for the commands it runs with Bash and with PowerShell.
- **Codex** (`~/.codex/hooks.json`, or in the folder of `CODEX_HOME`) also has to trust the entries. At its next start it says "Hooks need review": the person looks at them there and presses `t`, or does it later with `/hooks`. It trusts each hook by its place in the file. Connecting again and disconnecting leave the person's own hooks in their places: where one stands after an entry of the mod, that entry stays, emptied. The window says so when a place can't be kept: Codex then runs that hook only once the person trusts it again.
- **Codex on Windows** can't be connected: it runs hooks with PowerShell, and the mod's entries are for `sh`. Its finished turns and commits still earn XP.
- **Pi** gets one small file, `pokemon-herdr.js`, in the `extensions` folder of `~/.pi/agent`, or of the folder that `PI_CODING_AGENT_DIR` names. The person then types `/reload` in each Pi that is open, or starts it again. A Pi started with `--agent-dir` doesn't load it.

What was tried, all of it on a Mac: Claude Code 2.1.355 in a short live session, and the real Codex 0.180.0 and Pi 1.11.0 with a stand-in for the model.

**Check, for Pi:** this prints the path of the file once Pi is connected, and nothing if it isn't. On a Mac or Linux:

```sh
grep -l '/mods/pokemon/pi\.mjs' "${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}/extensions/pokemon-herdr.js" 2>/dev/null
```

On Windows, in PowerShell:

```powershell
$pi = if ($env:PI_CODING_AGENT_DIR) { $env:PI_CODING_AGENT_DIR } else { "$HOME\.pi\agent" }
Get-Item "$pi\extensions\pokemon-herdr.js" -ErrorAction SilentlyContinue | Select-String -List -Pattern '/mods/pokemon/pi\.mjs' | ForEach-Object { $_.Path }
```

Then the person lets Pi run a test that passes, in Herdr: the party cheers.

## 6. Tell the person

- The strip is in the layout they added it to. **Pokemon: hide / show** in the palette hides and shows it. So does the Poké Ball in the status row, if their layout has one: Herdr's own layouts have none.
- A click on a Pokémon opens its menu, a click on a wild one throws a Poké Ball. **Menu** on the strip opens into the Party, the Pokédex, the PC Box, the Mart and the map of the regions. **Pokemon…** in the palette opens a box for commands: `help` lists them. The [README](../README.md#play) has the rest.
- Finished turns and commits of any agent earn XP. Pokémon that glow gold are ready to evolve.
- What you did, and what is left for them to do.
- To get a newer version later, they paste the line at the top of [UPDATE.md](UPDATE.md). The mod says when there is one, and a click on that message copies the line. **Pokemon: update check on / off** turns that off.

## What is recorded

Where this guide says "Mac", a Linux or Windows computer is meant too, unless it says otherwise. On Windows `~` is the person's own folder (`$HOME`).

- **Nothing about you or your work leaves the computer.** A party you share goes to your own computers only. What the download sites see is [below](#what-is-loaded-from-the-net).
- **The save** is in `~/.config/herdr-app/data/pokemon`. Beside it is a copy (`store.json.last`), made at each start and once an hour: should the save ever be damaged, the game goes on from that and tells you. If this computer uses another one's party, the party itself is safe there: only what your agents earned here since that copy, and the party hadn't got yet, can be missing.
- **The Claude Code mod's save**, in `~/.claude/plugins/store`, is read while there is no party here, to bring that one over. It is never changed.
- **The look for a newer version:** `update.json` beside the save holds when the mod last asked, the version GitHub had, the last one it told you of, and whether you turned it off. If that file is lost or damaged, it is on again.
- **Pictures it draws** are in `data/pokemon-pictures` in Herdr's folder. **Pokemon: remove from my layout** deletes them.
- **Commits:** for any agent on this Mac, the mod runs `git log` in its folder when a turn ends, and once a minute while one goes on. The save keeps the ids of the last 200, and nothing else of them. Beside them it keeps how far the lines below are read, and when the game started.
- **A connected agent** tells a script of the mod each shell command and its result, subagents and compactions; Claude Code and Pi tell it failed edits too, and Claude Code each finished reply. For Codex the script also reads the end of Codex's own log of the session, to learn whether the command failed. It writes at most one short line for each into `~/.local/state/pokemon-herdr`: what happened (such as "tests passed", and whether a subagent ran them), when, in which terminal, failures in a row, a commit's short id, and for Codex a short code made from the folder. No command, output, prompt or path is kept, and the script sends nothing. The save keeps the last 200 of those ids, the time of the first note, how far the notes are read, and for some minutes when and where subagents' tests passed and notes of an agent Herdr doesn't show yet.
- **A shared party:** Herdr on the main Mac keeps it, and the Macs that use it read and write it: Pokémon, items, ₽, Pokédex, journey, how much XP each Mac earned and when, and an id for each Mac. No folder, command, commit or prompt is in it. Each Mac also has `shared.json.last` (a copy) beside your save, and `request.json`: the last request to Herdr, often the whole party. XP and ₽ that a shared party hasn't got yet wait in this Mac's save. Without sharing `request.json` is there too, but only asks whether a party is shared.
- **Programs it runs:** small ones of the system, such as `sh`, `date`, `ls` and `rm` (for its own pictures and its file in Pi's folder), `curl` for the large pictures, `git`, `node --version` before it connects an agent, and Herdr's own `herdr-core`: at each start, to see whether a party is shared, and all the time while one is. On Windows the small ones, `curl` and `git` come from Git for Windows.

## What is loaded from the net

| What                                                          | From                                                                      | Kept in `data/pokemon/claude-code-pokemon` in Herdr's folder      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| The strip's small sprites, and the list of Pokémon            | gitlab.com                                                                | about 10 KB for each Pokémon met, for good; the list for 30 days  |
| How a Pokémon evolves                                         | pokeapi.co                                                                | 20 to 120 KB for each, for good                                   |
| The large pictures of Pokémon and items, for the five windows | cdn.jsdelivr.net, or raw.githubusercontent.com when that has none to give | in `art`: 100 MB at most, then those not looked at for longest go |
| `version.txt`, a whole number: the newest version             | raw.githubusercontent.com                                                 | nothing: the note of it is `update.json` in `data/pokemon`        |

The pictures and evolutions are loaded when they are first needed, not before. These sites see which Pokémon and items are asked for, and your IP address as any site does.

**The newest version** is asked for once in 24 hours at most, however often Herdr starts, also while the strip is hidden; the message waits until it is in sight. An answer that isn't a version, or none, is passed over without a word till the next day. When GitHub's is greater than the one here, a message says so, once for each; if the strip goes out of sight before it stood for 15 seconds, it comes again with the strip. Nothing is installed, and nothing of the answer is shown, copied or run: the line that a click copies is in the mod. **Pokemon: update check on / off** in the palette turns it off on this computer, and nothing is asked any more; the same again turns it on.

**Without a net** the game goes on with what it has: XP, items and the windows work, and one that is ready evolves from its window. On the strip, the gold glow of one that was never looked up waits for the net. In place of a large picture that isn't there yet stands a plain mark, or the mod's own drawing of the item; it is tried again after a minute. A Pokémon whose sprite was never loaded can't show in the strip or turn up; once the net is back it comes by itself. So the first start needs the net. **Pokemon: remove from my layout** deletes the large pictures; the rest goes with the save, as in [UNINSTALL.md](UNINSTALL.md).

## More limits

- Only a new commit with changes in it earns: not an amended or empty one, a merge, a cherry-pick or a rebase.
- Unless you connect the agent, only commits in the folder it was started in count: not those in another worktree or a submodule.
- Claude Code shows as working in Herdr for as long as it has background jobs. Unless you connect it, all its replies till then count as one turn.
- The party lives on the Mac whose Herdr window you look at. Other machines connected to that Herdr need nothing installed.
- Commits and connected agents count on the Mac they run on, with the Herdr app open there. Agents on machines without the mod earn XP for their turns.
- Codex's windows share one server in the background, so a call is known by its folder. With two Codex in one folder, a reaction can show for the other one. With `codex -C` or `--worktree` the folder is another, and the call isn't counted.
- If that server was started outside Herdr, the party hears nothing from Codex: run `codex app-server daemon restart` in a terminal of Herdr. It can cut off what Codex is doing, so do it when it rests.
- Codex doesn't tell failed edits, nor how a command ended that you stopped. In a session of which Codex keeps no log (`--ephemeral`, or one from an older Codex that you go on with), tests that pass earn nothing and some failed commands go unnoticed.
- Of a long output an agent hands on only a part: Claude Code the first 30,000 characters, or 10,000 when the command failed, and Codex 64 KB. Tests that pass still earn XP in it when they end the command. With something after them, such as `npm test; ls`, they earn nothing then, for a failure could be in what is missing.
- Tests earn XP when their command names them right away. Known are `test` and `test:…` of npm, pnpm, yarn and bun; jest, vitest, mocha and Playwright; `node --test` and `deno test`; pytest, unittest, tox, nox and Django; `test` of Go, Cargo, .NET, Swift, Maven, Gradle, Bazel, just and make; rspec, Rails, PHPUnit and CTest; the `test` tasks of Turborepo and Nx. Others, such as `mix test`, `flutter test` or a script of your own, earn only behind one of these, such as `npm test`. A run that found none, or skipped them all, earns nothing. Behind a pipe, as in `npm test | tail -20`, a run earns when what is left shows that it passed. A script that goes on after its tests and fails there can earn behind one too, for npm doesn't always say that it failed. Swift's does so only while its line `Build complete!` is still there: its older tests may have failed above. With an option or a module in between they earn nothing: `mvn -q test`, `./gradlew :app:test`, `pnpm --filter web test`, `npm --prefix web test`, `turbo --filter web test`. Nor do tests that Claude Code runs in the background, or moves there because they take long: the mod isn't told how they ended.
- Pi tells only what the Pi on the screen does: not `pi -p`, not the Pi that a subagent runs in, and not commands you type yourself after `!`. Pi has no subagents of its own: one shows when an extension's tool is called `subagent`.
- Of what subagents do only tests that pass earn, by the same proof as the agent's own, and the party cheers for those that are paid, if you look at that agent. A run that ended less than 5 minutes from a paid one in the same terminal earns nothing, and is not saved up. This is so for Claude Code and Codex, by their documentation and sources: it wasn't tried with real subagents of either. Codex marks only those that its agent starts: a run by its own review counts as the agent's. Pi's earn nothing. What a subagent commits in the agent's folder is paid as any commit there. What it commits in a worktree of its own earns nothing, and merging that doesn't either.
- The five windows need a Herdr window at least about 560 points wide. In a narrower one, or zoomed in very far, their lists get too narrow to read well.
- There is no setting for less motion, and the mod doesn't follow the system's. `off` in the command box, or hiding the strip, stops all motion.
- Each computer goes by its own clock and time zone: day and night, weather, the moon, and who evolves at which time of day. Two that share a party in different time zones show different skies.
- The Poké Ball needs a row at the bottom of the window or the sidebar. Herdr's own layouts have none: use "hide / show" there.
- If the strip is inside a column you hid, "show" can't bring it into sight. Show the column first.
