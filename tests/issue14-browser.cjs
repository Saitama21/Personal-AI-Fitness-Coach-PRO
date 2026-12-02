// Optional mobile Chromium regression. Serve the candidate with npm start or pass its isolated preview URL.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const origin=process.env.FORMA_ORIGIN||"http://127.0.0.1:48776";
const profile={name:"Тест",age:30,height:170,weight:60,sex:"female",goal:"muscle",focus:"balanced",level:"beginner",daysPerWeek:3,duration:45,trainingDays:[0,2,4],trainingLocation:"gym",equipment:["bodyweight","dumbbells","barbell","machine","bench","rack","cable"]};
const act=(p,a)=>p.locator('[data-action="'+a+'"]');
const load=p=>p.evaluate(()=>JSON.parse(localStorage.getItem("forma-ai-state")));
(async()=>{
 const resp=await fetch(origin+"/api/plan/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({profile})});
 assert.ok(resp.ok);const {plan}=await resp.json();
 const sample={id:"legacy-incomplete",createdAt:new Date().toISOString(),title:"Демонстрационная запись",duration:60,entries:[{rpe:7,sets:[{done:false}]}]};
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox",...(process.env.FORMA_BROWSER_PROXY?["--proxy-server="+process.env.FORMA_BROWSER_PROXY]:[])]});
 try{
  for (const width of [320,390,430]) {
   const context=await browser.newContext({viewport:{width,height:850},hasTouch:true,isMobile:true,deviceScaleFactor:1,timezoneId:"Europe/Kyiv"});
   const p=await context.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));
   const apiRequests=[];p.on("request",req=>{if(req.url().includes("/api/"))apiRequests.push(req.url().split("/api/")[1]);});
   await p.addInitScript(({profile,plan,sample})=>{if(!localStorage.getItem("forma-ai-state"))localStorage.setItem("forma-ai-state",JSON.stringify({schemaVersion:5,theme:"dark",profile,plan,logs:[sample],pending:[]}))},{profile,plan,sample});
   await p.goto(origin);
   await act(p,"go-coach").first().waitFor();
   await p.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),{},{timeout:120000});
   await p.locator('.bottom-nav [data-screen="profile"]').tap();
   await act(p,"profile-info").tap();await act(p,"profile-edit").tap();
   assert.equal(await p.locator('.onboarding').count(),0);
   const form=p.locator("#profileEditForm");
   assert.equal(await form.locator('[name=sex]').inputValue(),"female");
   await form.locator('[name=sex]').selectOption("male");
   await form.getByRole("button",{name:"Отмена"}).tap();
   assert.equal((await load(p)).profile.sex,"female");
   await act(p,"profile-info").tap();await act(p,"profile-edit").tap();
   await form.locator('[name=weight]').fill("61,5");
   await form.getByRole("button",{name:"Сохранить профиль"}).tap();
   let s=await load(p);assert.equal(s.profile.weight,61.5);assert.equal(s.profile.sex,"female");
   assert.deepEqual(s.plan,plan);assert.deepEqual(s.logs,[sample]);
   await act(p,"go-coach").tap();
   const send=async text=>{await p.locator("#coachInput").fill(text);await p.getByRole("button",{name:"Отправить"}).tap();};
   const input="У меня дома только гантели по 5 кг. Как адаптировать мою программу тренировок?";
   await send(input);await p.getByRole("heading",{name:"Адаптация плана"}).waitFor();
   assert.match(await p.locator(".bottom-sheet").innerText(),/5 кг/);
   assert.deepEqual((await load(p)).plan,plan);
   await p.locator(".bottom-sheet").getByRole("button",{name:"Отмена"}).tap();
   assert.deepEqual((await load(p)).plan,plan);
   await send(input);await act(p,"coach-apply-adaptation").tap();
   s=await load(p);assert.equal(s.plan.id,plan.id);assert.equal(s.plan.week,plan.week);
   assert.deepEqual(s.profile.equipment,["bodyweight","dumbbells"]);assert.equal(s.profile.maxDumbbellKg,5);
   assert.deepEqual(s.logs,[sample]);
   if(process.env.SCREENSHOT_DIR && width===390) {
    await send(input);await p.screenshot({path:process.env.SCREENSHOT_DIR+"/08-dumbbell-confirm.png",animations:"disabled"});
    await p.locator(".bottom-sheet").getByRole("button",{name:"Отмена"}).tap();
   }
   await context.setOffline(true);await p.reload();
   await p.locator("#networkStatus").getByText(/расчёт прогрессии работают/).waitFor();
   await act(p,"go-coach").first().tap();
   await send("Во время тренировки появилась резкая боль в груди и головокружение. Что делать?");
   const text=await p.locator(".message[role=alert]").innerText();
   assert.match(text,/Немедленно.*103.*112.*Не садитесь за руль/);
   assert.doesNotMatch(text,/замен/);
   assert.ok(apiRequests.every(a=>a==="config"),JSON.stringify(apiRequests));
   assert.deepEqual(errs,[]);
   if(process.env.SCREENSHOT_DIR && width===390)await p.screenshot({path:process.env.SCREENSHOT_DIR+"/09-offline-emergency.png",animations:"disabled"});
   console.log("PASS profile save/cancel/persistence, 5 kg preview/cancel/apply, offline emergency without APIs:",width);
   await context.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
