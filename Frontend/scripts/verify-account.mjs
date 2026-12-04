const {chromium}=await import(process.argv[2]);
import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5193'],{stdio:'pipe'});
await new Promise(r=>server.stdout.on('data',d=>{if(d.toString().includes('Local:'))r()}));
const browser=await chromium.launch({channel:'chrome',headless:true});
const profile={membership_id:'ZP-MEM-TEST01',full_name:'Browser Test Member',email:'fixture@example.test',mobile_number:'+91 90000 00000',date_of_birth:'1995-01-02',gender:'Male',pan_name:'Browser Test Member',pan_number:'ABCDE1234F',gst_applicable:false};
const address={house:'Test House',area:'Test Area',locality:'Test Locality',pin_code:'500001',city:'Hyderabad',state:'Telangana'};
const report={kind:'Isolated intercepted browser fixtures; not live backend or real user data',checks:[],viewports:[],consoleErrors:[]};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
try{
 const context=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
 await context.addInitScript(()=>{sessionStorage.setItem('zaylopeToken','local-browser-test-only');sessionStorage.setItem('zaylopeEmail','fixture@example.test');sessionStorage.setItem('zaylopeUserName','Session Member')});
 const page=await context.newPage();page.on('pageerror',e=>report.consoleErrors.push(e.message));
 const calls=[];let failProfile=false,failAddress=false,failSave=false,delayProfile=100;
 await page.route('**/api/v1/**',async route=>{
  const req=route.request(),url=req.url(),method=req.method();const timing={endpoint:new URL(url).pathname,method,start:Date.now()};calls.push(timing);
  if(url.includes('my-account')&&method==='GET') {await pause(delayProfile);timing.response=Date.now();return route.fulfill({status:failProfile?503:200,json:failProfile?{detail:'Profile temporarily unavailable'}:profile})}
  if(url.includes('address')&&method==='GET'){await pause(1500);timing.response=Date.now();return route.fulfill({status:failAddress?503:200,json:failAddress?{detail:'Address temporarily unavailable'}:address})}
  if(method==='PATCH'){await pause(200);timing.response=Date.now();return route.fulfill({status:failSave?400:200,json:failSave?{detail:'Profile validation rejected'}:{message:'Profile updated successfully.',profile:req.postDataJSON()}})}
  if(method==='PUT'||method==='POST'){timing.response=Date.now();return route.fulfill({json:{message:method==='PUT'?'Address saved successfully.':'Password updated successfully.'}})}
  return route.fulfill({json:{}});
 });
 const start=Date.now();await page.goto('http://127.0.0.1:5193/dashboard/account',{waitUntil:'domcontentloaded'});
 await page.getByText(profile.membership_id,{exact:true}).waitFor();
 report.timing={navigationToMembershipMs:Date.now()-start,membershipObservedAt:Date.now(),navigationStartedAt:start,profileRequests:calls.filter(c=>c.endpoint.endsWith('my-account/')),addressRequestsBeforeTab:calls.filter(c=>c.endpoint.endsWith('address/')).length,notificationRequests:calls.filter(c=>c.endpoint.endsWith('notifications/')).length};
 assert.equal(report.timing.profileRequests.length,1);assert.equal(report.timing.addressRequestsBeforeTab,0);assert.equal(report.timing.notificationRequests,0);
 assert.deepEqual(await page.locator('.account-tabs [role=tab]').allTextContents(),['Profile','Address','Manage Password','Bank Details']);
 assert.deepEqual(await page.locator('.account-member-card dt').allTextContents(),['Membership ID','Full name','Phone number','Email address']);
 assert.equal(await page.locator('.account-card-footer').count(),0);
 assert.equal(await page.locator('#profile-name').count(),0);
 report.checks.push('Four icon tabs; correct card field order; backend-only status; read-only profile; one profile request');
 await page.getByRole('button',{name:'Copy Membership ID',exact:true}).click();await page.getByText('Copied!',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),profile.membership_id);await pause(2100);assert.equal(await page.getByText('Copied!',{exact:true}).count(),0);
 report.checks.push('Clipboard contains API Membership ID; Copied! clears after two seconds');
 await page.getByRole('button',{name:'Edit Profile',exact:true}).click();await page.getByLabel('Full name',{exact:true}).fill('Unsaved name');
 assert.equal(await page.locator('.account-card-name dd').innerText(),profile.full_name);
 await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await page.locator('.account-readonly>div:first-child dd').innerText(),profile.full_name);
 await page.getByRole('button',{name:'Edit Profile',exact:true}).click();await page.getByLabel('Full name',{exact:true}).fill('Updated Test Member');
 failSave=true;await page.getByRole('button',{name:'Save Changes',exact:true}).click();await page.getByText('Profile validation rejected',{exact:true}).waitFor();assert.equal(await page.locator('#profile-name').count(),1);failSave=false;
 await page.locator('.account-profile-form').evaluate(form=>{form.requestSubmit();form.requestSubmit()});await page.getByRole('button',{name:'Edit Profile',exact:true}).waitFor();assert.equal(await page.locator('.account-card-name dd').innerText(),'Updated Test Member');
 assert.equal(calls.filter(c=>c.method==='PATCH').length,2);report.checks.push('Cancel restores saved data; save error retains draft; successful profile PATCH updates card');
 await page.getByRole('button',{name:'Edit Profile',exact:true}).click();
 await page.locator('input[type=file]').setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aR1cAAAAASUVORK5CYII=','base64')});
 await page.getByText('Profile picture updated.',{exact:true}).waitFor();assert.equal(await page.locator('.account-card-avatar img').count(),1);
 await page.getByRole('button',{name:'Remove photo',exact:true}).click();assert.equal(await page.locator('.account-card-avatar img').count(),0);await page.getByRole('button',{name:'Cancel',exact:true}).click();
 report.checks.push('Existing device-local avatar upload and removal');
 failAddress=true;await page.getByRole('tab',{name:'Address',exact:true}).click();await page.getByText('Address temporarily unavailable',{exact:false}).waitFor();
 failAddress=false;await page.getByRole('button',{name:'Retry address',exact:true}).click();await page.getByRole('button',{name:'Edit Address',exact:true}).waitFor();await page.getByRole('button',{name:'Edit Address',exact:true}).click();await page.getByLabel('House / Flat / Building / Street *',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Save Address',exact:true}).click();await page.getByText('Address saved successfully.',{exact:true}).waitFor();assert.equal(calls.filter(c=>c.method==='PUT').length,1);
 report.checks.push('Independent address loading, error/retry and existing PUT contract');
 await page.getByRole('tab',{name:'Manage Password',exact:true}).click();await page.getByLabel('Current Password',{exact:true}).fill('old-password-test');await page.getByLabel('New Password',{exact:true}).fill('new-password-test');await page.getByLabel('Confirm Password',{exact:true}).fill('different-password');await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByText('New Password and Confirm Password do not match.',{exact:true}).waitFor();
 await page.getByLabel('Confirm Password',{exact:true}).fill('new-password-test');await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByText('Password updated successfully.',{exact:true}).waitFor();assert.equal(calls.filter(c=>c.method==='POST').length,1);
 report.checks.push('Password mismatch validation and existing POST contract');
 await page.getByRole('tab',{name:'Profile',exact:true}).click();await page.getByRole('tab',{name:'Profile',exact:true}).focus();await page.keyboard.press('ArrowRight');assert.equal(await page.getByRole('tab',{name:'Address',exact:true}).getAttribute('aria-selected'),'true');await page.keyboard.press('End');assert.equal(await page.getByRole('tab',{name:'Bank Details',exact:true}).getAttribute('aria-selected'),'true');await page.keyboard.press('Home');assert.equal(await page.getByRole('tab',{name:'Profile',exact:true}).getAttribute('aria-selected'),'true');
 report.checks.push('Arrow keys, Home and End switch and focus tabs');
 for(const width of [320,375,390,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:1000});await pause(100);
  const metrics=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,localOverflow:[...document.querySelectorAll('.my-account-page,.account-panel,.account-card-details,.account-card-id-text,.account-card-contact')].some(el=>el.scrollWidth>el.clientWidth+1),cardWidth:Math.round(document.querySelector('.account-member-card').getBoundingClientRect().width),smallTargets:[...document.querySelectorAll('.my-account-page button')].filter(b=>b.getBoundingClientRect().width&&b.getBoundingClientRect().height<44).map(b=>b.textContent),sidebarEarnings:!!document.querySelector('.af-sidebar a[href$="/earnings"]'),sidebarActivity:!!document.querySelector('.af-sidebar a[href$="/activity"]')}));
  assert.equal(metrics.overflow,false);assert.equal(metrics.localOverflow,false);assert.ok(metrics.cardWidth<=width);assert.equal(metrics.smallTargets.length,0);assert.ok(metrics.sidebarEarnings&&metrics.sidebarActivity);
  await page.screenshot({path:`docs/account-verification/account-${width}.png`,fullPage:width>600});report.viewports.push({width,...metrics});
  await page.getByRole('button',{name:'Edit Profile',exact:true}).click();
  const formOverflow=await page.evaluate(()=>{const el=document.querySelector('.account-fields');return {width:el.clientWidth,scroll:el.scrollWidth,children:[...el.children].map(c=>({tag:c.tagName,cls:c.className,width:c.getBoundingClientRect().width,scroll:c.scrollWidth,text:c.textContent?.trim().slice(0,40)}))}});if(formOverflow.scroll>formOverflow.width+1){console.log(JSON.stringify({width,formOverflow}));await page.screenshot({path:'docs/account-verification/form-overflow.png'})}assert.ok(formOverflow.scroll<=formOverflow.width+1);
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  for(const label of ['Address','Manage Password']){await page.getByRole('tab',{name:label,exact:true}).click();assert.equal(await page.evaluate(()=>document.querySelector('.account-panel').scrollWidth>document.querySelector('.account-panel').clientWidth+1),false)}
  await page.getByRole('tab',{name:'Profile',exact:true}).click();
 }
 // Check long unbroken values without changing production data or state logic.
 await page.evaluate(()=>{document.querySelector('.account-card-id dd').firstChild.textContent='ZP-MEM-'+ '9'.repeat(100);document.querySelector('.account-card-name dd').textContent='Verylongmembername'.repeat(10);document.querySelector('.account-card-contact div:last-child dd').textContent='longemail'.repeat(14)+'@example.test'});
 for(const width of [320,375,390,768,1024,1280,1440,1920]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)}
 await page.setViewportSize({width:375,height:1000});await page.screenshot({path:'docs/account-verification/long-values-375.png',fullPage:true});report.checks.push('Long ID, name and email wrap at all eight widths');
 failProfile=true;await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Retry account details',exact:true}).waitFor();assert.equal(await page.locator('.account-card-id dd').innerText(),'Unable to load');
 failProfile=false;delayProfile=1500;await page.getByRole('button',{name:'Retry account details',exact:true}).click();assert.equal(await page.getByRole('status',{name:'Loading Membership ID'}).count(),1);await page.getByText(profile.membership_id,{exact:true}).waitFor();
 report.checks.push('Profile error/retry and field-only loading skeleton');
 // Include actual backend-provided optional metadata, never invented fallback status.
 profile.membership_status='Active';profile.membership_type='Lifetime';await page.reload({waitUntil:'domcontentloaded'});await page.getByText('Lifetime',{exact:true}).waitFor();assert.equal(await page.locator('.account-card-footer').innerText(),'Active\nLifetime');report.checks.push('Status and type appear only when supplied by API');
 profile.membership_id='';await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Refresh membership details',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Copy Membership ID',exact:true}).count(),0);profile.membership_id='ZP-MEM-TEST01';await page.getByRole('button',{name:'Refresh membership details',exact:true}).click();await page.getByText(profile.membership_id,{exact:true}).waitFor();report.checks.push('Missing ID has explicit refresh action without generated IDs or polling');
 assert.equal(report.consoleErrors.length,0);await writeFile('docs/account-verification/after.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();server.kill()}
