import os,json,re
from playwright.sync_api import sync_playwright,expect
origin=os.environ.get("FORMA_ORIGIN","http://127.0.0.1:48787")
old=os.environ.get("FORMA_OLD")=="1"
def a(p,n):return p.locator(f'[data-action="{n}"]')
def save(p):return p.evaluate("() => JSON.parse(localStorage.getItem('forma-ai-state'))")
with sync_playwright() as pw:
 args=['--no-sandbox']
 if os.getenv('FORMA_BROWSER_PROXY'):args.append('--proxy-server='+os.environ['FORMA_BROWSER_PROXY'])
 b=pw.chromium.launch(executable_path=os.environ["CHROMIUM_PATH"],args=args)
 for width in map(int,os.getenv("FORMA_WIDTHS","393").split(",")):
  c=b.new_context(viewport={"width":width,"height":852},is_mobile=True,has_touch=True)
  p=c.new_page()
  p.goto(origin,timeout=90000)
  for k,val in {"name":"FORMA QA","age":"31","height":"179","weight":"77"}.items(): p.locator("#"+k).fill(val)
  p.locator('[data-onboarding=next]').tap()
  p.locator('[data-goal=muscle]').tap()
  p.locator('[data-onboarding=next]').tap()
  p.locator('[data-onboarding=finish]').tap()
  a(p,"trainer-done").tap()
  def start(card,title):
   p.locator('.bottom-nav [data-screen="catalog"]').tap()
   a(p,"catalog-search").tap()
   p.locator('#catalogQuery').fill(title)
   p.locator(f'[data-action="catalog-open"][data-id="{card}"]').first.tap()
   a(p,"catalog-start").filter(visible=True).first.tap()
  def sets(count,rpe,reps,kg=None):
   for i in range(count):
    p.locator(f'[data-set-reps="{i}"]').fill(str(reps))
    if kg is not None:p.locator(f'[data-set-weight="{i}"]').fill(str(kg))
    p.locator(f'[data-set-done="{i}"]').tap()
   p.locator("#rpe").select_option(str(rpe))
  def finish():
   a(p,'request-finish-workout').filter(visible=True).first.tap()
   a(p,'confirm-finish-workout').tap()
   a(p,'submit-readiness').tap()
  def case_base():
   start("diana-gym-abdominal-control","Контроль корпуса с блоком и на коврике")
   inp=p.locator('[data-set-weight="0"]')
   if old:
    expect(inp).to_be_disabled(); print("REPRO glass.6 Pallof field disabled",flush=True)
    sets(3,7,10)
   else:
    expect(inp).to_be_enabled()
    expect(inp).to_have_attribute("aria-label","Сопротивление подхода 1, кг")
    sets(3,7,10,"15,5")
   a(p,"next-exercise").tap()
   sets(2,7,8)
   a(p,"next-exercise").tap()
   sets(2,7,15)
   finish()
   sheet=p.locator(".bottom-sheet")
   expect(sheet).to_contain_text("Анализ завершён")
   log=save(p)["logs"][-1]
   print("Pallof saved",log["entries"][0]["equipmentUsed"],log["entries"][0]["unit"],log["entries"][0]["sets"][0]["weight"],flush=True)
   if not old:
    expect(sheet.get_by_text("Увеличить сопротивление",exact=False)).to_contain_text("17 кг")
    assert log["entries"][0]["equipmentUsed"]==["cable"] and log["entries"][0]["unit"]=="кг" and log["entries"][0]["sets"][0]["weight"]==15.5
   p.get_by_role('button',name='Закрыть').tap()
  case_base()
  def posterior(complete):
   start("diana-core-posterior-chain","Кор и задняя цепь")
   sets(2,7,15)
   a(p,"next-exercise").tap()
   sets(2,7,8)
   if complete:
    a(p,"next-exercise").tap()
    sets(2,7,30)
   finish()
   data=save(p)
   if complete:
    sheet=p.locator('.bottom-sheet')
    if old:
     expect(sheet.locator("li").filter(has_text="Ягодичный мост")).to_contain_text("Недостаточно данных")
     expect(sheet.locator("li").filter(has_text="Мёртвый жук")).to_contain_text("Недостаточно данных")
    else:
     expect(sheet).to_contain_text("Следующий шаг по упражнениям")
     expect(sheet).to_contain_text("Усложнить упражнение")
     expect(sheet).to_contain_text("Увеличить время удержания")
     assert "Недостаточно данных" not in sheet.inner_text()
    assert data["logs"][-1]["status"]=="completed"
    assert all(entry["rpe"]==7 and entry["rpeRecorded"] for entry in data["logs"][-1]["entries"])
    if not old:
     assert sheet.locator("li p").evaluate_all("""nodes => nodes.every(n => n.scrollHeight <= n.clientHeight && n.scrollWidth <= n.clientWidth)""")
    print(f"{width}px posterior complete:",sheet.locator("h3").first.inner_text(),flush=True)
   else:
    assert data["logs"][-1]["status"]=="incomplete" and all(a.get("workoutId")!=data["logs"][-1]["id"] for a in data["analyses"])
    if not old:
     sheet=p.locator('.bottom-sheet')
     expect(sheet).to_contain_text("4 из 6")
     expect(sheet).to_contain_text(re.compile("Боковая планка.*0 из 2"))
    print(f"{width}px posterior incomplete, 4 of 6 recorded",flush=True)
   if p.get_by_role('button',name='Закрыть').count(): p.get_by_role('button',name='Закрыть').tap()
  posterior(False); posterior(True)
  previous=save(p)["logs"]
  p.reload(); p.locator(".bottom-nav").wait_for()
  assert save(p)["logs"]==previous
  c.close()
