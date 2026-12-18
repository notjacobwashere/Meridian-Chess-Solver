# Meridian Logic 2.2 compared with 2.1

**On a 96-request opening replay, 2.2 used 77.9% less service and engine CPU time and cut total waiting by 73.8%.** Prepared Stockfish analysis answered 68 requests. During fresh, fixed-budget search both versions returned identical complete reports on all 640 comparisons. Timed results varied by mode. These results apply to the tested positions and hardware. They do not demonstrate an Elo gain or an across-the-board improvement in raw search speed.

Both builds are local Meridian Chess Solver 1.4 packages. The control used Logic 2.1. Both used the same Stockfish 19 universal binary and NNUE evaluation on the i7-13700KF PC with 32 GB of memory and Windows 11. No GPU was used for chess search. [View results offline](results.html) · [Hardware](hardware.json) · [Reproduce and verify](reproduce.md) · [Audited data](summary.json)

## Where time went

Each version played through the same five sequences twice with reversed order, fresh profiles and an empty result cache per game. Four used Light. The Queen’s Gambit used Balanced. Both had 16 threads and 512 MiB of hash. The client checked three different legal suggestions and every continuation.

| Opening replay | Logic 2.1 | Logic 2.2 | Change |
| --- | ---: | ---: | ---: |
| Combined CPU through shutdown | 1,717.77 s | 379.36 s | −77.9% |
| Stockfish CPU | 1,713.55 s | 376.33 s | −78.0% |
| Logic controller CPU | 4.22 s | 3.03 s | −28.1% |
| Sum of response times | 123.96 s | 32.43 s | −73.8% |
| First answer, median including service startup | 1,590.25 ms | 233.11 ms | −85.3% |
| All answers, 95th percentile | 3,010.56 ms | 1,365.15 ms | −54.7% |

Windows adds CPU time across threads. These totals include background preparation, cache writes and shutdown. Response times include the service and board messages through the completed result. They exclude the desktop renderer and installation. CPU time is a measure of processing work. We did not measure watts or energy.

| Replayed line | Prepared in 2.2 | CPU in 2.1 | CPU in 2.2 | Change |
| --- | ---: | ---: | ---: | ---: |
| Italian Game | 20/22 | 210.08 s | 23.64 s | −88.7% |
| Queen’s Gambit | 18/20 | 922.23 s | 90.17 s | −90.2% |
| Sicilian | 22/22 | 237.19 s | 2.58 s | −98.9% |
| Early queen sortie | 6/18 | 194.83 s | 132.30 s | −32.1% |
| 1.a4 | 2/14 | 153.44 s | 130.67 s | −14.8% |

This sample favors common openings. Prepared results account for the largest savings. The rare 1.a4 line illustrates how savings shrink on leaving the book. A separate [repeat through the last answer](sessions.csv) measured 78.2% lower CPU time and 73.9% lower response time. The primary [full-lifetime trial](lifetime.csv) includes processing after the final answer. A prepared request took a median 1.52 ms from request to reply, excluding process launch and board loading.

### How Meridian decides to search

**Smart book** uses a read-only pack of 205 positions. Each was studied twice at build preparation, once with three candidates and once in Focus. The combined preparation budget was 8.82 billion nodes. No preparation runs on the user’s PC at installation. 195 positions passed the automatic filters. Their three-line depths ranged from 26 to 36 with a median of 31. The full history, turn, rights and position must agree. The Focus choice must be among the three moves and within 12 centipawns of first place in that ranking. A check, large disagreement, unknown line or invalid pack falls back to normal analysis.

Auto Light and Balanced can reuse this work. **Choose opening** lets the player select a prepared alternative. Additional library suggestions have no engine score. Manual calculation, Maximum, promotion comparison and practice skip the automatic book. A deeper matching saved result takes precedence in Smart book.

[Three paced runs per profile](handoff.csv) measured the first live Light request after ten prepared responses on the Italian line. With 1.35 seconds between moves, **Adaptive** started the engine near the end of coverage and took 703 ms. **Performance** requested readiness on the first prepared response and took 703 ms. **Efficient** waited until a live request and took 1352 ms. Adaptive is the default. A quick early deviation can still exceed the one-second Light target because the 700 ms engine budget excludes startup.

## Did skipping early searches cost move quality?

Two passes through the replay produced 136 book hits out of 192 decisions. We rechecked every changed choice, including 9 after ordinary search resumed. A new Stockfish search used five seconds and an empty hash per candidate. Scores are from the moving side. Positive values favor 2.2. Repeated observations of the same position and move pair share one comparison.

