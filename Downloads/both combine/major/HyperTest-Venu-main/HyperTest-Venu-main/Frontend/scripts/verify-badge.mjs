import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs';
import { createServer } from 'vite';
const server = await createServer({ server: { host:'127.0.0.1',port:5188, hmr:false } });
await server.listen();
const browser = await chromium.launch({ channel:'chrome' });
try {
const page = await browser.newPage({viewport:{width:1440,height:900}});
const base = process.env.NOTIFICATIONS_QA_LOCAL ? 'http://localhost:5173/' : server.resolvedUrls.local[0];
const url = base + 'dashboard/notifications';
page.setDefaultTimeout(7000);
const errors = [];
let amount = 0;
const member = { email:'sample@example.test', full_name:'Demo Member', email_verified:true, mobile_number:'9876543210', membership_id:'ZP-MEM-000001', id:1 };
await page.route('**/*', route => {
  const path = route.request().url();
  if(path.includes('/api/v1/')){
    if (path.includes('/notifications/')) errors.push('Unexpected inbox request');
    return route.fulfill({json:path.includes('/my-account/') ? member : {total_earnings:amount, withdrawn_balance:amount, available_balance:amount, pending_withdrawal:amount}});
  }
  return path.startsWith(base) ? route.continue() : route.abort();
});
await page.goto(base+'dashboard-preview/notifications');
await page.evaluate(async user => {
  const auth = await import('/src/Services/authSession.js');
  auth.saveAuthSession({token:'local-test',email:user.email});
},member);
const at=s=>page.locator(s);
await mkdir('design/notifications',{recursive:true});
const shot=name=>page.screenshot({path:'design/notifications/'+name+'.png'});
page.on('pageerror',e=>errors.push(e.message));
await page.goto(url);
await at('.nc-heading').waitFor({timeout:8000});
await page.evaluate(()=>document.fonts.ready);
const metrics=()=>page.evaluate(()=>['.af-header','.af-search','.af-header-earnings','.af-popover-earnings','.af-header-profile','.nc-heading','.nc-filters button'].map(s=>{
 const e=document.querySelector(s);if(!e)return null;
 const {x,y,width,height}=e.getBoundingClientRect(),c=getComputedStyle(e);
 return [s,x,y,width,height,c.maxWidth,c.borderRadius,c.position];
}));


const widths=[320,390,768,1440,1920];
for(const width of widths){
 await page.setViewportSize({width,height:900});
 for(const count of [0,1,5,10,99,101]){
  await page.evaluate(async value=>{
   const {notificationState}=await import('/src/Pages/Dashboard/notifications/notificationState.js');
   const service=await import('/src/Pages/Dashboard/notifications/notificationService.js');
   notificationState.reset();
   service.notificationService.getUnreadCount=async()=>value;
   await notificationState.loadCount();
  },count);
  const badge=page.locator('.af-bell-badge');
  const bell=page.locator('.af-bell-btn');
  const label=await bell.getAttribute('aria-label');
  assert.equal(label,`Notifications, ${count} unread`);
  if(count===0){assert.equal(await badge.count(),0);continue;}
  assert.equal(await badge.textContent(),count>99?'99+':String(count));
  const result=await page.evaluate(()=>{
   const b=document.querySelector('.af-bell-badge'),button=document.querySelector('.af-bell-btn');
   const r=b.getBoundingClientRect(),t=button.getBoundingClientRect(),c=getComputedStyle(b),bell=getComputedStyle(button.querySelector('svg'));
   return {x:r.x,y:r.y,width:r.width,height:r.height,buttonRight:t.right,buttonTop:t.top,buttonWidth:t.width,color:c.color,bg:c.backgroundColor,border:c.borderWidth,borderColor:c.borderColor,weight:c.fontWeight,font:c.fontSize,bell:bell.color,overflow:document.documentElement.scrollWidth-innerWidth};
  });
  assert.equal(result.bg,'rgb(220, 38, 38)');
  assert.equal(result.color,'rgb(255, 255, 255)');
  assert.equal(result.borderColor,'rgb(255, 255, 255)');
  assert.equal(result.border,'2px');
  assert.ok(result.height>=18 && result.height<=20);
  assert.ok(result.x>=0 && result.x+result.width<=width);
  assert.ok(result.y<=result.buttonTop+2 && Math.abs(result.x+result.width-result.buttonRight)<=8);
  assert.ok(result.overflow<=0);
  if(count===1) assert.ok(Math.abs(result.width-result.height)<1);
  if(count===101) assert.ok(result.width>result.height);
  if(count===5||count===101){ await page.locator('.nc-row').first().waitFor(); await page.screenshot({path:`design/notifications/badge-${count}-${width}.png`}); }
  console.log(width,count,result.width,result.height);
 }
}
assert.deepEqual(errors,[]);
} finally {await browser.close();await server.close()}



