# Meridian Chess Solver

**A high-performance chess analysis and training app for Windows.**

Review a game, find the move that changed it, then play the position against the engine. Meridian compares three candidate moves, shows your opponent’s strongest replies and explains the threats behind each line. Everything runs on your PC.

[**Download v1.5 for Windows 11 x64**](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/download/v1.5/Meridian-Chess-Solver.exe) · [User guide](GUIDE.md) · [What’s new](CHANGELOG.md)

![Meridian’s analysis board with three candidate lines, evaluation, reasoning controls and move history](benchmarks/v1.5/workspace.png)

## What makes Meridian Logic smart?

Our goal is to build one of the smartest, fastest and best-optimized chess analysis systems for everyday PCs. **Meridian Logic 2.3** builds on [Stockfish 19](https://stockfishchess.org/blog/2026/stockfish-19/), one of the world’s strongest chess engines. Meridian decides where to spend search time and when a move deserves a second look.

- **Look past a sacrifice.** After **Bxh7+ Kxh7**, a series of checks sets up a quiet pawn push, **g6!**, threatening mate. Meridian checks for that pattern, then lets Stockfish reconsider every legal move. In repeated tests of [this tactic](benchmarks/v2.3/report.md#why-bxh7-was-missed), it found the sacrifice **8 of 8 times**, up from 3 of 8.
- **Know when a queen costs the win.** In [this endgame](GUIDE.md#choose-a-promotion), promoting to a queen or rook stalemates Black. A knight draws. **Only a bishop wins.** Meridian compares all four promotions and uses exact endgame results when available.
- **Spend time on close calls.** In automatic Light and Balanced analysis, a clear leader must survive a second search before Meridian can finish early. If the searches disagree, the remaining time goes back to comparing all three lines.

## Speed and accuracy

On an i7-13700KF, Balanced analysis averaged **2.43 seconds** across 50 middlegame positions, down from 3.00 seconds in Logic 2.2. It used **60.1% less CPU time**. Both versions solved all 15 tactical puzzles in that set. Across all 50 positions, full-credit answers fell from 46 to 44. [See the full benchmark](benchmarks/v2.3/report.md).

## Start studying

Open the standalone app, import a PGN or FEN, or right-click the board to set up a position. Choose **Light** for a quick read, **Balanced** for a deeper comparison or **Maximum** for timed or unlimited analysis. Use **Why** to explore a move or switch to **Practice** to try your own.

The [window HUD](GUIDE.md#meridian-hud) follows a shared board. **AutoPlay (Beta)** is off by default and only for practice boards that allow automated moves. Keep it off in games against people and competitions.

[Build and verify v1.5](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.5/README.md#build-and-verify) · [Updates](UPDATES.md) · [Licenses and source](LICENSE.md)