| Source | Changes | Better / tied / worse | Mean difference, cp | Range, cp |
| --- | ---: | ---: | ---: | ---: |
| Prepared answer in 2.2 | 44 | 20 / 1 / 23 | +1.48 | -8 to +11 |
| Fresh search in both | 9 | 5 / 1 / 3 | +3.11 | -3 to +16 |

[Prepared choices](book-grades.csv) · [Fresh choices after the opening](other-grades.csv). Across the 136 prepared answers, 0 trailed the 2.1 choice by at least 25 centipawns. A score from the same engine at greater effort is an estimate. It cannot prove which close opening move wins more games.

## Search quality with matched work

One thread, 64 MiB of hash and a fresh game per position isolated the search from clock and thread variability. Each side searched 100,000 nodes on 200 Arasan problems and 120 Strategic Test Suite (STS) positions in three-line mode and again in Focus. All 640 reports matched on the leading move, ranking, score, depth, bounds and continuations. Both reached full credit on 219/320 with three lines and 218/320 with Focus.

[Three lines in 2.1](fixed-21.csv) · [Three lines in 2.2](fixed-22.csv) · [Focus in 2.1](focus-21.csv) · [Focus in 2.2](focus-22.csv)

| Known result | Logic 2.1 | Logic 2.2 |
| --- | ---: | ---: |
| [Light](tactics-light.csv), [Balanced](tactics-balanced.csv) and [Maximum](tactics-maximum.csv) on the same 70 forced mates and defenses | 210/210 | 210/210 |
| [Five-piece endings with one outcome-preserving move](endgames.csv) | 24/24 | 24/24 |
| Promotion selection for [2.1](promotions-21.csv) and [2.2](promotions.csv), including captures and underpromotions | 16/16 | 16/16 |

The ending tests used additional local five-piece tables. The standalone app includes three- and four-piece tables. The larger packs are optional.

## Live search with identical clocks

Each pass used 60 Light, 18 Balanced and six Maximum positions, half Arasan and half STS. The second pass repeated the same positions with reversed service and search order. Both received full-strength three-line searches with a warm service. No prepared responses, saved answers or predictions counted here. Each position awards up to ten points, including partial credit in STS. Paired columns show **2.1 / 2.2**.

| Mode | Possible per pass | Pass 1 | Pass 2 | Same move across versions | Total reference loss, cp |
| --- | ---: | ---: | ---: | ---: | ---: |
| Light | 600 | 520 / 532 | 509 / 545 | 109/120 | 813 / 39 |
| Balanced | 180 | 159 / 158 | 156 / 150 | 32/36 | 33 / 14 |
| Maximum | 60 | 50 / 50 | 50 / 50 | 12/12 | 0 / 0 |

In total, 2.1 scored 1444/1680 and 2.2 scored 1485/1680. The larger Light sample contributed most to this total. Balanced scored lower in both passes. These repeated positions are correlated. Parallel search also varies between runs of the same version. The combined score is a regression check, with no inference of statistical superiority.

Every differing recommendation and the first sample per mode were checked again. The 21 reference checks used a fresh unrestricted search plus equal restricted clocks on distinct candidates, at 3, 9 or 20 seconds per root. Loss is the difference from the highest rescored candidate, capped at 1,000 centipawns per position. The [first pass](judged.csv) sums to 465 / 8 centipawns. The [second pass](judged-repeat.csv) sums to 381 / 45. The same tactical problem can contribute a large part of both totals. For example, on Arasan 174 the two Light runs chose the same distinct alternatives (2.1 chose `d6d5` and 2.2 chose `d6e6`). Lower is better. Equal moves outside the sample would contribute zero to the difference.

| Mode | Median first line, ms | Median completion, ms | Median depth | Median million nodes/s |
| --- | ---: | ---: | ---: | ---: |
| Light | 33.2 / 31.9 | 703.8 / 703.9 | 16.0 / 16.0 | 13.09 / 13.01 |
| Balanced | 30.3 / 31.8 | 3,003.2 / 3,003.0 | 21.0 / 20.0 | 12.36 / 12.21 |
| Maximum | 30.0 / 31.6 | 10,003.4 / 10,003.3 | 25.5 / 25.0 | 13.23 / 13.19 |

Unlimited searches were stopped after five seconds on two positions per pass. Median stop acknowledgment was 2.3 / 2.4 ms. These checks do not count toward the move score. [Timed pass 1](service.csv) · [Timed pass 2](service-repeat.csv)

## Desktop processing

