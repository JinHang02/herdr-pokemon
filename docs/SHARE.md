# Use one party on several computers

You leave one Mac on, go home, and open Herdr on another computer. Both can show and play with the same Pokémon, items, ₽ and Pokédex. One Mac keeps the party, and the others use it over the connection Herdr already has.

Paste this to an agent in Herdr, on the computer that will **use** the party. It asks you for the rest:

```text
Set up one Pokémon party for my computers with the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/SHARE.md
```

Where this guide says "Mac", a Windows PC can use the party too. A Linux computer should be able to, but that wasn't tried. Let a Mac keep it: step 1 is written for one.

## Rules for the agent

- Do only steps 2 and 3, and only on this computer. Steps 1, 4 and 5 are for the person: tell them what to do, then wait.
- Ask first: which Mac keeps the party, and its address and name? `you@studio.local` and `studio` are only examples here; never guess the real ones. If this is the Mac that keeps the party, do step 2 at most, and tell the person steps 1 and 4.
- Run `hc machine ls` before step 3: if that Mac is listed, don't add it again.
- Give the person every command that may ask something (`ssh`, `hc machine add`, `hc machine login`) to run themselves, and wait. Never answer a question or type a password for them, make or change ssh keys or ssh settings, or skip ssh's host key check.
- The person adds the strip and answers every Pokémon window. Don't run Herdr's share, use, stop, quit or restart, and don't touch `~/.config/herdr-app/data`.
- If something differs from this guide, stop and tell them what you saw.
- At the end, tell them what is left to do on which Mac, installing the mod on the other one included.

## 1. Pick the Mac that keeps the party

Take the one that stays on. All Macs then play its party: two parties can't be merged, but each Mac's own is kept aside. Below, `studio` stands for this Mac. Use its real name in the commands.

Do this while you sit at it:

- Turn on **System Settings → General → Sharing → Remote Login**. The panel shows how to reach it, such as `ssh you@studio.local`.
- Keep it plugged in and awake. On a MacBook: **System Settings → Battery → Options → Prevent automatic sleeping on power adapter when the display is off**, and leave the lid open. On a desktop Mac: **Energy → Prevent automatic sleeping when the display is off**. The screen may go dark or be locked.

An address that ends in `.local` works only in the same network. To use the party from elsewhere, such as from home while `studio` is at work, take an address that works there, such as its name in your VPN.

## 2. The same version of the mod on each Mac

