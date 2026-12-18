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

const svgBounds = await page.evaluate(async()=>{const svg=await fetch('/src/assets/brand/zaylope-logo.svg').then(r=>r.text());const node=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;document.body.appendChild(node);const boxes=[...node.querySelectorAll('path')].map(x=>{const b=x.getBBox();return [x.getAttribute('fill'),b.x,b.y,b.width,b.height]});node.remove();return boxes});
console.log('svgBounds',svgBounds);
const widths=[320,360,390,430,768,1024,1280,1440,1920,2560];
for(const width of widths){
 await page.setViewportSize({width,height:900});
 await page.locator('.af-header').waitFor();
 await page.locator('.af-header .zp-brand-logo img').evaluate(img => img.decode());
 const data=await page.evaluate(()=>{
  const rect=selector=>{const el=document.querySelector(selector);if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}};
  return {brand:rect('.af-header .zp-brand-logo'),search:rect('.af-search'),earnings:rect('.af-earnings-trigger'),bell:rect('.af-bell-btn'),profile:rect('.af-profile-trigger'),header:rect('.af-header'),scrollWidth:document.documentElement.scrollWidth};
 });
 console.log(width,JSON.stringify(data));
 assert.ok(data.scrollWidth<=width,'horizontal overflow at '+width);
 assert.ok(data.profile.width>=43 && data.profile.height>=43,'profile hit area at '+width);
 if(width<=1180){
   assert.ok(await page.locator('.af-profile-trigger .af-header-avatar').isVisible(),'profile icon hidden at '+width);
   assert.ok(!await page.locator('.af-profile-trigger .af-chevron').isVisible(),'profile chevron should be hidden in compact layout at '+width);
 }
 if(width>=1024) assert.ok(data.search.width<=541,'search too wide at '+width);
 assert.ok(data.brand.width/data.brand.height > 3.85 && data.brand.width/data.brand.height < 3.95);
 if(width===320||width===390||width===768||width===1024||width===1440||width===1920||width===2560){
   await page.screenshot({path:'design/notifications/navbar-after-'+width+'.png'});
 }
 await page.locator('.af-earnings-trigger').click();
 await page.waitForTimeout(220);
 if(width>=1280){
   const chevron=await page.locator('.af-earnings-trigger .af-chevron').evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,stroke:el.getAttribute('stroke-width'),transform:getComputedStyle(el).transform,transition:getComputedStyle(el).transitionDuration}));
   assert.equal(chevron.width,18);
   assert.equal(chevron.height,18);
   assert.equal(chevron.stroke,'2.25');
   assert.equal(chevron.transform,'matrix(-1, 0, 0, -1, 0, 0)');
   assert.equal(chevron.transition,'0.18s');
 }
 const pop=await page.evaluate(()=>{const r=document.querySelector('.af-popover-earnings').getBoundingClientRect();return {x:r.x,right:r.right,y:r.y}});
 assert.ok(Math.abs(pop.right-data.earnings.right)<1 && Math.abs(pop.y-data.earnings.bottom-8)<1);
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('.af-popover-earnings').count(),0);
}
await page.setViewportSize({width:1440,height:900});
await page.locator('.af-profile-trigger').click();
await page.getByText('Logout',{exact:true}).waitFor();
await page.waitForTimeout(220);
const profileChevron=await page.locator('.af-profile-trigger .af-chevron').evaluate(el=>({stroke:el.getAttribute('stroke-width'),transform:getComputedStyle(el).transform}));
assert.equal(profileChevron.stroke,'2.25');
assert.equal(profileChevron.transform,'matrix(-1, 0, 0, -1, 0, 0)');
await page.screenshot({path:'design/notifications/navbar-premium-profile-open-1440.png'});
await page.mouse.click(600,400);
assert.equal(await page.getByText('Logout',{exact:true}).count(),0);
await page.locator('.af-earnings-trigger').click();
await page.waitForTimeout(220);
await page.screenshot({path:'design/notifications/navbar-premium-earnings-open-1440.png'});
await page.keyboard.press('Escape');
assert.equal(await page.locator('.af-popover-earnings').count(),0);
assert.deepEqual(errors,[]);
} finally {await browser.close();await server.close()}

