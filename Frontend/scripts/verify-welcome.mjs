import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const frontendDir = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(frontendDir, 'package.json'));
const { build } = require('vite');
const react = require('@vitejs/plugin-react').default;

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_MODULE) {
    return import(process.env.PLAYWRIGHT_MODULE);
  }
  try {
    return await import('playwright');
  } catch {
    const localSkillPath = path.join(os.homedir(), '.agents', 'skills', 'gstack', 'node_modules', 'playwright', 'index.mjs');
    return import(pathToFileURL(localSkillPath).href);
  }
}

const { chromium } = await loadPlaywright();

const runId = `${process.pid}-${Date.now()}`;
const entryHtml = path.join(frontendDir, `.tmp-welcome-verify-${runId}.html`);
const entryJsx = path.join(frontendDir, `.tmp-welcome-verify-${runId}.jsx`);
const distDir = path.join(os.tmpdir(), `zaylope-welcome-verify-${runId}`);
const screenshotDir = process.env.WELCOME_SCREENSHOT_DIR ? path.resolve(process.env.WELCOME_SCREENSHOT_DIR) : '';

await fs.writeFile(
  entryHtml,
  `<!doctype html><html><body><div id="root"></div><script type="module" src="/${path.basename(entryJsx)}"></script></body></html>`,
);

