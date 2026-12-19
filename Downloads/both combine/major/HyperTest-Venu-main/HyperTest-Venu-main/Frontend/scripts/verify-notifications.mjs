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
const member = { email:'sample@example.test', full_name:'Demo Member', email_verified:true, mobile_number:'9876543210', membership_id:'ZP-MEM-000001', id:1 };
await page.route('**/*', route => {
  const path = route.request().url();
  if(path.includes('/api/v1/')){
    if (path.includes('/notifications/')) errors.push('Unexpected inbox request');
    return route.fulfill({json:path.includes('/my-account/') ? member : {total_earnings:1234567890, withdrawn_balance:123456789, available_balance:999999999, pending_withdrawal:11111102}});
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
const visible = s => at(s).first().waitFor({timeout:5000});
if(process.env.VITE_NOTIFICATIONS_MOCK === 'false'){
  await page.getByText('Notifications are unavailable').waitFor();
  assert.equal(await page.getByText('Try again').count(),0);
  assert.equal(await at('.af-bell-badge').count(),0);
  await shot('unavailable');
} else {
await visible('.nc-row');
await page.mouse.move(0,0);
await shot('populated');
await at('.af-header').screenshot({path:'design/notifications/header.png'});
await at('.af-earnings-trigger').click();
await page.waitForTimeout(240);
await shot('earnings');
assert.match(await at('.af-earnings-rows').innerText(), /12,34,56,789/);
for(const width of [320,360,375,390,414,430,768,1024,1280,1440,1920,640,1152,1800]){
  await page.setViewportSize({width,height:850});
  const data=await metrics();
  const [,search,trigger,pop,profile]=data;
  assert.ok(Math.abs(trigger[1]+trigger[3]-pop[1]-pop[3])<1 && pop[1]>=0 && pop[1]+pop[3]<=width, String(width));
  assert.ok(Math.abs(pop[2]-trigger[2]-trigger[4]-8)<1);
  assert.ok(width-profile[1]-profile[3]<=Math.max(28,(width-1600)/2));
  const overflow=await page.evaluate(()=>[...document.querySelectorAll('.af-header,.nc-page,.nc-row,.af-bottom,.af-search,.af-earnings-row')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className));
  assert.deepEqual(overflow,[],String(width));
  if(width===320||width===390||width===768){
    await page.keyboard.press('Escape');
    assert.equal(await at('.af-popover-earnings').count(),0);
    await at('#nc-title').click();
    await page.mouse.move(0,0);
    await shot('mobile-'+width);
    await at('.af-earnings-trigger').click();
    await page.waitForTimeout(220);
  }
}
await page.setViewportSize({width:1440,height:900});
await page.mouse.click(500,390);
assert.equal(await at('.af-popover-earnings').count(),0);
const badge = async expected => assert.equal(await at('.af-bell-badge').textContent(),String(expected));
await badge(5);
for (const zoom of [0.8, 1.25, 1.5]) {
  await page.evaluate(scale => { document.documentElement.style.zoom = scale; },zoom);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
}
await page.evaluate(()=>{document.documentElement.style.zoom='';});
await at('.nc-more').click();
await page.waitForFunction(() => document.querySelectorAll('.nc-row').length >= 8);
await at('.nc-filters button').last().click();
await visible('.nc-row');
await shot('unread');
await at('.nc-content button').first().click();
await badge(4);
await at('.nc-mark-all').click();
await page.getByText('No unread notifications').waitFor();
assert.equal(await at('.af-bell-badge').count(),0);
await shot('read-all');
for (const scenario of ['empty','error','mutation','slow']) {
  await page.goto(url+'?notificationScenario='+scenario);
  if(scenario==='empty') await page.getByText('No notifications yet').waitFor();
  if(scenario==='slow') await page.getByText(/Loading notifications/).waitFor();
  if(scenario==='error') await visible('[role=alert]');
  if(scenario==='mutation'){
    await at('.nc-content button').first().click();
    await visible('.nc-page [role=alert]');
    await badge(5);
  }
  await shot(scenario);
  if(scenario==='error'){
    await page.getByText('Try again').click();
    await visible('.nc-row');
  }
}
await visible('.nc-row');
await at('.nc-row a').first().click();
await page.waitForURL('**/dashboard/store');
await at('.af-bell-btn').click();
await visible('.nc-row');
await badge(4);
await at('.af-profile-trigger').click();
await page.getByText('Logout',{exact:true}).click();
await page.waitForURL('**/login');
assert.equal(await page.evaluate(async()=>Object.keys((await import('/src/Pages/Dashboard/notifications/notificationState.js')).notificationState.getSnapshot().pages).length),0);
}
assert.deepEqual(errors,[]);
console.log('Notification checks passed');
} finally {await browser.close();await server.close()}


