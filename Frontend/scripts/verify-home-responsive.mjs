import { chromium } from 'file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const dist = path.resolve('dist');
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'home.test') return route.abort();
    const file = path.resolve(dist, decodeURIComponent(url.pathname).replace(/^\//, '') || 'index.html');
    if (!file.startsWith(`${dist}${path.sep}`)) return route.abort();
    try {
      const body = await readFile(file);
      const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
      await route.fulfill({ body, contentType: types[path.extname(file)] || 'application/octet-stream' });
    } catch {
      await route.fulfill({ body: await readFile(path.join(dist, 'index.html')), contentType: 'text/html' });
    }
  });

  await page.goto('http://home.test/');
  await page.locator('.hero-art-scene img').waitFor();
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    const height = width <= 430 ? 844 : width <= 1024 ? 768 : 900;
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(120);
    const metrics = await page.evaluate(() => {
      const box = selector => document.querySelector(selector)?.getBoundingClientRect();
      const image = box('.hero-art-scene img');
      const badges = [...document.querySelectorAll('.hero-partner-badge')].map(badge => ({
        rect: badge.getBoundingClientRect(),
        direction: getComputedStyle(badge).flexDirection,
        font: getComputedStyle(badge).fontSize,
        icon: badge.querySelector('svg')?.getBoundingClientRect(),
        text: badge.querySelector('span')?.getBoundingClientRect(),
      }));
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        imageRatio: image.width / image.height,
        imageBottom: image.bottom,
        contentTop: box('.connected-hero-content').top,
        artTop: box('.connected-hero-art').top,
        heading: box('.connected-hero-content h1'),
        primary: box('.connected-hero-primary'),
        secondary: box('.connected-hero-secondary'),
        brandLeft: box('.navbar .zp-brand-logo').left,
        contentLeft: box('.connected-hero-content').left,
        badges,
      };
    });
    assert.equal(metrics.overflow, false, `horizontal overflow at ${width}px`);
    assert.ok(Math.abs(metrics.imageRatio - 922 / 567) < .001, `artwork ratio changed at ${width}px`);
    assert.equal(metrics.badges.length, 2);
    assert.ok(metrics.badges.every(({ rect }) => rect.left >= 0 && rect.right <= width), `badge clipped at ${width}px`);
    assert.ok(Math.abs(metrics.badges[0].rect.top - metrics.badges[1].rect.top) < 1);
    assert.equal(metrics.badges[0].rect.height, metrics.badges[1].rect.height);
    assert.ok(metrics.heading.right <= width + 1 && metrics.primary.right <= width + 1 && metrics.secondary.right <= width + 1);
    assert.ok(Math.abs(metrics.brandLeft - metrics.contentLeft) < 1, `horizontal alignment changed at ${width}px`);
    if (width <= 375) {
      assert.ok(metrics.badges.every(badge => badge.direction === 'column' && badge.font === '11px'));
      assert.ok(metrics.badges.every(badge => Math.abs(badge.rect.width - metrics.badges[0].rect.width) < 1));
      assert.ok(metrics.badges.every(badge => badge.icon.width === 16 && badge.text.height <= 28));
    }
    if (width <= 430) assert.ok(metrics.contentTop < metrics.artTop, `hero order changed at ${width}px`);
    if (width >= 1024) assert.ok(metrics.imageBottom <= height && metrics.primary.bottom <= height, `desktop hero clipped at ${width}px`);
    console.log(`Responsive ${width}px: no overflow; image ratio ${metrics.imageRatio.toFixed(3)}; badges aligned`);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  const featureCards = page.locator('.connected-hero-features li');
  assert.equal(await featureCards.count(), 3);
  const initialCardLayout = await featureCards.evaluateAll(cards => cards.map(card => [card.offsetTop, card.offsetHeight]));
  for (let index = 0; index < 3; index += 1) {
    await featureCards.nth(index).hover();
    await page.waitForTimeout(420);
    const state = await page.evaluate(activeIndex => [...document.querySelectorAll('.connected-hero-features li')].map((card, index) => {
      const icon = card.querySelector('.connected-hero-feature-icon');
      const image = icon.querySelector('img');
      return {
        transform: getComputedStyle(card).transform,
        background: getComputedStyle(card).backgroundColor,
        shadow: getComputedStyle(card).boxShadow,
        iconTransform: getComputedStyle(icon).transform,
        iconBackground: getComputedStyle(icon).backgroundColor,
        iconFilter: getComputedStyle(image).filter,
        layout: [card.offsetTop, card.offsetHeight],
        active: index === activeIndex,
      };
    }), index);
    const hoveredCards = state.filter(card => card.transform !== 'none');
    assert.equal(hoveredCards.length, 1, `only card ${index + 1} should elevate`);
    assert.match(hoveredCards[0].transform, /matrix\([^,]+, 0, 0, [^,]+, 0, -4\)$/);
    assert.equal(hoveredCards[0].background, 'rgb(255, 255, 255)');
    assert.notEqual(hoveredCards[0].shadow, 'none');
    assert.match(hoveredCards[0].iconTransform, /matrix\(1\.1,/);
    assert.equal(hoveredCards[0].iconBackground, 'rgb(7, 86, 62)');
    assert.equal(hoveredCards[0].iconFilter, 'brightness(0) invert(1)');
    assert.deepEqual(state.map(card => card.layout), initialCardLayout);
  }
  await page.mouse.move(0, 0);
  await page.waitForTimeout(420);
  assert.ok(await featureCards.evaluateAll(cards => cards.every(card => getComputedStyle(card).transform === 'none')));

  const heroArtwork = page.locator('.connected-hero-art');
  await heroArtwork.hover();
  await page.waitForTimeout(420);
  assert.equal(await heroArtwork.evaluate(element => getComputedStyle(element).scale), '1.02');
  await page.locator('.connected-hero-primary').hover();
  await page.waitForTimeout(420);
  const primaryHover = await page.locator('.connected-hero-primary').evaluate(element => ({
    transform: getComputedStyle(element).transform,
    arrow: getComputedStyle(element.querySelector('img')).transform,
  }));
  assert.match(primaryHover.transform, /matrix\([^,]+, 0, 0, [^,]+, 0, -2\)$/);
  assert.match(primaryHover.arrow, /matrix\(1, 0, 0, 1, 4, 0\)/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await featureCards.nth(1).hover();
  assert.equal(await featureCards.nth(1).evaluate(element => getComputedStyle(element).transform), 'none');
  assert.equal(await featureCards.nth(1).locator('.connected-hero-feature-icon').evaluate(element => getComputedStyle(element).transform), 'none');
  await heroArtwork.hover();
  assert.equal(await heroArtwork.evaluate(element => getComputedStyle(element).scale), '1');
  await page.locator('.connected-hero-primary').hover();
  assert.equal(await page.locator('.connected-hero-primary img').evaluate(element => getComputedStyle(element).transform), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  await page.locator('.partners-section').scrollIntoViewIfNeeded();
  await page.locator('.partner-logo-image').evaluate(image => image.decode());
  const partner = await page.evaluate(() => {
    const card = document.querySelector('.partner-logo');
    const image = document.querySelector('.partner-logo-image');
    return {
      heading: document.querySelector('#partners-title')?.textContent.trim(),
      subtitle: document.querySelector('.partners-heading p')?.textContent.trim(),
      label: document.querySelector('.partner-label')?.textContent.trim(),
      description: document.querySelector('.partner-description')?.textContent.trim(),
      disclosure: document.querySelector('.partner-eligibility')?.textContent.trim(),
      cardHeight: card.getBoundingClientRect().height,
      source: image.currentSrc,
      natural: [image.naturalWidth, image.naturalHeight],
      objectFit: getComputedStyle(image).objectFit,
      repeatedPeLogo: Boolean(document.querySelector('.partners-section .zp-brand-logo')),
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  assert.equal(partner.heading, 'Partnered with ZAYLO');
  assert.equal(partner.subtitle, 'Discover. Share. Earn together.');
  assert.equal(partner.label, 'Our E-commerce Partner');
  assert.equal(partner.description, 'Explore products from ZAYLO, share affiliate links through ZayloPe and earn rewards on eligible purchases.');
  assert.match(partner.disclosure, /eligibility|qualifying purchases/i);
  assert.deepEqual(partner.natural, [1672, 941]);
  assert.equal(partner.objectFit, 'contain');
  assert.equal(partner.repeatedPeLogo, false);
  assert.equal(partner.overflow, false);
  assert.ok(partner.cardHeight < 330, `partner card remained oversized (${partner.cardHeight}px)`);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.hero-art-scene').scrollIntoViewIfNeeded();
  const ripples = page.locator('.hero-link-ripple');
  assert.equal(await ripples.count(), 2);
  const timing = await ripples.evaluateAll(nodes => nodes.map(node => ({
    duration: getComputedStyle(node).animationDuration,
    delay: getComputedStyle(node).animationDelay,
    stroke: getComputedStyle(node).stroke,
    mask: node.parentElement.getAttribute('mask'),
  })));
  assert.ok(timing.every(ripple => ripple.duration === '2.4s'));
  assert.ok(timing.some(ripple => ripple.delay === '-1.2s'));
  assert.ok(timing.every(ripple => ripple.stroke === 'rgb(214, 163, 44)'));
  assert.ok(timing.every(ripple => ripple.mask));
  assert.equal(await page.locator('.hero-link-control').getAttribute('title'), null);
  assert.equal(await page.locator('.hero-link-control').getAttribute('aria-label'), 'Explore how it works');
  await page.locator('.hero-link-control').click();
  assert.equal(await page.locator('.connected-hero-art').getAttribute('data-step'), 'shop');
  await page.waitForTimeout(1950);
  assert.equal(await page.locator('.connected-hero-art').getAttribute('data-step'), 'idle');

  await page.goto('http://home.test/');
  await page.locator('.connected-hero-primary').click();
  await page.waitForURL('**/register');
  assert.equal(new URL(page.url()).pathname, '/register');
  await page.goto('http://home.test/');
  await page.locator('.register-nav-btn').click();
  await page.waitForURL('**/register');
  assert.equal(new URL(page.url()).pathname, '/register');
  await page.goto('http://home.test/');
  await page.locator('.login-nav-btn').click();
  await page.waitForURL('**/login');
  assert.equal(new URL(page.url()).pathname, '/login');
  await page.goto('http://home.test/');
  await page.locator('.connected-hero-secondary').click();
  await page.waitForURL('**/how-it-works');
  assert.equal(await page.locator('.active-nav-link .pill-label-default').innerText(), 'How It Works');

  await page.goto('http://home.test/');
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.waitForTimeout(150);
  const homeScroll = await page.evaluate(() => window.scrollY);
  await page.locator('.nav-link[href="/how-it-works"]').click();
  await page.waitForURL('**/how-it-works');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.active-nav-link .pill-label-default').innerText(), 'How It Works');
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  await page.goBack();
  await page.waitForTimeout(350);
  assert.equal(await page.locator('.active-nav-link .pill-label-default').innerText(), 'Home');
  assert.ok(Math.abs(await page.evaluate(() => window.scrollY) - homeScroll) <= 2, 'Back navigation restores the Home scroll position');

  await page.locator('#calculator-title').scrollIntoViewIfNeeded();
  assert.equal(await page.locator('.active-nav-link .pill-label-default').innerText(), 'Home');
  await page.goto('http://home.test/#calculator-title');
  await page.waitForTimeout(250);
  assert.equal(await page.locator('.active-nav-link .pill-label-default').innerText(), 'Home');

  for (const [route, label] of [['about', 'About Us'], ['how-it-works', 'How It Works'], ['membership', 'Membership']]) {
    await page.goto(`http://home.test/${route}`);
    assert.equal(await page.locator('.active-nav-link .pill-label-default').innerText(), label);
  }
  await page.goBack();
  assert.equal(await page.locator('.active-nav-link .pill-label-default').innerText(), 'How It Works');
  await page.goForward();
  assert.equal(await page.locator('.active-nav-link .pill-label-default').innerText(), 'Membership');

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('http://home.test/');
  await page.locator('.menu-toggle').click();
  assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'), 'true');
  await page.locator('.nav-menu-group a').nth(1).click();
  assert.equal(await page.locator('.active-nav-link .pill-label-default').innerText(), 'About Us');
  assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'), 'false');
  await page.goto('http://home.test/');
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.waitForTimeout(180);
  const floating = await page.evaluate(() => {
    const button = document.querySelector('.back-to-top');
    const rect = button.getBoundingClientRect();
    const blocked = [...document.querySelectorAll('.navbar-wrapper, .connected-hero-primary, .connected-hero-secondary, .hero-link-control, .hero-brand-badges, .connected-hero-features, .partners-section .partner-logo')]
      .filter(node => node.getClientRects().length)
      .some(node => { const other = node.getBoundingClientRect(); return rect.left < other.right && rect.right > other.left && rect.top < other.bottom && rect.bottom > other.top; });
    return { visible: getComputedStyle(button).visibility === 'visible', blocked, overflow: document.documentElement.scrollWidth > innerWidth };
  });
  assert.equal(floating.visible, true);
  assert.equal(floating.blocked, false);
  assert.equal(floating.overflow, false);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.locator('.hero-art-effects').evaluate(element => getComputedStyle(element).display), 'none');
  assert.deepEqual(errors, []);
  console.log('PASS: partner logo/card, gold ripple, mobile layout, navbar routes/history, sticky hashes, Back to Top, reduced motion, and no page errors');
} finally {
  await browser.close();
}