await fs.writeFile(
  entryJsx,
  `import React, { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useOutletContext, Link } from 'react-router-dom';
import Layout from './src/Pages/Dashboard/layouts/AffiliateDashboardLayout';
import WelcomeModal from './src/Pages/Dashboard/onboarding/WelcomeModal';
import { ProductDialog } from './src/Pages/Dashboard/product-catalog/components/ProductDetailsDialog';
import RewardReviewDialog from './src/Pages/Dashboard/reward-store/RewardReviewDialog';
import TutorialGuideDialog from './src/Pages/Dashboard/tutorials/components/TutorialGuideDialog';
import { tutorialGuides } from './src/Pages/Dashboard/tutorials/tutorialGuideData';
import API from './src/Services/api';
import { markMembershipActivated } from './src/Pages/Dashboard/onboarding/welcomeStorage';
import { markIntroductionLogin } from './src/Pages/Dashboard/utils/onboarding';
import { defaultWelcome, selectWelcomeCampaign } from './src/Pages/Dashboard/onboarding/welcomeCampaigns';
import { getWelcomeCampaign } from './src/Pages/Dashboard/onboarding/welcomeCampaignProvider';
import './src/index.css';

const user = Number(sessionStorage.getItem('fixtureUser') || 42);
const fixtureEmail = 'fixture' + user + '@example.test';
sessionStorage.setItem('zaylopeToken', 'fixture-token');
sessionStorage.setItem('zaylopeEmail', fixtureEmail);

API.defaults.adapter = async config => ({
  data: config.url.includes('my-account')
    ? {
        id: user,
        email: sessionStorage.getItem('zaylopeEmail'),
        full_name: 'Fixture Member',
        membership_id: 'ZP-MEM-' + String(user).padStart(6, '0'),
        mobile_number: '9876543210',
      }
    : {},
  status: 200,
  statusText: 'OK',
  headers: {},
  config,
});

window.fixtureLogin = () => markIntroductionLogin(sessionStorage);
window.fixtureActivate = () =>
  markMembershipActivated(
    { id: user, email: sessionStorage.getItem('zaylopeEmail'), membership_id: 'ZP-MEM-' + String(user).padStart(6, '0') },
    sessionStorage.getItem('zaylopeEmail'),
    localStorage,
  );
window.fixtureGetProductionCampaign = () => getWelcomeCampaign({ now: new Date('2026-12-07T12:00:00Z') });

const fixtureCampaigns = [
  {
    id: 'flash-fixture',
    type: 'flash',
    enabled: true,
    priority: 100,
    title: 'Flash Deals Are Live!',
    description: 'Limited-time offers ready to share.',
    artwork: '/affiliate/onboarding/onboarding-discover.svg',
    startsAt: '2026-12-01T00:00:00Z',
    expiresAt: '2026-12-31T23:59:59Z',
    audience: ['returning'],
    ctaLabel: 'Explore Deals',
    destination: 'flash-deals',
    productIds: ['sample-flash-1'],
  },
  {
    id: 'festival-fixture',
    type: 'festival',
    enabled: true,
    priority: 80,
    title: 'Festival Special Offers',
    description: 'Discover festive favourites.',
    artwork: '/affiliate/onboarding/onboarding-discover.svg',
    startsAt: '2026-12-01T00:00:00Z',
    expiresAt: '2026-12-31T23:59:59Z',
    audience: ['returning'],
    ctaLabel: 'Explore Offers',
    destination: 'store',
  },
  {
    id: 'featured-fixture',
    type: 'featured',
    enabled: true,
    priority: 60,
    title: 'Featured Products',
    description: 'Top picks selected for sharing.',
    artwork: '/affiliate/onboarding/onboarding-create-link.svg',
    startsAt: '2026-12-01T00:00:00Z',
    expiresAt: '2026-12-31T23:59:59Z',
    audience: ['returning'],
    ctaLabel: 'Explore Products',
    destination: 'store',
    productIds: ['sample-featured-1'],
  },
  {
    id: 'feature-fixture',
    type: 'feature',
    enabled: true,
    priority: 40,
    title: "What's New in ZayloPe",
    description: 'Discover our latest improvements.',
    artwork: '/affiliate/onboarding/onboarding-share-earn.svg',
    startsAt: '2026-12-01T00:00:00Z',
    expiresAt: '2026-12-31T23:59:59Z',
    audience: ['returning'],
    ctaLabel: "Explore What's New",
    destination: 'learning',
  },
];

function Variant() {
  const [open, setOpen] = useState(true);
  const type = new URL(location.href).searchParams.get('variant');
  const now = new Date('2026-12-07T12:00:00Z');
  let campaign = defaultWelcome;
  if (type === 'flash') {
    campaign = selectWelcomeCampaign([fixtureCampaigns[0]], { now, catalog: [{ id: 'sample-flash-1' }] });
  } else if (type === 'festival') {
    campaign = selectWelcomeCampaign([fixtureCampaigns[1]], { now, catalog: [] });
  } else if (type === 'featured') {
    campaign = selectWelcomeCampaign([fixtureCampaigns[2]], { now, catalog: [{ id: 'sample-featured-1' }] });
  } else if (type === 'feature') {
    campaign = selectWelcomeCampaign([fixtureCampaigns[3]], { now, catalog: [] });
  }
  return open ? <WelcomeModal onClose={() => setOpen(false)} campaign={campaign} /> : <p>Variant dismissed</p>;
}

const sampleTutorial = tutorialGuides[0];

function SharedDialogsHarness() {
  const [activeDialog, setActiveDialog] = useState(null);
  return (
    <div style={{ padding: 20 }}>
      <button type="button" onClick={() => setActiveDialog('product')}>Open Product Dialog</button>
      <button type="button" onClick={() => setActiveDialog('reward')}>Open Reward Dialog</button>
      <button type="button" onClick={() => setActiveDialog('tutorial')}>Open Tutorial Dialog</button>
      {activeDialog === 'product' && (
        <ProductDialog
          title="Share product"
          subtitle="Fixture share dialog"
          onClose={() => setActiveDialog(null)}
          footer={<button type="button" onClick={() => setActiveDialog(null)}>Done</button>}
        >
          <p>Sample product share content.</p>
          <a href="#preview">Preview link</a>
        </ProductDialog>
      )}
      {activeDialog === 'reward' && (
        <RewardReviewDialog
          selected={[]}
          total={0}
          remaining={50000}
          onToggle={() => {}}
          onAddCombo={() => {}}
          onClose={() => setActiveDialog(null)}
          onConfirm={() => {}}
        />
      )}
      {activeDialog === 'tutorial' && (
        <TutorialGuideDialog tutorial={sampleTutorial} onClose={() => setActiveDialog(null)} />
      )}
    </div>
  );
}

function Child() {
  const c = useOutletContext();
  return (
    <div style={{ padding: 16 }}>
      <button type="button" onClick={c.replayIntroduction}>Replay introduction</button>
      <Link to="/dashboard/learning" style={{ marginLeft: 12 }}>Go learning</Link>
    </div>
  );
}

const initialRoute = new URL(location.href).searchParams.has('variant')
  ? '/variants'
  : new URL(location.href).searchParams.has('dialogs')
    ? '/dialogs'
    : '/dashboard';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MemoryRouter initialEntries={[initialRoute]}>
      <Routes>
        <Route path="/variants" element={<Variant />} />
        <Route path="/dialogs" element={<SharedDialogsHarness />} />
        <Route path="/dashboard/*" element={<Layout />}>
          <Route path="*" element={<Child />} />
        </Route>
      </Routes>
    </MemoryRouter>
  </StrictMode>,
);
`,
);

