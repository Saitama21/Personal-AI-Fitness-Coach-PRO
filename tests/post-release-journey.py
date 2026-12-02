"""Mobile Chromium regression against a running FORMA release candidate."""
import json
import os
import urllib.parse

from playwright.sync_api import expect, sync_playwright

ORIGIN = os.getenv("FORMA_ORIGIN", "http://127.0.0.1:48786").rstrip("/")
PATH = os.getenv("CHROMIUM_PATH")
WIDTH = int(os.getenv("FORMA_WIDTH", "393"))
EXPECTED_CACHE = os.getenv("FORMA_EXPECTED_CACHE", "forma-ai-v2-liquid-glass-4")
STATE = "forma-ai-state"
VERIFY_RECOMMENDATION_COPY = os.getenv("FORMA_VERIFY_RECOMMENDATION_COPY") == "1"
FLOOR_ONLY = os.getenv("FORMA_FLOOR_ONLY") == "1"


def action(page, name):
    return page.locator(f'[data-action="{name}"]')


def state(page):
    return page.evaluate("(key) => JSON.parse(localStorage.getItem(key))", STATE)


def current(page):
    session = state(page)["activeSession"]
    return session["workout"]["exercises"][session["workoutIndex"]]


def mark(page, index):
    control = page.locator(f'[data-set-done="{index}"]')
    if control.get_attribute("aria-pressed") != "true":
        control.tap()
    expect(control).to_have_attribute("aria-pressed", "true")


def manifests(page, cdp):
    file = cdp.send("Page.getAppManifest")
    assert not [error for error in file["errors"] if error.get("critical")], file
    manifest = json.loads(file["data"])
    assert manifest["start_url"] == manifest["scope"] == "/" and manifest["display"] == "standalone"
    assert manifest["short_name"] and manifest["name"]
    for icon in manifest["icons"]:
        size = icon["sizes"].split("x")
        request = page.request.get(urllib.parse.urljoin(ORIGIN, icon["src"]))
        assert request.ok and request.headers["content-type"] == "image/png"
        assert request.body()[:8] == b"\x89PNG\r\n\x1a\n"
        assert [int.from_bytes(request.body()[step:step+4], "big") for step in (16, 20)] == [int(x) for x in size]
    installability = cdp.send("Page.getInstallabilityErrors")["installabilityErrors"]
    assert not installability, installability
    print("PASS: CDP installability criteria, standalone manifest, icon dimensions, active SW")


