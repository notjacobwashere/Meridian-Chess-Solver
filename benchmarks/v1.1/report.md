# Meridian v1.1 performance and correctness

Measured locally on 17 December 2026, Windows 11 Home x64, Intel Core i7-13700KF (16 cores, 24 logical processors), 32 GB DDR5 and RTX 4070 Ti SUPER. The earlier [CPU and GPU measurements](../../BENCHMARKS.md) explain the choice of Stockfish over Leela on this PC.

**The main gain is faster feedback.** The same Stockfish 19 C++ executable runs full-strength NNUE in both versions. On this machine it selects x86-64-avxvnni. The optimized work includes handling engine output, maintaining studies, matching a shared position and initializing the engine. There is no measured Elo gain or guarantee of finding the best move within a finite time.

## Checking the move choice

All **320 of 320** first moves, three-line rankings and full recommendation digests agreed. Both versions matched the same 125 of 200 Arasan references and gave the top-scored move in 96 of 120 positional cases, scoring 1,079 of 1,200 points. The positional sample follows the thread trials in the shuffled order. The fixed work budget is deliberately small. A match between builds does not prove that move is optimal.

The test gives each build its own embedded interpreter and worker, one engine thread, 64 MiB hash, a fresh game for every position, three variations and the same 100,000-node UCI limit. The workers use the same Stockfish file (SHA-256 `45bc8e4969147db9c2eb533810637994619bff0eacc81ccfd9854394901bcbd0`). Only the test harness substitutes the fixed limit and game identifier. Each row includes a digest of the detailed recommendations including move sequence, SAN, depth, score and any bounds. This checks for changes in the integration under controlled work. In regular timed searches, parallel scheduling can lead to different answers even on the same build.

[Original results](fixed-v.csv) · [Updated results](fixed-logic.csv)

## Time to feedback

These are medians in milliseconds. A warm search starts after the engine signals readiness. The first update contains a complete set of candidates. The measurements exclude WebView2 painting.

| Operation | v1.0 | v1.1 | Sample per version |
| --- | ---: | ---: | --- |
| First update, Light | 39.86 | 28.55 | 32 jobs |
| Complete Light job | 703.34 | 702.37 | 32 jobs |
| Stop an unlimited search | 2.21 | 1.54 | 24 stops |
| Append a move and return the study | 3.842 | 1.761 | 120 moves |
| Navigate to a different ply | 0.271 | 0.123 | 720 changes |
| Apply a 30-ply line | 16.636 | 2.252 | 12 applications |
| Report a short mate in timed Focus | 14.28 | 2.38 | 4 positions |

The two 16-position runs used opposite version orders. Median final depth was 20 for both builds. The 95th percentile of the first update was 48.92 ms before and 36.95 ms afterward. Median reported nodes per second were 12.81 and 12.86 million. That difference is small compared with run-to-run variability. Controller CPU time is quantized by Windows and is too coarse for per-job claims. These timing samples were collected before the final change to initialization order, with the worker ready before the clock started.

- [v1.0 first](ab-v.json) and [v1.1 second](ab-logic.json), then [v1.1 first](ba-logic.json) and [v1.0 second](ba-v.json). Each row lists first update ms, finish ms, controller CPU ms, depth and nodes per second. The stop array is in ms.
- [Study before](study-v.json) and [after](study-logic.json). All 852 serialized states gave the same cumulative SHA-256. The new cursor keeps move history, including repetition and alternative branches.
- [Forced moves before](forced-v.json) and [after](forced-logic.json). The four selected mates are a small check of the proof mechanism. The only legal practice reply in the fifth position took 15.77 ms before and 0.10 ms after. Timed single-line searches can stop on a fully verified shortest mate in one or two. Every defense must be accounted for, including drawing claims. An incomplete proof leaves the usual search running. Three-line and unlimited searches retain their budgets.
- [Identical stream replay](replay-final.json). Across 31 paired replays of 252 reports from six positions, median time to process the stream and format final lines went from 21.33 ms with the standard library parser to 4.313 ms with deferred parsing. Scores, bounds, statistics and every displayed move were compared against the standard parser. This isolates report processing and excludes engine time. The library parser remains the fallback on one fresh retry.

## End-to-end worker timings

| Mode | Searches | Reference hits | Median first result | Median elapsed | 95th percentile elapsed | Median depth |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Light | 40 | 37 | 31 ms | 702 ms | 704 ms | 15.5 |
| Balanced | 10 | 9 | 29 ms | 3003 ms | — | 19.5 |
| Maximum, 10 s | 5 | 4 | 29 ms | 10003 ms | — | 22 |
| Unlimited, manual stop | 1 | 1 | 33 ms | 13476 ms | — | 22 |

