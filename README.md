# Ludo for the web

A local, browser-based port of Arnab Bose’s Borland C++ Builder 3.0 game. The web app and tests run independently of the original project. GPLv3; see [Copying.txt](Copying.txt).

## Run

Use Node 22.12+ and npm. From this directory:

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. `npm test` runs the engine, simulation and save-file tests. `npm run build` checks TypeScript and produces a static `dist/` directory. Serve that directory over HTTP, for example with `npm exec vite preview`. No backend, accounts, or network multiplayer.

## Play

- The default game is Red (human) against three computer players. **New game** changes the line-up, rules, team assignments and dice settings. **Settings** changes controllers, strength, speed, board numbers and automation during play.
- Roll until no bonus throw is pending. Select a roll, then a highlighted source and destination. The same roll can have multiple legal uses, including a choice to keep circling instead of entering the home lane. Use **Hint** to highlight a recommended move.
- A single moves the value shown. An even roll can also move a pair half as far. Capture requires an exact match in peg count and no friendly peg on the destination. Stars are safe. Elimination removes captured pegs instead of returning them to their yards.
- Allies share capture credit and cannot capture each other. Doubles additionally share turns, can move mixed pairs on the track, and rank as one side. The lower-numbered color controls the side.
- **Auto-play** runs configured automatic rolls and moves. Turn it off to step manually. Computer moves preview the selected peg and target before moving. Undo/redo also turns Auto-play off. Press Space for the next action when the board controls are not focused, H for a hint, F2 for setup, Ctrl/Cmd+Z to undo, Ctrl/Cmd+Shift+Z to redo. Enter or Space activates focused controls.

## Saves

The current game and automation preferences are kept in this browser’s local storage. Undo history is session-only. **Save** downloads a JSON snapshot. **Load** accepts these snapshots and original `Ludo311` binary `.lud` games, including `tests/Test.lud`. Loaded files start paused. Rules-only files and exporting back to the old binary format are not supported.

The original game did not save every setting. The importer infers peg counts from occupied slots (a lower bound in elimination games), assumes zero initial pegs on the track, uses default AI strengths, and assigns human control to finished players whose controller was cleared. It infers consecutive sixes from the dice still in hand and resumes as a first move, like the old loader.

## Port differences

- With capture-before-home enabled, the final track peg may enter without a capture if every opposing peg is already in a lane, finished or eliminated. Otherwise the last player could circle forever.
- Shared-square doubles check each color’s own lane. Computer lookahead does not reuse spent dice; equally ranked hints are chosen uniformly. These fixes and the browser’s random number generator mean play is not a move-for-move replay of the Windows executable.

## Source map

- `src/engine/types.ts`: original color order (red, green, yellow, blue), shared state and rules. Positions 0–51 form the track, 52–71 the four lanes, 72–75 the yards, 76 the finish, and 255 an absent peg. Six probability is measured in 120ths.
- `src/engine/moves.ts`: move generation and heuristic computer player from `Moves.cpp`. Lower blunder range means stronger play. Hints use zero range. The search is bounded for unusually large hands.
- `src/engine/game.ts`: turn state, dice, captures and ranking from `Dice.cpp` and `Interface.cpp`.
- `src/engine/persistence.ts`: validation and `FileIO.cpp` compatibility.
- `src/ui/board.ts`: SVG using the geometry from `Pegs.cpp`. `src/ui/setup.ts` and `src/main.ts` replace the forms and event loop.
