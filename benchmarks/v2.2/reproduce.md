# Reproduce the Solver 1.4 and Logic 2.2 comparison

Use Windows 11 x64. Both releases here are local Solver 1.4 builds, distinguished by the version of their bundled Logic component. The previous public Solver 1.3 contains Logic 2.0 and cannot be used as the 2.1 control.

## Inputs

| Input | SHA-256 |
| --- | --- |
| Local Solver 1.4 with Logic 2.1 | `2b60c6612c3e6b41326d370c8a0dc01cd2361e9411b4a41cf1f624fc0ef67513` |
| Unmodified Logic 2.1 ZIP | `dbceeb69333dbb2a246e10b3a8003aa5b28afe7bd70e6461336fcf1459291a4b` |
| Logic 2.1 inventory | `761db3436cb543597bd4a7b5aa4ecb09a740f916d8b9d7ea7799c1f2800bdd07` |
| Stockfish 19 universal in both builds | `45bc8e4969147db9c2eb533810637994619bff0eacc81ccfd9854394901bcbd0` |
| Prepared Stockfish studies | `8dd689f4443e285285b731af256b50f178a772f816248f164f5b5cd678d2ba37` |
| [Arasan 2026 EPD](https://www.arasanchess.org/testsuite.shtml) | `a339ee7bb307ce6591d251e7a04dd7a8d88c0638cd0f42182f2a861eb7940bea` |
| [STS1-STS15_LAN_v3.epd](https://github.com/fsmosca/STS-Rating) | `31d7eddd26258e98975f02f64f0ca95229027c48d5aa05a6e4ff0591ebb67787` |
| 2.1 Solver `src/Hud.cs` | `7cffc2738c9d7c83d56c85326bcdcd50225fceeef344d631a87516c7bfb4b04a` |
| 2.1 Solver `ui/vision.js` | `30fd16620d024478196f40f4d1da9fc200737a42c7f4c437e758be601178019d` |

The table expansion in these tests includes three through five pieces plus ten six-piece material combinations. The tests check the WDL and DTZ digests before measurement. The base program works offline with three- and four-piece files. The larger reference sets are optional downloads. The [solved tactics](../v2.0/tactics.csv) come from the earlier proof suite. The benchmark does not download user games.

## Check the recorded comparison

From the root of the extracted Logic 2.2 bundle, run the following commands. Use the bundled interpreter without `-O`. A successful audit regenerates the same summary from the raw files. Compare the generated file with [summary.json](summary.json). Rebuilding from stored rows requires no timed searches. The [offline results page](results.html) uses no JavaScript or external requests. To regenerate it with matching desktop data, run `.\runtime\python.exe -B tools\render_v22.py benchmarks\v2.2` from an extracted Logic package.

```powershell
$py = '.\runtime\python.exe'
& $py -B tools\audit_v22.py benchmarks\v2.2 --output checked.json
Get-FileHash .\checked.json, .\benchmarks\v2.2\summary.json
& $py -B -m unittest discover -v -s tests
& $py -B -X utf8 src\main.py --self-test
```

## Prepare matched versions and problem sets

From a fresh working directory for each Solver EXE, run `--export-build-inputs`. Extract the signed inner ZIP to a separate folder for each version. Keep each inventory intact. For a development checkout, build both pinned dependencies and the checked caches first. The runner verifies the control release before executing it. The local 2.2 tests used the corresponding source checkout and the same embedded runtime. Build and test directions are in each project's README.

Put Arasan in `C:\bench\arasan.epd` and the matching strategic suite in `C:\bench\sts.epd`. The STS parser also verifies the normalized Git blob `f5c625dbc6c2e48af9ef8f06876134d999553432`. The test machine is recorded in [hardware.json](hardware.json). Run on an otherwise idle machine. The measurements are sensitive to turbo behavior, background applications, thread scheduling and CPU temperature.

```powershell
$root = 'C:\bench'
$base = Join-Path $root 'logic21'
$sts = Join-Path $root 'sts.epd'
$tables = Join-Path $root 'expanded'
$out = Join-Path $root 'run22'
$env:MERIDIAN_TABLES = $tables
& $py -B tools\tables.py --plan --six core $tables
# Run the following download only when preparing a missing expansion.
& $py -B tools\tables.py --six core $tables
& $py -B tools\tables.py --verify --six core $tables
& $py -B -u tools\benchmark_v22.py $base $root $sts $tables $out
```

Select individual groups with `--section fixed sessions handoff lifetime solutions timed grade audit`. Each group expects the previous inputs to exist. Output CSVs are created exclusively. Use a new output folder for a new run. For interrupted adjudication only, repeat the affected grading script with the original arguments plus `--resume`. Repeat runs use the same method. A time-limited multithreaded search may pick different moves.

- **Fixed work** compares each package's own protocol, parser, legality checks and final ranking in one-thread mode with a new UCI game and 100,000 nodes per position. The script validates every SAN variation and hashes the complete scored rows. MultiPV is either 3 or 1.
- **Sessions** run the same five lines twice, reversing the version order for each game. Each game starts a fresh service and empty user profile. The initial position counts as a request. Games use Light except the Queen's Gambit, which uses Balanced. The client checks the exact FEN, top-three uniqueness and SAN of all continuations. The two sample files are independent repeats. `sessions.csv` measures CPU through the final answer. In `lifetime.csv` the final row of each game also has cumulative Windows process times after shutdown, including any work completed after the last user-visible answer. Use the latter totals for CPU comparisons. Response time excludes setup by the benchmark harness, validation of answers, idle waits, WebView painting and installation.
- **Handoff** rotates all three profiles through three paced replays of the Italian line. The test gives 1.35 seconds between moves and includes that interval's processing in the next sample. It excludes the interval itself from user-visible latency. Profile differences should be interpreted at the first uncached request.
- **Solutions** checks 70 forced-defense and mate positions at each clock, 24 generated five-piece endings with a unique preserving move, and 16 promotion comparisons. A table outcome or verified forced result can finish suitable tasks early.
- **Timed** uses independent warm service processes. Alternating which service goes first and reversing startup order in the second run reduces order bias. Each run uses 60 Light, 18 Balanced, 6 ten-second Maximum, and two unlimited searches stopped after five seconds per version. The clock is the engine budget, not a cap on startup or rendering. The positions are drawn from indexed Arasan and STS samples distinct from the previous release's timed sample. Some positions also appear in the separate fixed-work test. No book, saved analysis or prediction satisfies a timed request.
- **Grade** clears the hash before every restricted root search. All changed choices across both replays are scored for five seconds per distinct position and move, with each repeated pair weighted by its frequency. The two output files separate prepared responses from decisions that used fresh search in both versions. The latter also test the effect of a different search history on the hash. For each bounded live mode, it judges the first sample and every differing choice. The reference engine is the same Stockfish build at a longer clock of 3, 9 or 20 seconds per root. For live disagreements it also scores a fresh unrestricted choice and measures the gap from the highest re-evaluated score. Loss is capped at 1,000 centipawns per root. A search that supplies only a bound is retried. Unlimited runs test stopping and are excluded from this reference calculation.
- **Audit** rejects unpaired requests, incomplete rankings, duplicate or missing grades, mismatched controls and inconsistent accounting. It also summarizes the desktop data when supplied.

## Regenerate the opening study input

The packaged data is a pinned build input. Opening preparation is a one-time publisher task, separate from installation, automatic startup and ordinary builds. In an empty working folder with the matching Stockfish binary and embedded interpreter, each position is searched by a single engine thread with a cleared 128 MiB hash. Multiple independent positions can run concurrently. Per-position files support resumption. Use a fresh folder when changing the algorithm, executable or host. Verify all outputs before replacing the pinned input. Different CPU instruction paths can affect the resulting lines.

```powershell
& $py -B -u tools\prepare_openings.py C:\bench\prepared --workers 8
Get-FileHash C:\bench\prepared\openings-verified.json, .\src\openings-verified.json
Get-Content C:\bench\prepared\openings.sha256
```

## Desktop replay and visual checks

Run from the Solver 1.4 source paired with Logic 2.2, with Edge, the WebView2 runtime, Python and the test dependency Playwright installed. Provide the prior Solver 1.4 source snapshot matched to Logic 2.1 at `$old`. The engine and desktop baselines are different folders. Use a quiet PC and run each CPU measurement separately. All video is generated locally. No live website, user screenshots or real games are needed.

```powershell
$old = 'C:\bench\solver21'
$logic = 'C:\bench\logic22'
$base = 'C:\bench\logic21'
$out = 'C:\bench\run22'
$env:MERIDIAN_TABLES = 'C:\bench\expanded'
$compiler = 'C:\bench\cache\compiler\tasks\net472\csc.exe'
python -B tests\ui_flow.py "$out\app" $logic
python -B tests\ui_flow.py "$out\book" $logic --companion
python -B tests\ui_flow.py "$out\overlay" $logic --book-share
python -B tests\ui_flow.py "$out\callbacks" $logic --book-share --callback-only
python -B tests\ui_flow.py "$out\share" $logic --sharing
python -B tests\ui_flow.py "$out\promotion" $logic --promotion
python -B tests\ui_flow.py "$out\position" $logic --capture
python -B tests\ui_flow.py "$out\maximum" $logic --checks
python -B tests\ui_flow.py "$out\vision" $logic --vision-bench "$old\ui\vision.js"
.\tests\hud-perf.ps1 -Control $old -Compiler $compiler -OutputPath "$out\paint" -Rounds 7
python -B tests\track_perf.py "$out\tracking" $logic $old 3 5
python -B tests\prediction_perf.py "$out\forecast" $logic $base $old 2
Copy-Item "$out\vision\vision.json","$out\paint\hud.csv","$out\tracking\tracking.csv","$out\forecast\prediction.csv" -Destination $out
& "$logic\runtime\python.exe" -B "$logic\tools\audit_v22.py" $out --output "$out\summary.json"
```

The tracking benchmark uses Edge's renderer thread counters with a 960×640 canvas, a 640-pixel board, controlled repainting and no live search. It includes the generated source's rendering work. The HUD benchmark measures drawing and native bitmap transfer for a 704-pixel board and a free card margin. It excludes compositor, focus detection and video capture. The prediction benchmark measures Windows CPU during a deliberate idle interval after an answer while both-side Maximum analysis is enabled. It uses unrelated requests to isolate wasted forecasts. A successful prediction can instead improve latency when the user actually follows the expected line.

See [the results](report.md) for the scope and limitations of each test.

### Standalone startup

Launch the new standalone installer in an empty directory named `M-` followed by 32 lowercase hex digits with the argument `--unpack`. The extracted host is `files\Meridian Chess Solver.exe`. Run this host with `--verify-book` in a separate fresh working directory. Exit code 0 verifies the default prepared starting position, Adaptive setting, version, rendering, sharing capabilities and native button query. The profile, screenshot and displayed text are in `verify-profile`. In another empty working directory run the host with `--verify` to test live calculation. The installer probe also requires live calculation so an installation cannot pass on prepared answers alone.
