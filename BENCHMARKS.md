# Meridian Chess Solver measurements

## Meridian Logic 2.3 in Solver 1.5

[Explore the results](benchmarks/v2.3/results.html) · [Replay Bxh7+](benchmarks/v2.3/results.html#bishop) · [Findings and limitations](benchmarks/v2.3/report.md) · [Reproduce](benchmarks/v2.3/reproduce.md)

The final 100 Light and 50 Balanced middlegame pairs took 12.8% and 19.0% less time on average, with 57.1% and 60.1% less service and engine CPU time. The final build matched one fewer published answer in Light and two fewer in Balanced. All 34 early results chose the same first move as Logic 2.2. The targeted bishop sacrifice succeeded on 8 of 8 attempts after the fix and 3 of 8 before it. The original 1,000-position Light run predates that fix. No Elo increase or exact equality of playing strength has been established.

## Meridian Logic 2.2 in Solver 1.4

[View results offline](benchmarks/v2.2/results.html) · [Comparison with v2.1](benchmarks/v2.2/report.md) · [Reproduce the trials](benchmarks/v2.2/reproduce.md) · [Raw measurements and summaries](benchmarks/v2.2/summary.json)

On a 96-request replay of five openings, the combined Logic and engine CPU time fell 77.9% and total waiting fell 73.8%. Smart book answered 68 requests. Exact savings depend on the lines studied. The report separates prepared opening responses, engine initialization, fresh search quality and overlay rendering. The fixed-work replay covers 320 positions in both Focus and three-line mode. Scores, candidate rankings and continuations matched on all 640 pairs. Opening and screen results apply to the tested workloads.

## Meridian Logic 2.1 in Solver 1.4

[Paired comparison with v2.0](benchmarks/v2.1/report.md) · [Reproduction](benchmarks/v2.1/reproduce.md) · [Machine-readable results](benchmarks/v2.1/summary.json)

Both versions produced identical rankings, scores and continuations in 640 fixed-work comparisons. All 210 timed tactical decisions and all 24 unique endgame decisions were correct on each version. Median mate-in-three response time across the three clocks went from 7.38 to 5.46 ms. The four-piece adviser returned the intended promotion in all 16 constructed tests. The first exact reply and the final comparison are timed separately.

The ordinary three-line engine still spends its configured time. See the timed trials for variability, tradeoffs and cases in which the old version did better.

## Meridian Logic 2.0 in Solver 1.3

[Comparison with Logic 1.1.1](benchmarks/v2.0/report.md) · [Trial plan](benchmarks/v2.0/plan.md) · [Reproduction](benchmarks/v2.0/reproduce.md) · [Results in JSON](benchmarks/v2.0/summary.json)

**What changed in 2.0** · Both versions returned identical rankings, scores and continuations in all 640 fixed-budget comparisons across 320 positions. The same 70 tactical answers matched at all three clocks. Median times below measure the service on the test PC.

| Workload | Logic 1.1.1 | Logic 2.0 |
| --- | ---: | ---: |
| Reopen a study, service ready, 18 positions | 705 ms | 4.6 ms |
| Return a mate in three in Maximum Focus, 19 positions | 40.5 ms | 9.2 ms |
| Play the unique quiet move in a six-piece ending, 80 positions with the same tables | 705 ms | 3.6 ms |
| Fresh Light result including service startup, 9 launches | 1.97 s | 1.90 s |

The mate and endgame samples specifically test provable decisions. Other positions still receive the full search budget. These measurements establish faster responses in the listed tasks. Playing strength requires a different test. [All 120 checks](benchmarks/v2.0/chess-tests.txt) · [Desktop workflows](benchmarks/v2.0/ui-tests.txt)

The following sections describe earlier releases.

## Local v1.1

[Full report, raw measurements and commands](benchmarks/v1.1/report.md) · [Chess and engine tests](benchmarks/v1.1/logic-final.txt) · [Desktop workflows](benchmarks/ui-tests.txt) · [Installer](benchmarks/updater-tests.txt)

On this machine the median time to the first analysis update in a warm Light search went from 39.86 to 28.55 ms. The median time for a 30-ply study continuation went from 16.64 to 2.25 ms. These measurements cover application work. The normal analysis budgets and the Stockfish 19 neural evaluation are unchanged. With identical fixed work, the two builds returned the same top move, ranking, score and continuation on all 320 test positions.

## Original v1.0 measurements

17 December 2026 · Windows 11 Home x64 · Intel Core i7-13700KF (16 cores, 24 logical processors) · 32 GB RAM · NVIDIA GeForce RTX 4070 Ti SUPER (16,376 MiB reported), driver 610.88.

## Release verification

All [51 tests](benchmarks/tests.txt) passed with the optional five-piece expansion, including the stand-alone service protocol and real Stockfish tests. The compact download skips the five-piece test. The legal matcher and engine measurements below were collected during development on the same PC with the same search implementation. Timing will vary. New packaging and version labels do not imply a change in playing strength.

The [installer and updater tests](benchmarks/v1.0-updater-tests.txt) cover signature checks, offline launch, independent version labels, cancellation, failed downloads, local repair and rollback. The [Edge interface tests](benchmarks/v1.0-ui-tests.txt) use a real engine and generated board video. No tests use the contents of a personal game window.

## Recovering a tracked position

The following runs tested the legal matcher with exact square colors, randomly flipped orientation and known move histories. Each case was scored against the entire move sequence and orientation. **Ambiguous** means Meridian declined to commit. The two runs use different seeds and game lengths.

| Inputs | Single move correct | Two moves correct | Wrong destination then reply corrected | Ambiguous | Wrong commits |
| --- | ---: | ---: | ---: | ---: | ---: |
| [With last-move highlights](benchmarks/tracking.json) | 2,544 / 2,551 | 2,512 / 2,519 | 2,195 / 2,201 | 20 | 0 |
| [Without highlights](benchmarks/tracking-no-highlights.json) | 9,058 / 9,453 | 8,952 / 9,357 | 5,325 / 8,208 | 3,683 | 0 |

These counts describe synthetic legal histories. They exclude screen capture, image recognition, animations and network delays. Identical square colors can correspond to different positions. Leave last-move highlighting enabled when possible. To reproduce these runs from the embedded `files/logic` directory, use the bundled interpreter.

```powershell
.\runtime\python.exe -B tools\tracker_bench.py
.\runtime\python.exe -B tools\tracker_bench.py --no-highlights
```

The [image comparison](benchmarks/window-detection.csv) includes a development set of 11 complete two-dimensional boards and two unsuitable views at three scales. The detector matched the 33 complete square-color layouts and rejected the six unsuitable views. These still images cannot establish accuracy on unseen themes or live animations.

## Standalone engines

The answers below are counts of accepted first moves on [Arasan Testsuite 2026](https://arasanchess.org/testsuite.shtml). The suite has 196 best-move entries and four avoid-move entries. For an avoid-move entry any legal move outside the avoid list is accepted. Alternate moves can be sound even when absent from the key.

| UCI limit | Positions | Stockfish 19, CPU | Lc0 BT4, GPU | Lc0 BT4, full budget |
|---|---:|---:|---:|---:|
| 700 ms | 200 | 170 (85%) | 138 (69%) | 146 (73%) |
| 3 s | 50 | 50 (100%) | 42 (84%) | 42 (84%) |
| 10 s | 20 | 19 (95%) | 17 (85%) | 17 (85%) |

| UCI limit | Mean CPU search | Mean GPU search | Mean full-budget GPU search | Median CPU / full-budget GPU wall time |
|---|---:|---:|---:|---:|
| 700 ms | 701 ms | 454 ms | 706 ms | 744 / 736 ms |
| 3 s | 3,001 ms | 1,558 ms | 3,007 ms | 3,046 / 3,049 ms |
| 10 s | 10,002 ms | 4,812 ms | 10,007 ms | 10,045 / 10,049 ms |

The engines received identical FENs and UCI movetime limits, MultiPV 3 and no tablebase or opening book. Stockfish used 16 threads with 512 MiB hash. Leela 0.32.1 used the official Windows CUDA 12 build, cuda-fp16 backend, BT4-it332 network and automatic CPU helper count. MoveOverheadMs was set to zero. Both were warmed up. The first comparison alternated order and requested a fresh game for every case. Leela's smart pruning frequently returned early. The second GPU pass set SmartPruningFactor to zero and used the same position order. Times include the small overshoot inherent in checking a search clock. Wall time includes UCI handling and new-game preparation.

The 700 ms set used all 200 entries. Three seconds used entries 1, 5, 9, …, 197. Ten seconds used entries 1, 11, 21, …, 191. Both longer sets are subsamples. Do not compare percentages across different sets to infer how accuracy scales with time. In the 700 ms control comparison the two engines agreed on 148 moves. Stockfish alone matched the answer on 35 entries and Leela alone on 11. At 10 seconds the corresponding counts were 16 agreements, three CPU-only hits and one GPU-only hit. The Smyslov study at index 41 illustrates the limits of a timed search. Stockfish found f6 at 3 seconds and preferred c7 in the independent 10-second run. Leela found f6 in both.

## Concurrent CPU and GPU

Running both engines at once with the same three-second budget on the same 50 positions yielded 49 CPU hits and 40 GPU hits. They agreed on 39 moves. A policy that only answered on agreement would leave 11 cases unresolved. Choosing Stockfish on every disagreement would get 49. Choosing Leela would get 40. Median Stockfish throughput was 4.53 million nodes/s concurrent and 4.75 million solo. This experiment tests simultaneous independent analysis. It does not establish the behavior of a jointly trained evaluator or rule out other hybrid designs.

Neither reported node counts nor depths are comparable across the two search algorithms. The application uses CPU evaluation. The GPU remains available for other work.

[CPU and GPU trials](benchmarks/native.csv) · [Full-budget GPU trial](benchmarks/fixed.csv)

## CPU settings

The [paired worker test](benchmarks/thread-pairs.csv) ran the ranking fix before the final display timer change. It compared two warm processes with independent 512 MiB hashes, local Syzygy files, three lines and identical position order. Only one process searched at a time. The first process alternated on successive positions. Each retained its own search history. Each row below uses the same Arasan indices as the earlier worker test. Times include formatting the final response and a JSON round trip. Each returned line was replayed to verify its legality.

| Mode | Threads | Reference hits | Median depth | Median nodes/s | Median total | Slowest total |
|---|---:|---:|---:|---:|---:|---:|
| Light | 16 | 34/40 | 16 | 14.53 M | 703.42 ms | 766.61 ms |
| Light | 22 | 36/40 | 16 | 17.97 M | 703.58 ms | 805.83 ms |
| Balanced | 16 | 9/10 | 19.5 | 14.76 M | 3.004 s | 3.006 s |
| Balanced | 22 | 9/10 | 20 | 18.39 M | 3.004 s | 3.006 s |
| Maximum, 10 s | 16 | 4/5 | 23 | 14.49 M | 10.005 s | 10.005 s |
| Maximum, 10 s | 22 | 4/5 | 22 | 17.58 M | 10.005 s | 10.005 s |

The extra threads increased median throughput by 21–25% for these trials. Both settings missed the study at index 41 in Maximum. The small samples and varying search depths do not establish a consistent accuracy advantage. The default remains 16 threads to leave room for other applications. Choose 22 in Settings for more throughput on a dedicated session. The two processes were never used together to choose a move.

## Endgames

The embedded service probes Syzygy WDL and DTZ tables. WDL is the outcome for the side to move with a reset clock. DTZ is the distance to a zeroing move or mate under the table convention. Castling rights, the actual 50-move clock and previous repetitions can affect what a player may claim. Stockfish receives both the built-in tables and any optional user-installed expansion.

## Reproduction

The release includes the benchmark scripts, pinned dependency references and full reproduction instructions in `files/logic`. The desktop project’s [rebuild guide](README.md#build-and-verify) explains how to extract the exact signed dependency. See [installation and integration testing](GUIDE.md#verification) for measuring the app itself.
