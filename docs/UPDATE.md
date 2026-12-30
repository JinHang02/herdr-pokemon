# Update the mod

For an agent that updates [Pokémon Journey for Herdr](../README.md) for a person, on macOS, Linux or Windows. Paste this to one, on the computer to update:

```text
Update the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/UPDATE.md as it is on GitHub now, not an older copy
```

The mod says when there is a newer version. A click on that message copies this line, and so does **Pokemon: copy the update line** in Herdr's palette. **Pokemon: about** says which version is here, and whether there is a newer one. A version from before this message says nothing: update it once with the line above.

By hand it works too: you are then "the person", and run the commands yourself. Commands marked "On a Mac or Linux" are for `sh`, `bash` or `zsh`. If `XDG_CONFIG_HOME` is set, begin them [with this line](INSTALL.md#if-xdg_config_home-is-set).

## Computers that share a party: all together

**Close Herdr on all of them, update all, then open it again.** One that isn't updated yet keeps Herdr closed.

Why: a version of commit `5b69909` or older drops the notes by which a newer one knows that a change was made. With both open, a change can be told as "not saved" although it was, so that a purchase is made twice, and a caught Pokémon that was released on the old one can come back. No Pokémon is lost or doubled.

### Which version is installed

It is a whole number, and must be the same on all computers that share a party. **Pokemon: about** says it, and so does this, with Herdr open or closed. On a Mac or Linux:

```sh
cat "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/mods/pokemon/version.txt"
```

On Windows, in PowerShell:

```powershell
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
Get-Content "$app\mods\pokemon\version.txt"
```

If there is no such file, the version there is older than all that have a number.

## Rules

- By asking for the update, the person allows you to overwrite `mods/pokemon` and `mods/pokemon-add` in Herdr's folder, `~/.config/herdr-app`, or where `HERDR_APP_HOME` or `XDG_CONFIG_HOME` says. Write nowhere else in it, and never to its `data` or `layouts`.
- **The party stays.** It isn't in these two folders.
- Don't rename the two folders. The mod finds itself by their names.
- The person quits and opens Herdr. The terminals keep running meanwhile, and you in one of them.
- If a check doesn't hold, stop and tell the person what you saw.

## 1. Look first

This only reads. `herdr-app status` answers: Herdr is open. If it doesn't answer, look with the commands below whether a party is shared. If one is, **leave Herdr closed** and ask the person whether the other computers are updated already. If they are, follow [A computer that comes later](#a-computer-that-comes-later). If they aren't, go on: steps 1 to 3 work in a terminal outside Herdr too. If no party is shared, ask the person to open Herdr.

If `mods/pokemon` isn't in Herdr's folder, there is nothing to update: follow [INSTALL.md](INSTALL.md).

See too whether an agent is connected and whether a party is shared. On a Mac or Linux:

```sh
grep -lE '/mods/pokemon/(hook\.mjs|before\.sh|pi\.mjs)' "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json" "${CODEX_HOME:-$HOME/.codex}/hooks.json" "${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}/extensions/pokemon-herdr.js" 2>/dev/null
grep -oE '"shared":("here"|\{[^}]*\})' "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/data/pokemon/store.json" 2>/dev/null
```

On Windows, in PowerShell:

```powershell
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
$claude = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { "$HOME\.claude" }
$pi = if ($env:PI_CODING_AGENT_DIR) { $env:PI_CODING_AGENT_DIR } else { "$HOME\.pi\agent" }
Get-Item "$claude\settings.json", "$pi\extensions\pokemon-herdr.js" -ErrorAction SilentlyContinue | Select-String -List -Pattern '/mods/pokemon/(hook\.mjs|before\.sh|pi\.mjs)' | ForEach-Object { $_.Path }
Get-Item "$app\data\pokemon\store.json" -ErrorAction SilentlyContinue | Select-String -Pattern '"shared":("here"|\{[^}]*\})' | ForEach-Object { $_.Matches.Value }
```

- **A path of `settings.json`, `hooks.json` or `pokemon-herdr.js`:** Claude Code, Codex or Pi is connected. Step 5 is for them.
- **`"shared":"here"`:** this computer keeps a shared party. **`"shared":{…}`:** it uses the party of the one named there. Do step 3B, not 3A.
- Nothing printed: neither.

If the person changed files in `mods/pokemon` or `mods/pokemon-add` themselves, the update overwrites that. Ask them first if you know of such changes.

Then see that the two folders are this mod's, with the look in [step 1 of INSTALL.md](INSTALL.md#1-look-first), number 3. The title of `pokemon` must be `Pokémon Journey` and that of `pokemon-add`, if it is there, `Pokémon Journey: add`. If a folder has another title or none, stop and tell the person: copy nothing over it.

## 2. Get the newest version

Look for a copy of the repo from the last time, in the folder where it was cloned or in the home folder. On a Mac or Linux:

```sh
find ~ -maxdepth 3 -type d -name herdr-pokemon -not -path "$HOME/Library/*" 2>/dev/null
```

On Windows, in PowerShell:

```powershell
Get-ChildItem $HOME -Directory -Depth 2 -Filter herdr-pokemon -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }
```

macOS may ask whether Herdr may look into a folder. The person can say no: a fresh clone does as well.

**There is one.** Go into it and look at it:

```sh
git remote get-url origin
git status --short
git log -1 --format='%h %cs'
```

The first line must name `JinHang02/herdr-pokemon`. The second command must print nothing. If it prints something, there are local changes: stop and ask the person what to do with them. The last line is the commit and date of this copy: keep it, as the version before. It is that only if the copy is what is installed: run [Check the copy](#4-open-herdr-again) of step 4 now. If it prints more than it says there, an update was stopped before or the copy was pulled since, and the version before isn't known. Then:

```sh
git switch main
git pull
```

`git switch main` comes first, because a copy on another branch would get that branch's version. If one of the two fails, stop and ask; don't reset or force anything. If you read this guide in that copy, read it again now: it can have changed.

**There is none.** Clone it in a folder the person can keep, such as their home folder:

```sh
git clone https://github.com/JinHang02/herdr-pokemon.git
cd herdr-pokemon
```

**Check:** `git status -sb` shows `## main...origin/main` and nothing after it.

`git log -1 --format='%h %cs'` now gives the version after. What is new is in the lines that `git diff BEFORE HEAD -- CHANGELOG.md` adds, with the commit from before in place of `BEFORE`. After a fresh clone the version before isn't known: say so, and take the newest part of `CHANGELOG.md`.

## 3. Copy the two folders

Run the commands in the folder of the repo.

### 3A. The party isn't shared

On a Mac or Linux:

```sh
cp -R mods/pokemon mods/pokemon-add "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/mods/"
```

On Windows, in PowerShell:

```powershell
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
Copy-Item -Recurse -Force -ErrorAction Stop mods\pokemon, mods\pokemon-add "$app\mods\"
```

**Check:** `herdr-app status` shows no error of `pokemon`. If the strip says "pokemon did not load", a file is missing or half copied: copy again. The save is as it was.

### 3B. The party is shared

Herdr would load the new version as soon as it is copied, beside the old ones elsewhere. So it is copied while Herdr is closed:

1. Have an agent on **every** computer that shares the party do steps 1 and 2, before any Herdr is closed, and then wait. A computer that can't be updated today keeps Herdr closed: see [below](#a-computer-that-comes-later).
2. Tell the person this now, as they can't read you while Herdr is closed: "When the agents on all computers are ready, go to one after the other. On each, type "go" to its agent and quit Herdr right after: the agent there copies the new version once Herdr is closed. Wait a minute after the last one, then open Herdr again everywhere."
3. At the "go", the agent on **each** computer runs this. It waits up to 100 seconds for Herdr to close, and copies nothing while it is open. If it says "still open", ask the person and run it again.

   On a Mac or Linux:

   ```sh
   PATH="$PATH:$HOME/.local/bin"
   app="${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}"
   for n in $(seq 100); do herdr-app status >/dev/null 2>&1 || break; sleep 1; done
   if ! command -v herdr-app >/dev/null; then echo "herdr-app isn't found: nothing was copied"
   elif herdr-app status >/dev/null 2>&1; then echo "Herdr is still open: nothing was copied"
   else cp -R mods/pokemon mods/pokemon-add "$app/mods/" && echo "Copied"; fi
   ```

   On Windows, in PowerShell:

   ```powershell
   $app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
   if (-not (Get-Command herdr-app -ErrorAction SilentlyContinue)) { "herdr-app isn't found: nothing was copied" } else {
     foreach ($n in 1..100) { herdr-app status 2>&1 | Out-Null; if ($LASTEXITCODE) { break }; Start-Sleep 1 }
     herdr-app status 2>&1 | Out-Null
     if ($LASTEXITCODE) { Copy-Item -Recurse -Force -ErrorAction Stop mods\pokemon, mods\pokemon-add "$app\mods\"; 'Copied' } else { 'Herdr is still open: nothing was copied' }
   }
   ```

By hand, the person can do the same in a terminal outside Herdr: quit Herdr everywhere, copy as in 3A on each computer, then open it everywhere.

#### A computer that comes later

The others are updated and in use, and this one kept Herdr closed. Leave it closed, and do steps 1 and 2 in a terminal outside Herdr. The number in `mods/pokemon/version.txt` of the repo here must be the one that is [installed](#which-version-is-installed) on each of the others: ask the person to look there. Then run the command of number 3 above on this computer, ask the person to open Herdr here, and go on with step 4. The other computers stay open meanwhile. If one of them has another number, or none, update them all again, together.

## 4. Open Herdr again

After 3A, ask the person to quit Herdr and to open it again. Until then the old version can go on running. On Windows it can run beside the new one, and a turn can be paid twice: there, ask for it right away. After 3B they open it once every computer that shares the party is updated; the agent on each then does the two checks below, and [the number](#which-version-is-installed) is the same on all. If one of them still has the old files, do 3B again there, with Herdr closed on all.

**Check:** `herdr-app status` answers again and shows no error of `pokemon`, and the person sees the strip with their Pokémon. If the strip isn't there, **Pokemon: hide / show** in the palette (⇧⌘P on a Mac, Ctrl+Shift+P elsewhere) brings it back. If they never added it, go on with [step 3 of INSTALL.md](INSTALL.md#3-the-person-adds-the-strip).

**Check the copy**, on a Mac or Linux: this prints nothing, or only lines that begin with "Only in" and name Herdr's folder, for files that the new version no longer has.

```sh
diff -rq mods/pokemon "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/mods/pokemon"
```

On Windows, in PowerShell, this prints nothing, or only lines that begin with `A`:

```powershell
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
git diff --no-index --name-status mods/pokemon "$app/mods/pokemon"
```

## 5. The connected agents

If step 1 found one, ask the person to choose **Pokemon: connect agents** once more, with the strip or the Poké Ball in sight. A new version can need other entries in the agent's file. The update doesn't change that file, and the mod doesn't say by itself that they are old.

If the person uses Pi and step 1 didn't print `pokemon-herdr.js`, tell them that Pi can be connected too, and ask them to choose the same command: Pi is page 3 of its window, after Claude Code and Codex, and a No or **Next** goes on to the next page.

**Check:** a window opens. Either it says that the agent is already connected: then nothing is left to do. Or it shows the entries: a yes renews them. For Codex the person then starts Codex again and trusts them: it asks, or `/hooks` shows them.

Pi's file only points to the mod, so it is seldom old. But a Pi that was open during the update goes on with the earlier version, also after `/reload`: the person types `/quit` there and starts it again.

## 6. Tell the person

The commit and date before and after, what is new in a line or two, what you did, which folder the repo is in, and what is left for them to do. If the party is shared, name the computers that still have to be updated, with Herdr closed until then.

## Go back to the version before

It works: the save stays readable for the old version. What only the new one has is gone until the next update.

In the folder of the repo, with the commit from before in place of `BEFORE` (`git log --oneline` lists the earlier ones):

```sh
git switch --detach BEFORE
```

Then take out the number of the newer version. An older one can have none of its own, and copying alone would leave this one there. On a Mac or Linux:

```sh
rm -f "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/mods/pokemon/version.txt"
```

On Windows, in PowerShell:

```powershell
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
Remove-Item "$app\mods\pokemon\version.txt" -ErrorAction SilentlyContinue
```

Then do steps 3 and 4 again, but not step 2: it would bring the newest version back. With a shared party, do it on all computers together, as in 3B, with the same `BEFORE` on each: at its number 1 the agents do the commands above in place of step 2. `git switch main` brings the repo back to the newest version, for the next update.
