"""Local browser smoke for all three new batch-060 cards."""
import os
from playwright.sync_api import sync_playwright, expect

origin=os.getenv("FORMA_ORIGIN","http://127.0.0.1:48991/")
engine=os.getenv("FORMA_ENGINE","webkit")
binary=os.getenv(engine.upper()+"_PATH")
def action(p,key): return p.locator(f'[data-action="{key}"]').filter(visible=True).first

with sync_playwright() as p:
    b=getattr(p,engine).launch(**({"executable_path":binary} if binary else {}))
    for id, query, minutes in [
        ('exp060-row-and-cable-fly','тяга гантелей в наклоне и сведение',16),
        ('exp060-quiet-steps-and-butt-kicks','шаги с подъемом рук и легкий бег',12),
        ('exp060-calf-roller-and-wall-stretch','прокатывание икры и растяжка',13),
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
        def step():
            action(page,"next-exercise").click()
        def weight():
            return page.locator('[data-set-weight="0"]')
        def art(exercise_id):
            a=page.locator(f'.current-art[data-exercise="{exercise_id}"] img')
            expect(a).to_be_visible()
            page.wait_for_function('(e)=>e.complete && e.naturalWidth>0',arg=a.element_handle(),timeout=5000)
        if "cable" in id:
            step()
            art("dumbbell_bent_over_row")
            expect(weight()).to_be_enabled()
            expect(weight()).to_have_attribute("aria-label","Вес подхода 1, кг")
            step()
            art("cable_fly")
            expect(weight()).to_be_enabled()
            expect(weight()).to_have_attribute("aria-label","Сопротивление подхода 1, кг")
        elif "butt" in id:
            expect(page.locator("#holdClock")).to_have_text("00:25")
            step()
            art("low_impact_step_jack")
            expect(page.locator("#holdClock")).to_have_text("00:35")
            step()
            art("alternating_butt_kicks")
            expect(page.locator("#holdClock")).to_have_text("00:20")
            expect(weight()).to_be_disabled()
        else:
            expect(page.locator(".current-exercise")).to_contain_text("на каждую сторону")
            step()
            art("foam_roll_single_calf")
            expect(page.locator(".current-exercise")).to_contain_text("на каждую сторону")
            expect(page.locator("#holdClock")).to_have_text("00:25")
            step()
            art("wall_calf_stretch")
            expect(page.locator("#holdClock")).to_have_text("00:20")
            expect(weight()).to_be_disabled()
        assert not errors,errors
        print(id,minutes,"minutes; cover, detail, and start verified",flush=True)
        page.close()
    b.close()
