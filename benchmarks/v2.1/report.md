# Meridian Logic 2.1 compared with 2.0

**The most useful speedups were in solved tactics and repeat studies.** The same Stockfish 19 NNUE binary serves both versions. With identical search work, all 640 complete reports matched. In two timed passes, 2.1 matched the top reference move more often. Both versions missed difficult moves. The results do not establish an Elo gain.

Tested locally under Windows 11 on an Intel Core i7-13700KF with 32 GB of RAM. The RTX 4070 Ti SUPER was not used for these CPU trials. The [earlier hardware comparisons](../v2.0/report.md) motivated this choice. The control was the published v2.0 archive shipped in Solver v1.3. The candidate was the local v2.1 service for Solver v1.4. [Inputs and commands](reproduce.md) · [Recomputed statistics](summary.json)

## Decision quality

The fixed trials used 100,000 nodes per position, one thread, a 64 MiB hash and a new game per search. The engine processed 200 Arasan positions and 120 positions from the Strategic Test Suite (STS) in both Focus and three-line study. Each pair must agree on the first move, ranking and digest of all returned rows, including bounds, depth, score, notation and continuation. The same 320 positions were used twice.

| Search | Matching reports | Full-credit answers in both |
| --- | ---: | ---: |
| Three lines | 320/320 | 219/320 |
| Focus | 320/320 | 218/320 |

[Three-line control](fixed-20.csv) · [Three-line 2.1](fixed-21.csv) · [Focus control](focus-20.csv) · [Focus 2.1](focus-21.csv)

## Timed three-line service

These are real JSON requests to two independent persistent services. They use 16 engine threads, 512 MiB of hash, identical Syzygy coverage through five pieces and ten six-piece material sets. Automatic result reuse and predictions were off. Each version saw the same positions in sequence. The client measured the time from submitting the request to receiving its result, excluding launch and position import. The engine hash remained warm within a pass.

Every position was run on both versions in alternating order. A second pass reversed both startup and search order. Each pass contained 60 Light, 18 Balanced and 6 Maximum positions, evenly split between tactical and strategic tests. The samples are disjoint from the earlier *compact* v2.0 service sample. They are repeated positions across passes, not 168 independent puzzles. Clocks were 700 ms, 3 s and 10 s. Unlimited was also stopped externally after 5 s on two more positions per pass.

| Mode | Top answers 2.0 → 2.1 | Median first lines, ms | Median finish, ms | Median million nodes/s | Median depth |
| --- | ---: | ---: | ---: | ---: | ---: |
| Light | 100 → 103 of 120 | 30.66 → 31.76 | 702.67 → 702.49 | 14.56 → 14.41 | 17 → 16.5 |
| Balanced | 33 → 35 of 36 | 31.53 → 31.06 | 3,002.75 → 3,002.42 | 14.53 → 14.29 | 20 → 20 |
| Maximum | 12 → 12 of 12 | 32.79 → 32.18 | 10,002.03 → 10,002.21 | 13.11 → 13.01 | 25.5 → 25 |
| Unlimited, stopped | 4 → 4 of 4 | 29.15 → 28.24 | 5,008.71 → 5,005.39 | 13.77 → 13.62 | 23 → 23 |

The two timed passes gave **145/168 → 150/168** full-credit decisions. Both versions solved 79/84 Arasan trials. STS improved from 66/84 to 71/84 top moves, or 755 → 777 weighted points of 840. Eight answers improved to full credit and three fell below full credit. Median throughput on the fixed clocks was about 0.7–1.7% lower for 2.1. Fresh ordinary searches take essentially the same clock. The evidence supports keeping the unchanged full-strength search and avoiding broad cuts in search time.

### Disagreements

A separate 16-thread, 512 MiB Stockfish instance checked every differing recommendation and the first position of each timed mode. It spent 3, 9 or 20 seconds on the unrestricted position. If recommendations differed, the judge gave the same longer clock and a fresh hash to each distinct candidate, including its own. We used exact scores only. In one first-pass search the engine reported only a bound for its final move. That search was repeated. Loss is the difference in centipawns from the best tested candidate, capped at 1,000 per move. Mate scores use a 32,000-point scale.

| Pass | Arasan hits | Top STS hits | Differing first moves | 2.0 favored / tied / 2.1 favored | Total estimated loss 2.0 → 2.1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| [First](service.csv) · [Judge](judged.csv) | 39 → 40 | 33 → 35 | 5 | 2 / 0 / 3 | 540 → 43 |
| [Reverse](service-repeat.csv) · [Judge](judged-repeat.csv) | 40 → 39 | 33 → 36 | 6 | 5 / 1 / 0 | 0 → 1,025 |

