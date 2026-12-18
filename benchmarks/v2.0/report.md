# Meridian Logic 2.0 compared with 1.1.1

Measured on Windows 11 x64 with an Intel Core i7-13700KF, 32 GB of DDR5 and an RTX 4070 Ti SUPER. The control is the signed Logic 1.1.1 package from Solver 1.2. The candidate ships locally in Solver 1.3. Both use the same Stockfish 19 executable and its full-strength NNUE evaluation.

[Trial plan](plan.md) · [Reproduction and data sources](reproduce.md) · [Machine-readable results](summary.json)

**The clearest speedups came from reusing verified work and recognizing solved positions.** With the service ready, opening 18 saved studies again took a median of 4.57 ms in 2.0, down from 704.54 ms in 1.1.1. In 80 selected six-piece rook endings with a unique quiet move, both versions kept the correct outcome in every case. With the same tables, the median Practice response fell from 705 ms to 3.56 ms. New, unsolved positions still receive their full search time.

**The 640 fixed-work reports were identical.** On 84 fresh timed pairs, each version matched 38 of 42 tactical keys. Logic 2.0 matched 31 of 42 strategic keys and Logic 1.1.1 matched 32. The difference came from Light. Parallel timed searches can vary, and the final sample is too small to establish a change in playing strength. We kept the full-strength CPU search and automatic thread scheduling, including on this PC with a dedicated GPU.

## Identical calculation budgets

At 100,000 nodes per position, every first move, ranking and complete recommendation digest matched. This covers 320 positions in Focus and the same 320 with three candidate lines. The two builds received fresh engine state, one thread, a 64 MiB hash and identical table coverage. Each digest includes the evaluation, bound, depth, SAN and continuation. Focus used the fixed node limit in place of a timer so there was no early stop on a proven mate.

| Search | Tactical hits | Strategic hits | Identical reports |
| --- | ---: | ---: | ---: |
| Three lines | 125/200 | 96/120 | 320/320 |
| Focus | 125/200 | 92/120 | 320/320 |

[Three-line control](fixed-old.csv) · [Three-line candidate](fixed-new.csv) · [Focus control](focus-old.csv) · [Focus candidate](focus-new.csv)

## Real service, timed searches

Each version ran in a separate warm process. Both received the same positions through the private JSON pipe in alternating order. Default settings used 16 threads, 512 MiB hash, three lines and the same three- through five-piece tables. These are fresh calculations with no saved answers or predictions. Both processes kept their own normal search history between positions. Every final variation was replayed and checked for legality. The Light, Balanced and Maximum clocks were 0.7, 3 and 10 seconds. Maximum can also use other clocks. Some positions recur at a different time control.

Tactical hits use the accepted Arasan moves. Strategic hits are the top 10-point STS moves. STS also awards partial credit. An alternative can be good despite missing the suite key. Gains and losses count matched positions that changed full-credit status compared with the control.

| Mode | Logic | Tactical hits | Strategic hits | STS points | Gained / lost | Mean depth | Million nodes/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Light | 1.1.1 | 28/30 | 23/30 | 256 | 0 / 0 | 16.9 | 13.85 |
| Light | 2.0 | 28/30 | 22/30 | 246 | 0 / 1 | 16.78 | 13.78 |
| Balanced | 1.1.1 | 8/9 | 7/9 | 78 | 0 / 0 | 20.06 | 10.16 |
| Balanced | 2.0 | 8/9 | 7/9 | 80 | 1 / 1 | 18.94 | 10.17 |
| Maximum | 1.1.1 | 2/3 | 2/3 | 25 | 0 / 0 | 27.83 | 11.20 |
| Maximum | 2.0 | 2/3 | 2/3 | 25 | 0 / 0 | 27.83 | 11.42 |

All following times are milliseconds measured at the service boundary. First measures the first displayed candidate list. Correct measures the first time a top-scored answer appeared among positions that reached one. The next column gives that denominator. Stable measures when the final first move last took the lead. Final includes the full requested engine time. The UI adds its own rendering work.

