"""Preview smoke for the batch-001 aerobic focus regression (Chromium mobile)."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

origin = os.environ.get("FORMA_ORIGIN", "http://127.0.0.1:48911")
before = os.environ.get("FORMA_BASELINE") == "1"
evidence = os.environ.get("FORMA_FOCUS_EVIDENCE")

with sync_playwright() as pw:
    kwargs = {"args":["--no-sandbox"]}
    if path := os.environ.get("CHROMIUM_PATH"):
        kwargs["executable_path"] = path
    if proxy := os.environ.get("FORMA_BROWSER_PROXY"):
        kwargs["proxy"] = {"server":proxy}
    browser = pw.chromium.launch(**kwargs)
    for width in map(int, os.environ.get("FORMA_WIDTHS", "320,375,393,430").split(",")):
        page=browser.new_page(viewport={"width":width,"height":852},is_mobile=True,has_touch=True)
        page.goto(origin,timeout=90000)
        for k,v in {"name":"FORMA QA","age":"31","height":"179","weight":"77"}.items():
            page.locator("#"+k).fill(v)
        page.locator("[data-onboarding=next]").tap()
        page.locator("[data-goal=muscle]").tap()
        page.locator("[data-onboarding=next]").tap()
        page.locator("[data-onboarding=finish]").tap()
        page.locator("[data-action=trainer-done]").tap()
        page.locator(".bottom-nav [data-screen=catalog]").tap()
        page.locator("[data-action=catalog-search]").tap()
        query=page.locator("#catalogQuery")
        query.fill("Велотренажёр: ровный аэробный темп")
        card=page.locator('[data-action="catalog-open"][data-id="exp001-cycle-easy"]')
        subtitle="Передняя большеберцовая" if before else "Кардио · общая выносливость"
        expect(card).to_contain_text(subtitle)
        if not before:
            expect(card).not_to_contain_text("Передняя большеберцовая")
            query.fill("подъём носков сидя")
            expect(card).to_have_count(0)
            query.fill("кардио общая выносливость")
            expect(card).to_contain_text(subtitle)
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        if evidence:
            query.fill("Велотренажёр: ровный аэробный темп")
            query.blur()
            expect(card).to_contain_text(subtitle)
            page.locator(".toast").first.wait_for(state="hidden")
            Path(evidence).mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(Path(evidence) / f"forma-focus-{'before' if before else 'after'}-{width}.png"))
        card.tap()
        expect(page.get_by_role("heading",name="Велотренажёр: ровный аэробный темп")).to_be_visible()
        if not before:
            expect(page.locator(".v2-detail-panel")).to_contain_text("Передняя большеберцовая")
        print(f"PASS {width} CSS px: {subtitle}")
        page.close()
