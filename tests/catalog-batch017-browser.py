"""Local browser smoke for all five new batch-017 cards."""
import os
from playwright.sync_api import sync_playwright, expect

origin=os.getenv("FORMA_ORIGIN","http://127.0.0.1:48991/")
engine=os.getenv("FORMA_ENGINE","webkit")
binary=os.getenv(engine.upper()+"_PATH")
def action(p,key): return p.locator(f'[data-action="{key}"]').filter(visible=True).first

with sync_playwright() as p:
    b=getattr(p,engine).launch(**({"executable_path":binary} if binary else {}))
    for id, query, minutes in [
        ("exp017-step-down-and-adductor-mobility","низкая ступень",10),
        ("exp017-calf-machine-and-ankle-range","икры в тренажёре",11),
        ("exp017-standing-frontal-mobility","широкая стойка и боковые",13),
        ("exp017-mini-band-overhead-shoulder-control","мини-лента контроль плеч",8),
        ("exp017-one-bell-and-band-pull","одна гиря и тяга ленты",15),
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
        if "standing-frontal" in id:
            expect(page.locator("#holdClock")).to_have_text("00:15")
        if "calf-machine" in id or "one-bell" in id:
            action(page,"next-exercise").click()
            expect(page.locator('[data-set-weight="0"]')).to_be_enabled()
        if "calf-machine" in id:
            expect(page.locator(".current-exercise h1")).to_contain_text("Подъём на носки")
        if "one-bell" in id:
            expect(page.locator(".current-exercise h1")).to_contain_text("Становая тяга гири")
        assert not errors,errors
        print(id,minutes,"minutes; cover, detail, and start verified",flush=True)
        page.close()
    b.close()