The [worker sample](official-worker.csv) includes formatting and a JSON round trip. It starts with a running engine, retains the transposition table and uses every fifth, twentieth and fortieth Arasan entry, respectively, starting at entry 1. The sets overlap. The small sizes and different positions make these unsuitable for comparing playing strength between modes. The unlimited case was stopped at the first update after 12 seconds. Elapsed time there includes the wait for that update.

## Desktop startup

The first Stockfish reset clears the transposition table and reopens configured Syzygy data. Doing that reset on the initial small engine configuration and then setting the full resources once cut [median engine readiness](warmup.csv) from **936.3 ms to 645.3 ms** in eight alternating pairs. Both variants had identical thread, memory, strength and tablebase settings at the start of the test search. See `src/engine.cpp` in the bundled Stockfish source and `tools/warmup_bench.py` in Logic.

| Initialization | Board message | First result | Light complete |
| --- | ---: | ---: | ---: |
| Before reset change, sequential | 551.5 ms | 1179.5 ms | 1848 ms |
| Before reset change, overlapping | 328.5 ms | 950 ms | 1624 ms |
| Final, sequential | 545 ms | 1050.5 ms | 1726 ms |
| Final, overlapping | 333.5 ms | 849 ms | 1520 ms |

[Initial startup order test](startup-initial.csv) · [Final startup order test](startup.csv). All times in the table are medians. Compare the two orders within each build. The builds were tested at different times.

The native test alternates the initialization order six times per variant in the same desktop binary. Each run uses a new WebView2 profile and the sample game with Light analysis. The clock starts in the host constructor. It ends at each message handoff to WebView2. These times exclude the installer, launcher and final rendering. A fresh profile is different from a cold system boot. The isolated UCI test starts at engine process creation, sets all production options, waits for readiness and also checks a three-line depth-three search. The optional five-piece expansion was present.

## Processor and memory

At 700 ms, 22 threads increased aggregate throughput about 14%. Its positional score lead was 54 points in the first run and one in the fresh second set. At 3 seconds the 16-thread configuration had slightly more accepted moves. At 6 seconds the two thread counts tied on the small sample. The 1,024 MiB trial gained one tactical hit and lost one top positional move. The default remains **16 threads and 512 MiB**. The option to tune both remains in Settings.

| Engine budget | Threads | Hash MiB | Tactical hits | Top positional hits | STS points | Mean depth | Million nodes/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 700 ms | 16 | 512 | 210/240 | 236/300 | 2651/3000 | 16.86 | 14.53 |
| 700 ms | 22 | 512 | 209/240 | 242/300 | 2706/3000 | 16.41 | 16.57 |
| 3000 ms | 16 | 512 | 22/24 | 24/30 | 266/300 | 21.72 | 14.16 |
| 3000 ms | 22 | 512 | 21/24 | 23/30 | 258/300 | 20.80 | 15.71 |
| 6000 ms | 16 | 512 | 8/9 | 10/15 | 115/150 | 24.08 | 13.52 |
| 6000 ms | 22 | 512 | 8/9 | 10/15 | 115/150 | 23.46 | 15.31 |
| 6000 ms | 16 | 1024 | 9/9 | 9/15 | 105/150 | 24.17 | 13.85 |

Each trial runs one search at a time with three lines and bundled tables. The starting configuration rotates per position. A fresh game resets search state before each trial, adding setup overhead to `wall_ms`. Throughput is total nodes divided by total engine-reported search time. The 700 ms runs repeat the same 120 tactical positions in reversed configuration order and use separate sets of 150 positional cases. The longer runs reuse subsets of those tactics with new positional cases. They are exploratory measurements. The 240 tactical observations represent 120 distinct puzzles.

[Light A](thread-comparison.csv) · [Light B](thread-confirm.csv) · [Balanced](balanced-threads.csv) · [Six-second Maximum](maximum-resources.csv)

## Spending the search time

Timed comparisons used 16 threads, 512 MiB hash and 700 ms of engine time. The split strategies first considered three alternatives and then let a single-line search consider all legal first moves with the remaining time. The second stage retained the first stage’s hash. Trials rotate settings per position and use a fresh game for each strategy.

| Strategy | Arasan hits | STS top moves | STS points |
| --- | ---: | ---: | ---: |
| Three lines throughout | 74/80 | 94/120 | 1081/1200 |
| Three lines for 15%, then one | 69/80 | Untested | Untested |
| Three lines for 45%, then one | 71/80 | 94/120 | 1074/1200 |
| One line throughout | 68/80 | 94/120 | 1071/1200 |