| Mode | Logic | First median | Correct median | Ever correct | Stable median | Mean changes | Final median | Final p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Light | 1.1.1 | 29.82 | 34.15 | 53/60 | 39.4 | 0.9 | 702.825 | 703.88 |
| Light | 2.0 | 31.7 | 32.91 | 52/60 | 37.5 | 0.77 | 702.555 | 706.49 |
| Balanced | 1.1.1 | 29.82 | 31.74 | 16/18 | 34.6 | 0.72 | 3004.26 | 3007.76 |
| Balanced | 2.0 | 35.83 | 40.71 | 17/18 | 39.4 | 1.06 | 3004.13 | 3010.19 |
| Maximum | 1.1.1 | 34.06 | 37.07 | 5/6 | 37.7 | 1.5 | 10004.16 | 10004.93 |
| Maximum | 2.0 | 30.58 | 131.76 | 5/6 | 83.0 | 1.0 | 10004.475 | 10007.64 |

For Light, 60/60 with 1.1.1 and 60/60 with 2.0 finished in under one second. For Balanced, 18/18 with 1.1.1 and 18/18 with 2.0 finished in the two- to five-second target. Two further positions per version ran without a time limit and received a stop request after five seconds. [All 172 service trials](service.csv)

## Cost of different recommendations

A separate Stockfish process searched every fifth case in each timed sample, starting with the first. These 18 paired comparisons used 3, 9 or 20 seconds respectively. The Maximum subsample has just two cases. Whenever its first choice or either version’s recommendation differed, it searched each distinct candidate by itself at the same higher time limit with a fresh hash. The loss is the gap to the best score in that set from the mover’s perspective. Mate values use a 32,000-centipawn scale and losses are capped at 1,000 per move. The estimate covers only these candidates and can miss better moves. It shares Stockfish’s evaluation biases. Lower is better.

| Mode | Pairs | Same move | 1.1.1 loss (cp) | 2.0 loss (cp) | Change (cp) | 95% interval | Better / worse |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Light | 12 | 12 | 0.0 | 0.0 | 0 | 0 to 0 | 0 / 0 |
| Balanced | 4 | 4 | 0.0 | 0.0 | 0 | 0 to 0 | 0 / 0 |
| Maximum | 2 | 2 | 0.0 | 0.0 | 0 | 0 to 0 | 0 / 0 |
| All | 18 | 18 | 0.0 | 0.0 | 0 | 0 to 0 | 0 / 0 |

The paired interval resamples these position rows 5,000 times. Variability from repeated parallel searches, shared positions across clocks and different hardware is outside its scope. [All scores and depths](adjudicated.csv)

### Every changed first move

The scheduled 18 pairs all had matching first moves. In a separate follow-up, the reference engine checked every differing recommendation, using exactly the same scoring procedure. The two versions agreed on 80 of 84 finite pairs. Of the other 4, 2.0 scored better on 2, worse on 2 and equally on 0.

| Clock | Suite index | 1.1.1 move | 2.0 move | 1.1.1 loss (cp) | 2.0 loss (cp) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Light | STS 1401 | d4d2 | a2a3 | 0 | 25 |
| Light | STS 618 | d2e4 | d2f3 | 7 | 0 |
| Balanced | STS 900 | c2c4 | b3b4 | 0 | 4 |
| Balanced | STS 608 | d4g7 | d2f2 | 33 | 0 |

Across all 84 pairs the mean change in loss was -0.131 centipawns per position for 2.0. Identical choices have zero difference by definition, even when both are suboptimal. This describes one run with very few disagreements. A repeat of the same search can yield different evaluations.

## Verified decisions and exact endgames

Both services used the same [70 fixed tactical cases](tactics.csv) at each budget. Mates were tested in Focus. The defensive positions were tested in Practice. The latter have more than one legal move and exactly one that avoids immediate mate. The timing includes verification. Early completion requires an actual proof. Three-line and unlimited searches stay active after finding a mate.

