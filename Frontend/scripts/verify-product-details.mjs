import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const root=path.resolve(import.meta.dirname,'..');
const {chromium}=await import(pathToFileURL(path.join(os.homedir(),'.agents/skills/gstack/node_modules/playwright/index.mjs')).href);
const id=`${process.pid}-${Date.now()}`, html=path.join(root,`.tmp-product-${id}.html`), jsx=path.join(root,`.tmp-product-${id}.jsx`);
const dist=path.join(os.tmpdir(),`zaylope-product-${id}`), output=path.join(root,process.env.PRODUCT_OUTPUT || 'artifacts/product-details');
await fs.mkdir(output,{recursive:true});
await fs.writeFile(html,`<html><body><div id="root"></div><script type="module" src="/${path.basename(jsx)}"></script></body></html>`);
await fs.writeFile(jsx,`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import ProductDetailsDialog from './src/Pages/Dashboard/product-catalog/components/ProductDetailsDialog';
import {normalizeApiProduct} from './src/Pages/Dashboard/services/productCatalogService';
import API from './src/Services/api';
import productAPI from './src/Services/productAPI';
import {authSession} from './src/auth/session';
import {savedAffiliateLinksStore} from './src/Pages/Dashboard/services/savedAffiliateLinksStore';
import {affiliateLinkService} from './src/Pages/Dashboard/services/affiliateLinkService';
import './src/index.css';
import './src/Pages/Dashboard/styles/affiliate-dashboard.css';
import './src/Pages/Dashboard/styles/affiliate-dashboard-refinements.css';
import './src/Pages/Dashboard/navigation/sidebar.css';
const root=createRoot(document.getElementById('root'));
window.fixtureCopy=[];window.fixtureShare=[];
const browserClipboard=navigator.clipboard;
window.readFixtureClipboard=()=>browserClipboard.readText();
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{if(window.clipboardFailure)throw Error('Denied');await browserClipboard.writeText(text);window.fixtureCopy.push(text);}}});
const raw={id:42,product_id:'DETAILS-42',product_name:'Controlled product',category:'Fashion',sub_category:'Footwear',selling_price:'0.01',mrp:'1000',commission_type:'percentage',commission_value:'19.36',status:true,in_stock:true,stock_quantity:10,affiliate_enabled:true,description:'Actual fixture description. '.repeat(45),quality_fabric_type:'Leather',sizes:'8',product_images:[{image:'/portrait.svg'},{image:'/landscape.svg'},{image:'/square.svg'}]};
window.fixtureRequests=[];
API.defaults.adapter=async config=>{window.fixtureRequests.push({url:config.url,method:config.method});const response=await fetch('/fixture-api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:config.url,method:config.method,data:config.data})});if(!response.ok)throw Error('Controlled backend failure');return {data:await response.json(),status:200,statusText:'OK',headers:{},config};};
productAPI.defaults.adapter=async config=>({data:[raw],status:200,statusText:'OK',headers:{},config});
await authSession.signIn({token:'controlled-product-token',email:'details@example.test'});
affiliateLinkService.setAuthContext({userId:'details@example.test',isAuthenticated:true,authResolved:true,demoMode:false});
window.fixtureActivity=()=>savedAffiliateLinksStore.getState();
window.renderProduct=(patch={})=>{const p={...normalizeApiProduct({...raw,...patch}),...patch.normalized};root.render(<BrowserRouter><ProductDetailsDialog key={JSON.stringify(patch)} product={p} authContext={{authResolved:true,isAuthenticated:!window.fixtureAnonymous,userId:'details@example.test'}} onClose={()=>{window.closedProduct=true;root.render(<button id="reopen">Closed</button>);}} onShare={async (product,link)=>{window.fixtureShare.push({product:product.id,url:link.url});await new Promise(r=>setTimeout(r,150));}}/></BrowserRouter>);};
window.renderProduct();
`);
let browser;
try {
 await build({root,configFile:false,plugins:[react()],publicDir:false,logLevel:'error',define:{__DEV_SERVER__:'false','import.meta.env.VITE_AFFILIATE_REFERRAL_ORIGIN':'"https://zaylope.in"'},build:{outDir:dist,rollupOptions:{input:html}}});
 browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});page.setDefaultTimeout(10000);
 await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:'https://details.test'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const records=[];let creates=0,backendFailure=false,holdCreation=false,releaseCreation;
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.pathname.endsWith('/broken.svg'))return route.fulfill({status:404,body:''});
  if(u.pathname==='/fixture-api'){
   const q=route.request().postDataJSON();let data={};
   if(q.url.includes('my-account'))data={id:42,email:'details@example.test',membership_id:'ZP-MEM-42',membership_status:'ACTIVE'};
   else if(q.url==='registrations/affiliate/links/' && q.method==='post'){
    if(backendFailure)return route.fulfill({status:503,body:'Offline'});
    if(holdCreation)await new Promise(resolve=>{releaseCreation=resolve;});
    creates++;const p=JSON.parse(q.data);const link={id:creates,product_id:p.productId,variant_id:p.variantId||'',unique_id:p.uniqueId,affiliate_url:p.affiliateUrl,membership_id:'ZP-MEM-42',created_at:'2026-12-19T10:00:00Z'};records.push(link);data={success:true,created:true,link};
   }else if(q.url==='registrations/affiliate/links/')data={success:true,links:records};
   return route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
  }
  if(u.pathname.endsWith('.svg')){const [w,h]=u.pathname.includes('tiny')?[32,32]:u.pathname.includes('portrait')?[180,300]:u.pathname.includes('landscape')?[600,180]:[200,200];return route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#dbe9e0"/><text x="10" y="30">Controlled ${w} × ${h}</text></svg>`});}
  if(u.hostname!=='details.test')return route.abort();
  const file=u.pathname.startsWith('/assets/')?path.join(dist,u.pathname):path.join(dist,path.basename(html));
  try{await route.fulfill({body:await fs.readFile(file),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});}catch{await route.fulfill({status:404,body:''});}
 });
 await page.goto('https://details.test/dashboard/store?category=fashion&page=3');
 const ready=async()=>{await page.locator('.zp-product-dialog[open]').waitFor();await page.locator('.zp-gallery-stage .zp-art-img').first().waitFor();await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});};
 await ready();
 const measure=()=>page.evaluate(()=>{
  const dim=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:r.x,y:r.y,width:r.width,height:r.height,font:c.fontSize,padding:c.padding,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth};};
  const baseline=s=>{const e=document.querySelector(s);if(!e)return null;const marker=document.createElement('i');marker.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline';e.append(marker);const y=marker.getBoundingClientRect().top;marker.remove();return y;};
  const style=s=>{const e=document.querySelector(s);if(!e)return null;const c=getComputedStyle(e);return {font:c.fontSize,weight:c.fontWeight,lineHeight:c.lineHeight,gap:c.gap,radius:c.borderRadius,padding:c.padding,align:c.textAlign,background:c.backgroundColor,color:c.color,columns:c.gridTemplateColumns,numerals:c.fontVariantNumeric};};
  return {viewport:[innerWidth,innerHeight],modal:dim('.zp-product-dialog'),header:dim('.zp-dialog-header'),body:dim('.zp-dialog-body'),gallery:dim('.zp-gallery-stage'),control:dim('.zp-gallery-control'),controlFace:dim('.zp-gallery-control-face'),guide:dim('.zp-how-steps'),earnings:dim('.zp-earnings-card'),title:dim('.zp-details-title'),price:dim('.zp-product-prices > strong'),amount:dim('.zp-earnings-amount'),rate:dim('.zp-earnings-rate'),copy:dim('.zp-modal-copy-wrap button'),footer:dim('.zp-dialog-footer'),share:{heading:style('.zp-affiliate-col-heading'),description:style('.zp-affiliate-col-sub'),metrics:style('.zp-earnings-metrics'),amount:style('.zp-earnings-amount'),rate:style('.zp-earnings-rate'),financialBaselines:[baseline('.zp-earnings-amount'),baseline('.zp-earnings-rate')],columns:[...document.querySelectorAll('.zp-earnings-metric')].map(e=>({width:e.getBoundingClientRect().width,top:e.getBoundingClientRect().top})),sharingHeading:style('.zp-details-share-head h4'),actions:style('.zp-details-action-stack'),secondaryActions:style('.zp-details-secondary-actions'),workflow:style('.zp-how-card'),workflowLabel:style('.zp-how-label')},overflow:document.documentElement.scrollWidth>innerWidth,contentOverflow:[...document.querySelectorAll('.zp-dialog-body,.zp-dialog-footer')].some(e=>e.scrollWidth>e.clientWidth+1)};
 });
 const prefix=process.env.PRODUCT_CAPTURE_PREFIX || 'after';
 const results=[];
 for(const [width,height] of [[320,568],[375,667],[390,844],[414,896],[768,1024],[1024,768],[1280,900],[1366,768],[1440,900],[1920,1080],[844,390]]){
  await page.setViewportSize({width,height});await ready();const m=await measure();results.push(m);
  assert.equal(m.overflow,false,JSON.stringify(m));assert.equal(m.contentOverflow,false,JSON.stringify(m));assert.ok(m.modal.width<=900.5);assert.ok(m.modal.height<=height*.9+1);assert.ok(m.control.width>=44 && m.control.height>=44);assert.ok(m.copy.height>=44);assert.equal(Boolean(m.footer),width<768);assert.equal(await page.locator('.zp-modal-copy-wrap').count(),1);
  if(prefix==='after' && process.env.PRODUCT_SHARE_CONTRACT !== '0'){
   assert.equal(m.share.amount.font,'28px');assert.equal(m.share.rate.font,'28px');assert.equal(m.share.amount.lineHeight,m.share.rate.lineHeight);assert.equal(m.share.rate.align,'left');assert.equal(m.share.workflow.padding,'12px');assert.equal(m.share.workflowLabel.font,'12px');assert.equal(m.share.actions.gap,'8px');assert.equal(m.share.secondaryActions.gap,'8px');
   if(width>375){assert.ok(Math.abs(m.share.financialBaselines[0]-m.share.financialBaselines[1])<=1,JSON.stringify(m));assert.ok(Math.abs(m.share.columns[0].width-m.share.columns[1].width)<=1,JSON.stringify(m));}
  }
  if([320,390,768,1440].includes(width))await page.screenshot({path:path.join(output,`${prefix}-${width}.png`)});
 }
 await page.setViewportSize({width:1440,height:900});
 await page.evaluate(()=>{window.fixtureAnonymous=true;window.renderProduct();});await ready();await page.screenshot({path:path.join(output,'after-comparison-1440.png')});await page.evaluate(()=>{window.fixtureAnonymous=false;window.renderProduct();});await ready();
 // Layout equivalent of desktop zoom: browser zoom reduces the CSS viewport.
 // This does not claim to exercise the native browser toolbar zoom setting.
 for(const zoom of [1,1.25,1.5,2]){await page.setViewportSize({width:Math.floor(1440/zoom),height:Math.floor(900/zoom)});await ready();const m=await measure();assert.ok(m.modal.width<=m.viewport[0]);assert.ok(m.modal.height<=m.viewport[1]*.9+1);assert.equal(m.contentOverflow,false);results.push({zoom,mode:'equivalent CSS viewport, not native toolbar zoom',...m});}await page.setViewportSize({width:1440,height:900});await ready();
 await fs.writeFile(path.join(output,`${prefix}-measurements.json`),JSON.stringify(results,null,2));
 const nav=page.locator('.zp-gallery-next');await nav.click();
 await page.locator('.af-close').focus();await page.keyboard.press('Shift+Tab');assert.ok(await page.locator('.zp-product-id-copy').evaluate(e=>e===document.activeElement));await page.keyboard.press('Tab');assert.ok(await page.locator('.af-close').evaluate(e=>e===document.activeElement));
 const imageChecks=[];
 for(let i=0;i<3;i++){
  await page.locator('.zp-gallery-stage .zp-art-img.is-loaded').waitFor();
  imageChecks.push(await page.locator('.zp-gallery-stage .zp-art-img').evaluate(e=>{const r=e.getBoundingClientRect(),s=e.closest('.zp-gallery-stage').getBoundingClientRect();return {src:e.src,natural:[e.naturalWidth,e.naturalHeight],rendered:[r.width,r.height],stage:[s.width,s.height]};}));
  await nav.click();
 }
 for(const m of imageChecks){assert.ok(Math.abs(m.rendered[0]/m.rendered[1]-m.natural[0]/m.natural[1])<.02);assert.ok(m.rendered[0]<=m.natural[0]+1 && m.rendered[1]<=m.natural[1]+1);assert.equal(m.stage[1],imageChecks[0].stage[1]);}
 await page.locator('.zp-thumb-btn').first().click();
 await fs.writeFile(path.join(output,'image-ratios.json'),JSON.stringify(imageChecks,null,2));
 await page.locator('.zp-gallery-zoom').click();
 assert.equal(await page.locator('dialog[open]').count(),2);await page.keyboard.press('ArrowRight');await page.keyboard.press('Escape');assert.equal(await page.locator('dialog[open]').count(),1);assert.ok(await page.locator('.zp-gallery-zoom').evaluate(e=>e===document.activeElement));
 assert.equal(creates,0,'Opening and browsing must not create links');
 const copy=page.locator('.zp-modal-copy-wrap button');holdCreation=true;await copy.click();await page.locator('[data-copy-state="preparing"]').waitFor();assert.equal((await copy.boundingBox()).height,44);await page.waitForFunction(()=>document.querySelector('.zp-copy-btn')?.textContent.includes('Preparing link'));assert.equal(creates,0);while(!releaseCreation)await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));holdCreation=false;releaseCreation();
 try{await page.getByText('Link copied successfully!',{exact:true}).waitFor();}catch(e){console.log(await page.evaluate(()=>({text:document.body.innerText,requests:window.fixtureRequests})));throw e;}assert.equal(creates,1);
 assert.equal((await copy.boundingBox()).height,44);
 assert.equal(await page.evaluate(()=>window.readFixtureClipboard()),records[0].affiliate_url,'Actual Chromium clipboard contains the confirmed URL');
 await copy.click();assert.equal(creates,1);assert.equal((await page.evaluate(()=>window.fixtureActivity())).links.length,1);
 await page.evaluate(()=>window.clipboardFailure=true);await copy.click();await page.locator('.zp-manual-copy input').waitFor();assert.equal(creates,1);assert.ok((await page.locator('.zp-manual-copy input').inputValue()).includes('DETAILS-42'));
 assert.equal((await copy.boundingBox()).height,44);
 await page.evaluate(()=>window.clipboardFailure=false);
 await page.reload();await ready();await copy.click();assert.equal(creates,1,'Refresh must reuse backend record');
 const share=page.locator('.zp-modal-share-btn');await share.click();await share.click({force:true});assert.equal((await page.evaluate(()=>window.fixtureShare)).length,1);
 const wa=page.locator('a.zp-modal-wa-btn');await wa.waitFor();assert.ok((await wa.getAttribute('href')).startsWith('https://wa.me/'));
 const copyId=page.locator('.zp-product-id-copy');await copyId.click();await page.waitForFunction(()=>window.fixtureCopy.at(-1)==='DETAILS-42');assert.equal((await page.evaluate(()=>window.fixtureCopy)).at(-1),'DETAILS-42');
 await page.evaluate(()=>window.clipboardFailure=true);await copyId.click();
 await page.getByText('Unable to copy Product ID. Select the displayed ID and copy manually.').waitFor();
 records.length=0;await page.reload();await ready();
 await page.evaluate(()=>{window.open=()=>null;});await page.locator('.zp-modal-wa-btn').click();await page.getByRole('link',{name:/Popup blocked/}).waitFor();assert.equal(creates,2);
 records.length=0;await page.reload();await ready();
 await page.evaluate(()=>{window.fixturePopup={opener:'original',closed:false,close(){this.closed=true;},location:{replace(url){window.fixturePopupUrl=url;}}};window.open=()=>window.fixturePopup;});await page.locator('.zp-modal-wa-btn').click();await page.waitForFunction(()=>window.fixturePopupUrl);assert.equal(await page.evaluate(()=>window.fixturePopup.opener),null);assert.equal(creates,3);
 records.length=0;backendFailure=true;await page.reload();await ready();await page.locator('.zp-modal-copy-wrap button').click();await page.locator('[data-copy-state="prepare-failed"]').waitFor();await page.getByText(/Unable to (prepare|connect|load)/).first().waitFor();assert.equal(creates,3);assert.deepEqual(await page.evaluate(()=>window.fixtureCopy),[]);backendFailure=false;
 await page.evaluate(()=>window.renderProduct({product_images:[]}));await page.locator('.zp-product-dialog[open]').waitFor();assert.equal(await page.locator('.zp-gallery-control').count(),0);
 await page.evaluate(()=>window.renderProduct({product_images:[{image:'/square.svg'}]}));await ready();assert.equal(await page.locator('.zp-gallery-prev,.zp-gallery-next').count(),0);
 await page.evaluate(()=>window.renderProduct({product_images:[{image:'/tiny.svg'}]}));await ready();await page.locator('.zp-gallery-stage .zp-art-img.is-loaded').waitFor();const tiny=await page.locator('.zp-gallery-stage .zp-art-img').boundingBox();assert.ok(tiny.width<=32 && tiny.height<=32);
 await page.evaluate(()=>window.renderProduct({product_images:[{image:'/broken.svg'}]}));await page.locator('.zp-gallery .zp-image-fallback').waitFor();assert.equal(await page.locator('.zp-gallery-control').count(),0);
 for(const patch of [{product_name:'Long product name '.repeat(20),selling_price:'999999999.99',mrp:'1999999999',normalized:{backendEarnings:999999999.99}},{selling_price:null,commission_value:null,category:'Jewellery',quality_fabric_type:'Gold plated'},{category:'Electronics',normalized:{attributes:{Weight:0,Power:'20 W'}}}]){await page.evaluate(p=>window.renderProduct(p),patch);await ready();for(const width of [320,768,1440]){await page.setViewportSize({width,height:900});const m=await measure();assert.equal(m.contentOverflow,false,JSON.stringify(m));}}
 await page.keyboard.press('Escape');await page.locator('#reopen').waitFor();assert.ok(page.url().endsWith('?category=fashion&page=3'));
 assert.deepEqual(errors,[]);
 await fs.writeFile(path.join(output,`${prefix}-measurements.json`),JSON.stringify(results,null,2));
 console.log(JSON.stringify({screens:results.length,errors,output,checks:'gallery, fullscreen Escape, ID clipboard, missing/single image, large/missing money, long name, zero specs, close/query preservation'}));
} finally {await browser?.close();await fs.rm(html,{force:true});await fs.rm(jsx,{force:true});if(path.dirname(dist)===path.resolve(os.tmpdir())&&path.basename(dist)===`zaylope-product-${id}`)await fs.rm(dist,{recursive:true,force:true});}