Two tactical positions dominate these estimates. On Arasan 117 the control missed `Bd5` in the first pass. On Arasan 10 the candidate missed `g4` in the second pass, where the restricted judge found a mate after `g4`. Both versions chose the reference move in the other pass. A longer search can still be wrong. These checks share the same engine and cannot prove optimal play.

[Follow-up on those two positions](variance.csv) used eight new process pairs, reversing version and position order, three seconds per move and no saved work. Both versions matched 15 of 16 reference moves. The 2.0 build missed Arasan 10 once and the 2.1 build missed Arasan 117 once. Neither miss was exclusive to a version. This diagnostic was selected after seeing the disagreements and is excluded from the main comparison.

## Tactical proofs and endgames

We repeated the same 70 identified positions under Light, Balanced and Maximum. The mating positions ran in Focus. The defensive positions ran in Practice. The timings below include move selection and independent verification. No three-line or unlimited clock was shortened.

| Workload | Correct in each version | 2.0 median ms | 2.1 median ms |
| --- | ---: | ---: | ---: |
| Mate in one | 36/36 | 1.825 | 0.315 |
| Mate in two | 36/36 | 2.715 | 2.940 |
| Mate in three | 57/57 | 7.380 | 5.460 |
| Only defense against immediate mate | 81/81 | 0.350 | 0.270 |
| Separate unique five-piece endgames | 24/24 | 3.500 | 3.610 |

The mate-in-two and five-piece service medians were slightly slower. The native filter was faster on both two- and three-move verification in isolation. Across 11 alternating trials per case, three-move proof time fell from 2.954 to 1.471 ms. The filter retained all 44,128 checking moves in check mode and all 501 mating moves in mate mode across 842,175 legal moves in 28,175 positions. A surviving candidate still requires legal verification. If the DLL is unavailable the service falls back to Python.

[Light](tactics-light.csv) · [Balanced](tactics-balanced.csv) · [Maximum](tactics-maximum.csv) · [Endgames](endgames.csv) · [Native verification](native.csv)

## Promotions

[Sixteen constructed cases](promotions.csv) cover queen, rook, bishop and knight, for each color with and without capture. All 16 first answers and final recommendations matched the independently checked outcome. For the knight examples an immediate mate wins the tie over slower wins. A result of 3 in the data denotes checkmate, 2 denotes a tablebase win and 0 denotes a draw. The median first certified choice took 0.402 ms with the service ready. The four-line Light calculation then completed in a median 701.35 ms. This is a new restricted comparison. Both engines could already search promotions as ordinary moves.

Eight generated screen feeds checked waiting for the picker, both orientations, captures, rapid replies, unstable or unknown piece readings and immediate recapture. When no visible piece survives, the move history can require manual confirmation. The app never uses its own prediction as evidence of what was played.

## Reusing completed analysis

The [study revisit trial](reuse.csv) reached the same positions through different knight move orders followed by a pawn move. Version 2.0 used a new Light calculation on all twelve. Version 2.1 reused twelve validated, identical sets of moves and continuations. Median revisit latency fell from **705.02 ms to 4.575 ms**. The reversible-only control forced a fresh search in both versions. Explicit reanalysis bypassed reuse and ordinary exact repeats continued to work. This benefit requires a completed matching result with sufficient budget and compatible settings.

## Board reading and HUD

The Edge replay compared 378 generated frames field for field. All matched. Median microseconds per board read over eleven alternating rounds are shown below. This excludes screen capture, board location, stability delays, native rendering and chess search.

| Workload | Solver 1.3 | Solver 1.4 |
| --- | ---: | ---: |
| Stable board | 79.17 | 64.58 |
| Changing pieces and outlines | 83.33 | 69.05 |
| Unrelated board crops | 175.93 | 156.48 |

An earlier [pixel-cache trial](vision-pilot.json) improved steady frames but regressed on unrelated crops. The [selected reader](vision.json) uses an exact majority shortcut, a small sorted median and allocation-free color comparisons. It retains no per-square image history. The HUD was exercised with a generated board feed and a separate offscreen Windows test window. Live Chess.com capture and all combinations of third-party themes and DPI settings have not been verified.

## Rejected search changes

On [44 additional Light positions](allocation.csv), steady three-line search scored 376/440, adaptive time 370, early shortlisting 366 and tactical rechecking 380. Rechecking tied the control at 37/44 top moves but reduced the number of lines receiving a complete search. It also lost a tactical answer on the earlier, larger [allocation trial](../v2.0/report.md). There was no consistent reason to replace the full three-line search. The new position checks provide evidence while leaving the ordinary engine recommendation alone.
