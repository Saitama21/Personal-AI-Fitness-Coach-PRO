"""Verify the real service worker against a running FORMA build in Chromium.

Optional upgrade: serve baseline at FORMA_ORIGIN through a switchable local proxy,
then POST BASELINE_SWITCH. Set FORMA_BASELINE_VERSION and FORMA_CANDIDATE_VERSION
(version integers; default 3 and 4) to select the expected cache names.
The switch endpoint belongs to the test harness, not the app.
"""
import json
import os
import time
import urllib.request

from playwright.sync_api import sync_playwright

ORIGIN = os.getenv("FORMA_ORIGIN", "http://127.0.0.1:48776").rstrip("/")
SWITCH = os.getenv("BASELINE_SWITCH")
BASELINE_VERSION = int(os.getenv("FORMA_BASELINE_VERSION","3"))
CANDIDATE_VERSION = int(os.getenv("FORMA_CANDIDATE_VERSION","4"))
BASELINE_CACHE = f"forma-ai-v2-liquid-glass-{BASELINE_VERSION}"
CACHE = f"forma-ai-v2-liquid-glass-{CANDIDATE_VERSION}"
STATE = "forma-ai-state"
PROFILE = {"name":"Тест", "age":31, "height":170, "weight":63, "sex":"female",
           "goal":"muscle", "focus":"balanced", "level":"beginner", "daysPerWeek":3,
           "duration":45, "trainingDays":[0,2,4], "trainingLocation":"home",
           "equipment":["bodyweight","dumbbells"], "maxDumbbellKg":5}

def until(read, check, label, seconds=120):
    end = time.monotonic() + seconds
    last = None
    while time.monotonic() < end:
        last = read()
        if check(last):
            return last
        time.sleep(.3)
    raise AssertionError(f"{label}, last={last}")

def sw_message(page, kind, terminal=False):
    return page.evaluate("""([type, terminal]) => new Promise((resolve, reject) => {
        const chan = new MessageChannel(), current = navigator.serviceWorker.controller;
        if (!current) return reject(new Error("No controller"));
        const timeout=setTimeout(() => {chan.port1.close();reject(new Error(type + " timeout"));}, 240000);
        chan.port1.onmessage=({data})=>{
            if(terminal && !data.done && !data.error) return;
            clearTimeout(timeout); chan.port1.close(); resolve(data);
        };
        current.postMessage({type}, [chan.port2]);
    })""", [kind, terminal])

def active_cache(page):
    try:
        return page.evaluate("""() => new Promise(resolve=>{
            if(!navigator.serviceWorker.controller) return resolve(null);
            const chan = new MessageChannel();
            const t=setTimeout(()=>{chan.port1.close();resolve(null);},1500);
            chan.port1.onmessage=({data})=>{clearTimeout(t);chan.port1.close();resolve(data.cache);};
            navigator.serviceWorker.controller.postMessage({type:"FORMA_PHOTO_STATUS"},[chan.port2]);
        })""")
    except Exception as exc:
        if "Execution context was destroyed" not in str(exc):
            raise
        return None

def get_state(page):
    return page.evaluate("key => JSON.parse(localStorage.getItem(key))", STATE)

