const {chromium}=await import(process.argv[2]);
const {spawn}=await import('node:child_process');
const {writeFile}=await import('node:fs/promises');
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5192'],{stdio:'pipe'});
await new Promise(r=>server.stdout.on('data',d=>{if(d.toString().includes('Local:'))r()}));
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 await page.addInitScript(()=>{sessionStorage.setItem('zaylopeToken','local-browser-test-only');sessionStorage.setItem('zaylopeEmail','fixture@example.test');sessionStorage.setItem('zaylopeUserName','Fixture Member')});
 const timings=[];const start=Date.now();
 await page.route('**/api/v1/**',async route=>{const url=route.request().url();let delay=url.includes('my-account')?100:url.includes('address')?1500:url.includes('notifications')?3000:0;const timing={endpoint:new URL(url).pathname,startMs:Date.now()-start};timings.push(timing);await new Promise(r=>setTimeout(r,delay));await route.fulfill({json:url.includes('my-account')?{membership_id:'ZP-MEM-TEST01',full_name:'Fixture Member',email:'fixture@example.test',mobile_number:'+91 90000 00000'}:{}});timing.endMs=Date.now()-start});
 await page.goto('http://127.0.0.1:5192/dashboard/account',{waitUntil:'domcontentloaded'});
 await page.getByText('ZP-MEM-TEST01',{exact:true}).waitFor();
 const result={kind:'Controlled local API fixtures, not live backend',membershipVisibleMs:Date.now()-start,timings};
 await writeFile('docs/account-verification/before.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();server.kill()}
