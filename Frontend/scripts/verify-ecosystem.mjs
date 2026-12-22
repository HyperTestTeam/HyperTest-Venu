import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'vite';
import react from '@vitejs/plugin-react';
const root=path.resolve(import.meta.dirname,'..'),out=path.join(root,'artifacts/ecosystem-visibility');
const {chromium}=await import(pathToFileURL(path.join(os.homedir(),'.agents/skills/gstack/node_modules/playwright/index.mjs')).href);
const id=`${process.pid}-${Date.now()}`,html=path.join(root,`.tmp-ecosystem-${id}.html`),jsx=path.join(root,`.tmp-ecosystem-${id}.jsx`),dist=path.join(os.tmpdir(),`zaylope-ecosystem-${id}`);
await fs.mkdir(out,{recursive:true});await fs.writeFile(html,`<html><body><div id="root"></div><script type="module" src="/${path.basename(jsx)}"></script></body></html>`);
await fs.writeFile(jsx,`
import React from 'react';import {createRoot} from 'react-dom/client';import {BrowserRouter} from 'react-router-dom';
import Ecosystem from './src/Pages/Dashboard/dashboard-home/ZayloPeEcosystem';import {authSession} from './src/auth/session';import API from './src/Services/api';
import './src/index.css';import './src/Pages/Dashboard/styles/affiliate-dashboard.css';import './src/Pages/Dashboard/styles/affiliate-dashboard-refinements.css';
API.defaults.adapter=async config=>({data:{id:42,email:'ecosystem@example.test',full_name:'Fixture Member',email_verified:true,mobile_number:'9876543210',membership_status:'ACTIVE',membership_id:'ZP-MEM-42',role:'ZP-Affiliate'},status:200,statusText:'OK',headers:{},config});
await authSession.signIn({token:'ecosystem-fixture',email:'ecosystem@example.test'});
createRoot(document.getElementById('root')).render(<BrowserRouter><><header className="af-header" style={{position:'fixed',top:0,left:0,right:0,height:64,zIndex:40}}>Dashboard fixture</header><main className="af-app" style={{maxWidth:1120,margin:'80px auto 0',padding:'0 16px'}}><Ecosystem/></main><div style={{height:900}}/><button data-floating-action aria-label="Back to top" style={{position:'fixed',right:16,bottom:16,width:44,height:44}}>↑</button></></BrowserRouter>);
`);
let browser;
try{
 await build({root,configFile:false,plugins:[react()],publicDir:false,logLevel:'error',define:{__DEV_SERVER__:'false'},build:{outDir:dist,rollupOptions:{input:html}}});
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(10000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname!=='ecosystem.test')return route.abort();const f=u.pathname.startsWith('/assets/')?path.join(dist,u.pathname):path.join(dist,path.basename(html));await route.fulfill({body:await fs.readFile(f),contentType:f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.svg')?'image/svg+xml':'text/html'});});
 await page.goto('https://ecosystem.test/dashboard');await page.locator('.zp-ecosystem.is-entered').waitFor();await page.evaluate(()=>document.fonts.ready);
 const capture=async prefix=>{for(const width of [1440,390]){await page.setViewportSize({width,height:1000});await page.locator('.zp-ecosystem-hub').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,`${prefix}-${width}.png`)});if(prefix==='after-spotlight'){const collisions=await page.evaluate(()=>{const a=document.querySelector('.zp-ecosystem-spotlight-instruction').getBoundingClientRect();return[...document.querySelectorAll('.zp-ecosystem-art,.zp-ecosystem-label')].filter(e=>{const b=e.getBoundingClientRect();return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;}).length;});assert.equal(collisions,0);}}};
 if(process.env.ECOSYSTEM_VISUAL_ONLY==='1'){await capture('after-spotlight');for(const width of [360,390,768,1440]){await page.setViewportSize({width,height:1000});const overlaps=await page.evaluate(()=>{const r=document.querySelector('.zp-ecosystem-spotlight-dismiss').getBoundingClientRect(),range=document.createRange();range.selectNodeContents(document.querySelector('.zp-ecosystem-subtitle'));return[...range.getClientRects()].some(t=>t.left<r.right&&t.right>r.left&&t.top<r.bottom&&t.bottom>r.top);});assert.equal(overlaps,false);}console.log('Spotlight visual and subtitle collision checks passed');}
 else if(process.env.ECOSYSTEM_BEFORE==='1'){await capture('before');await page.keyboard.press('Escape');await page.setViewportSize({width:1440,height:1000});await page.getByRole('button',{name:'Start ZayloPe guided exploration',exact:true}).click();await page.locator('.zp-ecosystem-card').waitFor();await page.screenshot({path:path.join(out,'before-card-1440.png')});console.log('Captured baseline');}
 else {
  await capture('after-spotlight');
  const mask=await page.evaluate(()=>{const a=document.querySelector('.zp-ecosystem').getBoundingClientRect(),b=document.querySelector('.zp-ecosystem-spotlight-mask').getBoundingClientRect();return{container:[a.width,a.height],mask:[b.width,b.height]};});assert.ok(Math.abs(mask.container[0]-mask.mask[0])<=2&&Math.abs(mask.container[1]-mask.mask[1])<=2);
  assert.equal(await page.locator('.zp-ecosystem-link[tabindex="-1"]').count(),6);await page.keyboard.press('Escape');await page.locator('.zp-ecosystem-hub-affordance').waitFor();
  const samples=[];
  const geometry=()=>page.evaluate(()=>{
   const rect=e=>{const r=e.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
   const card=document.querySelector('.zp-ecosystem-card'),active=document.querySelector('.zp-ecosystem-node.is-feature-active .zp-ecosystem-art');
   return{viewport:[innerWidth,innerHeight],scrollY,ecosystem:rect(document.querySelector('.zp-ecosystem')),workspace:rect(document.querySelector('.zp-ecosystem-workspace')),stage:rect(document.querySelector('.zp-ecosystem-stage')),header:rect(document.querySelector('.af-header')),hub:rect(document.querySelector('.zp-ecosystem-hub')),guide:rect(document.querySelector('.zp-ecosystem-bottom')),card:card?rect(card):null,active:active?rect(active):null,mode:card?.dataset.placement,paused:card?.dataset.viewportPaused,protected:[...document.querySelectorAll('.zp-ecosystem-hub,.zp-ecosystem-art,.zp-ecosystem-label,.zp-ecosystem-controls,[data-floating-action]')].map(rect),overflow:document.documentElement.scrollWidth>innerWidth};
  });
  const overlap=(a,b,gap=0)=>a.left<b.right+gap&&a.right>b.left-gap&&a.top<b.bottom+gap&&a.bottom>b.top-gap;
  const frame=async()=>{await page.evaluate(()=>{const r=document.querySelector('.zp-ecosystem-workspace').getBoundingClientRect();window.scrollTo({top:scrollY+r.bottom-innerHeight+12,behavior:'instant'});});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
  for(const [width,height] of [[1440,900],[1280,768],[1024,768],[768,900],[390,844],[360,640],[1440,640],[844,500]]){
   await page.setViewportSize({width,height});await frame();
   await page.getByRole('button',{name:'Start ZayloPe guided exploration',exact:true}).click();await page.mouse.move(0,0);
   const initial=await geometry();
   for(let i=0;i<6;i++){
    await page.locator('.zp-ecosystem-card[data-ready="true"]').waitFor();await page.getByRole('button',{name:'Pause',exact:true}).click();const m=await geometry();
    assert.equal(m.overflow,false);assert.equal(m.paused,'false',JSON.stringify({step:i,...m}));
    assert.ok(m.card.top>=m.header.bottom+7&&m.card.bottom<=height-7,JSON.stringify(m));assert.ok(m.active.top>=m.header.bottom+7&&m.active.bottom<=height-7,JSON.stringify(m));
    for(const p of m.protected)assert.equal(overlap(m.card,p,3),false,JSON.stringify({step:i,...m}));
    assert.ok(Math.abs(m.ecosystem.height-initial.ecosystem.height)<=1,JSON.stringify({initial,m}));assert.ok(Math.abs(m.scrollY-initial.scrollY)<=1);
    samples.push({width,height,step:i,...m});
    if(i===1&&[1440,1024,390,360].includes(width))await page.screenshot({path:path.join(out,`visible-card-${width}.png`)});
    await page.getByRole('button',{name:'Next',exact:true}).click();if(i<5)await page.getByRole('button',{name:'Resume',exact:true}).click();
   }
   await page.locator('.zp-ecosystem-completion').waitFor();await page.waitForFunction(()=>getComputedStyle(document.querySelector('.zp-ecosystem-completion')).opacity==='1');const done=await geometry();const panel=await page.locator('.zp-ecosystem-completion').boundingBox();assert.ok(panel.y>=done.guide.top-1&&panel.y+panel.height<=done.guide.bottom+1);assert.ok(Math.abs(done.ecosystem.height-initial.ecosystem.height)<=1);assert.ok(Math.abs(done.scrollY-initial.scrollY)<=1);await page.screenshot({path:path.join(out,`completion-${width}-${height}.png`)});await page.getByRole('button',{name:'Dismiss completion message'}).click();
  }
  await page.setViewportSize({width:1440,height:900});await frame();await page.getByRole('button',{name:'Start ZayloPe guided exploration',exact:true}).click();await page.mouse.move(0,0);const started=Date.now();await page.locator('.zp-ecosystem-completion').waitFor({timeout:30000});const duration=Date.now()-started;assert.ok(duration>=20000&&duration<=23500,`Tour duration ${duration}`);assert.equal(await page.locator('.zp-ecosystem-check').count(),6);await page.getByRole('button',{name:'Replay exploration'}).click();await page.getByRole('button',{name:'Pause',exact:true}).click();await page.getByRole('button',{name:'Resume',exact:true}).click();await page.getByRole('button',{name:'Stop',exact:true}).click();
  await page.getByRole('button',{name:'Start ZayloPe guided exploration',exact:true}).click();await page.mouse.move(0,0);await page.locator('.zp-ecosystem-card[data-ready="true"]').waitFor();await page.evaluate(()=>window.scrollBy({top:400,behavior:'instant'}));await page.locator('.zp-ecosystem-card[data-viewport-paused="true"]').waitFor();const pausedIndex=await page.locator('.zp-ecosystem-controls-label').textContent();await page.waitForTimeout(3200);assert.equal(await page.locator('.zp-ecosystem-controls-label').textContent(),pausedIndex);await frame();await page.locator('.zp-ecosystem-card[data-viewport-paused="false"]').waitFor();await page.getByRole('button',{name:'Stop',exact:true}).click();  await page.emulateMedia({reducedMotion:'reduce'});await page.getByRole('button',{name:'Start ZayloPe guided exploration',exact:true}).click();await page.getByRole('button',{name:'Stop',exact:true}).click();
  await page.evaluate(()=>{for(const key of Object.keys(localStorage))if(key.includes('ecosystem-guide'))localStorage.removeItem(key);});await page.reload();await page.locator('.zp-ecosystem.is-spotlight').waitFor();await page.getByRole('button',{name:'Start ZayloPe guided exploration',exact:true}).click();await page.locator('.zp-ecosystem-spotlight-mask').waitFor({state:'detached'});await page.locator('.zp-ecosystem-card[data-ready="true"]').waitFor();await page.getByRole('button',{name:'Stop',exact:true}).click();await page.locator('.zp-ecosystem-hub-affordance').waitFor();assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'browser-results.json'),JSON.stringify({mask,samples,duration,errors},null,2));console.log(JSON.stringify({viewports:6,collisionChecks:samples.length,duration,errors,output:out}));
 }
}finally{await browser?.close();await fs.rm(html,{force:true});await fs.rm(jsx,{force:true});if(path.dirname(dist)===path.resolve(os.tmpdir())&&path.basename(dist)===`zaylope-ecosystem-${id}`)await fs.rm(dist,{recursive:true,force:true});}
