# Move a party from Claude Code to Herdr

For a person who plays [Pokémon Journey in Claude Code](https://github.com/JinHang02/claude-code-pokemon) and wants to go on in Herdr. It is written for an agent to follow. Paste this to one:

```text
Read https://github.com/JinHang02/herdr-pokemon/blob/main/docs/MIGRATE.md and move my Pokémon from Claude Code to Herdr.
```

## What moves

The game does the copying itself. Nothing is converted by hand.

- **Everything in the save comes along:** the party and the PC box with levels, XP, nicknames, held items and friendship, and the Bag, ₽, Pokédex, regions, tickets and settings.
- **Claude Code's save is only read.** It stays as it is.
- **It is a copy, made once.** From then on the two games are separate: XP earned in one doesn't reach the other.
- **Two saves can't be merged.** Herdr has either its own party or the one from Claude Code.

## Rules for the agent

- Never edit, move or delete anything in `~/.claude`.
- Never write a `store.json` yourself, and never copy Claude Code's file over Herdr's. The game marks what it brings over; a copy by hand lacks that.
- Ask the person before step 3B, and before turning anything off in step 6.
- If a check doesn't hold, stop and tell the person what you saw.

## 1. Look at both saves

This only reads:

```sh
python3 - <<'PY'
import glob, json, os
home = os.path.expanduser('~')
claude = os.environ.get('CLAUDE_CONFIG_DIR') or home + '/.claude'
app = os.environ.get('HERDR_APP_HOME') or home + '/.config/herdr-app'
files = sorted(glob.glob(claude + '/plugins/store/pokemon_claude-code-pokemon-*.json'), key=os.path.getmtime, reverse=True)
for path in files + [app + '/data/pokemon/store.json']:
    print('\n' + path)
    if not os.path.exists(path):
        print('  no save')
        continue
    save = json.load(open(path)).get('save') or {}
    for place in ('party', 'box'):
        print(' ', place, [m.get('nickname') or m['species'] for m in save.get(place) or []])
    print('  Bag', save.get('bag') or {}, '| Pokédex', len(save.get('dex') or {}))
PY
```

The game takes the newest file of Claude Code that has a Pokémon in it, the first one listed here with one. No such file: there is nothing to move, so stop. A file that can't be read: stop too.

## 2. Install the mod

Follow [Install](../README.md#install) in the README, up to and including "Add the strip", if the strip isn't in Herdr yet. If a dialog in Herdr asks for a first partner, the person must not choose one: go to step 3.

## 3. Bring the party over

**A. Herdr had no save in step 1.** The game brings the party over by itself when the strip first shows. A message says "Brought your party over from Claude Code." Go to step 4.

**B. Herdr has a save already.** It is one from before, or one with a new game. Bringing the party over again replaces it: what was earned or caught in Herdr since then is no longer in the game. Tell the person which Pokémon are in each save, and ask which one they want to keep. If it is Claude Code's:

1. Quit Herdr, because a running game would write its own party back: `herdr-app do app.quit`, or ⌘Q. The terminals and the agents in them keep running.
2. Check that it is closed. `herdr-app status` must fail.
3. Put Herdr's save aside. Don't delete it:

   ```sh
   cd "${HERDR_APP_HOME:-$HOME/.config/herdr-app}/data/pokemon"
   mv store.json "store.json.before-migration-$(date +%Y%m%d-%H%M%S)"
   ```

4. Open Herdr again. With the strip in sight, the game brings the party over as in A.

## 4. Check

Run the script of step 1 again. The names in Herdr's party and box, the Bag and the Pokédex must be those of Claude Code. If the person went on playing there meanwhile, small differences are fine. Then ask the person to look at the strip, and to type `party` in **Pokémon…** (⇧⌘P): it shows the levels.

If something is missing, go back: quit Herdr, put the file from step 3B back as `store.json`, and open Herdr again.

## 5. Connect the agents

Ask the person to choose **Pokémon: connect agents** in the palette and to answer it themselves: it changes their own settings file. Without it, tests and pushes bring no reaction, and Claude Code's replies during background jobs count as one.

## 6. The game in Claude Code

It can stay; the two don't disturb each other. If the person wants only Herdr's, they type this in Claude Code:

```text
/plugin disable pokemon@claude-code-pokemon
```

`/plugin enable pokemon@claude-code-pokemon` brings it back, with its party as it was left.
