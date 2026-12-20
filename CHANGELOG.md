# Meridian Chess Solver changelog

Each version lists the controls and features a player can use, the Meridian Logic changes behind them, and the measurements available for that release. Links in the historical entries open their original version of the guide and files.

## [Solver v1.5](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/tag/v1.5) · Meridian Logic v2.3

**[Download Meridian Chess Solver v1.5 for Windows x64](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/download/v1.5/Meridian-Chess-Solver.exe)** · Includes Meridian Logic v2.3 and Stockfish 19.

### Analysis and practice

- The board stays visible while you study, change pieces or set up practice. Switch between **Analysis** and **Practice** at the top. Import, export, share a window or open settings from the same header.
- The first candidate is highlighted with its piece, move, line and evaluation. Pick a line to play it or open its continuation with the arrow. Below it, adjust reasoning, time and analysis side, watch progress or stop the search. Move history and notes stay within reach.
- The layout adapts from a wide desktop to a narrow window. Dark mode and Sage are the defaults on a clean profile. Existing preferences are preserved. The settings dialog groups General, Engine, Maximum and Updates and keeps the save action visible while scrolling.

### Board tools

- Right-click a square in Analysis to choose a replacement or remove a piece. Press **E** or select **Edit pieces** to open both trays beside the board. Move or place pieces, undo and redo, clear the board or return to the starting layout.
- Select the side to move and en passant target. Expand the castling and move counters to adjust the rest of the FEN. Meridian checks the draft before **Use position**. Cancel keeps the current game. After applying a change, use Previous at the new root to return to your earlier line.
- Open the board icon beside **Flip** to switch between Sage, Garden, Walnut and Slate. Select Meridian or Ink pieces and preview them on the board. Import a set of twelve square PNG files, switch back to a built-in style or remove the imported set.

### HUD and AutoPlay (Beta)

