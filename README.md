# Meridian Chess Solver

**Find the best move, see the reply, then play the position yourself.**

Meridian brings [Stockfish 19](https://stockfishchess.org/blog/2026/stockfish-19/), one of the [strongest chess engines in the world](https://stockfishchess.org/), to a Windows chessboard with local analysis. Compare three candidate moves, step through the opponent’s best responses, and switch to practice from any position.

**[Download for Windows 11 x64](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/latest/download/Meridian-Chess-Solver.exe)** · [User guide](GUIDE.md) · [Performance](BENCHMARKS.md) · [Release notes](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/latest)

![Meridian in dark mode showing a live board, evaluation bar, three candidate moves and move history](benchmarks/desktop.png)

## One app, ready offline

1. Download **Meridian-Chess-Solver.exe** and open it. The executable is self-contained and has no Windows Authenticode certificate.
2. On first launch it unpacks the board, Meridian Logic, Stockfish 19, openings and endgame data on this PC. It checks the engine and creates a desktop shortcut.
3. Play a move, paste a FEN, import a PGN or open **Board editor**. Use the arrow beside a candidate to explore the continuation without changing your study.

No account, internet connection, separate Python installation or dedicated GPU is required to use the app. Windows 11 normally includes the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

## Powered by Meridian Logic

Each Solver release bundles the latest signed Logic release available at build time. **Settings → Engine** shows the version reported by the running chess service, CPU threads, hash memory and endgame coverage. Stockfish supplies the search and neural evaluation.

![Settings showing the running Meridian Logic version and Stockfish 19](benchmarks/engine.png)

To update the board and engine together, open **Settings → Updates → Check for updates**. Install when a newer version is available and restart at your convenience. Automatic checks and automatic update installation are optional. [How updates and offline repair work](UPDATES.md)

## Choose how long to think

Every setting uses full-strength Stockfish NNUE. Drag the **Reasoning** slider to set the search budget.

| Mode | Engine time | Good for |
| --- | --- | --- |
| Light | 700 ms | Checking a tactic while stepping through a game |
| Balanced | 3 seconds | Comparing lines at a critical decision |
| Maximum | 1 second to 24 hours, or unlimited | Following a difficult line as the evaluation changes |

Compare up to three continuations or switch to **Focus** to devote the search to one. The evaluation bar, arrows, depth, nodes per second and elapsed time update as Stockfish searches. Time limits cover engine work. Startup and rendering take additional time.

## Study and practice

- **Build a study.** Save branches, annotate moves and export PGN. Set the turn, castling rights, en passant square and clocks in the position editor.
- **Explore 3,865 opening positions.** Search by name or ECO code, or let Meridian recognize the opening as you play.
- **Check endgames offline.** Meridian Logic includes three- and four-piece Syzygy tables. [Add five-piece coverage](GUIDE.md#endings-and-local-data) with the optional table downloader.
- **Practice as either color.** Start from a critical position, hide suggestions while you play and return to analysis afterward.
- **Make it yours.** Choose light or dark mode, switch board colors, import a PNG piece set and tune CPU threads and hash memory.

## Follow a bot game or completed replay

Choose **Share window → Choose window**, select a visible 2D board, check the outline and click **Follow moves**. Meridian detects the player at the bottom and can restrict suggestions to that side. It waits for a pawn drop, checks legal moves and can correct a recent mismatch without erasing the original line. If several histories fit, it waits for clearer evidence. [Tracking guide](GUIDE.md#when-the-boards-disagree)

![Automatic board correction with a locally generated practice board](benchmarks/correction.png)

Window video is processed locally. Meridian never plays moves on another site. Use it for bot practice and post-game study where engine help is permitted. Follow [Chess.com’s Fair Play rules](https://support.chess.com/en/articles/8568369-what-do-i-need-to-know-about-fair-play-on-chess-com).

## Why Stockfish?

On the 200-position [Arasan 2026](https://arasanchess.org/testsuite.shtml) suite at 700 ms per position, Stockfish 19 on an i7-13700KF matched **170 of 200** reference answers. Leela Chess Zero 0.32.1 with BT4-it332 on an RTX 4070 Ti SUPER matched **146 of 200** with early stopping disabled. Both engines received the same positions, three candidate lines and no opening book or tablebases.

These are standalone engine measurements on one PC. They explain the choice of engine. They do not establish a world ranking for Meridian or a playing-strength gain over Stockfish. A time-limited search can still miss a move.

[Results, test conditions and limitations](BENCHMARKS.md)

## Build and verify

The Windows release includes the corresponding source and notices for the built-in chess service, Stockfish and runtime. The public source tree contains the desktop app, offline launcher, tests and build tools. To reproduce a release, export the exact signed dependency from the matching EXE. You do not need access to the publisher’s private repository.

Use Windows 11 x64, PowerShell, .NET Framework 4.8, curl.exe and tar.exe. Save the matching standalone executable at the root of a fresh checkout and run the following there.

```powershell
$export = Start-Process .\Meridian-Chess-Solver.exe -ArgumentList '--export-build-inputs' -WorkingDirectory $PWD.Path -WindowStyle Hidden -PassThru -Wait
if ($export.ExitCode) { throw 'Use a fresh directory for the exported files.' }
.\build.ps1 -LogicDirectory .\Meridian-Build-Inputs
.\tests\run.ps1
```

The result is `dist\Meridian-Chess-Solver.exe`. [Installation and test instructions](GUIDE.md#verification) · [Publisher builds](UPDATES.md#publishing-a-release) · [License and attributions](LICENSE.md)

Meridian is independent of the Stockfish team and Chess.com. Credit for the chess search and NNUE evaluation belongs to the [Stockfish authors](https://github.com/official-stockfish/Stockfish/tree/sf_19).
