// Uses an existing Playwright installation; no project dependency is required.
const { chromium } = await import(process.argv[2] || 'playwright');
import { spawn } from 'node:child_process';
import { mkdir,writeFile } from 'node:fs/promises';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5188'],{stdio:'pipe'});
await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{if(d.toString().includes('Local:'))resolve()});server.on('error',reject)});
const browser=await chromium.launch({headless:true,channel:'chrome'});
await mkdir('docs/brand-verification',{recursive:true});
const results=[];
try {
 const page=await browser.newPage();
 for(const route of ['/','/about','/membership','/how-it-works','/login','/register','/dashboard-preview']){
  await page.goto('http://127.0.0.1:5188'+route,{waitUntil:'networkidle'});
  await page.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>{i.loading='eager';return i.decode().catch(()=>{})})));
  for(const width of [320,375,390,768,1024,1440,1920]){
   await page.setViewportSize({width,height:900});
   await page.waitForTimeout(100);
   await page.locator('.zp-brand-logo img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode().catch(()=>{}))));
   const checks=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,logos:[...document.querySelectorAll('.zp-brand-logo')].map(el=>{const i=el.querySelector('img'),r=i.getBoundingClientRect(),c=getComputedStyle(el);return {width:Math.round(r.width),height:Math.round(r.height),visible:r.width>0&&r.height>0&&c.visibility!=='hidden',loaded:i.complete&&i.naturalWidth>0,ratioOK:!r.width||Math.abs(parseFloat(getComputedStyle(i).width)/parseFloat(getComputedStyle(i).height)-i.naturalWidth/i.naturalHeight)<.03,accessible:i.getAttribute('alt')===''||el.closest('[aria-hidden="true"]')!==null||!!(el.getAttribute('aria-label')||i.alt||el.closest('h3'))}}),brokenImages:[...document.images].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.getAttribute('src'))}));
   results.push({route,width,...checks});
   if((route==='/'||route==='/dashboard-preview'||route==='/login')&&(width===320||width===1440))await page.screenshot({path:`docs/brand-verification/${route.replaceAll('/','')||'home'}-${width}.png`});
  }
 }
 await page.setViewportSize({width:375,height:900});
 await page.goto('http://127.0.0.1:5188/dashboard-preview',{waitUntil:'networkidle'});
 await page.getByRole('button',{name:'Open navigation',exact:true}).click();
 const drawer=await page.locator('.af-drawer .zp-brand-logo img').isVisible();
 await page.screenshot({path:'docs/brand-verification/mobile-drawer.png'});
 await page.goto('http://127.0.0.1:5188/',{waitUntil:'networkidle'});
 const toggle=page.locator('.menu-toggle');
 await toggle.click();
 const mobileNavOpen=await toggle.getAttribute('aria-expanded');
 await page.locator('.navbar .zp-brand-logo').click();
 const mobileNavClosed=await toggle.getAttribute('aria-expanded');
 const assets=await page.evaluate(async()=>{const files=['/favicon.svg','/favicon-32x32.png','/apple-touch-icon.png','/app-icon-192.png','/app-icon-512.png','/site.webmanifest'];return Promise.all(files.map(async url=>({url,status:(await fetch(url)).status}))) });
 // Render the actual SVG paths at export resolution, with alpha and antialiasing.
 for(const [src,w,h,name] of [['zaylope-logo.svg',2824,748,'zaylope-logo.png'],['zaylope-icon.svg',752,748,'zaylope-icon.png'],...[[32,'favicon-32x32.png'],[180,'apple-touch-icon.png'],[192,'app-icon-192.png'],[512,'app-icon-512.png']].map(([s,n])=>['zaylope-icon.svg',s,s,n])]){
 const png=await page.evaluate(async({src,w,h})=>{const i=new Image();i.src='/src/assets/brand/'+src;await i.decode();const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');const padding=w===h?w*.05:0;const scale=Math.min((w-padding*2)/i.naturalWidth,(h-padding*2)/i.naturalHeight);const iw=i.naturalWidth*scale,ih=i.naturalHeight*scale;ctx.drawImage(i,(w-iw)/2,(h-ih)/2,iw,ih);return c.toDataURL('image/png').split(',')[1]}, {src,w,h});
 await writeFile('src/assets/brand/'+name,Buffer.from(png,'base64'));if(w===h)await writeFile('public/'+name,Buffer.from(png,'base64'));
 }
 await writeFile('docs/brand-verification/results.json',JSON.stringify({results,mobileDrawerLogoVisible:drawer,mobileNavOpen,mobileNavClosed,assets},null,2));
 console.log(JSON.stringify({checks:results.length,overflow:results.filter(r=>r.overflow).map(r=>[r.route,r.width]),logoFailures:results.filter(r=>r.logos.some(l=>!l.loaded||!l.ratioOK)),brokenImagePages:results.filter(r=>r.brokenImages.length).map(r=>[r.route,r.width,[...new Set(r.brokenImages)]]),drawer,mobileNavOpen,mobileNavClosed,assets}));
}finally{await browser.close();server.kill()}

