"""Local browser smoke for all five new batch-023 cards."""
import os
from playwright.sync_api import sync_playwright, expect

origin=os.getenv("FORMA_ORIGIN","http://127.0.0.1:48991/")
engine=os.getenv("FORMA_ENGINE","webkit")
binary=os.getenv(engine.upper()+"_PATH")
def action(p,key): return p.locator(f'[data-action="{key}"]').filter(visible=True).first

with sync_playwright() as p:
    b=getattr(p,engine).launch(**({"executable_path":binary} if binary else {}))
    for id, query, minutes in [
        ("exp023-seated-knee-flexion-and-extension","зал сгибание и разгибание",16),
        ("exp023-kettlebell-hinge-step-and-shoulder-tap","одна гиря спуск со ступени",21),
        ("exp023-light-dumbbells-rotator-and-wrist","лёгкие гантели наружная ротация",16),
        ("exp023-bodyweight-squat-pike-and-plank","без инвентаря присед жим",19),
        ("exp023-barbell-hinge-and-machine-quads","штанга и разгибатель",22),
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
        if "seated-knee" in id or "barbell-hinge" in id:
            for _ in range(2): action(page,"next-exercise").click()
            expect(page.locator(".current-exercise h1")).to_contain_text("Разгибание ног")
            expect(page.locator('[data-set-weight="0"]')).to_be_enabled()
        if "bodyweight-squat" in id:
            for _ in range(3): action(page,"next-exercise").click()
            expect(page.locator(".current-exercise")).to_contain_text("на каждую сторону")
            expect(page.locator('[data-set-weight="0"]')).to_be_disabled()
        assert not errors,errors
        print(id,minutes,"minutes; cover, detail, and start verified",flush=True)
        page.close()
    b.close()
