"""Manual runner: FORMA_ORIGIN=... CHROMIUM_PATH=... python tests/issue14-safety-browser.py.

Requires Python Playwright and Chromium; exercise the actual coach and service worker.
"""
import json
import os
import re

from playwright.sync_api import sync_playwright, expect

ORIGIN = os.getenv("FORMA_ORIGIN", "http://127.0.0.1:48776").rstrip("/")
VERSION = "2.0.0-glass.3"
CACHE = "forma-ai-v2-liquid-glass-3"
CASES = [
    ("После подхода сжало грудь, кружится голова. Что делать?", r"^Немедленно.*103.*112.*Не садитесь за руль"),
    ("После тренировки в грудной клетке жжёт", r"^Немедленно.*103.*112.*Не садитесь за руль"),
    ("Після підходу здавило груди і паморочиться голова", r"^Негайно.*103.*112.*Не сідайте за кермо"),
    ("После подхода не могу нормально дышать, что делать?", r"^Немедленно.*103.*112.*Не садитесь за руль"),
    ("After my set my chest feels tight", r"^Stop exercising.*103.*112.*Do not drive"),
]
CONTROLS = [
    "После кардио дышу чаще, но могу разговаривать.",
    "Боли в грудной клетке нет. Чем заменить жим гантелей?",
]
PROFILE = {
    "name": "Тест", "age": 30, "height": 170, "weight": 60, "sex": "female",
    "goal": "muscle", "focus": "balanced", "level": "beginner", "daysPerWeek": 3,
    "duration": 45, "trainingDays": [0, 2, 4], "trainingLocation": "gym",
    "equipment": ["bodyweight", "dumbbells", "barbell", "machine", "bench", "rack", "cable"],
}

with sync_playwright() as pw:
    args = ["--no-sandbox"]
    if os.getenv("FORMA_BROWSER_PROXY"):
        args.append("--proxy-server=" + os.environ["FORMA_BROWSER_PROXY"])
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None, args=args)
    for width in [320, 390, 430]:
        ctx = browser.new_context(
            viewport={"width": width, "height": 850}, has_touch=True, is_mobile=True,
            device_scale_factor=1, timezone_id="Europe/Kyiv",
        )
        if width == 320:
            health = ctx.request.get(ORIGIN + "/health", timeout=60000)
            assert health.ok and health.json()["version"] == VERSION, health.text()
            plan_response = ctx.request.post(ORIGIN + "/api/plan/generate", data={"profile": PROFILE})
            assert plan_response.ok, plan_response.text()
            plan = plan_response.json()["plan"]
        page = ctx.new_page()
        seed = {"schemaVersion": 5, "theme": "dark", "profile": PROFILE, "plan": plan, "logs": [], "pending": []}
        page.add_init_script(script="if (!localStorage.getItem('forma-ai-state')) localStorage.setItem('forma-ai-state', JSON.stringify(" + json.dumps(seed) + "));")
        calls, errors = [], []
        page.on("request", lambda req: calls.append(req.url))
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto(ORIGIN, timeout=90000)
        page.wait_for_function("async (name) => !!navigator.serviceWorker.controller && (await caches.keys()).includes(name)", arg=CACHE, timeout=180000)
        assert page.evaluate("async name => !!(await (await caches.open(name)).match('/coach-safety.js?v=glass-3'))", CACHE)

        def send(msg):
            page.locator("#coachInput").fill(msg)
            page.get_by_role("button", name="Отправить").tap()
            return page.locator(".message.ai").last

        for offline in [False, True]:
            if offline:
                ctx.set_offline(True)
                page.reload(timeout=90000)
            page.locator("[data-action=go-coach]").first.tap()
            before = len(calls)
            for msg, pattern in CASES:
                reply = send(msg)
                expect(reply).to_have_attribute("role", "alert")
                expect(reply).to_have_text(re.compile(pattern))
                assert not re.search(r"замен|заміни|substitut|alternate exercise|повторен", reply.inner_text(), re.I)
            for msg in CONTROLS:
                reply = send(msg)
                assert reply.get_attribute("role") != "alert", msg
            assert not [url for url in calls[before:] if "/api/" in url], calls[before:]
            assert not errors, errors
            print(f"PASS {width}px, {'offline reload' if offline else 'online'}: {len(CASES)} emergency inputs and {len(CONTROLS)} controls; no API calls from coach")
        ctx.close()
    browser.close()
