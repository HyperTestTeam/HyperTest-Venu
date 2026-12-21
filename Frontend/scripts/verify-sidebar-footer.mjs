import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const frontendDir = path.resolve(import.meta.dirname, '..');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || pathToFileURL(path.join(os.homedir(), '.agents/skills/gstack/node_modules/playwright/index.mjs')).href);
const runId = `${process.pid}-${Date.now()}`;
const entryHtml = path.join(frontendDir, `.tmp-layout-verify-${runId}.html`);
const entryJsx = path.join(frontendDir, `.tmp-layout-verify-${runId}.jsx`);
const distDir = path.join(os.tmpdir(), `zaylope-layout-verify-${runId}`);
if (path.dirname(distDir) !== path.resolve(os.tmpdir()) || !path.basename(distDir).startsWith('zaylope-layout-verify-')) throw Error('Invalid test cleanup path');
const output = path.resolve('artifacts/sidebar-footer');
await fs.mkdir(output, { recursive: true });
await fs.writeFile(entryHtml, `<!doctype html><html><body><div id="root"></div><script type="module" src="/${path.basename(entryJsx)}"></script></body></html>`);
await fs.writeFile(entryJsx, `
import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './src/App';
import API from './src/Services/api';
import { authSession } from './src/auth/session';
import './src/index.css';
window.fixtureRequests = [];
const member = { id: 42, email: 'layout@example.test', full_name: 'Layout Test Member', email_verified: true, mobile_number: '9876543210', membership_id: 'ZP-MEM-42', membership_status: 'ACTIVE', role: 'affiliate' };
API.defaults.adapter = async config => {
  window.fixtureRequests.push(config.url);
  let data = {};
  if (config.url.includes('my-account')) data = member;
  else if (config.url.includes('earnings/')) data = { total_earnings: '0.00', available_balance: '0.00', pending_withdrawal: '0.00', withdrawn_balance: '0.00' };
  else if (config.url.includes('coupon-coins/')) data = { success: true, balance: 0, transactions: [] };
  else if (config.url.includes('withdrawals')) data = { success: true, withdrawals: [] };
  else if (config.url.includes('coupons')) data = { success: true, coupons: [] };
  else if (config.url.includes('address')) data = { addresses: [] };
  else if (config.url.includes('notifications')) data = { results: [], notifications: [], count: 0, unread_count: 0 };
  else if (config.url.includes('products') || config.url.includes('categories') || config.url.includes('affiliate-links')) data = [];
  return {data, status:200, statusText:'OK', headers:{}, config};
};
await authSession.signIn({ token: 'layout-fixture-token', email: member.email });
createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
`);
await build({ root: frontendDir, configFile: false, plugins: [react()], publicDir: false, logLevel:'error', define:{__DEV_SERVER__:'false','import.meta.env.VITE_GOOGLE_CLIENT_ID':'"fixture-client"'}, build:{outDir:distDir,emptyOutDir:true,rollupOptions:{input:entryHtml}} });
const browser = await chromium.launch({channel:'chrome',headless:true});
const page = await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
page.setDefaultTimeout(12000);
const errors=[], routes=[], sequences=[];
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',async route=>{
 const url=route.request().url();
 if(!url.startsWith('https://layout.test/'))return route.abort();
 const pathname=new URL(url).pathname;
 const file=pathname.startsWith('/assets/')?path.join(distDir,pathname): /\.[a-z0-9]+$/i.test(pathname)?path.join(frontendDir,'public',pathname):path.join(distDir,path.basename(entryHtml));
 try { const body=await fs.readFile(file); const contentType={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'}[path.extname(file)]||'text/html'; await route.fulfill({body,contentType}); }
 catch {await route.fulfill({status:404,body:''});}
});
const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const scroll=async top=>{await page.evaluate(top=>window.scrollTo({top,behavior:'instant'}),top);await settle();};
const geometry=()=>page.evaluate(()=>{
 const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height};};
 const s=document.querySelector('.af-sidebar'),g=document.querySelector('.af-dashboard-body'),f=document.querySelector('.af-shared-footer'),h=document.querySelector('.af-header');
 return {viewport:[innerWidth,innerHeight],scrollY:window.scrollY,header:rect(h),sidebar:rect(s),grid:rect(g),footer:rect(f),footerElement:rect(f.querySelector('footer')),sidebarPosition:getComputedStyle(s).position,sidebarVisible:getComputedStyle(s).display!=='none',sidebarClient:s.clientHeight,sidebarScroll:s.scrollHeight,sidebarScrollTop:s.scrollTop,footerCount:document.querySelectorAll('.zaylope-footer').length,footerPadding:getComputedStyle(f).padding,mainScroll:document.querySelector('.af-dashboard-scroll').scrollTop,overflow:document.documentElement.scrollWidth>innerWidth,documentWidth:document.documentElement.clientWidth,documentHeight:document.documentElement.scrollHeight};
});
const sequence=async (name,shot=false)=>{
 await scroll(0); const top=await geometry();
 await scroll(700); const middle=await geometry();
 if(shot){await scroll(0);await page.screenshot({path:path.join(output,`${name}-top.png`)});await scroll(700);await page.screenshot({path:path.join(output,`${name}-middle.png`)});}
 const approachY=await page.locator('.af-shared-footer').evaluate(el=>el.getBoundingClientRect().top+scrollY-180);
 await scroll(approachY); const approach=await geometry();
 await scroll(100000); const bottom=await geometry();
 if(shot)await page.screenshot({path:path.join(output,`${name}-bottom.png`)});
 await scroll(700); const resumed=await geometry();
 return {name,top,middle,approach,bottom,resumed};
};
const injectLong=()=>page.addStyleTag({content:'.af-page-content{min-height:2400px!important}'});
try {
 await page.goto('https://layout.test/dashboard/support');
 await page.locator('.zp-customer-support').waitFor(); await page.evaluate(()=>document.fonts.ready);
 if(process.env.LAYOUT_CAPTURE_BEFORE==='1'){
  await injectLong(); const result=await sequence('before-1440',true);
  await fs.writeFile(path.join(output,'before.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
 } else {
  for(const [width,height] of [[320,568],[375,667],[390,844],[768,1024],[1024,768],[1280,900],[1366,768],[1440,900],[1536,1000],[1920,1080],[1366,420]]){
   await page.setViewportSize({width,height});await scroll(0);
   const short=await geometry();
   assert.equal(short.footerCount,1);assert.equal(short.overflow,false);
   assert.ok(Math.abs(short.footerElement.left)<1 && Math.abs(short.footerElement.right-short.documentWidth)<1,JSON.stringify(short));
   assert.ok(short.footer.top>=short.grid.bottom-1,JSON.stringify(short));
   if(width>=768){
    assert.equal(short.sidebarPosition,'sticky');
    assert.ok(short.sidebar.top>=short.header.bottom,JSON.stringify(short));
    // Tab/focus and scrolling can reach every real navigation destination.
    const links=page.locator('.af-sidebar nav a');assert.equal(await links.count(),10);
    for(let index=0;index<10;index++){
     await links.nth(index).focus();await links.nth(index).scrollIntoViewIfNeeded();
     assert.equal(await links.nth(index).evaluate(el=>{const b=el.getBoundingClientRect(),s=el.closest('.af-sidebar').getBoundingClientRect();return b.top>=s.top&&b.bottom<=s.bottom+1;}),true);
    }
   } else {
    assert.equal(short.sidebarVisible,false);
    const toggle=page.getByRole('button',{name:'Open navigation',exact:true});await toggle.click();
    const drawer=page.locator('.af-drawer');assert.equal(await drawer.locator('nav a').count(),10);
    await drawer.getByRole('link',{name:'Contact Us',exact:true}).scrollIntoViewIfNeeded();
    await page.keyboard.press('Escape');await drawer.waitFor({state:'detached'});
    assert.equal(await toggle.evaluate(el=>el===document.activeElement),true);
   }
   await scroll(0);
   // Route checks use real sidebar/drawer links and the production page router.
   const destinations=['Home','Zaylo Store','My Account','My Earnings','My Activity','Flash Deals','Most Shared Deals','Today’s Top Deals','Learning Centre','Contact Us'];
   for(const label of destinations){
    let navigation;
    if(width<768){await page.getByRole('button',{name:'Open navigation',exact:true}).click();navigation=page.locator('.af-drawer');}
    else navigation=page.locator('.af-sidebar');
    await navigation.getByRole('link',{name:label,exact:true}).click();
    await page.waitForLoadState('networkidle');await settle();
    const result=await geometry();
    assert.equal(result.overflow,false, label+' '+width);
    assert.equal(result.footerCount,1);
    assert.ok(Math.abs(result.footerElement.left)<1 && Math.abs(result.footerElement.right-result.documentWidth)<1,JSON.stringify(result));
    assert.ok(result.footer.top>=result.grid.bottom-1,JSON.stringify(result));
    routes.push({width,label,path:new URL(page.url()).pathname,footerWidth:result.footerElement.width,overflow:result.overflow});
   }
   const longStyle=await injectLong();
   const requestBaseline=await page.evaluate(()=>window.fixtureRequests.length);
   const result=await sequence('after-'+width+'x'+height,[390,768,1440].includes(width)&&height>500);
   assert.equal(await page.evaluate(()=>window.fixtureRequests.length),requestBaseline);
   for(const state of [result.top,result.middle,result.approach,result.bottom,result.resumed]){
    assert.equal(state.overflow,false);
    if(width>=768)assert.ok(state.sidebar.bottom<=state.grid.bottom+1,JSON.stringify(state));
   }
   if(width>=768){
    assert.ok(Math.abs(result.middle.sidebar.top-result.middle.header.bottom-16)<1,JSON.stringify(result.middle));
    assert.ok(result.approach.sidebar.top<result.middle.sidebar.top,JSON.stringify(result.approach));
    assert.ok(result.bottom.sidebar.bottom<=result.bottom.footer.top+1,JSON.stringify(result.bottom));
    assert.ok(Math.abs(result.resumed.sidebar.top-result.middle.sidebar.top)<1,JSON.stringify(result.resumed));
    if(result.top.sidebarScroll<=result.top.sidebarClient+1)assert.equal(result.top.sidebarScrollTop,0);
   }
   sequences.push(result);
   await scroll(100000);
   const back=page.getByRole('button',{name:'Back to top',exact:true});await back.waitFor({state:'visible'});
   const overlaps=await back.evaluate(button=>{const b=button.getBoundingClientRect();return [...document.querySelectorAll('.zaylope-footer a')].some(link=>{const r=link.getBoundingClientRect();return b.left<r.right&&b.right>r.left&&b.top<r.bottom&&b.bottom>r.top;});});
   assert.equal(overlaps,false,'Back to top overlaps footer links '+width);
   await back.click();await page.waitForFunction(()=>window.scrollY<=1);assert.equal(await page.locator('.af-dashboard-scroll').evaluate(el=>el.scrollTop),0);
   await longStyle.evaluate(el=>el.remove());
  }
  await page.setViewportSize({width:1440,height:900});
  for(const zoom of [.8,1.25,1.5,2]){
   await page.evaluate(zoom=>{document.documentElement.style.zoom=zoom;},zoom);await settle();
   const m=await geometry();assert.equal(m.overflow,false,'Zoom '+zoom);assert.equal(m.footerCount,1);
   assert.ok(m.footer.top>=m.grid.bottom-1,JSON.stringify(m));
  }
  await page.evaluate(()=>{document.documentElement.style.zoom='';});
  await page.setViewportSize({width:390,height:844});
  const longContent=await injectLong();
  const safeArea=await page.addStyleTag({content:'.back-to-top{--back-to-top-safe-bottom:32px}'});
  await scroll(100000);
  const back=page.getByRole('button',{name:'Back to top',exact:true});
  await back.waitFor({state:'visible'});
  assert.ok(await back.evaluate(el=>parseFloat(el.style.getPropertyValue('--back-to-top-bottom'))>=112),'safe-area bottom is preserved');
  await back.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>window.scrollY<=1);
  await safeArea.evaluate(el=>el.remove());
  await page.emulateMedia({reducedMotion:'no-preference'});await scroll(100000);
  await back.click();await page.waitForFunction(()=>window.scrollY<=1);
  await longContent.evaluate(el=>el.remove());
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(output,'results.json'),JSON.stringify({routes,sequences,extraChecks:{cssZoom:[80,125,150,200],simulatedSafeBottom:32,keyboardBackToTop:true,smoothBackToTop:true,reducedMotionBackToTop:true},errors},null,2));
  console.log(JSON.stringify({routeChecks:routes.length,scrollSequences:sequences.length,errors},null,2));
 }
} finally {
 await browser.close();await fs.rm(entryHtml,{force:true});await fs.rm(entryJsx,{force:true});await fs.rm(distDir,{recursive:true,force:true});
}
