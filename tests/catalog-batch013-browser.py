"""Local browser smoke for all five new batch-013 cards."""
import os
from playwright.sync_api import sync_playwright, expect

origin=os.getenv("FORMA_ORIGIN","http://127.0.0.1:48989/")
engine=os.getenv("FORMA_ENGINE","webkit")
binary=os.getenv(engine.upper()+"_PATH")
def action(p,key): return p.locator(f'[data-action="{key}"]').filter(visible=True).first

with sync_playwright() as p:
    b=getattr(p,engine).launch(**({"executable_path":binary} if binary else {}))
    for id, query, minutes in [
        ("exp013-slamball-and-side-bracing","слэмбол бросок",13),
        ("exp013-pull-at-mid-anchor-and-floor-press","эспандер и гантели",15),
        ("exp013-fitball-wall-and-calf-support","фитбол у стены",13),
        ("exp013-one-bell-and-pike-press","одна гиря и пол",13),
        ("exp013-bars-and-band-horizontal-pull","брусья и эспандер",14),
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
        if "slamball" in id:
            action(page,"next-exercise").click()
            expect(page.locator(".current-exercise h1")).to_contain_text("Бросок слэмбола")
            expect(page.locator('[data-set-weight="0"]')).to_be_enabled()
        assert not errors,errors
        print(id,minutes,"minutes; cover, detail, and start verified",flush=True)
        page.close()
    b.close()
