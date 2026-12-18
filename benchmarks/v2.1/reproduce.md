# Reproducing the Meridian Logic 2.1 comparison

Run from an extracted copy of Logic 2.1 on Windows 11 x64. The matching Solver EXE can export its embedded files with `--export-build-inputs`. Use an empty working directory per version and extract each signed Logic ZIP into a different directory. The 2.0 baseline is the [Solver v1.3 release](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/tag/v1.3).

| Verified input | SHA-256 |
| --- | --- |
| Solver v1.3 EXE | `fd8d1dd0da6d653a1b668c6a890dd28b4eeacd2a9c3d7acdf924537d0e21fce0` |
| Extracted Logic 2.0 ZIP | `deb90b74f123c4a81fc692ef2a46018cf77f7981e9358fe6bce1280eeecf81f2` |
| Logic 2.0 file inventory | `cc6bceb213a58ea0a4805c16ea1ce30f2361484964266eacd8c881da7ed1bc5b` |
| Stockfish 19, both versions | `45bc8e4969147db9c2eb533810637994619bff0eacc81ccfd9854394901bcbd0` |
| Native check filter in this build | `10c228f408a1d1facbdd7c92351c4a2c3526c4b3d01a0d08111897b860578e0b` |
| Opening continuation index | `07d4ec50cf4d78e5a34c7935ff564d44c2b9c4e55482e1a9e76df50ebc708f9e` |

## Check the stored data

```powershell
$py = '.\runtime\python.exe'
& $py -B tools\audit_v21.py benchmarks\v2.1
```

This checks the paired identifiers, equal-work rows, promotion outcomes, coverage of differing timed moves, exact scores used to calculate the comparison loss, and cache-hit rules. The audit recreates [summary.json](summary.json). The results are also in [the report](report.md).

## Rerun the engine trials

Use the same clock and physical hardware for both processes. Keep other chess engines and large workloads closed. Timed parallel search varies across runs. Store the [Arasan 2026 EPD](https://www.arasanchess.org/testsuite.shtml) as `C:\bench\arasan.epd`. Its SHA-256 is `a339ee7bb307ce6591d251e7a04dd7a8d88c0638cd0f42182f2a861eb7940bea`. Put `STS1-STS15_LAN_v3.epd` from [STS Rating](https://github.com/fsmosca/STS-Rating) in `C:\bench\sts.epd`. The normalized Git blob is `f5c625dbc6c2e48af9ef8f06876134d999553432`. The tactical decisions reuse [70 identified Lichess puzzles](../v2.0/tactics.csv) under [CC0](https://database.lichess.org/#puzzles).

```powershell
$py = '.\runtime\python.exe'
$root = 'C:\bench'
$base = Join-Path $root 'logic20'
$tables = Join-Path $root 'expanded'
$sts = Join-Path $root 'sts.epd'
$out = Join-Path $root 'new-v21-run'
& $py -B tools\tables.py --plan --six core $tables
# If needed, download the verified five-piece and core six-piece expansion once.
& $py -B tools\tables.py --six core $tables
& $py -B tools\benchmark_v21.py $base $root $sts $tables $out
```

The benchmark requires a new output folder. The empty-folder expansion downloads about 1.67 GB. The driver checks the published baseline inventory, uses the embedded Python for each version and creates temporary user profiles. Each service must have the bundled 35 three- and four-piece material sets, the 110 additional five-piece sets and the ten six-piece core sets. The optional six-piece rook-and-pawn extension was excluded from the measured comparison. Never use an unrelated table pack or a populated personal profile as a control.

The driver runs each paired comparison back to back. The recorded run ran the clock policy test, reuse and dedicated promotion tests between timed passes. Every group starts new processes. The follow-up `variance21.py` tests Arasan 10 and 117 after large reference disagreements. It alternates package order and position order over eight fresh process pairs. These post-hoc cases are separate from the holdout totals. Rising temperatures and scheduling remain potential sources of noise. A reference search that ends on a new move with only a score bound is retried up to two times under the same conditions. To resume after an interruption, invoke `tools\adjudicate.py` with its original arguments plus `--resume`. The comparison does not award a missing score to either side.

## Verify the desktop and screen reader

Run the following from the matching Solver source folder with the Edge browser, Playwright and compiled Logic available. Use a fresh output folder for every test. Set `$env:MERIDIAN_TABLES` to the absolute core table directory. No live site or personal window is required.

```powershell
$logic = 'C:\bench\logic21'
$oldVision = 'C:\bench\solver13\ui\vision.js'
python -B tests\ui_flow.py .qa\full $logic
python -B tests\ui_flow.py .qa\promotion $logic --promotion
python -B tests\ui_flow.py .qa\checks $logic --checks
python -B tests\ui_flow.py .qa\frames $logic --vision-bench $oldVision
.\tests\run.ps1 -Packages .\dist
```

The old reader comes from the exact v1.3 desktop source. `vision_perf.js` alternates both readers on the same generated crops, compares all returned fields and records eleven runs per workload. `vision-pilot.json` is a rejected pixel-cache experiment retained for context. To include UI timing in a new summary, copy `.qa\frames\vision.json` into the new trial directory before repeating the audit. HUD tests use an isolated offscreen window and Windows layered rendering. Real site capture, changes to browser chrome and unsupported themes can behave differently.
