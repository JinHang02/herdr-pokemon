# Move a party from Claude Code to Herdr

For a person who plays [Pokémon Journey in Claude Code](https://github.com/JinHang02/claude-code-pokemon) and wants to go on in Herdr. The steps are for a Mac. It is written for an agent to follow. Paste this to one:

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
- Never write a `store.json` yourself, and never copy Claude Code's file over Herdr's. The game marks what it brings over; a copy by hand lacks that. The only files you move are Herdr's own save, in steps 3B and "Go back".
- If the strip says "Couldn't bring your party over from Claude Code", tell the person the reason it gives. **Try again** is fine. Never choose **Start new**: it ends the move for good.
- If the game asks **Keep my save** or **Start fresh**, leave the answer to the person. Start fresh wipes the party.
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
    try:
        store = json.load(open(path))
        save = store.get('save') or {}
    except ValueError:
        print('  DAMAGED')
        continue
    if store.get('shared'):
        print('  SHARED', store['shared'])
    for place in ('party', 'box'):
        print(' ', place, [m.get('nickname') or m['species'] for m in save.get(place) or []])
    print('  Bag', save.get('bag') or {}, '| Pokédex', len(save.get('dex') or {}))
PY
```

The game goes down this list of Claude Code's files and takes the first one with a Pokémon in it.

- **Show the person the names in that file** and ask if this is the party they mean. If it is another file, stop: the game can't be told which to take.
- **No file has a Pokémon:** there is nothing to move. Stop.
- **A DAMAGED file comes before it:** stop and tell the person. The game doesn't pass over it. One further down doesn't matter.
- **Herdr's own save is SHARED:** stop. This Mac plays or keeps a [shared party](../README.md#use-one-party-on-several-macs). If the person wants to go on, they choose **Pokémon: stop sharing** first; then begin again.
- **Herdr's own save is DAMAGED:** stop. The game repairs it from its own copy when it starts; then begin again.

## 2. Install the mod

If the strip isn't in Herdr yet, follow [Install](../README.md#install) in the README. Ask the person to do "Add the strip" and to answer its dialog themselves.

## 3. Bring the party over

**A. Herdr had no save in step 1.** The game brings the party over by itself when the strip first shows. A message says "Brought your party over from Claude Code." Go to step 4.

If Herdr asks for a first partner instead, it didn't find Claude Code's save when it started. Choose none. Quit Herdr and open it again, as in B. If it asks again, stop: Herdr probably looks in another folder than step 1 did (`CLAUDE_CONFIG_DIR`).

**B. Herdr has a save already.** It is one from before, or one with a new game. Bringing the party over again replaces it: what was earned or caught in Herdr since then is no longer in the game. Tell the person which Pokémon are in each save, and ask which one they want to keep. If it is Herdr's, change nothing and go to step 5. If it is Claude Code's:

1. Quit Herdr, because a running game would write its own party back: `herdr-app do app.quit`, or ⌘Q. The terminals and the agents in them keep running.
2. Check that it is closed: `herdr-app status` must fail. Try for up to 10 seconds. If it still answers, stop.
3. Put Herdr's save aside. Don't delete it:

   ```sh
   cd "${HERDR_APP_HOME:-$HOME/.config/herdr-app}/data/pokemon" &&
     mv store.json "store.json.before-migration-$(date +%Y%m%d-%H%M%S)"
   ```

4. Open Herdr again: `open -a Herdr`. With the strip in sight, the game brings the party over as in A.

## 4. Check

Run the script of step 1 again. The names in Herdr's party and box, the Bag and the Pokédex must be those of Claude Code. If the person went on playing there meanwhile, small differences are fine. Then ask the person to look at the strip, and to type `party` in **Pokémon…** (⇧⌘P): it shows the levels.

### Go back

After 3B only, now or later. Quit Herdr and check that it is closed, as in 3B. Then, with the name of the file you put aside:

```sh
cd "${HERDR_APP_HOME:-$HOME/.config/herdr-app}/data/pokemon" &&
  mv store.json store.json.from-claude-code &&
  mv store.json.before-migration-DATE store.json
```

Open Herdr again. Until the person is sure, keep the file put aside: it is the only copy of that party.

## 5. Connect the agents

Ask the person to choose **Pokémon: connect agents** in the palette and to answer it themselves: it changes their own settings file. Without it, tests and pushes bring no reaction, and Claude Code's replies during background jobs count as one.

## 6. The game in Claude Code

It can stay; the two don't disturb each other. If the person wants only Herdr's, they type this in Claude Code:

```text
/plugin disable pokemon@claude-code-pokemon
```

`/plugin enable pokemon@claude-code-pokemon` brings it back, with its party as it was left.