with sync_playwright() as p:
    args = ["--no-sandbox"]
    if os.getenv("FORMA_BROWSER_PROXY"):
        args.append("--proxy-server=" + os.environ["FORMA_BROWSER_PROXY"])
    browser = p.chromium.launch(executable_path=PATH, args=args)
    context = browser.new_context(viewport={"width":WIDTH,"height":852}, is_mobile=True, has_touch=True,
                                  timezone_id="Europe/Kyiv", locale="ru")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(ORIGIN, timeout=90000)
    cdp = context.new_cdp_session(page)
    page.wait_for_function("""async cache => navigator.serviceWorker.controller &&
        (await caches.keys()).includes(cache)""", arg=EXPECTED_CACHE, timeout=120000)
    manifests(page, cdp)
    for selector, value in [("name","Иван QA"),("age","31"),("height","179"),("weight","77")]:
        page.locator("#" + selector).fill(value)
    page.locator("#sex").select_option("male")
    page.locator('[data-onboarding="next"]').tap()
    page.locator('[data-goal="muscle"]').tap()
    page.locator('[data-onboarding="next"]').tap()
    page.locator('[data-location="home"]').tap()
    dumbbells = page.locator('[data-equipment="dumbbells"]')
    has_dumbbells = "selected" in (dumbbells.get_attribute("class") or "").split()
    if has_dumbbells == FLOOR_ONLY:
        dumbbells.tap()
    if not FLOOR_ONLY:
        page.locator("#onboardDumbbellMode").select_option("fixed")
        page.locator("#onboardDumbbellKg").fill("5")
    page.locator('[data-onboarding="finish"]').tap()
    action(page, "trainer-select").first.wait_for()
    action(page, "trainer-select").filter(has_text="Диана").tap()
    action(page, "trainer-done").tap()
    profile = state(page)["profile"]
    starting = state(page)["plan"]
    assert profile["sex"] == "male" and state(page)["trainer"] == "diana"
    if FLOOR_ONLY:
        assert profile["equipment"] == ["bodyweight"]
    else:
        assert profile["dumbbellMode"] == "fixed" and profile["maxDumbbellKg"] == 5
    assert len(starting["weeks"]) == 8
    action(page, "plan").first.tap()
    action(page, "start-workout").first.tap()
    page.locator(".workout-screen").wait_for()
    # Locate a compatible substitute before work; then verify the partial replacement retains recorded data.
    for _ in range(len(state(page)["activeSession"]["workout"]["exercises"])):
        action(page, "open-replacement").tap()
        offers = page.locator("[data-replacement-variant=pause]" if FLOOR_ONLY else "[data-replacement-id]")
        if offers.count() and len(current(page)["setLogs"]) >= 2:
            original = current(page)
            candidate = original["id"] if FLOOR_ONLY else offers.first.get_attribute("data-replacement-id")
            page.get_by_role("button", name="Закрыть").tap()
            break
        page.get_by_role("button", name="Закрыть").tap()
        action(page, "next-exercise").tap()
    else:
        raise AssertionError("No compatible multi-set exercise offered a replacement")
    mark(page, 0)
    rest = state(page)["activeSession"]["restTimer"]
    assert rest["duration"] > 0, rest
    action(page, "rest-pause").tap()
    assert state(page)["activeSession"]["restTimer"].get("pausedMs") is not None
    action(page, "rest-add").tap()
    assert state(page)["activeSession"]["restTimer"]["duration"] > rest["duration"]
    action(page, "rest-skip").tap()
    assert state(page)["activeSession"]["restTimer"] is None
    action(page, "open-replacement").tap()
    page.locator("[data-replacement-variant=pause]" if FLOOR_ONLY else f'[data-replacement-id="{candidate}"]').tap()
    replacement = current(page)
    assert replacement["id"] == candidate and replacement["movementPattern"] == original["movementPattern"]
    kept = next(x for x in state(page)["activeSession"]["workout"]["exercises"] if x["id"] == original["id"])
    assert kept["setLogs"][0]["done"] is True
    if FLOOR_ONLY:
        assert kept["formVariant"] == "pause" and len(kept["setLogs"]) == len(original["setLogs"])
        assert not kept["setLogs"][0].get("formVariant") and kept["setLogs"][1]["formVariant"] == "pause"
    else:
        assert len(kept["setLogs"]) == 1
    action(page, "exit-workout").tap()
    action(page, "resume-session").tap()
    assert current(page)["id"] == candidate
    # Revisit every item without altering the completed set.
    while state(page)["activeSession"]["workoutIndex"]:
        action(page, "prev-exercise").tap()
    count = len(state(page)["activeSession"]["workout"]["exercises"])
    for offset in range(count):
        for day_set in range(len(current(page)["setLogs"])):
            mark(page, day_set)
        if offset < count - 1:
            action(page, "next-exercise").tap()
    action(page, "request-finish-workout").filter(visible=True).first.tap()
    action(page, "confirm-finish-workout").tap()
    action(page, "submit-readiness").tap()
    expect(page.locator(".bottom-sheet")).to_contain_text("Анализ завершён")
    if VERIFY_RECOMMENDATION_COPY and FLOOR_ONLY:
        sheet = page.locator(".bottom-sheet")
        expect(sheet).to_contain_text("Закрепить текущий уровень")
        expect(sheet).to_contain_text("Сохрани текущий вариант упражнения. Выполняй повторения плавно, с устойчивой техникой.")
        assert not any(term in sheet.inner_text().lower() for term in ("оставить вес", "сохрани вес", "рабочий вес", "добавить вес", "повысь вес", "снизь вес", "вес не форсируем", "вес остаётся"))
        assert sheet.locator("li p").evaluate_all("""nodes => nodes.every(node => {
            const css = getComputedStyle(node);
            return node.clientHeight >= node.scrollHeight && node.clientWidth >= node.scrollWidth &&
                css.textOverflow !== 'ellipsis' && css.webkitLineClamp === 'none';
        })""")
    completed = state(page)
    assert completed["activeSession"] is None and completed["logs"][-1]["status"] == "completed"
    if FLOOR_ONLY:
        entries = [entry for entry in completed["logs"][-1]["entries"] if entry["exerciseId"] == original["id"]]
        assert len(entries) == 1, entries
        assert len(entries[0]["sets"]) == len(original["setLogs"]), entries
        assert not entries[0]["sets"][0].get("formVariant") and entries[0]["sets"][1]["formVariant"] == "pause"
    assert completed["analyses"] and not completed["pending"]
    assert completed["plan"]["id"] == starting["id"] and completed["plan"] != starting
    context.set_offline(True)
    page.goto(ORIGIN + "/")
    page.locator('.bottom-nav [data-screen="progress"]').tap()
    assert state(page)["logs"] == completed["logs"] and state(page)["plan"] == completed["plan"]
    assert state(page)["profile"] == profile
    assert not errors, errors
    print(f"PASS {WIDTH}px {'floor only' if FLOOR_ONLY else 'fixed DB 5kg'}: onboarding→8-week plan→sets/rest/pause/extend/skip→partial replacement→exit/resume→full completion/analysis→offline history reload")
    browser.close()
