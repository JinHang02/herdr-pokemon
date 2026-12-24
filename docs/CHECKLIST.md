# Feature checklist

Every feature the game has in Claude Code, and what checks it in Herdr. It is the gate for a release.

- **Check** is `scenario:line` in `e2e/scenarios/`, run in a real Herdr. The line named fails when the feature is gone: it reads the game's state, its screen's text or the save. A capture alone counts for nothing.
- **ok**: such a line is there, and its last run passed.
- **unit only**: only `npm test` checks it: `file:line` in `tests/game/`, or in `tests/herdr/` where it says so.
- **Capture** is a picture in `e2e/captures/`, without its `.png`. A state can't tell how something is drawn, so what is drawn over the scene is "unit only" with its capture beside it.
- **not in Herdr**: its test passes on Claude Code's band alone. On the strip the clicked one walks on, on purpose (`tests/herdr/strip.test`).

**The guard**: while the code gets smaller, these keep their expected values: the scenarios and tests this list names, `tests/herdr/guard.test` (what each command answers to one list of lines; `choose`, `keep` and `fresh yes` are only refused there and `restart yes` is not asked, which `journey` runs; each screen cell by cell, saves of every age, the Mart's stock), `tests/herdr/pictures.test` (every pixel of the strip), `every-evolution.test`, `save.test`, and in `tests/herdr/` host, cut, connect, install, outcome, events and feed. An import or a call in them may change, in a commit of its own.

Run it all with `npm run e2e`, one scenario with `npm run e2e -- <name>`.

## 1. The party in the strip

| Feature                                                | Check                      | Capture                          | Result    |
| ------------------------------------------------------ | -------------------------- | -------------------------------- | --------- |
| Up to three, the lead first                            | save:32, menu:165          | save-changed, menu-lead          | ok        |
| They walk about by themselves                          | agents:68                  | agents-idle                      | ok        |
| The lead is drawn in front; they keep inside the strip | scene.test:101, 93         | agents-idle                      | unit only |
| An agent works: they run                               | agents:34                  | agents-working                   | ok        |
| The thought bubble and its counting dots               | scene.test:338             | agents-working, agents-working-2 | unit only |
| A turn ends: a hop                                     | agents:46                  | agents-done                      | ok        |
| A commit: a cheer                                      | agents:118                 | agents-commit                    | ok        |
| The confetti of a cheer                                | scene.test:154             | plays-normal-cheer-2             | unit only |
| An agent waits, in view or not: all stand still        | agents:52, 57, 91; rest:47 | agents-blocked                   | ok        |
| The "!" over them                                      | scene.test:455             | agents-blocked                   | unit only |
| An error stops the run                                 | agents:75                  | agents-error                     | ok        |
| Asleep after 5 minutes at rest, not before             | rest:31, 33                | agents-asleep                    | ok        |
| The Zs over a sleeper                                  | scene.test:190             | agents-asleep                    | unit only |
| Woken by work, by another tab, by coming back in sight | agents:219, rest:40, 121   |                                  | ok        |
| With none waiting, it is with the one looked at        | agents:86, 94, 98          | agents-three-working             | ok        |
| It goes on while hidden and in no layout               | agents:210, button:66, 95  | button-hidden-dark               | ok        |
| Gold motes round one that is ready to evolve           | scene.test:643             | evolve-rays                      | unit only |

## 2. The party menu

| Feature                                                      | Check                    | Capture                      | Result       |
| ------------------------------------------------------------ | ------------------------ | ---------------------------- | ------------ |
| A click on a Pokémon opens its menu, on another one moves it | menu:35, 46              | menu-rows, menu-moved        | ok           |
| A click on the sky closes it, on its own one it stays        | menu:52, 63              |                              | ok           |
| The clicked one stands still, facing front                   | strip.test:112           | menu-rows                    | not in Herdr |
| SUMMARY                                                      | menu:69                  | menu-summary                 | ok           |
| ITEM: its pages, by mouse and by key                         | menu:80, 83, 86          | menu-items, menu-items-2     | ok           |
| ITEM: one it can't use is refused, and kept                  | menu:88, 90              | menu-item-refused            | ok           |
| ITEM: give, take, swap for the one held                      | menu:96, 102, 121        | menu-take, menu-item-swapped | ok           |
| ITEM: a Rare Candy is a level                                | menu:130                 | menu-rare-candy              | ok           |
| PET, which writes nothing                                    | menu:137, 139            | menu-pet                     | ok           |
| The hop and the heart of a PET                               | scene.test:737           | menu-pet                     | unit only    |
| EVOLVE: now                                                  | evolve:80, 97            | menu-ready, menu-evolve      | ok           |
| EVOLVE: stop it, let it again                                | menu:153, 159            | menu-evolve-stopped          | ok           |
| EVOLVE: why not yet                                          | hours:73                 | hours-refused                | ok           |
| LEAD, which the lead has not                                 | menu:37, 164             | menu-lead                    | ok           |
| SWAP W/ PC: pages, search, no match                          | menu:171, 176, 184       | menu-swap, menu-swap-none    | ok           |
| NICKNAME: typed, pasted, refused, cancelled, cleared         | menu:193, 203, 214, 230  | menu-nickname                | ok           |
| MOVE TO PC: no and yes                                       | menu:238, 241            | menu-move                    | ok           |
| RELEASE: no and yes                                          | menu:250, 254            | menu-release                 | ok           |
| CANCEL, Escape, and a letter that goes to the command box    | menu:262, 249, 265       |                              | ok           |
| The last one can't leave                                     | menu:259                 | menu-last                    | ok           |
| Arrow keys and Enter                                         | menu:78, 173, 80         |                              | ok           |
| Left alone for a minute it closes                            | menu:271                 |                              | ok           |
| Its Pokémon gone meanwhile: it says so and closes            | party-menu-flow.test:420 |                              | unit only    |

## 3. Wild visitors

| Feature                                                       | Check                                      | Capture                    | Result    |
| ------------------------------------------------------------- | ------------------------------------------ | -------------------------- | --------- |
| One comes by itself, 10 minutes on at the earliest            | catch:52                                   |                            | ok        |
| It is of the region the party is in                           | catch:55                                   |                            | ok        |
| It runs off when the party sails                              | catch:57                                   |                            | ok        |
| `/pokemon-play wild <name>`, shiny too                        | catch:80, 113, 116                         | catch-visitor              | ok        |
| It is told, and closes an open menu                           | catch:52, 74                               | catch-menu-gone            | ok        |
| The rustle before it, the "!" of the party                    | scene.test:303                             | plays-normal-wild-pidgey-2 | unit only |
| A throw by click, and a miss                                  | catch:76, 90                               | catch-missed               | ok        |
| It breaks free and stays                                      | catch:96, 99                               | catch-broke-free           | ok        |
| It flees                                                      | catch:101, 103                             | catch-fled                 | ok        |
| Caught: into the party, else the PC box                       | catch:111, 116                             | catch-party, catch-box     | ok        |
| No room: no ball flies                                        | catch:125, 126                             | catch-full                 | ok        |
| Seen and caught in the Pokédex                                | catch:82, 111                              |                            | ok        |
| The odds by species                                           | catch.test:71                              |                            | unit only |
| Rarity, and who comes at dusk, at the lake, under a full moon | encounter.test:83, 143; moon.test:157, 182 |                            | unit only |

## 4. Progress

| Feature                                                   | Check                 | Capture             | Result    |
| --------------------------------------------------------- | --------------------- | ------------------- | --------- |
| +2 XP for a turn, +10 for a commit, once                  | agents:48, 121        |                     | ok        |
| Nothing for an empty commit                               | agents:189            |                     | ok        |
| A commit of a turn that ends in an error is paid          | agents:199            | agents-error-commit | ok        |
| +5 XP for tests that pass                                 | hooks:87, hooks-codex |                     | ok        |
| ₽10 for each XP                                           | agents:49             |                     | ok        |
| A level by work                                           | agents:223            |                     | ok        |
| Lucky Egg: half as much again                             | agents:234            |                     | ok        |
| Friendship by work, half as much again with a Soothe Bell | agents:235            |                     | ok        |
| Time together, half as much again with a Soothe Bell      | agents:237, 239       |                     | ok        |
| All of it is there after a restart                        | rest:94, 95           |                     | ok        |
| The `+₽` by the wallet                                    | commands.test:2271    | hooks-claude-passed | unit only |

## 5. Evolution

| Feature                                                         | Check                          | Capture                        | Result    |
| --------------------------------------------------------------- | ------------------------------ | ------------------------------ | --------- |
| By level                                                        | evolve:97                      | evolve-rays-after              | ok        |
| A level of at least 30, for a way of the games that is not here | evolution.test:129             |                                | unit only |
| By a stone                                                      | evolve:109                     | evolve-white                   | ok        |
| By a trade: the Linking Cord                                    | evolve:133                     | evolve-cord                    | ok        |
| By a trade with an item                                         | evolve:138                     | evolve-trade                   | ok        |
| By friendship                                                   | evolve:118                     | evolve-gradient                | ok        |
| By friendship at night: Umbreon                                 | hours:54, 106                  | hours-umbreon                  | ok        |
| By friendship by day: Espeon                                    | commands.test:1872             |                                | unit only |
| By an item held at night, by day                                | hours:54, called at 83, 107    | hours-weavile, hours-chansey   | ok        |
| Refused at the wrong time of day, told why                      | hours:69, 82                   | hours-refused                  | ok        |
| Under a full moon: Ursaluna                                     | hours:54, called at 99         | hours-ursaluna                 | ok        |
| Beside a species, beside a type in the party                    | evolve:148, hours:54           | evolve-party, hours-pangoro    | ok        |
| By gender                                                       | commands.test:975, 1051        |                                | unit only |
| One that brings another along: Shedinja                         | evolve:157                     | evolve-shed                    | ok        |
| The form of the time of day: Midnight Lycanroc                  | hours:101                      | hours-lycanroc                 | ok        |
| The form of the region chosen: Alola                            | evolve:126                     | evolve-alola                   | ok        |
| The form of the region chosen: Hisui                            | region.test:131                |                                | unit only |
| Everstone                                                       | menu:153, commands:111         | menu-evolve-stopped            | ok        |
| Manual: told when it is ready                                   | evolve:77                      | evolve-rays                    | ok        |
| Auto                                                            | evolve:172, journey:124        | evolve-auto, journey-by-itself | ok        |
| Two ready at once: one after the other                          | evolution-screen-band.test:384 |                                | unit only |
| The evolution screen, to its end and closed early               | evolve:94, 49                  | evolve-rays-end                | ok        |
| Style: rays                                                     | evolve:87                      | evolve-rays                    | ok        |
| Style: white                                                    | evolve:42, called at 108       | evolve-white                   | ok        |
| Style: gradient                                                 | evolve:42, called at 117       | evolve-gradient                | ok        |
| `/pokemon-play evolve`, which changes nothing                   | evolve:179                     | evolve-preview-white-end       | ok        |

## 6. Items and the Bag

| Feature                                                 | Check                | Capture               | Result |
| ------------------------------------------------------- | -------------------- | --------------------- | ------ |
| `bag`, `give`, `take`, `everstone`                      | commands:110, 111    |                       | ok     |
| Give and take by the menu                               | menu:96, 102         | menu-items, menu-take | ok     |
| What is used up leaves the Bag, what is held comes back | evolve:110, menu:121 |                       | ok     |
| All of it is there after a restart                      | menu:275             | menu-restarted        | ok     |

## 7. The PokéMart

| Feature                                  | Check                          | Capture                                      | Result |
| ---------------------------------------- | ------------------------------ | -------------------------------------------- | ------ |
| Opened by the wallet's pill, by `mart`   | screens:54, commands:139       | screens-mart, commands-mart                  | ok     |
| Tab Stones                               | screens:66                     | screens-mart-tab-1                           | ok     |
| Tab Hold items                           | screens:123                    | screens-mart-metal-coat                      | ok     |
| Tab Special                              | screens:123                    | screens-mart-linking-cord                    | ok     |
| Tab Other                                | screens:123                    | screens-mart-lucky-egg                       | ok     |
| Tab Tickets, opened by the region's pill | screens:143                    | screens-tickets                              | ok     |
| How many, Max, the buy, by mouse         | screens:64, 72, 66             | screens-mart-bought                          | ok     |
| Tabs, rows, how many, the buy, x, by key | screens:91, 102, 104, 107, 160 | screens-mart-scrolled                        | ok     |
| Not enough ₽; no more than 999           | screens:133, 77                | screens-mart-too-dear, screens-mart-bag-full | ok     |
| By typing: `buy`                         | commands:111                   |                                              | ok     |
| Shut while a visitor is out              | catch:84                       |                                              | ok     |

## 8. Regions

| Feature                                                             | Check                   | Capture                                       | Result |
| ------------------------------------------------------------------- | ----------------------- | --------------------------------------------- | ------ |
| A ticket: refused, bought, owned                                    | screens:147, 154, 155   | screens-ticket-refused, screens-ticket-bought | ok     |
| No ticket, no crossing                                              | screens:140             |                                               | ok     |
| `travel` to Kanto, Johto, Hoenn, Sinnoh, Unova, Kalos, Alola, Galar | catch:60                |                                               | ok     |
| The ferry's screen, to its end and closed early                     | screens:166, 175, 220   | screens-ferry, screens-ferry-late             | ok     |
| The region's name in the strip                                      | screens:142 (its click) | screens-johto                                 | ok     |
| There after a restart                                               | screens:199             |                                               | ok     |

## 9. Land, sky and weather

| Feature                             | Check                             | Capture                      | Result    |
| ----------------------------------- | --------------------------------- | ---------------------------- | --------- |
| Day                                 | plays:61, word at 17              | plays-normal-day-2           | ok        |
| Dusk                                | plays:61, word at 17              | plays-normal-dusk-2          | ok        |
| Night                               | plays:61, word at 17              | plays-normal-night-2         | ok        |
| Dawn                                | plays:61, word at 17              | plays-normal-dawn-2          | ok        |
| Meadow                              | plays:61, word at 18              | plays-normal-meadow-2        | ok        |
| Hills                               | plays:61, word at 18              | plays-normal-hills-2         | ok        |
| Mountains                           | plays:61, word at 18              | plays-normal-mountains-2     | ok        |
| Lake                                | plays:61, word at 18              | plays-normal-lake-2          | ok        |
| Forest                              | plays:61, word at 18              | plays-normal-forest-2        | ok        |
| Rain                                | plays:61, word at 19, drawn at 73 | plays-normal-rain-2          | ok        |
| Snow                                | plays:61, word at 19, drawn at 73 | plays-normal-snow-2          | ok        |
| Fog                                 | plays:61, word at 19, drawn at 73 | plays-normal-fog-2           | ok        |
| Clear                               | plays:61, word at 19              | plays-normal-clear-2         | ok        |
| Full moon                           | plays:61, word at 21              | plays-normal-full-moon-2     | ok        |
| New moon                            | plays:61, word at 22              | plays-normal-new-moon-2      | ok        |
| Crescent moon                       | plays:61, word at 23              | plays-normal-crescent-moon-2 | ok        |
| Half moon                           | plays:61, word at 24              | plays-normal-half-moon-2     | ok        |
| Gibbous moon                        | plays:61, word at 25              | plays-normal-gibbous-moon-2  | ok        |
| `<time> <place>` together           | plays:61, word at 26              | plays-normal-dusk-lake-2     | ok        |
| Time of day by the clock            | hours:115                         |                              | ok        |
| The real moon                       | hours:81                          |                              | ok        |
| Land and weather change by the hour | hours:120                         |                              | ok        |
| Clouds, shimmer, stars, fireflies   | backdrop.test:48, scene.test:270  | plays-normal-night-2         | unit only |
| A Water type hops in the rain       | weather.test:181                  |                              | unit only |

## 10. The PC box

| Feature                                            | Check                       | Capture               | Result |
| -------------------------------------------------- | --------------------------- | --------------------- | ------ |
| `box`, `box <name>`                                | commands:110                |                       | ok     |
| 30 to a page                                       | catch:66, 67                |                       | ok     |
| `find`                                             | commands:110                |                       | ok     |
| `add`, `deposit`                                   | commands:111, evolve:62, 72 |                       | ok     |
| `release`: asked first, the right one of two, once | journey:92, 101, 104        | journey-release-asked | ok     |
| `nickname`                                         | commands:111                |                       | ok     |
| There after a restart                              | commands:158, catch:138     |                       | ok     |

## 11. Starting out

| Feature                                                                             | Check                                            | Capture                                | Result    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------------- | --------- |
| The party comes over from Claude Code, once                                         | save:32, 54                                      | save-changed                           | ok        |
| A damaged save is set aside and told                                                | save:65, 66                                      | save-damaged                           | ok        |
| The game goes on from the copy of the last good save                                | save:61, 62                                      | save-damaged                           | ok        |
| The copy is damaged too: the party of Claude Code comes again                       | save:74, 75                                      |                                        | ok        |
| The copy never undoes a restart                                                     | save:87, 89                                      | save-restarted-damaged                 | ok        |
| The copy is made again once an hour                                                 | tests/herdr/host.test:476                        |                                        | unit only |
| After Herdr cut some of the game off, it starts anew: nothing undone, nothing twice | tests/herdr/cut.test:16                          |                                        | unit only |
| Nothing to bring over: try again, start new                                         | save:109, 121, 130                               | save-failed, save-asking, save-new     | ok        |
| Herdr's save put aside, Claude Code's party comes again (docs/MIGRATE.md)           | save:133                                         | save-migrated                          | ok        |
| Keep or fresh, for a save from before the regions                                   | screens:49, 263                                  | screens-keep-or-fresh, screens-fresh   | ok        |
| `keep`, `fresh`                                                                     | journey:79, 172                                  |                                        | ok        |
| The starter screen, by mouse and by key                                             | screens:254, 212                                 | screens-starter, screens-starter-asked | ok        |
| `choose`                                                                            | journey:159                                      |                                        | ok        |
| `choose` for a starter put off: told once, then opened again, with the keys         | screens:184, 190, 191                            | screens-starter-later                  | ok        |
| `choose` for the first partner of a new player, put off                             | install:348                                      | install-fresh-later                    | ok        |
| The starters of Kanto and Johto                                                     | screens:245, 212                                 |                                        | ok        |
| The starters of the six other regions                                               | region-starters.test:375, travel-regions.test:40 |                                        | unit only |
| `restart`: no and yes                                                               | screens:234, 237; journey:150, 156               | screens-restart                        | ok        |

## 12. Settings

| Feature                                                 | Check                         | Capture                               | Result    |
| ------------------------------------------------------- | ----------------------------- | ------------------------------------- | --------- |
| `off`, `on`                                             | commands:111                  |                                       | ok        |
| "Let them out", the button in the strip while they rest | tests/herdr/box-view.test:204 | commands-off                          | unit only |
| `size small`, `normal`, `auto`                          | commands:111, save:38         | save-changed                          | ok        |
| `evolution <style>`                                     | commands:111, evolve:103      |                                       | ok        |
| `region <name>`                                         | commands:111, evolve:122      |                                       | ok        |
| `evolve auto`, `evolve manual`                          | commands:111                  |                                       | ok        |
| Palette: Pokémon…, about, hide / show, switch size      | box:31, 124, 172, 174         | box-open, box-about                   | ok        |
| The Poké Ball in the bar                                | button:37, 45, 71             | button-shown-dark, button-hidden-dark | ok        |

### The layout

| Feature                                                                   | Check                 | Capture                  | Result |
| ------------------------------------------------------------------------- | --------------------- | ------------------------ | ------ |
| Add to my layout: no is first, and writes nothing                         | install:110, 116, 120 | install-main-asks        | ok     |
| Add to Herdr's own layout: into a copy, the original left alone           | install:125, 129, 133 | install-main-added       | ok     |
| Add to a layout of the person: the strip, and the ball in the status row  | install:205, 209      | install-zed-running      | ok     |
| No status row: the strip alone, said first                                | install:274           | install-bare-running     | ok     |
| A second time there is nothing to add                                     | install:146, 150      | install-twice            | ok     |
| There after a restart                                                     | install:154, 155      | install-restarted        | ok     |
| What it must leave alone is refused, told why                             | install:295, 300      | install-refused-taken    | ok     |
| A layout changed while the dialog is open is not written over             | install:264, 267      | install-changed          | ok     |
| Remove from my layout: no is first; yes gives the file back to the letter | install:171, 175, 236 | install-main-remove-asks | ok     |
| Remove keeps the person's own edits, and the save                         | install:259, 186      |                          | ok     |

## 13. What the hooks tell

Each with the payloads of Claude Code (`hooks`) and of Codex (`hooks-codex`, which runs the same lines).

| Feature                                                            | Check               | Capture                           | Result |
| ------------------------------------------------------------------ | ------------------- | --------------------------------- | ------ |
| Tests pass: a cheer                                                | hooks:84            | hooks-claude-passed               | ok     |
| Tests or a build fail: a faint                                     | hooks:93, 101       | hooks-claude-failed               | ok     |
| An edit that fails: a faint (Claude Code; Codex doesn't tell)      | hooks:105           |                                   | ok     |
| Three failures in a row: a faint (Claude Code; Codex doesn't tell) | hooks:130           |                                   | ok     |
| Push: Pidgey with a letter                                         | hooks:141           | hooks-claude-push                 | ok     |
| Install: boxes                                                     | hooks:141           | hooks-claude-boxes                | ok     |
| Stash: dug in                                                      | hooks:141           | hooks-claude-stash                | ok     |
| Rebase: a warp                                                     | hooks:141           | hooks-claude-rebase               | ok     |
| Lint passes: a sparkle                                             | hooks:141           | hooks-claude-lint                 | ok     |
| Conflict: confused                                                 | hooks:151           | hooks-claude-conflict             | ok     |
| `rm -rf`: eyes covered                                             | hooks:151           | hooks-claude-rm                   | ok     |
| A test or build of 30 s: Strength, until it ends                   | hooks:187, 194      | hooks-claude-strength             | ok     |
| Compaction, and the spring at its end                              | hooks:161, 170      | hooks-claude-compacting           | ok     |
| Subagents                                                          | hooks:173, 185      | hooks-claude-subagent             | ok     |
| A turn of 10 minutes: the campfire                                 | hooks:196, rest:58  | hooks-claude-camp, agents-camp    | ok     |
| A commit: a cheer, paid once with git                              | hooks:208, 211, 219 |                                   | ok     |
| Each reply of a Claude Code that stays at work: +2 and a hop, once | hooks:235, 245      | hooks-claude-reply                | ok     |
| A commit in the middle of a turn: paid within a minute, once       | hooks:243, 245      |                                   | ok     |
| `/pokemon-play` for each of them                                   | plays:61            | plays-normal-push-2 …             | ok     |
| Connecting and disconnecting                                       | connect:137, 170    | connect-claude, disconnect-claude | ok     |

## 14. Commands

`commands:105` fails when the game knows a word the scenario doesn't try. Each is typed into the command box; the line given holds what it must answer and what the save must hold then, compared at 109 to 111.

| Feature                                                   | Check                          | Capture                    | Result |
| --------------------------------------------------------- | ------------------------------ | -------------------------- | ------ |
| `/pokemon` alone                                          | commands:56                    |                            | ok     |
| `<name>`, `shiny <name>`                                  | commands:55, box:88            |                            | ok     |
| `random`                                                  | commands:57, journey:130       |                            | ok     |
| `party`                                                   | commands:31                    | commands-party             | ok     |
| `box`                                                     | commands:32, 33                |                            | ok     |
| `find`                                                    | commands:34                    |                            | ok     |
| `bag`                                                     | commands:35                    |                            | ok     |
| `give`                                                    | commands:36                    |                            | ok     |
| `take`                                                    | commands:38, 39                |                            | ok     |
| `everstone`                                               | commands:37                    |                            | ok     |
| `nickname`                                                | commands:40, 41                |                            | ok     |
| `deposit`                                                 | commands:42                    |                            | ok     |
| `add`                                                     | commands:43                    |                            | ok     |
| `release`, asked first                                    | commands:45, 49, 51            | journey-release-asked      | ok     |
| `remove`, the same                                        | commands:53, 54                |                            | ok     |
| `evolve`, `auto`, `manual`                                | commands:58, 60, 61            |                            | ok     |
| `evolution`                                               | commands:69                    |                            | ok     |
| `region`                                                  | commands:70                    |                            | ok     |
| `size`                                                    | commands:65, 66, 67, 68        |                            | ok     |
| `off`                                                     | commands:75                    |                            | ok     |
| `on`                                                      | commands:76                    |                            | ok     |
| `mart`                                                    | commands:139                   | commands-mart              | ok     |
| `buy`                                                     | commands:62, 63                |                            | ok     |
| `travel`                                                  | commands:71, journey:139       |                            | ok     |
| `choose`                                                  | commands:72, journey:159       |                            | ok     |
| `keep`                                                    | commands:73, journey:79        |                            | ok     |
| `fresh`                                                   | commands:74, journey:172       |                            | ok     |
| `restart`                                                 | commands:144, 148, journey:156 | screens-restart            | ok     |
| `help`                                                    | commands:77, 78                | commands-help              | ok     |
| `dex`, `/pokedex`                                         | commands:79, 80, 81            |                            | ok     |
| `/pokemon-play hop`                                       | plays:61, word at 27           | plays-normal-hop-2         | ok     |
| `/pokemon-play cheer`                                     | plays:61, word at 28           | plays-normal-cheer-2       | ok     |
| `/pokemon-play faint`                                     | plays:61, word at 29           | plays-normal-faint-2       | ok     |
| `/pokemon-play sleep`                                     | plays:61, word at 30           | plays-normal-sleep-2       | ok     |
| `/pokemon-play squash`                                    | plays:61, word at 31           | plays-normal-squash-2      | ok     |
| `/pokemon-play work`                                      | plays:61, word at 32           | plays-normal-work-2        | ok     |
| `/pokemon-play clones`                                    | plays:61, word at 33           | plays-normal-clones-2      | ok     |
| `/pokemon-play push`                                      | plays:61, word at 34           | plays-normal-push-2        | ok     |
| `/pokemon-play boulder`                                   | plays:61, word at 35           | plays-normal-boulder-2     | ok     |
| `/pokemon-play boxes`                                     | plays:61, word at 36           | plays-normal-boxes-2       | ok     |
| `/pokemon-play confused`                                  | plays:61, word at 37           | plays-normal-confused-2    | ok     |
| `/pokemon-play stash`                                     | plays:61, word at 38           | plays-normal-stash-2       | ok     |
| `/pokemon-play rebase`                                    | plays:61, word at 39           | plays-normal-rebase-2      | ok     |
| `/pokemon-play camp`                                      | plays:61, word at 40           | plays-normal-camp-2        | ok     |
| `/pokemon-play sparkle`                                   | plays:61, word at 41           | plays-normal-sparkle-2     | ok     |
| `/pokemon-play eyes`                                      | plays:61, word at 42           | plays-normal-eyes-2        | ok     |
| `/pokemon-play` with a time, a place, a weather or a moon | plays:61                       | see 9                      | ok     |
| `/pokemon-play moon`, its answer only                     | commands:86                    |                            | ok     |
| `/pokemon-play wild`                                      | plays:61, word at 45, catch:80 | plays-normal-wild-pidgey-2 | ok     |
| `/pokemon-play evolve`                                    | evolve:178                     | evolve-preview-white-end   | ok     |
| Typeahead: ↑ ↓, Tab, a click, what follows                | box:57, 66, 70, 73             | box-typing, box-members    | ok     |
| Words that mean nothing point to `help`                   | box:103                        |                            | ok     |

## 15. Toasts and sounds

`told` waits for the toast's text in the game's state, which is written just before Herdr is asked to show it. That Herdr is asked is `tests/herdr/host.test:623`; that it shows is in the captures.

| Feature                                          | Check                       | Capture      | Result            |
| ------------------------------------------------ | --------------------------- | ------------ | ----------------- |
| A visitor, one caught, no room, one that ran off | catch:52, 109, 115, 125, 57 | catch-party  | ok                |
| Ready to evolve                                  | evolve:77                   | evolve-rays  | ok                |
| An evolution that has happened                   | evolve:98                   | evolve-white | ok                |
| The menu's: refused, petted, named               | menu:88, 137, 193, 229      | menu-pet     | ok                |
| A starter, a save kept                           | screens:211, 48             |              | ok                |
| An answer that comes with the box shut           | box:164                     |              | ok                |
| A damaged save                                   | save:66                     | save-damaged | ok                |
| None at rest, none twice                         | agents:222, save:54         |              | ok                |
| Sounds                                           |                             |              | the game has none |

## 16. One party on several Macs

Two cores on one Mac stand for two Macs; the test restarts Herdr itself. A real second Mac, `ssh` and Herdr's own restart after a yes were never tried.

| Feature                                                           | Check                    | Capture                         | Result    |
| ----------------------------------------------------------------- | ------------------------ | ------------------------------- | --------- |
| “Use a shared party”: whose party it is, No first, Escape is a no | share:47, 100, 107       | share-use                       | ok        |
| No Mac shares; one that can't be reached is named                 | share:91, 114            | share-none, share-use-one-away  | ok        |
| After the yes and a restart: that party, and a toast that says so | share:134, 135           | share-used                      | ok        |
| What one Mac changes, the other shows; no change is lost          | share:148, 174           | share-both                      | ok        |
| “Waiting for …”, and back by itself                               | share:171, 174           | share-waiting, share-back       | ok        |
| “Stop sharing”: this Mac's own party, untouched                   | share:218, 223           | share-stop, share-own           | ok        |
| “Share this party”, a restart, and “stop sharing” here            | share:234, 235, 254, 255 | share-this, share-shared        | ok        |
| Each agent is paid once                                           | share:84                 | share-agents, share-agents-both | ok        |
| Killed at any step of share, use and stop: one whole party        | tests/herdr/shared.test  |                                 | unit only |
| A line that drops during a purchase, a catch or XP: made once     | tests/herdr/shared.test  |                                 | unit only |
| The move to another Mac by hand                                   | tests/herdr/game.test    |                                 | unit only |

## Speed

| Feature                                                 | Check                           | Capture | Result    |
| ------------------------------------------------------- | ------------------------------- | ------- | --------- |
| CPU: calm, walking, hidden, covered                     | cpu, cpu-lake, cpu-forest, cost |         | ok        |
| A screen that stands still is not drawn again           | menu:42, screens:59             |         | ok        |
| 10 pictures a second at work, 5 strolling, 3.3 asleep   | beat.test:126, 159, 160         |         | unit only |
| An evolution and the ferry: 10 redraws a second at most | evolve:92, screens:174          |         | ok        |

`cpu`, measured on 2026-12-23 on an M2 Pro, in points of one core. Over the hidden strip: walking in rain +11.1, in clear weather +9.0, calm +6.4 and +5.5. Hidden, over a layout without it: +0.7. `cpu-lake` and `cpu-forest` last ran before the clean-up of the code.

## Left behind on purpose

Standing still under the pointer, the spinner's words and tips, and the status line: Herdr has no place for them.
