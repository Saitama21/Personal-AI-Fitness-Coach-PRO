"""Same-origin synthetic glass.8 → glass.9 upgrade; start tests/release-upgrade-proxy.py."""
import json
import os
from playwright.sync_api import expect, sync_playwright

ORIGIN=os.getenv("FORMA_ORIGIN","http://127.0.0.1:48782")
def stored(page):return page.evaluate("JSON.parse(localStorage.getItem('forma-ai-state'))")
def action(page,name):return page.locator(f'[data-action="{name}"]')
def wait_cache(page,version):
    page.wait_for_function("""async version => navigator.serviceWorker.controller &&
      (await caches.keys()).includes('forma-ai-v2-liquid-glass-'+version)""",arg=version,timeout=120000)

with sync_playwright() as pw:
    browser=pw.webkit.launch() if os.getenv("FORMA_WEBKIT")=="1" else pw.chromium.launch(executable_path=os.environ["CHROMIUM_PATH"],args=["--no-sandbox"])
    ctx=browser.new_context(viewport={"width":393,"height":852},is_mobile=True,has_touch=True)
    p=ctx.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(ORIGIN)
    wait_cache(p,"8")
    for k,v in {"name":"FORMA QA","age":"31","height":"179","weight":"77"}.items():
        p.locator("#"+k).fill(v)
    p.locator('[data-onboarding=next]').tap()
    p.locator('[data-goal=muscle]').tap()
    p.locator('[data-onboarding=next]').tap()
    p.locator('[data-onboarding=finish]').tap()
    action(p,"trainer-done").tap()
    action(p,"start-workout").filter(visible=True).first.tap()
    p.locator('[data-set-reps="0"]').fill("11")
    p.locator('[data-set-done="0"]').tap()
    p.locator('[data-set-reps="1"]').fill("13")
    p.wait_for_function("() => JSON.parse(localStorage.getItem('forma-ai-state')).activeSession.workout.exercises[0].setLogs[1].reps===13")
    fixture=p.evaluate("""() => {const s=JSON.parse(localStorage.getItem('forma-ai-state'));
      s.activeSession.workoutStartedAt=Date.now()-149731000;
      s.logs=[{id:"qa-legacy",title:"Старая запись QA",createdAt:new Date().toISOString(),duration:149731,
        status:"completed",entries:[{exerciseId:"bodyweight_squat",name:"Приседания",unit:"повт.",
          sets:[{done:true,reps:10,weight:0}]}]}];
      return JSON.stringify(s);}""")
    p.close();p=ctx.new_page()
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.add_init_script(f"if (!sessionStorage.seeded) {{ localStorage.setItem('forma-ai-state', {json.dumps(fixture)}); sessionStorage.seeded='1'; }}")
    p.goto(ORIGIN)
    action(p,"resume-session").wait_for()
    prior=stored(p)
    response=p.request.post(ORIGIN+"/test-switch")
    assert response.ok
    p.evaluate("""async () => {const r=await navigator.serviceWorker.ready; await r.update();}""")
    wait_cache(p,"9")
    p.goto(ORIGIN+"/?new-release")
    action(p,"resume-session").tap()
    expect(p.locator("#workoutTimer")).to_have_text("00:00")
    expect(p.locator(".workout-clock-status")).to_have_text("На паузе")
    expect(p.locator(".workout-clock-notice")).to_be_visible()
    p.wait_for_function("() => JSON.parse(localStorage.getItem('forma-ai-state')).activeSession.workoutClock?.elapsedMs===0")
    upgraded=stored(p)
    assert upgraded["logs"]==prior["logs"] and upgraded["profile"]==prior["profile"] and upgraded["plan"]==prior["plan"]
    assert upgraded["activeSession"]["workout"]["exercises"][0]["setLogs"]==prior["activeSession"]["workout"]["exercises"][0]["setLogs"]
    # Cold offline document with the same browser data; no reinstall/site reset.
    if os.getenv("FORMA_WEBKIT") == "1":
        assert p.request.post(ORIGIN+"/test-network-drop").ok
    else:
        ctx.set_offline(True)
    p.close()
    p=ctx.new_page()
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(ORIGIN+"/?cold-offline")
    action(p,"resume-session").tap()
    expect(p.locator("#workoutTimer")).to_have_text("00:00")
    expect(p.locator('[data-set-done="0"]')).to_have_attribute("aria-pressed","true")
    expect(p.locator('[data-set-reps="1"]')).to_have_value("13")
    assert stored(p)["logs"]==prior["logs"]
    assert p.evaluate("""async () => {
      const c=await caches.open('forma-ai-v2-liquid-glass-9');
      return !!(await c.match('/icons/forma-pink-maskable-v2-512.png')) && !(await c.match('/icons/forma-pink-maskable-512.png'));}""")
    assert not errors, errors
    print("PASS glass.8→.9: profile, plan, legacy history, checked set, edited incomplete set and cold offline launch; legacy timer paused/unknown")
