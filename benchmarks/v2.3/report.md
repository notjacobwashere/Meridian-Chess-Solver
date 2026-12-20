# Meridian Logic 2.3 in Solver 1.5

[Open the interactive report](results.html) · [Replay the bishop attack](results.html#bishop) · [Test design](method.md) · [Reproduce](reproduce.md) · [Machine and input hashes](hardware.json)

Meridian completed three-line automatic studies sooner on the tested i7-13700KF. The largest CPU savings came from using eight performance cores and finishing some decisions early. Stockfish 19, its NNUE evaluation, the hash size and the maximum time per mode stayed the same. These figures cover study requests on one PC. They do not establish an Elo increase or guarantee identical playing strength.

## Final build compared with 2.2

Each pair uses the same board in both versions. Time is measured to the complete result. CPU seconds add the service and engine work across threads. Lower is better for both. Changes are calculated from the unrounded means.

| Three-line Auto | Boards | Wait 2.2 → 2.3 | Less time | CPU seconds 2.2 → 2.3 | Less CPU | Full-credit moves 2.2 → 2.3 |
|---|---:|---:|---:|---:|---:|---:|
| [Light](light-check.json) | 100 | 701.64 → 611.74 ms | 12.8% | 11.141 → 4.782 | 57.1% | 86 → 85 |
| [Balanced](balanced.json) | 50 | 3.002 → 2.430 s | 19.0% | 47.792 → 19.074 | 60.1% | 46 → 44 |

**What changed in move quality.** All differences were in Strategic Test Suite positions. Both versions got 10/10 Arasan and 30/30 puzzles in Light, then 5/5 and 15/15 in Balanced. On the strategy keys, Light fell from 46 to 45 out of 60 and Balanced from 26 to 24 out of 30. Points including partial credit went from 920 to 917 out of 1,000 and from 477 to 468 out of 500. The Balanced boards are a subset of the Light boards. Both subsets were also in the earlier 1,000-position run.

- [Light review](light-check-audit.csv) • The engines agreed on 95/100 first moves. A fresh 3-second search per distinct candidate favored 2.3 in three cases and 2.2 in two. The largest adverse difference was 48 centipawns on STS 811. Mean additional loss over the sample was 0.07 centipawns, with a paired 95% interval from −0.88 to +1.33.
- [Balanced review](balanced-audit.csv) • The engines agreed on 48/50 moves. A fresh 7.5-second search per candidate scored all options equally on STS 1231 and favored 2.2 by 11 centipawns on STS 303. Mean additional loss was 0.22 centipawns, with a paired 95% interval from 0.00 to +0.66.
- **Early finishes** • Of 19 in Light and 15 in Balanced, all 34 matched the 2.2 first move. Eleven were independently proven short mates. The other 23 had a second search that agreed. An additional 28 inconclusive checks resumed the full three-line comparison. All seven disagreements occurred during unsplit full-clock searches.
- **Latency** • Mean first suggestion time increased from 30.8 to 35.4 ms in Light and from 31.6 to 49.1 ms in Balanced. The 95th percentile for completion stayed close to the full clock, about 702 ms and 3.00 s. Complex positions can still take the whole budget.

The shorter verification is sensitive to multithreaded search variation. The small Light comparison missed the one-centipawn upper-bound target in [the design](method.md). The larger earlier trial gained three full-credit moves. The clear time and CPU reductions persisted across the trials, and no repeatable tactical loss attributable to the new early decisions was identified in the reduced check. The setting remains configurable. For a critical position use **Analyze again** for the full clock or increase the time in **Maximum**. Turning off **Settings → Engine → Adaptive middlegame search** restores the ordinary comparison.

## Why Bxh7 was missed

In Arasan 2026 position 96, White to move, the original short search considered **1. Bxh7+** and **1. Rh1** equal at 0.00 and returned the rook move. It reached depth 18 in 701 ms, so extra time saved by stopping early was not the cause of that miss. The [longer review, row 584](light-audit.csv) scored the bishop at +7.60 and Rh1 at 0.00. The older tactical check expected a checking recapture on the offered square. When the king takes the bishop, that recapture is impossible.

`1r3rk1/3bbppp/1qn2P2/p2pP1P1/3P4/2PB1N2/6K1/qNBQ1R2 w - - 0 1`

**1. Bxh7+ Kxh7 2. Rh1+ Kg8 3. Rh8+ Kxh8 4. Qh1+ Kg8 5. g6!** is the idea. White supports h7 and threatens Qh7 mate. Black can decline the first sacrifice or counterattack after the pawn push. The threat alone does not prove a forced win. A short extra search of the bishop move alone was unreliable in the [pilot](kingpilot.csv).

The new code follows legal king captures and a few forcing checks, then looks for a pawn push that supports a mating threat. It visits at most 20 follow-up positions. The search of the actual continuation can use up to a quarter of the existing time, capped at 300 ms. Stockfish then evaluates all legal moves from the original board. No lookup, fixed sacrifice bonus, or mandatory first move is used. The HUD and result cache receive only results from the original position.

| [One puzzle, four runs per color](kingattack.csv) | Correct | Mean wait | Mean CPU |
|---|---:|---:|---:|
| 2.2 | 0/8 | 701 ms | 11.12 s |
| Original 2.3 | 3/8 | 651 ms | 5.14 s |
| Fixed 2.3 | 8/8 | 701 ms | 5.48 s |

These were fresh engine sessions with rotating order, stock starting-position warm-up and a 700 ms Light budget. The original 2.3 ended one incorrect replay early. The fix used the full budget on all eight, about 50 ms more on average for this one case and about half the CPU of 2.2. In the earlier long sequence 2.2 did find the bishop. Search history and thread timing matter. The fix was designed after seeing this puzzle, so these repeats are a regression test.

A scan of 1,700 positions fired the added king-and-pawn check on just two. The other, Arasan 155, improved from 0/2 to 1/2 in the short replay. Arasan 132, the earlier queen sacrifice, stayed at 2/2. These tiny counts do not settle all sacrifices.

## Earlier work retained for comparison

| Pre-fix trial | Boards | 2.2 → 2.3 full credit | Change in wait | Change in CPU time |
|---|---:|---:|---:|---:|
| [Candidate validation](candidate.json) | 240 | 206 → 209 | −18.0% | −32.2% |
| [Scheduling stress, Light](stress-light.json) | 200 | 166 → 171 | −18.5% | −61.6% |
| [Scheduling stress, Balanced](stress-balanced.json) | 100 | 90 → 91 | −16.0% | −60.1% |
| [Original Light comparison](light.json) | 1,000 | 872 → 875 | −17.0% | −63.4% |

The earlier Light trial averaged 702.33 → 582.73 ms and 10.673 → 3.907 CPU seconds, with 9,222 → 9,235 points out of 10,000. Both solved 300/300 puzzles. [Reviewing 122 boards](light-audit.csv) covered all 78 disagreements plus a regular sample. The review favored 2.3 on 42, 2.2 on 26, with 10 ties. The mean loss difference was −0.379 centipawns with a 95% interval of −2.224 to +1.708. Two full-budget results were worse by more than one pawn. The bishop sacrifice is covered above. In Arasan 194 the short search chose Rbd1 (+3.82) over Nh4 (+4.99). That second difference remains in the record. The original 1,000 positions were not rerun after the change.

- [Thread placement](cpu.csv), [scheduling](schedule.csv) and [hash sizes](hash.csv) were tested on pilot positions. Eight performance cores scored 287/300 with 5.06 CPU seconds per board in the placement pilot. Default 16 threads scored 284/300 with 10.60. Smaller counts were also tested. The larger runs provide the evidence for the eight-core choice on this CPU. The app leaves other CPU models on their normal scheduler and respects manual thread settings.
- [The GPU pilot](gpu.csv) used 30 of the same positions with equal time limits. CPU Stockfish scored 284/300, RTX 4070 Ti SUPER Leela CUDA FP16 with BT4 scored 282/300, and the combined rule scored 284/300. There was no demonstrated gain from running two engines. The shipped analysis remains CPU Stockfish. GPU power was not measured.
- [Validation](validation.json) exposed a queen sacrifice before the first guard. The [checking-recapture experiment](sacset.csv) had 18 cases repeated three times. A 175 ms preparation scored 506/540, compared with 474/540 without it. The bishop fix addresses a different type of acceptance.
- [Move-order replay](reuse-castle.csv) had 42 visits per version, including manual requests and controls whose castling rights did not change. Valid reuse increased from 13 to 24 visits, total waiting fell from 21.40 to 13.07 s and CPU time fell from 324.38 to 201.77 s. This workload specifically exercises transpositions.
- [Prediction replay](prediction.csv) used a one-second Maximum clock on 12 simulated boards per version with lookahead enabled. Both launched four forecasts. For unrelated next positions, CPU time after the result was 48.20 and 48.11 seconds. This provides no clear evidence of a prediction speedup.

The verification rechecked the recorded legal variations, scores and served mate proofs offline. Desktop checks covered controls, cancellation, reanalysis, remembered results and responsive layouts. Large additional timing suites were omitted. [Recorded CSV digests](summary.json) make these figures auditable without repeating the searches.
