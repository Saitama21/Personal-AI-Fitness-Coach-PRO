"""Local browser smoke for all six new batch-033 cards."""
import os
from playwright.sync_api import sync_playwright, expect

origin=os.getenv("FORMA_ORIGIN","http://127.0.0.1:48991/")
engine=os.getenv("FORMA_ENGINE","webkit")
binary=os.getenv(engine.upper()+"_PATH")
def action(p,key): return p.locator(f'[data-action="{key}"]').filter(visible=True).first

with sync_playwright() as p:
    b=getattr(p,engine).launch(**({"executable_path":binary} if binary else {}))
    for id, query, minutes in [
        ("exp033-rope-waves-and-rowing-intervals","канаты эргометр короткие волны",23),
        ("exp033-supported-row-two-wrist-directions","гантели опора одноручная тяга",20),
        ("exp033-band-walk-hip-extension-and-tree","мини лента опора боковые",17),
        ("exp033-pilates-saw-reverse-curl-and-fold","пилатес пила сидя",13),
        ("exp033-full-body-reverse-lunge-pushup-and-bug","тело без инвентаря обратные",22),
        ("exp033-kettlebell-hinge-and-two-floor-braces","одна гиря тяга с пола",22),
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
        page.wait_for_function('(e)=>e.complete && e.naturalWidth>0',arg=el.locator('img').element_handle(),timeout=5000)
        el.click()
        expect(page.locator(".v2-detail-meta")).to_contain_text(f"{minutes} мин")
        action(page,"catalog-start").click()
        expect(page.locator(".current-exercise h1")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        if "rope-waves" in id:
            action(page,"next-exercise").click()
            expect(page.locator("#holdClock")).to_have_text("00:12")
            action(page,"next-exercise").click()
            expect(page.locator("#holdClock")).to_have_text("05:00")
        if "wrist-directions" in id:
            for _ in range(3): action(page,"next-exercise").click()
            expect(page.locator('[data-set-weight="0"]')).to_be_enabled()
            expect(page.locator(".current-exercise")).to_contain_text("на каждую сторону")
        if "reverse-lunge" in id:
            action(page,"next-exercise").click()
            expect(page.locator('[data-set-weight="0"]')).to_be_disabled()
            assert "reverse_lunge-bodyweight-bottom" in page.locator('.current-art[data-exercise="reverse_lunge"] img').get_attribute("src")
        if "floor-braces" in id:
            action(page,"next-exercise").click()
            expect(page.locator('[data-set-weight="0"]')).to_be_enabled()
            for _ in range(2): action(page,"next-exercise").click()
            expect(page.locator("#holdClock")).to_have_text("00:12")
            expect(page.locator('[data-set-weight="0"]')).to_be_disabled()
        assert not errors,errors
        print(id,minutes,"minutes; cover, detail, and start verified",flush=True)
        page.close()
    b.close()
