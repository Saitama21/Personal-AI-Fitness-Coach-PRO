"""Exercise active time using synthetic local data in a real browser, not iOS.
Set FORMA_REALTIME=1 for two real-minute cases, otherwise use Playwright clock.
"""
import json
import os
from playwright.sync_api import sync_playwright, expect

ORIGIN = os.getenv("FORMA_ORIGIN", "http://127.0.0.1:48789")
REAL = os.getenv("FORMA_REALTIME") == "1"

def action(page, name):
    return page.locator(f'[data-action="{name}"]')

def state(page):
    return page.evaluate("JSON.parse(localStorage.getItem('forma-ai-state'))")

def elapsed(page):
    parts = list(map(int, page.locator("#workoutTimer").inner_text().split(":")))
    return sum(part * 60**index for index, part in enumerate(reversed(parts)))

def wait(page, ms):
    if REAL:
        page.wait_for_timeout(ms)
    else:
        page.clock.run_for(ms)

with sync_playwright() as playwright:
    browser = playwright.webkit.launch() if os.getenv("FORMA_WEBKIT")=="1" else playwright.chromium.launch(executable_path=os.environ["CHROMIUM_PATH"], args=["--no-sandbox"])
    context = browser.new_context(viewport={"width":393,"height":852}, is_mobile=True, has_touch=True, locale="ru")
    page = context.new_page()
    if not REAL:
        page.clock.install()
    errors=[]
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(ORIGIN)
    page.locator("#name").wait_for()
    for key,value in {"name":"FORMA QA","age":"31","height":"179","weight":"77"}.items():
        page.locator("#"+key).fill(value)
    page.locator("[data-onboarding=next]").tap()
    page.locator("[data-goal=muscle]").tap()
    page.locator("[data-onboarding=next]").tap()
    page.locator("[data-onboarding=finish]").tap()
    action(page,"trainer-done").tap()
    saved_profile=state(page)["profile"]
    saved_plan=state(page)["plan"]
    page.locator('.bottom-nav [data-screen="catalog"]').tap()
    action(page,"catalog-search").tap()
    page.locator("#catalogQuery").fill("Кор и задняя цепь")
    page.locator('[data-action="catalog-open"][data-id="diana-core-posterior-chain"]').tap()
    action(page,"catalog-start").tap()
    timer=page.locator("#workoutTimer")
    expect(timer).to_be_visible()
    started=elapsed(page)
    wait(page,60000)
    counted=elapsed(page)-started
    assert abs(counted-60)<=2,counted
    print(f"PASS: active 60 s → {counted} s ({'real' if REAL else 'controlled clock'})", flush=True)
    action(page,"toggle-workout-clock").tap()
    expect(page.get_by_text("На паузе",exact=True)).to_be_visible()
    paused=elapsed(page)
    wait(page,60000)
    assert elapsed(page)==paused,(elapsed(page),paused)
    print("PASS: explicit 60 s pause → 0 s added",flush=True)
    action(page,"toggle-workout-clock").tap()
    first=page.locator('[data-set-reps="0"]')
    first.fill("13")
    page.locator('[data-set-done="0"]').tap()
    assert state(page)["activeSession"]["restTimer"]
    before=elapsed(page)
    wait(page,2800)
    assert elapsed(page)-before>=2, "ordinary rest should count"
    before=elapsed(page)
    page.locator(".current-art").tap()
    expect(page.locator(".bottom-sheet")).to_be_visible()
    wait(page,1200)
    page.locator(".bottom-sheet .close-button").tap()
    assert elapsed(page)>before, "viewing technique should count"
    before=elapsed(page)
    action(page,"next-exercise").tap()
    action(page,"prev-exercise").tap()
    assert elapsed(page)>=before, "changing exercises should not reset elapsed time"
    page.evaluate("""() => {
      Object.defineProperty(document, 'visibilityState', {configurable:true,get:()=> 'hidden'});
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    hidden_seconds=state(page)["activeSession"]["workoutClock"]["elapsedMs"]//1000
    wait(page,21000)
    page.evaluate("""() => {
      delete document.visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    assert elapsed(page)==hidden_seconds
    expect(page.get_by_text("На паузе",exact=True)).to_be_visible()
    previous=state(page)
    page.reload()
    action(page,"resume-session").tap()
    expect(page.get_by_text("На паузе",exact=True)).to_be_visible()
    assert elapsed(page)==hidden_seconds
    current=state(page)
    assert current["profile"]==saved_profile and current["plan"]==saved_plan
    assert current["activeSession"]["workout"]["exercises"]==previous["activeSession"]["workout"]["exercises"]
    expect(first).to_have_value("13")
    expect(page.locator('[data-set-done="0"]')).to_have_attribute("aria-pressed","true")
    print("PASS: simulated visibility lifecycle and reload retain exact checkpoint, profile, plan, input and checked set",flush=True)
    # Downgrade only the synthetic fixture's serialized session to the previous schema.
    page.evaluate("""() => {
      const key='forma-ai-state', saved=JSON.parse(localStorage.getItem(key));
      delete saved.activeSession.workoutClock;
      saved.activeSession.workoutStartedAt=Date.now()-149731000;
      saved.logs.push({id:'qa-legacy', title:'Контрольная старая запись', createdAt:new Date(Date.now()-86_400_000).toISOString(),
          duration:149731, entries:[{unit:'кг',sets:[{weight:5,reps:13,done:true}]}]});
      window.legacyFixture=JSON.stringify(saved);
    }""")
    fixture=page.evaluate("window.legacyFixture")
    # Closing a page normally writes a checkpoint; reseed in an isolated new tab.
    page.close()
    page=context.new_page()
    if not REAL:
        page.clock.install()
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.add_init_script(f"""if(!sessionStorage.seeded){{localStorage.setItem('forma-ai-state', {json.dumps(fixture)});sessionStorage.seeded='1'}}""")
    page.goto(ORIGIN)
    action(page,"resume-session").tap()
    expect(page.get_by_text("На паузе",exact=True)).to_be_visible()
    expect(page.locator(".workout-clock-notice")).to_be_visible()
    assert elapsed(page)==0
    expect(page.locator('[data-set-reps="0"]')).to_have_value("13")
    expect(page.locator('[data-set-done="0"]')).to_have_attribute("aria-pressed","true")
    action(page,"toggle-workout-clock").tap()
    wait(page,3200)
    action(page,"toggle-workout-clock").tap()
    final=elapsed(page)
    assert final>=3
    action(page,"request-finish-workout").filter(visible=True).first.tap()
    action(page,"confirm-finish-workout").tap()
    action(page,"submit-readiness").tap()
    expect(page.locator(".bottom-sheet")).to_contain_text("Тренировка сохранена не полностью")
    log=state(page)["logs"][-1]
    assert log["duration"]==final and log["durationSource"]=="partial",log
    page.get_by_role("button",name="Закрыть").tap()
    old_card=page.locator(".v2-menu-row").filter(has_text="Контрольная старая запись")
    expect(old_card).to_contain_text("41:35:31 (не подтверждено)")
    previous=state(page)["logs"][0]
    action(old_card,"edit-workout-duration").tap()
    page.locator("#workoutDurationInput").fill("00:31:12")
    action(page,"review-workout-duration").tap()
    assert state(page)["logs"][0]==previous
    action(page,"confirm-workout-duration").tap()
    new=state(page)["logs"][0]
    assert new=={**previous,"duration":1872,"durationSource":"manual","originalDuration":149731}
    expect(old_card).to_contain_text("31:12 (уточнено)")
    assert state(page)["plan"]==saved_plan and state(page)["profile"]==saved_profile
    assert not errors,errors
    print("PASS: legacy 2495:31 restored at 00:00/paused with sets intact; finished duration matched display; history correction requires confirmation and keeps original", flush=True)
    browser.close()