Follow [INSTALL.md](INSTALL.md) on every Mac where you open the Herdr app, or [UPDATE.md](UPDATE.md) where the mod is already. Do it on all of them before step 4: `cat "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/mods/pokemon/version.txt"` prints the same number on each (if `XDG_CONFIG_HOME` is set, begin it [with this line](INSTALL.md#if-xdg_config_home-is-set)), and in Herdr **Pokemon: about** says it too. For Windows the command is [here](UPDATE.md#which-version-is-installed). A server you only connect to needs nothing; its agents earn if the Mac that keeps the party is connected to it too.

**Later, update them all together:** close Herdr on every one, update every one, then open it again. One that isn't updated yet keeps Herdr closed. [UPDATE.md](UPDATE.md#computers-that-share-a-party-all-together) says why, and has the steps and the way back to an older version.

## 3. Connect the other Macs to it

On each other Mac, in a terminal inside Herdr:

1. Run `ssh you@studio.local` once. Say `yes` to the question about the host key, log in, then type `exit`. If this doesn't work, Herdr can't connect either.
2. Add it, and look at the list:

   ```sh
   hc machine add you@studio.local --name studio
   hc machine ls
   ```

If macOS asks whether Herdr or `herdr-core` may find devices on your local network, choose Allow. Go on when the list says `connected`. If it says that it needs a login, run `hc machine login studio`. You can also add it under **Settings → Machines**.

## 4. Share the party

On `studio`, with the strip or the Poké Ball in sight, open the command palette (⇧⌘P on a Mac, Ctrl+Shift+P elsewhere), choose **Pokemon: share this party**, then **Yes, share**. Herdr closes and comes back by itself; your agents and terminals keep running. A message says "Your party is shared."

## 5. Use it on the other Macs

On each of them, also with the strip or the Poké Ball in sight, choose **Pokemon: use a shared party**. If the strip asks a new Mac for a first partner, you don't have to choose one; it asks again if you stop sharing. The window shows whose party it is, such as `studio · Squirtle, Persian, Geodude · 8 in the box`. Choose **Yes, use it**. If more than one Mac shares, **No** shows the next one. Herdr restarts here too, and a message says "This computer now plays with the party on studio."

![The window “Use the party on den”: Squirtle, Persian, Geodude, 8 in the box, with the buttons No and Yes, use it](share.png)

In the picture the Mac that keeps the party is called `den`.

It worked when both Macs show the same Pokémon and the same ₽. What you do on one shows on the other within about 15 seconds.

## Good to know

- **This Mac's own party is kept.** It is put aside when you use a shared one, and comes back with **Pokemon: stop sharing**.
- **"Waiting for studio":** that Mac is off, asleep or can't be reached. Your Pokémon are safe there. The strip comes back by itself. What this Mac's agents earn until then is saved here, also when you close Herdr, and paid to your Pokémon when `studio` is back, even days later. Only a turn that begins and ends while Herdr is still starting, up to 20 seconds, earns nothing; tests and commits that a [connected](INSTALL.md#5-connect-the-agents-if-they-want) agent reports still count. After `off` in the command box nothing is earned. If `studio` is on, `hc machine ls` tells why.
- **"studio needs a login":** run `hc machine login studio`. If your ssh key has a passphrase, on a Mac `ssh-add --apple-use-keychain ~/.ssh/id_ed25519` (or your key's name) before that saves you from typing it each time.
- **"Update the mod on this computer"**: another one has a newer version whose party this one can't read. Update this one.
- **After `studio` restarts**, such as for a macOS update, someone has to log in there and open Herdr before its agents earn again. To choose the time yourself, turn off **System Settings → General → Software Update → Automatic Updates → Install macOS updates**.
- **XP:** each Mac pays for the agents that run on it, so nothing is paid twice, also when the connection drops in the middle of it. For that the Herdr app must be open on it, with the strip or the Poké Ball in its layout. A locked screen is fine. [Connect agents](INSTALL.md#5-connect-the-agents-if-they-want) on each Mac by itself.
- **Agents on machines without the mod** earn XP for their turns, but only those the main Mac is connected to.
- **What is sent:** a Mac that uses a shared party reads it every 10 seconds: about 3 MB an hour for a small party, 120 MB with a full PC Box. [What is recorded](INSTALL.md#what-is-recorded) says what is in it.
- **Each Mac has its own** strip size, `off`, wild Pokémon, [ball in use](PLAY.md#better-balls), and Undo. The region is the same everywhere.
- **Each Mac goes by its own clock.** In another time zone it shows another time of day and other weather, and who evolves only at night evolves when it is night there.
- **Another address or name:** `hc machine rm studio`, then add it again with the new address; or `hc machine rename studio den`. A name has small letters, digits, `-`, `_` and `.`, and no spaces. The party is found again.
- **Stop:** **Pokemon: stop sharing** on a Mac that uses the party gives it its own one back. That one also gets what the agents there earned while `studio` was away. If the connection dropped in the middle of paying them and `studio` is still away, nobody can tell whether they were paid: the Mac says so, and `studio`'s party gets them when you use it again, if it hadn't. On the Mac that keeps it, the party stays there alone. Do this before you [uninstall](UNINSTALL.md) the mod from a Mac.
- **You stopped on a Mac while `studio` was away?** Then `studio` doesn't know, and doesn't pay for that Mac's agents. Choose **Pokemon: stop sharing** and then **Pokemon: share this party** on `studio` once.

## Move the party to another Mac by hand

These steps are for a Mac. For when `studio` is gone for good, or another Mac should keep the party. Each Mac that uses the party has a copy of it, made at each start and once an hour.

1. If `studio` still works: quit and open Herdr on the new Mac and wait for your Pokémon, which makes a fresh copy. Then choose **Pokemon: stop sharing** on `studio`, and don't play or let agents work in between. Without `studio`, the copy can be an hour old or more.
2. On the new Mac choose **Pokemon: stop sharing**, wait until Herdr is back, then quit it. What its agents earned since `studio` went goes to this Mac's own party, not to the copy.
3. In the Terminal app, put this Mac's own party aside and the copy in its place:

   ```sh
   cd "${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/data/pokemon" && test -f shared.json.last &&
     mv store.json "own-party-$(date +%Y%m%d-%H%M%S).json" && cp shared.json.last store.json
   ```

4. Open Herdr, check your Pokémon, then choose **Pokemon: share this party**. Every other Mac has to be connected to the new one, as in [part 3](#3-connect-the-other-macs-to-it). There choose **Pokemon: stop sharing**, then **Pokemon: use a shared party** again.
