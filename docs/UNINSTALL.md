# Uninstall the mod

For an agent that takes [Pokémon Journey for Herdr](../README.md) off a computer for a person, on macOS, Linux or Windows. Paste this to one, on the computer to clean:

```text
Uninstall the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/UNINSTALL.md
```

By hand it works too: you are then "the person", and run the commands yourself. Commands marked "On a Mac or Linux" are for `sh`, `bash` or `zsh`. If `XDG_CONFIG_HOME` is set, begin them [with this line](INSTALL.md#if-xdg_config_home-is-set).

## Rules

- **Keep the order.** The mod itself takes out what it put into other files, and can do that only while it is there and in sight.
- Delete only the exact paths written here, never with a wildcard such as `pokemon*`: other mods can have such names.
- Never touch `~/.claude/plugins`: the Claude Code mod and its save are there. Leave other entries in settings files, and the person's other layouts and mods, as they are.
- **The person answers every Pokémon window**, and chooses what is written here in bold in Herdr's palette (⇧⌘P on a Mac, Ctrl+Shift+P elsewhere). Tell them what to choose, then wait. Typing `pokemon`, without the accent, finds them.
- **For steps 3 to 5 the strip or the Poké Ball has to be in sight**, in the layout that is shown. Otherwise Herdr doesn't pass the commands on, and nothing happens, without a word. Ask the person to go to a layout that has the strip (⇧⌘L on a Mac, Ctrl+Shift+L elsewhere, shows the next layout) and to show it with **Pokemon: hide / show**. Each command opens a window that asks. No window means that it did nothing: show the strip and choose it again.
- Ask everything in step 2 before you delete anything. No clear answer means: keep it.
- If a check doesn't hold, stop and tell the person what you saw.

## What there is

`APP` stands for Herdr's folder: `~/.config/herdr-app`, on Windows `$HOME\.config\herdr-app`, or where `HERDR_APP_HOME` or `XDG_CONFIG_HOME` says. The other paths are the same on Windows, with `$HOME` for `~`.

| What                                                        | Where                                                                                                                          | Goes in                       |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| A shared party, or the use of one                           | Herdr's core and `APP/data/pokemon`                                                                                            | step 3                        |
| Entries in the agents' files                                | `~/.claude/settings.json` and `~/.codex/hooks.json`, or in the folders that `CLAUDE_CONFIG_DIR` and `CODEX_HOME` say           | step 4                        |
| The strip and the Poké Ball                                 | `APP/layouts/<name>.json`                                                                                                      | step 5                        |
| Pictures the mod drew                                       | `APP/data/pokemon-pictures`                                                                                                    | steps 5 and 6                 |
| The mod                                                     | `APP/mods/pokemon`, `APP/mods/pokemon-add`                                                                                     | step 6                        |
| Notes of the connected agents                               | `~/.local/state/pokemon-herdr`                                                                                                 | step 6                        |
| The mod's file among Pi's extensions                        | `~/.pi/agent/extensions/pokemon-herdr.js`, or in the folder that `PI_CODING_AGENT_DIR` says                                    | step 4                        |
| A copy of Herdr's layout that the mod made                  | `APP/layouts/main-copy.json` or the like                                                                                       | step 6, if the person wants   |
| The save, its copies and those put aside, and the downloads | `APP/data/pokemon` (`store.json` and more; the downloads are in `claude-code-pokemon` in it, 100 MB of large pictures at most) | step 7, only with a clear yes |
| The last shared party                                       | the document `pokemon` in Herdr's core, on the Mac that kept it                                                                | step 7, only with a clear yes |
| A key for the command box, if the person set one            | `APP/keys.json`                                                                                                                | step 8                        |
| The clone of the repo                                       | where it was cloned, often `~/herdr-pokemon`                                                                                   | step 8                        |
| What the person set up to share a party                     | the other Mac in `hc machine ls`, **Remote Login**, sleep and update settings, an ssh key in the keychain, a host key          | step 8, if the person wants   |

## 1. Look first

This only reads, and lists what of the mod is on this computer. On a Mac or Linux:

```sh
app="${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}"
for p in "$app/mods/pokemon" "$app/mods/pokemon-add" "$app/mods/pokemon-pictures" "$app/data/pokemon-pictures" "$app/data/pokemon" "$HOME/.local/state/pokemon-herdr"; do
  if [ -e "$p" ]; then echo "$p"; fi
done
find "$app/layouts" -maxdepth 1 -name '*.json' -exec grep -lE '"(id|mod)": *"pokemon(-add|-ball|-column)?"' {} + 2>/dev/null
grep -lE '/mods/pokemon/(hook\.mjs|before\.sh|pi\.mjs)' "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json" "${CODEX_HOME:-$HOME/.codex}/hooks.json" "${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}/extensions/pokemon-herdr.js" 2>/dev/null
grep -HnE 'mod\.open:pokemon|pokemon\.' "$app/keys.json" 2>/dev/null
```

On Windows, in PowerShell:

```powershell
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
$claude = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { "$HOME\.claude" }
$codex = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { "$HOME\.codex" }
$pi = if ($env:PI_CODING_AGENT_DIR) { $env:PI_CODING_AGENT_DIR } else { "$HOME\.pi\agent" }
"$app\mods\pokemon", "$app\mods\pokemon-add", "$app\mods\pokemon-pictures", "$app\data\pokemon-pictures", "$app\data\pokemon", "$HOME\.local\state\pokemon-herdr" | Where-Object { Test-Path $_ }
Get-Item "$app\layouts\*.json" -ErrorAction SilentlyContinue | Select-String -List -Pattern '"(id|mod)": *"pokemon(-add|-ball|-column)?"' | ForEach-Object { $_.Path }
Get-Item "$claude\settings.json", "$codex\hooks.json", "$pi\extensions\pokemon-herdr.js" -ErrorAction SilentlyContinue | Select-String -List -Pattern '/mods/pokemon/(hook\.mjs|before\.sh|pi\.mjs)' | ForEach-Object { $_.Path }
Get-Item "$app\keys.json" -ErrorAction SilentlyContinue | Select-String -Pattern 'mod\.open:pokemon|pokemon\.'
```

Keep the list: it says which layouts have the strip, and whether an agent is connected.

Then see which Pokémon there are, with the script in [step 1 of MIGRATE.md](MIGRATE.md#1-look-at-both-saves). It only reads too. If it says `SHARED here`, this computer **keeps** a shared party. If it says `SHARED` with a name, this computer **uses** the party of that one. If it says `DAMAGED` or `UNKNOWN` for Herdr's own `store.json`, there can be Pokémon in it that it can't show. Tell the person so, with the path; step 7 says when it is kept.

## 2. Ask the person

1. **"Keep my Pokémon, or delete everything?"** Keeping is the default: the save stays in `APP/data/pokemon`, and a later install finds it. Deleting the save can't be undone. Show them the path and the names in the save, those in the PC Box too.
2. **If they want everything deleted:** offer a copy in another folder first, as in step 7.
3. **If this Mac keeps a shared party:** the other computers lose that party too as soon as it is no longer shared. **Pokemon: stop sharing** on each of them then brings its own back. If they want to go on with the shared party there, stop here and [move the party to another Mac](SHARE.md#move-the-party-to-another-mac-by-hand) first.
4. **If the mod goes from several computers that share a party:** begin with those that use it, and do the Mac that keeps it last.
5. **If a layout in the list is a copy the mod made** (`main-copy.json` or the like, with `cloned_from` in it): should it go too? It can hold other changes they made since.
6. The clone of the repo, and what they set up to share a party: see step 8.

## 3. Stop sharing

Only if step 1 said `SHARED`. Ask the person to choose **Pokemon: stop sharing**, and to wait until Herdr is back and says that the party is no longer shared, or that this computer's own is back.

**Check:** the script of MIGRATE.md no longer says `SHARED`.

## 4. Disconnect the agents

Only if step 1 listed a file of Claude Code, Codex or Pi. Ask the person to choose **Pokemon: disconnect agents** and to say yes for each agent. The mod takes out its own entries; the rest of the file stays as it was. In Codex's file an entry of the mod can stay, emptied, where a hook of the person's stands after it: Codex trusts that one by its place. For Pi it deletes its one file; the other extensions stay. Don't edit these files yourself. A Pi that is open goes on telling until the person types `/reload` there or starts it again.

**Check:** the window said "Disconnected" for each agent that was connected. Then run the look of step 1 again: it lists none of these files any more. If it still lists one, nothing was taken out of that file: show the strip and choose the command again. If the window says that Pi's file was changed by hand, the person deletes the file it names, and types `/reload` in each open Pi. A file that only the mod wrote to can be left with an empty `{ }`. That is harmless, and so is an empty `extensions` folder of Pi's.

If the mod's folders are gone already, its entries and its file for Pi do nothing, but they are still there. To take them out, do steps 2 and 3 of [INSTALL.md](INSTALL.md) again, then come back here.

## 5. Take the strip out of the layouts

For each layout that step 1 listed: ask the person to switch to it with ⇧⌘L or Ctrl+Shift+L, to show the strip if it is hidden there, to choose **Pokemon: remove from my layout** and to say yes. This also deletes the pictures the mod drew, and the large ones it loaded for its windows.

At the end, ask them to step to a layout they want to keep, such as Herdr's own, with the same keys.

**Check:** the window said "Removed from" and the layout's name, each time. Then the look of step 1 lists no layout any more. If it still lists one, and the window did open there, look for the block. `pokemon-column` stays where the person changed that column: it is harmless, and holds their terminals. A block they placed or renamed themselves, they take out by hand.

## 6. Delete the mod, then restart Herdr

Herdr can stay open for this: with the strip out of every layout, the game no longer runs.

First see that the two folders are this mod's, with the look in [step 1 of INSTALL.md](INSTALL.md#1-look-first), number 3. The title of `pokemon` must be `Pokémon Journey` and that of `pokemon-add` must be `Pokémon Journey: add`. If a folder that is there has another title or none, stop and tell the person: delete nothing.

Tell the person what you will delete. Then, on a Mac or Linux:

```sh
(cd "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}" && rm -rf mods/pokemon mods/pokemon-add mods/pokemon-pictures data/pokemon-pictures ~/.local/state/pokemon-herdr)
```

On Windows, in PowerShell:

```powershell
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
if ($app) { Remove-Item -Recurse -Force -ErrorAction SilentlyContinue "$app\mods\pokemon", "$app\mods\pokemon-add", "$app\mods\pokemon-pictures", "$app\data\pokemon-pictures", "$HOME\.local\state\pokemon-herdr" }
```

If the person wants the copy of the layout gone, and it isn't the one shown, delete that one file by its full name, such as `APP/layouts/main-copy.json`.

Then ask the person to quit Herdr and to open it again. The terminals keep running meanwhile, and you in one of them.

**Check:** the look of step 1 lists `data/pokemon` and nothing else of the mod, except a key or a `pokemon-column` that stayed. If the person keeps their Pokémon, go on with step 8.

## 7. Delete the Pokémon

Only if the person chose "delete everything". **Deleting can't be undone.** Run the script of MIGRATE.md again. What does it say for Herdr's `store.json`?

- Names, empty lists, or `no save`: delete, as below.
- `DAMAGED`: delete nothing. Go on with step 8.
- `UNKNOWN`: ask "Did you ever have Pokémon of your own in Herdr on this computer?" After a clear no, delete, as below. After any other answer, delete nothing and go on with step 8.

1. Offer the copy, in a folder that isn't there yet. On a Mac or Linux:

   ```sh
   cp -R "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/data/pokemon" ~/pokemon-save
   ```

   On Windows, in PowerShell:

   ```powershell
   $app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
   if ($app) { Copy-Item -Recurse "$app\data\pokemon" "$HOME\pokemon-save" }
   ```

   Look that `store.json` is in it.

2. Tell them once more what goes: the path, and the Pokémon in it. Files that were put aside there, such as `own-party-…json` or `store.json.before-migration-…`, are parties too. Wait for a clear yes.
3. Delete that one folder. On a Mac or Linux:

   ```sh
   (cd "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}" && rm -r data/pokemon)
   ```

   On Windows, in PowerShell:

   ```powershell
   $app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
   if ($app) { Remove-Item -Recurse -Force "$app\data\pokemon" }
   ```

4. **Only on a Mac that kept a shared party:** Herdr's core there still has the last shared copy. Look at it:

   ```sh
   echo '{"jsonrpc":"2.0","id":1,"method":"doc.get","params":{"name":"pokemon"}}' | hc connect
   ```

   `"value":null`: there is none. `"state":"live"`: it is still shared, so stop and go back to step 3. `"state":"stopped"`: delete it, with the `version` from the answer in place of `VERSION`. If the answer is a `conflict`, look again.

   ```sh
   echo '{"jsonrpc":"2.0","id":2,"method":"doc.set","params":{"name":"pokemon","version":VERSION,"value":null}}' | hc connect
   ```

   Never delete Herdr's own file of documents instead: the person's spaces and tabs are in it.

If they still have a party in Claude Code, that one stays. A later install would bring it over again.

## 8. What is left

Ask before each of these:

- **A key** that step 1 found in `keys.json`: take out that one entry. The rest stays.
- **The clone of the repo.** `git remote get-url origin` in it must name `JinHang02/herdr-pokemon`. `git status --short --ignored`, `git stash list` and `git log HEAD --branches --not --remotes --oneline` must all print nothing, or there is work in it that exists nowhere else: then leave it. Otherwise delete that one folder.
- **The other Mac in Herdr:** `hc machine rm studio`, with its real name. Only if the person doesn't work on it from here; its terminals keep running there.
- **On the Mac that kept the party**, the person can turn back what they changed in **System Settings** for it: Remote Login, sleep, and automatic macOS updates. Only they know whether something else needs it. The ssh key in the keychain and the host key are theirs too, and can stay.
- Git for Windows, Node.js and Herdr itself stay.

## 9. Check that nothing is left

Run the look of step 1 a last time. After "delete everything" it prints nothing, or `data/pokemon` alone if step 7 kept it. After "keep my Pokémon" it prints `data/pokemon` alone. `herdr-app status` shows no error of `pokemon`.

Herdr itself can still remember the strip's last size, or that it was hidden, in `APP/layouts/.state`. That is Herdr's own file: leave it.

Tell the person what is gone, what you kept and where, and what is left for them to do.
