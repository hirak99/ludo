# Ludo

A browser revival of the Ludo game I wrote for Windows in the days of Borland C++ Builder 3.0.

**[Play online](https://hirak99.github.io/ludo/)** · [Original Windows project](https://github.com/hirak99/ludogame) · [How to play](#play) · [Run locally](#run-locally)

![Green previews a move against Red, Yellow and Blue on the new web board](docs/ludo.png)

## A game saved in 2001

There’s a [saved game](tests/Test.lud) in this repository dated November 2001. Open it with **Load** and you’ll find Yellow midway through a turn, with a six and a one still to play. All three players are computers. Switch on **Auto-play** and you can watch them pick up where they left off.

I don’t know the exact date I started writing Ludo, but two backup builds of the [Windows game](https://github.com/hirak99/ludogame/tree/master/Ludo) date back to November and December 1999. The main executable is from July 2003. My brother Ambar helped me test the game and caught bugs I might never have noticed.

The source went up on Google Code in April 2008. When it moved to GitHub in March 2015, the [first upload](https://github.com/hirak99/ludogame/commit/654891ba) kept its original date.

From my [old README](https://github.com/hirak99/ludogame/blob/master/Ludo/Readme.htm):

> Sorry for not providing network support. I do not know anything about network since I do not have much oppertunity to experiment with network (thanks to bulky phone bills-associated with the Internet).

The phone bills are no longer the problem. You still have to share a board, though! Play against the computer or pass the device around. There’s no online multiplayer.

The new version uses TypeScript and SVG. I used AI assistance for the port, including translating the original computer player’s [move-scoring code](https://github.com/hirak99/ludogame/blob/master/Ludo/Moves.cpp). The game itself runs entirely in your browser.

## Run locally

Use Node 22.12+ and npm. From this directory:

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. `npm test` runs the engine, simulation and save-file tests. `npm run build` checks TypeScript and produces a static `dist/` directory. Serve that directory over HTTP, for example with `npm exec vite preview`. No backend, accounts, or network multiplayer.

### Multiplayer development preview

Run `npm run dev:online` instead of `npm run dev`. Choose **New game → Create online game**. Your seat is one of the open colors. Copy the room link into a different browser profile or private window, claim another seat, then start from the host window. Opening the link in the same profile resumes your own seat.

This is a local prototype. Rooms live in memory and disappear on server restart or after everyone disconnects for ten minutes. Keep the development server private; it is not a public deployment.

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
- `src/ui/board.ts`: SVG using the geometry from `Pegs.cpp`. `src/ui/setup.ts` and `src/main.ts` replace the forms and event loop.

## License

Copyright 2003, 2008 Arnab Bose. Distributed under [GPLv3](Copying.txt).
