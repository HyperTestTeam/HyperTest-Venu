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
import ProductCard from './src/Pages/Dashboard/product-catalog/components/ProductCard';
import CopyLinkNotice from './src/Pages/Dashboard/affiliate-links/CopyLinkNotice';
import useCopyLinkNotice from './src/Pages/Dashboard/affiliate-links/useCopyLinkNotice';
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
function CopyNoticeRoot({children}){const [toast,setToast]=React.useState(null);useCopyLinkNotice(setToast);return <>{children}<CopyLinkNotice toast={typeof toast==='object'?toast:null} onDismiss={()=>setToast(null)}/></>;}
window.fixtureCopy=[];window.fixtureShare=[];window.copyNoticeEvents=0;window.addEventListener('zaylope:link-copied',()=>window.copyNoticeEvents++);
const browserClipboard=navigator.clipboard;
window.copyTimeline=[];
window.readFixtureClipboard=()=>browserClipboard.readText();
const recordCopyStart=operation=>window.copyTimeline.push({operation,time:performance.now(),userActivation:navigator.userActivation?.isActive===true,secureContext:isSecureContext,documentHasFocus:document.hasFocus()});
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{recordCopyStart('clipboard.writeText');if(window.clipboardFailure)throw new DOMException('Clipboard write permission denied','NotAllowedError');await browserClipboard.writeText(text);window.fixtureCopy.push(text);},write:async items=>{recordCopyStart('clipboard.write');if(window.clipboardFailure)throw new DOMException('Clipboard write permission denied','NotAllowedError');await browserClipboard.write(items);window.fixtureCopy.push(await browserClipboard.readText());}}});
const browserExecCommand=document.execCommand.bind(document);
Object.defineProperty(document,'execCommand',{configurable:true,value:(command,...args)=>window.clipboardFailure?false:browserExecCommand(command,...args)});
const raw={id:42,product_id:'DETAILS-42',product_name:'Controlled product',category:'Fashion',sub_category:'Footwear',product_type:'Trending',selling_price:'0.01',mrp:'1000',commission_type:'percentage',commission_value:'19.36',status:true,in_stock:true,stock_quantity:10,affiliate_enabled:true,description:'Actual fixture description. '.repeat(45),quality_fabric_type:'Leather',sizes:'8',product_images:[{image:'/portrait.svg'},{image:'/landscape.svg'},{image:'/square.svg'}]};
const secondRaw={...raw,id:43,product_id:'DETAILS-43',product_name:'Second controlled product'};
window.fixtureRequests=[];
API.defaults.adapter=async config=>{window.fixtureRequests.push({url:config.url,method:config.method});window.copyTimeline.push({operation:'api',url:config.url,method:config.method,time:performance.now()});const response=await fetch('/fixture-api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:config.url,method:config.method,data:config.data})});if(!response.ok)throw Error('Controlled backend failure');return {data:await response.json(),status:200,statusText:'OK',headers:{},config};};
productAPI.defaults.adapter=async config=>({data:[raw,secondRaw],status:200,statusText:'OK',headers:{},config});
await authSession.signIn({token:'controlled-product-token',email:'details@example.test'});
affiliateLinkService.setAuthContext({userId:'details@example.test',isAuthenticated:true,authResolved:true,demoMode:false});
window.fixtureActivity=()=>savedAffiliateLinksStore.getState();
window.renderProduct=(patch={})=>{const p={...normalizeApiProduct({...raw,...patch}),...patch.normalized};root.render(<BrowserRouter><CopyNoticeRoot><ProductDetailsDialog key={JSON.stringify(patch)} product={p} authContext={{authResolved:true,isAuthenticated:!window.fixtureAnonymous,userId:'details@example.test'}} onClose={()=>{window.closedProduct=true;root.render(<BrowserRouter><CopyNoticeRoot><button id="reopen">Closed</button></CopyNoticeRoot></BrowserRouter>);}} onShare={async (product,link)=>{window.fixtureShare.push({product:product.id,url:link.url});await new Promise(r=>setTimeout(r,150));}}/></CopyNoticeRoot></BrowserRouter>);};
window.renderProductCard=()=>{const p=normalizeApiProduct(raw);root.render(<BrowserRouter><CopyNoticeRoot><ProductCard product={p} authContext={{authResolved:true,isAuthenticated:true,userId:'details@example.test'}}/></CopyNoticeRoot></BrowserRouter>);};
window.renderProductCards=()=>{const products=[raw,secondRaw].map(normalizeApiProduct);root.render(<BrowserRouter><CopyNoticeRoot><div className="zp-product-grid">{products.map(product=><ProductCard key={product.id} product={product} authContext={{authResolved:true,isAuthenticated:true,userId:'details@example.test'}}/>)}</div></CopyNoticeRoot></BrowserRouter>);};
window.renderProduct();
`);
let browser;
const browserChannel=process.env.BROWSER_CHANNEL||'chrome';
try {
 await build({root,configFile:false,plugins:[react()],publicDir:false,logLevel:'error',define:{__DEV_SERVER__:'false','import.meta.env.VITE_AFFILIATE_REFERRAL_ORIGIN':'"https://zaylope.in"'},build:{outDir:dist,rollupOptions:{input:html}}});
 browser=await chromium.launch({channel:browserChannel,headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});page.setDefaultTimeout(10000);
 await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:'https://details.test'});
 const cdp=await page.context().newCDPSession(page);
 const browserContextId=page.context()._browserContextId;
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const records=[];let creates=0,actionRequests=0,backendFailure=false,holdCreation=false,releaseCreation;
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
   }else if(q.url.startsWith('registrations/affiliate/links/') && q.url.endsWith('/actions/') && q.method==='post'){
   actionRequests++;data={success:true};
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
 const clipboardDiagnostics=await page.evaluate(async()=>{const permission=async name=>{try{return(await navigator.permissions.query({name})).state;}catch{return'unsupported';}};return{secureContext:isSecureContext,documentHasFocus:document.hasFocus(),activeElement:document.activeElement?.tagName||'',clipboardWriteText:typeof navigator.clipboard?.writeText==='function',clipboardWrite:typeof navigator.clipboard?.write==='function',clipboardItem:typeof ClipboardItem==='function',userActivation:'userActivation'in navigator,permissions:{read:await permission('clipboard-read'),write:await permission('clipboard-write')}};});
 assert.equal(clipboardDiagnostics.secureContext,true);
 assert.equal(clipboardDiagnostics.clipboardWriteText,true);
 assert.equal(clipboardDiagnostics.clipboardWrite,true);
 assert.equal(clipboardDiagnostics.clipboardItem,true);
 const measure=()=>page.evaluate(()=>{
  const dim=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:r.x,y:r.y,width:r.width,height:r.height,font:c.fontSize,padding:c.padding,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth};};
  const baseline=s=>{const e=document.querySelector(s);if(!e)return null;const marker=document.createElement('i');marker.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline';e.append(marker);const y=marker.getBoundingClientRect().top;marker.remove();return y;};
  const style=s=>{const e=document.querySelector(s);if(!e)return null;const c=getComputedStyle(e);return {font:c.fontSize,weight:c.fontWeight,lineHeight:c.lineHeight,gap:c.gap,radius:c.borderRadius,padding:[c.paddingTop,c.paddingRight,c.paddingBottom,c.paddingLeft],align:c.textAlign,background:c.backgroundColor,color:c.color,columns:c.gridTemplateColumns,numerals:c.fontVariantNumeric};};
  const description=document.querySelector('.zp-description-section');
  const specifications=document.querySelectorAll('.zp-specs-section');
  return {viewport:[innerWidth,innerHeight],modal:dim('.zp-product-dialog'),header:dim('.zp-dialog-header'),body:dim('.zp-dialog-body'),gallery:dim('.zp-gallery-stage'),control:dim('.zp-gallery-control'),controlFace:dim('.zp-gallery-control-face'),guide:dim('.zp-how-steps'),earnings:dim('.zp-earnings-card'),title:dim('.zp-details-title'),price:dim('.zp-product-prices > strong'),amount:dim('.zp-earnings-amount'),rate:dim('.zp-earnings-rate'),copy:dim('.zp-modal-copy-wrap .zp-copy-btn'),footer:dim('.zp-dialog-footer'),left:dim('.zp-details-left-col'),right:dim('.zp-details-right-col'),summary:dim('.zp-details-summary'),description:dim('.zp-description-section'),descriptionHeading:description?.querySelector('h4')?.textContent.trim()||'',descriptionClamped:description?.querySelector('.zp-details-description')?.classList.contains('is-clamped')||false,sharingControls:dim('.zp-details-share-controls'),how:dim('.zp-how-card'),specifications:dim('.zp-specs-section'),specificationsWide:Boolean(document.querySelector('.zp-details-wide-specifications')),specificationsCount:specifications.length,share:{heading:style('.zp-affiliate-col-heading'),description:style('.zp-affiliate-col-sub'),metrics:style('.zp-earnings-metrics'),amount:style('.zp-earnings-amount'),rate:style('.zp-earnings-rate'),financialBaselines:[baseline('.zp-earnings-amount'),baseline('.zp-earnings-rate')],columns:[...document.querySelectorAll('.zp-earnings-metric')].map(e=>({width:e.getBoundingClientRect().width,top:e.getBoundingClientRect().top})),sharingHeading:style('.zp-details-share-head h4'),actions:style('.zp-details-action-stack'),secondaryActions:style('.zp-details-secondary-actions'),workflow:style('.zp-how-card'),workflowLabel:style('.zp-how-label')},overflow:document.documentElement.scrollWidth>innerWidth,contentOverflow:[...document.querySelectorAll('.zp-dialog-body,.zp-dialog-footer')].some(e=>e.scrollWidth>e.clientWidth+1)};
 });
 const prefix=process.env.PRODUCT_CAPTURE_PREFIX || 'after';
 const results=[];
 for(const [width,height] of [[320,568],[360,800],[375,667],[390,844],[414,896],[768,1024],[1024,768],[1280,900],[1366,768],[1440,900],[1920,1080],[844,390]]){
  await page.setViewportSize({width,height});await ready();const m=await measure();results.push(m);
  assert.equal(m.overflow,false,JSON.stringify(m));assert.equal(m.contentOverflow,false,JSON.stringify(m));assert.ok(m.modal.width<=900.5);assert.ok(m.modal.height<=height*.9+1);assert.ok(m.control.width>=44 && m.control.height>=44);assert.ok(m.copy.height>=44);  assert.equal(Boolean(m.footer),false);assert.equal(await page.locator('.zp-modal-copy-wrap').count(),1);assert.equal(m.specificationsCount,1);assert.ok(m.sharingControls);assert.ok(m.how);
  if(width<768){assert.ok(m.sharingControls.y+m.sharingControls.height<=m.how.y+1,JSON.stringify(m));assert.ok(m.description&&m.description.y>=m.how.y+m.how.height-1,JSON.stringify(m));assert.ok(m.specifications&&m.specifications.y>=m.description.y+m.description.height-1,JSON.stringify(m));assert.equal(m.specificationsWide,true);}
  else{assert.ok(m.description&&m.description.y>=m.summary.y+m.summary.height-1,JSON.stringify(m));assert.equal(m.descriptionHeading,'Description');assert.ok(m.specifications.x>=m.right.x&&m.specifications.x+m.specifications.width<=m.right.x+m.right.width+1,JSON.stringify(m));assert.equal(m.specificationsWide,false);}
  if(prefix==='after' && process.env.PRODUCT_SHARE_CONTRACT !== '0'){
   assert.equal(m.share.amount.font,'28px');assert.equal(m.share.rate.font,'28px');assert.equal(m.share.amount.lineHeight,m.share.rate.lineHeight);assert.equal(m.share.rate.align,'left');assert.deepEqual(m.share.workflow.padding,['12px','0px','0px','0px']);assert.equal(m.share.workflowLabel.font,width<=375?'12px':'12.5px');assert.equal(m.share.actions.gap,'8px');assert.equal(m.share.secondaryActions.gap,'8px');
   if(width>375){assert.ok(Math.abs(m.share.financialBaselines[0]-m.share.financialBaselines[1])<=1,JSON.stringify(m));assert.ok(Math.abs(m.share.columns[0].width-m.share.columns[1].width)<=1,JSON.stringify(m));}
  }
  if([320,360,390,768,1440].includes(width))await page.screenshot({path:path.join(output,`${prefix}-${width}.png`)});
 }
 await page.setViewportSize({width:1440,height:900});
 const more=page.getByRole('button',{name:'Read more',exact:true});await more.waitFor();assert.equal(await page.locator('.zp-details-description').evaluate(e=>e.classList.contains('is-clamped')),true);await more.click();assert.equal(await page.getByRole('button',{name:'Read less',exact:true}).getAttribute('aria-expanded'),'true');await page.getByRole('button',{name:'Read less',exact:true}).click();
 await page.evaluate(()=>window.renderProduct({description:' \t\n '}));await ready();const emptyDescription=await measure();assert.equal(emptyDescription.description,null);assert.equal(emptyDescription.specificationsCount,1);assert.equal(emptyDescription.specificationsWide,true);assert.ok(emptyDescription.specifications.y>=Math.max(emptyDescription.left.y+emptyDescription.left.height,emptyDescription.right.y+emptyDescription.right.height)-1,JSON.stringify(emptyDescription));
 await page.evaluate(()=>window.renderProduct({description:'A short product description.'}));await ready();const shortDescription=await measure();assert.ok(shortDescription.description);assert.equal(shortDescription.descriptionHeading,'Description');assert.equal(shortDescription.specificationsWide,false);assert.ok(shortDescription.specifications.x>=shortDescription.right.x&&shortDescription.specifications.x+shortDescription.specifications.width<=shortDescription.right.x+shortDescription.right.width+1,JSON.stringify(shortDescription));
 await page.evaluate(()=>window.renderProduct({normalized:{attributes:{Warranty:'A detailed specification '.repeat(10)}}}));await ready();const longSpecification=await measure();assert.equal(longSpecification.specificationsWide,true);assert.equal(longSpecification.specificationsCount,1);
 await page.evaluate(()=>window.renderProduct({category:'',sub_category:'',product_type:'Regular Product',brand:'ZAYLO',quality_fabric_type:'',material:'',sizes:'',collection:'',specifications:null,attributes:null}));await ready();const noSpecifications=await measure();assert.equal(noSpecifications.specificationsCount,0);assert.equal(noSpecifications.specifications,null);
 for(let count=1;count<=8;count++){
  const attributes=Object.fromEntries(Array.from({length:count},(_,index)=>[`Attribute ${index+1}`,`Value ${index+1}`]));
  await page.evaluate(values=>window.renderProduct({category:'',sub_category:'',product_type:'Regular Product',brand:'ZAYLO',quality_fabric_type:'',material:'',sizes:'',description:'A short description.',normalized:{attributes:values}}),attributes);await ready();
  const grid=await page.evaluate(()=>{const list=document.querySelector('.zp-product-attributes');const fields=[...list.children].map(field=>{const r=field.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width};});return{count:Number(list.dataset.count),width:list.clientWidth,fields};});
  assert.equal(grid.count,count);
  if(count===1)assert.ok(Math.abs(grid.fields[0].width-grid.width)<=1,JSON.stringify(grid));
  if(count===2)assert.ok(Math.abs(grid.fields[0].width-grid.fields[1].width)<=1&&grid.fields[0].y===grid.fields[1].y,JSON.stringify(grid));
  if(count===3)assert.ok(Math.abs(grid.fields[0].width-grid.fields[1].width)<=1&&Math.abs(grid.fields[2].width-grid.width)<=1,JSON.stringify(grid));
  if(count===4)assert.ok(grid.fields.every(field=>Math.abs(field.width-grid.fields[0].width)<=1),JSON.stringify(grid));
  if(count===5||count===7)assert.ok(Math.abs(grid.fields.at(-1).width-grid.width)<=1,JSON.stringify(grid));
 }
 await page.evaluate(()=>window.renderProduct());
 await ready();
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
 const copy=page.locator('.zp-modal-copy-wrap .zp-copy-btn');holdCreation=true;await copy.click();await page.locator('[data-copy-state="preparing"]').waitFor();assert.equal((await copy.boundingBox()).height,44);await page.waitForFunction(()=>document.querySelector('.zp-copy-btn')?.textContent.includes('Preparing link'));assert.equal(creates,0);while(!releaseCreation)await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));holdCreation=false;releaseCreation();
 const successToast=page.locator('.af-copy-success-toast');
 await page.getByText('Link copied successfully',{exact:true}).waitFor();
 await page.getByText('Share your link to earn commission on eligible purchases.',{exact:true}).waitFor();
 const activityAction=successToast.getByRole('link',{name:'View My Activity'});
 await activityAction.waitFor();assert.equal(await activityAction.getAttribute('href'),'/dashboard/activity');assert.equal(actionRequests,1);
 assert.equal(await successToast.getAttribute('role'),'status');assert.equal(await successToast.getAttribute('aria-live'),'polite');assert.equal(await successToast.getAttribute('aria-atomic'),'true');
 const toastBox=await successToast.boundingBox();assert.ok(toastBox.width<=380);assert.ok(toastBox.x+toastBox.width<=1440);assert.ok(toastBox.y+toastBox.height<=900);
 await page.screenshot({path:path.join(output,`${prefix}-toast-modal-desktop.png`)});
 const successStyles=await copy.evaluate(e=>{const s=getComputedStyle(e),icon=getComputedStyle(e.querySelector('svg'));return{background:s.backgroundColor,color:s.color,iconColor:icon.color,height:e.getBoundingClientRect().height};});
 assert.deepEqual(successStyles,{background:'rgb(215, 243, 230)',color:'rgb(0, 108, 81)',iconColor:'rgb(0, 108, 81)',height:44});
 assert.equal(await successToast.evaluate(e=>document.querySelector('.zp-product-details-dialog')?.contains(e)),true,'Success toast is mounted inside the active native modal');
 const toastLayer=await successToast.evaluate(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return{rect:[r.x,r.y,r.width,r.height],hit:hit?.tagName,hitClass:hit?.className,containsHit:e.contains(hit)};});
 assert.equal(toastLayer.containsHit,true,`Toast is painted above the active modal: ${JSON.stringify(toastLayer)}`);
 const desktopToastOverlap=await page.evaluate(()=>{const toast=document.querySelector('.af-copy-success-toast').getBoundingClientRect(),share=document.querySelector('.zp-details-share-controls').getBoundingClientRect();return toast.left<share.right&&toast.right>share.left&&toast.top<share.bottom&&toast.bottom>share.top;});
 assert.equal(desktopToastOverlap,false,'Toast does not cover Product Details sharing controls');
 assert.equal(await page.evaluate(()=>window.copyNoticeEvents),1);
 await page.setViewportSize({width:375,height:812});await page.waitForTimeout(100);
 const mobileToast=await successToast.boundingBox();assert.ok(mobileToast.x>=12&&mobileToast.x+mobileToast.width<=375-12);assert.ok(mobileToast.y+mobileToast.height<=812-12);
 assert.ok(await successToast.evaluate(e=>getComputedStyle(e).getPropertyValue('--copy-success-toast-safe-area').trim()));
 const mobileToastOverlap=await page.evaluate(()=>{const toast=document.querySelector('.af-copy-success-toast').getBoundingClientRect(),share=document.querySelector('.zp-details-share-controls').getBoundingClientRect();return toast.left<share.right&&toast.right>share.left&&toast.top<share.bottom&&toast.bottom>share.top;});
 assert.equal(mobileToastOverlap,false,'Mobile toast does not cover Product Details sharing controls');
 await page.screenshot({path:path.join(output,`${prefix}-toast-modal-mobile.png`)});
 await page.setViewportSize({width:1440,height:900});await page.waitForTimeout(100);
 assert.equal((await copy.innerText()).trim(),'Link Copied');
 assert.equal(creates,1);
 assert.equal((await copy.boundingBox()).height,44);
 assert.equal(await page.evaluate(()=>window.readFixtureClipboard()),records[0].affiliate_url,'Actual Chromium clipboard contains the confirmed URL');
 const activationEvidence=await page.evaluate(()=>{const entries=window.copyTimeline;const clipboardIndex=entries.findIndex(entry=>entry.operation==='clipboard.write');const createIndex=entries.findIndex(entry=>entry.operation==='api'&&entry.method==='post'&&entry.url==='registrations/affiliate/links/');return{clipboard:entries[clipboardIndex],createRequest:entries[createIndex],clipboardIndex,createIndex};});
 assert.equal(activationEvidence.clipboard.userActivation,true,'clipboard operation starts during the click activation');
 assert.equal(activationEvidence.clipboard.documentHasFocus,true);
 assert.ok(activationEvidence.clipboardIndex<activationEvidence.createIndex,'clipboard write must start before the affiliate link POST');
 const actionRequestCountBeforeRepeat=await page.evaluate(()=>window.fixtureRequests.filter(request=>request.url.endsWith('/actions/')).length);
 await copy.click();await page.waitForFunction(()=>document.querySelector('.zp-modal-copy-wrap .zp-copy-btn')?.dataset.copyState==='copied');
 await page.waitForFunction(previous=>window.fixtureRequests.filter(request=>request.url.endsWith('/actions/')).length>previous,actionRequestCountBeforeRepeat);
 assert.equal(await page.evaluate(()=>window.copyNoticeEvents),2,'Repeated successful copies issue one notice each');
 assert.equal(creates,1);assert.equal((await page.evaluate(()=>window.fixtureActivity())).links.length,1);
 await page.waitForFunction(()=>document.querySelector('.zp-modal-copy-wrap .zp-copy-btn')?.dataset.copyState==='idle',null,{timeout:3000});
 await page.mouse.move(0,0);
 const resetStyles=await copy.evaluate(e=>{const s=getComputedStyle(e),icon=getComputedStyle(e.querySelector('svg'));return{background:s.backgroundColor,color:s.color,iconColor:icon.color,height:e.getBoundingClientRect().height};});
 assert.deepEqual(resetStyles,{background:'rgb(0, 131, 99)',color:'rgb(255, 255, 255)',iconColor:'rgb(255, 255, 255)',height:44});
 const actionCountBeforeDenied=actionRequests;
 await page.context().clearPermissions();
 await cdp.send('Browser.setPermission',{permission:{name:'clipboard-write'},setting:'denied',origin:'https://details.test',browserContextId});
 const deniedPermission=await page.evaluate(async()=>{try{return(await navigator.permissions.query({name:'clipboard-write'})).state;}catch{return'unsupported';}});
 await page.evaluate(()=>window.clipboardFailure=true);
 await copy.click();
 await page.getByRole('dialog',{name:'Copy link manually'}).waitFor();
 assert.equal(await page.evaluate(()=>window.copyNoticeEvents),2,'Failed copies do not emit success notifications');
 assert.equal(actionRequests,actionCountBeforeDenied,'permission-denied clipboard writes are never recorded as successful copies');
 await page.getByRole('button',{name:'Done'}).click();
 await cdp.send('Browser.setPermission',{permission:{name:'clipboard-write'},setting:'granted',origin:'https://details.test',browserContextId});
 await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:'https://details.test'});
 await page.evaluate(()=>window.clipboardFailure=false);
 assert.equal(creates,1);assert.equal(await page.locator('.zp-copy-manual-dialog[open]').count(),0);
 assert.equal(actionRequests,actionCountBeforeDenied,'failed copy attempts are never recorded as COPY actions');
 assert.equal((await copy.boundingBox()).height,44);
 await page.evaluate(()=>window.clipboardFailure=false);
 await cdp.send('Page.reload',{ignoreCache:true});await ready();await copy.click();assert.equal(creates,1,'Hard refresh must reuse the backend record');
 const share=page.locator('.zp-modal-share-btn');await share.click();await share.click({force:true});assert.equal((await page.evaluate(()=>window.fixtureShare)).length,1);
 const wa=page.locator('a.zp-modal-wa-btn');await wa.waitFor();assert.ok((await wa.getAttribute('href')).startsWith('https://wa.me/'));
 const copyId=page.locator('.zp-product-id-copy');await copyId.click();await page.waitForFunction(()=>window.fixtureCopy.at(-1)==='DETAILS-42');assert.equal((await page.evaluate(()=>window.fixtureCopy)).at(-1),'DETAILS-42');
 await page.evaluate(()=>window.clipboardFailure=true);await copyId.click();
 await page.getByText('Unable to copy Product ID. Select the displayed ID and copy manually.').waitFor();
 records.length=0;await page.reload();await ready();
 await page.evaluate(()=>{window.open=()=>null;});await page.locator('.zp-modal-wa-btn').click();await page.getByRole('link',{name:/Popup blocked/}).waitFor();assert.equal(creates,2);
 records.length=0;await page.reload();await ready();
 await page.evaluate(()=>{window.fixturePopup={opener:'original',closed:false,close(){this.closed=true;},location:{replace(url){window.fixturePopupUrl=url;}}};window.open=()=>window.fixturePopup;});await page.locator('.zp-modal-wa-btn').click();await page.waitForFunction(()=>window.fixturePopupUrl);assert.equal(await page.evaluate(()=>window.fixturePopup.opener),null);assert.equal(creates,3);
 records.length=0;backendFailure=true;await page.reload();await ready();await page.locator('.zp-modal-copy-wrap .zp-copy-btn').click();await page.locator('[data-copy-state="prepare-failed"]').waitFor();await page.getByText(/Unable to (prepare|connect|load)/).first().waitFor();assert.equal(creates,3);assert.deepEqual(await page.evaluate(()=>window.fixtureCopy),[]);backendFailure=false;
 await page.evaluate(()=>window.renderProduct({product_images:[]}));await page.locator('.zp-product-dialog[open]').waitFor();assert.equal(await page.locator('.zp-gallery-control').count(),0);
 await page.evaluate(()=>window.renderProduct({product_images:[{image:'/square.svg'}]}));await ready();assert.equal(await page.locator('.zp-gallery-prev,.zp-gallery-next').count(),0);
 await page.evaluate(()=>window.renderProduct({product_images:[{image:'/tiny.svg'}]}));await ready();await page.locator('.zp-gallery-stage .zp-art-img.is-loaded').waitFor();const tiny=await page.locator('.zp-gallery-stage .zp-art-img').boundingBox();assert.ok(tiny.width<=32 && tiny.height<=32);
 await page.evaluate(()=>window.renderProduct({product_images:[{image:'/broken.svg'}]}));await page.locator('.zp-gallery .zp-image-fallback').waitFor();assert.equal(await page.locator('.zp-gallery-control').count(),0);
 for(const patch of [{product_name:'Long product name '.repeat(20),selling_price:'999999999.99',mrp:'1999999999',normalized:{backendEarnings:999999999.99}},{selling_price:null,commission_value:null,category:'Jewellery',quality_fabric_type:'Gold plated'},{category:'Electronics',normalized:{attributes:{Weight:0,Power:'20 W'}}}]){await page.evaluate(p=>window.renderProduct(p),patch);await ready();for(const width of [320,768,1440]){await page.setViewportSize({width,height:900});const m=await measure();assert.equal(m.contentOverflow,false,JSON.stringify(m));}}
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('zaylope:link-copied',{detail:{id:'modal-close-toast'}})));await successToast.waitFor();await page.keyboard.press('Escape');await page.locator('#reopen').waitFor();assert.ok(page.url().endsWith('?category=fashion&page=3'));
 assert.equal(await successToast.evaluate(e=>document.body.contains(e)&&!e.closest('dialog[open]')),true,'Global toast returns to the page after the Product Details modal closes');
 await page.locator('.af-copy-success-close').click();await successToast.waitFor({state:'detached'});
 await page.evaluate(()=>window.renderProductCard());await page.locator('.zp-product-card').waitFor();
 for(const [width,height] of [[320,568],[390,844],[768,1024],[1440,900]]){
  await page.setViewportSize({width,height});const card=page.locator('.zp-product-card');const before=await card.boundingBox();const copyButton=card.locator('.zp-copy-btn');assert.equal((await copyButton.boundingBox()).height,44);
  if(width===1440){await copyButton.click();await page.getByText('Link Copied',{exact:true}).waitFor();const copied=await card.boundingBox();assert.deepEqual([copied.width,copied.height],[before.width,before.height]);assert.equal((await copyButton.boundingBox()).height,44);await page.locator('.af-copy-success-toast').waitFor();await page.locator('.af-copy-success-close').click();await page.locator('.af-copy-success-toast').waitFor({state:'detached'});}
  assert.ok(before.width<=width);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
 await page.evaluate(()=>window.renderProductCards());await page.locator('.zp-product-card').nth(1).waitFor();
 assert.deepEqual(await page.locator('.zp-product-card .zp-copy-btn').evaluateAll(buttons=>buttons.map(button=>({state:button.dataset.copyState,disabled:button.disabled,label:button.getAttribute('aria-label')}))),[{state:'idle',disabled:false,label:'Copy affiliate link for Controlled product'},{state:'idle',disabled:false,label:'Copy affiliate link for Second controlled product'}]);
 const productCards=page.locator('.zp-product-card'),firstCard=productCards.nth(0),secondCard=productCards.nth(1);
 const firstProductCopy=firstCard.locator('.zp-copy-btn'),secondProductCopy=secondCard.locator('.zp-copy-btn');
 const actionsBeforeMultiple=actionRequests,createsBeforeMultiple=creates;
 await firstProductCopy.click();await firstCard.getByText('Link Copied',{exact:true}).waitFor();
 assert.equal(await secondProductCopy.getAttribute('data-copy-state'),'idle','Copy state is isolated per product');
 assert.equal(await page.evaluate(()=>window.readFixtureClipboard()),records.find(link=>link.product_id==='DETAILS-42')?.affiliate_url);
 await secondProductCopy.click();
 await page.waitForFunction(()=>['copied','prepare-failed','unavailable'].includes(document.querySelectorAll('.zp-product-card')[1]?.querySelector('.zp-copy-btn')?.dataset.copyState));
 assert.equal(await secondProductCopy.getAttribute('data-copy-state'),'copied',JSON.stringify({button:await secondProductCopy.innerText(),requests:await page.evaluate(()=>window.fixtureRequests),records,errors}));
 assert.equal(await firstProductCopy.getAttribute('data-copy-state'),'copied','Copying another product preserves the first product state');
 assert.equal(await page.evaluate(()=>window.readFixtureClipboard()),records.find(link=>link.product_id==='DETAILS-43')?.affiliate_url);
 assert.equal(records.filter(link=>link.product_id==='DETAILS-42').length,1,'First product has no duplicate affiliate record');
 assert.equal(records.filter(link=>link.product_id==='DETAILS-43').length,1,'Second product has one affiliate record');
 assert.ok(creates<=createsBeforeMultiple+2,'Copying two products creates at most one record per product');
 assert.equal(actionRequests,actionsBeforeMultiple+2,'Both successful product copies are recorded');
 const activityProducts=await page.evaluate(()=>window.fixtureActivity().links.map(link=>String(link.productId??link.product_id??'')));
 assert.ok(activityProducts.includes('DETAILS-42')&&activityProducts.includes('DETAILS-43'),'Both successful copies persist in My Activity');
 assert.deepEqual(errors,[]);
 await fs.writeFile(path.join(output,`${prefix}-measurements.json`),JSON.stringify(results,null,2));
 console.log(JSON.stringify({browserChannel,screens:results.length,errors,output,clipboardDiagnostics,clipboardPermissionStateAfterDevToolsDeny:deniedPermission,checks:'activation timing, actual clipboard URL, DevTools permission-denial fallback, activity persistence, per-product copy, gallery, fullscreen Escape, ID clipboard, missing/single image, large/missing money, long name, zero specs, close/query preservation'}));
} finally {await browser?.close();await fs.rm(html,{force:true});await fs.rm(jsx,{force:true});if(path.dirname(dist)===path.resolve(os.tmpdir())&&path.basename(dist)===`zaylope-product-${id}`)await fs.rm(dist,{recursive:true,force:true});}