| Clock | Positions | Reference hits 1.1.1 → 2.0 | Proofs or decisions 1.1.1 → 2.0 | Median ms 1.1.1 | Median ms 2.0 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Light | Mate in one (12) | 12 → 12 | 12 → 12 | 2.26 | 2.285 |
| Light | Mate in two (12) | 12 → 12 | 12 → 12 | 3.89 | 3.425 |
| Light | Mate in three (19) | 19 → 19 | 0 → 19 | 38.77 | 8.34 |
| Light | Check evasion (27) | 27 → 27 | 0 → 27 | 701.74 | 0.41 |
| Balanced | Mate in one (12) | 12 → 12 | 12 → 12 | 2.63 | 2.34 |
| Balanced | Mate in two (12) | 12 → 12 | 12 → 12 | 3.855 | 3.5 |
| Balanced | Mate in three (19) | 19 → 19 | 0 → 19 | 44.3 | 9.39 |
| Balanced | Check evasion (27) | 27 → 27 | 0 → 27 | 3002.74 | 0.49 |
| Maximum | Mate in one (12) | 12 → 12 | 12 → 12 | 2.235 | 2.33 |
| Maximum | Mate in two (12) | 12 → 12 | 12 → 12 | 4.005 | 3.52 |
| Maximum | Mate in three (19) | 19 → 19 | 0 → 19 | 40.48 | 9.16 |
| Maximum | Check evasion (27) | 27 → 27 | 0 → 27 | 10002.36 | 0.48 |

The final-ply filter considered 104,027 out of 1,665,740 legal moves across 55,444 positions from seeded games. Each check found by full enumeration remained eligible. The proof timing comparison repeated each mate-in-two and mate-in-three fixture nine times with the full generator and the filtered generator. The median mate-in-three verification time went from 15.947 ms to 5.348 ms. [Proof trials](proof-comparison.csv) · [Light](tactics-light.csv) · [Balanced](tactics-balanced.csv) · [Maximum](tactics-maximum.csv)

The six-piece study uses ten seeded legal positions for each of ten material combinations. It separates the effect of data coverage from the code change. A follow-up study requires a single quiet move, neither a capture nor a check, to hold a draw or win in 80 six-piece rook endings. The additional five-piece sample selects 80 positions with exactly one move preserving a win or draw. All decisions are Light Practice. The reference accepts all moves preserving the tablebase outcome. The sample starts at a reset halfmove clock and excludes ambiguous distance-to-zeroing cases.

| Cases | Logic | Tables | Outcome preserved | Exact label | Instant decisions | Mean ms | Median ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Six pieces | 1.1.1 | 3–5 | 100/100 | 10 | 0 | 698.43 | 701.15 |
| Six pieces | 1.1.1 | 3–5 + ten sets | 100/100 | 100 | 0 | 702.89 | 701.85 |
| Six pieces | 2.0 | 3–5 + ten sets | 100/100 | 100 | 7 | 654.29 | 702.055 |
| Six pieces, quiet | 1.1.1 | 3–5 | 80/80 | 0 | 0 | 649.11 | 702.345 |
| Six pieces, quiet | 1.1.1 | 3–5 + ten sets | 80/80 | 80 | 0 | 641.07 | 705.105 |
| Six pieces, quiet | 2.0 | 3–5 + ten sets | 80/80 | 80 | 80 | 4.26 | 3.56 |
| Five pieces, unique | 1.1.1 | 3–5 + ten sets | 80/80 | 80 | 0 | 657.78 | 702.425 |
| Five pieces, unique | 2.0 | 3–5 + ten sets | 80/80 | 80 | 79 | 14.22 | 2.49 |

The ten selected sets use 689,746,432 additional bytes. They cover specific pawnless endings. All six-piece material combinations would require about 160.23 GB beyond five pieces. [Six-piece data](endgames.csv) · [Quiet rook endings](endgames-quiet.csv) · [Unique decisions](endgames-unique.csv)