try {
  await build({
    root: frontendDir,
    configFile: false,
    plugins: [react()],
    logLevel: 'error',
    publicDir: false,
    build: { outDir: distDir, emptyOutDir: true, rollupOptions: { input: entryHtml } },
  });

  if (screenshotDir) await fs.mkdir(screenshotDir, { recursive: true });

  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });

  const htmlName = path.basename(entryHtml);
  await page.route('https://welcome.test/**', async route => {
    const u = new URL(route.request().url());
    const filePath = u.pathname === '/'
      ? path.join(distDir, htmlName)
      : u.pathname.startsWith('/affiliate/')
        ? path.join(frontendDir, 'public', u.pathname)
        : path.join(distDir, u.pathname);
    try {
      const body = await fs.readFile(filePath);
      const contentType = filePath.endsWith('.js')
        ? 'text/javascript'
        : filePath.endsWith('.css')
          ? 'text/css'
          : filePath.endsWith('.svg')
            ? 'image/svg+xml'
            : 'text/html';
      await route.fulfill({ body, contentType });
    } catch {
      await route.fulfill({ status: 404, body: '' });
    }
  });

  const measureModal = async () => page.locator('.af-onboarding').evaluate(el => {
    const r = el.getBoundingClientRect();
    const s = el.querySelector('.af-intro-scroll');
    const close = el.querySelector('.af-close');
    const closeR = close.getBoundingClientRect();
    const h2 = el.querySelector('.af-welcome-header h2');
    const h2R = h2.getBoundingClientRect();
    const img = el.querySelector('.af-intro-illustration img');
    const imgR = img.getBoundingClientRect();
    const actions = [...el.querySelectorAll('.af-intro-actions button')].map(b => {
      const br = b.getBoundingClientRect();
      return {
        text: b.innerText.trim(),
        height: Math.round(br.height),
        inBounds: br.left >= r.left && br.right <= r.right && br.bottom <= r.bottom + 1,
      };
    });
    const closeOverlap = !(h2R.right <= closeR.left || h2R.left >= closeR.right || h2R.bottom <= closeR.top || h2R.top >= closeR.bottom);
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      docOverflow: document.documentElement.scrollWidth > window.innerWidth,
      modalWidth: Math.round(r.width),
      modalHeight: Math.round(r.height),
      inViewport: r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight + 1,
      scrollable: s.scrollHeight > s.clientHeight + 1,
      imgLoaded: img.complete && img.naturalWidth > 0,
      imgVisible: imgR.width > 0 && imgR.height > 0 && imgR.top >= r.top && imgR.bottom <= r.bottom + 1,
      closeTopRight: closeR.right <= r.right + 1 && closeR.top >= r.top - 1 && (closeR.x - r.x) > r.width / 2,
      closeOverlap,
      actions,
      actionsAligned: actions.length === 2 && Math.abs(actions[0].height - actions[1].height) <= 1,
    };
  });

  const verifyFocusTrap = async selector => {
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const inside = await page.locator(selector).evaluate(el => el.contains(document.activeElement));
      assert.equal(inside, true, `Tab escaped ${selector}`);
    }
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Shift+Tab');
      const inside = await page.locator(selector).evaluate(el => el.contains(document.activeElement));
      assert.equal(inside, true, `Shift+Tab escaped ${selector}`);
    }
  };

  // 1. New affiliate onboarding (verified membership_id)
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('https://welcome.test/');
  await page.getByRole('button', { name: 'Replay introduction', exact: true }).waitFor();
  const prodCampaign = await page.evaluate(() => window.fixtureGetProductionCampaign());
  assert.equal(prodCampaign.id, 'daily-discovery');

  await page.evaluate(async () => {
    await window.fixtureActivate();
    window.fixtureLogin();
  });
  await page.reload();
  await page.getByRole('heading', { name: 'Welcome to ZayloPe!', exact: true }).waitFor();
  await page.waitForTimeout(200);

  const onboardingSteps = [];
  for (let i = 0; i < 3; i++) {
    const m = await measureModal();
    assert.equal(m.imgLoaded && m.imgVisible && !m.scrollable, true);
    onboardingSteps.push({ step: i + 1, width: m.modalWidth, height: m.modalHeight });
    if (i < 2) await page.getByRole('button', { name: 'Continue', exact: true }).click();
  }
  assert.equal(onboardingSteps[0].height, onboardingSteps[1].height);
  assert.equal(onboardingSteps[1].height, onboardingSteps[2].height);
  await page.getByRole('button', { name: 'Get started', exact: true }).click();
  await page.locator('.af-onboarding').waitFor({ state: 'detached' });

  // 2. Refresh, route navigation & same-day suppression
  await page.reload();
  await page.getByRole('button', { name: 'Replay introduction', exact: true }).waitFor();
  assert.equal(await page.locator('.af-onboarding').count(), 0);
  await page.getByRole('link', { name: 'Go learning', exact: true }).click();
  assert.equal(await page.locator('.af-onboarding').count(), 0);
  await page.evaluate(() => window.fixtureLogin());
  await page.reload();
  await page.getByRole('button', { name: 'Replay introduction', exact: true }).waitFor();
  assert.equal(await page.locator('.af-onboarding').count(), 0);

  // 3. Next-day daily welcome + CTA navigation
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('zaylope-affiliate-intro-daily-v1:') && !k.endsWith(':onboarding')) {
        localStorage.setItem(k, '2000-01-01');
      }
    }
    window.fixtureLogin();
  });
  await page.reload();
  await page.getByRole('heading', { name: 'Welcome back to ZayloPe!', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Explore Products', exact: true }).click();
  await page.locator('.af-onboarding').waitFor({ state: 'detached' });
  await page.locator('.af-sidebar a.active[href="/dashboard/store"]').waitFor({ timeout: 3000 });

  // 4. Missing localStorage is NOT treated as new user
  await page.evaluate(() => {
    sessionStorage.setItem('fixtureUser', '43');
    window.fixtureLogin();
  });
  await page.reload();
  await page.getByRole('heading', { name: 'Welcome back to ZayloPe!', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.af-onboarding').waitFor({ state: 'detached' });

  // 5. All 8 responsive viewports + small-height screen + accessibility
  const viewports = [
    [320, 568], [375, 667], [390, 844], [768, 1024],
    [1024, 768], [1366, 768], [1440, 900], [1920, 1080], [320, 420],
  ];
  const responsive = [];
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    const replayBtn = page.getByRole('button', { name: 'Replay introduction', exact: true });
    await replayBtn.focus();
    await replayBtn.click();
    await page.locator('.af-onboarding[open]').waitFor();
    await page.waitForTimeout(180);
    const m = await measureModal();
    assert.equal(m.docOverflow, false, `Overflow at ${width}x${height}`);
    assert.equal(m.inViewport, true, `Out of viewport at ${width}x${height}`);
    assert.equal(m.closeTopRight && !m.closeOverlap, true, `Close issue at ${width}x${height}`);
    assert.equal(m.actionsAligned && m.actions.every(a => a.inBounds), true, `Actions issue at ${width}x${height}`);
    await verifyFocusTrap('.af-onboarding');
    if (screenshotDir && width === 1366) {
      await page.screenshot({ path: path.join(screenshotDir, 'welcome-onboarding.png') });
    }
    await page.keyboard.press('Escape');
    await page.locator('.af-onboarding').waitFor({ state: 'detached' });
    const restored = await page.evaluate(() => document.activeElement?.innerText?.trim() === 'Replay introduction');
    assert.equal(restored, true, `Focus not restored at ${width}x${height}`);
    responsive.push({ viewport: `${width}x${height}`, modal: `${m.modalWidth}x${m.modalHeight}`, scrollable: m.scrollable });
  }

  // 6. Reduced motion
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole('button', { name: 'Replay introduction', exact: true }).click();
  await page.locator('.af-onboarding[open]').waitFor();
  const animationName = await page.locator('.af-onboarding').evaluate(el => getComputedStyle(el).animationName);
  assert.equal(animationName, 'none');
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // 7. Promotional campaign variants
  const variants = [];
  for (const type of ['flash', 'festival', 'featured', 'feature']) {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(`https://welcome.test/?variant=${type}`);
    await page.getByRole('heading', { name: 'Welcome back to ZayloPe!', exact: true }).waitFor();
    await page.waitForTimeout(180);
    const d = await measureModal();
    await verifyFocusTrap('.af-onboarding');
    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(100);
    const mob = await measureModal();
    assert.equal(!d.docOverflow && !mob.docOverflow && !d.scrollable && !mob.scrollable, true);
    await page.getByRole('button', { name: 'Maybe later', exact: true }).click();
    await page.getByText('Variant dismissed').waitFor();
    variants.push({ type, desktop: `${d.modalWidth}x${d.modalHeight}`, mobile320: `${mob.modalWidth}x${mob.modalHeight}` });
  }

  // 8. Shared AffiliateDialog compatibility across ProductDialog, RewardReviewDialog, TutorialGuideDialog
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('https://welcome.test/?dialogs=1');
  const sharedDialogs = [];
  for (const [btnLabel, dialogSelector] of [
    ['Open Product Dialog', 'dialog.zp-product-dialog[open]'],
    ['Open Reward Dialog', 'dialog.reward-review-modal[open]'],
    ['Open Tutorial Dialog', 'dialog.tutorial-guide-dialog[open]'],
  ]) {
    const trigger = page.getByRole('button', { name: btnLabel, exact: true });
    await trigger.focus();
    await trigger.click();
    await page.locator(dialogSelector).waitFor();
    await verifyFocusTrap(dialogSelector);
    await page.keyboard.press('Escape');
    await page.locator(dialogSelector).waitFor({ state: 'detached' });
    const restored = await page.evaluate(expected => document.activeElement?.innerText?.trim() === expected, btnLabel);
    assert.equal(restored, true, `Focus not restored after ${btnLabel}`);
    sharedDialogs.push({ dialog: dialogSelector, focusTrapped: true, escapeRestored: true });
  }

  assert.deepEqual(errors, [], `Console/page errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({ onboardingSteps, responsive, variants, sharedDialogs, errors }, null, 2));
  await browser.close();
} finally {
  await fs.rm(entryHtml, { force: true });
  await fs.rm(entryJsx, { force: true });
  await fs.rm(distDir, { recursive: true, force: true });
}
