const {chromium}=require("playwright");
const {spawn}=require("node:child_process");
const {once}=require("node:events");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const dir=process.env.SCREENSHOT_DIR;
if(dir)fs.mkdirSync(dir,{recursive:true});
const origin="http://127.0.0.1:48786";
const longCard=JSON.parse(fs.readFileSync("public/data/exercise-cards.json")).cards.find(c=>c.id==="incline_rear_delt_raise");
(async()=>{
 const server=spawn(process.execPath,["server.js"],{env:{...process.env,PORT:"48786",OPENAI_API_KEY:""}});
 let browser;
 try{
  await once(server.stdout,"data");
  const profile={name:"Тест",age:30,height:180,weight:75,goal:"strength",level:"beginner",daysPerWeek:3,duration:45,trainingDays:[0,2,4],trainingLocation:"gym",equipment:["bodyweight","dumbbells","barbell","cable","machine"]};
  const {plan}=await (await fetch(origin+"/api/plan/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({profile})})).json();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
  const errors=[];
  for(const [width,height,scheme] of [[320,740,"dark"],[393,852,"light"],[402,874,"dark"],[430,932,"dark"]]){
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:3,colorScheme:scheme,isMobile:true,hasTouch:true});
   const page=await context.newPage();
   page.on("pageerror",e=>errors.push(e.message));
   await page.addInitScript(({profile,plan,scheme})=>{if(!localStorage.getItem("forma-ai-state"))localStorage.setItem("forma-ai-state",JSON.stringify({schemaVersion:5,profile,plan,theme:scheme}));},{profile,plan,scheme});
   await page.goto(origin);
   await page.locator('[data-screen="catalog"]').click();
   await page.locator('[data-action="go-exercise-library"]').click();
   const search=page.locator("#exerciseCardSearch");
   await search.fill("наклонной скамье");
   const row=page.locator('#exerciseCardResults [data-exercise="incline_rear_delt_raise"]');
   await row.click();
   const dialog=page.getByRole("dialog");
   assert.match(await dialog.locator("h2").innerText(),/наклонной скамье/);
   assert.equal(await dialog.locator("ol li").count(),3);
   assert.equal(await dialog.locator("ul li").count(),2);
   if(longCard.illustration)await dialog.locator("img").evaluate(img=>img.decode());
   else { assert.match(await dialog.innerText(),/Обложка на проверке/);assert.equal(await dialog.locator("img").count(),0); }
   const size=await dialog.evaluate(el=>({w:el.clientWidth,sw:el.scrollWidth,h:el.clientHeight,sh:el.scrollHeight,left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right}));
   assert.ok(size.sw<=size.w+1&&size.left>=0&&size.right<=width+1,JSON.stringify(size));
   if(dir&&(width===320||width===393))await page.screenshot({path:dir+"/"+width+"-long.png",animations:"disabled"});
   await dialog.evaluate(el=>{el.scrollTop=el.scrollHeight;});
   if(size.sh>size.h)assert.ok(await dialog.evaluate(el=>el.scrollTop>0));

   await page.keyboard.press("Escape");
   assert.equal(await dialog.count(),0);
   const restored=await page.evaluate(()=>document.activeElement.dataset.exercise);
   assert.equal(restored,"incline_rear_delt_raise");
   await search.fill("");
   await page.locator('[data-exercise-facet="equipment"]').selectOption("none");
   await page.locator('[data-exercise-facet="trainer"]').selectOption("diana");
   await page.locator('#exerciseCardResults [data-exercise="glute_bridge"]').click();
   assert.match(await dialog.innerText(),/Без инвентаря/);
   assert.match(await dialog.locator("img").getAttribute("alt"),/Диана лежит на коврике/);
   await dialog.locator("img").evaluate(img=>img.decode());
   if(dir&&width===402)await page.screenshot({path:dir+"/402-glute-bridge.png",animations:"disabled"});
   await dialog.locator('[data-action="workouts-by-exercise"]').click();
   assert.ok(await page.locator(".v2-result").count()<200);
   assert.ok(await page.locator(".v2-result").count()>0);
   await page.locator('[data-action="clear-workout-exercise"]').click();
   assert.equal(await page.locator(".v2-result").count(),200);
   if(width===402){
    await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
    await context.setOffline(true); await page.reload();
    await page.locator('[data-screen="catalog"]').click();
    await page.locator('[data-action="go-exercise-library"]').click();
    await page.locator("#exerciseCardSearch").fill("тяга верхнего блока к груди");
    await page.locator('[data-exercise="lat_pulldown"]').click();
    await dialog.locator("img").evaluate(img=>img.decode());
    assert.match(await dialog.innerText(),/Тренажёр верхнего блока/);
    if(dir)await page.screenshot({path:dir+"/402-lat-pulldown-offline.png",animations:"disabled"});
   }
   await context.close();
   console.log("PASS",width,scheme,"search, combined facets, long card scrolling, photo/fallback, exact workout link",width===402?"+ offline photo":"");
  }
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
