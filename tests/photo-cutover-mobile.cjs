const {chromium}=require("playwright");
const {spawn}=require("node:child_process");
const {once}=require("node:events");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const http=require("node:http");
const path=require("node:path");
const before=process.env.FORMA_PREVIOUS;
const directory=process.env.SCREENSHOT_DIR;
if(!before)throw new Error("Set FORMA_PREVIOUS to the installed previous FORMA checkout (PR #8 before photo cutover).");
if(directory)fs.mkdirSync(directory,{recursive:true});
const origin="http://127.0.0.1:48792",oldPort=48793,newPort=48794;
const oldCache="forma-ai-v2-exercise-cards-1",newCache=process.env.FORMA_CACHE || "forma-ai-v2-liquid-glass-1";
const examples=["dead_bug","hollow_hold","glute_bridge"];
const retired="/assets/exercises/dead_bug.webp";
const stateKey="forma-ai-state";
let backend=oldPort;
const gateway=http.createServer((req,res)=>{
 const upstream=http.request({hostname:"127.0.0.1",port:backend,path:req.url,method:req.method,headers:req.headers},out=>{
  res.writeHead(out.statusCode,out.headers);out.pipe(res);
 });
 upstream.on("error",e=>{res.writeHead(502);res.end(e.message);});
 req.pipe(upstream);
});
const snapshot=page=>page.evaluate(()=>JSON.parse(localStorage.getItem("forma-ai-state")));
const posted=(url,body)=>fetch(origin+url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}).then(r=>r.json());
const button=(page,a)=>page.locator('[data-action="'+a+'"]');
async function noLegacy(page){
 assert.equal(await page.locator('img[src*="/assets/exercises/"]').count(),0);
 const oldEntries=await page.evaluate(async()=>{const names=await caches.keys();return (await Promise.all(names.filter(k=>k.startsWith("forma-ai-")).map(async k=>[k,(await (await caches.open(k)).keys()).filter(r=>new URL(r.url).pathname.startsWith("/assets/exercises/")).map(r=>r.url)]))).filter(row=>row[1].length);});
 assert.deepEqual(oldEntries,[]);

 assert.equal(JSON.stringify(await snapshot(page)).includes('/assets/exercises/'),false);
}
async function screen(page,n){
 await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 if(directory)await page.screenshot({path:path.join(directory,n+".png"),animations:"disabled"});
}
(async()=>{
 const old=spawn(process.execPath,["server.js"],{cwd:before,env:{...process.env,OPENAI_API_KEY:"",PORT:String(oldPort)}});
 const next=spawn(process.execPath,["server.js"],{env:{...process.env,OPENAI_API_KEY:"",PORT:String(newPort)}});
 let browser;
 try{
  await Promise.all([once(old.stdout,"data"),once(next.stdout,"data")]);
  gateway.listen(48792,"127.0.0.1");await once(gateway,"listening");
  const profile={name:"Профиль до обновления",age:34,height:176,weight:75,goal:"strength",level:"beginner",daysPerWeek:3,duration:45,trainingDays:[0,2,4],equipment:["bodyweight","dumbbells"],trainingLocation:"home"};
  const {plan}=await posted("/api/plan/generate",{profile});
  const {exercises}=await (await fetch(origin+"/api/exercises")).json();
  const {cards:media}=JSON.parse(fs.readFileSync("public/data/exercise-cards.json"));
  const today=plan.workouts.find(w=>w.status==="today");
  const fixtureEntries=examples.map(id=>{const e=exercises.find(x=>x.id===id);return {...e,visual:"/assets/exercises/"+id+".webp",visualReady:true,sets:2,rest:60,target:id==="hollow_hold"?"20 сек.":"10",repRange:{min:10,max:12},setLogs:[{set:1,reps:10,weight:"",done:true},{set:2,reps:10,weight:"",done:false}],rpe:7,pain:0};});
  today.exercises=fixtureEntries;
  const existingLog={id:"preserve-original-log",createdAt:new Date().toISOString(),title:"Контрольный журнал до обновления",duration:654,entries:[{exerciseId:"glute_bridge",unit:"повт.",sets:[{weight:0,reps:12,done:true}]}]};
  const existingSession={planId:plan.id,workout:today,workoutIndex:0,workoutStartedAt:Date.now()-90000,restTimer:null};
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
  const ctx=await browser.newContext({viewport:{width:402,height:874},isMobile:true,hasTouch:true,deviceScaleFactor:3,colorScheme:"dark"});
  const page=await ctx.newPage();
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(({profile,plan,existingLog,existingSession})=>{
   if(!localStorage.getItem("migration-fixture-initialized")) {
    localStorage.setItem("migration-fixture-initialized","1");
    localStorage.setItem("forma-ai-state",JSON.stringify({schemaVersion:5,trainer:"diana",theme:"dark",profile,plan,logs:[existingLog],activeSession:existingSession,analyses:[],pending:[]}));
   }
  },{profile,plan,existingLog,existingSession});
  await page.goto(origin);
  await button(page,"plan").waitFor();
  await page.waitForFunction(async old=>Boolean(navigator.serviceWorker.controller)&&(await caches.keys()).includes(old),oldCache);
  await button(page,"plan").click();
  const beforeImage=page.locator('img[src="'+retired+'"]');
  assert.ok(await beforeImage.count()>0);
  await beforeImage.first().evaluate(img=>img.decode());
  assert.equal(await page.evaluate(url=>fetch(url).then(r=>r.status),retired),200);
  await screen(page,"01-before-old-plan");
  backend=newPort;
  await page.reload();
  await page.waitForFunction(async ([old,next])=>{const names=await caches.keys();return names.includes(next)&&!names.includes(old)&&navigator.serviceWorker.controller;},[oldCache,newCache],{timeout:45000});
  await button(page,"plan").waitFor();
  await page.waitForFunction(async expected=>{
   const sw=navigator.serviceWorker.controller;if(!sw)return false;
   return await new Promise(resolve=>{
    const port=new MessageChannel(),timeout=setTimeout(()=>{port.port1.close();resolve(false);},250);
    port.port1.onmessage=({data})=>{clearTimeout(timeout);port.port1.close();resolve(data.cache===expected);};
    sw.postMessage({type:"FORMA_PHOTO_STATUS"},[port.port2]);
   });
  },newCache);
  await button(page,"plan").waitFor();
  await page.waitForFunction(expected=>document.documentElement.dataset.formaPhotoWorker===expected,newCache);
  await noLegacy(page);
  assert.equal(await page.evaluate(url=>fetch(url).then(r=>r.status),retired),410);
  const migrated=await snapshot(page);
  assert.equal(migrated.plan.id,plan.id);
  assert.equal(migrated.profile.name,profile.name);
  assert.deepEqual(migrated.logs,[existingLog]);
  assert.deepEqual(migrated.activeSession.workout.exercises.map(e=>e.id),examples);
  assert.equal(migrated.activeSession.workout.exercises[0].setLogs[0].done,true);
  await ctx.setOffline(true);
  await page.reload();await button(page,"plan").waitFor();
  await button(page,"plan").click();
  await noLegacy(page);
  await screen(page,"02-after-plan-offline");
  for(const id of examples){
   const card=media.find(c=>c.id===id);
   await page.locator('.exercise-preview[data-exercise="'+id+'"]').first().click();
   const dialog=page.getByRole("dialog");await dialog.waitFor();
   if(card.illustration)await dialog.locator("img").evaluate(img=>img.decode());
   else assert.equal(await dialog.locator("img").count(),0);
   await screen(page,"03-technique-offline-"+id);
   await page.keyboard.press("Escape");
  }
  await button(page,"start-workout").click();
  for(const [idx,id] of examples.entries()){
   const card=media.find(c=>c.id===id);
   if(card.illustration)await page.locator(".current-art img").evaluate(img=>img.decode());
   else await page.locator(".v2-technique-compact").waitFor();
   await noLegacy(page);
   if(id==="hollow_hold" && newCache.includes("glass")){
     const toggle=button(page,"toggle-hold");
     await toggle.click();
     assert.match(await toggle.textContent(),/Пауза/);
     await toggle.click();
     const reading=await page.locator("#holdClock").textContent();
     await new Promise(resolve=>setTimeout(resolve,1050));
     assert.equal(await page.locator("#holdClock").textContent(),reading);
     assert.match(await toggle.textContent(),/Продолжить/);
     await screen(page,"04-timer-paused-offline");
     await toggle.click();
   }
   await screen(page,"04-session-offline-"+id);
   if(idx<examples.length-1)await button(page,"next-exercise").click();
  }
  await button(page,"exit-workout").click();
  await page.locator('.bottom-nav [data-screen="progress"]').click();
  assert.match(await page.locator("main").innerText(),/Контрольный журнал до обновления/);
  await screen(page,"05-history-offline");
  if(newCache.includes("glass")){
    const bar=page.locator("#activeWorkoutStatus");
    await bar.locator('[data-action="request-finish-workout"]').click();
    assert.match(await page.getByRole("dialog").textContent(),/Отмечено/);
    await page.getByRole("button",{name:"Отмена"}).click();
    assert.ok((await snapshot(page)).activeSession);
    await bar.locator('[data-action="resume-session"]').click();
    assert.equal(await bar.isHidden(),true);
    await button(page,"exit-workout").click();
    await bar.locator('[data-action="request-finish-workout"]').click();
    await button(page,"confirm-finish-workout").click();
    await button(page,"submit-readiness").click();
    assert.equal((await snapshot(page)).activeSession,null);
    assert.equal((await snapshot(page)).logs.length,2);
    assert.equal((await snapshot(page)).pending.length,1);
    await screen(page,"06-finish-from-menu-offline");
    console.log("PASS hold countdown pause/resume, active session banner, cancel, offline completion from outside workout");
  }
  assert.equal(await page.evaluate(url=>fetch(url).then(r=>r.status),retired),410);
  await noLegacy(page);
  assert.deepEqual(errors,[]);
  console.log("PASS same origin: old image genuinely loaded, new worker replaced old cache, retired URL 410 online/offline, profile and plan ID unchanged, in-progress sets and history preserved; dead_bug, hollow_hold and glute_bridge verified through three UI paths.");
  await ctx.close();
 }finally{
  await browser?.close();gateway.close();old.kill();next.kill();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
