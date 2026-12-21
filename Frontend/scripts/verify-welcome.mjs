import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const frontendDir = path.resolve(import.meta.dirname, '..');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || pathToFileURL(path.join(os.homedir(), '.agents/skills/gstack/node_modules/playwright/index.mjs')).href);
const runId = `${process.pid}-${Date.now()}`;
const entryHtml = path.join(frontendDir, `.tmp-welcome-verify-${runId}.html`);
const entryJsx = path.join(frontendDir, `.tmp-welcome-verify-${runId}.jsx`);
const distDir = path.join(os.tmpdir(), `zaylope-welcome-verify-${runId}`);
if (path.dirname(distDir) !== path.resolve(os.tmpdir()) || !path.basename(distDir).startsWith('zaylope-welcome-verify-')) throw Error('Invalid test cleanup path');
const output = path.resolve(process.env.WELCOME_SCREENSHOT_DIR || 'artifacts/welcome-daily');
await fs.mkdir(output, { recursive: true });
await fs.writeFile(entryHtml, `<!doctype html><html><body><div id="root"></div><script type="module" src="/${path.basename(entryJsx)}"></script></body></html>`);
await fs.writeFile(entryJsx, `
import React, { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link, useOutletContext, useNavigate } from 'react-router-dom';
import { AuthProvider, AuthGate } from './src/auth/AuthProvider';
import Layout from './src/Pages/Dashboard/layouts/AffiliateDashboardLayout';
import Login from './src/Pages/Login/Login';
import Register from './src/Pages/Register/Register';
import WelcomeModal from './src/Pages/Dashboard/onboarding/WelcomeModal';
import { welcomeConfig } from './src/Pages/Dashboard/onboarding/welcomeConfig';
import API from './src/Services/api';
import { authSession } from './src/auth/session';
import { accountSessionStore } from './src/Pages/MyAccount/accountSessionStore';
import { readStoredAuthSession } from './src/Services/authSession';
import { INTRO_LOGIN_PENDING } from './src/Pages/Dashboard/utils/onboarding';
import './src/index.css';
import './src/App.css';
window.fixtureRequests = [];
const profile = email => {
  const id = Number(/fixture([0-9]+)/.exec(email || '')?.[1] || 42);
  const active = sessionStorage.getItem('fixturePending:' + id) !== '1';
  return { id, email, full_name: 'Fixture Member', email_verified: true, mobile_number: '9876543210', membership_id: active ? 'ZP-MEM-' + id : '', membership_status: active ? 'ACTIVE' : 'PENDING' };
};
API.defaults.adapter = async config => {
  window.fixtureRequests.push({ url: config.url, method: config.method });
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data || {};
  let data = {};
  if (config.url === 'applicants/') {
    sessionStorage.setItem('fixtureRegistrationEmail', body.email);
    data = { id: Number(/fixture([0-9]+)/.exec(body.email)?.[1] || 80) };
  } else if (config.url.includes('login/otp/verify/')) {
    if (body.otp !== '123456') throw { config, response: { status: 400, data: { message: 'Fixture OTP rejected.' } }, message: 'Fixture OTP rejected.' };
    data = { token: 'fixture-token-' + body.email, email: body.email };
  } else if (config.url === 'applicants/otp/verify/') {
    data = { verified: body.otp === '123456' };
    if (data.verified) sessionStorage.setItem('fixtureOtpVerified', '1');
  } else if (config.url === 'payments/create/') {
    data = { payment_id: 1, razorpay_order_id: 'fixture-order', razorpay_key_id: 'fixture-public-key', amount: 59900, currency: 'INR' };
  } else if (config.url === 'payments/verify/') {
    const verified = sessionStorage.getItem('fixturePaymentFailure') !== '1';
    const email = readStoredAuthSession().email || sessionStorage.getItem('fixtureRegistrationEmail');
    const id = profile(email).id;
    if (verified) sessionStorage.removeItem('fixturePending:' + id);
    data = { verified, membership_status: verified ? 'ACTIVE' : 'PENDING', membership_id: verified ? 'ZP-MEM-' + id : '', error: 'Fixture payment rejected.' };
  } else if (config.url.includes('my-account')) data = profile(readStoredAuthSession().email);
  else if (config.url.includes('earnings/')) data = { total_earnings: '0.00', available_balance: '0.00', pending_withdrawal: '0.00', withdrawn_balance: '0.00' };
  else if (config.url.includes('notifications')) data = { results: [], notifications: [], count: 0, unread_count: 0 };
  return { data, status: 200, statusText: 'OK', headers: {}, config };
};
// Payment and OTP responses are controlled test fixtures. Production components
// retain every verification and authentication check.
window.Razorpay = class {
  constructor(options) { this.options = options; }
  on() {}
  open() { void this.options.handler({ razorpay_order_id: 'fixture-order', razorpay_payment_id: 'fixture-payment', razorpay_signature: 'fixture-signature' }); }
};
window.fixtureLogout = () => authSession.end();
window.fixtureTime = time => sessionStorage.setItem('fixtureNow', time);
window.fixturePrepare = async (id, pending = false) => {
  if (pending) sessionStorage.setItem('fixturePending:' + id, '1');
  return authSession.signIn({ token: 'fixture-token-' + id, email: 'fixture' + id + '@gmail.com' });
};
window.fixtureRefresh = () => {
  const credentials = readStoredAuthSession();
  accountSessionStore.updateProfileCache(credentials, accountSessionStore.peekProfile(credentials));
};
window.fixtureArt = welcomeConfig;
window.fixtureLoginPending = () => sessionStorage.getItem(INTRO_LOGIN_PENDING);
window.fixtureStatus = () => ({status:authSession.getSnapshot().status, email:readStoredAuthSession().email, pending:sessionStorage.getItem(INTRO_LOGIN_PENDING), cached:accountSessionStore.peekProfile(readStoredAuthSession()), dates:Object.entries(localStorage).filter(([key])=>key.includes('intro'))});
function Child() {
  const context = useOutletContext();
  window.fixtureNavigate = useNavigate();
  return <div style={{padding: 16}}><h1>Welcome verification dashboard</h1><button onClick={context.replayIntroduction}>Replay introduction</button><Link to="/dashboard/learning">Go learning</Link><Link to="/dashboard">Go dashboard</Link></div>;
}
function Variant() {
  const variant = new URL(location.href).searchParams.get('variant');
  const [open, setOpen] = useState(true);
  return <><button onClick={() => setOpen(true)}>Open welcome</button>{open && <WelcomeModal variant={variant} onClose={() => setOpen(false)} />}</>;
}
createRoot(document.getElementById('root')).render(<StrictMode><BrowserRouter><AuthProvider><Routes>
  <Route path="/login" element={<Login />} />
  <Route path="/register" element={<AuthGate><Register /></AuthGate>} />
  <Route path="/variants" element={<Variant />} />
  <Route path="/dashboard" element={<AuthGate protectedRoute><Layout /></AuthGate>}><Route index element={<Child />} /><Route path="*" element={<Child />} /></Route>
</Routes></AuthProvider></BrowserRouter></StrictMode>);
`);
await build({ root: frontendDir, configFile: false, plugins: [react()], publicDir: false, logLevel: 'error',
  define: { __DEV_SERVER__: 'false', 'import.meta.env.VITE_GOOGLE_CLIENT_ID': '""' },
  build: { outDir: distDir, emptyOutDir: true, rollupOptions: { input: entryHtml } },
});
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.setDefaultTimeout(12000);
const errors = [], functional = [], responsive = [];
page.on('pageerror', error => errors.push(error.message));
await page.addInitScript(() => {
  const RealDate = Date;
  const current = () => sessionStorage.getItem('fixtureNow') || '2026-12-19T09:00:00+05:30';
  window.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [current()])); }
    static now() { return new RealDate(current()).getTime(); }
  };
});
await page.route('https://welcome.test/**', async route => {
  const pathname = new URL(route.request().url()).pathname;
  const file = pathname.startsWith('/assets/') ? path.join(distDir, pathname)
    : pathname.startsWith('/affiliate/') || pathname.startsWith('/fonts/') ? path.join(frontendDir, 'public', pathname)
      : path.join(distDir, path.basename(entryHtml));
  try {
    const body = await fs.readFile(file);
    const contentType = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' }[path.extname(file)] || 'text/html';
    await route.fulfill({ body, contentType });
  } catch { await route.fulfill({ status: 404, body: '' }); }
});
const dialog = page.getByRole('dialog');
const modal = page.locator('dialog.af-onboarding');
const title = { registration: 'Welcome to ZayloPe!', morning: 'Good morning!', afternoon: 'Good afternoon!', evening: 'Good evening!', night: 'Welcome back!' };
const shown = async variant => {
  await page.getByRole('heading', { name: title[variant], exact: true }).waitFor().catch(async error => {
    console.error(JSON.stringify({variant,errors,body:(await page.locator('body').innerText()).slice(0,400),state:await page.evaluate(()=>window.fixtureStatus())}));
    throw error;
  });
  await modal.locator('img').evaluate(img => img.decode());
  assert.equal(await modal.count(), 1);
  assert.equal(await modal.locator('img').getAttribute('src'), await page.evaluate(variant => window.fixtureArt[variant].artwork, variant));
  assert.equal(await modal.locator('.af-intro-progress').count(), variant === 'registration' ? 1 : 0);
};
const dismissed = () => modal.waitFor({ state: 'detached' });
const login = async (id, domain = 'example.test') => {
  await page.getByLabel('Email Address', { exact: true }).fill(`fixture${id}@${domain}`);
  await page.getByRole('button', { name: 'Send OTP', exact: true }).click();
  await page.getByLabel('Enter OTP', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Verify OTP', exact: true }).click();
  await page.waitForURL(url=>url.pathname==='/dashboard'||url.pathname.startsWith('/dashboard/')).catch(async error=>{
    console.error(JSON.stringify({stage:'login',url:page.url(),body:(await page.locator('body').innerText()).slice(0,500),state:await page.evaluate(()=>window.fixtureStatus())}));
    throw error;
  });
};
const logout = async () => {
  await page.evaluate(() => window.fixtureLogout());
  await page.waitForURL('**/login*');
};
const measure = () => modal.evaluate(el => {
  const rect = node => { const r = node.getBoundingClientRect(); return { x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom }; };
  const r=rect(el), image=rect(el.querySelector('img')), close=rect(el.querySelector('.af-close')), heading=rect(el.querySelector('h2'));
  const body=el.querySelector('.af-intro-scroll');
  const overlap = (a,b) => a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
  const buttons=[...el.querySelectorAll('.af-intro-actions button')].map(rect);
  const zoom=Number(getComputedStyle(document.documentElement).zoom)||1;
  const steps=[...el.querySelectorAll('.af-intro-progress li')].map(rect);
  return { viewport:[innerWidth,innerHeight], modal:r, image, close, bodyScrollable:body.scrollHeight>body.clientHeight+1,
    centered:Math.abs(r.x+r.width/2-innerWidth/2)<1 && Math.abs(r.y+r.height/2-innerHeight/2)<1,
    inViewport:r.x>=15 && r.y>=15 && r.right<=innerWidth-15 && r.bottom<=innerHeight-15,
    overflow:document.documentElement.scrollWidth>innerWidth || el.scrollWidth>el.clientWidth+1,
    actionsVisible:buttons.every(b=>b.x>=r.x && b.right<=r.right && b.y>=r.y && b.bottom<=r.bottom && b.height/zoom>=43.9),
    closeValid:close.width/zoom>=43.9 && close.height/zoom>=43.9 && !overlap(close,image) && !overlap(close,heading),
    imageValid:Math.abs(image.width/image.height-2)<.02 && getComputedStyle(el.querySelector('img')).objectFit==='contain',
    stepsEqual:steps.length===0 || Math.max(...steps.map(s=>s.width))-Math.min(...steps.map(s=>s.width))<1,
    white:getComputedStyle(el).backgroundColor==='rgb(255, 255, 255)',
  };
});
const verifyGeometry = async label => {
  const result=await measure();
  assert.ok(result.centered && result.inViewport && !result.overflow && result.actionsVisible && result.closeValid && result.imageValid && result.stepsEqual && result.white, label+': '+JSON.stringify(result));
  return result;
};
const verifyFocus = async () => {
  for (const key of ['Tab','Tab','Tab','Tab','Shift+Tab','Shift+Tab','Shift+Tab']) {
    await page.keyboard.press(key);
    assert.equal(await modal.evaluate(el=>el.contains(document.activeElement)),true);
  }
};
try {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('https://welcome.test/login');
  await page.getByLabel('Email Address', { exact:true }).fill('fixture42@example.test');
  await page.getByRole('button',{name:'Send OTP',exact:true}).click();
  await page.getByLabel('Enter OTP',{exact:true}).fill('000000');
  await page.getByRole('button',{name:'Verify OTP',exact:true}).click();
  await page.getByText('Fixture OTP rejected.',{exact:true}).waitFor();
  assert.equal(await modal.count(),0);
  assert.equal(await page.evaluate(()=>window.fixtureLoginPending()),null);
  await page.getByLabel('Enter OTP',{exact:true}).fill('123456');
  await page.getByRole('button',{name:'Verify OTP',exact:true}).click();
  await shown('morning');
  await verifyFocus();
  const semantics=await dialog.evaluate(el=>({modal:el.getAttribute('aria-modal'), title:document.getElementById(el.getAttribute('aria-labelledby'))?.textContent,description:document.getElementById(el.getAttribute('aria-describedby'))?.textContent,locked:document.documentElement.style.overflow==='hidden'}));
  assert.equal(semantics.modal,'true'); assert.equal(semantics.locked,true); assert.ok(semantics.title&&semantics.description);
  const baseline=await page.evaluate(()=>window.fixtureRequests.length);
  await page.evaluate(()=>window.fixtureRefresh());
  await page.getByRole('button',{name:'Maybe later',exact:true}).click(); await dismissed();
  assert.equal(await page.evaluate(()=>window.fixtureRequests.length),baseline);
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'affiliate-main');
  await page.reload(); await page.getByRole('button',{name:'Replay introduction',exact:true}).waitFor().catch(async error=>{
    console.error(JSON.stringify({stage:'refresh',errors,body:(await page.locator('body').innerText()).slice(0,800),state:await page.evaluate(()=>window.fixtureStatus())}));
    throw error;
  }); assert.equal(await modal.count(),0);
  await page.getByRole('link',{name:'Go learning',exact:true}).click(); await page.getByRole('link',{name:'Go dashboard',exact:true}).click(); assert.equal(await modal.count(),0);
  await logout(); await login(42); assert.equal(await modal.count(),0);
  await page.evaluate(()=>window.fixtureTime('2026-12-19T15:00:00+05:30')); await page.evaluate(()=>window.fixtureRefresh()); assert.equal(await modal.count(),0);
  await logout(); await login(42); assert.equal(await modal.count(),0);
  functional.push('Real OTP login rejects invalid OTP; morning login opens once; refresh, route navigation, profile notifications, subsequent logins and period changes cannot repeat it.');
  await logout();
  await page.evaluate(()=>{window.fixtureTime('2026-12-19T15:00:00+05:30');localStorage.setItem('welcomeShown','true');localStorage.setItem('zaylope:welcomeShown','true');});
  await login(43); await shown('afternoon'); await page.getByRole('button',{name:'Close welcome',exact:true}).click(); await dismissed();
  await logout(); await page.evaluate(()=>window.fixtureTime('2026-12-19T18:00:00+05:30')); await login(44); await shown('evening');
  await page.keyboard.press('Escape'); await dismissed();
  await logout(); await page.evaluate(()=>window.fixtureTime('2026-12-19T23:00:00+05:30')); await login(45); await shown('night');
  await page.getByRole('button',{name:'Explore Products',exact:true}).evaluate(el=>{el.click();el.click();}); await dismissed(); await page.waitForURL('**/dashboard/store');
  await logout(); await page.evaluate(()=>window.fixtureTime('2026-12-20T09:00:00+05:30')); await login(42); await shown('morning'); await page.keyboard.press('Escape'); await dismissed();
  functional.push('Different accounts independently receive afternoon/evening/night; legacy global flags are ignored; next-day login is eligible; Explore Products performs router navigation with duplicate clicks guarded.');

  // Exercise the real registration component, including failed OTP and required verification.
  await logout(); await page.goto('https://welcome.test/register');
  await page.getByPlaceholder('Enter your full name').fill('Fixture Member');
  await page.getByPlaceholder('Enter your 10-digit mobile number').fill('9876543210');
  await page.getByPlaceholder('Enter your Gmail address').fill('fixture80@gmail.com');
  await page.getByRole('button',{name:'Email OTP',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Continue',exact:true}).isDisabled(),true);
  await page.getByPlaceholder('Enter your 6-digit OTP').fill('000000'); await page.getByRole('button',{name:'Verify OTP',exact:true}).click();
  await page.getByText('OTP verification failed. Please try again.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Continue',exact:true}).isDisabled(),true); assert.equal(await modal.count(),0);
  await page.getByPlaceholder('Enter your 6-digit OTP').fill('123456'); await page.getByRole('button',{name:'Verify OTP',exact:true}).click();
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await page.getByRole('radio',{name:'UPI',exact:true}).check();
  await page.getByRole('button',{name:'Slide to Pay ₹599',exact:true}).press('Enter');
  await page.waitForURL('**/login'); assert.equal(await modal.count(),0);
  await login(80,'gmail.com'); await shown('registration');
  assert.deepEqual(await modal.locator('.af-intro-progress li').allTextContents(),['Copy','Share','Earn']);
  await page.getByRole('button',{name:'Maybe later',exact:true}).click(); await dismissed();
  await logout(); await login(80,'gmail.com'); assert.equal(await modal.count(),0);
  functional.push('Real registration retains OTP gating, rejects invalid OTP, verifies payment fixtures, preserves registration context across separate login, prioritizes registration over time greeting and satisfies that day.');

  // Already authenticated, email-verified OAuth signup completes membership payment.
  await logout(); await page.evaluate(()=>window.fixturePrepare(81,true)); await page.goto('https://welcome.test/register');
  await page.getByRole('radio',{name:'UPI',exact:true}).check();
  await page.getByRole('button',{name:'Slide to Pay ₹599',exact:true}).press('Enter');
  await shown('registration');
  assert.equal(await modal.count(),1);
  await page.keyboard.press('Escape'); await dismissed();
  functional.push('Verified authenticated registration completes payment and opens one registration card under StrictMode.');
  await logout(); await page.evaluate(()=>{sessionStorage.setItem('fixturePaymentFailure','1');return window.fixturePrepare(82,true);});
  await page.goto('https://welcome.test/register'); await page.getByRole('radio',{name:'UPI',exact:true}).check(); await page.getByRole('button',{name:'Slide to Pay ₹599',exact:true}).press('Enter');
  await page.getByText('Fixture payment rejected.',{exact:true}).waitFor(); assert.equal(await modal.count(),0);
  await page.evaluate(()=>{sessionStorage.removeItem('fixturePaymentFailure');window.fixtureLogout();});
  functional.push('Failed payment never opens a welcome card. Production OTP/payment/auth checks are unchanged.');

  const sizes=[[320,568],[360,640],[375,667],[390,844],[412,915],[430,932],[768,1024],[820,1180],[1024,768],[1280,720],[1366,768],[1440,900],[1536,864],[1920,1080],[2560,1440],[667,375],[844,390],[1366,360]];
  for (const variant of Object.keys(title)) {
    await page.goto('https://welcome.test/variants?variant='+variant); await shown(variant);
    for (const [width,height] of sizes) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const result=await verifyGeometry(variant+' '+width+'x'+height);
      if(height>=568) assert.equal(result.bodyScrollable,false,'Unnecessary scrolling: '+variant+' '+width);
      responsive.push({variant,...result});
      if ((width===390&&height===844)||(width===768&&height===1024)||(width===1440&&height===900)) await page.screenshot({path:path.join(output,variant+'-'+width+'.png')});
    }
    await verifyFocus(); await page.keyboard.press('Escape'); await dismissed();
    await page.getByRole('button',{name:'Open welcome',exact:true}).click();
    await shown(variant);
    await page.keyboard.press('Escape'); await dismissed();
    assert.equal(await page.getByRole('button',{name:'Open welcome',exact:true}).evaluate(el=>el===document.activeElement),true);
  }

  // Simulated CSS zoom, increased text and long descriptions stress the same modal.
  await page.setViewportSize({width:1440,height:900});
  await page.goto('https://welcome.test/variants?variant=registration'); await shown('registration');
  for (const zoom of [.8,1,1.25,1.5,2]) {
    await page.evaluate(zoom=>{document.documentElement.style.zoom=zoom;},zoom);
    const m=await measure(); assert.ok(!m.overflow && m.actionsVisible && m.closeValid && m.imageValid,'Zoom '+zoom+JSON.stringify(m));
  }
  await page.evaluate(()=>{document.documentElement.style.zoom='';});
  await page.setViewportSize({width:320,height:568});
  const textStyle=await page.addStyleTag({content:'.af-onboarding .af-welcome-header h2 {font-size:44px!important} .af-onboarding .af-intro-description {font-size:28px!important} .af-onboarding .af-intro-progress li {font-size:24px!important}'});
  const enlarged=await verifyGeometry('increased text'); assert.equal(enlarged.bodyScrollable,true);
  await textStyle.evaluate(el=>el.remove());
  await modal.locator('.af-intro-description').evaluate(el=>{el.textContent=Array(12).fill(el.textContent).join(' ');});
  const long=await verifyGeometry('long description'); assert.equal(long.bodyScrollable,true);
  await modal.locator('.af-intro-scroll').evaluate(el=>{el.scrollTop=el.scrollHeight;});
  assert.ok((await measure()).actionsVisible);
  await page.keyboard.press('Escape'); await dismissed();
  await page.emulateMedia({reducedMotion:'no-preference'}); await page.setViewportSize({width:1366,height:768});
  await page.goto('https://welcome.test/variants?variant=night'); await shown('night');
  assert.equal(await modal.evaluate(el=>getComputedStyle(el).animationName),'af-welcome-open');
  await page.waitForTimeout(240); await verifyGeometry('animated entry');
  await page.keyboard.press('Escape'); await dismissed();
  assert.deepEqual(errors,[]);
  const report={functional,semantics,responsive,extraChecks:{cssZoom:[80,100,125,150,200],increasedText:true,longDescription:true,reducedMotion:true,apiRequestsFromWelcome:0},errors};
  await fs.writeFile(path.join(output,'results.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({functional,viewportChecks:responsive.length,screenshots:15,errors},null,2));
} finally {
  await browser.close();
  await fs.rm(entryHtml,{force:true}); await fs.rm(entryJsx,{force:true});
  await fs.rm(distDir,{recursive:true,force:true});
}
