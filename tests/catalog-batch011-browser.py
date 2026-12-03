"""Local browser smoke for all seven new batch-011 cards."""
import os
from playwright.sync_api import sync_playwright, expect

origin=os.getenv("FORMA_ORIGIN","http://127.0.0.1:48989/")
engine=os.getenv("FORMA_ENGINE","webkit")
binary=os.getenv(engine.upper()+"_PATH")
def action(p,key): return p.locator(f'[data-action="{key}"]').filter(visible=True).first

with sync_playwright() as p:
    b=getattr(p,engine).launch(**({"executable_path":binary} if binary else {}))
    for id, query, minutes in [
        ("exp011-bike-and-treadmill-machine-change","велотренажёр и дорожка",36),
        ("exp011-battle-rope-and-up-down-control","канаты и стул",13),
        ("exp011-two-kettlebells-and-wall-ankle","две гири и стена",11),
        ("exp011-floor-pilates-seated-and-supine","пилатес контроль таза",14),
        ("exp011-rear-delts-and-vertical-bar","турник и гантели",16),
        ("exp011-fitball-curl-and-seated-spine","фитбол и коврик",14),
        ("exp011-hip-adduction-and-calf-gym","тренажёры приводящие мышцы",18),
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
        el.click()
        expect(page.locator(".v2-detail-meta")).to_contain_text(f"{minutes} мин")
        action(page,"catalog-start").click()
        expect(page.locator(".current-exercise h1")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        if "bike-and-treadmill" in id:
            expect(page.locator(".current-exercise h1")).to_contain_text("Педалирование",ignore_case=True)
            expect(page.locator("#holdClock")).to_have_text("11:00")
            expect(page.locator('[data-set-weight="0"]')).to_be_disabled()
            action(page,"next-exercise").click()
            expect(page.locator(".current-exercise h1")).to_contain_text("Ходьба на беговой дорожке")
            expect(page.locator("#holdClock")).to_have_text("10:00")
        assert not errors,errors
        print(id,minutes,"minutes; cover, detail, and start verified",flush=True)
        page.close()
    b.close()