For eligible Practice positions, the service spends up to 50 ms checking a provable outcome before falling back to Stockfish. This limit allows a quick check to finish immediately. Each row below covers six orders in fresh processes with no engine running. Timings include failed checks. The higher limit improved direct decisions on both targeted sets. A disk read already in progress may cross the limit. [Verification trials](table-budgets.csv)

| Endings | Limit ms | Verified decisions | Median ms | p95 ms |
| --- | ---: | ---: | ---: | ---: |
| Mixed | 12 | 42/600 | 0.5191 | 5.4417 |
| Mixed | 25 | 42/600 | 0.5187 | 5.6595 |
| Mixed | 50 | 42/600 | 0.54 | 5.5767 |
| Unique | 12 | 392/480 | 2.6627 | 18.1892 |
| Unique | 25 | 445/480 | 2.4904 | 29.47 |
| Unique | 50 | 468/480 | 2.4265 | 31.783 |
| Quiet | 12 | 460/480 | 3.6314 | 9.3027 |
| Quiet | 25 | 476/480 | 3.5237 | 8.4836 |
| Quiet | 50 | 480/480 | 3.5931 | 10.176 |

In the first 12 ms service run, 69 of 80 unique five-piece positions were resolved without starting a search. The 50 ms service retest resolved 79 of 80. Mean response time across those 80 positions dropped from 101.69 to 14.22 ms within the candidate build. Stockfish handled all remaining positions. [Initial five-piece trials](pilot-endgames-unique.csv) · [Initial mixed trials](pilot-endgames.csv)

## Returning to a study and thinking ahead

Each service stored or recomputed the same 18 requests after restart. All 18 restored sets of candidate lines and scores matched their original SHA-256 digests. The clock below starts at the request after the service is ready. Pressing Analyze again bypasses stored results.

| Reopened study | Cases | Median ms 1.1.1 | Median ms 2.0 |
| --- | ---: | ---: | ---: |
| Light | 12 | 703.67 | 3.86 |
| Balanced | 4 | 3005.275 | 4.75 |
| Maximum | 2 | 6006.295 | 6.26 |

A second test used 36 different fixed puzzle replies. The incoming move was scripted after 1.05 s, 280 ms or 350 ms to test completed hits, partial hits and deliberate misses. Foreground times include applying the move and receiving the final response. Speculation spends CPU time before the move. These scripted cases measure waiting time under controlled conditions. Actual prediction rates will vary. The 1.1.1 control begins searching when the move arrives.

| Scenario | Cases | Hits 1.1.1 → 2.0 | Median ms 1.1.1 | Median ms 2.0 |
| --- | ---: | ---: | ---: | ---: |
| Hit | 12 | 12 → 12 | 706.195 | 2.07 |
| Partial | 12 | 12 → 12 | 705.295 | 423.925 |
| Miss | 12 | 12 → 12 | 705.635 | 706.245 |

[Disk reuse](memory.csv) · [Prediction fixtures](replies.csv) · [Prediction results](forecast.csv)

## Responsiveness

In a separate [12-round loading trial](imports.csv), starting the interpreter, querying the version and exiting took a median of 428.15 ms from source, 327.87 ms with precompiled chess modules and 317.02 ms with chess and service modules precompiled. The package rebuilds these caches from the included source and checks the source hashes on load.

The startup comparison ran nine fresh worker processes per condition in rotating order. It starts at process creation. A saved answer can arrive while Stockfish initializes. The Windows installer and WebView drawing are outside these measurements.

| Service | Board ms | Engine ready ms | First result ms | Completed ms |
| --- | ---: | ---: | ---: | ---: |
| 1.1.1 | 378.04 | 1263.2 | 1297.46 | 1966.23 |
| 2.0 | 298.75 | 1197.48 | 1222.81 | 1899.68 |
| 2.0 saved | 335.74 | 1222.93 | 342.06 | 342.06 |

