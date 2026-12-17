"""Edge end-to-end tests, with exactly the same embedded Python service as the desktop host."""

from pathlib import Path
import asyncio
import json
import sys
import tempfile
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
        await page.screenshot(path=OUT / (name + ".png"), full_page=True)

    async def load_game(text):
        await click("#import")
        await page.fill("#notation", text)
        await click("#load")
        await until("!waiting && !document.querySelector('#modal').open")

    await until("board && !busy && document.querySelectorAll('.line').length===3")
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
    assert "v1.1" in await page.locator("#solverNew").inner_text()
    await click("#installUpdates")
    await until("$('updateMeter').value===55")
    await click("#cancelUpdate")
    await page.evaluate("pushUpdate({phase:'error',note:'Signature check failed.'})")
    assert "Signature" in await page.locator("#updateDetails").inner_text()
    await page.evaluate("pushUpdate({pending:true,available:false,nextLogic:'v1.0',nextSolver:'v1.1',phase:'installed',restore:true,note:''})")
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
    await drag("[data-square=e2]", "[data-square=e4]")
    await until("board.ply===1&&board.fen.includes(' e3 ')")
    await click("[data-square=c7]")
    await click("[data-square=c5]")
    await until("board.ply===2")
    await click("#prev")
    await until("board.ply===1")
    await drag("[data-square=e7]", "[data-square=e5]")
    await until("board.ply===2&&board.moves[1].other.length===1")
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
    await click("[data-mode=light]")
    await click("#practice")
    await click("#asB")
    await click("#fromStart")
    await until("game==='practice' && board.ply===1 && board.turn==='b'")
    assert await page.locator(".line").count() == 0
    await shot("practice")
    await click("#exitPractice")
    await click("[data-mode=maximum]")
    await click("#infinite")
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


async def share_checks(page, click, until, shot):
    # A local canvas supplies a real video track. No user windows or picker permissions.
    await page.evaluate("""async()=>{
        const original=window.chrome.webview.postMessage;
        window.requests=[];
        window.physicalDown=false;
        window.mark='';
        window.offset=160;
        window.chrome.webview.postMessage=m=>{
          if (m.startsWith('primary:')){
            const sample=Number(m.slice(8));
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
          ctx.fillStyle='#242321';ctx.fillRect(0,0,960,640);
          for(let i=0;i<64;i++){
            const row=Math.floor(i/8),col=i%8;
            const pos=files[flipped?7-col:col]+(flipped?row+1:8-row);
            ctx.fillStyle=(row+col)%2?'#739552':'#ebecd0';
            if(mark.includes(pos))ctx.fillStyle=(row+col)%2?'#b9cb42':'#f5f682';
            const x=offset+col*80,y=row*80;
            ctx.fillRect(x,y,80,80);
            if(remote[pos])ctx.drawImage(images[remote[pos]],x,y,80,80);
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
    await page.evaluate("advance('e2','e4')")
    await until("board.ply===1 && skipTurn() && !result && !busy")
    assert not await page.evaluate("requests.some(m=>m.action==='start')")
    await page.evaluate("advance('d7','d5')")
    await until("board.ply===2 && board.turn==='w' && !busy && result?.done")
    await shot("sharing")
    await page.evaluate("advance('e4','d5')")
    await until("board.ply===3 && board.moves.at(-1).uci==='e4d5' && !busy")
    assert await page.evaluate("requests.filter(m=>m.action==='start').length===1")
    await page.evaluate("flipped=true;paint()")
    await page.wait_for_timeout(1350)
    assert await page.evaluate("$('shareStatus').textContent==='Following board'")
    await page.evaluate("advance('d8','d5')")
    await until("board.ply===4 && !busy && result?.done")
    await page.evaluate("()=>{advance('b1','c3');advance('d5','d8')}")
    await until("board.ply===6 && !busy && result?.done")
    assert await page.evaluate(
        "board.moves.slice(-2).map(m=>m.uci).join(' ')==='b1c3 d5d8' && requests.filter(m=>m.action==='start').length===3"
    )
    await click("#holdShare")
    await until("$('shareStatus').textContent==='Tracking paused' && !busy")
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


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(channel="msedge", headless=True)
        service = await asyncio.create_subprocess_exec(
            str(LOGIC / "runtime/python.exe"),
            "-B",
            "-u",
            "-X",
            "utf8",
            "src/main.py",
            cwd=LOGIC,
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
                await page.evaluate("m=>window.dispatchNative?.({data:m})", msg)

        await page.expose_function("sendNative", send)
        await page.add_init_script("""
        window.testUpdates = {
          type:'updates', managed:true, solver:'v1.0', logic:'v1.0', prefs:{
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
                testUpdates.prefs.latest='v1.1';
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
