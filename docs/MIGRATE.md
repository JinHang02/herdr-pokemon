# Move a party from Claude Code to Herdr

For a person who plays [Pokémon Journey in Claude Code](https://github.com/JinHang02/claude-code-pokemon) and wants to go on in Herdr. It is written for an agent to follow, on macOS, Linux or Windows. Paste this to one, on the computer that has the Pokémon:

```text
Move my Pokémon from Claude Code to the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/MIGRATE.md
```

## What moves

The game does the copying itself. Nothing is converted by hand.

- **Everything in the save comes along:** the party and the PC Box with levels, XP, nicknames, held items and friendship, and the Bag, ₽, Pokédex, regions, tickets and settings.
- **Claude Code's save is only read.** It stays as it is.
- **Levels can be higher here.** Whoever is below the level it would have come with in this game is lifted to it, once. Nobody is lowered.
- **It is a copy, made once.** From then on the two games are separate: XP earned in one doesn't reach the other.
- **Two saves can't be merged.** Herdr has either its own party or the one from Claude Code.

## Rules for the agent

- Never edit, move or delete anything in `~/.claude`.
- Never write a `store.json` yourself, and never copy Claude Code's file over Herdr's. The game marks what it brings over; a copy by hand lacks that. The only files you move are Herdr's own save, in steps 3B and "Go back".
- If the strip says "Couldn't bring your party over from Claude Code", tell the person the reason it gives. **Try again** is fine. Never choose **Start new**: it ends the move for good.
- If the game asks **Keep my save** or **Start fresh**, leave the answer to the person. Start fresh wipes the party.
- The person answers every Pokémon window. In Herdr's palette (⇧⌘P on a Mac, Ctrl+Shift+P elsewhere) they choose what is written here in bold. Typing `pokemon`, without the accent, finds them.
- Ask the person before step 3B, and before turning anything off in step 6.
- If a check doesn't hold, stop and tell the person what you saw.

## 1. Look at both saves

This only reads. If `XDG_CONFIG_HOME` is set, begin this and all later commands [with this line](INSTALL.md#if-xdg_config_home-is-set). On a Mac or Linux:

```sh
python3 - <<'PY'
import glob, json, os
home = os.path.expanduser('~')
claude = os.environ.get('CLAUDE_CONFIG_DIR') or home + '/.claude'
app = os.environ.get('HERDR_APP_HOME') or (os.environ.get('XDG_CONFIG_HOME') or home + '/.config') + '/herdr-app'
files = sorted(glob.glob(claude + '/plugins/store/pokemon_claude-code-pokemon-*.json'), key=os.path.getmtime, reverse=True)
for path in files + [app + '/data/pokemon/store.json']:
    print('\n' + path)
    if not os.path.exists(path):
        print('  no save')
        continue
    try:
        store = json.load(open(path))
        save = store.get('save', {})
        save.keys()
    except (OSError, ValueError, AttributeError):
        print('  DAMAGED')
        continue
    if store.get('shared'):
        print('  SHARED', store['shared'])
    try:
        lines = [f"  {place} {[m.get('nickname') or m['species'] for m in save[place] or []]}" for place in ('party', 'box') if place in save]
        lines.append(f"  Bag {save.get('bag') or {}} | Pokédex {len(save.get('dex') or {})}")
    except (AttributeError, KeyError, TypeError):
        lines = []
    if len(lines) < 2:
        lines = ['  UNKNOWN: the file is there, but could not be read as a save. In it: ' + ', '.join(store)]
    print('\n'.join(lines))
PY
```

On Windows, in PowerShell:

```powershell
$claude = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { "$HOME\.claude" }
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
$files = @(Get-ChildItem "$claude\plugins\store\pokemon_claude-code-pokemon-*.json" -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending | ForEach-Object { $_.FullName })
foreach ($path in $files + "$app\data\pokemon\store.json") {
  "`n$path"
  if (-not (Test-Path $path)) { '  no save'; continue }
  try {
    $text = Get-Content -Raw -Encoding utf8 $path
    if (-not "$text".Trim()) { throw 'empty' }
    $store = $text | ConvertFrom-Json
    if ($store -isnot [pscustomobject]) { throw 'no store' }
    if ($store.PSObject.Properties['save'] -and $store.save -isnot [pscustomobject]) { throw 'no save' }
  } catch { '  DAMAGED'; continue }
  if ($store.shared) { "  SHARED $($store.shared | ConvertTo-Json -Compress)" }
  $places = @('party', 'box' | Where-Object { $store.save -and $store.save.PSObject.Properties[$_] })
  $all = @(foreach ($place in $places) { $store.save.$place | Where-Object { $null -ne $_ } })
  if (-not $places -or @($all | Where-Object { -not $_.species })) {
    "  UNKNOWN: the file is there, but could not be read as a save. In it: $($store.PSObject.Properties.Name -join ', ')"
    continue
  }
  foreach ($place in $places) {
    $names = foreach ($m in $store.save.$place) { if ($m.nickname) { $m.nickname } else { $m.species } }
    "  $place $($names -join ', ')"
  }
  $dex = if ($store.save.dex) { @($store.save.dex.PSObject.Properties).Count } else { 0 }
  "  Bag $($store.save.bag | ConvertTo-Json -Compress) | Pokedex $dex"
}
```

The game goes down this list of Claude Code's files and takes the first one with a Pokémon in it.

- **Show the person the names in that file** and ask if this is the party they mean. If it is another file, stop: the game can't be told which to take.
- **No file has a Pokémon:** there is nothing to move. Stop.
- **A DAMAGED file comes before it:** stop and tell the person. The game doesn't pass over it. One further down doesn't matter.
- **A file is UNKNOWN:** it holds something, but neither a party nor a PC Box that this script can read. Don't take it for an empty save. In Claude Code's files the game passes over one without a party. If it is Herdr's own, ask the person whether they ever had Pokémon in Herdr. If not, it is a game that hasn't begun: go on as if there were no save. If they did, stop, and leave the file as it is.
- **Herdr's own save is SHARED:** stop. This computer plays or keeps a [shared party](SHARE.md). If the person wants to go on, they choose **Pokemon: stop sharing** first; then begin again.
- **Herdr's own save is DAMAGED:** tell the person. The game repairs it from its own copy when it starts: if the strip isn't there yet, follow [INSTALL.md](INSTALL.md) steps 2 and 3; if it is, ask the person to open Herdr again. Then run the script again. If it still says DAMAGED, stop.

## 2. Install the mod

If the strip isn't in Herdr yet, follow [INSTALL.md](INSTALL.md) up to its step 3, then come back here.

## 3. Bring the party over

**A. Herdr had no save in step 1.** The game brings the party over by itself when the strip first shows. A message says "Brought your party over from Claude Code." Go to step 4.

If Herdr asks for a first partner instead, it didn't find Claude Code's save when it started. Choose none: ✕ closes the window. Quit Herdr and open it again, as in steps 1, 2 and 4 of B. If it asks again, stop: Herdr probably looks in another folder than step 1 did (`CLAUDE_CONFIG_DIR`).

**B. Herdr has a save already.** It is one from before, or one with a new game. Bringing the party over again replaces it: what was earned or caught in Herdr since then is no longer in the game. Tell the person which Pokémon are in each save, and ask which one they want to keep. If it is Herdr's, change nothing and go to step 5. If it is Claude Code's:

1. Quit Herdr, because a running game would write its own party back: ask the person to do it, or on a Mac run `herdr-app do app.quit` once they agree. The terminals and the agents in them keep running.
2. Check that it is closed. `command -v herdr-app` (in PowerShell `Get-Command herdr-app`) must find the command, and `herdr-app status` must then fail because no window answers. Try for up to 10 seconds. If the command isn't found, or it still answers, stop.
3. Put Herdr's save aside. Don't delete it:

   ```sh
   cd "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/data/pokemon" &&
     mv store.json "store.json.before-migration-$(date +%Y%m%d-%H%M%S)"
   ```

   On Windows, in PowerShell:

   ```powershell
   $app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
   Rename-Item "$app\data\pokemon\store.json" "store.json.before-migration-$(Get-Date -Format yyyyMMdd-HHmmss)"
   ```

4. Open Herdr again: `open -a Herdr` on a Mac; elsewhere the person opens it. With the strip in sight, the game brings the party over as in A.

## 4. Check

Run the script of step 1 again. The names in Herdr's party and box, the Bag and the Pokédex must be those of Claude Code. Levels may be higher in Herdr, never lower. If the person went on playing there meanwhile, small differences are fine. Then ask the person to look at the strip, and to type `party` in **Pokemon…**: it shows the levels.

### Go back

After 3B only, now or later. Quit Herdr and check that it is closed, as in 3B. Then run this, with the name of the file you put aside in place of `store.json.before-migration-DATE`. It is in `data/pokemon` in Herdr's folder.

```sh
cd "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/data/pokemon" && test -f store.json.before-migration-DATE &&
  { test ! -e store.json || mv store.json "store.json.from-claude-code-$(date +%Y%m%d-%H%M%S)"; } &&
  mv store.json.before-migration-DATE store.json
```

On Windows, in PowerShell:

```powershell
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } elseif ($env:XDG_CONFIG_HOME) { "$env:XDG_CONFIG_HOME\herdr-app" } else { "$HOME\.config\herdr-app" }
$save = "$app\data\pokemon\store.json"
if (Test-Path "$save.before-migration-DATE") {
  if (Test-Path $save) { Rename-Item $save "store.json.from-claude-code-$(Get-Date -Format yyyyMMdd-HHmmss)" -ErrorAction Stop }
  Rename-Item "$save.before-migration-DATE" store.json
} else { "There is no $save.before-migration-DATE" }
```

Open Herdr again. Until the person is sure, keep the file put aside: it is the only copy of that party.

## 5. Connect the agents

Ask the person to choose **Pokemon: connect agents** in the palette and to answer it themselves: it changes their own settings file. Without it, tests and pushes bring no reaction, and Claude Code's replies during background jobs count as one. [Step 5 of INSTALL.md](INSTALL.md#5-connect-the-agents-if-they-want) has the rest.

## 6. The game in Claude Code

It can stay; the two don't disturb each other. If the person wants only Herdr's, they type this in Claude Code:

```text
/plugin disable pokemon@claude-code-pokemon
```

`/plugin enable pokemon@claude-code-pokemon` brings it back, with its party as it was left.
