"""Measure post-analysis CPU for a study where the next position is unrelated.

python tests/prediction_perf.py OUT NEW_LOGIC OLD_LOGIC OLD_SOLVER [pairs] [--midgame]
Use absolute paths or paths relative to the working directory. Controlled
idle samples measure the cost of unused work, not its value on a matching turn.
"""

import asyncio
import csv
from pathlib import Path
import sys
import time

import ui_flow as ui

candidate = ui.ROOT
current = ui.LOGIC
old_logic = Path(sys.argv[3]).resolve()
old_solver = Path(sys.argv[4]).resolve()
output = ui.OUT
# These modules ship inside the selected Logic installation.
sys.path.extend(str(current / subfolder) for subfolder in ("src", "tools", "runtime"))
import chess  # noqa: E402
from usage import cpu_time  # noqa: E402
from sessions22 import child  # noqa: E402

OPENINGS = (
    "",
    "e4 e5 Nf3 Nc6 Bc4 Bc5",
    "d4 d5 c4 e6 Nc3 Nf6",
    "c4 e5 Nc3 Nf6 g3 Bb4",
    "Nf3 Nf6 g3 g6 Bg2 Bg7",
)
BOARDS = []
for path in OPENINGS:
    board = chess.Board()
    for word in path.split():
        board.push_san(word)
    BOARDS.append(board)
BOARDS.append(chess.Board("7k/8/6K1/8/8/8/8/7R b - - 0 1"))
if "--midgame" in sys.argv:
    # Fixed pilot positions and tactical complications. Keep the historical
    # six-board control unless the extended replay was explicitly requested.
    BOARDS.extend(chess.Board(fen) for fen in (
        "r5k1/pp1qrppp/2nb1n2/6N1/3PNp2/2P5/PPQ3PP/R1B2RK1 b - - 5 15",
        "r3k2r/ppq1bppp/4pn2/2Ppn3/1P4bP/2P2N2/P3BPP1/RNBQ1RK1 w kq - 3 11",
        "2r2rk1/pp2bppp/3p1n2/8/1q2P3/2N1BN1P/bPQ2PP1/3RR1K1 w - - 0 17",
        "4rr1k/p1Qn2pp/3p4/8/8/2P5/PP3qPP/RN3RK1 w - - 0 17",
        "2k4r/QpR2ppp/3r4/8/6n1/4P1Pq/PP1B1P1P/5RK1 b - - 0 20",
        "r4rk1/p3Bpbp/6p1/8/4n3/4PN2/P4PPP/R4RK1 b - - 0 19",
    ))



async def test(root, version, number, save):
    ui.ROOT = root
    ui.LOGIC = current if root == candidate else old_logic
    ui.OUT = output / (version + "-" + str(number))
    ui.OUT.mkdir(exist_ok=False)
    bundle = ui.LOGIC
    assert (bundle / "VERSION").read_text().strip() == version
    events = []
    phase = None
    pid = None

    def service_event(controller, message):
        nonlocal pid
        if message["type"] == "result" and message.get("done") and not message.get("stopped"):
            if pid is None:
                pid = child(controller)
                assert pid
            if phase is not None:
                assert not message.get("cached") and not message.get("book")
                events.append(
                    (message, time.perf_counter(), cpu_time(pid), cpu_time(controller), controller)
                )

    async def exercise(page):
        nonlocal phase
        await page.wait_for_function("()=>!!(board && !busy && result?.done)")
        assert pid
        await page.evaluate("""()=>{
            const post=window.chrome.webview.postMessage;
            window.queries=[];
            window.chrome.webview.postMessage=m=>{
                if(m.startsWith('{'))queries.push(JSON.parse(m));
                return post(m);
            };
            Object.assign(prefs, { auto:true,mode:'maximum',duration:1,infinite:false,
               threads:16,width:3,memory:512,rememberAnalysis:false,side:'both',resources:'adaptive' });
            prefs.maximum.ahead=true;
            modes();
        }""")
        for i, b in enumerate(BOARDS):
            phase = i
            await page.evaluate(
                """text=>{
                window.queries=[];window.originalRevision=revision;
                change('fen',{text});
            }""",
                b.fen(en_passant="fen"),
            )
            await page.wait_for_function(
                "()=>revision>originalRevision && !waiting && !busy && result?.done && result.best"
            )
            assert len(events) == 1
            event, t, eng, ctl, controller = events.pop()
            assert event["best"] == event["rows"][0]["uci"] and b.parse_uci(event["best"])
            assert event["threads"] == 16
            await asyncio.sleep(max(0, 1.35 - (time.perf_counter() - t)))
            later = time.perf_counter()
            extra = cpu_time(pid) - eng
            service = cpu_time(controller) - ctl
            sent = await page.evaluate("queries")
            assert len([q for q in sent if q["action"] == "start"]) == 1
            forecast = [q for q in sent if q["action"] == "ponder"]
            assert len(forecast) <= 1
            if forecast:
                assert forecast[0]["expected"] == event["best"]
            if b.legal_moves.count() == 1:
                assert forecast
            if not forecast:
                assert extra <= 0.1
            save(
                [
                    number,
                    version,
                    i,
                    b.fen(),
                    event["best"],
                    event["depth"],
                    event["nodes"],
                    int(bool(forecast)),
                    round(1000 * (later - t), 3),
                    round(extra, 5),
                    round(service, 5),
                ]
            )
            phase = None

    ui.exercise = exercise
    await ui.main(service_event)
    print("Verified", version, number, flush=True)


if __name__ == "__main__":
    pairs = int(sys.argv[5]) if len(sys.argv) > 5 else 2
    with (output / "prediction.csv").open("x", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(
            "pair version id fen move depth nodes forecast wall_ms engine_s controller_s".split()
        )

        def save(row):
            writer.writerow(row)
            handle.flush()

        for k in range(pairs):
            order = [(old_solver, (old_logic/"VERSION").read_text().strip()),
                     (candidate, (current/"VERSION").read_text().strip())]
            for root, version in order if k % 2 == 0 else reversed(order):
                asyncio.run(test(root, version, k, save))
