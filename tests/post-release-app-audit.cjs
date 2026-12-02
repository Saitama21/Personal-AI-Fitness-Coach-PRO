// Run the real App Audit from clean local storage through public UI.
// Set CHROMIUM_PATH or WEBKIT_PATH, AUDIT_WIDTHS, and AUDIT_OUTPUT as needed.
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const port=process.env.TEST_PORT||49101,origin='http://127.0.0.1:'+port;
const shots=process.env.AUDIT_OUTPUT||'/tmp/forma-post-audit-baseline';
fs.mkdirSync(shots,{recursive:true});
(async()=>{
const server=spawn(process.execPath,['server.js'],{env:{...process.env,OPENAI_API_KEY:'',PORT:port}});let b;
try{
await once(server.stdout,'data');
b=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
for(const w of (process.env.AUDIT_WIDTHS||'393').split(',').map(Number)){
const page=await b.newPage({viewport:{width:w,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:3,timezoneId:'Europe/Kyiv',colorScheme:process.env.AUDIT_THEME||'dark'});
if(process.env.AUDIT_BASELINE_CSS_DIR)for(const file of ['diagnostics.js','exercise-cards-view.js','liquid-glass.css'])await page.route('**/'+file+'*',route=>route.fulfill({path:path.join(process.env.AUDIT_BASELINE_CSS_DIR,file),contentType:file.endsWith('.css')?'text/css':'text/javascript'}));
await page.goto(origin,{waitUntil:'networkidle'});
for(const [id,value] of Object.entries({name:'Синтетический аудит',age:'35',height:'170',weight:'66'}))await page.locator('#'+id).fill(value);
await page.locator('#sex').selectOption('female');
await page.locator('[data-onboarding=next]').tap();
await page.locator('[data-goal=strength]').tap();
await page.locator('[data-onboarding=next]').tap();
await page.locator('[data-location=gym]').tap();
for(const value of ['dumbbells','barbell','bench','rack','machine','cable'])await page.locator('[data-equipment='+value+']').tap();
await page.locator('#onboardDumbbellMode').selectOption('adjustable');
await page.locator('#onboardDumbbellKg').fill('24');
await page.locator('[data-onboarding=finish]').tap();
await page.locator('[data-action=trainer-done]').tap();
await page.locator('.bottom-nav [data-screen=profile]').tap();
await page.locator('[data-action=profile-about]').tap();
const persistedBefore=await page.evaluate(()=>localStorage.getItem('forma-ai-state'));
await page.evaluate(()=>{
 const setItem=Storage.prototype.setItem;
 window.auditWorkoutsPersisted=0;
 Storage.prototype.setItem=function(key,value){
  if(this===localStorage&&key==='forma-ai-state'&&JSON.parse(value).activeSession)window.auditWorkoutsPersisted++;
  return setItem.call(this,key,value);
 };
});
await page.locator('[data-action=run-app-audit]').tap();
await page.locator('.audit-result-sheet').waitFor({timeout:180000});
const saved=page.waitForEvent('download');
await page.locator('.audit-result-sheet [data-action=save-app-audit]').tap();
const filename=path.join(shots,`audit-${w}.json`);
await (await saved).saveAs(filename);
const report=JSON.parse(fs.readFileSync(filename));
assert.equal(report.schema,'forma.app-audit.v4');
console.log(w, JSON.stringify(report.tests.filter(t=>t.status!=='pass')));
console.log('visuals',JSON.stringify(report.summary.visuals));
if(process.env.REQUIRE_CLEAN==='1'){
 const layout=report.tests.find(t=>t.id==='layout.no_structural_failures');
 assert.equal(layout.details.failedCount,0);
 assert.equal(layout.details.warningCount,0);
 assert.equal(await page.evaluate(()=>window.auditWorkoutsPersisted),0,'temporary audit workouts must never reach local storage');
 assert.equal(await page.evaluate(()=>localStorage.getItem('forma-ai-state')),persistedBefore,'audit must leave storage unchanged');
}
await page.screenshot({path:path.join(shots,`audit-${w}.png`),animations:'disabled'});
if(process.env.REQUIRE_CLEAN==='1'){
 await page.locator('.audit-result-sheet .close-button').tap();
 await page.locator('.bottom-nav [data-screen=home]').tap();
 await page.locator('[data-action=plan]').tap();
 const week8=page.locator('[data-plan-week="8"]');
 await week8.tap();
 assert.equal(await week8.getAttribute('aria-pressed'),'true');
 const days=page.locator('.schedule-day.training');
 assert.ok(await days.evaluateAll(items=>items.length&&items.every(e=>e.getBoundingClientRect().width>=44)));
 const detections=await page.evaluate(async()=>{
   const diagnostic=await import('/diagnostics.js');
   const section=document.createElement('section');
   const control=document.createElement('button');
   control.id='genuine-escape';control.style.cssText='position:absolute;left:-25px;width:100px;height:50px';
   const photo=document.createElement('div');
   photo.id='genuine-wrong-aspect';photo.dataset.artContract='exercise-3x2';photo.style.cssText='width:90px;height:90px';
   section.append(control,photo);document.body.append(section);
   const report=await diagnostic.captureDomSnapshot('synthetic-negative-control');
   section.remove();
   return report.issues.map(x=>[x.id,x.element.selector]);
 });
 assert.ok(detections.some(([id,selector])=>id==='layout.element.horizontal_escape'&&selector==='#genuine-escape'));
 assert.ok(detections.some(([id,selector])=>id==='layout.exercise_art_ratio_mismatch'&&selector==='#genuine-wrong-aspect'));
}
await page.close();
}
}finally{await b?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
