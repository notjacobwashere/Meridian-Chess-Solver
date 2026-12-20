# Meridian Chess Solver v1.5

**Find the best move, see the reply, then play the position yourself.**

Meridian brings [Stockfish 19](https://stockfishchess.org/blog/2026/stockfish-19/), one of the [strongest chess engines in the world](https://stockfishchess.org/), to a Windows chessboard with local analysis. Compare three candidate moves, step through the opponent’s best responses, and switch to practice from any position.

[**Download v1.5 for Windows x64**](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/download/v1.5/Meridian-Chess-Solver.exe) · [User guide](GUIDE.md) · [Changelog](CHANGELOG.md) · [Performance](BENCHMARKS.md) · [Rebuilding](UPDATES.md#build-a-local-standalone-version)

![Meridian in dark mode showing a live board, evaluation bar, three candidate moves and move history](benchmarks/v1.5/workspace.png)

## New in Solver v1.5

- **Study on one board.** Analysis and Practice share a responsive workspace. The strongest line sits above the reasoning slider, clock and move history. Import, export and sharing stay in the header.
- **Edit positions in place.** Right-click a square to change a piece. For several changes, press **E** or select **Edit pieces** below the board. Undo, redo, turn, castling, en passant and move counters stay beside it. **Use position** checks the draft. [Board tools](GUIDE.md#edit-pieces-on-the-board)
- **Change the look instantly.** Open the board icon next to **Flip** to pick a palette, change between Meridian and Ink pieces or import your own PNG set.
- **Play a move on a linked practice board.** With **Follow moves → HUD** active, turn on **AutoPlay (Beta)** and confirm the bottom color. It waits for a completed legal move, checks the visible board and drags the piece. Press **Esc** to stop. Only use it where automated play is allowed. [Setup and safeguards](GUIDE.md#autoplay-on-a-practice-board)

![Board colors and piece styles beside the board](benchmarks/v1.5/appearance.png)

## Included Meridian Logic v2.3

- **Check a clear leader.** In Light and Balanced, a three-line Auto study can use part of its clock for a second search. All legal moves remain available. A conflicting result sends the remaining time back to the three-line comparison.
- **Look beyond the sacrifice.** Check forcing attacks where the king takes the offered piece and a quiet pawn move creates a mating threat. [Replay the bishop sacrifice](benchmarks/v2.3/results.html#bishop).
- **Know when to go deeper.** Open **Why** to see whether the leader changed, the top choices were close, or another search agreed. **Analyze again** runs a fresh full-clock comparison. Maximum keeps its configured clock, including unlimited analysis.
- **Read the position.** Ask for an explanation to see forks, pins, open files, pawn structure and piece activity in the actual line.
- **Reuse earlier analysis safely.** Two move orders can now share a study after castling rights change irreversibly. Meridian keeps the history needed for repetition and draw claims.
- [Compare Logic 2.3 and 2.2](benchmarks/v2.3/report.md) · [Explore the measurements](benchmarks/v2.3/results.html)

## Opening study, practice and settings

- **Start playing immediately.** Smart book supplies prepared Stockfish lines for common openings. Select **Choose opening** for a choice without a preset arrow or **Always calculate** for live evaluation. [Opening controls](GUIDE.md#opening-controls)
- **Keep the HUD in place.** Hold a piece over several squares. The overlay keeps the last confirmed line until release. Customize size, opacity, position and evaluation history in **Settings → General → Window HUD**.
- **Understand a choice.** Use **Why** for concrete threats and replies, **Compare** to test a move and **Review** to practice missed opportunities from the selected game line.
- **Control CPU use.** Choose Adaptive, Efficient or Performance under Engine. See how often an analysis was served without a new search. [2.2 versus 2.1](benchmarks/v2.2/report.md)

![Choosing a prepared move or saving a favorite](benchmarks/v2.2/repertoire.png)

## Other study features

- **Choose a promotion.** See the recommended piece and compare all four options. A losing queen promotion can be easy to miss. [Try the bishop example](GUIDE.md#choose-a-promotion).
- **Follow promotions on a shared board.** Meridian waits for the selector to close and checks the new piece. If the image is unclear, confirm just that piece.
- **Show the Meridian HUD.** When following a bot or replay, select **HUD** and switch to the shared window. The local overlay shows the move, target ring and evaluation. [Link and hide the HUD](GUIDE.md#meridian-hud).
- **Inspect a Maximum result.** Open the position checks beneath the search to review immediate replies, legal captures of an offered piece and how often the lead changed.
- **Revisit equivalent positions.** Completed studies can carry over across different move orders once a pawn move or capture makes earlier repetition history irrelevant. [Logic 2.1 measurements](benchmarks/v2.1/report.md)

![Meridian identifies the only winning promotion in a study](benchmarks/v2.1/bishop-advisor.png)

## One app, ready offline

1. Open **Meridian-Chess-Solver.exe** from the v1.5 package. The executable is self-contained and has no Windows Authenticode certificate.
2. On first launch it unpacks the board, Meridian Logic, Stockfish 19, openings and endgame data on this PC. It checks the engine and creates a desktop shortcut.
3. Play a move, paste a FEN, import a PGN or select **Edit pieces** below the board. Use the arrow beside a candidate to explore the continuation without changing your study.

No account, internet connection, separate Python installation or dedicated GPU is required to use the app. Windows 11 normally includes the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

## Powered by Meridian Logic

This build contains Meridian Logic v2.3. The local publisher script builds and verifies Logic from source before embedding it. **Settings → Engine** shows the version reported by the running chess service, CPU threads, hash memory and endgame coverage. Stockfish supplies the search and neural evaluation.

![Engine settings with the bundled Meridian Logic version](benchmarks/v1.5/engine.png)

To update the board and engine together, open **Settings → Updates → Check for updates**. Install when a newer version is available and restart at your convenience. Automatic checks and automatic update installation are optional. [How updates and offline repair work](UPDATES.md)

**Remember analysis** restores matching results after restarting. When allowed by your resource profile, **Think ahead** can prepare one likely reply in Practice or automatic two-sided analysis. It starts enabled in Maximum and disabled in Light and Balanced. [How both controls work](GUIDE.md#faster-analysis)

## Choose how long to think

Every new calculation uses full-strength Stockfish NNUE. Automatic Light and Balanced results may come from the prepared book or a matching saved study. Choose **Calculate now** on a prepared line or **Analyze again** on a saved study. Drag the **Reasoning** slider to set the search budget.

| Mode | Engine time | Good for |
| --- | --- | --- |
| Light | 700 ms | Checking a tactic while stepping through a game |
| Balanced | 3 seconds | Comparing lines at a critical decision |
| Maximum | 1 second to 24 hours, or unlimited | Following a difficult line as the evaluation changes |

Select **Maximum → Advanced** to change parallel search, endgame tables, mate verification, early finishes, reuse and prediction. The **Position checks** tab adds five controls. [All eleven start enabled](GUIDE.md#maximum-reasoning). Unlimited analysis continues when a proof is found.

Compare up to three continuations or switch to **Focus** to devote the search to one. The evaluation bar, arrows, depth, nodes per second and elapsed time update as Stockfish searches. Time limits cover engine work. Startup and rendering take additional time.

In **Focus** or **Practice**, Meridian can finish a timed search early after independently verifying a forced mate in one, two or three. To try this in a study, paste the position below, analyze, then open the arrow next to **Nc6+**. The reply picker shows each legal defense and a checkmate for each.

```text
r2k1bnr/p1pp1Bpp/1p6/4N1q1/3p4/2P5/PP2QPbP/RN2K2R w KQ - 0 11
```

![Checking three legal defenses in a mate in two](benchmarks/defenses.png)

## Study and practice

- **Build a study.** Save branches, annotate moves and export PGN. Set the turn, castling rights, en passant square and clocks in the **Edit pieces** panel.
- **Explore 3,865 named positions.** Search by ECO code or try a move directly from the current board. The local opening index contains 8,192 distinct move choices from 5,579 positions.
- **Check endgames offline.** Meridian Logic includes three- and four-piece Syzygy tables. [Add five-piece coverage and selected six-piece endings](GUIDE.md#endings-and-local-data) with the optional table downloader.
- **Practice as either color.** Start from a critical position, hide suggestions while you play and return to analysis afterward.
- **Make it yours.** Choose light or dark mode, switch board colors, import a PNG piece set and tune CPU threads and hash memory.

## Follow a bot game or completed replay

Choose **Share window → Choose window**, select a visible 2D board, check the outline and click **Follow moves**. Meridian detects the player at the bottom and can restrict suggestions to that side. It waits for a pawn drop, checks legal moves and can correct a recent mismatch without erasing the original line. If several histories fit, it waits for clearer evidence. [Tracking guide](GUIDE.md#when-the-boards-disagree)

Joining partway through a game? **Auto match** tries your study first. If the moves are unknown, compare the **Detected position** with the shared board. You can also choose **Match with → Read position**. Check castling, en passant and the turn before following. Use FEN or PGN for an exact history.

![Starting a new study from a generated midgame board](benchmarks/midgame.png)

![AutoPlay waiting for the bottom player on a locally generated practice board](benchmarks/v1.5/autoplay.png)

Window video is processed locally. **Auto-analyze** supplies advice. **AutoPlay (Beta)** is a separate switch that starts off and only lasts for the current HUD link. Keep it off for replays, games against people and competitions. Use engine help and automated input only where expressly permitted. Follow [Chess.com’s Fair Play rules](https://support.chess.com/en/articles/8568369-what-do-i-need-to-know-about-fair-play-on-chess-com).

## Why Stockfish?

On the 200-position [Arasan 2026](https://arasanchess.org/testsuite.shtml) suite at 700 ms per position, Stockfish 19 on an i7-13700KF matched **170 of 200** reference answers. Leela Chess Zero 0.32.1 with BT4-it332 on an RTX 4070 Ti SUPER matched **146 of 200** with early stopping disabled. Both engines received the same positions, three candidate lines and no opening book or tablebases.

These are standalone engine measurements on one PC. They explain the choice of engine. They do not establish a world ranking for Meridian or a playing-strength gain over Stockfish. A time-limited search can still miss a move.

In local v1.1 tests, the median time to the first three candidate moves from a warmed engine fell from 39.86 to 28.55 ms in Light. On a separate set of 320 positions with fixed search work, v1.0 and v1.1 returned the same rankings, evaluations and lines. The engine continues thinking after the first result.

Logic 2.0 matched all 640 fixed-budget reports from Logic 1.1.1. Reopening 18 exact matches with the service ready took a median 4.6 ms instead of 705 ms. Maximum Focus returned the correct move in all 19 mate-in-three tests in a median 9.2 ms, down from 40.5 ms. Other positions still use the requested search time.

[Logic 2.3 versus 2.2](benchmarks/v2.3/report.md) · [Logic 2.2 versus 2.1](benchmarks/v2.2/report.md) · [Logic 2.1 versus 2.0](benchmarks/v2.1/report.md) · [Results, test conditions and limitations](BENCHMARKS.md) · [Logic 2.0 versus 1.1.1](benchmarks/v2.0/report.md)

## Build and verify

The Windows release includes the corresponding source and notices for the built-in chess service, Stockfish and runtime. The Solver source tree contains the desktop app, offline launcher, tests and build tools. To reproduce this version, export the exact signed dependency from the matching v1.5 EXE. [Instructions for a new build from local Logic source](UPDATES.md#build-a-local-standalone-version).

Use Windows 11 x64, PowerShell, .NET Framework 4.8, curl.exe and tar.exe. Save the matching standalone executable at the root of a fresh checkout and run the following there.

```powershell
$export = Start-Process .\Meridian-Chess-Solver.exe -ArgumentList '--export-build-inputs' -WorkingDirectory $PWD.Path -WindowStyle Hidden -PassThru -Wait
if ($export.ExitCode) { throw 'Use a fresh directory for the exported files.' }
.\build.ps1 -LogicDirectory .\Meridian-Build-Inputs
.\tests\run.ps1
```

The result is `dist\Meridian-Chess-Solver.exe`. [Installation and test instructions](GUIDE.md#verification) · [Local builds](UPDATES.md#build-a-local-standalone-version) · [License and attributions](LICENSE.md)

Meridian is independent of the Stockfish team and Chess.com. Credit for the chess search and NNUE evaluation belongs to the [Stockfish authors](https://github.com/official-stockfish/Stockfish/tree/sf_19).
