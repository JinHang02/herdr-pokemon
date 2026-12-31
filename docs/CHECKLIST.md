# Feature checklist

Every feature the game has in Claude Code and those it has in Herdr alone, and what checks each in Herdr. It is the gate for a release.

- **Check** is `scenario:line` in `e2e/scenarios/`, run in a real Herdr. The line named fails when the feature is gone: it reads the game's state, its screen's text or the save. A capture alone counts for nothing.
- **ok**: such a line is there, and its last run passed.
- **to run**: such a line is there, and no run of it that passed is noted here yet.
- **over in rain**: it ran, and all but that is within its limit. The numbers are below the table.
- **unit only**: only `npm test` checks it: `file:line` in `tests/game/`, or in `tests/herdr/` where it says so.
- **Capture** is a picture in `e2e/captures/`, without its `.png`. A state can't tell how something is drawn, so what is drawn over the scene is "unit only" with its capture beside it.
- **not in Herdr**: its test passes on Claude Code's band alone. On the strip the clicked one walks on, on purpose (`tests/herdr/strip.test`).

**The guard**: while the code gets smaller, these keep their expected values: the scenarios and tests this list names, `tests/herdr/guard.test` (what each command answers to one list of lines; `choose`, `keep` and `fresh yes` are only refused there and `restart yes` is not asked, which `journey` runs; each screen cell by cell, saves of every age, the Mart's stock), `tests/herdr/pictures.test` (every pixel of the strip), `every-evolution.test`, `save.test`, and in `tests/herdr/` host, cut, connect, install, outcome, events and feed. An import or a call in them may change, in a commit of its own.

**The version**: raise `mods/pokemon/version.txt` by one in each push that players should get, or nobody is told of it. `npm run build` prints it, and [RECIPE.md](../RECIPE.md#watch-out) says when to leave it.

Run one scenario with `npm run e2e -- <name>`, or several with their names one after the other. There is no command for all of them. What a run needs is in [e2e/README.md](../e2e/README.md).

## 1. The party in the strip

| Feature                                                | Check                      | Capture                          | Result    |
| ------------------------------------------------------ | -------------------------- | -------------------------------- | --------- |
| Up to three, the lead first                            | save:32, menu:172          | save-changed, menu-lead          | ok        |
| They walk about by themselves                          | agents:69                  | agents-idle                      | ok        |
| The lead is drawn in front; they keep inside the strip | scene.test:101, 93         | agents-idle                      | unit only |
| An agent works: they run                               | agents:34                  | agents-working                   | ok        |
| The thought bubble and its counting dots               | scene.test:345             | agents-working, agents-working-2 | unit only |
| A turn ends: a hop                                     | agents:47                  | agents-done                      | ok        |
| A commit: a cheer                                      | agents:119                 | agents-commit                    | ok        |
| The confetti of a cheer                                | scene.test:154             | plays-normal-cheer-2             | unit only |
| An agent waits, in view or not: all stand still        | agents:53, 58, 92; rest:47 | agents-blocked                   | ok        |
| The "!" over them                                      | scene.test:462             | agents-blocked                   | unit only |
| An error stops the run                                 | agents:76                  | agents-error                     | ok        |
| Asleep after 5 minutes at rest, not before             | rest:31, 33                | agents-asleep                    | ok        |
| The Zs over a sleeper                                  | scene.test:190             | agents-asleep                    | unit only |
| Woken by work, by another tab, by coming back in sight | agents:220, rest:40, 121   |                                  | ok        |
| With none waiting, it is with the one looked at        | agents:87, 95, 99          | agents-three-working             | ok        |
| It goes on while hidden and in no layout               | agents:211, button:69, 98  | button-hidden-dark               | ok        |
| Gold motes round one that is ready to evolve           | scene.test:698             | evolve-rays                      | unit only |

## 2. The party menu

| Feature                                                      | Check                    | Capture                              | Result       |
| ------------------------------------------------------------ | ------------------------ | ------------------------------------ | ------------ |
| A click on a Pokémon opens its menu, on another one moves it | menu:36, 47              | menu-rows, menu-moved                | ok           |
| A click on the sky closes it, on its own one it stays        | menu:53, 64              |                                      | ok           |
| The clicked one stands still, facing front                   | strip.test:169           | menu-rows                            | not in Herdr |
| SUMMARY                                                      | menu:70                  | menu-summary                         | ok           |
| ITEM: its pages, by mouse and by key                         | menu:84, 90, 93          | menu-items, menu-items-2             | ok           |
| ITEM: one it can't use is refused, and kept                  | menu:95, 97              | menu-item-refused                    | ok           |
| ITEM: a stone's row names the form it gives in the region    | party-menu-flow.test:591 |                                      | unit only    |
| ITEM: give, take, swap for the one held                      | menu:103, 109, 128       | menu-take, menu-item-swapped         | ok           |
| ITEM: a Rare Candy is a level                                | menu:137                 | menu-rare-candy                      | ok           |
| PET, which writes nothing                                    | menu:144, 146            | menu-pet                             | ok           |
| The hop and the heart of a PET                               | scene.test:792           | menu-pet                             | unit only    |
| EVOLVE: now                                                  | evolve:89, 107           | menu-ready, menu-evolve              | ok           |
| EVOLVE: the row names the form of the region, and gives it   | evolve:146, 150          | evolve-galar-row                     | ok           |
| EVOLVE: stop it, let it again                                | menu:160, 166            | menu-evolve-stopped                  | ok           |
| EVOLVE: why not yet                                          | hours:73                 | hours-refused                        | ok           |
| LEAD, which the lead has not                                 | menu:38, 171             | menu-lead                            | ok           |
| SWAP W/ PC: pages, search, no match                          | menu:178, 183, 201       | menu-swap, menu-swap-none            | ok           |
| Its search: ♀, ♂, accents, letters of any language           | party-menu.test:336      |                                      | unit only    |
| SWAP W/ PC: a name typed without its signs                   | menu:194                 | menu-swap-mr-mime, menu-swap-flabebe | ok           |
| NICKNAME: typed, pasted, refused, cancelled, cleared         | menu:210, 225, 235, 251  | menu-nickname                        | ok           |
| MOVE TO PC: no and yes                                       | menu:259, 262            | menu-move                            | ok           |
| RELEASE: no and yes                                          | menu:271, 275            | menu-release                         | ok           |
| CANCEL, Escape, and a letter that goes to the command box    | menu:283, 270, 286       |                                      | ok           |
| The last one can't leave                                     | menu:280                 | menu-last                            | ok           |
| Arrow keys and Enter                                         | menu:80, 180, 84         |                                      | ok           |
| Left alone for a minute it closes                            | menu:292                 |                                      | ok           |
| Its Pokémon gone meanwhile: it says so and closes            | party-menu-flow.test:445 |                                      | unit only    |

## 3. Wild visitors

| Feature                                                                                        | Check                                                                                        | Capture                                              | Result    |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------- | --------- |
| One comes by itself, 10 minutes on at the earliest                                             | catch:38                                                                                     |                                                      | ok        |
| It is of the region the party is in                                                            | catch:43                                                                                     |                                                      | ok        |
| It runs off when the party sails                                                               | catch:45                                                                                     |                                                      | ok        |
| `/pokemon-play wild <name>`, shiny too                                                         | catch:68, 104, 107                                                                           | catch-visitor                                        | ok        |
| It comes at a level that fits its kind, and is caught at it                                    | levels.test, catch:101                                                                       | catch-party                                          | ok        |
| Those of an older save or version are lifted, told once                                        | levels:29; tests/herdr/at-once, model                                                        | levels-strip, party-levels                           | ok        |
| It is told, and closes an open menu                                                            | catch:38, 62                                                                                 | catch-menu-gone                                      | ok        |
| The rustle before it, the "!" of the party                                                     | scene.test:310                                                                               | plays-normal-wild-pidgey-2                           | unit only |
| A throw by click, and a miss                                                                   | catch:64, 78                                                                                 | catch-missed                                         | ok        |
| It breaks free and stays                                                                       | catch:84, 87                                                                                 | catch-broke-free                                     | ok        |
| It flees                                                                                       | catch:89, 91                                                                                 | catch-fled                                           | ok        |
| Caught: into the party, else the PC Box                                                        | catch:102, 107                                                                               | catch-party, catch-box                               | ok        |
| With no one in the party it has its own size, and is caught                                    | catch:151, 150                                                                               | catch-empty-party                                    | ok        |
| No room: no ball flies                                                                         | catch:114, 117                                                                               | catch-full                                           | ok        |
| The sign of the balls on the strip: only with one out, and some owned                          | strip-balls:54, 62, 164                                                                      | balls-shut, balls-open, balls-none                   | ok        |
| A ball chosen there flies next; one no better now only says why                                | strip-balls:73, 76                                                                           | balls-chosen                                         | ok        |
| A bought ball flies; a miss gives it back, a hit uses it up                                    | balls:43, 46, 50                                                                             | balls-missed, balls-great-opens                      | ok        |
| A fight: what a hit takes, what comes back; it walks on meanwhile                              | fight:144, 155, 156; fight.test:243; tests/herdr/fight.test:397                              | fight-hit-NN                                         | ok        |
| Every species and form has its moves                                                           | fight.test:263                                                                               |                                                      | unit only |
| Judgment and Multi-Attack are of the type of the form                                          | game/all-pokemon.test:100                                                                    |                                                      | unit only |
| A move without effect costs nothing                                                            | tests/herdr/fight.test:414                                                                   |                                                      | unit only |
| Where neither move works, a weak Struggle does; nowhere else                                   | game/all-pokemon.test:368; tests/herdr/fight.test:974                                        |                                                      | unit only |
| A wild one whose moves do nothing hits back with that Struggle; no other answer changed        | game/all-pokemon.test:407; tests/herdr/fight.test:963                                        |                                                      | unit only |
| Its name in red and its health over its head, theirs at their feet, never a figure or a chance | fight:122; tests/herdr/fight-signs.test                                                      | fight-moves, fight-super-effective                   | ok        |
| One that would make a shiny or legendary one faint asks                                        | fight:230; tests/herdr/fight.test:819, 852                                                   | fight-asks                                           | ok        |
| Its moves open by a click, and close; the menu behind the dots                                 | fight:148, 149, 167; tests/herdr/fight.test:867                                              | fight-super-effective, fight-menu                    | ok        |
| The hint, until the first hit on this computer                                                 | fight:127, 133, 162; tests/herdr/fight.test:895                                              | fight-hint                                           | ok        |
| A defeat pays its level in XP, once and no ₽, for one that came by itself                      | fight:193, 201, 239; tests/herdr/fight.test:97, 204, 234, 381                                | fight-defeat-NN, fight-defeated                      | ok        |
| A catch pays no XP and says nothing of any                                                     | fight:205, 213; tests/herdr/fight.test:175                                                   | fight-caught                                         | ok        |
| The party's computer can't be reached then: told at once, the XP later, seen or told once      | fight:412, 432, 433 (run `fight-share`); tests/herdr/fight.test:267, 296, 314, 350, 569, 589 | share-cut-NN, share-down-waiting, share-xp-NN        | ok        |
| Behind the notice nothing plays, and the first picture after it is of now                      | fight:415, 425 (run `fight-share`); game.test:762; beat.test                                 | share-paid                                           | ok        |
| Shared party: a defeat is paid there once, a catch is kept there without XP                    | fight:364, 371, 376, 383 (run `fight-share`)                                                 | share-defeated, share-caught                         | ok        |
| Shared party: cut off and back in a fight, it is as hurt as it was                             | fight:450 (run `fight-share`)                                                                | share-goes-on                                        | ok        |
| Shared party: swapped on the other computer in the middle of a hit                             | fight:458, 474, 475, 484 (run `fight-share`)                                                 | share-swap-NN, share-swapped, share-swapped-moves    | ok        |
| None for one called by a command                                                               | fight:211; tests/herdr/fight.test:145, 159                                                   |                                                      | ok        |
| It breaks free in a fight: it stays, or flees one time in ten                                  | fight:176, 182; tests/herdr/fight.test:649                                                   | fight-broke-free, fight-fled                         | ok        |
| A click during a hit or a throw counts right after it                                          | tests/herdr/fight.test:802                                                                   |                                                      | unit only |
| One has fainted: it rests, can't attack and says why                                           | fight:269, 271, 273 (run `fight-rest`)                                                       | fight-rests, fight-says-why                          | ok        |
| All have fainted: no ball flies, it gets away, and all get up                                  | fight:278, 279 (run `fight-rest`); tests/herdr/fight.test:480, 510                           | fight-escape-NN, fight-all-up                        | ok        |
| A ball thrown as the last one falls: the strip says that it came too late                      | fight:275 (run `fight-rest`); tests/herdr/fight.test:480                                     | fight-escape-NN                                      | ok        |
| In a light theme: the signs over the scene have colours of their own                           | `fight-rest`, all of it                                                                      | fight-rests, fight-escape-NN, fight-narrow           | ok        |
| A window or a hidden strip in the middle of a hit: it counts, nothing stays                    | fight:301, 303 (run `fight-rest`); tests/herdr/fight.test:436                                | fight-window, fight-after-window, fight-after-hidden | ok        |
| A swap, a sail or a restart in a fight                                                         | tests/herdr/fight.test:204, 436, 536, 556, 938                                               |                                                      | unit only |
| On a small and a narrow strip                                                                  | fight:309, 327 (run `fight-rest`)                                                            | fight-small, fight-small-narrow, fight-narrow        | ok        |
| No message over a fight: the strip says it, and one message comes at the end                   | fight:159, 199; tests/herdr/fight.test:610, 634                                              | fight-easier                                         | ok        |
| The lower its health, the easier the catch; a ball that hits keeps it 30 s                     | tests/herdr/fight.test:675                                                                   |                                                      | unit only |
| All its rules at once, in games played at random                                               | tests/herdr/fight-random.test                                                                |                                                      | unit only |
| One ready to evolve hops in its place                                                          | duel.test:334                                                                                | fight-defeat-NN                                      | unit only |
| One swapped out and back has the health it had                                                 | tests/herdr/fight.test:918                                                                   |                                                      | unit only |
| Each ball's own chance                                                                         | tests/herdr/balls-thrown.test:133                                                            |                                                      | unit only |
| One no better than the free one stays in the Bag                                               | tests/herdr/balls-thrown.test:122                                                            |                                                      | unit only |
| The last one: told once, and the free one flies next                                           | balls:54, 58; strip-balls:160                                                                | balls-last                                           | ok        |
| The Timer Ball flies once the Pokémon broke free                                               | balls:82, 84, 89                                                                             | balls-timer-next                                     | ok        |
| The choice is still there after a restart                                                      | balls:95                                                                                     |                                                      | ok        |
| Shared party: the balls are all of theirs, the choice each its own                             | strip-balls:176, 180, 199 (run `strip-balls-narrow`)                                         | balls-shared                                         | ok        |
| Two throw the last one, an answer lost, closed in mid-throw                                    | tests/herdr/balls-thrown.test:285, 301, 319                                                  |                                                      | unit only |
| One that is not kept uses up no ball                                                           | tests/herdr/balls-thrown.test:352                                                            |                                                      | unit only |
| An older version beside it takes no ball away                                                  | tests/herdr/balls-thrown.test:410; tests/herdr/host.test:775                                 |                                                      | unit only |
| A newer version's ball stays in the Bag and chosen                                             | tests/herdr/balls.test:100                                                                   |                                                      | unit only |
| Seen and caught in the Pokédex                                                                 | catch:70, 102                                                                                |                                                      | ok        |
| The odds by species                                                                            | catch.test:74                                                                                |                                                      | unit only |
| Rarity, and who comes at dusk, at the lake, under a full moon                                  | encounter.test:111, 171; moon.test:171, 196                                                  |                                                      | unit only |

## 4. Progress

| Feature                                                           | Check                                            | Capture                      | Result |
| ----------------------------------------------------------------- | ------------------------------------------------ | ---------------------------- | ------ |
| +2 XP for a turn, +10 for a commit, once                          | agents:49, 122                                   |                              | ok     |
| Nothing for an empty commit                                       | agents:190                                       |                              | ok     |
| A commit of a turn that ends in an error is paid                  | agents:200                                       | agents-error-commit          | ok     |
| +5 XP for tests that pass                                         | hooks:114, hooks-codex, hooks-pi                 |                              | ok     |
| The same for a subagent's, one run in 5 minutes for each terminal | hooks:228, 234, tests/herdr/events.test:224, 301 | hooks-claude-subagent-passed | ok     |
| ₽10 for each XP                                                   | agents:50                                        |                              | ok     |
| A level by work                                                   | agents:223                                       |                              | ok     |
| Lucky Egg: half as much again                                     | agents:235                                       |                              | ok     |
| Friendship by work, half as much again with a Soothe Bell         | agents:236                                       |                              | ok     |
| Time together, half as much again with a Soothe Bell              | agents:238, 240                                  |                              | ok     |
| All of it is there after a restart                                | rest:94, 95                                      |                              | ok     |
| The `+₽` beside the money                                         | strip-signs:102, 103, 105                        | signs-earned, signs-after    | ok     |

## 5. Evolution

| Feature                                                                                   | Check                          | Capture                             | Result    |
| ----------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------------- | --------- |
| By level                                                                                  | evolve:105                     | evolve-rays-after                   | ok        |
| A level of at least 30, for a way of the games that is not here                           | evolution.test:129             |                                     | unit only |
| By a stone                                                                                | evolve:117                     | evolve-white                        | ok        |
| Kubfu by the Scroll of Waters: Urshifu (Rapid Strike)                                     | game/all-pokemon.test:439      |                                     | unit only |
| By a trade: the Linking Cord                                                              | evolve:155                     | evolve-cord                         | ok        |
| By a trade with an item                                                                   | evolve:160                     | evolve-trade                        | ok        |
| By friendship                                                                             | evolve:126                     | evolve-gradient                     | ok        |
| By friendship at night: Umbreon                                                           | hours:54, 106                  | hours-umbreon                       | ok        |
| By friendship by day: Espeon                                                              | commands.test:1927             |                                     | unit only |
| By an item held at night, by day                                                          | hours:54, called at 83, 107    | hours-weavile, hours-chansey        | ok        |
| Refused at the wrong time of day, told why                                                | hours:69, 82                   | hours-refused                       | ok        |
| Under a full moon: Ursaluna                                                               | hours:54, called at 99         | hours-ursaluna                      | ok        |
| Beside a species, beside a type in the party                                              | evolve:170, hours:54           | evolve-party, hours-pangoro         | ok        |
| By gender                                                                                 | commands.test:1007, 1086       |                                     | unit only |
| One that brings another along: Shedinja                                                   | evolve:179                     | evolve-shed                         | ok        |
| The form of the time of day: Midnight Lycanroc                                            | hours:101                      | hours-lycanroc                      | ok        |
| The form of the region chosen: Alola                                                      | evolve:134                     | evolve-alola                        | ok        |
| The form of the region chosen: Hisui                                                      | region.test:133                |                                     | unit only |
| Everstone                                                                                 | menu:160, commands:113         | menu-evolve-stopped                 | ok        |
| Manual: told when it is ready                                                             | evolve:84                      | evolve-rays                         | ok        |
| Auto                                                                                      | evolve:194, journey:124        | evolve-auto, journey-by-itself      | ok        |
| Two ready at once: one after the other                                                    | evolution-screen-band.test:372 |                                     | unit only |
| Asked for in a window: it plays over it, and Escape ends it at once                       | window-party:161, 168, 175     | party-evolves, party-evolves-middle | ok        |
| Not asked for, with a window open: it waits until that closes                             | evolution-screen-band.test:521 |                                     | unit only |
| Asked for in a window during a crossing: it plays after it                                | evolution-screen-band.test:545 |                                     | unit only |
| Asked for while an earlier one of the same Pokémon waits: both, in order, then it is told | evolution-screen-band.test:567 |                                     | unit only |
| None can be shown (strip hidden, a question of the game open): told at once               | tests/herdr/screen.test:368    |                                     | unit only |
| Closed, the next one still shows                                                          | tests/herdr/box-view.test:983  |                                     | unit only |
| The evolution screen, to its end and closed early                                         | evolve:102, 54                 | evolve-rays-end                     | ok        |
| Style: rays                                                                               | evolve:94                      | evolve-rays                         | ok        |
| Style: white                                                                              | evolve:47, called at 116       | evolve-white                        | ok        |
| Style: gradient                                                                           | evolve:47, called at 125       | evolve-gradient                     | ok        |
| `/pokemon-play evolve`, which changes nothing                                             | evolve:201                     | evolve-preview-white-end            | ok        |

## 6. Items and the Bag

| Feature                                                 | Check                | Capture               | Result |
| ------------------------------------------------------- | -------------------- | --------------------- | ------ |
| `bag`, `give`, `take`, `everstone`                      | commands:112, 113    |                       | ok     |
| Give and take by the menu                               | menu:103, 109        | menu-items, menu-take | ok     |
| What is used up leaves the Bag, what is held comes back | evolve:120, menu:128 |                       | ok     |
| All of it is there after a restart                      | menu:296             | menu-restarted        | ok     |

## 7. The PokéMart

| Feature                                                            | Check                             | Capture                                      | Result    |
| ------------------------------------------------------------------ | --------------------------------- | -------------------------------------------- | --------- |
| Opened by `pokemon.press shop` in a test                           | screens:54                        | screens-mart                                 | ok        |
| Tab Stones                                                         | screens:66                        | screens-mart-tab-1                           | ok        |
| Tab For evolving                                                   | screens:136                       | screens-mart-metal-coat                      | ok        |
| Tab Special                                                        | screens:136                       | screens-mart-linking-cord                    | ok        |
| Tab Hold items                                                     | screens:136                       | screens-mart-lucky-egg                       | ok        |
| Tab Tickets                                                        | screens:156                       | screens-tickets                              | ok        |
| How many, Max, the buy, by mouse                                   | screens:64, 72, 66                | screens-mart-bought                          | ok        |
| Tabs, rows, how many, the buy, x, by key                           | screens:104, 115, 117, 120, 173   | screens-mart-scrolled                        | ok        |
| Not enough ₽; no more than 999                                     | screens:146, 77                   | screens-mart-too-dear, screens-mart-bag-full | ok        |
| By typing: `buy`                                                   | commands:113                      |                                              | ok        |
| Shut while a visitor is out                                        | catch:72                          |                                              | ok        |
| A click on a Pokémon beside it opens no menu, then or later        | screens:84, 88, 91                | screens-mart-clicked-beside                  | ok        |
| Balls shelf: ten bought, or five by keys; the one bought is in use | window-balls:46, 49, 81, 82       | balls-bought, balls-five-bought              | ok        |
| `Use this ball`, by keys: the free one again, nothing paid         | window-balls:59, 62               | balls-free-used                              | ok        |
| By typing: `buy` a ball, which is then in use                      | balls:36                          |                                              | ok        |
| Just enough ₽ buys one                                             | window-balls:138, 144             | balls-last                                   | ok        |
| Too little ₽, and no more than 999 of a ball                       | tests/herdr/view-mart.test:594    |                                              | unit only |
| A ball is not given to a Pokémon                                   | tests/herdr/balls-thrown.test:572 |                                              | unit only |

## 8. Regions

| Feature                                                             | Check                 | Capture                                       | Result |
| ------------------------------------------------------------------- | --------------------- | --------------------------------------------- | ------ |
| A ticket: refused, bought, owned                                    | screens:160, 167, 168 | screens-ticket-refused, screens-ticket-bought | ok     |
| No ticket, no crossing                                              | screens:153           |                                               | ok     |
| `travel` to Kanto, Johto, Hoenn, Sinnoh, Unova, Kalos, Alola, Galar | catch:48              |                                               | ok     |
| The ferry's screen, to its end and closed early                     | screens:179, 188, 233 | screens-ferry, screens-ferry-late             | ok     |
| There after a restart                                               | screens:212           |                                               | ok     |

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
| Clouds, shimmer, stars, fireflies   | backdrop.test:49, scene.test:276  | plays-normal-night-2         | unit only |
| Every weather at every hour         | weather.test:47                   |                              | unit only |
| A Water type hops in the rain       | weather.test:214                  |                              | unit only |

## 10. The PC Box

| Feature                                            | Check                       | Capture               | Result |
| -------------------------------------------------- | --------------------------- | --------------------- | ------ |
| `box`, `box <name>`                                | commands:112                |                       | ok     |
| 30 to a page                                       | catch:54, 55                |                       | ok     |
| `find`                                             | commands:112                |                       | ok     |
| `add`, `deposit`                                   | commands:113, evolve:67, 81 |                       | ok     |
| `release`: asked first, the right one of two, once | journey:92, 101, 104        | journey-release-asked | ok     |
| `nickname`                                         | commands:113                |                       | ok     |
| There after a restart                              | commands:167, catch:140     |                       | ok     |

## 11. Starting out

| Feature                                                                                                        | Check                                            | Capture                                | Result    |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------------- | --------- |
| The party comes over from Claude Code, once                                                                    | save:32, 54                                      | save-changed                           | ok        |
| A damaged save is set aside and told                                                                           | save:65, 66                                      | save-damaged                           | ok        |
| The game goes on from the copy of the last good save                                                           | save:61, 62                                      | save-damaged                           | ok        |
| The copy is damaged too: the party of Claude Code comes again                                                  | save:74, 75                                      |                                        | ok        |
| The copy never undoes a restart                                                                                | save:87, 89                                      | save-restarted-damaged                 | ok        |
| The copy is made again once an hour                                                                            | tests/herdr/host.test:643                        |                                        | unit only |
| After Herdr cut some of the game off, it starts anew: nothing undone, nothing twice                            | tests/herdr/cut.test:16                          |                                        | unit only |
| Nothing to bring over: try again, start new                                                                    | save:109, 121, 130                               | save-failed, save-asking, save-new     | ok        |
| Herdr's save put aside, Claude Code's party comes again (docs/MIGRATE.md)                                      | save:133                                         | save-migrated                          | ok        |
| Keep or fresh, for a save from before the regions                                                              | screens:49, 276                                  | screens-keep-or-fresh, screens-fresh   | ok        |
| `keep`, `fresh`                                                                                                | journey:79, 178                                  |                                        | ok        |
| The first partner screen, by mouse and by key                                                                  | screens:267, 225                                 | screens-starter, screens-starter-asked | ok        |
| `choose`                                                                                                       | journey:165                                      |                                        | ok        |
| `choose` for a first partner put off: told once, then opened again, with the keys                              | screens:197, 203, 204                            | screens-starter-later                  | ok        |
| `choose` for the first partner of a new player, put off                                                        | install:347                                      | install-fresh-later                    | ok        |
| The first partners of Kanto and Johto                                                                          | screens:258, 225                                 |                                        | ok        |
| The first partners of the six other regions                                                                    | region-starters.test:373, travel-regions.test:40 |                                        | unit only |
| The first partner, the older save and the wipe drawn as the pages are: what each says, No first, ✕ puts it off | tests/herdr/ask-view.test:69, 115, 152           |                                        | unit only |
| `restart`: no and yes                                                                                          | screens:247, 250; journey:150, 156               | screens-restart                        | ok        |
| After it the strip is empty, also with the choice put off                                                      | journey:160                                      | journey-restarted-empty                | ok        |

## 12. Settings

| Feature                                                 | Check                         | Capture                               | Result    |
| ------------------------------------------------------- | ----------------------------- | ------------------------------------- | --------- |
| `off`, `on`                                             | commands:113                  |                                       | ok        |
| "Let them out", the button in the strip while they rest | tests/herdr/box-view.test:708 | commands-off                          | unit only |
| `size small`, `normal`, `auto`                          | commands:113, save:38         | save-changed                          | ok        |
| `evolution <style>`                                     | commands:113, evolve:113      |                                       | ok        |
| `region <name>`                                         | commands:113, evolve:132      |                                       | ok        |
| `evolve auto`, `evolve manual`                          | commands:113                  |                                       | ok        |
| Palette: Pokemon…, about, hide / show, switch size      | box:31, 124, 173, 175         | box-open, box-about                   | ok        |
| The Poké Ball in the bar                                | button:37, 45, 74             | button-shown-dark, button-hidden-dark | ok        |

### The look for a newer version

`update` has a server of its own in GitHub's place. The tests without a file are in `tests/herdr/update.test`.

| Feature                                                                                        | Check                          | Capture                                                   | Result    |
| ---------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------- | --------- |
| Asked for once a day, of one small file, a minute after the start, also with the strip hidden  | update:96, 97, 124, 160        |                                                           | ok        |
| The same version is no news                                                                    | update:99                      |                                                           | ok        |
| An older one is no news, as on a computer that is ahead                                        | 88                             |                                                           | unit only |
| A newer one is told once, over a restart too                                                   | update:106, 124, 184           | update-told                                               | ok        |
| A click on the message copies the line of UPDATE.md, and says so                               | update:109, 114                | update-copied                                             | ok        |
| About says which version is here, and whether there is a newer one, also with the strip hidden | update:100, 117, 161, 183      | update-about-same, update-about-news, update-about-hidden | ok        |
| `update` in the command box says the same                                                      | tests/herdr/box-view.test:2045 |                                                           | unit only |
| Off: nothing is asked; on again                                                                | update:87, 92, 171, 175, 181   | update-on, update-off                                     | ok        |
| The message goes with the strip; not seen for its 15 s, it comes again with it                 | update:134, 137                | update-hidden, update-back                                | ok        |
| Found while the strip is hidden: told with the strip, over a restart too                       | update:165; 254, 317           |                                                           | ok        |
| Clicked, or turned off meanwhile, it doesn't come again                                        | 288, 346                       |                                                           | unit only |
| A page in its place, no net, no answer: not a word, and no second try that day                 | 98, 132                        |                                                           | unit only |
| Two Herdrs, two copies, a reload, a clock set back: once a day all the same                    | 174, 186, 195, 207             |                                                           | unit only |
| One of the five windows opens over it, or is open: told after it                               | update:150; 268, 330           |                                                           | ok        |
| With a shared party: all its computers together                                                | 277                            |                                                           | unit only |
| The version in the mod is a number that it can read                                            | tests/herdr/build.test:54      |                                                           | unit only |

### The layout

| Feature                                                                   | Check                 | Capture                  | Result |
| ------------------------------------------------------------------------- | --------------------- | ------------------------ | ------ |
| Add to my layout: no is first, and writes nothing                         | install:109, 115, 119 | install-main-asks        | ok     |
| Add to Herdr's own layout: into a copy, the original left alone           | install:124, 128, 132 | install-main-added       | ok     |
| Add to a layout of the person: the strip, and the ball in the status row  | install:204, 208      | install-zed-running      | ok     |
| No status row: the strip alone, said first                                | install:273           | install-bare-running     | ok     |
| A second time there is nothing to add                                     | install:145, 149      | install-twice            | ok     |
| There after a restart                                                     | install:153, 154      | install-restarted        | ok     |
| What it must leave alone is refused, told why                             | install:294, 299      | install-refused-taken    | ok     |
| A layout changed while the dialog is open is not written over             | install:263, 266      | install-changed          | ok     |
| Remove from my layout: no is first; yes gives the file back to the letter | install:170, 174, 235 | install-main-remove-asks | ok     |
| Remove keeps the person's own edits, and the save                         | install:258, 185      |                          | ok     |

## 13. What the hooks tell

Each with the payloads of Claude Code (`hooks`), of Codex (`hooks-codex`) and of Pi (`hooks-pi`), which run the same lines. `pi` has the real Pi in Herdr, `node e2e/pi-real.mjs <path to pi>` the real Pi alone; both need the path of an installed Pi.

| Feature                                                                                          | Check                          | Capture                           | Result    |
| ------------------------------------------------------------------------------------------------ | ------------------------------ | --------------------------------- | --------- |
| Tests pass: a cheer                                                                              | hooks:111                      | hooks-claude-passed               | ok        |
| Tests or a build fail: a faint                                                                   | hooks:120, 133                 | hooks-claude-failed               | ok        |
| A run that prints its failure first is no pass                                                   | hooks:129, 130                 |                                   | ok        |
| 164 real-looking outputs: no wrong pay, no wrong faint                                           | tests/herdr/outcome.test:52    |                                   | unit only |
| An edit that fails: a faint (Codex doesn't tell)                                                 | hooks:137                      |                                   | ok        |
| Three failures in a row: a faint                                                                 | hooks:171                      |                                   | ok        |
| Push: Pidgey with a letter                                                                       | hooks:181                      | hooks-claude-push                 | ok        |
| Install: boxes                                                                                   | hooks:181                      | hooks-claude-boxes                | ok        |
| Stash: dug in                                                                                    | hooks:181                      | hooks-claude-stash                | ok        |
| Rebase: a warp                                                                                   | hooks:181                      | hooks-claude-rebase               | ok        |
| Lint passes: a sparkle                                                                           | hooks:181                      | hooks-claude-lint                 | ok        |
| Conflict: confused                                                                               | hooks:191                      | hooks-claude-conflict             | ok        |
| `rm -rf`: eyes covered                                                                           | hooks:191                      | hooks-claude-rm                   | ok        |
| A test or build of 30 s: Strength, until it ends                                                 | hooks:243, 251                 | hooks-claude-strength             | ok        |
| Compaction, and the spring at its end                                                            | hooks:204, 213                 | hooks-claude-compacting           | ok        |
| Subagents                                                                                        | hooks:216, 241                 | hooks-claude-subagent             | ok        |
| A turn of 10 minutes: the campfire                                                               | hooks:253, rest:58             | hooks-claude-camp, agents-camp    | ok        |
| A commit: a cheer, paid once with git                                                            | hooks:265, 268, 276            |                                   | ok        |
| Each reply of a Claude Code that stays at work: +2 and a hop, once                               | hooks:292, 302                 | hooks-claude-reply                | ok        |
| A commit in the middle of a turn: paid within a minute, once                                     | hooks:300, 302                 |                                   | ok        |
| `/pokemon-play` for each of them                                                                 | plays:61                       | plays-normal-push-2 …             | ok        |
| Connecting and disconnecting                                                                     | connect:152, 194               | connect-claude, disconnect-claude | ok        |
| Before a yes each agent is told what is read, kept and changed                                   | tests/herdr/box-view.test:1408 |                                   | unit only |
| Codex alone: a failure that nothing proves shows and pays nothing                                | hooks:155                      |                                   | ok        |
| Pi alone: a subagent's own Pi tells nothing; two at once are told apart                          | hooks:234, 250                 |                                   | ok        |
| Pi's file: put there, deleted, a person's own left                                               | connect:167, 205               | connect-pi, disconnect-pi         | ok        |
| The real Pi: a turn, tests and a commit paid once, and no more once disconnected                 | pi:70, 76, 82                  | pi-passed, pi-failed              | ok        |
| The real Pi: filtered and cut outputs, two at once, Escape, compaction, a subagent, the mod gone | e2e/pi-real.mjs                |                                   | ok        |

## 14. Commands

`commands:107` fails when the game knows a word the scenario doesn't try. Each is typed into the command box; the line given holds what it must answer and what the save must hold then, compared at 111 to 113.

| Feature                                                   | Check                          | Capture                    | Result |
| --------------------------------------------------------- | ------------------------------ | -------------------------- | ------ |
| `/pokemon` alone                                          | commands:56                    |                            | ok     |
| `<name>`, `shiny <name>`                                  | commands:55, box:88            |                            | ok     |
| `random`                                                  | commands:57, journey:130       |                            | ok     |
| `party`                                                   | commands:31                    | commands-party             | ok     |
| `box`                                                     | commands:32, 146               |                            | ok     |
| `find`                                                    | commands:33                    |                            | ok     |
| `bag`                                                     | commands:34                    |                            | ok     |
| `give`                                                    | commands:35                    |                            | ok     |
| `take`                                                    | commands:37, 38                |                            | ok     |
| `everstone`                                               | commands:36                    |                            | ok     |
| `nickname`                                                | commands:39, 40                |                            | ok     |
| `deposit`                                                 | commands:41                    |                            | ok     |
| `add`                                                     | commands:43                    |                            | ok     |
| `release`, asked first                                    | commands:46, 49, 51            | journey-release-asked      | ok     |
| `remove`, the same                                        | commands:53, 54                |                            | ok     |
| `evolve`, `auto`, `manual`                                | commands:58, 60, 61            |                            | ok     |
| `evolution`                                               | commands:69                    |                            | ok     |
| `region`                                                  | commands:70                    |                            | ok     |
| `size`                                                    | commands:65, 66, 67, 68        |                            | ok     |
| `off`                                                     | commands:75                    |                            | ok     |
| `on`                                                      | commands:76                    |                            | ok     |
| `mart`                                                    | commands:146                   | commands-mart-window       | ok     |
| `buy`                                                     | commands:62, 63                |                            | ok     |
| `travel`                                                  | commands:71, journey:139       |                            | ok     |
| `choose`                                                  | commands:72, journey:165       |                            | ok     |
| `keep`                                                    | commands:73, journey:79        |                            | ok     |
| `fresh`                                                   | commands:74, journey:178       |                            | ok     |
| `restart`                                                 | commands:152, 156, journey:156 | screens-restart            | ok     |
| `help`                                                    | commands:77, 78                | commands-help              | ok     |
| `dex`, `/pokedex`                                         | commands:79, 80, 146           |                            | ok     |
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
| `/pokemon-play moon`, its answer only                     | commands:85                    |                            | ok     |
| `/pokemon-play wild`                                      | plays:61, word at 45, catch:68 | plays-normal-wild-pidgey-2 | ok     |
| `/pokemon-play evolve`                                    | evolve:202                     | evolve-preview-white-end   | ok     |
| Typeahead: ↑ ↓, Tab, a click, what follows                | box:57, 66, 70, 73             | box-typing, box-members    | ok     |
| Words that mean nothing point to `help`                   | box:103                        |                            | ok     |

## 15. Toasts and sounds

`told` waits for the toast's text in the game's state, which is written just before Herdr is asked to show it. That Herdr is asked is `tests/herdr/host.test:406`; that it shows is in the captures.

| Feature                                          | Check                      | Capture      | Result            |
| ------------------------------------------------ | -------------------------- | ------------ | ----------------- |
| A visitor, one caught, no room, one that ran off | catch:38, 97, 104, 114, 45 | catch-party  | ok                |
| Ready to evolve                                  | evolve:86                  | evolve-rays  | ok                |
| An evolution that has happened                   | evolve:108                 | evolve-white | ok                |
| The menu's: refused, petted, named               | menu:95, 144, 210, 250     | menu-pet     | ok                |
| A first partner, a save kept                     | screens:224, 48            |              | ok                |
| An answer that comes with the box shut           | box:165                    |              | ok                |
| A damaged save                                   | save:66                    | save-damaged | ok                |
| None at rest, none twice                         | agents:223, save:54        |              | ok                |
| Sounds                                           |                            |              | the game has none |

## 16. One party on several computers

Two cores on one computer stand for two computers; the test restarts Herdr itself. It doesn't try a real second computer, `ssh` or Herdr's own restart after a yes.

| Feature                                                                        | Check                          | Capture                                     | Result    |
| ------------------------------------------------------------------------------ | ------------------------------ | ------------------------------------------- | --------- |
| “Use a shared party”: whose party it is, No first, Escape is a no              | share:47, 106, 113             | share-use                                   | ok        |
| No computer shares; one that can't be reached is named                         | share:97, 123                  | share-none, share-use-one-away              | ok        |
| After the yes and a restart: that party, and a toast that says so              | share:143, 144                 | share-used                                  | ok        |
| What one computer changes, the other shows; no change is lost                  | share:157, 183                 | share-both                                  | ok        |
| “Waiting for …”, and back by itself                                            | share:180, 183                 | share-waiting, share-back                   | ok        |
| “Stop sharing”: this computer's own party, untouched                           | share:260, 265                 | share-stop, share-own                       | ok        |
| A catch when the line goes down: kept once, or the visitor is back             | share:200                      | share-catch-lost                            | ok        |
| A new computer still gets its first partner after it                           | share:312                      | share-new-mac                               | ok        |
| “Share this party”, a restart, and “stop sharing” here                         | share:276, 277, 296, 297       | share-this, share-shared                    | ok        |
| Each agent is paid once                                                        | share:84                       | share-agents, share-agents-both             | ok        |
| A turn that ends while that computer is away: paid once after it               | share:240, 245                 | share-start-waiting                         | ok        |
| A window opened while that computer is away fills once it is back              | share-windows:53, 55           | box-share-start-away, box-share-start-back  | ok        |
| Swapped, undone and bought there from a window, with a full box                | share-windows:61, 67, 78       | box-share-swapped, box-share-bought         | ok        |
| Changed there under a question, an Undo and the one chosen                     | share-windows:87, 101, 109     | box-share-renamed, box-share-undo-gone      | ok        |
| Away in the middle of a swap: all is off, then what became of it               | share-windows:119, 133, 137    | box-share-away, box-share-back              | ok        |
| A strip menu’s cursor stays on its choice as rows come and go there            | share-windows-2:72, 91         | two-strip-lead-added, two-strip-box-emptied | ok        |
| Release or Evolve can no longer be asked: said so, nothing asks later          | share-windows-2:158, 172, 182  | box-two-release-late, box-two-evolve-late   | ok        |
| Take and Let it evolve after another item was given there: refused             | share-windows-2:198            | box-two-take-refused, box-two-still-refused | ok        |
| The Mart’s keyboard stays on the same Pokémon, reordered there                 | share-windows-2:234, 249       | box-two-use-asked, box-two-given            | ok        |
| Two persons at the same moment: as one after the other, each told just that    | two                            | two-here, two-den                           | ok        |
| Killed at any step of share, use and stop: one whole party                     | tests/herdr/shared.test        |                                             | unit only |
| Killed at any step of paying what was earned meanwhile: paid once              | tests/herdr/owed.test          |                                             | unit only |
| Asleep at any moment of paying what was earned: paid once                      | tests/herdr/model.test         |                                             | unit only |
| Turns, tests and commits earned while it is away: paid once it is back         | tests/herdr/owed.test:107      |                                             | unit only |
| Also days later, with Herdr closed meanwhile, or before it is known to be away | tests/herdr/owed.test:142, 164 |                                             | unit only |
| Levels and evolutions from it: each told once                                  | tests/herdr/owed.test:126      |                                             | unit only |
| Nothing is earned while the Pokémon rest                                       | tests/herdr/owed.test:220      |                                             | unit only |
| The answer to the payment is lost: there once                                  | tests/herdr/owed.test:365      |                                             | unit only |
| Stopped sharing with some owed: paid to the party played next, once            | tests/herdr/owed.test:511, 535 |                                             | unit only |
| An earlier copy of the save: nothing paid twice                                | tests/herdr/owed.test:443      |                                             | unit only |
| A full disk: saved once there is room, once each                               | tests/herdr/owed.test:643, 664 |                                             | unit only |
| A line that drops during a purchase, a catch or XP: made once                  | tests/herdr/shared.test        |                                             | unit only |
| The move to another computer by hand                                           | tests/herdr/game.test          |                                             | unit only |

## 17. The five windows

`desk` in the game's state says what the window shows: `tab`, the parts, what is chosen, the question, the line below. `window-party`, `window-dex`, `window-box`, `window-mart` and `window-region` hold what each change did against the save, on the sample saves of `tests/desk-sample.ts`; `windows` goes through the four older ones with a full PC Box.

| Feature                                                                     | Check                                                                                             | Capture                             | Result    |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------- | --------- |
| Opened by the command, closed by the same; the keys go back to the terminal | windows:71, 76                                                                                    | windows-box                         | ok        |
| Opened from the command box                                                 | windows:242, commands:146                                                                         | windows-from-the-box                | ok        |
| Right click on the Poké Ball                                                | tests/herdr/box-view.test:613                                                                     |                                     | unit only |
| Menu on the strip: the five pages slide out under the pointer               | strip-signs:36, 37                                                                                | signs-out                           | ok        |
| It stays 1.5 s once the pointer has left, and longer if that comes back     | strip-signs:40, 44, 48, 49                                                                        | signs-in                            | ok        |
| Pressed, it stays until it is pressed again, or the scene is                | strip-signs:53, 58, 60, 64                                                                        |                                     | ok        |
| Each page is one press away                                                 | strip-signs:77, 82                                                                                | signs-party                         | ok        |
| A narrow strip: the pages as their pictures, the money makes room           | strip-signs:70                                                                                    | signs-narrow                        | ok        |
| The money leads to the Mart                                                 | strip-signs:90, 91                                                                                | signs-shut                          | ok        |
| Links from Box to Pokédex to Mart to Region, and back to the same place     | windows:95, 101, 102                                                                              | windows-region, windows-back        | ok        |
| A letter searches; Escape takes one step back at a time                     | windows:107, 119, 124                                                                             | windows-search                      | ok        |
| Undo of a swap                                                              | windows:129, 133, 134                                                                             | windows-swapped                     | ok        |
| An answer that is lost: found out, and told                                 | windows:139, 152                                                                                  |                                     | ok        |
| A save that can't be written: the buttons are off, and say why              | windows:146                                                                                       | windows-unwritten                   | ok        |
| Closed in the middle of a change: it is made, and a toast tells             | windows:164, 165                                                                                  | windows-shut                        | ok        |
| A smaller app window: opened again to fit, at the same place                | windows:176, 182                                                                                  | windows-small                       | ok        |
| A crossing under the open window                                            | windows:187, 192                                                                                  | windows-crossing                    | ok        |
| The mod loaded again under it: the word typed and the change are kept       | windows:211, 212, 216                                                                             | windows-reloaded                    | ok        |
| Light and dark, at once                                                     | windows:229, 233                                                                                  | windows-light-dex, windows-dark-dex | ok        |
| Sailed while the Pokémon rest                                               | windows:257, 258                                                                                  | windows-sailed-at-rest              | ok        |
| At rest nothing is drawn                                                    | windows:157, window-box:262, window-party:238, window-dex:287, window-mart:201, window-region:133 |                                     | ok        |
| Two quick presses of Enter in the strip's menu only open the list           | quick:100, 112                                                                                    | quick-menu-evolve, quick-menu-swap  | ok        |
| Two on the map, a tab, a link into the Box do nothing more                  | quick:125, 136, 149, 168                                                                          | quick-map-enter, quick-link-enter   | ok        |
| Two open the nickname's field once, and save once                           | quick:193, 199                                                                                    | quick-name-open, quick-name-save    | ok        |
| A double click on the sign of an open window closes it; it opens again      | quick:284, 289                                                                                    | quick-sign-twice                    | ok        |
| Candy, tabs, Cmd+Z, Tab and Enter, one right after the other                | quick:235, 248, 253, 276                                                                          | quick-candy, quick-tabs             | ok        |
| A second button, Enter or Undo within half a second acts, or says why not   | quick:208, 217, 235, 259, 267                                                                     | quick-name-fast, quick-mart-two     | ok        |

### Party

| Feature                                                                   | Check                                                         | Capture                                                           | Result    |
| ------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------- | --------- |
| Chosen by keys; Make lead, and Undo by Cmd+Z                              | window-party:38, 43, 48, 52                                   | party-open, party-second, party-leads                             | ok        |
| To the box, a free place, Undo from the line                              | window-party:57, 61                                           | party-free                                                        | ok        |
| One dragged onto another: they change places, and Undo                    | window-party:68, 72; tests/herdr/view-box.test:961, 991, 1010 | party-drag, party-dragged, party-small-drag, party-light-drag     | ok        |
| Who takes its place is picked in the PC Box, and back                     | window-party:78, 82, 85, 88                                   | party-aim, party-swapped                                          | ok        |
| Undo with a nickname typed: the swap goes back, the name stays or is told | window-party:109, 110                                         | party-undo-name-p0, party-undone-name-p0, party-undone-name-b90   | ok        |
| The first partner is asked about                                          | window-party:234                                              | party-sure                                                        | ok        |
| Held item: taken, given                                                   | window-party:120, 132                                         | party-gifts                                                       | ok        |
| Nickname                                                                  | window-party:140, 144                                         | party-name                                                        | ok        |
| Release asks; Escape keeps it                                             | window-party:151, 154                                         | party-release                                                     | ok        |
| Evolves after its question, over the window                               | window-party:157, 160, 163, 168                               | party-evolve, party-evolves, party-evolved                        | ok        |
| By a stone, with a wild one out too                                       | window-party:175, 176, 218, 221, 222                          | party-evolves-middle                                              | ok        |
| Its menu by a right click; to its Pokédex page and back                   | window-party:181, 184, 186                                    |                                                                   | ok        |
| In a small window, in light, with one place free, on the first day        | window-party:230                                              | party-small, party-small-name, party-light, party-room, party-new | ok        |
| That a Rare Candy is gone for good is told on its tile before it is used  | tests/herdr/view-party.test:236                               |                                                                   | unit only |
| What one holds is named whole on its tile, every item at any size         | tests/herdr/view-party.test:300                               |                                                                   | unit only |
| The ⋯ button by keys: Escape closes its menu alone                        | tests/herdr/tiles.test:123                                    |                                                                   | unit only |

### Pokédex

| Feature                                                                    | Check                                             | Capture                             | Result    |
| -------------------------------------------------------------------------- | ------------------------------------------------- | ----------------------------------- | --------- |
| The list by keys: on, to the end, to the start                             | window-dex:95, 97, 100                            | dex-open, dex-end                   | ok        |
| Found by nickname, by an unseen one's whole name; nobody found             | window-dex:104, 114, 109                          | dex-mochi, dex-greninja, dex-nobody | ok        |
| Only the unseen, and what opens the next region                            | window-dex:120, 123                               | dex-unseen                          | ok        |
| One region, and all 905 at once                                            | window-dex:130, 139, 142                          | dex-regions, dex-all                | ok        |
| A family of nine, all of it reached by keys, and a stone's way to the Mart | window-dex:255, 256, 152                          | dex-eevee, dex-small-eevee-end      | ok        |
| Evolves after its question                                                 | window-dex:207, 213, 217                          | dex-question, dex-evolved           | ok        |
| How rare each is: the badge on a page, the sign on a card from Uncommon up | tests/herdr/view-dex.test:466, 559; rarity.test:7 |                                     | unit only |
| The signs of where and when one can come                                   | tests/herdr/view-dex.test:375, 447                |                                     | unit only |

### PC Box

| Feature                                                | Check                         | Capture                                               | Result    |
| ------------------------------------------------------ | ----------------------------- | ----------------------------------------------------- | --------- |
| Found by name, swapped in by Enter, taken back by Undo | window-box:116, 125, 129      | window-box-preview, window-box-swapped                | ok        |
| A party member's place given away                      | window-box:136, 141           | window-box-aim, window-box-aimed                      | ok        |
| Make lead, to the box, back into the party             | window-box:143, 145, 150      | window-box-room                                       | ok        |
| Nickname: refused, cancelled, kept until it is saved   | window-box:176, 179, 185, 187 | window-box-name, window-box-name-bad                  | ok        |
| Held item: taken, given; Everstone on and off          | window-box:205, 209, 213, 216 | window-box-item, window-box-everstone                 | ok        |
| Rare Candy                                             | window-box:223                | window-box-candy                                      | ok        |
| Release: Enter alone keeps it, a yes lets it go        | window-box:237, 242           | window-box-release, window-box-released               | ok        |
| Evolves by a stone, after its question                 | window-box:247, 250           | window-box-evolve, window-box-evolved                 | ok        |
| Shiny only, nothing found, all again                   | window-box:258, 261           | window-box-shiny, window-box-nothing                  | ok        |
| The first partner, with an empty box                   | window-box:331                | window-box-partner, window-box-sure, window-box-first | ok        |
| Dragged onto one of the party                          | tests/herdr/view-box.test:907 |                                                       | unit only |

### Mart

| Feature                                              | Check                               | Capture                         | Result    |
| ---------------------------------------------------- | ----------------------------------- | ------------------------------- | --------- |
| Enter leads to the button and pays nothing           | window-mart:41, 43                  | mart-keys                       | ok        |
| How many; paid once however often it is pressed      | window-mart:48, 51, 54              | mart-three, mart-bought         | ok        |
| No more than the money allows                        | window-mart:59, 67                  | mart-poor                       | ok        |
| Search over all shelves; nothing found buys nothing  | window-mart:71, 78, 81              | mart-search, mart-nothing       | ok        |
| A stone used on one of the party, after its question | window-mart:90, 94, 97              | mart-works-on, mart-question    | ok        |
| A Rare Candy used from its page in the Mart          | tests/herdr/view-mart.test:135, 269 |                                 | unit only |
| Links to the Box, the Pokédex and the map, and back  | window-mart:122, 126, 132, 124      |                                 | ok        |
| A ticket bought, and the crossing from the map       | window-mart:146, 150, 153           | mart-unova-bought, mart-to-sail | ok        |

### Region

| Feature                                                               | Check                       | Capture                                       | Result |
| --------------------------------------------------------------------- | --------------------------- | --------------------------------------------- | ------ |
| The first partner: picked, asked, chosen                              | window-region:24, 27, 34    | region-picked, region-question, region-chosen | ok     |
| The map by keys                                                       | window-region:40, 44        | region-next, region-keys                      | ok     |
| Links to the Pokédex and the Mart, and back                           | window-region:51, 55, 63    | region-buyable                                | ok     |
| Sails, which closes the window                                        | window-region:68, 69        | region-sail                                   | ok     |
| A save from before the regions: keep, or start fresh after a question | window-region:106, 112, 121 | region-old, region-old-question, region-fresh | ok     |

### Their parts and pictures

| Feature                                                                           | Check                       | Capture                                       | Result |
| --------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------- | ------ |
| Every part in light and dark, at four sizes down to 616 points wide               | kit:83, 199                 | kit-dex-light-616                             | ok     |
| The side by its own keys, to its end                                              | kit:105, 118                | kit-side-dark                                 | ok     |
| Drop-down, search, question, menu and drag by keys and pointer                    | kit:136, 154, 161, 180, 189 | kit-select-dark, kit-menu-dark, kit-drag-dark | ok     |
| 960 entries: no drawing longer than 50 ms                                         | kit:199                     |                                               | ok     |
| Large pictures: only those in sight, each once, eight at a time                   | pictures:135, 140, 142      | pictures-0                                    | ok     |
| 100 MB at most: the oldest go first                                               | pictures:154                |                                               | ok     |
| One site refuses: the other gives them                                            | pictures:183, 184           | pictures-refused-0                            | ok     |
| Closed: nothing more is asked for; "remove from my layout" deletes them           | pictures:169, 188           | pictures-cleared                              | ok     |
| Nothing blinks: the strip while pictures come in, the large picture along a shelf | flicker:90, 103             | flicker-rest, flicker-0                       | ok     |

## Speed

| Feature                                                                                                           | Check                                           | Capture | Result       |
| ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------- | ------------ |
| CPU: calm, walking, hidden, covered                                                                               | cpu, cpu-lake, cpu-forest, cost                 |         | over in rain |
| A misspelt name compares few of the 905 names                                                                     | members.test:573                                |         | unit only    |
| A screen that stands still is not drawn again                                                                     | menu:43, screens:59                             |         | ok           |
| 10 pictures a second at work, 5 strolling, 3.3 asleep                                                             | beat.test:197, 230, 240, 388, 436               |         | unit only    |
| They walk in even steps, finer than a pixel; the landscape is drawn only when it changes, nobody who stands still | beat.test:389, 406, 421, 438, 443, walk.test:49 |         | unit only    |
| Nobody jumps who stops, falls asleep or is pushed by the edge                                                     | walk.test:74                                    |         | unit only    |
| What goes with a Pokémon keeps its place on it, and a click meets who is seen there, between two pixels too       | beat.test:261, walk.test:99, 119                |         | unit only    |
| Sharp at any zoom: a picture is shown as large as its file                                                        | sheets.test:187                                 |         | unit only    |
| They keep apart where there is room, one to six of any size, after a zoom at once; else a part of each shows      | walk.test:161, 182, 194, 233                    |         | unit only    |
| A part that Herdr stopped drawing is drawn again                                                                  | beat.test:429                                   |         | unit only    |
| 20 a second while a ball flies, moved between them by Herdr; 600 ms also where timers are late                    | beat.test:342, 372, pictures.test:74            |         | unit only    |
| CPU: a visitor and balls, told without a limit                                                                    | cpu-catch                                       |         | ok           |
| An evolution and the ferry: 10 redraws a second at most                                                           | evolve:102, screens:187                         |         | ok           |

`cpu`, measured on 2026-12-31 on an M2 Pro, in points of one core. Over the hidden strip: walking in rain +14.5, which is over the 12 it may cost, in clear weather +11.8, calm +5.9 and +5.4. Hidden, over a layout without it: +0.7. `cpu-catch`, the whole mod: a visitor 25 to 28, a fight 34 to 35, balls one after another 35 to 37. `cpu-walk`, taking turns with version 8 in two runs: at work in clear weather 12.5 and 13.0 (version 8: 14.3 and 15.0), in rain 17.8 and 17.2 (18.6 and 18.8), strolling 7.8 and 7.7 (8.2 and 8.4). `cpu-lake` and `cpu-forest` last ran before the clean-up of the code.

## Left behind on purpose

Standing still under the pointer, the spinner's words and tips, and the status line: Herdr has no place for them.
