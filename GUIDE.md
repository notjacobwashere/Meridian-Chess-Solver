# Meridian Chess Solver v1.3

## Run it

Use the local `Meridian-Chess-Solver.exe` for v1.3. The GitHub release may be older. Run the single file on Windows 11 x64. First launch unpacks its embedded data, tests the board and engine, creates a desktop shortcut and opens the app. No separate engine install, account or administrator access is needed. Allow about 500 MB of free space for setup and additional space for a previous version during updates.

The download contains Meridian Logic, the Stockfish 19 engine, the Python runtime, a local opening library and endgame data. Setup and analysis both work without internet access. The app uses .NET Framework 4.8 and the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) normally included in Windows 11. For a startup failure, check WebView2 and the [Microsoft Visual C++ x64 runtime](https://aka.ms/vs/17/release/vc_redist.x64.exe).

The executable has no Windows Authenticode certificate. Compare its SHA-256 digest with the release checksums. To prepare the app without opening the main window, run the executable with `--install-only`. A successful run exits with code 0.

On a fresh profile, the Italian Game example opens with Balanced analysis. On subsequent starts, the app restores the last study for your Windows user. Export a PGN before replacing a study you want to keep.

## Settings

- **General** controls appearance, pieces, move arrows, analysis side, automatic analysis and saved study data. **Apply** saves board and engine controls.
- **Engine** shows **Powered by Meridian Logic** and the version reported by the local chess service. The bundled Logic version can differ from the Solver version. This page also controls CPU threads and hash memory and shows available tablebases.
- **Maximum** contains the advanced controls for the highest reasoning level. You can also reach it from **Advanced** beside the time limit.
- **Updates** shows the app version and the built-in Logic version. **Check for updates** checks only the public Solver release. **Install update** downloads one complete application, with its engine. Choose **Restart now** or finish the session and reopen from the shortcut. A restart ends sharing, practice and ongoing analysis. Save board edits first.

![Update settings and embedded engine version](benchmarks/settings.png)

Setup and update switches save immediately. **Automatic setup** restores missing files at launch from the local executable. **Check at startup** and **Install updates automatically** default off. When both are on, a startup check can install a newer version for your next launch. Manual checks still let you decide. **Repair app** unpacks a fresh copy from your local executable. **Restore previous** appears after an update and turns off automatic installation. See [update details](UPDATES.md).

## Faster analysis

Open **Settings → Engine** and select **Apply** after changing the switches.

- **Remember analysis** is on by default. The app can reuse up to 512 finished studies on this PC after it closes. The saved result must cover the requested time and match the position, move history, thread and hash settings, candidate count, Logic version and table inventory. **Saved result** shows the original search statistics. **Analyze again** does a new search. A longer saved search takes precedence over a shorter one.
- **Clear** removes saved analysis and results in memory. Turning off the switch prevents new studies from being read from or written to disk. It leaves the existing file intact until you clear it. The local database is `%LOCALAPPDATA%\MeridianChess\Analysis\studies-v2.sqlite3`. It contains a hash of the position and history plus move sequences, scores and statistics. It contains no notes or screen images. The PGN currently open in the app is saved separately.
- **Think ahead in Light and Balanced** starts off. Maximum has its own switch, which starts on. This can start calculating a likely response during Practice or **Auto** analysis of **Both sides**. **Thinking ahead ×** cancels that extra work. A matching move uses the prepared search, including work already completed. A different move receives a new search with its full time budget. Unlimited searches, one-color analysis and blocked capture sessions skip predictions. Extra calculation is capped at 15 seconds. For longer clocks, a matching move within that window continues the full search. A prediction left unconfirmed at the cutoff is discarded.

### Maximum reasoning

Choose **Maximum → Advanced** beside the time controls, or **Settings → Maximum**. All six options start on. Switch off individual options or select **Enable all**, then **Apply**. Closing without applying discards changes. Settings persist across launches. Changing the search configuration during a calculation can restart that calculation.

![Maximum controls with every option enabled](benchmarks/maximum-settings.png)

| Option | What it controls |
| --- | --- |
| Parallel search | Use the thread count from **Engine**. Turning it off gives Maximum a single thread. |
| Endgame tablebases | Use local Syzygy information in search and show exact endgame information. Switching table use clears old engine search scores. |
| Verify forced mates | Independently test mates in up to three against every defense. Confirmed proofs can appear during a search without stopping it. |
| Finish solved positions early | Allow a verified mate to end a timed single-line search. Practice can also play a forced reply or a unique certified decision. A full three-line search continues. |
| Reuse completed analysis | Use matching results from memory and, when **Remember analysis** permits it, local storage. The search settings and full position history must match. |
| Think ahead | Prepare a single likely continuation in timed Practice or automatic two-sided analysis. Select **Thinking ahead ×** to cancel this extra work. |

**Unlimited** never restores a timed result, launches another prediction or stops on proof. A manual **Analyze again** always requests a fresh search. Full-strength neural evaluation, move ordering and the engine’s search safeguards remain built in at every setting.

## Appearance and pieces

Meridian opens in dark mode. To switch, open **Settings → General → Appearance**, choose Light or Dark, then **Apply**. Board colors are independent. New profiles start with Garden. Saved board colors are retained on upgrade. Move animations respect reduced motion.

The default Meridian pieces are original SVGs. To use your own set, go to **Settings → General → Import PNGs** and select all 12 square PNGs together. Use `wK.png`, `wQ.png`, `wR.png`, `wB.png`, `wN.png`, `wP.png` for White and the same names starting with `b` for Black. Transparent backgrounds work best. Each file must be 2 MB or smaller and at most 2048 pixels per side. Check the knight preview, then **Apply**. The app saves resized copies locally. **Reset** followed by **Apply** restores the built-in set.

## Study a position

- Click a piece and a destination, or drag the piece. Dots and rings identify legal moves. Choose your piece after moving a pawn to the last rank. The gold arrow points to a ring around the predicted destination. Pieces slide from their original squares on clicks, drops, single-step navigation and tracked moves, including rapid replies. Windows reduced motion disables these effects. Hover over a candidate to preview its arrow. Settings can show one, all three or no arrows.
- Drag the **Reasoning** slider or click one of its three labels. Choose **Light** for 700 ms of engine time, **Balanced** for 3 seconds, or **Maximum** for 1 to 86,400 seconds or an unlimited search. All use full-strength NNUE. Stop keeps the latest result. An unlimited search can also end if Stockfish reaches its internal limit. Starting the program or reallocating the hash table takes extra time. Searches longer than 60 seconds and unlimited searches do not automatically restart when the app reopens.
- Under **Analyze**, choose **Both sides**, **White only** or **Black only**. You can also change this in Settings. The choice stays fixed when you flip the board and persists after restart. This setting controls engine suggestions only. You can move either color in Analysis. Moving out of turn starts a separate line from the current position and clears en passant. Use Previous to return to the earlier game and Next to reopen the line. A check must be answered first. On the other side’s turn the app pauses suggestions. With Auto on it resumes when your color is to move. Stockfish still evaluates the opponent’s best replies when planning your move. Practice mode needs the engine to play the opposing side, so the filter applies to Analysis only.
- **Auto** starts analysis after a move. On a return visit it can show a completed result from the same or a longer time budget. The starting position, every preceding move, current FEN, line count, CPU threads and hash setting must match. The in-memory cache holds 96 positions. For reuse across restarts, see **Remember analysis** under Settings → Engine. Interrupted searches, unlimited mode and practice are excluded. Choose **Analyze again** for a fresh calculation.
- **3 lines** compares up to three choices. For more depth on the leading choice, switch to **Focus · 1 line** in the Best moves panel. Depth is shown beside each move. An inequality marks a search bound. Stockfish chooses the recommendation, even if a partial score from a different depth looks higher. Positive values favor White, negative values favor Black, regardless of orientation. Units are approximate pawn equivalents. M3 means White can force mate in three, and −M3 means Black can. Hover over a line for its depth and continuation. The bar's white portion grows with White's advantage. It is a visual scale, not a win percentage.
- **Mate verified** means the local rules service confirmed a mate in one, two or three. For a longer proof it checks every legal defense, draw claims and shorter wins. For a verified mate in two, **Explore continuation** lets you choose an opponent reply and see one forced finish after it. Timed Focus and Practice can finish early when the result is proven. Three-line and unlimited searches receive no early-stop request from the verifier. Practice can play immediately when there is only one legal move, one check evasion that avoids immediate mate, or a single verified way to preserve a win or draw in a covered endgame. Analysis still evaluates the position.
- Hover over the nodes per second figure to see the thread count and Stockfish’s sampled hash usage. The percentage describes its search table. It does not measure system memory use.
- Click the candidate move to play it. Click the arrow **at the right of the row** to step through the continuation, then choose **Add to study** to keep the displayed portion as a variation.
- Use the transport buttons, an entry in **Moves**, or Left, Right, Home and End. A move made from an earlier position creates a variation. Use the branch button to switch lines. The pencil adds a PGN comment to the current position. **F** flips the board. With a board square focused, arrows move keyboard focus and Enter or Space selects a square.
- Click the book beside the position title to search by opening name or ECO code. It returns up to 50 matches. Select a result to load the complete move sequence. Opening names are for reference. Stockfish always evaluates the board independently.
- **Import** accepts a complete six-field FEN or a single standard PGN game. Paste text or open a UTF-8 file up to 1 MB. **Export** copies or saves the current FEN or the PGN game tree with headers, notes and alternatives. PGN preserves the original mainline. Export a FEN when you need only the exact board displayed.
- **Board editor** allows free placement. Click a palette piece, then squares, or drag from the palette. Click it again to return to moving existing pieces. Right-click removes a piece. Set the turn, castling rights, en passant target square, halfmove clock and fullmove number. Use the square crossed by the pawn for en passant. Undo and redo work inside the editor. **Use position** creates a new study after validation.
- **Practice** starts from the current position or a new game, as either color. The engine uses one principal variation at full strength with a finite time per move. Unlimited mode switches to the configured seconds in practice. Pause the engine before navigating if desired. Use **Review in analysis** to see the evaluation again. Practice is untimed for the human.
- In Settings, choose a board palette, thread count, hash size and automatic analysis behavior. The default on the tested i7-13700KF is 16 threads and 512 MiB. [Tests with all 24 threads](benchmarks/v2.0/report.md#scheduling-follow-up) showed higher throughput and mixed move quality in Balanced. Lower the thread count if other demanding apps are running. Hover over elapsed time for nodes and tablebase hits.

The application is for learning, offline practice and post-game review. Use it only where outside assistance is permitted.

## Share a Chess.com window with Meridian

Use this for a computer opponent or a completed game. [Chess.com’s Fair Play rules](https://support.chess.com/en/articles/8568369-what-do-i-need-to-know-about-fair-play-on-chess-com) prohibit engine help during games against people, including Daily games. The app cannot tell which kind of game you are viewing.

1. Keep a complete, flat 2D board visible in its own browser window. Use contrasting pieces. Export any study you want to keep before replacing it.
2. In **Analysis**, select **Share window** → **Choose window**, then select the browser window. Meridian requests video only. Switching tabs inside a shared window can expose other content. Choose **Preview only** for a reference without tracking.
3. Check the outline. Use **Find board** or drag over the 64 squares if necessary. Leave **Bottom color** on **Auto**, **Match with** on **Auto match**, and **Analyze** on **Bottom player**. The labels show the detected color when a position matches.
4. Confirm that the listed moves and side are correct, then select **Follow moves**. Turn **Auto** on to get suggestions when the player at the bottom is to move. **White only**, **Black only** and **Both sides** override automatic color selection. A manual flip in Meridian only changes the local view.

| Match with | When to use it |
| --- | --- |
| Auto match | Try the current position, loaded line, recent moves or starting position first. If none gives a unique reading, review the detected pieces. |
| New game | Begin at the standard starting layout. This replaces the current study when you confirm. |
| Current position | Follow the active position or correct a nearby mismatch. |
| Read position | Start a study from the visible arrangement without importing any moves. Check the pieces, bottom color, turn and rights. |
| Study replay | Import the matching PGN. Navigate in the other window to move forward, backward or skip through positions on the loaded line. |

### Connecting during a game

If the preview shows **Detected position**, compare it with the original. A question mark flags a close or unusual match. Click a piece to change its type. The turn and en passant field can be inferred from a matching pair of last-move highlights. If there is no reliable highlight, select the turn. Meridian uses the piece layout and readable board coordinates to infer the bottom player. In a sparse endgame with hidden labels, you may need to select the bottom color.

Both sides’ possible castling rights are checked by default when their king and rooks are home. Clear rights that were lost earlier. A screenshot cannot reveal that history. The new study starts at move 1 with a zero halfmove clock. For accurate repetitions, clocks and original move numbers, use **Import** with PGN or FEN as appropriate. If the detection misses a square or color, try a closer crop or import the FEN.

**Follow moves** confirms the position. The previous study can be restored with **New game → Restore study from before board capture** when local storage is available. This saves one previous study. Export important games separately. Clearing the saved study in Settings also removes this backup.

### When the boards disagree

- **Waiting for drop** means Windows reports a held primary button or the image shows selection dots, a hover outline, a displaced piece or incomplete highlights. Meridian waits for release and checks the board again. A drag elsewhere on your PC can briefly hold tracking too. If you canceled the move, click outside the selection to clear it.
- **Checking move** means Meridian is comparing the layout with legal continuations. A quick bot reply can be applied together with your move. A mistaken recent move can be corrected by returning to an earlier position and adding a variation. Existing branches and notes stay available.
- **Retrying** means the image does not match. Meridian clears stale suggestions and keeps trying. Make the board fully visible. The tracker can find it again after a move or resize. Keep last-move highlighting on for better recovery.
- **Multiple matches** means the image could fit different legal histories. In a promotion, complete the promotion manually in Meridian, then resume. If recovery remains ambiguous, use the preview to import the matching FEN or PGN. Repeated positions in replay can also require selecting a turn in **Moves**.

The detector uses the checkerboard, piece colors, shape and last-move highlights. It can misread unusual styles, annotations, occlusion or perspective. Keep the board flat, visible and clear of arrows when connecting. The tracker will not create a new study automatically during a mismatch. Choose **Review shared position** and then **Match with → Read position** to reconnect if the history no longer fits.

**Pause** holds tracking until **Resume**. **Stop sharing** releases the stream. Switching to Practice or Board editor also ends sharing. Select the window again after restarting.

The video stays in the local preview. While tracking a changed layout, the Windows app checks whether the primary mouse button is held. Meridian records no cursor path or keystrokes, requests no audio, does not upload video and never plays browser moves. Matched moves become part of your locally saved study.

## Endings and local data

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

The [interface test](benchmarks/ui-tests.txt) runs in Edge with the real chess service, generated board video and simulated update events. It tests the settings, engine version, board tracking, drag and drop, practice, variations, special moves, validation, import and export. Run these commands from a built checkout.

```powershell
$folder = Get-Content .\.cache\logic-input.txt -Raw
$logic = Join-Path $PWD.Path ('.cache\' + $folder + '\logic')
& "$logic\tests\run.ps1"
python -m venv .qa
.\.qa\Scripts\python.exe -m pip install playwright==1.66.0
.\.qa\Scripts\python.exe -B -X utf8 tests\ui_flow.py .qa\screenshots $logic
```

The native check runs in an isolated WebView2 profile and discards one mouse-button sample. The following uses the current per-user installation. A successful check returns zero and writes a screenshot and text in the new temporary directory.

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