with sync_playwright() as pw:
    args = ["--no-sandbox"]
    if os.getenv("FORMA_BROWSER_PROXY"):
        args.append("--proxy-server=" + os.environ["FORMA_BROWSER_PROXY"])
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=args)
    context = browser.new_context(viewport={"width":393, "height":852}, is_mobile=True, has_touch=True,
                                  timezone_id="Europe/Kyiv")
    response = context.request.post(ORIGIN + "/api/plan/generate", data={"profile":PROFILE})
    assert response.ok, response.text()
    plan = response.json()["plan"]
    session = json.loads(json.dumps(plan["workouts"][0]))
    for exercise in session["exercises"]:
        exercise["setLogs"] = [{"set":i + 1, "done":True, "reps":8, "weight":0}
                               for i in range(exercise["sets"])]
    session["exercises"][0]["setLogs"][-1]["done"] = False
    logs = [{"id":"saved-before-upgrade", "createdAt":"2026-12-01T06:00:00.000Z",
             "title":"Тестовая запись", "workoutTitle":"Тестовая запись", "duration":60, "entries":[]}]
    seed = {"schemaVersion":5,"profile":PROFILE,"trainer":"ivan","theme":"light","plan":plan,"logs":logs,
            "activeSession":{"planId":plan["id"],"workout":session,"workoutIndex":0,"workoutStartedAt":1796191200000}}
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script(script=f"if (!localStorage.getItem('{STATE}')) localStorage.setItem('{STATE}', {json.dumps(json.dumps(seed))});")
    page.goto(ORIGIN, timeout=90000)
    baseline_assets = {}
    if SWITCH:
        until(lambda: active_cache(page), lambda key: key == BASELINE_CACHE, "baseline controller")
        if BASELINE_VERSION >= 4:
            old_pack = sw_message(page, "WARM_CATALOG", terminal=True)
            assert old_pack["done"] and old_pack["count"] == old_pack["total"], old_pack
            old_manifest = page.evaluate("async () => (await fetch('/data/offline-pack.json')).json()")
            baseline_assets = {x["path"]:x["sha256"] for x in old_manifest["images"]}
        with urllib.request.urlopen(urllib.request.Request(SWITCH, method="POST"), timeout=10) as result:
            assert result.status == 200
        page.evaluate("async () => (await navigator.serviceWorker.getRegistration()).update()")
    until(lambda: active_cache(page), lambda key: key == CACHE, "candidate controller")
    if SWITCH:
        try:
            page.goto(ORIGIN + "/", timeout=90000)
        except Exception as exc:
            if "net::ERR_ABORTED" not in str(exc):
                raise
        page.locator(f'script[src*="app.js?v=glass-{CANDIDATE_VERSION}"]').wait_for(state="attached")
    page.locator(".bottom-nav").wait_for()
    previous = sw_message(page, "OFFLINE_PACK_STATUS")
    manifest = page.evaluate("async () => (await fetch('/data/offline-pack.json')).json()")
    core = [image for image in manifest["images"] if image["core"]]
    total_bytes = sum(image["bytes"] for image in manifest["images"])
    assert "error" not in previous, previous
    assert previous["total"] == len(manifest["images"]) and previous["totalBytes"] == total_bytes, previous
    expected_on_upgrade = [x for x in manifest["images"]
                           if x["core"] or baseline_assets.get(x["path"]) == x["sha256"]]
    assert previous["count"] == len(expected_on_upgrade), previous
    assert previous["cachedBytes"] == sum(image["bytes"] for image in expected_on_upgrade), previous
    result = sw_message(page, "WARM_CATALOG", terminal=True)
    assert result["done"] and result["count"] == result["total"] == len(manifest["images"]), result
    assert result["cachedBytes"] == result["totalBytes"] == total_bytes, result
    assert CACHE in page.evaluate("() => caches.keys()")
    if SWITCH:
        assert BASELINE_CACHE not in page.evaluate("() => caches.keys()")

    context.set_offline(True)
    page.goto(ORIGIN + "/", timeout=90000)
    page.locator(".bottom-nav").wait_for()
    local = get_state(page)
    assert local["profile"]["sex"] == PROFILE["sex"]
    assert local["trainer"] == "ivan" and local["theme"] == "light" and local["logs"] == logs
    assert local["plan"]["id"] == plan["id"]
    assert local["activeSession"]["workout"]["exercises"][0]["setLogs"][0]["done"]
    failed = page.evaluate("""async images => {
        const failed = [];
        for (let i=0; i<images.length; i+=12) {
            await Promise.all(images.slice(i,i+12).map(async x => {
                try {
                    const r = await fetch(x.path), img = await createImageBitmap(await r.blob());
                    if(!r.ok || !img.width || !img.height) failed.push(x.path);
                    img.close();
                } catch {failed.push(x.path);}
            }));
        }
        return failed;
    }""", manifest["images"])
    assert failed == [], failed
    assert sw_message(page, "OFFLINE_PACK_STATUS") == {k:v for k,v in result.items() if k != "done"}
    assert page.evaluate("async () => (await fetch('/assets/exercises/retired.webp')).status") == 410
    page.locator("[data-action=go-coach]").first.tap()
    page.locator("#coachInput").fill("После подхода не могу нормально дышать, что делать?")
    page.get_by_role("button", name="Отправить").tap()
    assert "103" in page.locator(".message[role=alert]").last.inner_text()
    # Register a new set and finish a real plan workout while fully disconnected.
    page.locator("[data-action=resume-session]").first.tap()
    page.locator("[data-set-done]").last.tap()
    assert get_state(page)["activeSession"]["workout"]["exercises"][0]["setLogs"][-1]["done"]
    page.locator("[data-action=request-finish-workout]").first.tap()
    page.locator("[data-action=confirm-finish-workout]").tap()
    page.locator("[data-action=submit-readiness]").tap()
    completed = until(lambda: get_state(page), lambda state: len(state["logs"]) == 2
                      and not state["pending"], "offline workout completion")
    assert completed["logs"][0] == logs[0]
    assert completed["logs"][1]["status"] == "completed"
    assert completed["activeSession"] is None and completed["analyses"], completed
    assert completed["plan"]["id"] == plan["id"] and completed["plan"] != plan
    page.goto(ORIGIN + "/", timeout=90000)
    page.locator(".bottom-nav").wait_for()
    assert get_state(page)["logs"] == completed["logs"]
    assert get_state(page)["plan"] == completed["plan"]
    assert errors == [], errors
    print(f"PASS: cold offline, {manifest['workouts']} workouts, {manifest['exercises']} exercise cards; "
          f"{previous['count']} photos available before download → {result['total']} cached and decoded / {total_bytes} bytes; "
          "coach, profile/trainer and saved history preserved; new set and progression persisted.")
    browser.close()
