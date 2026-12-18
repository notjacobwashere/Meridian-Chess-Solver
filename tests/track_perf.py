"""Isolated A/B check of the tracking page, using Edge's main-thread counters.

python tests/track_perf.py RESULTS LOGIC_DIR ORIGINAL_SOLVER_DIR [passes] [seconds]
The old and new pages use the same harness, static video input, and engine service.
This measures renderer thread time, not whole-machine power or compositor costs.
"""

import asyncio
import csv
import sys
from pathlib import Path

import ui_flow as ui

candidate = ui.ROOT
control = Path(sys.argv[3]).resolve()
pairs = int(sys.argv[4]) if len(sys.argv) > 4 else 3
duration = float(sys.argv[5]) if len(sys.argv) > 5 else 5.0


async def measure(page):
    async def wait(expression):
        await page.wait_for_function("() => !!(" + expression + ")", timeout=30000)

    async def click(selector):
        await page.locator(selector).first.click(timeout=6000)

    await wait("board && !busy && result?.done")
    await page.evaluate("prefs.auto=false; prefs.thinkAhead=false; change('new')")
    await wait("!waiting && !busy && board.ply===0")
    await ui.init_video(page, click, wait)
    await click("#chooseShare")
    await wait("!$('shareSetup').hidden && !$('crop').hidden && !$('follow').disabled")
    await page.select_option("#shareSide", "w")
    await click("#follow")
    await click("#hud")
    await wait(
        "$('hud').textContent==='HUD on' && $('shareStatus').textContent==='Following board'"
    )
    await page.evaluate("""()=>{
        clearInterval(repeat);
        window.startBoard={...remote};
        window.meterReads=0; window.tinyReads=0;
        const read=CanvasRenderingContext2D.prototype.getImageData;
        CanvasRenderingContext2D.prototype.getImageData=function(...args) {
            if (args[2]===64 && args[3]===64) tinyReads++; else meterReads++;
            return read.call(this,...args);
        };
        window.restartFeed=()=>{
            clearInterval(repeat);
            paint();
            const frame=document.createElement("canvas");
            frame.width=feed.width;
            frame.height=feed.height;
            frame.getContext('2d').drawImage(feed,0,0);
            const ctx=feed.getContext('2d');
            repeat=setInterval(()=>ctx.drawImage(frame,0,0),100);
        };
        window.sampleCounts=()=>[meterReads,tinyReads,hudLog.length,$('capture').getVideoPlaybackQuality().totalVideoFrames];
    }""")
    cdp = await page.context.new_cdp_session(page)
    await cdp.send("Performance.enable")

    async def marks():
        counters = await page.evaluate("sampleCounts()")
        perf = await cdp.send("Performance.getMetrics")
        return counters, {r["name"]: r["value"] for r in perf["metrics"]}

    async def measure_step(workload):
        await asyncio.sleep(0.5)
        counts, before = await marks()
        await asyncio.sleep(duration)
        end, after = await marks()
        assert await page.evaluate(
            "board.ply===0 && !busy && !requests.some(m=>m.action==='start')"
        )
        reads, tiny, hud, frames = [a - b for a, b in zip(end, counts)]
        version = "2.2" if ui.ROOT == candidate else "2.1"
        if workload == "hold" and version == "2.2":
            assert reads == tiny == 0, (reads, tiny)
            assert await page.evaluate("$('shareStatus').textContent==='Waiting for drop'")
        if workload == "paused":
            assert reads == hud == 0
        elif duration >= 2:
            assert hud > 0
        if workload in ("hold", "live"):
            assert frames > duration * 5

        def delta(metric):
            return round(1000 * (after[metric] - before[metric]), 4)

        row = [
            index,
            version,
            workload,
            delta("Timestamp"),
            delta("ThreadTime"),
            delta("TaskDuration"),
            delta("ScriptDuration"),
            reads,
            tiny,
            hud,
            frames,
        ]
        writer.writerow(row)
        file.flush()
        print(*row, flush=True)

    await measure_step("still")
    await page.evaluate("restartFeed()")
    await measure_step("live")
    await page.evaluate("physicalDown=true;advance('e2','e3');restartFeed()")
    await wait("$('shareStatus').textContent==='Waiting for drop'")
    await measure_step("hold")
    await page.evaluate("remote={...startBoard};physicalDown=false;restartFeed()")
    await wait("$('shareStatus').textContent==='Following board'")
    await click("#holdShare")
    await wait("$('shareStatus').textContent==='Tracking paused'")
    await page.evaluate("clearInterval(repeat)")
    await measure_step("paused")
    await click("#endShare")
    await cdp.detach()


if __name__ == "__main__":
    ui.exercise = measure
    with (ui.OUT / "tracking.csv").open("x", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(
            "pair version state wall_ms thread_ms tasks_ms script_ms reads probes hud frames".split()
        )
        for index in range(pairs):
            for source in [control, candidate] if index % 2 == 0 else [candidate, control]:
                ui.ROOT = source
                asyncio.run(ui.main())
