"""Local browser smoke for batch-019 and both repaired adduction covers."""
import os
from playwright.sync_api import sync_playwright, expect

origin=os.getenv("FORMA_ORIGIN","http://127.0.0.1:48991/")
engine=os.getenv("FORMA_ENGINE","webkit")
binary=os.getenv(engine.upper()+"_PATH")
def action(p,key): return p.locator(f'[data-action="{key}"]').filter(visible=True).first

with sync_playwright() as p:
    b=getattr(p,engine).launch(**({"executable_path":binary} if binary else {}))
    for id, query, minutes in [
        ("exp019-farmer-carry-and-thumb-side-wrist","фермерская прогулка и работа",15),
        ("exp019-suspension-y-and-floor-squat","петли для плеч и присед",15),
        ("exp019-band-row-and-hollow-hold","тяга закреплённой ленты",14),
        ("exp019-cross-taps-with-tree-balance","перекрёстные касания и поза",12),
        ("exp004-hip-adductors-abductors-floor","внутренняя и наружная поверхность",10),
        ("exp014-adductors-active-and-roller","приводящие активная работа",9),
    ]:
        page=b.new_page(viewport={"width":393,"height":852},is_mobile=True,has_touch=True)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(origin)
        for key,val in {"name":"FORMA QA","age":"31","height":"179","weight":"77"}.items():
            page.locator("#"+key).fill(val)
        page.locator('[data-onboarding="next"]').click()
        page.locator('[data-goal="muscle"]').click()
        page.locator('[data-onboarding="next"]').click()
        page.locator('[data-onboarding="finish"]').click()
        action(page,"trainer-done").click()
        page.locator('.bottom-nav [data-screen="catalog"]').click()
        action(page,"catalog-search").click()
        page.locator("#catalogQuery").fill(query)
        el=page.locator(f'[data-action="catalog-open"][data-id="{id}"]')
        expect(el).to_be_visible()
        expect(el.locator('img')).to_have_count(1)
        el.scroll_into_view_if_needed()
        expect(el.locator('img')).to_be_visible()
        assert el.locator('img').evaluate('(e)=>e.complete && e.naturalWidth>0'),id
        if not id.startswith("exp019"):
            expect(el.locator('img')).to_have_attribute('src', '/assets/exercise-expansion/017/side_lying_hip_adduction-v2-thumb.webp')
        el.click()
        expect(page.locator(".v2-detail-meta")).to_contain_text(f"{minutes} мин")
        action(page,"catalog-start").click()
        expect(page.locator(".current-exercise h1")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        if "farmer-carry" in id:
            expect(page.locator("#holdClock")).to_have_text("00:20")
            expect(page.locator('[data-set-weight="0"]')).to_be_enabled()
        if "cross-taps" in id:
            expect(page.locator("#holdClock")).to_have_text("00:28")
            action(page,"next-exercise").click()
            expect(page.locator("#holdClock")).to_have_text("00:12")
        if not id.startswith("exp019"):
            action(page,"next-exercise").click()
            page.locator('[data-exercise="side_lying_hip_adduction"]').filter(visible=True).first.click()
            sheet=page.locator('[role="dialog"]').filter(has=page.locator("#exerciseCardTitle"))
            expect(sheet).to_be_visible()
            sheet.locator("details summary").click()
            expect(sheet).to_contain_text("Верхнюю согни и поставь её стопу на коврик позади нижней ноги")
            for name in ("side_lying_hip_adduction-v2-full.webp","side_lying_hip_adduction-setup-v2-full.webp"):
                img=sheet.locator(f'img[src$="{name}"]')
                img.scroll_into_view_if_needed()
                expect(img).to_be_visible()
                assert img.evaluate('(e)=>e.complete && e.naturalWidth===1200'),name
        assert not errors,errors
        print(id,minutes,"minutes; cover, detail, and start verified",flush=True)
        page.close()
    b.close()
