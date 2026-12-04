const {chromium}=await import(process.argv[2]);
import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','5195'],{stdio:'pipe'});
await new Promise(r=>server.stdout.on('data',d=>{if(d.toString().includes('Local:'))r()}));
const browser=await chromium.launch({headless:true,channel:'chrome'});
try {
 const context=await browser.newContext();const page=await context.newPage();
 await page.addInitScript(()=>{sessionStorage.setItem('zaylopeToken','local-production-test-only');sessionStorage.setItem('zaylopeEmail','production-test@example.test')});
 await page.route('**/api/v1/**',r=>r.fulfill({json:r.request().url().includes('my-account')?{full_name:'Production Test',email:'production-test@example.test',membership_id:'ZP-MEM-TEST'}:{}}));
 await page.goto('http://127.0.0.1:5195/dashboard/account',{waitUntil:'networkidle'});
 await page.getByRole('tab',{name:'Bank Details',exact:true}).click();assert.ok(await page.getByRole('button',{name:'Save Bank Details',exact:true}).isDisabled());
 const assets=await page.locator('link[rel=icon],link[rel=apple-touch-icon],link[rel=manifest]').evaluateAll(els=>els.map(el=>({rel:el.rel,url:el.href})));
 for(const asset of assets){const response=await page.request.get(asset.url);assert.equal(response.status(),200);asset.status=response.status();asset.type=response.headers()['content-type']}
 const manifest=await (await page.request.get(assets.find(a=>a.rel==='manifest').url)).json();
 for(const icon of manifest.icons){const response=await page.request.get('http://127.0.0.1:5195'+icon.src);assert.equal(response.status(),200);assets.push({rel:'app icon',url:icon.src,status:response.status()})}
 await writeFile('docs/bank-verification/production.json',JSON.stringify({bankTabLoaded:true,saveDisabledWithoutAPI:true,assets},null,2));console.log(JSON.stringify({bankTabLoaded:true,assets}));
}finally{await browser.close();server.kill()}
