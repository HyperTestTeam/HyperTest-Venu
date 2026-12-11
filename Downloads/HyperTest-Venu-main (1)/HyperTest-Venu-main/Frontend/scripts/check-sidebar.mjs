const {chromium}=await import(process.argv[2]);
const {spawn}=await import('node:child_process');
const {mkdir,writeFile}=await import('node:fs/promises');
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5190'],{stdio:'pipe'});
await new Promise((r,j)=>{server.stdout.on('data',d=>{if(d.toString().includes('Local:'))r()});server.on('error',j)});
const browser=await chromium.launch({channel:'chrome',headless:true});
await mkdir('docs/sidebar-verification',{recursive:true});
const results=[];
try{
 const page=await browser.newPage();
 for(const width of [320,375,390,768,1024,1440,1920]){
  await page.setViewportSize({width,height:900});
  await page.goto('http://127.0.0.1:5190/dashboard-preview',{waitUntil:'networkidle'});
  const before=await page.evaluate(()=>{const side=document.querySelector('.af-sidebar'),profile=side.querySelector('.af-welcome'),header=document.querySelector('.af-header .zp-brand-logo');return {sidebarLogos:side.querySelectorAll('.zp-brand-logo').length,firstChildIsProfile:side.firstElementChild===profile,profileTopGap:getComputedStyle(side).display==='none'?null:Math.round(profile.getBoundingClientRect().top-side.getBoundingClientRect().top),headerLogos:document.querySelectorAll('.af-header .zp-brand-logo').length,headerLogoVisible:!!header.getBoundingClientRect().width,headerImage:header.querySelector('img').getAttribute('src'),items:side.querySelectorAll('nav a').length,icons:side.querySelectorAll('nav a svg').length,active:side.querySelectorAll('nav a[aria-current="page"]').length,overflow:document.documentElement.scrollWidth>innerWidth,borderRadius:getComputedStyle(side).borderRadius}});
  if(width>=1024)await page.screenshot({path:`docs/sidebar-verification/desktop-${width}.png`});
  const toggle=page.getByRole('button',{name:'Open navigation',exact:true});
  let mobile=null;
  if(await toggle.isVisible()){
   await toggle.click();
   const drawer=page.locator('.af-drawer');
   mobile={brand:await drawer.locator('.zp-brand-logo').isVisible(),items:await drawer.locator('nav a').count(),active:await drawer.locator('nav a[aria-current="page"]').count()};
   if(width===375)await page.screenshot({path:'docs/sidebar-verification/mobile-375.png'});
   await drawer.getByRole('link',{name:'Link Converter',exact:true}).click();
   mobile.navigationWorks=page.url().endsWith('/dashboard-preview/converter');
   mobile.drawerClosed=await page.locator('.af-drawer').count()===0;
  }
  results.push({width,...before,mobile});
 }
 await writeFile('docs/sidebar-verification/results.json',JSON.stringify(results,null,2));
 console.log(JSON.stringify(results));
 if(results.some(r=>r.sidebarLogos||!r.firstChildIsProfile||r.headerLogos!==1||!r.headerLogoVisible||r.items!==15||r.icons!==15||r.active!==1||r.overflow||(r.profileTopGap!==null&&r.profileTopGap>1)||(r.mobile&&(!r.mobile.brand||!r.mobile.navigationWorks||!r.mobile.drawerClosed))))process.exitCode=1;
}finally{await browser.close();server.kill()}