| Interaction | 1.1.1 median ms | 2.0 median ms |
| --- | ---: | ---: |
| Validate FEN during search | 0.4335 | 0.4165 |
| Preview moves during search | 0.6435 | 0.649 |
| Stop unlimited analysis | 2.397 | 2.1065 |
| Append move and export | 2.0037 | 0.2691 |
| Step through the game | 0.1143 | 0.1137 |
| Apply 30 plies | 2.1444 | 2.0653 |

Before precompilation, the first [nine-launch comparison](pilot-startup.csv) found median cold Light results at 2,599.74 ms for the control and 2,629.75 ms for the candidate. The table above uses the final paired retest for both versions. Background load changed between runs. Compare each candidate against its contemporary control.

The pipe test made 432 preview or validation requests per version during six unlimited searches. Each build also ran an uncapped search for ten seconds, stopped and responded to a new Light request. A separate unconfirmed 60-second prediction was cut off at the background limit. The study test repeated seven rounds of 852 serialized states. All corresponding states matched. [Startup](startup.csv) · [Interactions](interaction.csv) · [Endurance](endurance.csv) · [Study](study.csv)

Replaying 936 lines from 312 baseline updates took a median of 328.68 ms for full notation rendering and 235.21 ms for incremental rendering across eleven alternating pairs. Each new ply still receives a legality check. Every output matched. This measures CPU work in the reporting code. [Recorded lines](stream.csv) · [Timing](render.csv)

| Mode | Service | Controller CPU seconds | Peak working set MiB |
| --- | ---: | ---: | ---: |
| Light | 1.1.1 | 1.0469 | 34.5 |
| Light | 2.0 | 1.0156 | 32.2 |
| Balanced | 1.1.1 | 0.4375 | 34.5 |
| Balanced | 2.0 | 0.3594 | 32.2 |
| Maximum | 1.1.1 | 0.2656 | 34.5 |
| Maximum | 2.0 | 0.2344 | 32.4 |

Controller CPU time comes from process counters sampled between decisions. Peak working set is cumulative. Stockfish runs separately and its memory is in the hardware measurements below.

## Hardware and allocation experiments

The following comparisons use equal positions within each trial. Each position starts with a fresh game. The schedules rotate to distribute machine load. Stockfish uses three candidate lines and 512 MiB of hash. Leela Chess Zero 0.32.1 uses BT4-it332, CUDA FP16 and no early pruning. The two-engine trial runs both concurrently. The vote can switch to Leela’s first move only under the agreement criteria in the plan. For this combined row, the raw depth, node and stability counters belong to the CPU component.

| Clock | Configuration | Tactics | Strategic | STS total | Mean ms | Nodes/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Light | Automatic 16 | 91/100 | 120/150 | 1309 | 703.27 | 10.11M |
| Light | Performance 16 | 91/100 | 121/150 | 1319 | 704.11 | 10.05M |
| Light | All 24 | 90/100 | 117/150 | 1299 | 704.1 | 10.84M |
| Light | CPU in pair | 90/100 | 122/150 | 1329 | 703.79 | 9.51M |
| Light | GPU in pair | 66/100 | 110/150 | 1243 | 710.39 | 1,640 |
| Light | Leela CUDA | 62/100 | 117/150 | 1271 | 709.43 | 1,282 |
| Light | Combined decision | 90/100 | 122/150 | 1320 | 710.61 | — |
| Balanced | Automatic 16 | 32/36 | 35/45 | 395 | 3004.23 | 7.12M |
| Balanced | Performance 16 | 35/36 | 33/45 | 383 | 3003.94 | 11.50M |
| Balanced | All 24 | 32/36 | 36/45 | 407 | 3005.73 | 7.64M |
| Balanced | CPU in pair | 33/36 | 38/45 | 415 | 3005.02 | 6.76M |
| Balanced | GPU in pair | 27/36 | 36/45 | 398 | 3011.36 | 2,484 |
| Balanced | Leela CUDA | 28/36 | 35/45 | 396 | 3010.59 | 3,108 |
| Balanced | Combined decision | 33/36 | 38/45 | 415 | 3011.65 | — |
| Maximum | Automatic 16 | 10/12 | 11/15 | 130 | 10004.91 | 4.50M |
| Maximum | Performance 16 | 11/12 | 9/15 | 124 | 10004.03 | 11.29M |
| Maximum | All 24 | 10/12 | 13/15 | 143 | 10005.56 | 4.69M |
| Maximum | CPU in pair | 11/12 | 8/15 | 118 | 10005.96 | 4.19M |
| Maximum | GPU in pair | 10/12 | 11/15 | 131 | 10010.4 | 3,462 |
| Maximum | Leela CUDA | 10/12 | 12/15 | 137 | 10010.98 | 4,515 |
| Maximum | Combined decision | 11/12 | 9/15 | 121 | 10010.85 | — |

