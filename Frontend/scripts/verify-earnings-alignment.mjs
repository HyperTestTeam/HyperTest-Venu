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

const values = [0,999,12500,100000,1000000];
const widths = [320,360,390,768,1024,1280,1440,1920];
for (const rupees of values) {
  amount = rupees;
  await page.reload();
  await page.locator('.af-earnings-trigger').click();
  await page.locator('.af-popover-earnings').waitFor();
  await page.waitForTimeout(240);
  for (const width of widths) {
    await page.setViewportSize({width,height:900});
    const result = await page.evaluate(() => {
      const t=document.querySelector('.af-earnings-trigger').getBoundingClientRect();
      const p=document.querySelector('.af-popover-earnings').getBoundingClientRect();
      const rows=[...document.querySelectorAll('.af-earnings-row')];
      return {trigger:[t.left,t.right,t.bottom,t.width],pop:[p.left,p.right,p.top,p.width],viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,amounts:rows.map(r=>r.querySelector('.af-earnings-value').textContent),clipped:rows.some(r=>r.scrollWidth>r.clientWidth+1)};
    });
    const {trigger,pop,viewport,scrollWidth,amounts,clipped}=result;
    assert.ok(Math.abs(pop[2]-trigger[2]-8)<1,JSON.stringify({rupees,width,result}));
    assert.ok(pop[0]>=-1&&pop[1]<=viewport+1&&scrollWidth<=viewport,JSON.stringify({rupees,width,result}));
    assert.ok(!clipped,JSON.stringify({rupees,width,result}));
    if(width>=1280){
      assert.ok(Math.abs(pop[0]-trigger[0])<1&&Math.abs(pop[1]-trigger[1])<1,JSON.stringify({rupees,width,result}));
    }
    if(width===1440){
      await page.screenshot({path:`design/notifications/earnings-aligned-${rupees}.png`});
      console.log(rupees, result);
    }
  }
}
await page.keyboard.press('Escape');
assert.equal(await page.locator('.af-popover-earnings').count(),0);
assert.deepEqual(errors,[]);
} finally {await browser.close();await server.close()}


