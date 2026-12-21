import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'vite';
import react from '@vitejs/plugin-react';
const root=path.resolve(import.meta.dirname,'..'),out=path.join(root,'artifacts/loading-system');
const {chromium}=await import(pathToFileURL(path.join(os.homedir(),'.agents/skills/gstack/node_modules/playwright/index.mjs')).href);
const id=`${process.pid}-${Date.now()}`,html=path.join(root,`.tmp-loading-${id}.html`),jsx=path.join(root,`.tmp-loading-${id}.jsx`),dist=path.join(os.tmpdir(),`zaylope-loading-${id}`);
await fs.mkdir(out,{recursive:true});
await fs.writeFile(html,`<html><body><div id="root"></div><script type="module" src="/${path.basename(jsx)}"></script></body></html>`);
await fs.writeFile(jsx,`
import React from 'react';import {createRoot} from 'react-dom/client';
import App from './src/App';import API from './src/Services/api';import productAPI from './src/Services/productAPI';
import {LoadingFeedback,MotionArtwork} from './src/Components/Loading/LoadingFeedback';import {motionKinds} from './src/Components/Loading/motionAssets';
import ProductImageGallery from './src/Pages/Dashboard/product-catalog/components/ProductImageGallery';
import {authSession} from './src/auth/session';import './src/index.css';
import './src/Pages/Dashboard/product-catalog/components/product-experience.css';
import './src/Pages/Dashboard/product-catalog/components/product-loading.css';
window.fixtureRequests=[];window.fixtureAuth=authSession;
API.defaults.adapter=async config=>{window.fixtureRequests.push({url:config.url,method:config.method,at:performance.now()});const response=await fetch('/fixture-api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:config.url,method:config.method})});if(!response.ok)throw Object.assign(Error('Controlled failure'),{response:{status:response.status}});return{data:await response.json(),status:200,statusText:'OK',headers:{},config};};
productAPI.defaults.adapter=async config=>{window.fixtureRequests.push({url:'catalog:'+config.url,method:config.method,at:performance.now()});const response=await fetch('/fixture-products');return{data:await response.json(),status:200,statusText:'OK',headers:{},config};};
const root=createRoot(document.getElementById('root'));
if(location.pathname==='/artwork')root.render(<main><LoadingFeedback scope="page" kind="products" label="Loading products…"/><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(120px,1fr))',gap:16}}>{Object.keys(motionKinds).map(k=><div key={k}><MotionArtwork kind={k} size={80}/><p>{k}</p></div>)}</div></main>);
else if(location.pathname==='/gallery')root.render(<div style={{maxWidth:400,margin:'auto'}}><ProductImageGallery product={{id:'GALLERY',name:'Fixture gallery',gallery:['https://loading.test/ready.svg','https://loading.test/slow.svg']}}/></div>);
else root.render(<App/>);
`);
let browser;
const results={timings:[],alignment:[],animations:[],errors:[]};
let profileDelay=500,productDelay=1800,pageChunkDelay=800,profileFailure=false,slowImageRelease,holdChunk=false,releaseChunk;
try{
 await build({root,configFile:false,plugins:[react()],publicDir:false,logLevel:'error',define:{__DEV_SERVER__:'false','import.meta.env.VITE_GOOGLE_CLIENT_ID':'"fixture-client"'},build:{outDir:dist,rollupOptions:{input:html}}});
 browser=await chromium.launch({channel:'chrome',headless:true});
 const member={id:42,email:'loading@example.test',full_name:'Loading Test Member',email_verified:true,mobile_number:'9876543210',membership_id:'ZP-MEM-42',membership_status:'ACTIVE',role:'affiliate'};
 const setup=async()=>{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.addInitScript(()=>{
   if(!localStorage.getItem('zaylope:session:v2')){sessionStorage.setItem('zaylopeToken','loading-fixture-token');sessionStorage.setItem('zaylopeEmail','loading@example.test');}
   window.fixtureMilestones={};const observer=new MutationObserver(()=>{for(const [key,selector]of Object.entries({startup:'.auth-session-status',shell:'.af-header',skeleton:'.zp-card-skeleton,.zp-product-skeleton,.zp-grid-skeleton,.zp-card-skeletons',empty:'.zp-coming-soon'}))if(!window.fixtureMilestones[key]&&document.querySelector(selector))window.fixtureMilestones[key]=performance.now();});observer.observe(document,{subtree:true,childList:true});
   window.fixtureLabVitals={cls:0,lcp:null};
   try{new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.fixtureLabVitals.cls+=e.value;}).observe({type:'layout-shift',buffered:true});new PerformanceObserver(list=>{for(const e of list.getEntries())window.fixtureLabVitals.lcp=e.startTime;}).observe({type:'largest-contentful-paint',buffered:true});}catch{/* Unsupported lab metric remains unclaimed. */}
  });
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.hostname!=='loading.test')return route.abort();
   if(u.pathname==='/fixture-api'){
    const q=route.request().postDataJSON();let data={};
    if(q.url.includes('my-account')){await new Promise(r=>setTimeout(r,profileDelay));if(profileFailure)return route.fulfill({status:503,body:'Offline'});data=member;}
    else if(q.url==='registrations/coupons/generate/'&&q.method==='post'){await new Promise(r=>setTimeout(r,500));data={success:true,coupon:{id:1,coupon_code:'FIXTURE-COUPON',created_at:'2026-12-19T10:00:00Z'}};}
    else if(q.url.includes('earnings/'))data={total_earnings:'0.00',available_balance:'0.00',pending_withdrawal:'0.00',withdrawn_balance:'0.00'};
    else if(q.url.includes('notifications'))data={count:0,unread_count:0,results:[],notifications:[]};
    else if(q.url.includes('affiliate/links'))data={success:true,links:[]};
    else if(q.url.includes('coupon-coins'))data={success:true,balance:0,transactions:[]};
    else if(q.url.includes('coupons'))data={success:true,coupons:[]};
    else if(q.url.includes('withdrawal'))data={success:true,withdrawals:[]};
    return route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
   }
   if(u.pathname==='/fixture-products'){await new Promise(r=>setTimeout(r,productDelay));return route.fulfill({contentType:'application/json',body:'[]'});}
   if(u.pathname.endsWith('/slow.svg'))await new Promise(r=>{slowImageRelease=r;});
   if(['/ready.svg','/slow.svg'].includes(u.pathname))return route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><rect width="180" height="180" fill="${u.pathname==='/ready.svg'?'#008363':'#a7dfbf'}"/></svg>`});
   const file=u.pathname.startsWith('/assets/')?path.join(dist,u.pathname):/\.[a-z0-9]+$/i.test(u.pathname)?path.join(root,'public',u.pathname):path.join(dist,path.basename(html));
   if(u.pathname.includes('/AffiliateDashboardPage-')){if(holdChunk)await new Promise(r=>{releaseChunk=r;});else await new Promise(r=>setTimeout(r,pageChunkDelay));}
   try{await route.fulfill({body:await fs.readFile(file),contentType:{'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'}[path.extname(file)]||'text/html'});}catch{await route.fulfill({status:404,body:''});}
  });
  const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>results.errors.push(e.message));return{page,context};
 };
 for(const delay of [500,1000,2000,5000]){
  profileDelay=delay;holdChunk=delay===500;const{page,context}=await setup();
  await page.goto('https://loading.test/dashboard/store');await page.locator('.auth-session-status').waitFor();
  assert.equal(await page.locator('.af-header,.af-sidebar,.af-shared-footer').count(),0);
  assert.equal(await page.locator('.auth-session-status img').getAttribute('alt'),'ZayloPe');
  assert.equal(await page.locator('[data-motion-asset="startup-indicator"]').count(),1);
  if(delay===500)await page.screenshot({path:path.join(out,'startup.png')});
  await page.locator('.af-header').waitFor();assert.equal(await page.locator('.auth-session-status').count(),0);assert.ok(!page.url().includes('/login'));
  await page.locator('.zp-loading-feedback--page').waitFor();assert.equal(await page.locator('.af-sidebar').count(),1);
  if(holdChunk){
   for(const width of [360,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const m=await page.locator('.zp-loading-feedback--page').evaluate(e=>{const r=e.getBoundingClientRect(),p=e.closest('.af-main').getBoundingClientRect(),a=e.querySelector('.zp-motion-art').getBoundingClientRect(),t=e.lastElementChild.getBoundingClientRect(),f=document.querySelector('.af-shared-footer').getBoundingClientRect();return{dx:Math.abs((a.left+a.right-p.left-p.right)/2),dy:Math.abs((a.top+t.bottom-p.top-p.bottom)/2),footerLeft:f.left,footerRight:f.right,documentWidth:document.documentElement.clientWidth,overflow:document.documentElement.scrollWidth>innerWidth};});
    assert.ok(m.dx<1&&m.dy<1,JSON.stringify({width,...m}));assert.equal(m.overflow,false);assert.ok(Math.abs(m.footerLeft)<1&&Math.abs(m.footerRight-m.documentWidth)<1);
   }
   await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  }
  const centered=await page.locator('.zp-loading-feedback--page').evaluate(e=>{const a=e.querySelector('.zp-motion-art').getBoundingClientRect(),t=e.lastElementChild.getBoundingClientRect(),r=e.getBoundingClientRect(),m=e.closest('.af-main').getBoundingClientRect();return{dx:Math.abs((a.left+a.right)/2-(r.left+r.right)/2),dy:Math.abs((a.top+t.bottom)/2-(r.top+r.bottom)/2),mainDy:Math.abs((a.top+t.bottom)/2-(m.top+m.bottom)/2),height:r.height,viewport:innerHeight};});assert.ok(centered.dx<1&&centered.dy<1&&centered.mainDy<1,JSON.stringify(centered));assert.ok(centered.height<centered.viewport);
  if(holdChunk){holdChunk=false;releaseChunk();}
  await page.locator('.zp-coming-soon').waitFor();const data=await page.evaluate(()=>({milestones:window.fixtureMilestones,requests:window.fixtureRequests,labVitals:window.fixtureLabVitals}));
  assert.equal(data.requests.filter(x=>x.url.includes('my-account')).length,1);assert.equal(data.requests.filter(x=>x.url.startsWith('catalog:')).length,1);
  results.timings.push({fixtureProfileDelay:delay,centering:centered,...data});
  if(delay===500){
   await page.screenshot({path:path.join(out,'shell-empty.png')});
   await page.locator('.af-sidebar a[href="/dashboard/earnings"]').click();
   const generate=page.getByRole('button',{name:'Generate Coupon',exact:true});await generate.waitFor();await generate.click();
   await page.locator('[data-motion-asset="coupon-loading"]').waitFor();assert.equal(await page.locator('.ep-coupon-success-dialog').count(),0);
   await page.locator('.ep-coupon-success-dialog[open]').waitFor();assert.equal(await page.locator('[data-motion-asset="coupon-loading"]').count(),0);
   assert.equal((await page.evaluate(()=>window.fixtureRequests)).filter(r=>r.url==='registrations/coupons/generate/'&&r.method==='post').length,1);
   await page.reload();await page.locator('.af-header').waitFor();assert.ok(!page.url().includes('login'));await page.evaluate(()=>window.fixtureAuth.logout());await page.waitForURL('**/login');assert.equal(await page.locator('.af-sidebar').count(),0);
  }
  await context.close();
 }
 profileFailure=true;profileDelay=500;const failure=await setup();await failure.page.goto('https://loading.test/dashboard/store');await failure.page.getByRole('button',{name:'Try again',exact:true}).waitFor();assert.equal(await failure.page.locator('.af-header').count(),0);assert.ok(await failure.page.evaluate(()=>Boolean(localStorage.getItem('zaylope:session:v2'))));await failure.context.close();profileFailure=false;
 const {page,context}=await setup();await page.goto('https://loading.test/artwork');assert.equal(await page.locator('[data-motion-asset]').count(),26);
 for(const width of [360,390,768,1024,1440,1920]){await page.setViewportSize({width,height:900});const c=await page.locator('.zp-loading-feedback--page').evaluate(e=>{const r=e.getBoundingClientRect(),a=e.querySelector('.zp-motion-art').getBoundingClientRect(),t=e.lastElementChild.getBoundingClientRect();return{dx:Math.abs((a.left+a.right)/2-(r.left+r.right)/2),dy:Math.abs((a.top+t.bottom)/2-(r.top+r.bottom)/2),overflow:document.documentElement.scrollWidth>innerWidth};});assert.ok(c.dx<1&&c.dy<1);assert.equal(c.overflow,false);results.alignment.push({width,...c});}
 results.animations=await page.locator('.zp-motion-art [class^="zp-"]').evaluateAll(es=>es.map(e=>getComputedStyle(e).animationName));assert.ok(results.animations.filter(x=>x!=='none').length>=16);
 await page.screenshot({path:path.join(out,'all-assets.png'),fullPage:true});await page.emulateMedia({reducedMotion:'reduce'});assert.ok((await page.locator('.zp-motion-art [class^="zp-"]').evaluateAll(es=>es.map(e=>getComputedStyle(e).animationName))).every(x=>x==='none'));
 await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('https://loading.test/gallery');await page.locator('.zp-gallery-stage > .zp-gallery-frame .zp-art-img.is-loaded').waitFor();const before=await page.locator('.zp-gallery-stage').boundingBox();assert.ok(before.height>100);await page.locator('.zp-gallery-next').click();await page.locator('.zp-gallery-previous img').waitFor();assert.ok((await page.locator('.zp-gallery-previous img').getAttribute('src')).endsWith('ready.svg'));assert.equal((await page.locator('.zp-gallery-stage').boundingBox()).height,before.height);const previous=await page.locator('.zp-gallery-previous img').boundingBox();assert.ok(previous.width>0&&previous.height>0);await page.screenshot({path:path.join(out,'gallery-pending.png')});while(!slowImageRelease)await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));slowImageRelease();await page.locator('.zp-art-img.is-loaded[src$="slow.svg"]').waitFor();assert.equal((await page.locator('.zp-gallery-stage').boundingBox()).height,before.height);const transition=await page.locator('.zp-art-img.is-loaded').evaluate(e=>parseFloat(getComputedStyle(e).transitionDuration));assert.ok(transition>=.15&&transition<=.2);
 await context.close();assert.deepEqual(results.errors,[]);await fs.writeFile(path.join(out,'browser-results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify({timingScenarios:results.timings.length,widths:results.alignment.length,animatedAssets:results.animations.filter(x=>x!=='none').length,errors:results.errors,output:out}));
}finally{await browser?.close();await fs.rm(html,{force:true});await fs.rm(jsx,{force:true});if(path.dirname(dist)===path.resolve(os.tmpdir())&&path.basename(dist)===`zaylope-loading-${id}`)await fs.rm(dist,{recursive:true,force:true});}
