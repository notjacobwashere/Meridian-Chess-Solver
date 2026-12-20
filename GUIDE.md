# Meridian Chess Solver v1.5

## Run it

Run **Meridian-Chess-Solver.exe** from the v1.5 package on Windows 11 x64. First launch unpacks its embedded data, tests the board and engine, creates a desktop shortcut and opens the app. No separate engine install, account or administrator access is needed. Allow about 500 MB of free space for setup and additional space for a previous version during updates.

The download contains Meridian Logic, the Stockfish 19 engine, the Python runtime, a local opening library and endgame data. Setup and analysis both work without internet access. The app uses .NET Framework 4.8 and the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) normally included in Windows 11. For a startup failure, check WebView2 and the [Microsoft Visual C++ x64 runtime](https://aka.ms/vs/17/release/vc_redist.x64.exe).

The executable has no Windows Authenticode certificate. Compare its SHA-256 digest with the release checksums. To prepare the app without opening the main window, run the executable with `--install-only`. A successful run exits with code 0.

A fresh profile opens the starting board with Smart book enabled. The Italian Game example remains available as a sample. On subsequent starts, the app restores the last study for your Windows user. Export a PGN before replacing a study you want to keep.

## The workspace

The left side keeps the position, evaluation and board controls together. On the right, the leading move comes first, followed by the reasoning slider, calculation controls and move history. In a narrow window, the same controls continue below the board.

- **Analysis** lets you test either color, edit squares and inspect variations.
- **Practice** lets you play against the local engine. Choose your color, then start from the current board or a new game.
- **Auto-analyze** runs the engine as the position changes. **AutoPlay (Beta)** is a separate, opt-in switch for a linked practice window. [How AutoPlay works](#autoplay-on-a-practice-board)

![The analysis workspace with a prepared opening](benchmarks/v1.5/workspace.png)

## Settings

- **General** controls appearance, pieces, move arrows, analysis side, automatic analysis and saved study data. **Save settings** saves board and engine controls.
- **Engine** shows **Powered by Meridian Logic** and the version reported by the local chess service. The bundled Logic version can differ from the Solver version. This page also controls CPU threads and hash memory and shows available tablebases.
- **Maximum** contains the advanced controls for the highest reasoning level. You can also reach it from **Advanced** beside the time limit.
- **Updates** shows the app version and the built-in Logic version. **Check for updates** checks only the public Solver release. **Install update** downloads one complete application, with its engine. Choose **Restart now** or finish the session and reopen from the shortcut. A restart ends sharing, practice and ongoing analysis. Save board edits first.

![Update settings and embedded engine version](benchmarks/v1.5/settings.png)

Setup and update switches save immediately. **Automatic setup** restores missing files at launch from the local executable. **Check at startup** and **Install updates automatically** default off. When both are on, a startup check can install a newer version for your next launch. Manual checks still let you decide. **Repair app** unpacks a fresh copy from your local executable. **Restore previous** appears after an update and turns off automatic installation. See [update details](UPDATES.md).

## Faster analysis

Open **Settings → Engine** and select **Save settings** after changing the switches.

- **Remember analysis** is on by default. The app can reuse up to 2,048 finished studies on this PC after it closes. The saved result must cover the requested time and match the position, repetition-relevant history, thread and hash settings, candidate count, Logic version and table inventory. **Saved result** shows the original search statistics. **Analyze again** does a new search. A longer saved search takes precedence over a shorter one.
- **Clear** removes saved analysis and results in memory. Turning off the switch prevents new studies from being read from or written to disk. It leaves the existing file intact until you clear it. The local database is `%LOCALAPPDATA%\MeridianChess\Analysis\studies-v2.sqlite3`. It contains a hash of the position and history plus move sequences, scores and statistics. It contains no notes or screen images. The PGN currently open in the app is saved separately.
- **Think ahead in Light and Balanced** starts off. Maximum has its own switch, which starts on. This can start calculating a likely response during Practice or **Auto** analysis of **Both sides**. **Thinking ahead ×** cancels that extra work. A matching move uses the prepared search, including work already completed. A different move receives a new search with its full time budget. Unlimited searches, one-color analysis and blocked capture sessions skip predictions. Extra calculation is capped at 15 seconds. For longer clocks, a matching move within that window continues the full search. A prediction left unconfirmed at the cutoff is discarded.

### Opening controls

Open **Settings → Engine → Openings**. The choice affects automatic Light and Balanced analysis. Maximum, promotion advice, Practice and explicit new calculations stay on the full search path. **Calculate now** starts a fresh calculation when a prepared result is showing. Smart book also respects a matching, deeper saved result with an exact first score.

| Setting | What you see |
| --- | --- |
| Smart book (default) | The prepared ranking, depth and first move for a supported opening. **Focus** uses its independent single-line search. |
| Choose opening | Up to three scored alternatives, even in Focus. The board waits for your selection before drawing a recommendation. |
| Always calculate | Bypasses prepared lines. A matching saved result is still available if reuse is enabled. |

Open **Repertoire** or **Choose** beneath the lines. Scored moves came from Stockfish. Moves marked **Library** are examples without a score. Stars save favorites locally without changing the ranking. Click a move to play it in a study. When following a shared board, only scored choices are available and the selection changes only the overlay. In the opening library, use **Save for** to keep separate lists of named openings for White and Black. Click the star again to remove a favorite.

The opening analysis covers selected paths from the standard start up to ten half-moves. It uses two independent searches per position, a three-line study and a single-line check. Both must reach depth 18. The single-line choice has to be within 0.12 of the first study move and the scores have to agree within 0.25 pawns. The service checks the exact history, side, rights and clocks. It searches normally on an unsupported position, incomplete history or inadequate agreement. The live node count is zero on a lookup. A named opening alone does not provide a verified evaluation.

[Prepared opening](benchmarks/v2.2/smart-book.png) · [Repertoire](benchmarks/v2.2/repertoire.png) · [Selected move while sharing](benchmarks/v2.2/opening-shared.png)

### Adaptive middlegame analysis

![Engine controls for adaptive search and move explanations](benchmarks/v2.3/adaptive-settings.png)

With Auto and three candidates selected, **Settings → Engine → Adaptive middlegame search** is on by default. Stockfish compares all legal moves. For a sufficiently stable lead, Meridian uses part of the remaining clock for a separate search that concentrates on finding the single strongest move. It starts from the same board, keeps the hash and considers every legal move again.

If a sacrifice gives check, Meridian can spend a small part of the existing clock checking the attack first. This includes a king taking an offered piece and a later pawn push creating a mating threat. Only the full comparison from your position appears on the board or HUD. **Analyze again** keeps this tactical check and runs the full clock. Turn off **Adaptive middlegame search** to use the ordinary three-line search. [Explore an example with Bxh7+](benchmarks/v2.3/results.html#bishop).

| What you see | What happened |
|---|---|
| Checked | The second search agreed on the leader. The displayed three lines and scores come from the same completed depth. Hover over depth to see the second search depth. |
| Reviewed | The second check was inconclusive. Meridian used the remaining time to compare three lines again. |
| Proven | Meridian verified a short checkmate against every legal defense. |
| Close | Less than 0.20 separated the two leaders at a complete depth. |
| Changing | A different move recently took the lead. A longer look may help. |

For a forcing sacrifice, Meridian may spend up to a quarter of the clock (at most 300 ms) checking what happens after the sacrifice. That restricted search only prepares the engine. The displayed ranking always comes from an unrestricted search.

A stable lead describes the search so far. A deeper search can still change the recommendation. Use **Analyze again** for a fresh full-clock study or select **Maximum** and set a longer time. A shortened result can only answer the same automatic mode. A saved full-length study takes precedence. Fresh three-line manual searches and Maximum never stop on this evidence.

Choose **Why** to see the legal replies. With **Position insights** on, the explanation can also show a fork, a new pin, an uncovered attack, a passed or isolated pawn, an open file or a supported outpost. The app checks the board when you ask. It does not start another background search to generate these notes.

### Resource profiles

| Profile | Behavior |
| --- | --- |
| Adaptive (default) | Waits to prepare Stockfish until a search is needed or the position nears the edge of book coverage. Allows enabled predictions when evidence favors a likely continuation. |
| Efficient | Defers Stockfish until a calculation needs it and turns off speculative searches. The first uncached move may take longer. |
| Performance | Prepares the engine at the first book hit. Allows every eligible prediction enabled by your reasoning settings. |

All profiles keep the full neural evaluation and honor an explicit thread count. Under **Settings → Engine**, select **Performance** to see the service and Stockfish CPU shares, CPU time, cache hits, predictions and early finishes. CPU share uses all logical processors on the PC. Skipped time includes completed lookups and unused time from early finishes. These counters do not measure energy use.

### Explain, compare and review

- **Why** describes changes on the board, threats if you passed, and the reply from the selected engine line. The evidence labels distinguish a proven mate or only legal move from a stable leader, a close evaluation or an uncertain result. A line with repeated checks alone cannot establish a forced perpetual.
- **Compare** checks a legal alternative against a fresh engine choice with equal per-candidate budgets. Quick requests 250,000 nodes per search. Deep requests two million. Significant differences trigger a second check at twice that budget. Scores in a comparison favor the player to move when positive. Ordinary board evaluations favor White when positive.
- **Review** checks the selected game line starting at its root, with the chosen side filter. Pick a move in the results to inspect both variations and jump to that ply. Practice missed opportunities immediately or save up to 80 as local exercises. New saves appear first, and duplicates share one slot. Use the clear control in Review to erase the saved exercises. Closing a running review stops its extra work. Pause shared tracking to compare or review.
- Treat the grades as teaching aids. A finite search can miss a better move and a changing evaluation may be labeled unclear. Review and comparison share the engine with analysis and run only when requested.

![Comparing a candidate with a freshly calculated alternative](benchmarks/v2.2/compare.png)

[Why a move works](benchmarks/v2.2/why.png) · [Game review](benchmarks/v2.2/game-review.png) · [Practice a missed move](benchmarks/v2.2/training.png)

### Maximum reasoning

Choose **Maximum → Advanced** beside the time controls, or **Settings → Maximum**. The **Search** and **Position checks** tabs contain eleven options, all on by default. Switch off individual options or select **Enable all**, then **Save settings**. Closing without applying discards changes. Settings persist across launches. Changing the search configuration during a calculation can restart that calculation.

![The five new Position checks in Maximum](benchmarks/v2.1/maximum-checks.png)

| Option | What it controls |
| --- | --- |
| Parallel search | Use the thread count from **Engine**. Turning it off gives Maximum a single thread. |
| Endgame tablebases | Use local Syzygy information in search and show exact endgame information. Switching table use clears old engine search scores. |
| Verify forced mates | Independently test mates in up to three against every defense. Confirmed proofs can appear during a search without stopping it. |
| Finish solved positions early | Allow a verified mate to end a timed single-line search. Practice can also play a forced reply or a unique certified decision. A full three-line search continues. |
| Reuse completed analysis | Use matching results from memory and, when **Remember analysis** permits it, local storage. Search settings and history that could affect a draw claim must match. |
| Think ahead | Prepare a single likely continuation in timed Practice or automatic two-sided analysis. Select **Thinking ahead ×** to cancel this extra work. |
| Check for blunders | Test all displayed moves for stalemate and a possible mate on the very next reply. Longer combinations can still exist. |
| Verify sacrifices | Look for legal captures on the leading move’s destination when the piece offered is worth at least two points more than it took. Check each acceptance for immediate mate. This does not settle long-term compensation. |
| Move stability | Count changes of leader at complete depths. Show a score gap only for comparable, exact scores at the same depth. |
| Fortress recognition | Identify a specific wrong-colored bishop and rook pawn draw when the defending king holds the promotion corner and Syzygy confirms it. |
| Reuse equivalent positions | Share local analysis from another move order after a pawn move or capture. The full suffix from that reset, including clocks and rights, must still match. Predictions continue to require the exact entire history. |

Open the label under **Best moves** for details. A quiet check means the stated test found no immediate refutation. It cannot rule out a problem several moves later. A checked move can still be a deliberate draw.

**Unlimited** never restores a timed result, launches another prediction or stops on proof. A manual **Analyze again** always requests a fresh search. Full-strength neural evaluation, move ordering and the engine’s search safeguards remain built in at every setting.

## Appearance and pieces

Meridian opens in dark mode. Use **Settings → General → Appearance** and **Save settings** to switch between Light and Dark. Board colors are independent. New profiles start with Sage. An upgrade keeps your saved colors. Move animations respect reduced motion.

Select the board icon beside **Flip**. Choose Sage, Garden, Walnut or Slate and either Meridian or Ink pieces. Changes take effect on the board immediately. To change the position itself, use **Edit pieces** or right-click a square in Analysis.

**Import PNGs** accepts 12 square PNGs together. Use `wK.png`, `wQ.png`, `wR.png`, `wB.png`, `wN.png`, `wP.png` for White and the same names starting with `b` for Black. Use transparent backgrounds for best results. Each file must be 2 MB or smaller and at most 2048 pixels per side. The app saves resized copies locally. You can switch to a built-in style and keep the custom set. **Reset** in the board menu removes the imported set. The same import is also available in General settings.

### Edit pieces on the board

1. Right-click any square in **Analysis** to replace or remove a piece, or select **Edit pieces** under the board. Press **E** to open or close the tools. Pause tracking first if you are following a window.
2. Drag pieces onto the board or select a piece in the tray and click squares. Select it again to move existing pieces. Right-click during editing to remove a piece. The two curved arrows undo and redo edits.
3. Check the side to move and en passant target. For en passant, use the square the pawn passed over. Open **Castling & move counters** for castling rights and move numbers.
4. Fix any validation message, then select **Use position**. **Cancel** discards the draft. If you applied a new position, use **Previous** at its start to return to the original game.

![Editing a position beside the same chessboard](benchmarks/v1.5/edit.png)

## Study a position

- Click a piece and a destination, or drag the piece. Dots and rings identify legal moves. Choose your piece after moving a pawn to the last rank. The gold arrow points to a ring around the predicted destination. Pieces slide from their original squares on clicks, drops, single-step navigation and tracked moves, including rapid replies. Windows reduced motion disables these effects. Hover over a candidate to preview its arrow. Settings can show one, all three or no arrows.
- Drag the **Reasoning** slider or click one of its three labels. Choose **Light** for 700 ms of engine time, **Balanced** for 3 seconds, or **Maximum** for 1 to 86,400 seconds or an unlimited search. All use full-strength NNUE. Stop keeps the latest result. An unlimited search can also end if Stockfish reaches its internal limit. Starting the program or reallocating the hash table takes extra time. Searches longer than 60 seconds and unlimited searches do not automatically restart when the app reopens.
- Under **Analyze**, choose **Both sides**, **White only** or **Black only**. You can also change this in Settings. The choice stays fixed when you flip the board and persists after restart. This setting controls engine suggestions only. You can move either color in Analysis. Moving out of turn starts a separate line from the current position and clears en passant. Use Previous to return to the earlier game and Next to reopen the line. A check must be answered first. On the other side’s turn the app pauses suggestions. With Auto-analyze on it resumes when your color is to move. Stockfish still evaluates the opponent’s best replies when planning your move. Practice mode needs the engine to play the opposing side, so the filter applies to Analysis only.
- **Auto-analyze** starts analysis after a move. On a return visit it can show a completed result from the same or a longer time budget. Reuse checks the position, draw history, line count, search settings, CPU profile and hash size. In the local database, different move orders can share work after an irreversible move. A pawn move, capture or loss of castling rights prevents earlier positions from repeating. The in-memory cache holds 256 positions. For reuse across restarts, see **Remember analysis** under Settings → Engine. Interrupted searches, unlimited mode and practice are excluded. Choose **Analyze again** for a fresh calculation.
- **3 lines** compares up to three choices. For more depth on the leading choice, switch to **Focus · 1 line** in the Best moves panel. Depth is shown beside each move. An inequality marks a search bound. Stockfish chooses the recommendation, even if a partial score from a different depth looks higher. Positive values favor White, negative values favor Black, regardless of orientation. Units are approximate pawn equivalents. M3 means White can force mate in three, and −M3 means Black can. Hover over a line for its depth and continuation. The bar's white portion grows with White's advantage. It is a visual scale, not a win percentage.
- **Mate verified** means the local rules service confirmed a mate in one, two or three. For a longer proof it checks every legal defense, draw claims and shorter wins. For a verified mate in two, **Explore continuation** lets you choose an opponent reply and see one forced finish after it. Timed Focus and Practice can finish early when the result is proven. Three-line and unlimited searches receive no early-stop request from the verifier. Practice can play immediately when there is only one legal move, one check evasion that avoids immediate mate, or a single verified way to preserve a win or draw in a covered endgame. Analysis still evaluates the position.
- Hover over the nodes per second figure to see the thread count and Stockfish’s sampled hash usage. The percentage describes its search table. It does not measure system memory use.
- Click the candidate move to play it. Click the arrow **at the right of the row** to step through the continuation, then choose **Add to study** to keep the displayed portion as a variation.
- Use the transport buttons, an entry in **Move history**, or Left, Right, Home and End. A move made from an earlier position creates a variation. Use the branch button to switch lines. The pencil adds a PGN comment to the current position. **F** flips the board. With a board square focused, arrows move keyboard focus and Enter or Space selects a square.
- Click the book beside the position title to search by opening name or ECO code. It returns up to 50 matches. Select a result to load the complete move sequence. Opening names are for reference. Stockfish always evaluates the board independently.
- **Import** accepts a complete six-field FEN or a single standard PGN game. Paste text or open a UTF-8 file up to 1 MB. **Export** copies or saves the current FEN or the PGN game tree with headers, notes and alternatives. PGN preserves the original mainline. Export a FEN when you need only the exact board displayed.
- **Edit pieces** opens the tools beside the board. [Edit squares, turn, rights and move numbers](#edit-pieces-on-the-board)
- **Practice** starts from the current position or a new game, as either color. The engine uses one principal variation at full strength with a finite time per move. Unlimited mode switches to the configured seconds in practice. Pause the engine before navigating if desired. Use **Review in analysis** to see the evaluation again. Practice is untimed for the human.
- In Settings, choose a board palette, thread count, hash size and automatic analysis behavior. On the tested i7-13700KF, Auto selects eight performance cores for three-line Light and Balanced studies with adaptive search enabled. Maximum, Focus, Practice and the Performance profile use 16 threads by default. Other CPUs use their ordinary automatic setting. Hash memory defaults to 512 MiB. [Tests with all 24 threads](benchmarks/v2.0/report.md#scheduling-follow-up) showed higher throughput and mixed move quality in Balanced. Lower the thread count if other demanding apps are running. Hover over elapsed time for nodes and tablebase hits.

The application is for learning, offline practice and post-game review. Use it only where outside assistance is permitted.

### Choose a promotion

Move a pawn to the last rank. In Analysis the suggested piece is highlighted. A full-position result takes priority when it already recommends that promotion. **Compare all four** searches only queen, rook, bishop and knight for the chosen destination. When the main search prefers another move, the picker runs that comparison automatically after the main search finishes. You can also start the comparison during a search. This stops the main search. A comparison never moves the pawn for you.

Exact mates and supported tablebase outcomes can appear first. A unique win or draw takes priority, and Stockfish compares the remaining continuations. No advice appears in Practice or on a side excluded from analysis. In ordinary analysis, both sides can promote in every variation.

Try importing this FEN. Move **d7** to **c8** to capture the rook. A queen or rook gives stalemate. A knight draws. Only the bishop wins.

```text
2r5/k2P4/2K5/8/1N6/8/8/8 w - - 0 1
```

### Opening continuations

Open the book next to the board title. **From this position** lists moves available in the local opening library. Choose one to continue your study. The number beside it counts curated lines containing that choice. It measures neither popularity in played games nor win rate. Searching by name or ECO code and choosing a complete opening starts a new study.

## Share a Chess.com window with Meridian

Use this for a computer opponent or a completed game. [Chess.com’s Fair Play rules](https://support.chess.com/en/articles/8568369-what-do-i-need-to-know-about-fair-play-on-chess-com) prohibit engine help during games against people, including Daily games. The app cannot tell which kind of game you are viewing.

1. Keep a complete, flat 2D board visible in its own browser window. Use contrasting pieces. Export any study you want to keep before replacing it.
2. In **Analysis**, select **Share window** → **Choose window**, then select the browser window. Meridian requests video only. Switching tabs inside a shared window can expose other content. Choose **Preview only** for a reference without tracking.
3. Check the outline. Use **Find board** or drag over the 64 squares if necessary. Leave **Bottom color** on **Auto**, **Match with** on **Auto match**, and **Analyze** on **Bottom player**. The labels show the detected color when a position matches.
4. Confirm that the listed moves and side are correct, then select **Follow moves**. Turn **Auto-analyze** on to get suggestions when the player at the bottom is to move. **White only**, **Black only** and **Both sides** override automatic color selection. A manual flip in Meridian only changes the local view.

| Match with | When to use it |
| --- | --- |
| Auto match | Try the current position, loaded line, recent moves or starting position first. If none gives a unique reading, review the detected pieces. |
| New game | Begin at the standard starting layout. This replaces the current study when you confirm. |
| Current position | Follow the active position or correct a nearby mismatch. |
| Read position | Start a study from the visible arrangement without importing any moves. Check the pieces, bottom color, turn and rights. |
| Study replay | Import the matching PGN. Navigate in the other window to move forward, backward or skip through positions on the loaded line. |

### Meridian HUD

1. Start **Follow moves** on an analysis board, bot game or completed replay. Enable **Auto-analyze** to get recommendations whenever analysis is allowed for the side to move.
2. Click **HUD** in the sharing strip. Within 20 seconds, bring the same shared browser window to the front. Meridian links the first external foreground window with compatible dimensions. Activating a different maximized window can link the wrong window. Click **HUD on** to disconnect and try again.
3. The card shows the leading move, depth, evaluation and any promotion piece. An arrow and destination ring use the tracked board’s orientation. Disabling arrows removes these marks. **Waiting** respects the side filter.
4. Keep the window visible. The overlay hides on focus loss, a changed window title or stale updates. While you hold a piece, the arrow, ring and score stay on the last confirmed line. After release a neutral card remains until the position is verified. A filtered turn has no move or score. If the web page changes its title, reconnect the HUD. Pausing or stopping disconnects it. It starts off with every new share.

Under **Settings → General → Window HUD**, adjust card size and opacity, choose a corner or automatic placement, and select Standard, Compact or Evaluation history. History shows the last twelve completed visible evaluations in the current line. It omits filtered turns.

The two HUD surfaces pass clicks through to the window. The HUD uses a temporary caption hash to recognize the linked window. Prefer a whole window. A tab with unusual toolbars or a split viewport can be misaligned. A separate full-desktop recording may show the overlay.

### AutoPlay on a practice board

AutoPlay is in beta. Check each move and keep the board visible. **Use this only on a practice board that allows automated input.** Meridian cannot determine the rules of a site or identify an opponent. Keep AutoPlay off for games against people and competitions.

1. Open a permitted practice board with drag and drop enabled. Share its window, verify the highlighted board, the side to move and the bottom color, then select **Follow moves**. A replay, whole-monitor share or unlimited search is unsuitable. For Maximum, set a finite duration.
2. Select **HUD**, then **AutoPlay (Beta)** in the sharing bar. Confirm **Play as White** or **Play as Black**. The color is always the player at the bottom, even if the analysis filter allows both. If the color is wrong, cancel and correct **Bottom color**.
3. Bring that practice window to the front within 20 seconds. Keep all 64 squares unobstructed on one display. The HUD shows the active color and the Esc reminder. Keep the mouse still while the move is sent.
4. Press **Esc** to stop. Leaving the linked window, changing the tab, moving or resizing the board, pausing tracking, or turning off the HUD can also end AutoPlay. Each new session starts with it off.

Meridian waits for a finished recommendation, checks that it is legal for the confirmed board, then compares the live video with the foreground board. It drags the piece to its destination and returns the pointer to its previous location. If a vertical promotion menu is recognized, it can choose the recommended piece, including an underpromotion. If the site always promotes to a queen, disable that site setting before testing underpromotions.

**Smart book** can supply a completed opening immediately. When **Choose opening** is selected, AutoPlay requests an engine result instead of picking one of the interactive choices. AutoPlay can request analysis for its own side even with **Auto-analyze** off. Neither the edit tray nor a stopped analysis can send a move.

If only the pointer moves, check the message in Meridian. A missing press means Windows did not report the button as held. A changed source without a move means the tracker saw a highlight or move hints. An unchanged board after a registered press means the position did not change in the shared video. Confirm you can move the same color manually on a permitted practice board and that the pointer hits the centers of the intended squares. Leave the mouse still during the move.

If video arrives late before a drag, AutoPlay waits for a newer frame once and checks the board again. Repeated delays or a frozen feed stop AutoPlay. If the recommendation expires before any input and the same position is still confirmed, AutoPlay can request one fresh analysis. A second disagreement stops AutoPlay. A drag that has already started is never replayed automatically.

The video must confirm the move before another can be played. An uncertain position, unrecognized promotion or missing confirmation stops automatic moves. Check the board, finish any pending promotion, correct the position if needed, then reconnect the HUD. An unconfirmed move is never sent a second time automatically.

![AutoPlay waiting for the bottom player on a generated practice board](benchmarks/v1.5/autoplay.png)

[Window HUD settings](benchmarks/v2.2/hud-settings.png) · [Evaluation history](benchmarks/v2.2/hud-history.png) · [Transparent arrow and card](benchmarks/v2.2/hud-layer.png)

### Connecting during a game

If the preview shows **Detected position**, compare it with the original. A question mark flags a close or unusual match. Click a piece to change its type. The turn and en passant field can be inferred from a matching pair of last-move highlights. If there is no reliable highlight, select the turn. Meridian uses the piece layout and readable board coordinates to infer the bottom player. In a sparse endgame with hidden labels, you may need to select the bottom color.

Both sides’ possible castling rights are checked by default when their king and rooks are home. Clear rights that were lost earlier. A screenshot cannot reveal that history. The new study starts at move 1 with a zero halfmove clock. For accurate repetitions, clocks and original move numbers, use **Import** with PGN or FEN as appropriate. If the detection misses a square or color, try a closer crop or import the FEN.

**Follow moves** confirms the position. The previous study can be restored with **New game → Restore study from before board capture** when local storage is available. This saves one previous study. Export important games separately. Clearing the saved study in Settings also removes this backup.

### When the boards disagree

- **Waiting for drop** means Windows reports a held primary button or the image shows selection dots, a hover outline, a displaced piece or incomplete highlights. Meridian waits for release and checks the board again. A drag elsewhere on your PC can briefly hold tracking too. If you canceled the move, click outside the selection to clear it.
- **Checking move** means Meridian is comparing the layout with legal continuations. A quick bot reply can be applied together with your move. A mistaken recent move can be corrected by returning to an earlier position and adding a variation. Existing branches and notes stay available.
- **Retrying** means the image does not match. Meridian clears stale suggestions and keeps trying. Make the board fully visible. The tracker can find it again after a move or resize. Keep last-move highlighting on for better recovery.
- **Reading promotion** waits for the final piece. Finish the selection in the shared game. If Meridian shows [**Confirm** and a square](benchmarks/v2.1/confirm-promotion.png), choose the piece you actually played from the small buttons in the sharing strip. Only legal options are shown. This can also recover a promotion followed by an immediate capture.
- **Multiple matches** means the image could fit different legal histories. If recovery remains ambiguous, use the preview to import the matching FEN or PGN. Repeated positions in replay can also require selecting a turn in **Move history**.

The detector uses the checkerboard, piece colors, shape and last-move highlights. It can misread unusual styles, annotations, occlusion or perspective. Keep the board flat, visible and clear of arrows when connecting. The tracker will not create a new study automatically during a mismatch. Choose **Review shared position** and then **Match with → Read position** to reconnect if the history no longer fits.

**Pause** holds tracking until **Resume**. **Stop sharing** releases the stream. Practice ends the share. Editing the local board pauses tracking. Select the window again after restarting.

Video stays on this PC. The tracker checks whether the primary mouse button is held to avoid reading a drag as a move. AutoPlay also checks the active window, mouse activity, modifiers and Esc. Just before input, it briefly compares a local image of the visible board with a 24 × 24 color sample from the shared frame. These images stay in memory and are discarded. Meridian saves no audio, video, keystroke log or cursor history. Matched moves become part of the saved study.

## Endings and local data

Open **Settings → Engine → Manage endgame tables**. Choose a pack, then select **Check size**. This checks local files only. Select **Download** to fetch missing data from the Lichess mirror. Files are verified before becoming visible to the engine. Cancel keeps verified files for the next attempt. Reopen the app after installation.

- The five-piece pack adds every five-piece ending.
- The core pack adds ten six-piece material sets.
- The rook and pawn pack includes those sets, rook and pawn versus rook and pawn, and the extra promotion dependencies. Adding it to core needs up to 6.70 GB and one extra GiB of working space. Starting with the bundled data needs up to 8.37 GB. The app does not download these packs automatically.

Meridian Logic includes 35 WDL and 35 DTZ files for three- and four-piece endgames. To add the optional five-piece expansion, close Solver and run the following in Windows PowerShell. It downloads about 980 MB from the Lichess mirror and checks pinned SHA-256 values. Updates preserve the separate Tables folder.

```powershell
$homeFolder = Join-Path $env:LOCALAPPDATA 'MeridianChess'
$install = Join-Path $homeFolder 'Install'
$app = Get-Content -LiteralPath (Join-Path $install 'standalone.json') -Raw | ConvertFrom-Json
$logic = Join-Path $install ($app.id + '\files\logic')
$tables = Join-Path $homeFolder 'Tables'
& "$logic\runtime\python.exe" -B "$logic\tools\tables.py" $tables
& "$logic\runtime\python.exe" -B "$logic\tools\tables.py" --verify $tables
```

Five-piece coverage supplies 145 WDL and 145 DTZ tables. To add ten selected six-piece material combinations, keep the same PowerShell session and run the commands below. This adds approximately 690 MB to the five-piece installation. **Settings → Engine** reports the number of extra sets on the next launch.

```powershell
& "$logic\runtime\python.exe" -B "$logic\tools\tables.py" --plan --six core $tables
& "$logic\runtime\python.exe" -B "$logic\tools\tables.py" --six core $tables
& "$logic\runtime\python.exe" -B "$logic\tools\tables.py" --verify --six core $tables
```

Use `--plan --six KRPvKRP` to check a particular ending and its promotion dependencies before downloading it. A complete six-piece set is much larger. `--plan --six all` prints the cost without downloading. The engine falls back to search for missing material combinations. A win/draw/loss (WDL) value assumes the halfmove clock was reset. Distance to zeroing (DTZ) counts plies to a pawn move or capture under tablebase play, with special treatment of mate. A draw claim near the fifty-move limit can change the practical result.

See [endgame interpretation](BENCHMARKS.md#endgames). The updater uses HTTPS for release checks and downloads. Chess analysis, position recognition, saved games and custom pieces remain local. See [update details](UPDATES.md).

To uninstall, exit Meridian, remove the desktop shortcut and remove `%LOCALAPPDATA%\MeridianChess\Install`. Keep `%LOCALAPPDATA%\MeridianChess\Profile` to preserve settings and studies. Delete the profile, the `Analysis` folder and the optional `Tables` folder only if you no longer need them. A developer build in another folder is independent.

## Verification

Build the desktop app using the [public rebuild instructions](README.md#build-and-verify). Run `.\tests\run.ps1` for isolated update tests with synthetic data and an ephemeral signing key. Add `-Packages C:\path\to\release` for the signed application and JSON descriptor or `-Online` for the public release. These additional checks use a fresh temporary installation and the real engine without changing the active installation. See the [updater test log](benchmarks/updater-tests.txt).

The [Solver v1.5 interface suite](benchmarks/v1.5/ui-tests.txt) runs in Edge with the real chess service, generated board video and simulated update events. It tests in-place editing, settings, practice, automatic board correction, completed move selection, Windows drag coordinates, pause and promotion. The [earlier test suite](benchmarks/v2.2/ui-tests.txt) covers additional study and export flows. Run these commands from a built checkout.

```powershell
$folder = Get-Content .\.cache\logic-input.txt -Raw
$logic = Join-Path $PWD.Path ('.cache\' + $folder + '\logic')
& "$logic\tests\run.ps1"
python -m venv .qa
.\.qa\Scripts\python.exe -m pip install playwright==1.66.0
.\.qa\Scripts\python.exe -B -X utf8 tests\workspace_flow.py .qa\workspace $logic
.\.qa\Scripts\python.exe -B -X utf8 tests\autoplay_flow.py .qa\practice $logic --native .\.cache\Meridian.HudTests.exe
.\.qa\Scripts\python.exe -B -X utf8 tests\ui_flow.py .qa\screenshots $logic
```

Run `tests\run.ps1` first to compile the native test fixture. The AutoPlay check uses a generated video and an isolated browser drag. It decodes the Windows input packet without sending physical input to the desktop. It also checks a knight promotion that gives mate.

Use `--companion`, `--book-share` and `--book-share --callback-only` in separate runs to check the opening picker, saved favorites, review, practice, resource profiles, frozen video and HUD drag behavior. Use `--promotion` and `--checks` as separate final arguments to `tests\ui_flow.py` to exercise both promotion colors, capture promotions, the selector, handling an immediate reply, uncertain-image recovery, Maximum checks, in-place book moves and the offline table planner. The native suite also draws a real click-through HUD over an offscreen test window and checks focus, title and heartbeat behavior.

The native check runs in an isolated WebView2 profile and discards one mouse-button sample. Use `--verify` for live calculation and `--verify-book` from a separate fresh working directory to test the prepared starting position. The following uses the current per-user installation. A successful check returns zero and writes a screenshot and text in the new temporary directory.

```powershell
$install = Join-Path $env:LOCALAPPDATA 'MeridianChess\Install'
$active = Get-Content -LiteralPath (Join-Path $install 'standalone.json') -Raw | ConvertFrom-Json
$hostExe = Join-Path $install ($active.id + '\files\Meridian Chess Solver.exe')
$check = Join-Path $env:TEMP ("Meridian-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $check | Out-Null
$run = Start-Process -FilePath $hostExe -ArgumentList '--verify' -WorkingDirectory $check -WindowStyle Hidden -PassThru -Wait
$run.ExitCode
Get-ChildItem (Join-Path $check 'verify-profile')
```

## Rebuild

A first build fetches pinned WebView2 and Roslyn dependencies and verifies their SHA-256 digests. `-Cache C:\path\to\cache` selects a previously populated cache for offline builds. A rebuild uses the signed inputs exported from the matching standalone version. The publisher script builds the current local Logic sources and verifies the pinned version. No GitHub credentials are required. The desktop payload has sorted entries and fixed timestamps. Use a clean checkout and the pinned compiler and runtime for a byte-for-byte comparison.

[Local build instructions](UPDATES.md#build-a-local-standalone-version) · [Licenses](LICENSE.md)
