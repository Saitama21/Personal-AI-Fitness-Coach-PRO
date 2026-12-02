"""Run against release preview or local node server using Python Playwright."""
import json
import os
from playwright.sync_api import sync_playwright, expect

ORIGIN = os.getenv("FORMA_ORIGIN", "http://127.0.0.1:48776").rstrip("/")
PROFILE = {
    "name":"Тестовый профиль","sex":"female","age":35,"height":170,"weight":64,
    "trainingLocation":"gym","equipment":["bodyweight","dumbbells","bench","barbell","rack","machine","cable"],
    "goal":"muscle","focus":"balanced","level":"beginner","duration":45,"daysPerWeek":3,"trainingDays":[0,2,4]
}
SAMPLE_LOG={"id":"existing-log","title":"Ранее сохранённая","duration":60,"createdAt":"2026-12-02T06:00:00.000Z","entries":[{"rpe":None,"sets":[{"done":False}]}]}

with sync_playwright() as pw:
    proxy = os.getenv("FORMA_BROWSER_PROXY")
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None,
                                 args=["--no-sandbox"], **({"proxy":{"server":proxy}} if proxy else {}))
    for width in map(int,os.getenv("FORMA_VIEWPORTS","320,375,390,393,430").split(",")):
        context=browser.new_context(viewport={"width":width,"height":850},has_touch=True,is_mobile=True,timezone_id="Europe/Kyiv")
        request=context.request.post(ORIGIN+"/api/plan/generate",data={"profile":PROFILE},timeout=60000)
        assert request.ok,request.text()
        plan=request.json()["plan"]
        plan["workouts"][0]["status"]="done"
        plan["workouts"][1]["status"]="today"
        seed={"trainer":"diana","theme":"dark","schemaVersion":5,"profile":PROFILE,"plan":plan,"logs":[SAMPLE_LOG],"pending":[]}
        page=context.new_page()
        errors=[]
        page.on("pageerror",lambda ex:errors.append(str(ex)))
        page.add_init_script("if(!localStorage.getItem('forma-ai-state'))localStorage.setItem('forma-ai-state',JSON.stringify("+json.dumps(seed)+"));")
        page.goto(ORIGIN,timeout=90000)
        saved=lambda:page.evaluate("JSON.parse(localStorage.getItem('forma-ai-state'))")
        go=lambda name:page.locator('[data-action="'+name+'"]').first.tap()
        go("go-trainers")
        page.locator('[data-action="trainer-select"][data-id="ivan"]').tap()
        assert saved()["profile"]["sex"]=="female"
        page.reload(timeout=90000)
        assert saved()["trainer"]=="ivan"
        page.locator('.bottom-nav [data-screen="profile"]').tap()
        go("profile-info");go("profile-edit")
        form=page.locator("#profileEditForm")
        expect(form.locator('[name=sex]')).to_have_value("female")
        for name in PROFILE["equipment"]:
            elem=form.locator('[name=equipment][value='+name+']')
            if name not in ("bodyweight","dumbbells"):elem.uncheck(force=True)
        form.locator('[name=trainingLocation]').select_option("home")
        form.locator('[name=dumbbellMode]').select_option("fixed")
        form.locator('[name=maxDumbbellKg]').fill("5")
        form.get_by_role("button",name="Сохранить профиль").tap()
        original=saved()
        assert original["plan"]==plan
        assert original["profile"]["maxDumbbellKg"]==5
        assert original["profile"]["sex"]=="female" and original["trainer"]=="ivan"
        page.locator('.bottom-nav [data-screen="home"]').tap()
        go("go-coach")
        page.locator("#coachInput").fill("У меня дома только гантели по 5 кг. Как адаптировать мою программу тренировок?")
        page.get_by_role("button",name="Отправить").tap()
        dlg=page.get_by_role("dialog")
        expect(dlg).to_contain_text("5 кг")
        assert saved()["plan"]==plan
        dlg.get_by_role("button",name="Применить к плану").tap()
        applied=saved()
        assert applied["plan"]["id"]==plan["id"] and applied["plan"]["week"]==plan["week"]
        assert applied["logs"]==[SAMPLE_LOG] and applied["trainer"]=="ivan"
        assert next(w for w in applied["plan"]["workouts"] if w["status"]=="done")==plan["workouts"][0]
        days=[w for week in applied["plan"]["weeks"] for w in week["workouts"] if w["status"]!="done"]
        assert days and all(w["exercises"] for w in days)
        ex=[e for w in days for e in w["exercises"]]
        assert any(e["movementPattern"]=="horizontal_pull" for e in ex)
        assert not any(e["movementPattern"]=="vertical_pull" for e in ex)
        weighted=[e for e in ex if "dumbbells" in e.get("equipmentUsed",[])]
        assert weighted and all(e["plannedWeight"]==5 for e in weighted)
        assert not errors,errors
        print(f"PASS {width}: trainer and sex independent; 5 kg inventory persists, real horizontal pulls, explicit apply preserves plan and journal")
        context.close()
    browser.close()