- **AutoPlay (Beta)** appears in the sharing bar with the HUD. It starts off on every link. Confirm the player at the bottom and focus the shared practice window. The HUD indicates the active side. Use only on boards that permit automated moves.
- AutoPlay waits for a completed, legal first choice for the current board. The local host checks the linked foreground window, orientation, dimensions, visible colors and mouse state before dragging the piece to its destination. The pointer returns to its prior location. The tracker must observe the actual move before another is allowed.
- If video arrives late, Meridian can wait for a fresh frame once before starting the drag. It ignores superseded search results and can recheck a stale recommendation once on an unchanged board. It distinguishes delayed video, clock discrepancies, an interrupted drag and a missing confirmation. It never automatically repeats a drag.
- The Windows input check verifies the primary button press and release, supports swapped mouse buttons and allows one pixel of rounding on scaled displays. AutoPlay is experimental. Stay present and check each move.
- Both orientations work. **Both sides** still plays only the confirmed bottom color. A recognized four-piece promotion menu can select the engine’s preferred piece, including an underpromotion. If the menu cannot be identified, complete the promotion manually.
- Press **Esc** to stop. The link also stops automatic input on a focus change, manual press, lost or mismatched board, pause, HUD disconnect or missing confirmation. Replay and unlimited analysis stay manual. [Practice board guide](GUIDE.md#autoplay-on-a-practice-board)

### Engine and installation

- The standalone package retains Meridian Logic v2.3 and Stockfish 19. Smart book can provide an immediate move. AutoPlay bypasses interactive opening selection and requests an engine decision when needed. An incomplete or stopped result cannot be played.
- The installer checks for all three new interface files. The native tests cover input guards, promotion coordinates, multi-monitor scaling and pointer restoration. A generated practice window tests the tracking loop with the real engine, including a knight promotion that gives mate.

### Study the middlegame

- Use **Settings → Engine → Adaptive middlegame search** in three-candidate Light or Balanced. Automatic analysis can finish a clear decision sooner. **Analyze again** requests a fresh full-clock search. The option starts on. Maximum retains the selected time limit or unlimited search.
- Watch for **Checked**, **Reviewed** or **Proven** on a result. Hover over depth for details and open **Why** to see when the engine changed its mind, how close the leading moves were and which replies it considered.
- Turn **Position insights** on or off in Engine settings. It starts on. Ask **Why** for forks, pins, discovered attacks, open files, outposts, pawn structure and piece activity supported by the actual continuation. Explanations run on request and never modify the engine score.
- A speculative reply is skipped when the new evidence indicates a close or changing lead, an inconclusive check, or a tactical risk. Existing controls for lookahead, one-color analysis, privacy and Stop remain in effect.
- The desktop and built-in service update together. The app shows both versions in Settings. The installer checks that the new search and explanation modules are present.

### How Meridian Logic v2.3 spends the clock

- Stockfish 19 compares the top three moves. Only complete, exact rankings count. Four consecutive depths, a clear score gap, consistent replies for narrower leads and a minimum search depth are required for a cross-check. Check, draw risk, approaching promotion or a vulnerable offer can veto it.
- A second search can use up to 18% of the original clock to find the best move again with all moves available. It must reach the first search depth and agree across three depths. An inconclusive check returns the remaining time to three-line analysis. Short mates require proof against every legal defense to finish early.
- A private tactical search checks sacrifices with a checking recapture. It can also recognize a king accepting an offer and a quiet pawn advance after a series of checks. That catches the **Bxh7+** attack missed in the first test. It works for either color. Only the unrestricted comparison supplies recommendations and scores.
- On the tested i7-13700KF, automatic Light and Balanced studies can select one hardware thread on each performance core. Manual thread settings take precedence. The service restores placement when leaving the profile. Focus, Practice, Performance and Maximum keep their own settings. The NNUE network and Stockfish search code are unchanged.
- Local study reuse recognizes transpositions after castling rights are lost. It retains draw history and clocks, separates early and full-budget results, and gives more retention weight to expensive work. Repeated navigation and resuming a study can avoid a new search.

### Results and limits

In the reduced post-fix comparison against Logic 2.2, Light completed 12.8% sooner and used 57.1% less service and engine CPU time over 100 boards. Balanced completed 19.0% sooner and used 60.1% less over 50 boards. Full-credit key matches changed from 86 to 85 and 46 to 44. All 34 early results matched 2.2. The tracked bishop sacrifice improved from 3/8 to 8/8 on repeat attempts across both colors. The larger 1,000-position comparison predates that correction. These results do not prove equal strength or an Elo gain.

[User guide](GUIDE.md) · [Offline charts and bishop replay](benchmarks/v2.3/results.html) · [Comparison and limitations](benchmarks/v2.3/report.md) · [Reproduction](benchmarks/v2.3/reproduce.md)

## [Solver v1.4](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/tag/v1.4) · Meridian Logic v2.2

**[Download Meridian Chess Solver v1.4 for Windows x64](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/download/v1.4/Meridian-Chess-Solver.exe)** · Includes **Meridian Logic v2.2** and Stockfish 19.

Solver v1.4 brings together the promotion and position checks developed in Logic 2.1 and the opening, review and resource improvements in Logic 2.2. Everything runs in the standalone app.

### Follow the game through drags and promotions

- **Window HUD** puts the move, evaluation, depth, arrow and target ring over the shared board. The overlay follows board orientation, lets clicks through and shows the promotion piece. Start it from the sharing strip after choosing **Follow moves**.
- **Fixed disappearing advice during drags.** The HUD holds the last confirmed line while you carry a piece across the board. On release, it waits for a fresh, stable frame. Canceling a drag restores the confirmed line.
- **Fixed “Checking move” after promotion.** The tracker waits for the picker to close, then reads the actual piece. It handles both colors, capture promotions and quick replies. If the piece disappears before it can be identified, confirm just the promotion. Meridian never assumes you chose its recommendation.
- Adjust size, opacity, corner and layout under **Settings → General → Window HUD**. Choose Standard, Compact or a history of the last 12 completed visible evaluations. The HUD respects side filters and hides stale advice on focus loss or disconnection.

### Choose an opening or calculate live

- **Smart book** starts a fresh profile at the standard board. Automatic Light and Balanced studies can use prepared three-line and Focus analysis in supported openings.
- **Choose opening** lets you pick from up to three scored alternatives. **Always calculate** bypasses the book. **Calculate now** requests fresh analysis. Practice, Maximum and promotion comparisons use live search.
- Open **Repertoire** to star moves or save separate opening lists for White and Black. **From this position** shows library continuations. Library counts describe curated lines, and unscored moves stay separate from engine recommendations. During sharing, choosing a move changes the overlay only.

### Learn from a position or a whole game

- **Why** explains the move, threats and expected reply. Evidence labels distinguish verified results from close or changing evaluations.
- **Compare** tests your alternative and a fresh engine choice with equal budgets. Quick uses 250,000 nodes per search and Deep uses two million. Larger differences get a second check at twice the budget.
- **Review** follows the selected line and side filter. Jump to a move, inspect both continuations and practice missed opportunities. Save up to 80 exercises locally.

### Meridian Logic improvements

- **Promotion advice.** Compare queen, rook, bishop and knight at the selected destination. Exact mates and tablebase outcomes can identify an underpromotion that avoids stalemate. The player makes the final choice. Advice stays hidden in Practice and on filtered turns.
- **Five new Maximum position checks** bring the total to eleven controls. Check for immediate blunders and stalemate, inspect sacrifice acceptances, track changes of leader, recognize a tablebase-confirmed wrong-bishop rook-pawn fortress and reuse equivalent positions when the remaining draw history agrees.
- **Faster reuse.** The local study store grows from 512 to 2,048 completed results. A transposition after a pawn move or capture can reuse work when the relevant history, rights, clocks and settings still agree.
- **Verified opening results.** Two Stockfish searches prepared 205 positions. Of those, 195 passed the automatic filters. Missing history, unsupported positions or inadequate agreement trigger live analysis.
- **Resource profiles.** Adaptive prepares the engine near the end of book coverage and predicts selectively. Efficient loads on demand and skips predictions. Performance prepares earlier. The Performance panel reports CPU use, lookups and saved work.
- **Endgame manager.** Check size, download and verify optional five-piece, six-piece core or rook-and-pawn packs from Settings. The EXE includes three- and four-piece tables.
- Reduced repeated board recognition and HUD drawing when the image and arrow stay unchanged. A native filter speeds up mate verification with a fallback when unavailable.

### What the benchmarks showed

In a 96-request opening replay, Smart book handled 68 requests. Compared with Logic 2.1, total waiting fell **73.8%** and combined engine and service CPU time fell **77.9%** on the test PC. All 640 fixed-work comparisons matched. In fresh timed trials, Light scored higher, Balanced scored lower and Maximum tied across the two passes. The opening savings apply to that replay.

[Logic 2.2 measurements](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.4/benchmarks/v2.2/report.md) · [Logic 2.1 promotion and verification tests](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.4/benchmarks/v2.1/report.md) · [Guide and examples](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.4/GUIDE.md) · [HUD settings](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.4/benchmarks/v2.2/hud-settings.png)

Use sharing only where engine assistance is permitted. Install or upgrade with the EXE above. The update manifest is signed, and `SHA256SUMS.txt` lists the file hashes. The EXE has no Windows Authenticode certificate.

## [Solver v1.3](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/tag/v1.3) · Meridian Logic v2.0

**[Download Meridian Chess Solver v1.3 for Windows x64](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/download/v1.3/Meridian-Chess-Solver.exe)** · Includes **Meridian Logic v2.0** and Stockfish 19.

Reopen a study after restarting Meridian, adjust how Maximum spends its time, and play through verified tactics and endgames with less waiting.

### Six controls for Maximum

Open **Settings → Maximum** or choose **Advanced** beside the time limit. All six controls start on. Use **Enable all** to restore them together.

| Control | What it does |
| --- | --- |
| Parallel search | Use the thread count selected under Engine, or switch Maximum to one thread. |
| Endgame tablebases | Consult installed Syzygy tables and show exact endgame information. |
| Verify forced mates | Check mates in up to three moves against every legal defense. |
| Finish solved positions early | Let a timed Focus search or Practice turn finish when a result is proved. |
| Reuse completed analysis | Use compatible results from memory or local storage. |
| Think ahead | Prepare a likely continuation in eligible timed sessions. |

### Saved studies and predictions

- **Settings → Engine → Remember analysis** keeps up to 512 completed studies on this PC across restarts. The available search time, move history, settings, engine version and table inventory must match. A longer completed study can satisfy a shorter request.
- **Analyze again** starts fresh. **Clear** removes saved results, while turning off the switch leaves the existing file available for later.
- **Think ahead** can prepare a likely reply during Practice or automatic analysis of both sides. A matching move can use the prepared work. A different move gets its full time. Cancel with **Thinking ahead ×**.
- Prediction starts off for Light and Balanced and on for Maximum. Background preparation is capped at 15 seconds. One-color analysis and unlimited searches skip it.

### Meridian Logic v2.0

- Mate verification extends from two moves to three. Timed Focus and Practice can return a verified finish early. Practice can also find a unique defense against immediate mate or the sole move preserving a tablebase result.
- Three-line studies keep calculating for the selected time. Unlimited searches continue after a proof and skip saved timed results.
- Three- and four-piece endgame tables ship with the EXE. The guide covers optional five-piece files, ten selected six-piece material sets and planning downloads with promotion dependencies.

### Measured against Logic v1.1.1

On the test PC, reopening 18 matching studies with the service ready fell from a median 705 ms to 4.6 ms. In 80 selected six-piece endings with the same optional tables, the median Practice reply fell from 705 ms to 3.6 ms. Both versions preserved the correct outcome in all 80. All 640 fixed-work reports matched. Fresh timed searches varied by position.

**Known issue in v1.3.** A shared pawn promotion can leave the tracker on “Checking move.” Use the board editor or import the resulting FEN. [Solver v1.4](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/tag/v1.4) adds promotion tracking and confirmation.

Install with the EXE above or use **Settings → Updates** for the latest release. The JSON update manifest is signed. The EXE has no Windows Authenticode certificate. File hashes are in `SHA256SUMS.txt`.

[Maximum settings](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.3/benchmarks/maximum-settings.png) · [User guide](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.3/GUIDE.md) · [Results, tradeoffs and test methods](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.3/benchmarks/v2.0/report.md)

## [Solver v1.2](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/tag/v1.2) · Meridian Logic v1.1.1

**[Download Meridian Chess Solver v1.2 for Windows x64](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/download/v1.2/Meridian-Chess-Solver.exe)** · Includes **Meridian Logic v1.1.1** and Stockfish 19.

You can now try a move for either color while keeping the engine focused on one side. Starting a study from a window midgame also gets easier, with a review step for anything the screen alone cannot establish.

### Move either side and follow the board

- **White only** and **Black only** control suggestions. In Analysis, moving the other side out of turn creates a separate line and clears en passant. You still have to answer a check. Use Previous to return to the original line.
- Pieces slide from their source squares on clicks, drops, single-step navigation and tracked moves, including rapid replies. Windows reduced motion disables the animation.
- The leading arrow ends in a ring around the recommended destination. Hover over a different candidate to preview it.
- Hover over nodes per second to see the active thread count and sampled search-table use.

### Start sharing during a game or replay

- **Auto match** checks the current position, the loaded line, nearby moves and a new game before offering to read an unfamiliar board. **Read position** lets you start directly from the visible pieces.
- The detector handles more color palettes and piece shapes. It uses coordinates and piece layout to infer the bottom player and can use the last-move highlights to suggest the turn and en passant square.
- Inspect uncertain squares marked **?**, correct individual pieces, and verify the turn and castling rights before choosing **Follow moves**. Use PGN to preserve history and repetition rights. A screenshot alone cannot recover those.
- **Waiting for drop** now checks selection dots, hover outlines, displaced pieces and incomplete highlights as well as the primary mouse button. The tracker waits for a stable board and can recover a missed move or a quick reply.
- **New game → Restore study from before board capture** brings back the previous study when local storage is available.

### Meridian Logic v1.1.1

- Faster processing of engine updates, study navigation, long continuations and legal move matching. Returning to the same position can reuse a completed result from an equal or longer search when history, line count and hardware settings match.
- **Mate verified** checks mates in one or two against legal defenses, shorter wins and draw claims. Explore a defender's reply to see the finish. Timed Focus can finish on a proven mate, and Practice can play a sole legal reply immediately. Three-line and unlimited analysis retain their clocks.
- Full-strength Stockfish 19 NNUE remains the evaluator. On the test PC, the v1.1 performance work reduced median time to the first warm Light update from 39.86 to 28.55 ms. Adding a 30-ply line fell from 16.64 to 2.25 ms. All 320 fixed-work comparisons matched v1.0, including rankings and continuations.

Use shared analysis only where help is allowed. Install this version with the EXE above. **Settings → Updates** checks for the latest release. The JSON manifest is signed, and `SHA256SUMS.txt` lists both file hashes. The EXE has no Windows Authenticode certificate.

[Guide](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.2/GUIDE.md) · [Performance and tracking results](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.2/benchmarks/v1.1/report.md) · [Updates and recovery](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.2/UPDATES.md)

## [Solver v1.0](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/tag/v1.0) · Meridian Logic v1.0

**[Download Meridian Chess Solver v1.0 for Windows 11 x64](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/download/v1.0/Meridian-Chess-Solver.exe)**

This standalone release brings the board, **Meridian Logic v1.0**, Stockfish 19 NNUE, opening data and local endgame tables together in one EXE. On first launch, Meridian checks the bundled files and engine and creates a desktop shortcut. With WebView2 installed, you can set up and study offline.

If you used the earlier two-part v1.0 setup, run this EXE once to switch to the standalone app. Your local study carries over.

### Analyze, explore and practice

- Use the **Reasoning** slider for Light (700 ms), Balanced (3 seconds) or Maximum (1 second to 24 hours, or unlimited). Stop a search to keep its latest result.
- Compare three candidate moves or switch to **Focus** for one line. Follow the evaluation bar, board arrows, search depth, nodes per second and elapsed time. Hover over a candidate to preview it, step through the expected replies, then add a continuation to your study.
- Choose White, Black or both for automatic suggestions. Flip the board independently. **Practice** lets you play either color from a new game or the position under study, then return to analysis.
- Import a FEN or PGN. Add comments and branch from earlier moves without losing the original line. Export the position or the game tree with notes and alternatives.
- Build a position by clicking or dragging pieces. Set the turn, castling rights, en passant square and move counters. Undo, redo and validate before starting the study.
- Search the opening library by name or ECO code. Personalize the dark or light interface, board colors, arrow display and pieces, including a set of 12 PNGs you provide.

### Follow a shared board

Choose a visible 2D board in a window, check the detected outline and select **Follow moves**. Meridian can infer the bottom player's color, wait for a completed drop, match legal moves, correct recent mismatches and follow a loaded PGN replay. You can also select the board area manually. Use sharing only for study, replays or practice where engine help is permitted.

### Meridian Logic v1.0

- All three modes use Stockfish's full-strength neural evaluation. Change CPU threads and hash memory in **Settings → Engine**, where you can also see the bundled Logic version.
- Automatic analysis can recall up to 96 completed studies in the current session when the position and history match. **Analyze again** requests a fresh calculation.
- Included Syzygy tables provide win, draw or loss information and distance to a zeroing move in supported three- and four-piece endings. The guide explains the optional five-piece expansion.

### Installation and updates

**Settings → Updates** checks for a complete Solver update, including Logic. Automatic setup, optional startup checks, installation, local repair and rollback are managed there. Only the EXE is needed. The app verifies signed update metadata and the download's SHA-256 hash. The EXE has no Windows Authenticode signature.

[User guide](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.0/GUIDE.md) · [CPU and GPU comparisons](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.0/BENCHMARKS.md) · [Updates and recovery](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.0/UPDATES.md) · [Source and licenses](https://github.com/notjacobwashere/Meridian-Chess-Solver/blob/v1.0/LICENSE.md)

![Meridian Chess Solver showing a board, evaluation bar and three candidate moves](https://raw.githubusercontent.com/notjacobwashere/Meridian-Chess-Solver/v1.0/benchmarks/desktop.png)