The engines measure different kinds of nodes. Throughput is meaningful within the same engine. No tablebase or opening book participated in the hardware comparison. [Light](hardware-light.csv) · [Balanced](hardware-balanced.csv) · [Maximum](hardware-maximum.csv)

| Active workers | CPU seconds / second | Peak working set MiB | GPU utilization % | GPU watts |
| --- | ---: | ---: | ---: | ---: |
| All 24 | 10.45 | 1354.37 | 34.04 | 56.78 |
| Leela CUDA | 1.0 | 1466.6 | 94.59 | 188.6 |
| Automatic 16 | 10.0 | 1076.73 | 31.92 | 78.22 |
| CPU + GPU | 7.62 | 2543.37 | 79.11 | 172.63 |
| Performance 16 | 8.46 | 1043.77 | 34.08 | 44.28 |

These are means from three active three-second intervals for each configuration. Windows reports the individual process peak working set. Combined peaks are sums. All engines were loaded. NVIDIA telemetry covers the entire GPU, including other applications, and cannot isolate Meridian’s power consumption. [Process and NVIDIA data](resources.csv)

### Scheduling follow-up

The original Balanced scheduling attempt ended when the computer session closed after [71 matched cases](interrupted-balanced.csv). It is excluded. The full 160-position Balanced comparison restarted from the beginning. Machine load and scheduling varied between sessions.

| Clock | Configuration | Tactics | Strategic | STS total | Mean ms | Nodes/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Light | Automatic 16 | 85/98 | 114/150 | 1261 | 702.88 | 11.63M |
| Light | Performance 16 | 82/98 | 113/150 | 1265 | 703.4 | 11.76M |
| Light | Physical 16 | 80/98 | 115/150 | 1258 | 703.34 | 11.07M |
| Light | Physical P 8 | 87/98 | 114/150 | 1260 | 702.91 | 6.83M |
| Light | HighQoS 16 | 83/98 | 119/150 | 1298 | 702.87 | 11.94M |
| Light | One thread | 75/98 | 108/150 | 1244 | 701.82 | 0.88M |
| Light | Normal priority 16 | 85/98 | 114/150 | 1242 | 702.84 | 11.92M |
| Balanced | Automatic 16 | 67/70 | 71/90 | 802 | 3003.52 | 12.17M |
| Balanced | Performance 16 | 64/70 | 76/90 | 829 | 3002.48 | 13.85M |
| Balanced | All 24 | 65/70 | 73/90 | 818 | 3003.27 | 13.94M |
| Balanced | HighQoS 16 | 68/70 | 71/90 | 788 | 3002.45 | 14.22M |

Physical uses one hardware thread per core. Performance uses both hardware threads on the eight performance cores. HighQoS only requests a different Windows policy for a child process, retaining below-normal priority. Normal priority is another unpinned control. [Light scheduling](scheduling.csv) · [Balanced scheduling](scheduling-balanced.csv)

