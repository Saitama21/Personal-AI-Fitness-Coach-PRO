"""Synthetic Chromium on mobile viewport. No physical-device claim."""
import os
from playwright.sync_api import sync_playwright, expect

origin = os.getenv("FORMA_ORIGIN", "http://127.0.0.1:48986")
def action(p, key):
    return p.locator(f'[data-action="{key}"]').filter(visible=True).first
def store(p):
    return p.evaluate("JSON.parse(localStorage.getItem('forma-ai-state'))")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROMIUM_PATH"], args=["--no-sandbox"])
    for card, query, advances, text, minutes in [
        ("exp006-cycle-two-long-aerobic-blocks", "два длинных ровных отрезка", 2, "Удержание", 32),
        ("exp007-foam-calf-and-inner-thigh", "массажный ролик", 1, "Рабочий интервал", 9)
    ]:
        p = browser.new_page(viewport={"width":int(os.getenv("FORMA_WIDTH","393")),"height":852}, is_mobile=True, has_touch=True)
        errors=[]
        p.on("pageerror", lambda err: errors.append(str(err)))
        p.clock.install()
        p.goto(origin)
        for k,v in {"name":"FORMA QA", "age":"31", "height":"179","weight":"77"}.items():
            p.locator("#"+k).fill(v)
        p.locator('[data-onboarding="next"]').tap()
        p.locator('[data-goal="muscle"]').tap()
        p.locator('[data-onboarding="next"]').tap()
        p.locator('[data-onboarding="finish"]').tap()
        action(p,"trainer-done").tap()
        p.locator('.bottom-nav [data-screen="catalog"]').tap()
        action(p,"catalog-search").tap()
        p.locator("#catalogQuery").fill(query)
        p.locator(f'[data-action="catalog-open"][data-id="{card}"]').tap()
        expect(p.locator(".v2-detail-meta")).to_contain_text(f"{minutes} мин")
        expect(p.locator(".v2-detail-panel")).not_to_contain_text("Разминка: 0 мин")
        action(p,"catalog-start").tap()
        for _ in range(advances):
            action(p,"next-exercise").tap()
        sec = p.locator('[data-set-reps="0"]')
        checkbox = p.locator('[data-set-done="0"]')
        sec.fill("4")
        expect(p.locator(".lg-hold")).to_contain_text(text+" · подход 1 · сторона 1/2")
        action(p,"toggle-hold").tap()
        expect(sec).to_have_attribute("readonly","")
        p.clock.run_for(5000)
        expect(action(p,"toggle-hold")).to_have_text("Начать вторую сторону")
        expect(p.locator("#holdComplete")).to_contain_text("Первая сторона завершена")
        assert p.locator(".lg-hold").evaluate("e => e.scrollWidth <= e.clientWidth")
        assert p.evaluate("document.documentElement.scrollWidth === innerWidth")
        checkbox.tap()
        expect(checkbox).to_have_attribute("aria-pressed","false")
        p.reload()
        action(p,"resume-session").tap()
        expect(action(p,"toggle-hold")).to_have_text("Начать вторую сторону")
        action(p,"toggle-hold").tap()
        expect(p.locator(".lg-hold")).to_contain_text("сторона 2/2")
        p.clock.run_for(1000)
        action(p,"toggle-hold").tap()
        frozen=p.locator("#holdClock").inner_text()
        p.clock.run_for(6000)
        assert p.locator("#holdClock").inner_text()==frozen
        action(p,"toggle-hold").tap()
        p.clock.run_for(6000)
        expect(p.locator("#holdComplete")).to_have_text("Обе стороны завершены. Отметь подход.")
        checkbox.tap()
        expect(checkbox).to_have_attribute("aria-pressed","true")
        a = store(p)["activeSession"]
        assert a["restTimer"] and a["holdTimer"] is None
        action(p,"request-finish-workout").tap()
        action(p,"confirm-finish-workout").tap()
        action(p,"submit-readiness").tap()
        record=store(p)["logs"][-1]
        assert record["catalogId"]==card
        entry=record["entries"][advances]
        assert entry["perSide"] is True and entry["unit"]=="сек."
        assert entry["sets"][0]=={"weight":0,"reps":4,"done":True}
        p.reload()
        assert store(p)["logs"][-1]==record and not errors, errors
        print(card, "both sides, pause, reload, manual confirmation, per-side seconds in history", flush=True)
        p.close()
