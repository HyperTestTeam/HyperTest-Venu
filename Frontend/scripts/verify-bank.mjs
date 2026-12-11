const {chromium}=await import(process.argv[2]);
import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5194'],{stdio:'pipe'});
await new Promise(r=>server.stdout.on('data',d=>{if(d.toString().includes('Local:'))r()}));
const browser=await chromium.launch({channel:'chrome',headless:true});
const report={apiIntegration:'Unavailable: no bank view or route exists in the recovered backend',checks:[],viewports:[],runtimeErrors:[],assets:[]};
const accountNumber='0001234567890123';
try{
 const context=await browser.newContext();
 await context.addInitScript(()=>{sessionStorage.setItem('zaylopeToken','isolated-browser-test-only');sessionStorage.setItem('zaylopeEmail','bank-test@example.test');sessionStorage.setItem('zaylopeUserName','Test Member')});
 const page=await context.newPage();const apiRequests=[];const logs=[];
 page.on('pageerror',e=>report.runtimeErrors.push(e.message));page.on('console',m=>logs.push(m.text()));
 await page.route('**/api/v1/**',async route=>{apiRequests.push({path:new URL(route.request().url()).pathname,method:route.request().method()});await route.fulfill({json:route.request().url().includes('my-account')?{membership_id:'ZP-MEM-TEST',full_name:'Test Member',email:'bank-test@example.test',mobile_number:''}:{}})});
 await page.goto('http://127.0.0.1:5194/dashboard/account',{waitUntil:'networkidle'});
 await page.getByText('ZP-MEM-TEST',{exact:true}).waitFor();
 assert.deepEqual(await page.getByRole('tab').allTextContents(),['Profile','Address','Manage Password','Bank Details']);
 await page.getByRole('tab',{name:'Profile',exact:true}).focus();await page.keyboard.press('End');assert.equal(await page.getByRole('tab',{name:'Bank Details',exact:true}).getAttribute('aria-selected'),'true');
 await page.keyboard.press('ArrowLeft');assert.equal(await page.getByRole('tab',{name:'Manage Password',exact:true}).getAttribute('aria-selected'),'true');
 await page.getByRole('tab',{name:'Bank Details',exact:true}).click();
 const bank=page.locator('.account-bank-section');
 assert.ok(await bank.getByText('Bank account management is not available yet.',{exact:true}).isVisible());
 const name=bank.getByLabel('Account Holder Name',{exact:false});
 const number=bank.getByLabel('Bank Account Number',{exact:false}).first();
 const confirm=bank.getByLabel('Confirm Bank Account Number',{exact:false});
 const ifsc=bank.getByLabel('IFSC Code',{exact:false});
 await name.focus();await name.blur();await bank.getByText('Enter the account holder name.',{exact:true}).waitFor();
 assert.equal(await name.getAttribute('aria-invalid'),'true');
 await number.fill(accountNumber);await number.blur();await confirm.fill('9999');await confirm.blur();await bank.getByText('Account numbers do not match.',{exact:true}).waitFor();
 await ifsc.fill('invalid');await ifsc.blur();await bank.getByText('Use 11 characters: four letters, zero, then six letters or digits.',{exact:true}).waitFor();
 await ifsc.fill('abcd0123456');assert.equal(await ifsc.inputValue(),'ABCD0123456');await ifsc.blur();assert.equal(await ifsc.getAttribute('aria-invalid'),'false');
 await name.fill('Test Holder');await confirm.fill(accountNumber);await confirm.blur();await bank.getByLabel('Bank Name',{exact:false}).fill('Test Bank');
 assert.equal(await number.getAttribute('type'),'password');assert.equal(await confirm.getAttribute('type'),'password');
 assert.ok(await bank.getByLabel('Branch Name',{exact:true}).isDisabled());
 assert.ok(await bank.getByRole('button',{name:'Save Bank Details',exact:true}).isDisabled());
 const requestsBeforeSubmit=apiRequests.length;await bank.locator('form').evaluate(form=>form.requestSubmit());assert.equal(apiRequests.length,requestsBeforeSubmit);
 assert.ok(await bank.getByText('Bank details cannot be saved because the bank API is not available.',{exact:true}).isVisible());
 assert.equal(await page.evaluate(secret=>[...Object.values(localStorage),...Object.values(sessionStorage),location.href].some(v=>v.includes(secret)),accountNumber),false);
 assert.equal(logs.some(v=>v.includes(accountNumber)),false);
 report.checks.push('Four-tab order and keyboard navigation','Required fields, account-number mismatch and IFSC validation','IFSC uppercase conversion; account inputs obscured','No bank requests, storage, URL or console leakage; unavailable save stays disabled');
 await bank.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await number.inputValue(),'');assert.equal(await confirm.inputValue(),'');assert.equal(await name.inputValue(),'');assert.equal(await bank.locator('[aria-invalid=true]').count(),0);
 await name.fill('Discard this draft');await page.getByRole('tab',{name:'Profile',exact:true}).click();await page.getByRole('tab',{name:'Bank Details',exact:true}).click();assert.equal(await name.inputValue(),'');
 report.checks.push('Cancel clears unsaved entries without API deletion; changing tabs clears financial drafts');
 for(const width of [320,375,390,768,1024,1440,1920]){
  await page.setViewportSize({width,height:1000});
  await bank.locator('h2').scrollIntoViewIfNeeded();
  const metrics=await page.evaluate(()=>{const section=document.querySelector('.account-bank-section'),grid=section.querySelector('.account-bank-grid'),actions=section.querySelector('.account-bank-actions'),buttons=[...actions.querySelectorAll('button')],boxes=buttons.map(b=>b.getBoundingClientRect()),r=actions.getBoundingClientRect(),s=getComputedStyle(actions);const cells=[...grid.children].map(c=>c.getBoundingClientRect());return{overflow:document.documentElement.scrollWidth>innerWidth,localOverflow:section.scrollWidth>section.clientWidth+1,allTabsFit:[...document.querySelectorAll('.account-tabs button')].every(b=>b.scrollWidth<=b.clientWidth+1&&b.clientWidth>=44&&b.clientHeight>=44),columns:Math.abs(cells[0].top-cells[1].top)<2?2:1,buttonHeights:boxes.map(b=>b.height),centered:Math.abs((Math.min(...boxes.map(b=>b.left))+Math.max(...boxes.map(b=>b.right)))/2-(r.left+r.right)/2)<1,justify:s.justifyContent,align:s.alignItems,gap:s.gap,direction:s.flexDirection,inputHeights:[...section.querySelectorAll('input')].map(i=>i.getBoundingClientRect().height)}});
  assert.equal(metrics.overflow,false);assert.equal(metrics.localOverflow,false);assert.ok(metrics.allTabsFit);assert.ok(metrics.centered);assert.equal(metrics.gap,'16px');assert.equal(metrics.justify,'center');assert.equal(metrics.align,'center');assert.ok(metrics.buttonHeights.every(v=>v===48));assert.ok(metrics.inputHeights.every(v=>v===48));assert.equal(metrics.columns,width<=600?1:2);
  if(width===375||width===1440){await page.screenshot({path:`docs/bank-verification/bank-${width}.png`,fullPage:width>600});await bank.locator('.account-bank-actions').scrollIntoViewIfNeeded();await page.screenshot({path:`docs/bank-verification/actions-${width}.png`});}
  report.viewports.push({width,...metrics});
 }
 // Fetch the actual linked favicon/manifest paths and preserve the approved artwork.
 const links=await page.locator('link[rel=icon],link[rel=apple-touch-icon],link[rel=manifest]').evaluateAll(els=>els.map(el=>({rel:el.rel,url:el.href})));
 for(const asset of links){const response=await page.request.get(asset.url);assert.equal(response.status(),200);report.assets.push({...asset,status:response.status()})}
 const manifest=await (await page.request.get('http://127.0.0.1:5194/site.webmanifest')).json();
 for(const asset of manifest.icons){assert.equal((await page.request.get('http://127.0.0.1:5194'+asset.src)).status(),200)}
 const svg=await (await page.request.get('http://127.0.0.1:5194/favicon.svg')).text();const master=await (await page.request.get('http://127.0.0.1:5194/src/assets/brand/zaylope-icon.svg')).text();assert.equal(svg,master);assert.equal(links.filter(l=>l.rel==='icon').length,2);assert.ok(links.every(l=>l.url.includes('?v=bag-z-')));
 // Existing SVG artwork rendered with an opaque white backing only for Apple touch.
 const apple=await page.evaluate(async()=>{const img=new Image();img.src='/favicon.svg';await img.decode();const c=document.createElement('canvas');c.width=180;c.height=180;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,180,180);const w=162,h=w*374/376;ctx.drawImage(img,9,(180-h)/2,w,h);return c.toDataURL('image/png').split(',')[1]});
 await writeFile('public/apple-touch-icon.png',Buffer.from(apple,'base64'));await writeFile('src/assets/brand/apple-touch-icon.png',Buffer.from(apple,'base64'));
 const preview=await context.newPage();await preview.goto('http://127.0.0.1:5194');await preview.setContent('<body style="font:16px sans-serif;background:#f5f8f2;padding:32px"><h1>Approved favicon at native sizes</h1><div style="display:flex;align-items:center;gap:32px"><figure><img src="http://127.0.0.1:5194/favicon.svg" width="16" height="16"><figcaption>16px SVG</figcaption></figure><figure><img src="http://127.0.0.1:5194/favicon.svg" width="32" height="32"><figcaption>32px SVG</figcaption></figure><figure><img src="http://127.0.0.1:5194/favicon-32x32.png" width="16" height="16"><figcaption>16px PNG</figcaption></figure><figure><img src="http://127.0.0.1:5194/favicon-32x32.png" width="32" height="32"><figcaption>32px PNG</figcaption></figure></div></body>');await preview.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));await preview.screenshot({path:'docs/bank-verification/favicon-preview.png'});
 report.checks.push('Versioned dev favicon, Apple and manifest paths return 200; SVG equals approved icon exactly');
 assert.equal(report.runtimeErrors.length,0);await writeFile('docs/bank-verification/results.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();server.kill()}
