"""Verify medicine-ball weight and repetitions in two existing catalog workouts."""
import os
from playwright.sync_api import sync_playwright, expect

origin=os.getenv("FORMA_ORIGIN","http://127.0.0.1:48987/")
engine=os.getenv("FORMA_ENGINE","webkit")
binary=os.getenv(engine.upper()+"_PATH")
def action(page, key):
    return page.locator(f'[data-action="{key}"]').filter(visible=True).first
def state(page):
    return page.evaluate("JSON.parse(localStorage.getItem('forma-ai-state'))")

with sync_playwright() as p:
    browser=getattr(p,engine).launch(**({"executable_path":binary} if binary else {}))
    for card, query, count in [
        ("exp001-slam-ball-power","короткая работа на мощность",0),
        ("exp006-slam-ball-with-ropes","набивной мяч и канаты",1),
    ]:
        page=browser.new_page(viewport={"width":393,"height":852},is_mobile=True,has_touch=True)
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.goto(origin)
        for key,value in {"name":"FORMA QA","age":"31","height":"179","weight":"77"}.items(): page.locator("#"+key).fill(value)
        page.locator('[data-onboarding="next"]').click()
        page.locator('[data-goal="muscle"]').click()
        page.locator('[data-onboarding="next"]').click()
        page.locator('[data-onboarding="finish"]').click()
        action(page,"trainer-done").click()
        page.locator('.bottom-nav [data-screen="catalog"]').click()
        action(page,"catalog-search").click()
        page.locator("#catalogQuery").fill(query)
        page.locator(f'[data-action="catalog-open"][data-id="{card}"]').click()
        action(page,"catalog-start").click()
        for _ in range(count): action(page,"next-exercise").click()
        expect(page.locator(".current-exercise h1")).to_contain_text("Бросок слэмбола")
        kg=page.locator('[data-set-weight="0"]')
        sec=page.locator('[data-set-reps="0"]')
        expect(kg).to_be_enabled()
        reps=sec
        kg.fill("4")
        reps.fill("6")
        page.locator('[data-set-done="0"]').click()
        expect(page.locator('[data-set-done="0"]')).to_have_attribute('aria-pressed','true')
        page.reload()
        action(page,"resume-session").click()
        expect(kg).to_have_value("4")
        expect(sec).to_have_value("6")
        action(page,"request-finish-workout").click()
        action(page,"confirm-finish-workout").click()
        action(page,"submit-readiness").click()
        log=state(page)["logs"][-1]
        e=log["entries"][count]
        assert e["sets"][0]=={"weight":4,"reps":6,"done":True} and e["unit"]=="кг" and not e.get("perSide")
        page.reload()
        assert state(page)["logs"][-1]==log and not errors, errors
        print(card,"4 kg + 6 repetitions; reload and journal verified",flush=True)
        page.close()
    browser.close()
