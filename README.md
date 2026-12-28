# Ludo

A browser revival of the Ludo game I wrote for Windows in the days of Borland C++ Builder 3.0.

**[Play online](https://hirak99.github.io/ludo/)** · [Original Windows project](https://github.com/hirak99/ludogame) · [How to play](#play) · [With friends](#play-online-with-friends) · [Run locally](#run-locally)

![Green previews a move against Red, Yellow and Blue on the new web board](docs/ludo.png)

## A game saved in 2001

There’s a [saved game](tests/Test.lud) in this repository dated November 2001. Open it with **Load** and you’ll find Yellow midway through a turn, with a six and a one still to play. All three players are computers. Switch on **Auto-play** and you can watch them pick up where they left off.

I don’t know the exact date I started writing Ludo, but two backup builds of the [Windows game](https://github.com/hirak99/ludogame/tree/master/Ludo) date back to November and December 1999. The main executable is from July 2003. My brother Ambar helped me test the game and caught bugs I might never have noticed.

The source went up on Google Code in April 2008. When it moved to GitHub in March 2015, the [first upload](https://github.com/hirak99/ludogame/commit/654891ba) kept its original date.

From my [old README](https://github.com/hirak99/ludogame/blob/master/Ludo/Readme.htm):

> Sorry for not providing network support. I do not know anything about network since I do not have much oppertunity to experiment with network (thanks to bulky phone bills-associated with the Internet).

The phone bills are no longer the problem. So the network support finally arrived: play against the computer, pass the device around, or [play online with friends](#play-online-with-friends).

The new version uses TypeScript and SVG. I used AI assistance for the port, including translating the original computer player’s [move-scoring code](https://github.com/hirak99/ludogame/blob/master/Ludo/Moves.cpp). Local games run entirely in your browser; online games are run by a small server.

The board has four looks, chosen under **Settings** or when hosting: **Modern**, **Legacy · 1999** with the artwork of the original game, **Unicorns & Dragons** and **Age of Invention**.

## Play online with friends

Choose **New game → Host**, pick **You** on your color (or pair in doubles), set the other seats to **Friend** or give them to the computer, and create the room. Send the invite link to your friends; no account is needed. Anyone with the invite link can take an open seat, so share it only with people you want playing. To let others follow along, send the separate watch link from the waiting room or the **Share** button. The host starts the game. Once it is under way, anyone with the invite link can still take over a computer player.

Seated players can send preset reactions from **React** once the game starts. They float up from the sender’s name and are not stored. You can mute other people’s reactions on your device.

Your seat is remembered by your browser, so reopening the link brings you back. A disconnected player is marked offline after 10 seconds. A silent network failure can take an additional 15–30 seconds to detect. After one minute away, hosting passes to the first connected human in seat order. After two minutes, the host may permanently replace an offline seat with a computer. Rejoining before replacement keeps the seat, not necessarily the host role.

When all human players disconnect, a lobby expires after 5 minutes and an ongoing game after 10 minutes. Rejoining resets this timer; spectators and computer turns do not. A room also expires after 30 minutes waiting in the lobby, 2 hours without game actions, 30 minutes after finishing, or 24 hours in total.

If online play cannot connect, check whether a content blocker is blocking the server’s `duckdns.org` address.

## Run locally

Use Node 22.12+ and npm. From this directory:

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. `npm test` runs the engine, simulation and save-file tests. `npm run build` checks TypeScript and produces a static `dist/` directory. Serve that directory over HTTP, for example with `npm exec vite preview`. This serves local play only; see below for online games.

### Multiplayer development

Run `npm run dev:online` instead of `npm run dev`. To try a room on one machine, open the invite link in a different browser profile or private window.

Use Node 24+ for built-in SQLite. Restart with the same host and port to recover rooms. Each listener stores its own private SQLite database in `$XDG_STATE_HOME/ludo` (default `~/.local/state/ludo`), outside the web root. It contains seat credentials and reserved rolls. Do not publish it or run two servers against one file. Keep the development server private; this is not a public deployment.

Limits per source IP: 30 active rooms created, 30 creations per 10 minutes and 50 connections. There are 500 rooms and 512 connections per listener, 12 spectator connections per room, and a 4 KiB message limit. Each connection can send 10 messages/second with a burst of 20. The development listener uses socket addresses, not proxy headers.

### Standalone multiplayer backend

The public site uses this behind a TLS reverse proxy.

Use Node 24+ and run `npm run build:server` after `npm ci`. The resulting `build/server.cjs` includes `ws` and the shared engine; it does not need Vite or a runtime `node_modules` directory.

```sh
mkdir -p -m 700 "$HOME/.local/state/ludo"
LUDO_DB="$HOME/.local/state/ludo/standalone.sqlite" \
LUDO_ORIGINS=http://127.0.0.1:4173 node build/server.cjs
```

The service listens only on `127.0.0.1:8787` (`LUDO_PORT` to override), with `GET /health` and WebSocket `/rooms`. For a local client, run `VITE_ROOMS_URL=ws://127.0.0.1:8787/rooms npm run dev -- --host 127.0.0.1 --port 4173 --strictPort`. Keep room databases private and outside the checkout.

For HTTPS sites, set `VITE_ROOMS_URL` to the full `wss://` endpoint **at frontend build time**. For GitHub Pages the workflow reads the `VITE_ROOMS_URL` Actions repository variable. This URL is public in the generated client; never include credentials. Without it, ordinary release builds remain local-only. Set `LUDO_ORIGINS` to comma-separated exact browser origins, not URLs with paths. Leave `LUDO_PROXY=0` unless a trusted loopback reverse proxy overwrites or appends the actual client address to `X-Forwarded-For`. With `LUDO_PROXY=1` only the last address is used and requests without a valid address are rejected.

`bash deploy/release.sh` runs tests and builds a checksummed server release without transferring it. `--apply user@host` installs and activates it on a prepared Linux system with a `ludo` user, `/opt/ludo/runtime/node`, `/opt/ludo/releases/`, `/etc/ludo/server.env`, port 8787 and non-interactive sudo. Review the scripts and back up SQLite before updates. The release script does not configure DNS, TLS, firewalls or the public frontend.

The server keeps one anonymous row per online room (times, seat counts, spectators, play style, game type and how it ended) and counts distinct visitors using address hashes under a key that is discarded monthly. No names or addresses are stored for statistics; local games are not counted. `sudo bash /opt/ludo/current/stats.sh` prints the summary.

`deploy/stats.sh` lists live connections, open rooms and usage history on an installed server: `sudo bash /opt/ludo/current/stats.sh [days]`.

## Play

- The default game is Red (human) against three computer players. **New game** changes the line-up, rules, team assignments and dice settings. **Settings** changes controllers, strength, speed, board numbers and automation during play.
- Roll until no bonus throw is pending. Select a highlighted peg to see destinations labeled with their rolls, then choose a destination. If two rolls reach the same square, choose which to spend. Tap a small die to filter by roll, or tap it again to clear the filter. The same roll can have multiple legal uses, including a choice to keep circling instead of entering the home lane. Use **Hint** to highlight a recommended move.
- A single moves the value shown. An even roll can also move a pair half as far. Capture requires an exact match in peg count and no friendly peg on the destination. Stars are safe. Elimination removes captured pegs instead of returning them to their yards.
- Allies share capture credit and cannot capture each other. Doubles additionally share turns, can move mixed pairs on the track, and rank as one side. The lower-numbered color controls the side.
- **Auto-play** automatically passes when no legal move exists, independently of the settings for automatic rolls and moves. Turn it off to step manually. Computer moves preview the selected peg and target before moving. Undo/redo also turns Auto-play off. Press Space for the next action when the board controls are not focused, H for a hint, F2 for setup, Ctrl/Cmd+Z to undo, Ctrl/Cmd+Shift+Z to redo. Enter or Space activates focused controls.

## Final standings

Classic games show the podium as soon as only one player or doubles team remains. **Continue playing** lets that side finish without losing its position, and saves remember this choice. In Elimination, the last player can still change the rankings, so the podium waits until everyone finishes. **Play again** reuses the same players and rules; **New game** opens setup.

## Saves

The current game and automation preferences are kept in this browser’s local storage. Undo history is session-only. **Save** downloads a JSON snapshot. **Load** accepts these snapshots and original `Ludo311` binary `.lud` games, including `tests/Test.lud`. Loaded files start paused. Rules-only files and exporting back to the old binary format are not supported.

The original game did not save every setting. The importer infers peg counts from occupied slots (a lower bound in elimination games), assumes zero initial pegs on the track, uses default AI strengths, and assigns human control to finished players whose controller was cleared. It infers consecutive sixes from the dice still in hand and resumes as a first move, like the old loader.

## Port differences

- With capture-before-home enabled, the final track peg may enter without a capture if every opposing peg is already in a lane, finished or eliminated. Otherwise the last player could circle forever.
- Shared-square doubles check each color’s own lane. Computer lookahead does not reuse spent dice; equally ranked hints are chosen uniformly. These fixes and the browser’s random number generator mean play is not a move-for-move replay of the Windows executable.

## Documentation

- [ADR 0001: Online multiplayer](docs/adr/0001-online-multiplayer.md) — design and trade-offs for link-based play.

## Source map

- `src/engine/types.ts`: original color order (red, green, yellow, blue), shared state and rules. Positions 0–51 form the track, 52–71 the four lanes, 72–75 the yards, 76 the finish, and 255 an absent peg. Six probability is measured in 120ths.
- `src/engine/moves.ts`: move generation and heuristic computer player from `Moves.cpp`. Lower blunder range means stronger play. Hints use zero range. The search is bounded for unusually large hands.
- `src/engine/game.ts`: turn state, dice, captures and ranking from `Dice.cpp` and `Interface.cpp`.
- `src/engine/persistence.ts`: validation and `FileIO.cpp` compatibility.
- `src/multiplayer/`: the online client and the messages it shares with the server. `server/` holds the authoritative rooms, WebSocket handling and SQLite storage; `deploy/` the release and service files.
- `src/ui/board.ts`: SVG using the geometry from `Pegs.cpp`. `src/ui/setup.ts` and `src/main.ts` replace the forms and event loop.

## License

Copyright 2003, 2008 Arnab Bose. Distributed under [GPLv3](Copying.txt).
