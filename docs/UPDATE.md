# Update the mod

For an agent that updates [Pokémon Journey for Herdr](../README.md) for a person, on a Mac or a Windows PC. Paste this to one, on the computer to update:

```text
Update the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/UPDATE.md
```

By hand it works too: you are then "the person", and run the commands yourself.

## Rules

- By asking for the update, the person allows you to overwrite `mods/pokemon` and `mods/pokemon-add` in Herdr's folder, `~/.config/herdr-app`, or where `HERDR_APP_HOME` says. Write nowhere else in it, and never to its `data` or `layouts`.
- **The party stays.** It isn't in these two folders.
- Don't rename the two folders. The mod finds itself by their names.
- The person quits and opens Herdr. The terminals keep running meanwhile, and you in one of them.
- If GitHub refuses, ask the person to sign in (`gh auth login`).
- If a check doesn't hold, stop and tell the person what you saw.

## 1. Look first

This only reads. `herdr-app status` answers: Herdr is open. If `mods/pokemon` isn't in Herdr's folder, there is nothing to update: follow [INSTALL.md](INSTALL.md).

If the person changed files in `mods/pokemon` or `mods/pokemon-add` themselves, the update overwrites that. Ask them first if you know of such changes.

## 2. Get the newest version

Look for a copy of the repo from the last time, in the folder where it was cloned or in the home folder. On a Mac:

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
```

The first line must name `JinHang02/herdr-pokemon`. The second command must print nothing. If it prints something, there are local changes: stop and ask the person what to do with them. Otherwise:

```sh
git switch main
git pull
```

`git switch main` comes first, because a copy on another branch would get that branch's version. If one of the two fails, stop and ask; don't reset or force anything.

**There is none.** Clone it in a folder the person can keep, such as their home folder:

```sh
git clone https://github.com/JinHang02/herdr-pokemon.git
cd herdr-pokemon
```

**Check:** `git status -sb` shows `## main...origin/main` and nothing after it.

## 3. Copy the two folders

In the folder of the repo. On a Mac:

```sh
cp -R mods/pokemon mods/pokemon-add "${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/"
```

On Windows, in PowerShell:

```powershell
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { "$HOME\.config\herdr-app" }
Copy-Item -Recurse -Force mods\pokemon, mods\pokemon-add "$app\mods\"
```

**Check:** `herdr-app status` shows no error of `pokemon`.

## 4. Quit Herdr and open it again

Ask the person to do it. Until then the old version can go on running.

**Check:** `herdr-app status` answers again and shows no error of `pokemon`, and the person sees the strip with their Pokémon. If the strip isn't there, **Pokémon: hide / show** in the palette (⇧⌘P on a Mac, Ctrl+Shift+P on Windows) brings it back. If they never added it, go on with [step 3 of INSTALL.md](INSTALL.md#3-the-person-adds-the-strip).

## 5. The connected agents

If the person connected Claude Code or Codex, ask them to choose **Pokémon: connect agents** once more, with the strip or the Poké Ball in sight. A new version can need other entries in the agent's file. The update doesn't change that file, and the mod doesn't say by itself that they are old.

**Check:** a window opens. Either it says that the agent is already connected: then nothing is left to do. Or it shows the entries: a yes renews them. For Codex the person then types `/hooks` in Codex and trusts them.

## 6. The other computers

If the person [shares a party](SHARE.md), all computers that share it need the same version. Tell them to update the others too, at once: the same line, pasted to an agent there.

At the end, tell the person what you did, which folder the repo is in, and what is left for them to do.
