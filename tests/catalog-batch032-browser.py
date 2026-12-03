"""Local browser smoke for all six new batch-032 cards."""
import os
from playwright.sync_api import sync_playwright, expect

origin=os.getenv("FORMA_ORIGIN","http://127.0.0.1:48991/")
engine=os.getenv("FORMA_ENGINE","webkit")
binary=os.getenv(engine.upper()+"_PATH")
def action(p,key): return p.locator(f'[data-action="{key}"]').filter(visible=True).first

with sync_playwright() as p:
    b=getattr(p,engine).launch(**({"executable_path":binary} if binary else {}))
    for id, query, minutes in [
        ("exp032-bench-pullover-and-supported-row","скамья гантели тяга",21),
        ("exp032-cables-press-row-and-anti-rotation","блоки жим от груди тяга сидя",23),
        ("exp032-reverse-lunge-and-wall-hold","дома обратный выпад",16),
        ("exp032-tree-open-book-and-seated-fold","баланс подвижность дерево",12),
        ("exp032-steady-row-and-floor-bridge","гребля ровном темпе",30),
        ("exp032-fitball-squat-and-supported-lateral-steps","фитбол у стены боковые",16),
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
        if "reverse-lunge" in id:
            action(page,"next-exercise").click()
            expect(page.locator('[data-set-weight="0"]')).to_be_disabled()
            art=page.locator('.current-art[data-exercise="reverse_lunge"]')
            expect(art).to_be_visible()
            assert "reverse_lunge-bodyweight-bottom" in art.locator("img").get_attribute("src")
            art.click()
            dialog=page.locator('[data-exercise-dialog="reverse_lunge"]')
            expect(dialog.locator('img[src*="reverse_lunge-bodyweight-bottom"]')).to_be_visible()
            dialog.get_by_text("Дополнительные фазы",exact=False).first.click()
            expect(dialog.locator('img[src*="reverse_lunge-bodyweight-start"]')).to_be_visible()
            dialog.locator('.close-button').click()
            action(page,"next-exercise").click()
            expect(page.locator("#holdClock")).to_have_text("00:16")
        if "and-anti-rotation" in id:
            for _ in range(3): action(page,"next-exercise").click()
            expect(page.locator(".current-exercise h1")).to_contain_text("Палофа")
            expect(page.locator('[data-set-weight="0"]')).to_be_enabled()
        if "steady-row" in id:
            action(page,"next-exercise").click()
            expect(page.locator("#holdClock")).to_have_text("15:00")
            expect(page.locator('[data-set-weight="0"]')).to_be_disabled()
        assert not errors,errors
        print(id,minutes,"minutes; cover, detail, and start verified",flush=True)
        page.close()
    b.close()