There was no consistent evidence to switch strategies. The default keeps three lines, with one line available in Focus and Practice. The [tactical CSV](time-allocation.csv) predates the extra points and thread columns in the [positional CSV](strategic-alloc.csv). Background load can vary. Small differences are inconclusive.

## Tracking and automatic correction

Both versions were tested against the same generated legal histories with and without last-move highlights. Across 34,289 matching attempts there were zero incorrect commits in these fixtures and the exact and ambiguous counts matched v1.0. With highlights the wrong-hover-then-reply case matched 2,195 of 2,201 examples. Six were ambiguous. Without highlights, 5,325 of 8,208 were unique and 2,883 were ambiguous. The tracker waits when it cannot distinguish possible histories.

| Median matcher time with highlights | v1.0 | v1.1 |
| --- | ---: | ---: |
| One move | 0.846 ms | 0.189 ms |
| Two moves | 0.665 ms | 0.177 ms |
| Correct a mistaken destination and reply | 0.769 ms | 0.202 ms |

[Highlighted](tracking.json) · [Unhighlighted](tracking-no-highlights.json) · [Earlier highlighted](../tracking.json) · [Earlier unhighlighted](../tracking-no-highlights.json). These are the legal matching times after reading the image. They exclude frame capture, stability checks, mouse release and painting. The separate Edge workflow tests use generated board video. They cannot guarantee detection in a particular live window, theme or zoom setting.

## Reproduction

Use the bundled Windows interpreter with the corresponding source in each build. `tools` here refers to the Logic folder. Set `MERIDIAN_TABLES` to the optional five-piece directory for worker checks. The resource and allocation scripts explicitly set the bundled table path. Run one timing experiment at a time. Use new paths for outputs.

- Put the [Arasan 2026 EPD](https://www.arasanchess.org/testsuite.shtml) in `C:\bench\arasan.epd`. The script expects SHA-256 `a339ee7bb307ce6591d251e7a04dd7a8d88c0638cd0f42182f2a861eb7940bea`. The reference accepts the listed best moves, or any legal move outside the avoid list. The tactics are shuffled with seed 5411607 for allocation and thread tests.
- Use `STS1-STS15_LAN_v3.epd` from [STS Rating](https://github.com/fsmosca/STS-Rating) as `C:\bench\sts.epd`. The script checks the line-normalized Git blob `f5c625dbc6c2e48af9ef8f06876134d999553432`, shuffles each of 15 themes with seed 123016 and interleaves the themes. Full credit means 10 points. The weighted results use the EPD scores. Alternate moves outside either suite’s keys can also be sound.

```powershell
$python = '.\runtime\python.exe'
$cache = 'C:\bench'
$sts = "$cache\sts.epd"
$env:MERIDIAN_TABLES = "$env:LOCALAPPDATA\MeridianChess\Tables"
& $python -B tools\speed.py speed.json
& $python -B tools\app_bench.py $cache worker.csv
& $python -B tools\replay_bench.py replay.json
& $python -B tools\study_bench.py study.json
& $python -B tools\forced_bench.py forced.json
& $python -B tools\warmup_bench.py warmup.csv --pairs 8
& $python -B tools\tracker_bench.py tracking.json
& $python -B tools\tracker_bench.py tracking-no-highlights.json --no-highlights
& $python -B tools\search_trials.py $cache a.csv
& $python -B tools\search_trials.py $cache b.csv --sts $sts --count 120 --arms 100 45 0
& $python -B tools\thread_trials.py $cache $sts light.csv
& $python -B tools\thread_trials.py $cache $sts confirm.csv --reverse --start 270
& $python -B tools\thread_trials.py $cache $sts balanced.csv --ms 3000 --tactics 24 --positions 30 --start 420
& $python -B tools\thread_trials.py $cache $sts max.csv --ms 6000 --tactics 9 --positions 15 --start 450 --reverse --resources 16/512 22/512 16/1024
$old = 'C:\bench\v1.0\logic\runtime\python.exe'
& $old -B tools\equivalence.py $cache $sts before.csv
& $python -B tools\equivalence.py $cache $sts after.csv --against before.csv
```

For the v1.0 study and forced-move timings, run the v1.1 benchmark scripts using the older interpreter as in the last two commands. For the native trial, in the Solver folder run `.\tests\Startup.ps1 -HostExe '.\Meridian Chess Solver.exe' -Results C:\bench\starts -Pairs 6` in the extracted files directory that also contains `logic`. Select the host inside the installed version folder. The outer executable is a launcher.

[Automated chess and integration checks](logic-final.txt) · [Original measurements and controls](../../BENCHMARKS.md)