| Clock | Configuration | Mean CPU seconds / position | Peak MiB | Gained / lost full credit |
| --- | ---: | ---: | ---: | ---: |
| Light | Normal priority 16 | 10.468 | 1073.6 | 14 / 14 |
| Light | HighQoS 16 | 10.364 | 1074.0 | 11 / 8 |
| Light | One thread | 0.71 | 746.1 | 11 / 27 |
| Light | Physical P 8 | 4.179 | 899.4 | 12 / 10 |
| Light | Physical 16 | 9.128 | 1074.1 | 8 / 12 |
| Light | Performance 16 | 9.77 | 1073.7 | 7 / 11 |
| Light | Automatic 16 | 10.292 | 1082.8 | 0 / 0 |
| Balanced | Automatic 16 | 41.157 | 1081.9 | 0 / 0 |
| Balanced | Performance 16 | 44.26 | 1073.7 | 6 / 4 |
| Balanced | All 24 | 49.513 | 1383.8 | 4 / 4 |
| Balanced | HighQoS 16 | 45.894 | 1074.2 | 6 / 5 |

These CPU times include game preparation and sum the execution time of all Stockfish threads. The peak is the largest process working set reported during the run. Gained and lost counts are relative to automatic scheduling on the same cases.

### Search time and verification

| Clock | Configuration | Tactics | Strategic | STS total | Mean ms | Nodes/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Light | Automatic 16 | 85/98 | 123/150 | 1369 | 703.01 | 9.70M |
| Light | Adaptive time | 84/98 | 121/150 | 1362 | 679.39 | 9.78M |
| Light | Recheck | 84/98 | 124/150 | 1384 | 703.01 | 9.96M |
| Light | Shortlist | 78/98 | 120/150 | 1362 | 703.45 | 10.01M |

The adaptive search chooses a clock between 71% and 121% of the target based on stability and score separation. The other two spend about 42% of the clock comparing three moves, then use two lines or a single unrestricted tactical recheck. The shortlist can eliminate other initial moves. Only the steady control always retains three full-time lines. [Light](allocation-light.csv)

### What shipped

- **Keep the automatic 16-thread default on this PC.** In the Light scheduling test the 16 performance-core threads found 82 of 98 tactical answers compared with 85 on automatic. In the 160-case Balanced follow-up, all 24 threads scored 818 strategic points compared with 802, but got 65 of 70 tactical answers compared with 67. The HighQoS run increased throughput from 12.17 to 14.22 million nodes per second, while strategic points fell from 802 to 788. No tested override consistently held all three quality measures.
- **Keep Stockfish 19 on the CPU.** Leela on CUDA found 62 of 100 Light tactics versus 91 for Stockfish. Its performance was closer on the 27 Maximum positions. The hybrid changed the paired CPU answer only twice in Light, zero times in Balanced and once in Maximum. The small effect did not justify the extra engine, GPU load and memory.
- **Keep all candidate moves available.** Shortlisting dropped from 85 to 78 tactical hits in Light. Adaptive time shortened the average search by 24 ms but missed one more tactic and two more top strategic moves. A separate recheck improved strategic points while losing a tactical hit. These experiments remain reproducible through the benchmark tools.
- **Spend less time on repeat work.** Enable checked study reuse, incremental notation, faster history updates and proof-based early returns. Think ahead defaults to on in Maximum. The calculation can only be used on a matching position, full history, search options and time control. Three-line study and unlimited mode keep searching after a proof.

### Checks and limits

[120 tests with the expansion](chess-tests.txt) · [Compact offline installation](compact-tests.txt) · [Desktop workflows](ui-tests.txt). Two checks require the optional table files and skip on the compact installation. The chess library logged some Stockfish configuration messages while tests switched thread counts and table settings. All applicable checks passed.

The final timed service and reference sample was reduced before collecting it to finish sooner. The extra Maximum hardware confirmation and the longer time-allocation comparisons in the original plan were omitted. The hardware table still includes the original three time controls.

These are local measurements on a shared Windows desktop, with variable background activity. Time-limited parallel searches can differ on the same binary. The trials overlap in some positions and investigate several alternatives. They cannot establish an Elo gain, guarantee an optimal move in every position or rule out every regression. Settings that prioritize reducing CPU consumption can reduce depth. The application is intended for study and permitted practice.
