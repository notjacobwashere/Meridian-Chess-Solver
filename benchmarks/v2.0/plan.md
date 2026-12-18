# Meridian Logic 2.0 trial plan

This plan separates optional experiments from the code paths enabled for users. It was recorded during the first Light hardware trial, before the allocation and release comparisons. The baseline is the signed 1.1.1 package bundled with Solver 1.2. Its SHA-256 is `87ac0ba9dd8a3c6f51abbc343c14a6c09f6d9fb0533e8fa015b16887118035d0`. Both versions use the same unmodified Stockfish 19 executable and NNUE networks.

## Decisions

- Prioritize legal, correct decisions. A candidate that changes search must meet or exceed the current tactical hit rate, strategic top-move count and weighted STS points on the comparison, then confirm on a fresh sample. Look at paired gains and losses, practical time savings, stability, and a deeper centipawn audit of disagreements. Ties alone do not justify complexity or a second GPU engine. Small differences in timed multithreaded searches can be noise.
- A pure integration improvement should preserve the complete ranking, scores and variations on fixed single-thread work. Compare versions with independent fresh engines, equal history, hash and tables. Report wall-clock variation separately from this equivalence check.
- Require an exhaustive proof or a tablebase certificate for shortcuts. Exercise canceled, stale and invalid requests. Test both true hits and misses for any prediction or storage optimization. Never send a prediction to the board before its complete history matches a foreground request.
- Report time to first display, time to the final stable first move, elapsed time, nodes and depth. A higher node count or a different engine's depth number does not establish an accuracy gain. Practice receives a decision only. Analysis needs legal continuations and supports unlimited search until stopped.
- Keep the hardware trials separate from automation, installation and tests that start additional engines. Rotate configuration order within positions. Use the same position keys, disable books and tablebases for hardware and allocation experiments, and include the configured tablebases in desktop and service tests. Light, Balanced and Maximum are measured independently. The fixed suites are proxies for chess quality, not an Elo test.

## Trial arms

1. Automatic scheduling with 16 Stockfish threads, 16 threads pinned to performance cores as reported by Windows, all 24 logical processors, Lc0 CUDA FP16 with BT4-it332, and both engines running concurrently. The combined rule follows Stockfish unless Leela's first move is within 15 centipawns on Stockfish's own shortlist, Leela favors it by at least 35 of its own centipawns, and the CPU evaluation is below 1,000 centipawns in magnitude. No answer keys are visible to this rule.
2. Measure a steady three-line search against adaptive time, restricted candidate sets and unrestricted tactical rechecks. Distinguish fixed clocks from policies with a different time budget. The Light allocation sample starts at shuffled Arasan entry 102 and interleaved STS entry 750, zero based. Reserve earlier tactical entries and later strategic entries for confirmation. The hardware and policy studies can overlap with each other.
3. Compare the actual 1.1.1 and 2.0 worker paths. Replay candidate lines and reject illegal moves. Test a separate set of Stockfish evaluations at greater effort for a paired centipawn proxy. Include forced tactics and endgames, completed study reuse after restart, prediction hits and misses, and stop/replacement.
4. Run the full chess tests, desktop UI tests and signed package checks. Preserve the rollback version locally. No change to the public release is part of this experiment.


## Follow-up tests after the Light screen

The single-point lead of the performance cores on strategic hits in Light warrants a check on different positions. Compare automatic scheduling and P cores with one thread per physical core, and one per performance core, using shuffled Arasan 102–199 and STS 1260–1409. The two physical-core masks are exploratory. A one-thread control supplies the reference for the user-selectable Parallel search switch. Compare both one-line and three-line output at fixed nodes. Require confirmation on different positions before selecting a new policy. Check allocation policies independently at the three-second and ten-second budgets. Report startup, verified saved results and responsiveness under uninterrupted search separately from timed move quality. No automatic selection based on the highest nodes per second.

## Scheduler follow-up after Balanced

In the Balanced screen the mean throughput of the automatic worker dropped from about 11.6 to 4.4 million nodes/s between the first and last twelve positions. The performance-core worker stayed near 11.6 million. These positions differ. The observation motivates an experiment and does not identify a cause. Add two unpinned scheduling controls to the physical-core run. One requests Windows HighQoS for the engine child, retaining below-normal priority. The other uses normal priority without a QoS override. Neither changes system or user power settings.

Confirm 16 performance-core and 24 logical-thread Balanced results against the automatic 16-thread worker on Arasan 0–69 and STS 360–449. Include an unpinned HighQoS control. The GPU tie-break rule selected the CPU's answer on all 81 Balanced positions, so its differences from the standalone CPU search do not demonstrate an improvement from voting. Treat trials on new processor masks or QoS as exploratory. A change in recommended moves needs its own fresh confirmation. No resource control is selected purely for throughput.

