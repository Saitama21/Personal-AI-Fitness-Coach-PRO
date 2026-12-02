"""Baseline and candidate views. Mobile Chromium or Linux WebKit (no iOS browser-chrome claims)."""
import os,json,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
origin=os.environ.get("FORMA_ORIGIN","http://127.0.0.1:48790")
webkit=os.getenv('FORMA_WEBKIT')=='1'
old=os.environ.get("FORMA_BASELINE","0")=="1"
out=Path(os.getenv('FORMA_EVIDENCE_DIR','/tmp/forma-audit-evidence'))
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 browser=pw.webkit.launch() if webkit else pw.chromium.launch(executable_path=os.environ["CHROMIUM_PATH"],args=['--no-sandbox'])
 for width in [375,390,393,430]:
  height={375:667,390:844,393:852,430:932}[width]
  ctx=browser.new_context(viewport=dict(width=width,height=height),is_mobile=True,has_touch=True,device_scale_factor=1)
  p=ctx.new_page(); errs=[]
  p.on('pageerror',lambda exc:errs.append(str(exc)))
  p.goto(origin,timeout=90000)
  for k,val in {"name":"FORMA QA","age":"31","height":"179","weight":"77"}.items():p.locator("#"+k).fill(val)
  p.locator('[data-onboarding=next]').tap()
  p.locator('[data-goal=muscle]').tap()
  p.locator('[data-onboarding=next]').tap()
  p.locator('[data-onboarding=finish]').tap()
  p.locator('[data-action=trainer-done]').tap()
  p.locator('.bottom-nav [data-screen=catalog]').tap()
  p.locator('[data-action=catalog-search]').tap()
  p.locator('#catalogQuery').fill('Контроль корпуса с блоком и на коврике')
  p.locator('[data-action=catalog-open][data-id=diana-gym-abdominal-control]').first.tap()
  p.locator('[data-action=catalog-start]').filter(visible=True).first.tap()
  p.locator('.toast').first.wait_for(state='hidden')
  p.evaluate("document.fonts.ready")
  p.locator('.current-exercise img').first.evaluate("img => img.decode()")
  p.screenshot(path=out / f'{"before" if old else "after"}-{width}.png',animations="disabled")
  stats=p.evaluate("""() => {
   const box = s => { const el=document.querySelector(s); if (!el) return null; const r=el.getBoundingClientRect(); return {top:Math.round(r.top),bottom:Math.round(r.bottom),width:r.width,height:r.height}; };
   return {name:document.querySelector('.current-exercise h1').textContent, target:document.querySelector('.v2-target').textContent, art:box('.current-art'),mark:box('[data-set-done="0"]'),input:box('[data-set-reps="0"]'),width:document.documentElement.scrollWidth, height:innerHeight,dock:!!document.querySelector('.bottom-nav').hidden};
  }""")
  print(width,stats,flush=True)
  if not old:
   assert stats['mark']['bottom']<=height and stats['mark']['width']>=44 and stats['mark']['height']>=44 and stats['input']['height']>=44,stats
   assert stats['width']==width and stats['dock'] and 'повторений' in stats['target'],stats
   if width==375:
    # Simulate a reduced viewport, not Safari's actual software keyboard.
    p.set_viewport_size(dict(width=width,height=400))
    item=p.locator('[data-set-weight="0"]')
    item.tap()
    expect(item).to_be_focused()
    assert item.bounding_box()["y"]+44<=400
    p.set_viewport_size(dict(width=width,height=height))
   p.locator('[data-set-weight="0"]').fill("15,5")
   p.locator('[data-set-reps="0"]').fill("12")
   p.locator('[data-set-done="0"]').tap()
   expect(p.locator('#restTimerPanel')).to_be_visible()
   if width==393: p.screenshot(path=out/'after-393-rest.png',animations='disabled')
   p.locator('[data-action=rest-skip]').tap()
   p.locator('.current-art').tap()
   expect(p.locator('.technique-sheet')).to_contain_text('повторений')
   p.locator('.technique-sheet .close-button').tap()
   p.locator('[data-action=open-replacement]').tap()
   expect(p.locator('.replacement-sheet')).to_be_visible()
   p.locator('.replacement-sheet .close-button').tap()
   p.locator('[data-action=next-exercise]').tap()
   p.locator('[data-action=next-exercise]').tap()
   expect(p.locator('.v2-target')).to_contain_text('секунд')
   assert 'повторений' not in p.locator('.v2-target').text_content()
   assert p.locator('button[data-action=toggle-hold]').is_visible()
   if width==393:
    p.evaluate("document.documentElement.style.fontSize='150%'")
    assert p.evaluate("document.documentElement.scrollWidth")==width
    p.locator('[data-set-reps="0"]').scroll_into_view_if_needed()
    expect(p.locator('[data-set-reps="0"]')).to_be_visible()
    assert p.locator('[data-set-reps="0"]').bounding_box()["height"]>=44
    p.evaluate("document.documentElement.style.fontSize=''")
    p.evaluate("document.documentElement.dataset.theme='light'")
    p.screenshot(path=out/'after-393-light.png',animations='disabled')

  if old and width==393:
   fixture=p.evaluate("""() => {const s=JSON.parse(localStorage.getItem('forma-ai-state'));s.activeSession.workoutStartedAt=Date.now()-149731000;return JSON.stringify(s);}""")
   p.close();p=ctx.new_page()
   p.add_init_script(f"if (!sessionStorage.seeded) {{ localStorage.setItem('forma-ai-state', {json.dumps(fixture)});sessionStorage.seeded='1'; }}")
   p.goto(origin);p.locator('[data-action=resume-session]').first.tap()
   expect(p.locator('#workoutTimer')).to_have_text(re.compile(r'2495:\d+'))
   p.screenshot(path=out/'before-393-legacy.png',animations='disabled')
  assert not errs,errs
  ctx.close()
