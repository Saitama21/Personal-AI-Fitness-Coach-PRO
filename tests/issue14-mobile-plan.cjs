// Run: CHROMIUM_PATH=<optional Chromium> node tests/issue14-mobile-plan.cjs
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const origin='http://127.0.0.1:'+(process.env.TEST_PORT||'48782');
const profile={name:'QA',sex:'female',age:35,height:182,weight:70,goal:'strength',level:'beginner',daysPerWeek:3,duration:45,trainingDays:[0,2,4],trainingLocation:'gym',equipment:['bodyweight','dumbbells','barbell','cable','machine']};
const shots=process.env.SCREENSHOT_DIR;
if(shots)fs.mkdirSync(shots,{recursive:true});

(async()=>{
 const server=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,OPENAI_API_KEY:'',PORT:new URL(origin).port}});
 let browser;
 try{
  await once(server.stdout,'data');
  const {plan}=await (await fetch(origin+'/api/plan/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({profile})})).json();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  for(const [width,height] of [[320,740],[390,844],[430,932]]){
   for(const theme of ['dark','light']){
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'Europe/Kyiv'});
    await page.addInitScript(({profile,plan,theme})=>{if(!sessionStorage.getItem('testSeed')){sessionStorage.setItem('testSeed','1');localStorage.setItem('forma-ai-state',JSON.stringify({schemaVersion:5,profile,plan,theme}));}},{profile,plan,theme});
    await page.goto(origin);
    await page.getByText('Моя программа',{exact:false}).first().tap();
    const heading=page.locator('.section-head h2').first();
    const current=page.locator('.phase-node[aria-current=step]');
    const starts=page.locator('.start-inline');
    const store=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('forma-ai-state')));
    const saved=await store();
    assert.equal(await heading.innerText(),'Эта неделя');
    await page.getByRole('button',{name:/^2/}).first().tap();
    assert.match(await heading.innerText(),/Неделя 2/);
    assert.match(await current.innerText(),/^1/);
    assert.equal(await starts.count(),0);
    assert.deepEqual((await store()).plan,saved.plan);
    assert.equal((await store()).activeWorkout,saved.activeWorkout);
    await current.tap();
    assert.equal(await heading.innerText(),'Эта неделя');
    assert.equal(await starts.count(),1);
    const extra=page.locator('.plan-extra').first();
    await extra.locator('summary').tap();
    assert.ok(await extra.locator('.exercise-preview').first().isVisible());
    const day=page.locator('.schedule-day.training').first();
    await day.tap();
    assert.equal(await page.evaluate(()=>document.activeElement.id),await day.getAttribute('aria-controls'));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    const nav=await page.locator('.bottom-nav').evaluate(el=>{const r=el.getBoundingClientRect();return {height:r.height,bottom:innerHeight-r.bottom,width:r.width}});
    assert.equal(nav.height,68);assert.equal(nav.bottom,2);assert.ok(Math.abs(nav.width-width*.87)<.1);
    if(shots){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(shots,`plan-${width}-${theme}.png`),animations:'disabled'});}
    const screen=name=>page.locator('.bottom-nav [data-screen='+name+']');
    const openPlan=()=>page.getByText('Моя программа',{exact:false}).first().tap();
    for(const name of ['catalog','progress','profile','home','plan']){
     await (name==='plan'?openPlan():screen(name).tap());
     const bottom=await page.evaluate(()=>{
      window.scrollTo(0,document.documentElement.scrollHeight);
      const last=document.querySelector('#screenRoot > section')?.lastElementChild?.getBoundingClientRect();
      const dock=document.querySelector('.bottom-nav').getBoundingClientRect();
      return last&&{end:last.bottom,dock:dock.top};
     });
     assert.ok(bottom&&bottom.end<=bottom.dock+1,name+' must allow last content above Dock');
    }
    await screen('catalog').tap();
    await page.locator('[data-action=catalog-open]').first().tap();
    const tips=page.locator('[data-v2-detail-tab=tips]');
    await tips.tap();
    assert.equal(await tips.getAttribute('aria-pressed'),'true');
    assert.deepEqual(await tips.evaluate(e=>{const style=getComputedStyle(e);return [style.borderRadius,style.minHeight,style.boxShadow!=='none']}),['12px','44px',true]);
    assert.match(await page.locator('.v2-detail-panel').innerText(),/./s);
    await page.keyboard.press('Escape'); // remain in detail when no dialog is open
    await page.locator('[data-action=go-catalog]').first().tap();
    await screen('profile').tap();
    await page.locator('[data-action=profile-settings]').tap();
    const close=page.getByRole('button',{name:'Закрыть'}).first();
    await close.scrollIntoViewIfNeeded();
    assert.ok(await close.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;}));
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(),0);
    await screen('home').tap();
    await openPlan();
    await starts.first().tap();
    assert.notEqual(await heading.count(),1,'Start must leave plan for workout flow');
    await page.close();
    console.log(`${width}×${height} ${theme}: plan views, extra exercise, day focus, start, Dock OK`);
   }
  }
 }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
