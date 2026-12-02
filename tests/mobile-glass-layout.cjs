// Optional mobile UI audit: use CHROMIUM_PATH or WEBKIT_PATH with Playwright.
// CSS_BASELINE=<file> records baseline findings without treating them as test failures.
// SHOTS=<folder> writes consistent 2× PNG captures at 320 and 393 CSS px.
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs');
const port=process.env.TEST_PORT||'48992';
const base='http://127.0.0.1:'+port;
const assert=require('node:assert/strict');
const profile={name:'Мобильная проверка профиля',sex:'female',age:35,height:182,weight:70,goal:'strength',level:'beginner',daysPerWeek:3,duration:45,trainingDays:[0,2,4],trainingLocation:'gym',equipment:['bodyweight','dumbbells','barbell','cable','machine']};
(async()=>{
const server=spawn('node',['server.js'],{env:{...process.env,PORT:port,OPENAI_API_KEY:''}});let b;
try{
await once(server.stdout,'data');
const {plan}=await(await fetch(base+'/api/plan/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({profile})})).json();
b=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
const out=process.env.SHOTS, size=process.env.QUICK?[[320,740]]:[[320,740],[375,667],[390,844],[393,852],[430,932]];
if(out)fs.mkdirSync(out,{recursive:true});
for(const [width,height] of size)for(const theme of (process.env.QUICK?['dark']:['dark','light'])){
const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true,colorScheme:theme,deviceScaleFactor:2,timezoneId:'Europe/Kyiv'});
const action=(a)=>p.locator('[data-action="'+a+'"]').first();
const dock=(a)=>p.locator('.bottom-nav [data-screen="'+a+'"]');
const log=[];
if(process.env.CSS_BASELINE)await p.route('**/liquid-glass.css*',route=>route.fulfill({path:process.env.CSS_BASELINE,contentType:'text/css'}));
await p.clock.setFixedTime(new Date('2026-12-02T13:00:00+02:00'));
await p.addInitScript(({profile,plan,theme})=>{if(!sessionStorage.getItem('a')){sessionStorage.setItem('a','1');localStorage.setItem('forma-ai-state',JSON.stringify({schemaVersion:5,profile,plan,theme,logs:[],analyses:[]}));}},{profile,plan,theme});
await p.goto(base);
const audit=async(name,selector='#screenRoot>section')=>{
 await p.evaluate(()=>scrollTo(0,0));
 await p.waitForTimeout(220);
 if(out&&[320,393].includes(width))await p.screenshot({path:`${out}/${width}-${theme}-${name}.png`,animations:'disabled'});
 const findings=await p.evaluate(selector=>{
 const root=document.querySelector(selector),nav=document.querySelector('.bottom-nav'),n=nav.getBoundingClientRect();
 if(!root)return {};
 const split=new Set();
 for(const el of root.querySelectorAll('h1,h2,h3,b,small,button,[role=heading],label,legend')){
  for(const child of el.childNodes){
   if(child.nodeType!==3)continue;
   const data=child.textContent;
   for(const match of data.matchAll(/[A-Za-zА-Яа-яЁё]{4,}/g)){
    const left=new Range(),right=new Range();left.setStart(child,match.index);left.setEnd(child,match.index+1);right.setStart(child,match.index+match[0].length-1);right.setEnd(child,match.index+match[0].length);
    if(left.getBoundingClientRect().height&&Math.abs(left.getBoundingClientRect().top-right.getBoundingClientRect().top)>1)split.add(el.className+':'+match[0]);
   }
  }
 }
 if(n.height&&selector==='#screenRoot>section'){
 for(const label of nav.querySelectorAll('.nav-item span')){const r=label.getBoundingClientRect(),b=label.parentElement.getBoundingClientRect();if(r.width>b.width+.5)split.add('dock-label:'+label.textContent);}
 if(Math.abs(n.height-68)>.1||Math.abs(n.width-innerWidth*.87)>.1||Math.abs(innerHeight-n.bottom-2)>.1)split.add('dock-geometry');
 window.scrollTo(0,document.documentElement.scrollHeight);const end=root.lastElementChild?.getBoundingClientRect().bottom;if(end>n.top+1)split.add('dock-overlap:'+Math.floor(end-n.top));}
 if(document.documentElement.scrollWidth>innerWidth)split.add('layout-overflow:'+document.documentElement.scrollWidth);
 return [...split];
 },selector);
 if(findings.length)log.push([name,findings]);
};
await audit('home');await action('go-trainers').tap();await audit('trainers');await action('trainer-done').tap();
await action('plan').tap();await audit('plan');
await p.locator('.phase-node').nth(4).tap();await audit('preview');
await dock('catalog').tap();await audit('catalog');await action('go-exercise-library').tap();await audit('exercise-library');await dock('catalog').tap();
await action('go-filters').tap();await audit('filters');
await action('filters-apply').tap();
await action('catalog-open').tap();await audit('detail');
await p.locator('[data-v2-detail-tab=sets]').tap();await audit('sets');
await action('catalog-start').tap();await audit('active');
await action('exit-workout').tap();await audit('detail-active');await action('go-catalog').tap();await audit('catalog-active');
await dock('home').tap();
await action('plan').tap();
const scheduleDay=p.locator('[data-plan-day]').first();
const targetId=await scheduleDay.getAttribute('aria-controls');
await scheduleDay.tap();
const above=await p.evaluate(id=>Math.floor(document.getElementById(id).getBoundingClientRect().top-document.querySelector('.lg-session-banner').getBoundingClientRect().bottom),targetId);
if(!process.env.CSS_BASELINE)assert.ok(above>=0,'Plan day must not be hidden under active banner; actual gap='+above);

await dock('progress').tap();await audit('progress');
await dock('profile').tap();await audit('profile');
await action('profile-info').tap();await action('profile-edit').tap();await audit('profile-edit','.bottom-sheet');
const modal=p.getByRole('dialog');
const close=modal.getByRole('button',{name:'Закрыть'}).first();
await close.tap({trial:true});
const nameField=modal.locator('input[name=name]');
await nameField.focus();
assert.ok(await nameField.evaluate(el=>el===document.activeElement));
await modal.evaluate(el=>el.scrollTop=el.scrollHeight);
const cancel=modal.getByRole('button',{name:'Отмена'}).first();
await cancel.tap({trial:true});
await p.keyboard.press('Tab');
await p.keyboard.press('Escape');
assert.equal(await modal.count(),0);
await action('go-coach').tap();await audit('coach');
await p.locator('.chat-composer textarea,.chat-composer input').first().focus();
await audit('coach-focus');

console.log(width,theme,JSON.stringify(log));
if(!process.env.CSS_BASELINE)assert.deepEqual(log,[]);
await p.close();
}
}finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
