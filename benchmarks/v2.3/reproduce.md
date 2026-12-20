# Reproduce the Logic 2.3 tests

Use Windows x64 and the Python interpreter supplied with Logic 2.3. Work in the Logic root. The standalone Solver embeds this folder in `files\logic`. Running the standalone with `--unpack` in a new, empty `M-` folder followed by 32 lower-case hexadecimal digits exposes the files without replacing an installation. Use the same method for the released 1.4 control. Keep each version in a separate directory. The [hardware record](hardware.json) lists package, engine and data hashes.

## Inputs

- Use the 2.2 folder extracted from [Meridian Chess Solver v1.4](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/tag/v1.4). Its `SHA256SUMS.txt` must hash to `b44fa54f43d263655582b962ccfbfaef076b38dbfe03cb2beb1e86672afdae0a`. The runner verifies every file in that inventory.
- Put [Arasan 2026](https://www.arasanchess.org/testsuite.shtml) in a data directory as `arasan.epd`. Get `STS1-STS15_LAN_v3.epd` from [STS-Rating](https://github.com/fsmosca/STS-Rating) and name it `sts.epd`. Preserve the original encoding and line endings. Both hashes are checked. Copy the included [puzzle snapshot](puzzles.csv) into the same directory. It contains 999 public [Lichess puzzles under CC0](https://database.lichess.org/#puzzles), including their setup moves and solution lines.
- Timed trials used the optional tables through five pieces and ten six-piece material sets. `tools\tables.py` checks both WDL and DTZ. The smaller offline installation is enough to check previously recorded results.
- Only the optional GPU comparison needs Leela Chess Zero and BT4. Place `lc0.exe`, its required CUDA libraries and `BT4.pb.gz` in the data directory. See the binary and network hashes in [hardware.json](hardware.json). No GPU runtime is required for normal analysis.

## Verify results without repeating the searches

Run these commands from the Logic 2.3 root. Adjust the paths to your copies. Leave assertions enabled.

```powershell
$py = '.\runtime\python.exe'
$data = 'D:\MeridianTests\data'
$sts = Join-Path $data 'sts.epd'
$record = '.\benchmarks\v2.3'
Copy-Item -LiteralPath "$record\puzzles.csv" -Destination $data
& $py -B -X utf8 tools\verify_v23.py $data $sts
& $py -B -X utf8 src\main.py --self-test
& $py -B -X utf8 -m unittest discover -s tests -p "test_adaptive*.py" -v
```

The verifier checks CSV digests, disjoint positions, ordering, recorded scores, best moves, variations, short mate proofs, completeness of the reference reviews, paired statistics and the offline results page. It also checks the saved attack cases against legal positions and the reported search decisions. It cannot verify elapsed time from the moves. That requires new measurements. To inspect a single result file, use the following command.

```powershell
& $py -B tools\audit23.py $data $sts "$record\light.csv" .\checked-light.json --audit physical-8 "$record\light-audit.csv"
Get-FileHash .\checked-light.json, "$record\light.json"
```

## Repeat the measurements

Use an empty output directory and the same processor topology as the [recorded machine](hardware.json) to test the eight-performance-core preset. The harness stops if Windows did not apply that preset. The app falls back to standard scheduling on a different CPU. To try alternative hardware without pinning, see `tools\bench23.py --help` and the `auto-8` or `auto-16` variants.

```powershell
$old = 'D:\MeridianTests\v14\files\logic'
$tables = 'D:\MeridianTests\tables'
$out = 'D:\MeridianTests\measurements'
& $py -B tools\tables.py $tables --verify --six core
& $py -B -u tools\benchmark_v23.py $old $data $sts $tables $out
```

By default this runs the targeted attack replay, 100 Light pairs and 50 Balanced pairs. The longer review gives each distinct move its own budget. Use `--section kingattack` for just the sacrifice regression or `--section light-check balanced` for just the reduced comparison. Run these with other heavy applications idle. The timed searches vary across runs. Use `--only-time` to save paired searches first. Use `--grade-only --resume-audit` to resume their longer reviews. Output CSVs open exclusively to protect prior evidence.

To reproduce the 1,000-board **pre-fix** Light trial, choose `--section light`. It uses a temporary copy with the previous versions of `adaptive.py` and `search.py` from [before](before/sha256.txt). The same snapshot is used for the earlier candidate and stress trials. `kingattack` also uses that snapshot as its middle control. Keep the installation and recorded results intact. Use a new directory for any repeat.

For the hardware pilot, scheduling checks, tactical probe experiments and calibration, select the corresponding sections. The special Windows scheduling setting applies to both benchmark engine children during the two stress trials. The normal app does not request it.

```powershell
& $py -B -u tools\benchmark_v23.py $old $data $sts $tables $out --section hardware calibration offers candidate stress-light stress-balanced
& $py -B -u tools\benchmark_v23.py $old $data $sts $tables $out --section gpu
& $py -B -u tools\reuse23.py $old "$out\reuse-castle.csv"
```

The earlier validation run compared three experimental thread counts before the checking-sacrifice guard was introduced. Its CSVs and audits remain in this folder as development evidence. The shipped candidate has the guard enabled. See [the report](report.md) for the reason. Hardware, thermal limits, other applications and multithreaded search can change measurements on repeat runs.

## Desktop tests

Use the Solver source folder and a separate Python installation with Playwright and Microsoft Edge. The browser tests start a temporary local profile and connect to the actual chess service. The optional `--midgame` replay measures CPU time after a recommendation appears. It does not time the foreground study or interact with an online game. Set `$solver` to the Solver 1.5 root and `$logic` to the Logic 2.3 root.

```powershell
$oldSolver = Split-Path -Parent $old
$env:MERIDIAN_TABLES = $tables
python -B -u "$solver\tests\ui_flow.py" "$out\ui-adaptive" $logic --adaptive
python -B -u "$solver\tests\prediction_perf.py" "$out\prediction" $logic $old $oldSolver 1 --midgame
Copy-Item -LiteralPath "$out\prediction\prediction.csv" -Destination $out
& $py -B tools\summary_v23.py $out "$out\summary.json"
& $py -B tools\render_v23.py $out
```

The report generator needs `kingattack.csv`. It includes the completed paired studies and any optional hardware and desktop data present. Each paired study also has its own JSON report. The complete offline verifier expects the archived studies, including the earlier validation. Use `audit23.py` for a newly generated subset. The fully assembled comparison in this directory includes [the measurement plan](method.md), raw data and [an offline page](results.html).
