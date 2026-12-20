"""Edge end-to-end tests, with exactly the same embedded Python service as the desktop host."""

from pathlib import Path
import asyncio
import json
import sys
import tempfile
import os
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.mkdtemp())
OUT.mkdir(parents=True, exist_ok=True)
LOGIC = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else ROOT / "logic"


async def exercise(page):
    async def until(js):
        for _ in range(220):
            if await page.evaluate(js):
                return
            await asyncio.sleep(0.1)
        raise AssertionError("Timed out: " + js)

    async def click(selector):
        await page.locator(selector).first.click(timeout=6000)

    async def drag(src, dst):
        a = await page.locator(src).first.bounding_box()
        b = await page.locator(dst).first.bounding_box()
        await page.mouse.move(a["x"] + a["width"] / 2, a["y"] + a["height"] / 2)
        await page.mouse.down()
        await page.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2, steps=10)
        await page.mouse.up()

    async def shot(name):
        await page.screenshot(path=OUT / (name + ".png"), full_page=True, animations="disabled")

    async def load_game(text):
        await click("#import")
        await page.fill("#notation", text)
        await click("#load")
        await until("!waiting && !document.querySelector('#modal').open")

    await until("board && !busy && document.querySelectorAll('.line').length===3")
    if "--adaptive" in sys.argv:
        await adaptive_checks(page,click,until,shot,load_game)
        return
    if "--book-share" in sys.argv:
        await opening_hud(page,click,until,shot)
        return
    if "--companion" in sys.argv:
        await companion_checks(page,click,until,shot,load_game)
        return
    if "--checks" in sys.argv:
        await page.evaluate("prefs.mode='maximum';prefs.duration=2; prefs.infinite=false; prefs.auto=true; change('new')")
        await until("!busy && !waiting && result?.done && !$('positionChecks').hidden")
        assert await page.evaluate("result.review?.checked===3 && result.trend?.run>0")
        await click("#positionChecks")
        assert await page.locator(".checkResults").get_by_text("Immediate replies").count() == 1
        await shot("position-checks")
        await click("#close")
        await click("#book")
        await until("!$('bookHere').hidden")
        await shot("opening-here")
        await click('#bookHere button[data-move="e2e4"]')
        await until("!waiting && board.moves[0].uci==='e2e4'")
        await page.select_option("#analyzeSide", "w")
        await click("#book")
        await until("$('matches').children.length>1")
        assert await page.evaluate("$('bookHere').hidden")
        await click("#close")
        await click("#settings")
        await click("#engineTab")
        await click("#tableOptions summary")
        await click("#packCheck")
        await until("!$('packInstall').hidden || packState.phase==='ready'")
        assert await page.evaluate("packState.pack==='rook'")
        await shot("endgame-tables")
        if await page.evaluate("packState.phase==='plan'"):
            await click("#packCancel")
            await until("packState.phase==='idle'")
        await click("#close")
        print("PASS real Maximum checks, in-place opening moves, filtered turn and local endgame installer plan.")
        return
    if "--vision-bench" in sys.argv:
        original = Path(sys.argv[sys.argv.index("--vision-bench") + 1]).read_text(encoding="utf-8")
        await page.evaluate("()=>{window.testFrames=[];" + original.replace("const BoardVision =", "window.BaselineVision =") + "\n}")
        suite = (ROOT/"tests/vision_cases.js").read_text(encoding="utf-8")
        samples = await page.evaluate(suite.replace("const start = performance.now();", "testFrames.push(data); const start = performance.now();"))
        assert samples["count"] == 108 and not samples["errors"], samples
        report = await page.evaluate((ROOT/"tests/vision_perf.js").read_text(encoding="utf-8"))
        (OUT/"vision.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print("PASS", report)
        return
    if "--sharing" in sys.argv:
        await page.evaluate("prefs.mode='light';change('new')")
        await until("!waiting && !busy && result?.done")
        await share_checks(page, click, until, shot)
        return
    if "--promotion" in sys.argv:
        await promotion_checks(page, click, until, shot)
        return
    if "--capture" in sys.argv:
        await reader_checks(page, click, until, shot)
        return
    reading = await page.evaluate((ROOT/"tests/vision_cases.js").read_text(encoding="utf-8"))
    assert not reading["errors"], reading["errors"][:6]
    print(f"PASS {reading['count']} generated boards across sizes, themes, positions and orientations.",flush=True)
    if "--vision" in sys.argv:
        return
    assert await page.evaluate(
        "window.appearance==='appearance:dark' && getComputedStyle(document.documentElement).colorScheme==='dark'"
    )
    await shot("analysis")
    assert await page.title() == "Meridian Chess Solver"
    await click("#import")
    await page.fill("#notation", "8/8/8/8/8/8/8/8 w - - 0 1")
    await click("#load")
    await until("document.querySelector('#err').innerText.length>0")
    await click("#close")
    assert await page.locator(".line").count() == 3
    await click("#prev")
    await until("board.ply===9")
    await click("#next")
    await until("board.ply===10 && !busy && $('status').innerText==='Saved result'")
    assert await page.locator(".line").count() == 3
    await click("#first")
    await until("board.ply===0")
    await click("#practice")
    await click("#fromBoard")
    await until("game==='practice'")
    assert await page.locator("#moves button").count() == 0
    assert await page.is_disabled("#next")
    await click("#exitPractice")
    await click("#last")
    await until("board.ply===10 && !busy")
    await click("[data-mode=light]")
    await page.select_option("#widthChoice", "1")
    await until("!busy && result?.rows.length===1")
    await shot("focus")
    await page.select_option("#widthChoice", "3")
    await until("!busy && result?.rows.length===3")
    for w, h in [(780, 820), (1024, 720), (430, 820)]:
        await page.set_viewport_size({"width": w, "height": h})
        await shot("layout-" + str(w))
        assert await page.evaluate("document.body.scrollWidth<=innerWidth")
    await page.set_viewport_size({"width": 1330, "height": 900})
    await click("#settings")
    await page.wait_for_timeout(250)
    await until("window.logicVersion && $('poweredInfo').textContent.includes(window.logicVersion)")
    assert await page.locator("#poweredInfo").inner_text() == "Powered by Meridian Logic v" + (LOGIC/"VERSION").read_text().strip()
    await shot("settings")
    await click("#engineTab")
    assert await page.locator("#threads").is_visible()
    await page.wait_for_timeout(270)
    await shot("engine-settings")
    await page.keyboard.press("ArrowRight")
    assert await page.locator("#maximumPage").is_visible()
    assert await page.locator("#maximumPage input:checked").count() == 11
    await page.keyboard.press("ArrowRight")
    assert await page.locator("#updatesPage").is_visible()
    await until("!$('checkUpdates').disabled")
    assert await page.is_checked("#autoSetup") and not await page.is_checked("#checkOnStart")
    assert await page.locator("#logicVersion").inner_text() == "v" + (LOGIC/"VERSION").read_text().strip()
    await click("#updatesTab")
    await page.wait_for_timeout(270)
    await shot("updates")
    await click("#checkOnStart")
    assert not await page.is_checked("#autoInstall")
    await click("#autoInstall")
    assert await page.evaluate("updateLog.at(-1)==='prefs:111'")
    await click("#checkOnStart")
    assert await page.is_disabled("#autoInstall") and not await page.is_checked("#autoInstall")
    await click("#checkOnStart")
    await click("#autoSetup")
    assert await page.evaluate("updateLog.at(-1)==='prefs:010'")
    await click("#autoSetup")
    await click("#repairUpdate")
    assert await page.locator("#confirmUpdate").is_visible()
    await click("#backUpdate")
    await click("#checkUpdates")
    assert await page.locator("#installUpdates").is_visible()
    assert "v1.7" in await page.locator("#solverNew").inner_text()
    await click("#installUpdates")
    await until("$('updateMeter').value===55")
    await click("#cancelUpdate")
    await page.evaluate("pushUpdate({phase:'error',note:'Signature check failed.'})")
    assert "Signature" in await page.locator("#updateDetails").inner_text()
    await page.evaluate("pushUpdate({pending:true,available:false,nextLogic:'v2.3',nextSolver:'v1.7',phase:'installed',restore:true,note:''})")
    await click("#restartUpdates")
    await click("#backUpdate")
    assert await page.evaluate("!updateLog.includes('restart')")
    await click("#restoreUpdate")
    await click("#backUpdate")
    await page.set_viewport_size({"width":430,"height":760})
    await shot("updates-small")
    assert await page.evaluate("$('modal').scrollWidth <= $('modal').clientWidth")
    await page.set_viewport_size({"width":1330,"height":900})
    await page.evaluate("pushUpdate({pending:false,available:false,phase:'current',restore:false})")
    await click("#generalTab")
    print("PASS Settings tabs, keyboard controls, update preferences, manual checks, progress, errors, cancellation, restart and restore prompts.")
    await click("#auto")
    await page.select_option("#appearance", "light")
    await page.select_option("#arrowsPref", "three")
    await click("#saveSettings")
    await until("document.querySelectorAll('#arrows path').length===3")
    assert await page.evaluate("getComputedStyle(document.documentElement).colorScheme==='light'")
    await until("document.querySelectorAll('#arrows circle').length===3")
    assert await page.evaluate("Array.from(document.querySelectorAll('#arrows circle')).reverse().every((el,i)=>el.dataset.target===result.rows[i].uci.slice(2,4))")
    await shot("light")
    await click(".inspect")
    await until("document.querySelectorAll('#mini .cell').length===64")
    await click("#later")
    await shot("continuation")
    await click("#add")
    await until("!waiting && board.ply===12")
    await click("#prev")
    await until("board.ply===11")
    await click("#next")
    await until("board.ply===12")
    await click("#flip")
    await until("document.querySelector('.cell').dataset.square==='h1'")
    await click("#flip")
    await click("#book")
    await page.fill("#lookup", "najdorf")
    await until("document.querySelector('#matches').innerText.includes('B90')")
    await click("#matches button")
    await until("!waiting && board.opening?.[0]==='B90'")
    await click("#note")
    await page.fill("#noteText", "Compare 6. Bg5 with 6. Be3")
    await click("#record")
    await until("board.pgn.includes('{ Compare 6. Bg5')")
    await page.reload()
    await until("board?.opening?.[0]==='B90' && board.comment.includes('6. Bg5')")
    assert await page.evaluate("window.appearance==='appearance:light'")
    await click("#settings")
    await page.select_option("#appearance", "dark")
    import base64

    png = base64.b64decode(
        await page.evaluate(
            "()=>{const c=document.createElement('canvas');c.width=c.height=48;c.getContext('2d').fillRect(12,12,24,24);return c.toDataURL().split(',')[1]}"
        )
    )
    pieces = [
        {"name": color + kind + ".png", "mimeType": "image/png", "buffer": png}
        for color in "wb"
        for kind in "KQRBNP"
    ]
    await page.set_input_files("#pieceFiles", pieces[:3])
    await until("$('err').textContent.includes('12 files')")
    await page.set_input_files("#pieceFiles", pieces)
    await until("$('pieceName').textContent==='Custom pieces'")
    await click("#saveSettings")
    await until("document.querySelectorAll('#squares img.man').length>0")
    await page.reload()
    await until(
        "board && window.appearance==='appearance:dark' && document.querySelectorAll('#palette img.man').length===12"
    )
    await click("#settings")
    await click("#pieceReset")
    await click("#saveSettings")
    await until(
        "!customSet && !localStorage.getItem('pieceSet') && document.querySelectorAll('#palette svg.man').length===12"
    )
    print(
        "PASS dark default, light and dark persistence, incomplete PNG rejection, local set import, reload and reset."
    )
    await click("#new")
    await click("#reset")
    await until("!waiting && board.ply===0")
    await page.focus("[data-square=a2]")
    await page.keyboard.press("ArrowLeft")
    assert await page.evaluate("document.activeElement.dataset.square==='a2'")
    for key in ["ArrowRight"] * 4 + ["Enter", "ArrowUp", "ArrowUp", "Space"]:
        await page.keyboard.press(key)
    await until("board.ply===1 && board.moves[0].uci==='e2e4'")
    assert await page.evaluate("document.activeElement.dataset.square==='e4'")
    await click("#prev")
    await until("board.ply===0")
    await page.evaluate('''() => {
        window.moveAnimations=[]
        const animate=Element.prototype.animate
        Element.prototype.animate=function(...args){
          if(this.matches('#squares .man')) moveAnimations.push(this.parentElement.dataset.square)
          return animate.apply(this,args)
        }
    }''')
    await drag("[data-square=e2]", "[data-square=e4]")
    await until("board.ply===1&&board.fen.includes(' e3 ')")
    await click("[data-square=c7]")
    await click("[data-square=c5]")
    await until("board.ply===2")
    await click("#prev")
    await until("board.ply===1")
    await drag("[data-square=e7]", "[data-square=e5]")
    await until("board.ply===2&&board.moves[1].other.length===1")
    assert await page.evaluate("moveAnimations.join(',')==='e4,c5,c7,e5'"), await page.evaluate('moveAnimations')
    print("PASS prediction rings and drag, click and undo animations.")
    await click(".branch")
    await click(".branchlist button:last-child")
    await until("board.moves[1].uci==='c7c5'")
    await click("#export")
    await click("#pgn")
    assert "( 1... e5 )" in await page.input_value("#notation")
    await click("#close")
    await click("#edit")
    await click("#clear")
    await until("document.querySelector('#validation').classList.contains('bad')")
    assert await page.is_disabled("#apply")
    await drag('[data-piece="K"]', "[data-square=e1]")
    await drag('[data-piece="k"]', "[data-square=e8]")
    await drag('[data-piece="R"]', "[data-square=h1]")
    await click("#editDetails summary")
    await click("#K")
    await page.select_option("#side", "b")
    await until("!document.querySelector('#apply').disabled")
    await click("#back")
    assert await page.input_value("#side") == "w"
    await click("#forward")
    assert await page.input_value("#side") == "b"
    await until("!document.querySelector('#apply').disabled")
    await shot("editor")
    await click("#apply")
    await until("game==='study'&&board.fen.includes(' b K ')")
    await click("#import")
    await page.fill("#notation", "8/8/8/8/8/8/8/8 w - - 0 1")
    await click("#load")
    await until("document.querySelector('#err').innerText.length>0")
    await click("#close")
    await load_game("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1")
    await drag("[data-square=e1]", "[data-square=g1]")
    await until("pieces.f1==='R' && pieces.g1==='K' && board.ply===1")
    await drag("[data-square=e8]", "[data-square=c8]")
    await until("pieces.d8==='r' && pieces.c8==='k' && board.ply===2")
    await load_game("8/P6k/8/8/8/8/8/4K3 w - - 0 1")
    await drag("[data-square=a7]", "[data-square=a8]")
    await click(".promotion button[title=knight]")
    await until("board.end.includes('Insufficient')")
    await load_game("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 4")
    await drag("[data-square=e5]", "[data-square=d6]")
    await until("board.ply===1 && !pieces.d5")
    await load_game("1. f3 e5 2. g4 Qh4# 0-1")
    await until("board.end.includes('Checkmate')")
    assert await page.is_disabled("#run")
    # A verified mate should be visible in study. Practice should use the
    # sole legal reply without exposing an invented score or an engine hint.
    await load_game("r2k1bnr/p1pp1Bpp/1p6/4N1q1/3p4/2P5/PP2QPbP/RN2K2R w KQ - 0 11")
    await page.select_option("#widthChoice","1")
    await click("[data-mode=balanced]")
    await click("#run")
    await until("!busy && result?.proof?.replies===3 && result.best==='e5c6'")
    assert "Mate verified" in await page.inner_text("#rows .detail")
    assert "3 legal replies" in await page.get_attribute("#rows .value","title")
    await shot("verified")
    await click("#rows .inspect")
    await until("$('defenseChoice')?.options.length===3")
    for i in range(3):
        await page.select_option("#defenseChoice",str(i))
        await until("$('steps').lastElementChild.textContent.endsWith('#')")
        assert await page.evaluate("$('steps').children[2].classList.contains('focus')")
        assert await page.evaluate("""$('defenseChoice').selectedOptions[0].text ===
            $('steps').children[2].textContent+' → '+$('steps').lastElementChild.textContent""")
    await until("getComputedStyle($('modal')).opacity==='1'")
    await shot("defenses")
    await click("#steps button:last-child")
    await click("#add")
    await until("board.end.includes('Checkmate') && board.ply===3")
    await page.select_option("#widthChoice","3")
    await load_game("7k/8/6K1/8/8/8/8/7R b - - 0 1")
    await click("#practice")
    await click("#fromBoard")
    await until("game==='practice' && board.ply===1 && board.moves[0].uci==='h8g8'")
    assert await page.locator(".line").count() == 0
    await click("#exitPractice")
    print("PASS verified mate, every legal defense, forced practice response and hidden analysis.")
    await click("[data-mode=light]")
    await click("#practice")
    await click("#asB")
    await click("#fromStart")
    await until("game==='practice' && board.ply===1 && board.turn==='b'")
    assert await page.locator(".line").count() == 0
    await shot("practice")
    await click("#exitPractice")
    await click("[data-mode=maximum]")
    await until("!busy && !prefs.auto && !$('advancedSettings').hidden")
    await click("#advancedSettings")
    assert await page.locator("#maximumPage").is_visible()
    assert await page.locator("#maximumPage input:checked").count() == 11
    assert await page.evaluate("""$('maxSummary').textContent.includes('11 of 11') &&
        $('maxEnableAll').disabled && $('advancedSettings').getAttribute('aria-label').includes('11 of 11')""")
    await shot("maximum-settings")
    await page.set_viewport_size({"width": 390, "height": 740})
    await shot("maximum-small")
    assert await page.evaluate("""$('saveSettings').getBoundingClientRect().bottom <=
      Math.min(innerHeight, $('modal').getBoundingClientRect().bottom)""")
    assert await page.evaluate("$('modal').scrollWidth <= $('modal').clientWidth && all('#settingsTabs button').every(b=>b.scrollWidth<=b.clientWidth)")
    await page.set_viewport_size({"width": 1330, "height": 900})
    for choice in ("Parallel", "Tables", "Verify", "Early", "Reuse", "Ahead"):
        await click("#max"+choice)
    await click("#maxChecksTab")
    await shot("maximum-checks")
    for choice in ("Tactical", "Material", "Stability", "Endings", "Transpositions"):
        await click("#max"+choice)
    assert await page.evaluate("""$('maxSummary').textContent.includes('0 of 11') &&
      !$('maxEnableAll').disabled && $('maxEarlyInfo').textContent.includes('only legal reply')""")
    await click("#saveSettings")
    await until("maxKeys.every(k => !prefs.maximum[k]) && engineThreads()===1 && !persistStudies() && !mayForecast()")
    await page.reload()
    await until("board && !busy && prefs.mode==='maximum' && maxKeys.every(k=>!prefs.maximum[k])")
    await page.fill("#duration","1")
    await page.press("#duration","Tab")
    await until("prefs.duration===1")
    await click("#run")
    await until("!busy && result?.done && result.threads===1 && !result.cached && !result.proof")
    assert await page.evaluate("$('advancedSettings').getAttribute('aria-label').includes('0 of 11')")
    assert await page.evaluate("Object.values(jobSettings().advanced).every(v=>v===false) && results.size===0")
    await click("[data-mode=light]")
    assert await page.evaluate("engineThreads()===defaultThreads && Object.values(jobSettings().advanced).every(Boolean) && !mayForecast()")
    await click("[data-mode=maximum]")
    await click("#advancedSettings")
    await click("#maxEnableAll")
    await click("#close")
    assert await page.evaluate("maxKeys.every(k=>!prefs.maximum[k])")
    await click("#advancedSettings")
    await click("#maxEnableAll")
    await click("#saveSettings")
    await until("maxKeys.every(k=>prefs.maximum[k]) && engineThreads()===defaultThreads && mayForecast()")
    await click("#quickAuto")
    await until("result?.done && forecasting && !$('stopAhead').hidden")
    await click("#quickAuto")
    await until("!forecasting && !busy && !prefs.auto")
    await shot("maximum")
    print("PASS Maximum default-on switches, narrow layout, apply, cancel, persistence, one thread, mode isolation and reset.")
    await click("#infinite")
    await click("#advancedSettings")
    assert await page.evaluate("$('maxDetails').textContent.includes('Unlimited starts fresh')")
    await click("#close")
    await click("#run")
    await until("busy && result && result.seconds>1")
    await click("#run")
    await until("!busy && document.querySelector('#status').innerText==='Stopped'")
    await click("#run")
    await click("#first")
    await until("!busy && board.ply===0 && !result")
    await page.wait_for_timeout(500)
    assert await page.locator(".line").count() == 0
    # A remembered Unlimited setting must not prevent caching shorter modes.
    await click("[data-mode=light]")
    await click("#quickAuto")
    await until("!busy && result?.done && prefs.infinite && prefs.mode==='light'")
    await click("#next")
    await until("board.ply===1")
    await click("#prev")
    await until("board.ply===0 && !busy && $('status').innerText==='Saved result'")
    await click("#run")
    await until("busy && $('status').innerText==='Analyzing'")
    await until("!busy && result?.done && $('status').innerText==='Complete'")
    # Longer completed analysis can serve shorter automatic revisits of the
    # identical history. Explicit Analyze again must still spend fresh time.
    await click("[data-mode=balanced]")
    await until("!busy && result?.done && result.seconds>2.7")
    await page.evaluate("window.savedKey=result.key; window.savedLines=JSON.stringify(result.rows); window.savedSeconds=result.seconds")
    await click("#next")
    await until("board.ply===1")
    await click("[data-mode=light]")
    await until("prefs.mode==='light' && result?.done && !busy")
    await click("#prev")
    await until("board.ply===0 && !busy && result?.key===key && result.seconds===savedSeconds && JSON.stringify(result.rows)===savedLines && $('status').innerText.startsWith('Saved · ')")
    await click("#run")
    await until("busy")
    await until("!busy && result?.done && result.key!==savedKey && result.seconds<1.3")
    # Filter applies to automatic and manual starts, cache hits and changed modes.
    await page.select_option("#analyzeSide", "b")
    await until("skipTurn() && !busy && !result && $('run').disabled")
    await page.press("#reasoning", "ArrowRight")
    await until("prefs.mode==='balanced' && !busy")
    await page.press("#reasoning", "End")
    await until("prefs.mode==='maximum' && !busy")
    await click("#flip")
    await page.reload()
    await until("board && skipTurn() && !busy && !result && prefs.side==='b'")
    await click("#next")
    await until("busy && result && board.turn==='b'")
    await click("#settings")
    await page.select_option("#sidePref", "w")
    await click("#saveSettings")
    await until("skipTurn() && !busy && !result && !$('arrows').childElementCount")
    await page.wait_for_timeout(300)
    assert await page.is_disabled("#run")
    await page.press("#reasoning", "Home")
    await until("prefs.mode==='light'")
    await click("#prev")
    await until("board.turn==='w' && !busy && result?.done")
    await shot("slider")
    await share_checks(page, click, until, shot)
    await page.reload()
    await until("board && !busy")
    await reader_checks(page, click, until, shot)
    await page.select_option("#analyzeSide", "w")
    await load_game("4k3/7p/6p1/p6P/8/8/8/4K3 b - - 0 13")
    await until("board.turn==='b' && skipTurn() && !busy")
    await drag("[data-square=g6]", "[data-square=h5]")
    await until("board.turn==='w' && board.moves[0].uci==='g6h5'")
    await click("#prev")
    await until("board.turn==='b' && skipTurn()")
    await click("[data-square=a5]")
    await click("[data-square=a4]")
    await until("board.turn==='w' && board.moves[0].uci==='a5a4'")
    print("PASS Black capture by dragging and pawn move by clicking under White-only analysis.")
    await load_game("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
    await page.evaluate("""() => {
      window.paths=[]
      const animate=Element.prototype.animate
      Element.prototype.animate=function(frames, opts){
        if(this.matches('#squares .man')) window.paths.push(frames[0].transform)
        return animate.call(this,frames,opts)
      }
    }""")
    await drag("[data-square=e7]", "[data-square=e5]")
    await until("board.ply===1 && board.moves[0].uci==='e7e5'")
    assert await page.evaluate("Math.abs(parseFloat(window.paths[0].split(',')[1]))>100")
    await click("#prev")
    await until("board.ply===0 && board.turn==='w' && !!pieces.e7 && !waiting")
    await click("#next")
    await until("board.ply===1 && !!pieces.e5 && !waiting")
    await page.select_option("#analyzeSide", "b")
    await click("[data-square=d2]")
    await click("[data-square=d4]")
    await until("board.turn==='b' && !!pieces.d4 && !waiting")
    await click("[data-square=c2]")
    await click("[data-square=c4]")
    await until("board.turn==='b' && !!pieces.c4 && !waiting")
    await click("#prev")
    await until("board.ply===2 && !!pieces.c2 && !waiting")
    print("PASS Both colors out of turn, drag slide, undo and redo.")
    await page.select_option("#analyzeSide", "both")
    await click("[data-mode=light]")
    if await page.is_checked("#quickAuto"):
        await click("#quickAuto")
    await load_game("1. d4 d5 2. c4 e6 3. Nc3 *")
    await click("#settings")
    await click("#engineTab")
    assert await page.is_checked("#rememberAnalysis")
    assert not await page.is_checked("#thinkAhead")
    await click("#clearAnalysis")
    await until("$('clearAnalysis').textContent==='Cleared'")
    await click("#thinkAhead")
    await shot("engine-v2")
    await click("#saveSettings")
    await click("#quickAuto")
    await until("result?.done && !busy && forecasting && !$('stopAhead').hidden")
    await click("#stopAhead")
    await until("!forecasting && !busy && result?.done && !$('status').hidden")
    await click("#run")
    await until("result?.done && !busy && forecasting")
    await click("#rows .playmove")
    await until("board.ply===6 && !busy && result?.predicted && result.done")
    previous = await page.evaluate("result.rows")
    await click("#settings")
    await click("#engineTab")
    await click("#thinkAhead")
    await click("#saveSettings")
    await page.reload()
    await until("board?.ply===6 && result?.cached && !busy")
    assert await page.evaluate("result.rows") == previous
    await click("#run")
    await until("busy && $('status').textContent==='Analyzing'")
    await until("!busy && result?.done && !result.cached")
    await click("#settings")
    await click("#engineTab")
    await click("#clearAnalysis")
    await until("$('clearAnalysis').textContent==='Cleared'")
    await click("#rememberAnalysis")
    await click("#saveSettings")
    await page.reload()
    await until("board?.ply===6 && result?.done && !busy && !result.cached && !prefs.rememberAnalysis")
    print("PASS Exact prediction adoption, persistent verified continuations, fresh reanalysis, clear and opt-out.")
    for w, h in [(1920, 1080), (1260, 720), (1024, 768), (780, 840), (430, 890)]:
        await page.set_viewport_size({"width": w, "height": h})
        await page.wait_for_timeout(120)
        assert await page.evaluate("document.body.scrollWidth<=innerWidth"), w
        assert await page.evaluate("Math.abs($('board').offsetWidth-$('board').offsetHeight)<2")
    print(
        "UI PASS: branding, saved results after unlimited mode, manual recomputation, "
        "invalid import recovery, practice spoilers, focus, opening library, notes, reload, "
        "searches, variation preview, keyboard navigation, drag, castling, promotion, "
        "en passant, branches, editor undo/redo, import/export, practice, stop and reflow."
    )


async def companion_checks(page,click,until,shot,load_game):
    assert await page.evaluate("prefs.resources==='adaptive' && result.book==='smart' && board.ply===0 && result.best==='e2e4' && result.nodes===0")
    await shot('smart-book')
    await click('#book')
    await page.fill('#lookup','Najdorf')
    await until("document.querySelector('#matches .saveOpening') && $('matches').innerText.includes('B90')")
    await click('#matches .saveOpening')
    await click('#onlySaved')
    assert await page.locator('.savedOpeningRow').count()==1
    await page.select_option('#repSide','b')
    assert await page.locator('.savedOpeningRow').count()==0
    await page.select_option('#repSide','w')
    await until("!!document.querySelector('.savedOpeningRow .saveOpening')")
    await shot('saved-opening')
    await click('#close')
    await click('#settings')
    await click('#engineTab')
    await click('#usageView')
    await until("$('usagePanel').innerText.includes('Asleep')")
    await page.wait_for_timeout(1150)
    await shot('usage')
    await page.select_option('#bookMode','choose')
    await page.select_option('#resources','efficient')
    await click('#saveSettings')
    await until("result?.book==='choose' && !busy")
    assert await page.evaluate("!$('arrows').querySelector('circle') && !mayForecast()")
    await click('#bookMoves')
    await until("document.querySelectorAll('.openingPick').length===20")
    await page.evaluate("""()=>{
        window.originalStore=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
            if(k==='openingRepertoire')throw new DOMException('full','QuotaExceededError');
            return originalStore.call(this,k,v);
        };
    }""")
    await click('.starMove[data-uci="d2d4"]')
    assert await page.evaluate("""$('err').textContent.includes('Could not save') &&
        document.querySelector('.starMove[data-uci="d2d4"]').getAttribute('aria-pressed')==='false'""")
    await page.evaluate("()=>{ Storage.prototype.setItem=originalStore; delete window.originalStore; }")
    await click('.starMove[data-uci="d2d4"]')
    assert await page.evaluate("""!$('err').textContent &&
        document.querySelector('.starMove[data-uci="d2d4"]').getAttribute('aria-pressed')==='true'""")
    await shot('repertoire')
    await click('.openingPick[data-uci="e2e4"]')
    await until("board.ply===1 && result?.book==='choose'")
    await click('#whyMove')
    await until("!!document.querySelector('#facts ul')")
    await shot('why')
    await click('#close')
    await click('#prev')
    await until("board.ply===0 && result?.book==='choose' && !!document.querySelector('.favorited')")
    await click('#compareMove')
    await until("!$('judgeMove').disabled")
    await page.select_option('#candidateMove','g2g4')
    await click('#judgeMove')
    await until("!!document.querySelector('#comparison .pairLine') && !$('judgeMove').disabled")
    await shot('compare')
    await click('#close')
    await page.evaluate("prefs.mode='light';modes()")
    await click('#run')
    await until("result?.done && !result.book && !busy && result.nodes>0")
    await click('#settings')
    await click('#engineTab')
    await click('#usageView')
    await until("!$('usagePanel').innerText.includes('Asleep') && document.querySelectorAll('#usagePanel b')[2].textContent!=='–'")
    await click('#close')
    await page.evaluate("prefs.auto=false;save();modes()")
    await load_game("1. f3 e5 2. g4 Qh4# 0-1")
    await until("board.end && !$('reviewGame').hidden")
    await click('#reviewGame')
    await click('#judgeGame')
    await until("$('judgeGame').textContent==='Review again'")
    assert await page.evaluate("document.querySelectorAll('#gradeList details').length===4 && !$('drill').hidden")
    await shot('game-review')
    await page.evaluate("""()=>{
        window.originalStore = Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v) {
            if(k==='meridianLessons')throw new DOMException('full','QuotaExceededError');
            return originalStore.call(this,k,v);
        };
    }""")
    await click('#saveLessons')
    assert await page.evaluate("$('saveLessons').textContent!=='Saved locally' && $('err').textContent.includes('Could not save')")
    await page.evaluate("()=>{ Storage.prototype.setItem=originalStore; delete window.originalStore; }")
    await click('#saveLessons')
    assert await page.evaluate("$('saveLessons').textContent==='Saved locally' && !$('err').textContent")
    await click('#drill')
    assert await page.locator('.quizBoard span').count()==64
    await click('.answerChoices button')
    await shot('training')
    await click('#close')
    await page.select_option('#analyzeSide','w')
    await click('#reviewGame')
    await click('#judgeGame')
    await until("$('judgeGame').textContent==='Review again'")
    assert await page.evaluate("document.querySelectorAll('#gradeList details').length===2 && !$('savedDrill').hidden")
    await click('#clearDrill')
    await click('#close')
    await page.evaluate("prefs.auto=true; prefs.side='both';prefs.bookMode='smart';change('new')")
    await until("board.ply===0 && result?.done")
    await page.set_viewport_size({"width":430, "height":880})
    await shot('small-book')
    assert await page.evaluate('document.body.scrollWidth<=innerWidth')
    await click('#settings')
    await click('.hudConfig summary')
    await page.select_option('#hudSize','120')
    await page.select_option('#hudPlacement','bl')
    await page.select_option('#hudOpacity','70')
    await page.select_option('#hudDetail','history')
    await shot('hud-settings')
    await click('#saveSettings')
    assert await page.evaluate("prefs.hudDetail==='history' && prefs.hudPlacement==='bl' && prefs.hudOpacity==='70' && prefs.hudSize==='120'")
    print('PASS opening book, lazy engine, favorites, resources, reasons, raw calculations, CPU counters, comparison, review, filters, practice, saved lessons and narrow HUD preferences.',flush=True)


async def opening_hud(page,click,until,shot):
    await page.evaluate("""() => {
        Object.assign(prefs,{bookMode:'choose',mode:'light',resources:'efficient',hudDetail:'history',
                             hudOpacity:'70',hudSize:'120',hudPlacement:'bl'});
        save(); change('new');
    }""")
    await until("!waiting && !busy && result?.book==='choose'")
    await init_video(page,click,until)
    if "--callback-only" in sys.argv:
        await page.evaluate("Object.defineProperty($('capture'),'getVideoPlaybackQuality',{value:undefined})")
    await click("#chooseShare")
    await until("!$('shareSetup').hidden && !$('crop').hidden && !$('follow').disabled")
    await page.select_option("#shareSide","w")
    await click("#follow")
    await click("#hud")
    await page.evaluate("""()=>{window.lastCard=()=>{
        const s=hudLog.at(-1);
        return s?.startsWith('{') ? JSON.parse(s) : {};
    }}""")
    await until("lastCard().label==='Choose opening' && !lastCard().move")
    await click("#bookMoves")
    await until("!!document.querySelector('.openingPick:enabled') && hudLog.at(-1)==='hide'")
    assert await page.locator('.openingPick:enabled').count()==3
    await page.evaluate("window.chosen=result.rows[1].uci")
    await page.locator('.openingPick').nth(1).click()
    await until("lastCard().move===chosen && lastCard().detail.includes('Book d')")
    assert await page.evaluate("""board.ply===0 && lastCard().opacity===70 && lastCard().percent===120 &&
                                   lastCard().corner==='bl' && lastCard().history.length===1""")
    assert await page.evaluate("""document.querySelector('.line.leading').dataset.uci===chosen &&
        $('whyMove').textContent==='Why '+result.rows[1].san+'?' && result.best!==chosen""")
    await click('#whyMove')
    await until("!!document.querySelector('#facts ul')")
    assert await page.evaluate("requests.findLast(x=>x.action==='explain').lines[0][0]===chosen")
    await click('#close')
    await until("lastCard().move===chosen")
    await shot('opening-shared')
    await page.evaluate("""()=>{
        window.keep=hudLog.at(-1); window.beginHold=hudLog.length;
        window.snap={...remote}; physicalDown=true; advance('e2','e3');
    }""")
    await until("$('shareStatus').textContent==='Waiting for drop'")
    await page.wait_for_timeout(2600)
    await page.evaluate("advance('e3','e4')")
    await page.wait_for_timeout(900)
    assert await page.evaluate("""board.ply===0 && hudLog.length>=beginHold+3 &&
                             hudLog.slice(beginHold).every(x=>x===keep)""")
    # Stop the video on the hover square. A timer cannot certify a drop.
    await page.evaluate("clearInterval(repeat)")
    await page.wait_for_timeout(500)
    if "--callback-only" in sys.argv:
        await page.evaluate("physicalDown=false")
    else:
        # Let a late video frame arrive while the host is checking the button.
        # Stop on e3, then drop on e4. e3 must never reach the study.
        await page.evaluate("window.releaseDuringProbe=true")
        await until("window.hoverDelivered===true")
    await until("$('shareStatus').textContent==='Waiting for a fresh frame'")
    assert await page.evaluate("board.ply===0 && !lastCard().move && !requests.some(x=>x.action==='synchronize')")
    await page.evaluate("remote={...snap};mark='e2e4';advance('e2','e4');repeat=setInterval(paint,70)")
    await until("board.ply===1 && !busy && skipTurn() && lastCard().label==='Waiting'")
    assert await page.evaluate("board.moves.at(-1).uci==='e2e4' && !lastCard().move && !lastCard().history.length")
    await page.evaluate("advance('e7','e5');mark='e7e5';paint()")
    await until("board.ply===2 && result?.book==='choose' && lastCard().label==='Choose opening'")
    assert await page.evaluate("""!lastCard().move && !result.pick && !result.nodes &&
        !requests.some(q=>q.action==='ponder'||q.action==='start' && q.side!=='w')""")
    await click("#holdShare")
    assert await page.evaluate("hudLog.at(-1)==='off'")
    await click("#endShare")
    await page.evaluate("clearInterval(repeat)")
    print("PASS opening selection in shared board, no move injection, long hold, drop, filtered turn and pause.")


async def init_video(page, click, until):
    # A local canvas supplies a real video track. No user windows or picker permissions.
    await page.evaluate("""async()=>{
        const original=window.chrome.webview.postMessage;
        window.requests=[];window.hudLog=[];
        window.physicalDown=false;
        window.mark='';
        window.offset=160;
        window.rim=0;
        window.dots=[];
        window.outline='';
        window.contrastTile='';
        window.lifted='';
        window.smallShift=0;
        window.chrome.webview.postMessage=m=>{
          if(m.startsWith('autoplay:')) return original(m);
          if(m.startsWith('hud:')){
            hudLog.push(m.slice(4));
            if(m==='hud:arm')setTimeout(()=>dispatchNative({data:{type:'hud',state:'bound'}}),10);
            return;
          }
          if (m.startsWith('primary:')){
            const sample=Number(m.slice(8));
            if(window.releaseDuringProbe){
              window.releaseDuringProbe=false;
              const video=$('capture');
              video.requestVideoFrameCallback(()=>{
                physicalDown=false;
                window.hoverDelivered=true;
                window.dispatchNative({data:{type:'primary',sample,down:false}});
              });
              advance('e4','e3');
              return;
            }
            const down=physicalDown;
            setTimeout(()=>window.dispatchNative({data:{type:'primary',sample,down}}),window.guardDelay||0);
            return;
          }
          if(!m.startsWith('appearance:') && !m.startsWith('updates:'))requests.push(JSON.parse(m));
          original(m);
        };
        window.feed=document.createElement('canvas');
        feed.width=960; feed.height=640;
        const ctx=feed.getContext('2d');
        const images={};
        for(const ch of 'pbnrqkPBNRQK'){
            const image=new Image();
            image.src='data:image/svg+xml,'+encodeURIComponent(piece(ch).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" '));
            await image.decode();
            images[ch]=image;
        }
        window.remote=unpack(initial);
        window.flipped=false;
        window.paint=()=>{
          ctx.fillStyle='#242321';ctx.fillRect(0,0,feed.width,feed.height);
          if(rim){ctx.fillStyle='#404344';ctx.fillRect(offset-22,rim-22,684,684)}
          for(let i=0;i<64;i++){
            const row=Math.floor(i/8),col=i%8;
            const pos=files[flipped?7-col:col]+(flipped?row+1:8-row);
            ctx.fillStyle=(row+col)%2?'#739552':'#ebecd0';
            if(mark.includes(pos))ctx.fillStyle=(row+col)%2?'#b9cb42':'#f5f682';
            if(contrastTile===pos)ctx.fillStyle='#7599ce';
            const x=offset+col*80,y=rim+row*80;
            ctx.fillRect(x,y,80,80);
            if(remote[pos])ctx.drawImage(images[remote[pos]],x+smallShift+(lifted===pos?21:0),y,80,80);
            if(outline===pos){
              ctx.strokeStyle='white';ctx.lineWidth=5;ctx.strokeRect(x+2.5,y+2.5,75,75);
            }
            if(dots.includes(pos)){
              ctx.fillStyle='rgba(0,0,0,.18)';
              ctx.beginPath();ctx.arc(x+40,y+40,10,0,Math.PI*2);ctx.fill();
            }
            if(col===0||row===7){
              ctx.fillStyle=(row+col)%2?'#ebecd0':'#739552';
              ctx.font='bold 13px sans-serif';
              if(col===0)ctx.fillText(pos[1],x+2,y+13);
              if(row===7)ctx.fillText(pos[0],x+69,y+77);
            }
          }
        };
        window.advance=(a,b)=>{remote[b]=remote[a];delete remote[a];paint()};
        paint();
        window.repeat=setInterval(paint,70);
        navigator.mediaDevices.getDisplayMedia=async()=>{throw new DOMException("cancelled","NotAllowedError")};
    }""")
    await click("#share")
    await click("#chooseShare")
    await until("!$('shareError').hidden && !$('capture').srcObject")
    await page.evaluate("""()=>{ navigator.mediaDevices.getDisplayMedia=async opts=>{
       if(opts.audio!==false) throw Error("audio requested");
       window.videoTest=feed.captureStream(12);
       return videoTest;
    }}""")

async def share_checks(page, click, until, shot):
    await init_video(page, click, until)
    await click("#chooseShare")
    await until("!$('shareSetup').hidden && $('surface').width===960")
    await until("!$('crop').hidden && !$('follow').disabled")
    await until(
        "$('orientation').value==='auto' && $('shareSide').value==='auto' && $('shareSide').options[0].text.includes('White')"
    )
    # A fixed side is still available when physically rotating the board.
    await page.select_option("#shareSide", "w")
    rect = await page.locator("#surface").bounding_box()
    x, y, w, h = (rect[k] for k in ("x", "y", "width", "height"))
    await page.mouse.move(x + w / 6, y + 0.2)
    await page.mouse.down()
    await page.mouse.move(x + w * 5 / 6, y + h - 0.2, steps=8)
    await page.mouse.up()
    await until("!$('follow').disabled")
    await shot("share-setup")
    await click("#previewOnly")
    await until("$('holdShare').textContent==='Set up'")
    await click("#holdShare")
    await until("$('shareDialog').open && !$('follow').disabled")
    await page.select_option("#shareSide", "w")
    await click("#follow")
    await click("#hud")
    await until("$('hud').textContent==='HUD on' && hudLog.some(s=>s.startsWith('{'))")
    await page.evaluate("advance('e2','e4')")
    await until("board.ply===1 && skipTurn() && !result && !busy")
    await until("hudLog.at(-1).startsWith('{') && JSON.parse(hudLog.at(-1)).label==='Waiting'")
    assert await page.evaluate("JSON.parse(hudLog.at(-1)).move==='' && hudLog.some(x=>x.startsWith('{') && JSON.parse(x).label==='Checking…')")
    assert not await page.evaluate("requests.some(m=>m.action==='start')")
    await page.evaluate("advance('d7','d5')")
    await until("board.ply===2 && board.turn==='w' && !busy && result?.done")
    await until("hudLog.at(-1).startsWith('{') && JSON.parse(hudLog.at(-1)).move===result.best && JSON.parse(hudLog.at(-1)).detail.endsWith('d'+result.rows[0].depth)")
    assert await page.evaluate("JSON.parse(hudLog.at(-1)).w===960 && !JSON.parse(hudLog.at(-1)).flip")
    await shot("sharing")
    await page.evaluate("""() => {
      window.priorHud=hudLog.at(-1);
      window.beforeDrag={...remote};
      window.dragAt=hudLog.length;
      physicalDown=true; advance('e4','e5');
    }""")
    await until("$('shareStatus').textContent==='Waiting for drop'")
    await page.wait_for_timeout(1400)
    await page.evaluate("remote={...beforeDrag};advance('e4','d5')")
    await page.wait_for_timeout(1150)
    assert await page.evaluate("""board.ply===2 && hudLog.length>dragAt &&
        hudLog.slice(dragAt).every(x=>x===priorHud)"""), await page.evaluate("[priorHud,...hudLog.slice(dragAt)]")
    await page.evaluate("remote={...beforeDrag};physicalDown=false;paint()")
    await until("$('shareStatus').textContent==='Following board' && hudLog.at(-1)===priorHud")
    await page.evaluate("physicalDown=true;advance('e4','d5')")
    await until("$('shareStatus').textContent==='Waiting for drop'")
    await page.wait_for_timeout(650)
    assert await page.evaluate("hudLog.at(-1)===priorHud && board.ply===2")
    await page.evaluate("physicalDown=false")
    await until("hudLog.at(-1).startsWith('{') && JSON.parse(hudLog.at(-1)).label==='Checking…' && !JSON.parse(hudLog.at(-1)).move")
    print("PASS HUD preserves advice across hover and cancellation, then clears only the move during verification.",flush=True)
    await until("board.ply===3 && board.moves.at(-1).uci==='e4d5' && !busy")
    assert await page.evaluate("requests.filter(m=>m.action==='start').length===1")
    await page.evaluate("flipped=true;paint()")
    await page.wait_for_timeout(1350)
    assert await page.evaluate("$('shareStatus').textContent==='Following board'")
    await page.evaluate("advance('d8','d5')")
    await until("board.ply===4 && !busy && result?.done")
    await page.evaluate("""() => {
      window.sharedSlides=[]
      const animate=Element.prototype.animate
      Element.prototype.animate=function(frames, opts){
        if(this.matches('#squares .man')) sharedSlides.push(this.parentElement.dataset.square)
        return animate.call(this,frames,opts)
      }
      advance('b1','c3')
      advance('d5','d8')
    }""")
    await until("board.ply===6 && !busy && result?.done")
    assert await page.evaluate("sharedSlides.join(',')==='c3,d8'")
    assert await page.evaluate(
        "board.moves.slice(-2).map(m=>m.uci).join(' ')==='b1c3 d5d8' && requests.filter(m=>m.action==='start').length===3"
    )
    await click("#holdShare")
    await until("$('shareStatus').textContent==='Tracking paused' && !busy")
    assert await page.evaluate("hudLog.at(-1)==='off' && $('hud').hidden")
    print("PASS HUD follows legal advice, suppresses filtered turns and clears on pause.",flush=True)
    await page.evaluate("window.kept={...remote};advance('g1','f3')")
    await page.wait_for_timeout(800)
    assert await page.evaluate("board.ply===6")
    await page.evaluate("remote=kept;paint()")
    await page.wait_for_timeout(350)
    await click("#holdShare")
    await until("$('shareStatus').textContent==='Following board'")
    await page.evaluate("feed.width=1040;paint()")
    await until("$('capture').videoWidth===1040")
    await page.wait_for_timeout(600)
    assert await page.evaluate("$('shareStatus').textContent==='Following board'")
    await page.evaluate("remote={};paint()")
    await until("$('shareStatus').textContent.includes('mismatch')")
    assert await page.is_visible("#reviewShared")
    assert await page.evaluate("!result && !busy && $('rows').querySelectorAll('.line').length===0")
    await page.evaluate("remote=kept;paint()")
    await until(
        "$('shareStatus').textContent==='Following board' && !window.sharingSession.blocked"
    )
    await click("#expandShare")
    await click("#importShared")
    await page.fill("#notation", "1. e4 d5 2. exd5 Qxd5 3. Nc3 Qd8 *")
    await click("#load")
    await until(
        "$('shareDialog').open && $('syncStart').value==='review' && board.moves.length===6"
    )
    await page.evaluate("remote=unpack(initial);paint()")
    await page.wait_for_timeout(400)
    await click("#findBoard")
    await until(
        "$('syncStart').value==='review' && $('matchHint').textContent.includes('starting position')"
    )
    await until("!$('follow').disabled")
    await click("#follow")
    await until("board.ply===0 && !busy && result?.done")
    await page.evaluate("remote=kept;paint()")
    await until("board.ply===6 && !busy && result?.done")
    assert await page.evaluate("$('shareStatus').textContent==='Following replay'")
    await click("#expandShare")
    await page.evaluate("flipped=false;remote=unpack(initial);paint()")
    await page.select_option("#syncStart", "new")
    await page.select_option("#shareSide", "auto")
    await until("!$('follow').disabled && $('shareSide').options[0].text.includes('White')")
    await click("#follow")
    await until("!busy && result?.done && board.ply===0 && !board.moves.length && prefs.side==='w'")
    await page.evaluate("requests.length=0;physicalDown=true;advance('f2','f3')")
    await until("$('shareStatus').textContent==='Waiting for drop'")
    await page.wait_for_timeout(1700)
    assert await page.evaluate(
        "board.ply===0 && !requests.some(m=>m.action==='match'||m.action==='synchronize')"
    )
    await shot("waiting-for-drop")
    await page.evaluate("mark='f2f4';advance('f3','f4');physicalDown=false")
    await until("board.ply===1 && board.moves[0].uci==='f2f4' && skipTurn()")
    await page.evaluate("mark='b7b6';advance('b7','b6')")
    await until("board.ply===2 && board.turn==='w' && !busy && result?.done")
    assert await page.evaluate(
        "requests.filter(m=>m.action==='start').length===1 && !board.pgn.includes('f3')"
    )
    # Simulate 1.3's previously recorded hover. A plausible forward-only
    # matcher could add b6,f4 and incorrectly wait for Black at the end.
    await click("#expandShare")
    await click("#importShared")
    await page.fill("#notation", "1. f3 {Kept as a separate line} *")
    await click("#load")
    await until("$('shareDialog').open && board.ply===1")
    await page.select_option("#syncStart", "auto")
    await until("!$('follow').disabled && $('matchHint').textContent.includes('f4 b6')")
    await shot("correction")
    await click("#follow")
    await until("board.ply===2 && board.turn==='w' && !busy && result?.done")
    assert await page.evaluate(
        "board.pgn.includes('Kept as a separate line') && board.moves.map(m=>m.uci).join(' ')==='f2f4 b7b6'"
    )
    # A long hold followed by cancellation must leave the board untouched.
    await page.evaluate("physicalDown=true;mark='';advance('e2','e3')")
    await until("$('shareStatus').textContent==='Waiting for drop'")
    await page.evaluate("advance('e3','e2');physicalDown=false")
    await until("$('shareStatus').textContent==='Following board'")
    assert await page.evaluate("board.ply===2")
    # Inject a slipped move without a mouse signal, then correct in flight.
    await page.evaluate("mark='e2e3';advance('e2','e3')")
    await until("board.ply===3 && skipTurn()")
    await page.evaluate("()=>{mark='d7d5';advance('e3','e4');advance('d7','d5')}")
    await until("board.ply===4 && board.turn==='w' && !busy && result?.done")
    assert await page.evaluate("board.moves.map(m=>m.uci).join(' ')==='f2f4 b7b6 e2e4 d7d5'")
    await page.evaluate("flipped=true;paint()")
    await until("prefs.side==='b' && prefs.flip && skipTurn() && !busy && !result")
    await page.evaluate("mark='g1f3';advance('g1','f3')")
    await until("board.ply===5 && !busy && result?.done && board.turn==='b'")
    # Hide and relocate the board, then deliver another move with a resize.
    await page.evaluate("offset=16;mark='c7c5';advance('c7','c5')")
    await until("board.ply===6 && skipTurn() && !window.sharingSession.blocked")
    await page.evaluate("feed.width=960;offset=160;mark='d2d3';advance('d2','d3')")
    await until("board.ply===7 && !busy && result?.done && board.turn==='b'")
    await page.evaluate("flipped=false;paint()")
    await until("prefs.side==='w' && !prefs.flip && skipTurn()")
    await page.evaluate("window.guardDelay=260;mark='a7a5';advance('a7','a5')")
    await until("$('shareStatus').textContent==='Following board'")
    await page.wait_for_timeout(140)
    await click("#endShare")
    await page.wait_for_timeout(460)
    assert await page.evaluate("board.ply===7 && !window.sharingSession.blocked")
    print(
        "PASS held and cancelled drags, f3 to f4 b6 correction, highlights, shifted board, automatic retry, auto side on flips and stale guard cancellation."
    )
    assert await page.evaluate(
        "!$('capture').srcObject && videoTest.getVideoTracks()[0].readyState==='ended'"
    )
    await page.evaluate("clearInterval(repeat)")
    print(
        "PASS slider, persistent side filter, cancellation, local sharing, auto flip, resize, legal moves, captures, fast pair recovery, pause, mismatch, PGN import, replay seek and stop."
    )


async def reader_checks(page, click, until, shot):
    # Start with an unrelated study and no imported moves. The detector
    # must infer a double pawn push, even with a border outside all 64 tiles.
    await page.evaluate("()=>{prefs.auto=false;save();window.priorPGN=board.pgn;window.priorPly=board.ply}")
    await init_video(page, click, until)
    await page.evaluate("""()=>{
        feed.height=720;rim=40;window.guardDelay=0;
        remote=unpack('rnbqkbnr/p1ppppp1/1p6/7p/4PP2/8/PPPP2PP/RNBQKBNR');
        mark='h7h5';paint();
    }""")
    await click("#chooseShare")
    await until("!$('positionReview').hidden && !$('follow').disabled")
    assert await page.evaluate("""$('scanTurn').value==='w'&&$('scanEP').value==='h6' &&
        $('shareSide').options[0].text.includes('White') && $('scanBoard').querySelectorAll('button').length===32 &&
        document.querySelectorAll('#scanCastle input:checked').length===4 &&
        Math.abs(parseFloat($('crop').style.width)-66.666)<0.6""")
    await shot("midgame")
    await click("#follow")
    await until("!waiting && board.fen==='rnbqkbnr/p1ppppp1/1p6/7p/4PP2/8/PPPP2PP/RNBQKBNR w KQkq h6 0 1'")
    assert await page.evaluate("load('beforeCapture').pgn===priorPGN && board.ply===0 && prefs.side==='w'")
    # A cursor can appear over a legal destination even when no button
    # event was observed. Exercise a single selection, the previous two
    # marks, and their combination independently of the Windows button.
    await page.evaluate("requests.length=0;advance('f4','f5')")
    for overlay in ["h7h5", "h7h5f4", "f4"]:
        await page.evaluate("s=>{mark=s;paint()}", overlay)
        await until("$('shareStatus').textContent==='Waiting for drop'")
        await page.wait_for_timeout(840)
        assert await page.evaluate("board.ply===0&&!requests.some(m=>m.action==='synchronize'||m.action==='start')")
    await page.evaluate("mark='';dots=['d3','e5'];paint()")
    await page.wait_for_timeout(850)
    assert await page.evaluate("board.ply===0")
    # Even if the apparent target is legal and held for a full second,
    # ignore a hover border, displacement, and two unrelated tile colors.
    for effect in ["outline","lifted","contrastTile"]:
        await page.evaluate("""effect=>{
          dots=[];outline='';lifted='';contrastTile='';mark='f4f5';
          window[effect]='f5';paint();
        }""", effect)
        await page.wait_for_timeout(1060)
        assert await page.evaluate("board.ply===0&&!requests.some(m=>m.action==='synchronize')"),effect
    await page.evaluate("outline='';lifted='';contrastTile=''")
    await page.evaluate("dots=[];mark='h7h5';advance('f5','f4')")
    await until("$('shareStatus').textContent==='Following board'&&!window.sharingSession.blocked")
    # Simulate a board that continues to show the stale selection after
    # a release. The only committed move must be the final knight drop.
    await page.evaluate("physicalDown=true;mark='g1';advance('g1','h3')")
    await until("$('shareStatus').textContent==='Waiting for drop'")
    await page.evaluate("physicalDown=false")
    await page.wait_for_timeout(980)
    assert await page.evaluate("board.ply===0")
    await page.evaluate("mark='g1f3';advance('h3','f3')")
    await until("board.ply===1 && board.moves[0].uci==='g1f3'")
    assert await page.evaluate("requests.filter(m=>m.action==='synchronize').length===1")
    await click("#endShare")
    await click("#new")
    await click("#restoreCapture")
    await until("!waiting && board.pgn===priorPGN && board.ply===priorPly")
    # Later middlegame in the opposite orientation, with no last-move
    # colors. Waiting for explicit turn selection is safer than guessing.
    await page.evaluate("""()=>{
        remote=unpack('r1bq1rk1/4bppp/p2p1n2/npp1p3/4P3/2P2N1P/PPBP1PP1/RNBQR1K1');
        flipped=true;mark='';paint();
    }""")
    await click("#share")
    await click("#chooseShare")
    await until("!$('positionReview').hidden && $('follow').disabled && $('scanTurn').value===''")
    assert await page.evaluate("$('orientation').options[0].text.includes('Black')&&!document.querySelector('#scanCastle input:checked')")
    await page.select_option("#scanTurn","w")
    await until("!$('follow').disabled")
    await click("#scanBoard [data-index='1']")
    await click("#scanEdit [data-kind='Q']")
    await until("$('follow').disabled && $('matchHint').textContent.includes('king')")
    await click("#scanBoard [data-index='1']")
    await click("#scanEdit [data-kind='K']")
    await until("!$('follow').disabled")
    await page.set_viewport_size({"width":430,"height":850})
    await shot("midgame-small")
    assert await page.evaluate("$('shareDialog').scrollWidth <= $('shareDialog').clientWidth+1")
    await page.set_viewport_size({"width":1330,"height":900})
    await click("#follow")
    await until("!waiting&&board.fen==='r1bq1rk1/4bppp/p2p1n2/npp1p3/4P3/2P2N1P/PPBP1PP1/RNBQR1K1 w - - 0 1' && prefs.flip && prefs.side==='b'")
    await page.evaluate("mark='d2d4';advance('d2','d4')")
    await until("board.ply===1&&board.turn==='b'&&board.moves[0].uci==='d2d4'")
    await click("#endShare")
    await page.evaluate("clearInterval(repeat)")
    print("PASS midgame recognition, extended rim, EP, castling, unknown turn, correction, rotation, selection, stale highlights, legal dots, release and study recovery.",flush=True)


async def promotion_checks(page, click, until, shot):
    await page.evaluate("prefs.auto=false;prefs.mode='light';prefs.side='both'")
    await page.evaluate("change('fen',{text:'8/k1P5/8/1K6/8/8/8/8 w - - 0 1'})")
    await until("!waiting && !busy")
    await page.evaluate("attempt('c7','c8')")
    await until("!promotionDialog?.active && document.querySelector('.promotion .recommended')?.title==='rook'")
    assert await page.evaluate("$('promoteAdvice').innerText.includes('Only winning promotion')")
    await shot("promotion-advisor")
    await click(".promotion button.recommended")
    await until("!waiting && board.ply===1 && pieces.c8==='R'")
    await page.evaluate("change('fen',{text:'2r5/k2P4/2K5/8/1N6/8/8/8 w - - 0 1'})")
    await until("!waiting")
    await page.evaluate("attempt('d7','c8')")
    await until("document.querySelector('.promotion .recommended')?.title==='bishop'")
    await until("!promotionDialog?.active")
    assert await page.evaluate("Array.from(document.querySelectorAll('.promotion small'),s=>s.textContent).sort().join()==='Draw,Stalemate,Stalemate,Win'")
    await page.mouse.move(25, 25)
    await shot("bishop-advisor")
    await click(".promotion button.recommended")
    await until("!waiting && board.ply===1 && pieces.c8==='B'")
    await page.evaluate("prefs.side='b';change('fen',{text:'8/k1P5/8/1K6/8/8/8/8 w - - 0 1'})")
    await until("!waiting")
    await page.evaluate("attempt('c7','c8')")
    assert await page.evaluate("!$('promoteAdvice') && !promotionDialog")
    await click("#close")
    await page.evaluate("prefs.side='both'")
    print("PASS promotion advice avoids stalemate and observes the side filter.",flush=True)
    await init_video(page, click, until)
    await click("#shareClose")
    for i, (fen, move, promoted) in enumerate([
        ("8/P6k/8/8/8/8/8/4K3 w - - 0 1", "a7a8", "Q"),
        ("1r6/P6k/8/8/8/8/8/4K3 w - - 0 1", "a7b8", "N"),
        ("4k3/8/8/8/8/8/p6K/8 b - - 0 1", "a2a1", "r"),
        ("4k3/8/8/8/8/8/p6K/1R6 b - - 0 1", "a2b1", "b"),
        ("8/P6k/8/8/8/8/8/4K3 w - - 0 1", "a7a8", "R"),
        ("8/P6k/8/8/8/8/8/4K3 w - - 0 1", "a7a8", "Q"),
        ("8/P6k/8/8/8/8/8/4K3 w - - 0 1", "a7a8", "R"),
        ("7r/P6k/8/8/8/8/8/4K3 w - - 0 1", "a7a8", "N"),
    ]):
        await page.evaluate("text=>change('fen',{text})", fen)
        await until("!waiting && board.ply===0")
        await page.evaluate("flip=>{flipped=flip;remote={...pieces}; mark='';paint()}",i in (1,2,5))
        await click("#share")
        await click("#chooseShare")
        await page.select_option("#syncStart", "current")
        await until("!$('follow').disabled")
        await click("#follow")
        if i==0:
            await page.evaluate("physicalDown=true;mark='a7a8';advance('a7','a8')")
            await page.wait_for_timeout(800)
            await page.evaluate("physicalDown=false; remote.a7='R';remote.a6='B';remote.a5='N';paint()")
            await page.wait_for_timeout(1200)
            assert await page.evaluate("board.ply===0")
            await page.evaluate("delete remote.a6;delete remote.a5")
        if i==4:
            await page.evaluate("()=>{window.idOriginal=BoardVision.identify; BoardVision.identify=(...a)=>({...idOriginal(...a),uncertain:[0]})}")
        if i==6:
            await page.evaluate("""()=>{window.idOriginal=BoardVision.identify;let n=0;
              BoardVision.identify=(...a)=>({...idOriginal(...a), uncertain:(++n)%2?[0]:[]})}""")
        await page.evaluate("""([m,k,i])=>{
          mark=m;delete remote[m.slice(0,2)];remote[m.slice(2)]=k
          if(i===5){mark='h7h6';remote.h6='k';delete remote.h7}
          if(i===7){mark='h8a8';remote.a8='r';delete remote.h8}
          paint();
        }""",[move,promoted,i])
        if i in (4,6,7):
            await until("!$('promoted').hidden")
            assert await page.evaluate("board.ply===0 && sharingSession.blocked && $('rows').textContent.includes('piece that was played')")
            if i==4:
                await shot("confirm-promotion")
            await click("#promoted [data-kind="+promoted.lower()+"]")
            if i!=7:
                await page.evaluate("()=>{BoardVision.identify=idOriginal}")
        await until("board.ply>0")
        assert await page.evaluate("board.moves[0].uci")==move+promoted.lower()
        if i in (5,7):
            assert await page.evaluate("board.ply===2")
        assert await page.evaluate("!sharingSession.blocked && $('promoted').hidden")
        if i==0:
            await page.evaluate("mark='h7h6';advance('h7','h6')")
            await until("board.ply===2")
        print("PASS window promotion",i,move,promoted,flush=True)
        await click("#endShare")
    await page.evaluate("clearInterval(repeat)")


async def adaptive_checks(page,click,until,shot,load_game):
    assert await page.evaluate("prefs.crossCheck && prefs.showStrategy && result.book==='smart'")
    await click('[data-mode=light]')
    await click('#settings')
    await click('#engineTab')
    assert await page.is_checked("#crossCheck") and await page.is_checked("#showStrategy")
    await shot("adaptive-settings")
    await click('#saveSettings')
    # A real short mate whose proof includes a response to every defense.
    mate="r1b1k1nr/pp2p2p/2q1Npp1/2n1p3/2B5/2N3B1/PPPR1PPP/2K4R w kq - 0 15"
    await load_game(mate)
    await until("result?.done && result.proof && !busy && result.best==='d2d8'")
    assert await page.evaluate("result.rows.length===3 && result.early && result.decision==='proven'")
    await shot("proven")
    await click('#run')
    await until("result?.done && !busy && !result.cached && !result.early && result.seconds>=0.63")
    assert await page.evaluate("performanceThreads!==8 || (engineThreads()===8 && result.performanceCores)")
    await load_game("r2q1r2/1b2bpkp/p3p1p1/2ppP1P1/7R/1PN1BQR1/1PP2P1P/4K3 w - - 0 1")
    await until("result?.done && !busy && result.forcingChecks===1 && result.rows.length===3")
    await shot("tactics")
    await click('#whyMove')
    await until("$('facts')?.innerText.includes('checking sacrifice')")
    await shot("tactical-insights")
    await click("#close")
    # Confirm at least one tactical middlegame using both UCI commands.
    # The engine is allowed to decline an early finish on any individual trial.
    cases=[
        "r5k1/pp1qrppp/2nb1n2/6N1/3PNp2/2P5/PPQ3PP/R1B2RK1 b - - 5 15",
        "r3k2r/ppq1bppp/4pn2/2Ppn3/1P4bP/2P2N2/P3BPP1/RNBQ1RK1 w kq - 3 11",
        "2r2rk1/pp2bppp/3p1n2/8/1q2P3/2N1BN1P/bPQ2PP1/3RR1K1 w - - 0 17",
        "r4rk1/p3Bpbp/6p1/8/4n3/4PN2/P4PPP/R4RK1 b - - 0 19",
        "5rk1/2p2pp1/p2nbq1p/7r/4N3/2P1B3/PPQ2PPP/R3R1K1 b - - 7 19",
    ]
    checked=None
    for fen in cases:
        await load_game(fen)
        await until("result?.done && !busy && result.rows.length===3")
        if await page.evaluate("result.decision==='confirmed'"):
            checked=fen
            break
    if checked:
        assert await page.evaluate("""result.early && result.evidence.checkDepth>=result.depth &&
            $('whyMove').dataset.level==='Checked' && $('depth').title.includes('agreed')""")
        await shot("cross-check")
        await click("#whyMove")
        await until("$('facts')?.innerText.includes('What changes')")
        assert await page.evaluate("$('modal').innerText.includes('second search')")
        await shot("explanation")
        await click("#close")
        await page.evaluate("results.clear()")
        await load_game(checked)
        await until("result?.cached && result.early && result.done && !busy")
        await click("#run")
        await until("result?.done && !busy && !result.cached && !result.early && result.seconds>=.63")
        await page.evaluate("results.clear()")
        await load_game(checked)
        await until("result?.cached && !result.early && result.done")
    else:
        print("No naturally confirmed early finish in this timed sample")
    # A drawn-out battle receives its full clock. Explain pawn structure
    # from a legal imported position and honor the strategy toggle.
    await load_game("7k/8/8/8/4P3/8/8/7K w - - 0 1")
    await until("result?.done && !busy && result.rows.length===3 && !result.early")
    await click("#whyMove")
    await until("$('facts')?.innerText.includes('What changes')")
    await click("#close")
    await click('#settings')
    await click('#engineTab')
    await click('#usageView')
    await until("document.querySelectorAll('#usagePanel b').length===10 && document.querySelectorAll('#usagePanel b')[8].textContent!=='–'")
    await shot("usage")
    await click('#crossCheck')
    await click('#showStrategy')
    await page.select_option('#threads','2')
    await click('#saveSettings')
    assert await page.evaluate("!prefs.crossCheck && !prefs.showStrategy && engineThreads()===2 && !usePerformanceCores()")
    await page.evaluate("results.clear()")
    await load_game(cases[-1])
    await until("result?.done && !busy && !result.early && result.seconds>=.63 && result.threads===2 && !result.performanceCores")
    await click("#whyMove")
    await until("$('facts')?.innerText.includes('What changes')")
    assert not await page.evaluate("$('facts').innerText.includes('Patterns in the line')")
    await click("#close")
    await click('#settings')
    await click('#engineTab')
    await click('#crossCheck')
    await click('#showStrategy')
    await page.select_option('#threads','0')
    await click('#saveSettings')
    await page.select_option("#widthChoice","1")
    await until("!busy && result?.done && result.rows.length===1 && !result.early")
    await page.select_option("#widthChoice","3")
    await until("!busy && result?.done && result.rows.length===3")
    await page.evaluate("prefs.mode='maximum';prefs.infinite=true;prefs.auto=true;modes();change('fen',{text:board.fen})")
    await until("busy && result?.seconds>.85 && !result.done")
    await click("#run")
    await until("!busy && result?.stopped && !result.early")
    await page.evaluate("prefs.mode='light';prefs.infinite=false;modes()")
    await load_game("4k3/4q3/8/8/8/8/8/R6K w - - 0 1")
    await until("result?.done && !busy")
    for width,height in [(430,850),(780,820),(1300,850)]:
        await page.set_viewport_size({"width":width,"height":height})
        await click("#settings")
        await click("#engineTab")
        await page.wait_for_timeout(200)
        assert await page.evaluate("document.body.scrollWidth<=innerWidth && $('modal').scrollWidth<=$('modal').clientWidth+2")
        await shot("layout-"+str(width))
        await click("#close")
    print("Adaptive OK. Early mate, confirmed study",bool(checked),", explicit search, memory, Focus, unlimited stop, controls and layouts.")

async def main(observe=None):
    async with async_playwright() as p:
        browser = await p.chromium.launch(channel="msedge", headless=True)
        service = await asyncio.create_subprocess_exec(
            str(LOGIC / "runtime/python.exe"),
            "-B",
            "-u",
            "-X",
            "utf8",
            "src/main.py", "--on-demand",
            cwd=LOGIC,
            env={**os.environ,"MERIDIAN_MEMORY":str((OUT/"memory").resolve())},
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
        )
        page = await browser.new_page(viewport={"width": 1330, "height": 900})
        errors = []
        page.on("pageerror", lambda e: (errors.append(e), print(e, flush=True)))

        async def send(raw):
            service.stdin.write((raw + "\n").encode())
            await service.stdin.drain()

        async def reader():
            while data := await service.stdout.readline():
                msg = json.loads(data)
                if observe is not None:
                    observe(service.pid, msg)
                await page.evaluate("m=>window.dispatchNative?.({data:m})", msg)

        await page.expose_function("sendNative", send)
        if any(k in sys.argv for k in ("--companion","--book-share","--adaptive")):
            await page.add_init_script("window.testFreshBook=true;")
        await page.add_init_script("""
        if (!window.testFreshBook && !localStorage.getItem('prefs')) localStorage.setItem('prefs',JSON.stringify({bookMode:'always',resources:'performance'}));
        window.testUpdates = {
          type:'updates', managed:true, solver:'v1.5', logic:'v2.3', prefs:{
            automaticSetup:true, checkOnStart:false, automaticInstall:false, checkedAt:'',
            latest:''
          }, phase:'idle', percent:-1, busy:false, restore:false, pending:false, available:false, note:''
        };
        window.updateLog = [];
        window.pushUpdate = changes => {
          Object.assign(testUpdates,changes);
          window.dispatchNative?.({data:structuredClone(testUpdates)});
        };
        window.chrome.webview={
          postMessage:m=>{
            if(m.startsWith('appearance:')) {window.appearance=m;return;}
            if(m.startsWith('updates:')){
              const action=m.slice(8);
              updateLog.push(action);
              if(action.startsWith('prefs:')) {
                testUpdates.prefs.automaticSetup=action[6]==='1';
                testUpdates.prefs.checkOnStart=action[7]==='1';
                testUpdates.prefs.automaticInstall=action[8]==='1'&&testUpdates.prefs.checkOnStart;
              }
              if(action==='check') {
                testUpdates.prefs.latest='v1.7';
                pushUpdate({phase:'available',available:true});
              } else if(action==='install') pushUpdate({phase:'installing',busy:true,note:'Downloading Meridian',percent:55});
              else if(action==='cancel') pushUpdate({phase:'idle',busy:false,note:'Cancelled',percent:-1});
              else pushUpdate({});
              return;
            }
            return window.sendNative(m);
          },
          addEventListener:(n,h)=>window.dispatchNative=h
        }
        """)
        try:
            await page.goto((ROOT / "ui/index.html").as_uri())
            pump = asyncio.create_task(reader())
            await exercise(page)
            assert not errors, errors
        except Exception:
            await page.screenshot(path=OUT / "failure.png", full_page=True)
            print(await page.locator("body").inner_text())
            if pump.done():
                pump.result()
            raise
        finally:
            service.stdin.close()
            await asyncio.wait_for(service.wait(), 15)
            await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
