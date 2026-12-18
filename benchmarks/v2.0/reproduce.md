# Reproduce the Logic 2.0 comparison

Run the commands from the Logic 2.0 directory in PowerShell on the test PC. The Windows service, test fixtures, timed harnesses and verification scripts are in the signed Logic ZIP embedded in the standalone Solver EXE. A full run takes several hours. It starts many local engine searches, uses temporary study folders and leaves personal settings untouched.

## Recompute the summaries without running the engine

```powershell
$py = '.\runtime\python.exe'
& $py -B tools\audit_v2.py benchmarks\v2.0
```

The audit checks paired identifiers, the fixed-work results, counts and loss arithmetic. The same calculation writes [summary.json](summary.json) using the `--output` option. Timing values from a fresh run will differ. The optional `tools\crosscheck.py` additionally checks each scored move against its original suite position, replays the stored lines and recomputes the endgame results. The full run does this automatically.

## Recreate the trials

Use independent empty directories to export the two application packages with `--export-build-inputs`. The desktop instructions are in `UPDATES.md`. The baseline is the [Solver 1.2 release](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/tag/v1.2). Confirm these SHA-256 values before using it.

| File | SHA-256 |
| --- | --- |
| Solver 1.2 EXE | `508d2c5350d5787c246d65dd293a579ad7886ed562bd9f98bb202d02e3336e24` |
| Extracted Logic 1.1.1 ZIP | `87ac0ba9dd8a3c6f51abbc343c14a6c09f6d9fb0533e8fa015b16887118035d0` |
| Stockfish 19, both packages | `45bc8e4969147db9c2eb533810637994619bff0eacc81ccfd9854394901bcbd0` |

Extract the 1.1.1 ZIP into `C:\bench\logic111`. The driver verifies all files in the pinned 1.1.1 inventory. Extract Logic 2.0 separately and use its embedded interpreter. Do not overlay either archive onto an existing installation.

- Save the [Arasan 2026 suite](https://www.arasanchess.org/testsuite.shtml) as `C:\bench\arasan.epd`. Its SHA-256 is `a339ee7bb307ce6591d251e7a04dd7a8d88c0638cd0f42182f2a861eb7940bea`.
- Save `STS1-STS15_LAN_v3.epd` from [STS Rating](https://github.com/fsmosca/STS-Rating) as `C:\bench\sts.epd`. The pinned normalized Git blob is `f5c625dbc6c2e48af9ef8f06876134d999553432`. Arasan indices are one-based. Use the suite identifiers from the CSVs to recover each position from the EPD.
- For hardware tests, put the CUDA FP16 build of [Lc0 0.32.1](https://github.com/LeelaChessZero/lc0/releases/tag/v0.32.1) with its matching DLLs and the [BT4-it332 weights](https://lczero.org/play/networks/bestnets/) in `C:\bench` as `lc0.exe` and `BT4.pb.gz`. The script checks both file digests in `tools\arena.py`. Use an NVIDIA driver with `nvidia-smi.exe`. The CPU scheduling test requires a single Windows processor group with separate efficiency classes.
- The [tactical](tactics.csv) and [prediction](replies.csv) fixtures are derived from the [Lichess CC0 puzzle database](https://database.lichess.org/#puzzles). They include the original puzzle identifiers. Endgame positions are generated with fixed seeds and checked against local table files.
- Make two separate table folders. Use the verified downloader only to prepare missing files. The smaller folder must cover through five pieces. The second must include the six-piece core set. The downloader can use the bundled three- and four-piece tables. The following preparation downloads about 2.65 GB in total to empty folders. The benchmark itself runs offline.

```powershell
$cache = 'C:\bench'
$old = Join-Path $cache 'logic111'
$sts = Join-Path $cache 'sts.epd'
$five = Join-Path $cache 'five'
$expanded = Join-Path $cache 'expanded'
$out = Join-Path $cache 'results-2'
$py = '.\runtime\python.exe'
& $py -B tools\tables.py $five
& $py -B tools\tables.py --six core $expanded
& $py -B tools\tables.py --verify $five
& $py -B tools\tables.py --verify --six core $expanded
& $py -B -u tools\benchmark_v2.py $old $cache $sts $five $expanded $out
```

To run individual phases, append `--stage` followed by one or more of `hardware policies speed solved reuse fixed service reference summary`. For example, `--stage fixed` gives the paired deterministic tests and `--stage service reference` measures timed decisions and the independent higher-effort audit. An interrupted reference run can continue with `--stage reference --resume-reference`. Results from a new benchmark belong in an empty directory. A single phase never needs a browser or a user game.

## Release sample

The driver uses 60 Light, 18 Balanced and 6 Maximum cases plus two unlimited stops per build. For the slower reference test it uses every fifth finite case in each mode, including the first. The `--include-differences` option also checks all disagreements. The planned 18-pair sample statistics stay separate. Repeated recommendations on the same position contribute zero to the paired difference by definition. The raw benchmark tools also support larger runs. Removing `--compact` from the service invocation and using `--stride 1` for adjudication produces a different, longer experiment. Keep it separate from this release audit, which verifies the recorded sample and pairing. The 71-position interrupted file and pre-tuning pilots are historical diagnostics outside the release comparison.

## Interpretation

- Keep the machine, build, network file, tables, clock and background load comparable. Trials rotate order. The concurrent CPU and GPU trial deliberately runs two engines. All other comparisons use one active engine search at a time. Power readings include other software using the GPU. Node counts, evaluations and depths are native to each engine and are not directly interchangeable.
- Hardware and time-allocation trials clear game state before every position. The actual-service trials use persistent workers and identical board order with separate transposition tables, no hits from stored results or predictions, and a fresh temporary profile. Recommendations are legal moves. The harness replays each final continuation. The fixed tests use separate clean engine states for each case.
- The reference audit is a higher-effort Stockfish comparison, not a proof that the scoring move is optimal. It reevaluates distinct recommendations independently. The exact sign tests on top choices are exploratory and unadjusted. Bootstrap intervals resample paired position rows 5,000 times with a fixed seed and measure variation over these samples only.
- The standalone package includes the chess runtime, service sources, notices and benchmark outputs. Arasan, STS, CUDA, Lc0, neural weights and optional table expansions are separate dependencies under upstream terms.


## Follow-up controls

The final reproduction driver measures the selected 50 ms tablebase decision limit. The table budget test independently exercises 12, 25 and 50 ms without a Stockfish fallback, then checks the answer keys. To regenerate the initial two service pilots in a separate development build, set the eligible verification limit in `src/forced.py` back to 0.012 seconds and use `tools/solved_trials.py` with the same table folders. Keep the baseline untouched. The first startup pilot used the new source before precompilation. Run `tools/startup_trials.py` with a new CSV path for an isolated comparison of loading from source and loading with freshly compiled caches. The program places all three variants in new temporary directories. The subsequent end-to-end comparison uses the caches created by the signed release build.
