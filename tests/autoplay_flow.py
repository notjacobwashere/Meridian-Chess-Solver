"""Closed-loop tracking test. A generated video is the only move target.
No browser input is delivered to a real site, desktop or external game.
"""
import asyncio
import base64
import json
import sys
import ui_flow as ui


async def exercise(page):
    page.set_default_timeout(6000)

    async def until(test, timeout=7500):
        for _ in range(timeout // 50):
            if await page.evaluate(test):
                return
            await page.wait_for_timeout(50)
        print("AutoPlay:", await page.evaluate("""() => [
          $('autoHint').innerText, $('shareStatus').innerText, $('status').innerText, board?.ply,
          result?.best, result?.key, result?.done, result?.stopped, key, revision, window.autoEvents
        ]"""),flush=True)
        raise AssertionError(test)

    async def click(selector):
        await page.locator(selector).first.click()

    async def shot(name):
        await page.screenshot(path=ui.OUT / (name+'.png'),full_page=True,animations="disabled")

    await until("board && result?.done")
    await page.evaluate("prefs.mode='light'; prefs.auto=true; modes();")
    await ui.init_video(page,click,until)
    await page.evaluate("enabled=>window.nativeFixture=enabled","--native" in sys.argv)
    await page.evaluate("""() => {
        const post=chrome.webview.postMessage;
        window.autoEvents=[];window.clicked=[];window.receipts=[];window.behavior='echo';
        window.native=(q,state)=>dispatchNative({data:{type:'autoPlay',session:q.session,key:q.key,state}});
        window.chrome.webview.postMessage=raw=>{
          if(!raw.startsWith('autoplay:'))return post(raw);
          const q=JSON.parse(raw.substring(9));
          autoEvents.push([q.op,q.session,q.key,q.move]);
          if(q.op==='off')return;
          if(q.op==='arm'){window.lastArm=q;setTimeout(()=>native(q,'ready'),50);return}
          if(q.op==='promote') {
            if(q.move!==clicked.at(-1) || q.options!=='qnrb' || q.move.length!==5 || atob(q.proof).length!==1728)
              throw Error('Bad promotion choice');
            native(q,'sent');
            window.picked=q.options.indexOf(q.move[4]);
            setTimeout(()=>{
              remote={...pieces};
              delete remote[q.move.slice(0,2)];
              remote[q.move.slice(2,4)]=q.options[picked].toUpperCase();
              mark=q.move.slice(0,4);paint();
            },155);
            return;
          }
          if(atob(q.proof).length!==1728 || q.revision!==revision || !board.legal.includes(q.move)
              || q.key!==key || q.move!==result.best || !result.done || result.stopped || busy)
              throw Error('Unsafe attempt');
          if(!receipts.length) {
            const start=requests.findLast(m=>m.action==='start' && m.key===q.key);
            const card=JSON.parse(hudLog.findLast(s=>s.startsWith('{')));
            window.frame=[{type:'board',revision,state:board},start,result,q,card];
            window.testFeedImage=feed.toDataURL();
          }
          receipts.push(q);
          if(behavior==='fail') {native(q,'mismatch');return}
          if(behavior==='delay'){behavior='refresh';native(q,'resample');return}
          if(behavior==='lag'){native(q,'resample');return}
          if(behavior==='refresh'){behavior='idle';native(q,'refresh');return}
          if(behavior==='stale'){native(q,'refresh');return}
          if(behavior==='idle'){behavior='echo';native(q,'idle');return}
          clicked.push(q.move);
          native(q,'sent');
          if(window.nativeFixture && receipts.length===1) return;
          if(behavior==='picker')setTimeout(()=>{
             const file=q.move[2];delete remote[q.move.slice(0,2)];
             for(let i=0;i<4;i++)remote[file+(8-i)]='QNRB'[i];
             mark='';paint();
          },125);
          if(behavior==='echo')setTimeout(()=>{
             const m=q.move; mark=m;advance(m.slice(0,2),m.slice(2,4));
          },185);
        };
    }""")
    await click('#chooseShare')
    await until("!$('crop').hidden && !$('follow').disabled")
    await click('#follow')
    await until("sharingSession.following && !waiting")
    assert await page.is_hidden('#autoPlay')
    await click('#hud')
    await until("!$('autoPlay').hidden && $('hud').textContent==='HUD on'")
    await click('#autoPlay')
    assert await page.locator("#autoInput").count()==0
    for selector in ['#autoPlay .betaTag','#autoHead .betaTag']:
        tag=page.locator(selector)
        assert await tag.is_visible() and (await tag.text_content()).lower()=='beta'
    await shot("consent")
    await click('#cancelAuto')
    await page.wait_for_timeout(380)
    assert await page.evaluate("!trackedPlay.active && !autoEvents.length")
    await click('#autoPlay')
    await click('#enableAuto')
    await until("clicked.length===1")
    frames=await page.evaluate("frame")
    (ui.OUT/"frame.jsonl").write_text("".join(json.dumps(m,separators=(",",":"))+"\n" for m in frames),encoding="utf-8")
    (ui.OUT/"source.png").write_bytes(base64.b64decode((await page.evaluate("testFeedImage")).split(",")[1]))
    if "--native" in sys.argv:
        check=await asyncio.create_subprocess_exec(sys.argv[sys.argv.index("--native")+1],
            "--replay",str(ui.OUT),stdout=asyncio.subprocess.PIPE)
        raw,_=await asyncio.wait_for(check.communicate(),5)
        assert check.returncode==0,raw
        points=[tuple(map(int,line.split()[1:])) for line in raw.decode().splitlines() if line.startswith("POINT ")]
        assert len(points)==2
        # The drag receiver is the same local canvas that supplies video.
        # Use a browser drag, confined to the headless test page.
        await page.evaluate("""() => {
          document.body.appendChild(feed);
          feed.style.cssText='position:fixed;inset:0 auto auto 0;width:960px;height:640px;z-index:5000';
          window.dragSquares=[];
          feed.onpointerdown=feed.onpointerup=e=>{
            if(e.target!==feed) throw Error('Wrong surface');
            const col=Math.floor((e.offsetX-offset)/80),row=Math.floor(e.offsetY/80);
            dragSquares.push(files[col]+(8-row));
            if(dragSquares.length===2) {
              mark=dragSquares.join('');advance(...dragSquares);feed.remove();
            }
          };
        }""")
        for x,y in points:
            assert await page.evaluate("([x,y])=>document.elementFromPoint(x,y)===feed",[x,y])
        await page.mouse.move(*points[0])
        await page.mouse.down()
        await page.mouse.move(*points[1],steps=4)
        await page.mouse.up()
        assert await page.evaluate("dragSquares.join('')===clicked[0]")
        print("PASS Windows packet coordinates replayed as a drag on the captured browser board",flush=True)
    await until("board.ply===1 && !waiting && skipTurn()")
    await shot('waiting')
    await page.wait_for_timeout(580)
    assert await page.evaluate("clicked.length===1 && board.moves[0].uci===clicked[0] && trackedPlay.active")
    # Supply a reply and make the first input preflight report a busy mouse.
    await page.evaluate("behavior='delay';mark='e7e5';advance('e7','e5')")
    await until("board.ply===3 && !waiting")
    assert await page.evaluate("clicked.length===2 && receipts.length===5 && receipts[1].key===receipts[2].key && receipts[2].key!==receipts[3].key && trackedPlay.active")
    await click('#holdShare')
    assert await page.evaluate("!trackedPlay.active && $('autoPlay').hidden && hudLog.at(-1)==='off'")
    await click('#holdShare')
    await until("sharingSession.following && $('shareStatus').innerText==='Following board'")
    await click('#hud')
    await until("$('hud').textContent==='HUD on'")
    assert await page.evaluate("!trackedPlay.active && $('autoPlay').getAttribute('aria-checked')==='false'")
    await click('#autoPlay')
    await click('#enableAuto')
    await page.keyboard.press("Escape")
    assert not await page.evaluate("trackedPlay.active")
    await click('#endShare')
    await page.evaluate("clearInterval(repeat)")
    print('PASS HUD-only opt-in, final White moves, confirmed video echo, no duplicates, idle guard, pause and Esc',flush=True)

    # Second link, reversed orientation, same engine. A rejected move is never retried.
    await page.evaluate("prefs.auto=true; prefs.side='both';change('new')")
    await until("!waiting && !busy && result?.done && board.ply===0")
    await ui.init_video(page,click,until)
    await page.evaluate("flipped=true;paint();behavior='fail'")
    await click('#chooseShare')
    await until("!$('crop').hidden && !$('follow').disabled")
    await click('#follow')
    await until("sharingSession.following && !waiting && prefs.side==='b'")
    await click('#hud')
    await until("$('hud').textContent==='HUD on'")
    await click('#autoPlay')
    await click('#enableAuto')
    await page.wait_for_timeout(350)
    assert await page.evaluate("clicked.length===2 && trackedPlay.active")
    await page.evaluate("mark='e2e4';advance('e2','e4')")
    await until("!trackedPlay.active && $('autoHint').innerText.includes('match')")
    await page.wait_for_timeout(400)
    assert await page.evaluate("clicked.length===2 && receipts.length===6 && receipts.at(-1).layout[5]===1 && board.ply===1")
    await shot('mismatch')
    await page.evaluate("behavior='stale'")
    await click('#autoPlay')
    await click('#enableAuto')
    await until("!trackedPlay.active && $('autoHint').innerText.includes('fresh analysis')")
    assert await page.evaluate("clicked.length===2 && receipts.length===8")
    print("PASS transient stale result refreshed, persistent disagreement stops without input",flush=True)
    await page.evaluate("behavior='lag'")
    await click('#autoPlay')
    await click('#enableAuto')
    await until("!trackedPlay.active && $('autoHint').innerText.includes('video is delayed')")
    assert await page.evaluate("clicked.length===2 && receipts.length===10")
    print("PASS fresh video requested without a new search, repeated delay stops before input",flush=True)
    await page.evaluate("behavior='silent'")
    await click('#autoPlay')
    await click('#enableAuto')
    await until("clicked.length===3 && !trackedPlay.active && $('autoHint').innerText.includes('No board change')")
    assert await page.evaluate("board.ply===1 && clicked.length===3")
    await click('#autoPlay')
    assert await page.is_visible('#retryPlay')
    await page.evaluate("behavior='echo'")
    await click('#enableAuto')
    await until("board.ply===2 && !waiting")
    assert await page.evaluate("!('dragMove' in lastArm) && lastArm.retry && clicked.length===4 && trackedPlay.active")
    print("PASS missing move, no automatic duplicate, explicit retry with drag only",flush=True)
    await click('#endShare')
    await page.evaluate("clearInterval(repeat)")
    print('PASS Black-only orientation, mismatch, no replay on failure',flush=True)

    await page.evaluate("prefs.auto=false;prefs.side='both';change('fen',{text:'bb6/kpP5/8/1K6/8/8/8/8 w - - 0 1'})")
    await until("!waiting && board.ply===0 && !busy")
    await ui.init_video(page,click,until)
    await page.evaluate("flipped=false;remote={...pieces};behavior='picker';paint();window.picked=-1")
    await click('#chooseShare')
    await page.select_option('#syncStart','current')
    await until("!$('crop').hidden && !$('follow').disabled")
    await click('#follow')
    await until("sharingSession.following && prefs.side==='w' && !waiting")
    await click('#hud')
    await until("$('hud').textContent==='HUD on'")
    await click('#autoPlay')
    await click('#enableAuto')
    await until("!waiting && board.ply===1 && pieces.c8==='N'")
    assert await page.evaluate("clicked.at(-1)==='c7c8n' && picked===1 && autoEvents.filter(e=>e[0]==='promote').length===1")
    await shot('underpromotion')
    await click('#endShare')
    await page.evaluate("clearInterval(repeat)")
    print('PASS real engine underpromotion, recognized picker order and confirmed knight mate',flush=True)



if __name__ == "__main__":
    sys.argv.append("--companion")
    ui.exercise = exercise
    asyncio.run(ui.main())