### Drag reliability and HUD drawing

The overlay keeps the last confirmed advice while a piece is held. A neutral card replaces the arrow on release. Tracking waits for a newer frame and checks that the position has settled. A canceled drag restores the confirmed line. Pausing, a filtered turn, focus loss or an expired connection suppresses stale advice.

The new overlay draws a small card separately and updates the cropped arrow and target ring only when their geometry, visibility or opacity changes. Each row contains seven batches of 128 updates on a 704-pixel board per version. The test includes drawing and native bitmap conversion. It excludes the compositor, browser capture and window discovery.

| Change of move | Total CPU 2.1 | Total CPU 2.2 | Change | Median ms/update, 2.1 / 2.2 |
| --- | ---: | ---: | ---: | ---: |
| Every update | 1,937.50 ms | 421.88 ms | −78.2% | 2.255 / 0.549 |
| Every eighth update | 1,984.38 ms | 250.00 ms | −87.4% | 2.241 / 0.310 |
| One per 128 updates | 1,906.25 ms | 218.75 ms | −88.5% | 2.222 / 0.262 |

[Native drawing measurements](hud.csv). The Windows tests compare 48,384 combinations of squares, orientations and board sizes. They compare the cropped raster with the full board pixel for pixel on 24 examples.

### Tracking and recognition

For each state, three paired runs of five seconds used the same generated 960×640 stream in Edge. Each held-piece run retained HUD messages and ignored hover squares. The measurements isolate median renderer main-thread milliseconds per second. They include generation of the test stream. Each read count sums full board reads across the three runs. Small 64×64 change checks are recorded separately.

| State | Thread ms/s 2.1 | Thread ms/s 2.2 | Change | Full reads, 2.1 / 2.2 |
| --- | ---: | ---: | ---: | ---: |
| Stopped video updates | 5.38 | 4.07 | −24.3% | 34 / 21 |
| Static board at 10 fps | 18.81 | 16.35 | −13.1% | 136 / 30 |
| Piece held on a square | 20.64 | 9.89 | −52.1% | 138 / 0 |
| Tracking paused | 2.06 | 1.06 | −48.4% | 0 / 0 |

In the separate [image-reader test](vision.json), all 378 generated observations matched the prior full result, including selection and move markers. These compare the readers on identical images. They cannot establish detection accuracy on every board style. Each entry is a median across eleven batches in microseconds per frame.

| Workload | Logic 2.1 build | Logic 2.2 build | Change |
| --- | ---: | ---: | ---: |
| Identical images | 64.58 | 39.58 | −38.7% |
| Local changes and highlights | 69.84 | 50.00 | −28.4% |
| Unrelated images | 163.89 | 156.48 | −4.5% |

[Tracking results](tracking.csv). Tests used generated board videos and a controlled Windows target. No live Chess.com session was used. Unusual scaling, a genuinely frozen stream or a changed window title can require a fresh frame or reconnect.

### Predictions after a result

With prediction enabled and both sides selected, each build searched five unrelated choices twice at a one-second Maximum setting. We measured 1.35 seconds after each answer, excluding the foreground calculation. The control issued 10 predictions and Adaptive issued 0. Combined Logic and Stockfish CPU in these idle intervals was 148.41 s and 0.00 s respectively. Each build still predicted the forced move in both control runs. [Individual measurements](prediction.csv)

The workload intentionally never used any predicted move. When the prediction would have matched, a skipped forecast can delay the next answer. Performance retains eager prediction. Efficient skips it. A one-sided filter suppresses prediction of the other side.

## Automated checks

The real-engine suite ran 158 tests. All 158 passed with the expanded table set. The bundled-only run passed 156 and skipped the two tests that require five- and six-piece data. All 31 native HUD checks passed. The Edge suite used real generated video frames with controlled Windows button responses. One test froze on e3 during button release, resumed with e4 and verified that only e4 entered the game. A second path repeated the stall using video-frame callbacks without playback-quality counters.

## What shipped

- Retained full-strength Stockfish search, the existing time budgets and exact mate and table checks.
- Added prepared openings, deferred engine startup and selective prediction. No popular but unscored library move can substitute for a scored answer.
- Reduced work during stable video, long drags and score updates. Recognition checks resume on change and periodically during quiet video.
- Kept **Why**, **Compare** and **Review** user-initiated. An explicit comparison or review can consume additional CPU. The performance results exclude these optional tools.

Results are specific to this PC, these inputs and the tested mode mix. The app and Logic embed this report and the raw data so another build can be compared offline.