## Longer-clock confirmation

At the midpoint of the initial 27-position Maximum trial, several early decisions differed and the CUDA result appeared closer to the CPU result than it had at shorter clocks. Test all five original configurations plus the unpinned HighQoS control on 48 other positions at 10 seconds. Use Arasan 154–171 and STS 1200–1229, reverse the order rotation and continue to require agreement across both samples before changing search. A concurrent run must demonstrate a benefit attributable to the combination itself.

## Maximum controls

Starting with the request to expose the controls in Maximum, extend the 70 saved tactical cases to the same ten-second clock as the other Maximum trials. Compare the two services on that clock in addition to the shorter trials. No prior solution may be loaded. Test each advanced control through the interface or worker, including preserving a live search when stopping on a proof is disabled. Keep unlimited analysis running until a user stop or the engine limit. A matching saved result or a prediction may be used only under the configured constraints.

## Six-piece follow-up

All three arms preserved the tablebase result on the initial 100 six-piece trials and most positions permitted several choices. Use a second, intentionally harder sample. Fix seed 9406271 and take the first 20 qualifying positions in each of KRBvKRB, KRBvKRN, KRNvKRN and KRRvKRR. The side to move starts outside check with at least two legal moves. Its win or draw from a reset clock must depend on exactly one legal move which neither checks nor captures. Exclude uncertain distance margins. Apply the same 700 ms Practice clock, same three arms and same rotating order. The fixture selection uses only tablebase outcomes and legal moves. This is a targeted challenge and cannot estimate how often these endings occur in play.

## Verification time in Practice

In the first 80 five-piece trials Logic 2.0 returned 69 decisions without starting Stockfish. Eleven cases used the full engine. Test proof budgets of 12, 25 and 50 ms in isolated processes. Use the two existing sets and confirm on the 80 new quiet endings. Six runs per budget rotate all six orders and use the same shuffled FENs per round. Compare actual proofs and elapsed verification work separately from end-to-end wait. Every direct decision must preserve the tablebase result. Among increases that improve both unique-move sets, prefer the smaller budget unless the extra time consistently covers additional positions. For the mixed set, require no more than 0.5 ms extra at the median and 10 ms at the 95th percentile. Confirm a chosen budget in real applications of Practice with the normal engine fallback.

## Loading the program

An initial nine-process comparison showed a 30 ms increase in the median cold Light response. Profile the imports, then compare source, precompiled chess dependencies and the same dependencies plus service modules. Use 12 rotating rounds of three separate trees without existing caches. The version query loads the code and exits without starting Stockfish. Recheck the selected change in the full service launch test. Caches must be compiled from shipped source, accept edits through source hash validation and reproduce without local paths or build timestamps.

## Interrupted schedule and confirmation

A computer session ended after 71 of the 160 Balanced scheduling cases. Keep those complete observations in [a separate file](interrupted-balanced.csv) for transparency. The primary comparison reruns all 160 cases in one session, rotating the order as before. No votes or positions from the interrupted file count toward the primary scores.

When the unpinned HighQoS control was added, its performance differed little from the default in Light. In the first nine Balanced cases after restart, its throughput was much higher. Those nine cases cannot establish a quality advantage. If an exploratory policy matches or improves tactical hits, strategic hits and STS points on its full trial at the requested clock, and has a practical speed or resource advantage, check it again before enabling it. Reserve shuffled Arasan 138–199 and STS 240–359 for three seconds, and Arasan 0–23 and STS 0–35 for ten seconds. These ranges are disjoint from the corresponding hardware tests at that time control. Test one policy against the automatic control, alternating which runs first. If a clock already has a failed confirmation, keep the default at that clock.

## Shorter final run

To finish sooner, retain the completed comparison across all three hardware clocks, the full Light and Balanced scheduling follow-ups, the Light policy comparison and all deterministic, tactical, endgame and reuse trials. Skip the additional Maximum hardware confirmation and the two longer allocation follow-ups. Keep the established search and scheduling defaults where confirmation is missing.

The final service sample was reduced before collecting it. Use the first 30 tactical and 30 strategic positions from the planned Light ranges, 9 and 9 for Balanced, 3 and 3 for ten-second Maximum, then two uncapped positions stopped after five seconds. Compare both versions in alternating order. Audit every fifth finite position per mode, starting at index zero, at the original higher reference budgets. Run the separate stop, recovery and speculation checks using ten seconds of unrestricted analysis per build. These smaller samples are descriptive.

## Follow-up on differing recommendations

The first timed run showed four disagreements outside the 18 scheduled reference pairs. After observing this, extend the higher-effort comparison to every differing recommendation on the 84 finite pairs. Retain the original sample results separately. Compare both moves and the first choice of the reference engine with the same budget and a fresh hash per candidate. Count identical choices as a paired difference of zero, without assuming either move is optimal.
