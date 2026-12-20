# Benchmark design for Meridian Logic 2.3

## Comparison

The control is the Logic 2.2 installation from the standalone 1.4 release. The treatment uses the same Stockfish 19 binary, NNUE networks, 512 MiB hash, table paths and unbounded set of legal root moves. Both run at full strength. The only inputs to search are the board, its legal history and user settings. The benchmark process handles all labels and selection of test positions. Neither service can query a benchmark answer key.

The primary measurement is time to a completed three-line automatic study at the Light clock. CPU seconds sum Windows kernel and user time in the private service and its Stockfish child. One CPU second corresponds to one processor running for one second. This measures work across threads. It does not measure electrical energy, GPU work, renderer time or whole-PC power. The runner also records time to the first suggestion and the first appearance of the final uninterrupted leader. That last measure can only be computed retrospectively.

Each service has a private empty profile and an engine warmed with one start-position request. No automatic book, predictions or result reuse can answer the timed positions. Each service retains its own hash. The services search in rotating order, one at a time, with the same sequence of positions. The runner validates legal moves, candidate uniqueness, SAN and every displayed variation, and rejects an engine restart or stale result. Waiting time runs from the start request to arrival of the final message. FEN loading, test-data validation and the one-time engine launch are outside the timer. Separate tests cover repeated positions and navigation.

## Data split

The position selector in `tools/midgame23.py` in the Logic package rejects invalid or terminal positions, repeated EPDs, positions with fewer than 15 pieces and those with fewer than six non-pawn, non-king pieces. This is a reproducible approximation of the middlegame. It can include late openings. Puzzle positions also require the middlegame tag. The first move in each puzzle record sets up the position to solve.

There are 2,364 positions after filtering. Each shuffled block of ten contains one Arasan position, six Strategic Test Suite (STS) positions and three [Lichess puzzles](https://database.lichess.org/#puzzles). The split uses local pinned snapshots. Some positions may have been seen in earlier releases. They are disjoint between the following groups within the 2.3 evaluation.

| Group | Positions | Use |
|---|---:|---|
| Pilot | 160 | CPU, hash, GPU and decision rules |
| Validation | 240 | Compare resource choices, check the new search logic |
| Main | 1,000 | Locked comparison after tuning |
| Reserve | 300 | Additional controls and robustness checks |

Scores use the published STS partial-credit weights and ten points for an accepted Arasan move or the puzzle solution. Counting full-credit moves separately prevents a change in partial credit from concealing missed solutions. Unlisted alternatives can be good moves. Neither the historical answer keys nor a second Stockfish opinion are exact ground truth for unsolved middlegames.

## Acceptance criteria

1. Require every displayed line to be legal, preserve explicit clocks, handle cancellation and maintain existing verified mate, defense, tablebase and promotion results. Identical fixed-work requests must produce the same result in the unchanged search paths.
2. For timed comparisons, check both the key score and full-credit count, by suite and across the sample. Examine every move disagreement with a longer fresh Stockfish search. Give each distinct candidate, including the reference move, the same time on its own cleared hash. Compare scores from the side to move. Use capped loss of up to 1,000 centipawns relative to the best of these searches. If the two releases agree, their paired loss difference is zero regardless of the true value of that move.
3. Examine the largest losses individually and investigate any new severe error of a pawn or more, especially after a shortcut. Report the absolute key counts, per-mode changes and losses even when the overall result looks good. A change that trades a reliable tactical loss for speed must be disabled. The target is no reduction in measured quality. A paired 95% interval with an upper limit below +1 centipawn of mean extra loss is a sensitivity check for small differences. A finite suite cannot establish zero loss in every future game.
4. Keep optimizations only when the corresponding workload shows lower elapsed time and lower service plus engine CPU cost while meeting the quality criteria. The Maximum clock and unlimited analysis are controls. They must keep searching for the requested duration. Analyze again bypasses the adaptive shortcut.
5. Report wall time and CPU cost separately, even when Windows changes the amount of CPU time available. The runtime never modifies the system power plan or other applications. Repeated samples of identical test positions are repetitions, not additional distinct boards.

## What ran

The above targets describe the initial plan. The long Light run exposed an attack that needed a new tactical check. The final comparison used a shorter schedule. The original 1,000 Light pairs remain visible as **pre-fix**. The final Light and Balanced comparisons repeat the first 100 and 50 cases respectively, so the two groups overlap. No new full-width fixed-work, Maximum, unlimited, or large solved-position benchmark is claimed. The desktop smoke test covers stopping unlimited analysis. Historical fixed-work figures in earlier reports still describe those earlier versions.

Position 584 in the test split was used to correct the miss. Its new result belongs to a targeted regression exercise. The larger trial retains the original miss. The mirrored copy and repeat searches test reliability on one problem. They do not count as additional independent problems. See [the diagnosis](report.md#why-bxh7-was-missed). In this run, the one-centipawn sensitivity target was met in the small Balanced sample and missed in Light. Neither sample establishes equal playing strength. The decision to keep the setting and its limitations are described in the report.

The analysis script resamples paired per-position differences with a fixed seed. Intervals describe sampling variation within this case mix. They do not include all run-to-run noise, source bias, or correlation between positions. Nodes, depth, historical key match and centipawn loss are not Elo ratings.
