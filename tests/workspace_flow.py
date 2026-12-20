"""Quick desktop UI checks against the real Logic service and a temporary profile."""
import asyncio
import sys

import ui_flow as ui

async def workspace(page):
    page.set_default_timeout(6000)
    async def until(condition, timeout=6000):
        for _ in range(timeout // 50):
            if await page.evaluate(condition):
                return
            await page.wait_for_timeout(50)
        raise AssertionError(condition)

    async def shot(name):
        await page.screenshot(path=ui.OUT / (name + ".png"), full_page=True, animations="disabled")

    async def resize(w, h):
        await page.set_viewport_size({"width": w, "height": h})
        await page.wait_for_timeout(75)
        metrics = await page.evaluate("""() => {
            const rect = id => $(id).getBoundingClientRect();
            return [document.body.scrollWidth,document.documentElement.scrollHeight,
                Math.round(rect("board").width),Math.round(rect("board").height),
                Math.round(rect("rows").bottom),Math.round(rect("run").bottom)]
        }""")
        print(w, h, *metrics,flush=True)
        assert metrics[0] <= w and abs(metrics[2] - metrics[3]) <= 1, metrics
        if w>=741: assert metrics[5]<=h, metrics

    click = page.click
    await until("board && !busy && result?.done && $('rows').children.length===3", timeout=16000)
    assert await page.evaluate("game==='study' && !document.querySelector('nav #edit')")
    for w,h in [(1324,899),(1100,715),(970,740),(855,690),(780,820),(741,580),(430,850),(350,765),(1540,982)]:
        await resize(w,h)
        await shot('board-'+str(w))
    await resize(1324,899)
    await click('#boardLook')
    await click('[data-style=ink]')
    await click('[data-theme=garden]')
    await shot('appearance')
    assert await page.evaluate("prefs.pieceStyle==='ink' && prefs.theme==='garden'")
    await page.keyboard.press("Escape")
    await page.locator('[data-square=e2]').click(button='right')
    await shot('replace')
    await click('[data-replace=N]')
    await until("game==='edit' && !$('apply').disabled")
    assert await page.evaluate("draft.e2==='N' && !$('normal').hidden && !$('editor').hidden")
    await shot('edit')
    await click('#back')
    assert await page.evaluate("draft.e2==='P'")
    await click('#forward')
    await until("draft.e2==='N' && !$('apply').disabled")
    await click('#editDetails summary')
    await shot('advanced')
    await click('#apply')
    await until("game==='study' && !waiting && pieces.e2==='N'")
    await click('#prev')
    await until("game==='study' && !waiting && pieces.e2==='P'")
    await click('#edit')
    await click('#clear')
    await until("$('validation').classList.contains('bad') && $('apply').disabled")
    await click('#cancelEdit')
    assert await page.evaluate("pieces.e2==='P' && game==='study'")
    await click('#settings')
    for tab in ['general','engine','maximum','updates']:
        await click('#'+tab+'Tab')
        await shot('settings-'+tab)
    for w,h in [(430,850),(780,820),(1024,720)]:
        await resize(w,h)
        for tab in ['general','engine','maximum','updates']:
            await click('#'+tab+'Tab')
            assert await page.evaluate("document.body.scrollWidth<=innerWidth && $('modal').scrollWidth <= $('modal').clientWidth+2")
        await click('#engineTab')
        await shot('preferences-'+str(w))
    await resize(1324,899)
    await click('#generalTab')
    await page.select_option('#appearance','light')
    await click('#saveSettings')
    await shot('light')
    await click('#practice')
    await click('#fromStart')
    await until("game==='practice' && !busy")
    await shot('practice')
    print("PASS workspace, board styles, quick edits, validation, restore, settings and practice",flush=True)

if __name__ == "__main__":
    sys.argv.append("--companion")
    ui.exercise = workspace
    asyncio.run(ui.main())
