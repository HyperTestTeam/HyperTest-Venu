import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import('file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const catalogPage = process.env.CATALOG_QA_PAGE || 'store';
const output = new URL(`../design/catalog-shared-qa/${catalogPage}/`, import.meta.url);
const searchLabels = {store:'Search Store products','flash-deals':'Search Flash Deals','most-shared':'Search Most Shared Deals','top-deals':'Search Today\u2019s Top Deals','smart-affiliate':'Search smart picks'};
await mkdir(output, { recursive: true });
const report = { viewports: [], interactions: [], errors: [], consoleErrors: [] };
try {
  const page = await browser.newPage();
  // Controlled catalog fixture only in this QA browser; long labels exercise wrapping.
  const categoryNames = ['Fashion and apparel with a long category name', 'Electronics', 'Accessories', 'Footwear', 'Home & Living', 'Seasonal collection', 'Single child collection'];
  const products = Array.from({length:123},(_,i)=>({id:i+1,product_id:`QA-${i}`,product_name:`QA product ${i}`,category:categoryNames[Math.floor(i/21)],subcategory:Math.floor(i/21) === 1 || Math.floor(i/21) === 5 ? '' : i%2?'Everyday essentials':'Special occasions',selling_price:String(25+i),stock_quantity:100,status:true,in_stock:true,affiliate_enabled:true,is_flash_deal:true,is_today_top_deal:true,share_count:10}));
  products.push({id:124,product_id:'QA-single',product_name:'Single child product',category:categoryNames[6],subcategory:'Only child',selling_price:'10',stock_quantity:100,status:true,in_stock:true,affiliate_enabled:true,is_flash_deal:true,is_today_top_deal:true,share_count:10});
  await page.route('**/api/products/**', route => route.fulfill({ json: products }));
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push({ text: message.text(), url: message.location().url }); });
  await page.goto(process.env.STORE_QA_URL || `http://127.0.0.1:5175/dashboard-preview/${catalogPage}`);
  await page.locator('.zs-category-trigger').waitFor();
  await page.locator('.zs-category-menu-group').first().waitFor({state:'attached'});
  assert.equal(await page.locator('.zs-heading-count, .zs-heading-row').count(), 0);
  for (const width of [320, 360, 375, 390, 430, 600, 768, 820, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: width === 320 ? 464 : 1024 });
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForFunction(()=>{
      const grid=document.querySelector('.zs-grid');
      if(!grid) return false;
      const bounds=JSON.stringify(grid.getBoundingClientRect().toJSON());
      if(grid.dataset.qaBounds!==bounds){grid.dataset.qaBounds=bounds;grid.dataset.qaStableSince=String(performance.now());return false;}
      return performance.now()-Number(grid.dataset.qaStableSince)>500;
    });
    const result = await page.evaluate(() => {
      const selectors = ['.zs-category-trigger', '.zs-search', '.zs-filter-button', '.zs-sort-control'];
      const boxes = selectors.map(selector => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return { selector, x:r.x, y:r.y, right:r.right, bottom:r.bottom, width:r.width, height:r.height };
      });
      const overlaps = boxes.flatMap((a,i) => boxes.slice(i+1).filter(b => Math.min(a.right,b.right)-Math.max(a.x,b.x)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>1).map(b => [a.selector,b.selector]));
      return { width:innerWidth, overflow:document.documentElement.scrollWidth > innerWidth, overlaps, boxes };
    });
    assert.deepEqual(result.overlaps, [], `overlap at ${width}`);
    assert.equal(result.overflow, false, `overflow at ${width}`);
    report.viewports.push(result);
    const gridBefore=await page.locator('.zs-grid').boundingBox();
    await page.locator('.zs-category-trigger').press('ArrowDown');
    await page.locator('.zs-category-menu').waitFor({ state:'visible' });
    const bounds = await page.locator('.zs-category-menu').boundingBox();
    const trigger = await page.locator('.zs-category-trigger').boundingBox();
    assert.ok(Math.abs(bounds.width-trigger.width)<=1, `Menu matches trigger width at ${width}`);
    assert.ok(Math.abs(bounds.x-trigger.x)<=1, `Menu matches trigger left at ${width}`);
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
    assert.ok(bounds.y + bounds.height <= page.viewportSize().height + 1);
    assert.ok(bounds.height <= 400);
    assert.deepEqual(await page.locator('.zs-grid').boundingBox(),gridBefore,`Grid stable when opening at ${width}`);
    const toolbarAfter=await page.evaluate(()=>['.zs-category-trigger','.zs-search','.zs-filter-button','.zs-sort-control'].map(selector=>{
      const r=document.querySelector(selector).getBoundingClientRect();
      return {selector,x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};
    }));
    assert.deepEqual(toolbarAfter,result.boxes,`Toolbar stable when opening at ${width}`);
    assert.equal(await page.locator('.zs-category-menu').evaluate(menu=>[menu,...menu.querySelectorAll('*')].filter(el=>['auto','scroll'].includes(getComputedStyle(el).overflowY)).length),1);
    assert.equal(await page.locator('.zs-category-menu .lucide-check, .zs-category-menu .zs-category-indicator, .zs-category-menu .zs-category-parent-check').count(),0);
    const geometry = await page.locator('.zs-category-menu').evaluate(menu=>{
      const style=getComputedStyle(menu);
      const all=menu.querySelector('.zs-category-option');
      const area=menu.querySelector('.zs-category-menu-scroll');
      const last=area.lastElementChild;
      area.scrollTop=area.scrollHeight;
      const bottom=last.getBoundingClientRect().bottom;
      const menuBottom=area.getBoundingClientRect().bottom;
      return {padding:style.padding,gap:style.gap,lastVisible:bottom<=menuBottom+1,columns:getComputedStyle(all).gridTemplateColumns.split(' ').length,allHeight:all.getBoundingClientRect().height};
    });
    assert.equal(geometry.padding,'8px'); assert.equal(geometry.gap,'4px');
    assert.equal(geometry.columns,2); assert.equal(geometry.allHeight,48);
    assert.equal(geometry.lastVisible,true,`Last category fully reachable at ${width}`);
    if([320,1440].includes(width)) await page.screenshot({path:new URL(`after-last-row-${width}.png`,output).pathname.replace(/^\/(\w:)/,'$1')});
    await page.locator('.zs-category-menu-scroll').evaluate(el=>{el.scrollTop=0;});
    const partialBottomRows = await page.locator('.zs-category-menu').evaluate(menu=>{
      const bottom=menu.querySelector('.zs-category-menu-scroll').getBoundingClientRect().bottom;
      return [...menu.querySelectorAll('.zs-category-menu-row, .zs-category-option')].filter(el=>{
        const r=el.getBoundingClientRect(); return r.height>0 && r.top<bottom-1 && r.bottom>bottom+1;
      }).length;
    });
    assert.equal(partialBottomRows,0,`Initial bottom edge ends on a full row at ${width}`);
    assert.equal(await page.locator('.zs-category-picker [title]').count(),0);
    assert.equal(await page.locator('.zs-category-trigger > .lucide-chevron-up').count(), 1);
    const metrics = await page.locator('.zs-category-expand').evaluateAll(nodes => nodes.map(el => {
      const r = el.getBoundingClientRect(); const svg = el.querySelector('svg').getBoundingClientRect();
      return {width:r.width,height:r.height,right:r.right,svgWidth:svg.width,svgHeight:svg.height};
    }));
    assert.ok(metrics.every(m => m.width >= 44 && m.height >= 44 && m.svgWidth === 18 && m.svgHeight === 18));
    assert.ok(metrics.every(m => Math.abs(m.right - metrics[0].right) < 1));
    assert.equal(await page.locator('.zs-category-expand[aria-expanded="false"] > .lucide-chevron-right').count(), 5);
    const icons = ['shirt','smartphone','watch','footprints','armchair','package','package'];
    for (let i=0;i<categoryNames.length;i++) {
      const group = page.locator('.zs-category-menu-group').filter({has:page.locator('.zs-category-label',{hasText:categoryNames[i]})});
      const icon = group.locator(`svg.lucide-${icons[i]}`).first();
      const size = await icon.boundingBox(); assert.equal(size.width,20); assert.equal(size.height,20);
      assert.equal(await icon.getAttribute('stroke-width'),'2');
    }
    assert.equal(await page.locator('.zs-category-menu-group').filter({has:page.locator('.zs-category-label',{hasText:'Electronics'})}).locator('.zs-category-expand, .zs-category-indicator').count(),0);
    if(width===1440) await page.locator('.zs-category-menu').screenshot({path:new URL('after-dropdown-desktop.png',output).pathname.replace(/^\/(\w:)/,'$1')});
    if ([320,768,1440].includes(width)) await page.screenshot({ path:new URL(`after-${width}.png`,output).pathname.replace(/^\/(\w:)/,'$1') });
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement?.matches('.zs-category-trigger'));
    assert.equal(await page.locator('.zs-category-trigger').evaluate(el=>el===document.activeElement),true);
  }
  await page.setViewportSize({width:1440,height:1024});
  await page.locator('.zs-category-trigger').click();
  const firstParent=page.locator('.zs-category-option-main').first();
  await firstParent.hover();
  await page.waitForFunction(()=>{
    const row=document.querySelector('.zs-category-menu-row:hover');
    return row && getComputedStyle(row).backgroundColor==='rgb(248, 250, 252)';
  });
  const hoverBackground=await firstParent.evaluate(el=>getComputedStyle(el.closest('.zs-category-menu-row')).backgroundColor);
  assert.equal(hoverBackground,'rgb(248, 250, 252)');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await firstParent.evaluate(el=>el===document.activeElement),true);
  const focusStyle=await firstParent.evaluate(el=>({style:getComputedStyle(el).outlineStyle,width:parseFloat(getComputedStyle(el).outlineWidth)}));
  assert.equal(focusStyle.style,'solid'); assert.ok(focusStyle.width>=2);
  await page.screenshot({path:new URL('after-focus-desktop.png',output).pathname.replace(/^\/(\w:)/,'$1')});
  await page.locator('.zs-category-menu .zs-category-option').first().hover();
  assert.equal(await page.locator('.zs-category-menu .zs-category-option').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(236, 253, 245)');
  report.interactions.push('Neutral parent hover, visible keyboard focus outline, selected styling preserved on hover');
  const expand = page.locator('.zs-category-expand').first();
  if (await expand.count()) {
    await expand.click();
    assert.equal(await expand.getAttribute('aria-expanded'),'true');
    assert.equal(await expand.locator('.lucide-chevron-down').count(),1);
    assert.equal(new URL(page.url()).searchParams.has('category'),false);
    await page.locator('.zs-category-submenu').first().waitFor();
    assert.equal(await page.locator('.zs-menu-count').count(),0);
    await page.screenshot({path:new URL('after-expanded-desktop.png',output).pathname.replace(/^\/(\w:)/,'$1')});
    await expand.click();
    assert.equal(await expand.getAttribute('aria-expanded'),'false');
    report.interactions.push('Expand and collapse independently of selection');
  }
  // Opening a sibling must collapse the previous branch without changing filtering.
  await expand.click();
  await page.locator('.zs-category-expand').nth(1).click();
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('.zs-category-expand[aria-expanded="true"]').count(),1);
  assert.equal(new URL(page.url()).searchParams.has('category'),false);
  const nestedMetrics = await page.locator('.zs-category-submenu:not([hidden]) .zs-category-suboption').evaluateAll(nodes=>nodes.map(el=>({
    height:el.getBoundingClientRect().height,
    font:getComputedStyle(el).fontSize,
    markers:el.querySelectorAll('.zs-subcategory-marker').length,
  })));
  assert.ok(nestedMetrics.every(m=>m.height===44 && m.font==='13px' && m.markers===0));
  const guide = await page.locator('.zs-category-submenu:not([hidden])').evaluate(el=>getComputedStyle(el).borderInlineStartWidth);
  const nestedLayout=await page.locator('.zs-category-submenu:not([hidden]) .zs-category-suboption').first().evaluate(el=>({padding:getComputedStyle(el).paddingInlineStart,columns:getComputedStyle(el).gridTemplateColumns.split(' ').length}));
  assert.equal(nestedLayout.padding,'12px'); assert.equal(nestedLayout.columns,1);
  await page.locator('.zs-category-trigger').hover();
  assert.equal(await page.locator('.zs-category-menu-row:has(.zs-category-expand[aria-expanded="true"])').evaluate(el=>getComputedStyle(el).fontWeight),'400');
  assert.equal(guide,'1px');
  await page.locator('.zs-category-menu .zs-category-option').first().click();
  await page.locator('.zs-category-trigger').click();
  assert.equal(await page.locator('.zs-category-expand[aria-expanded="true"]').count(),0);
  report.interactions.push('Single-expansion accordion; All products resets expansion; 44px nested rows, smaller text and hierarchy guide');
  const category = page.locator('.zs-category-menu-group .zs-category-menu-row > button:first-child').first();
  await category.click();
  await page.locator('.zs-category-menu').waitFor({state:'hidden'});
  await page.locator('.zs-category-trigger').click();
  await page.locator('.zs-category-menu-group [aria-pressed="true"]').first().waitFor();
  assert.ok(await page.locator('.zs-category-menu-row:has(.is-selected) .zs-category-expand').count());
  assert.equal(await page.locator('.zs-category-option-main.is-selected .lucide-check').count(),0);
  assert.equal(await page.locator('.zs-category-option-main.is-selected').evaluate(el=>getComputedStyle(el).fontWeight),'500');
  report.interactions.push('One internal scroll container; last category fully reachable; no partial initial bottom rows; stable grid and toolbar at all widths');
  report.interactions.push('Selection updates state and retains independent expansion control', 'ArrowDown opens menu; Escape restores trigger focus at every viewport');
  await page.keyboard.press('Escape');
  for (let index = 0; index < 2; index++) {
    await page.locator('.zs-category-trigger').click();
    if (!await page.locator('.zs-category-suboption').first().isVisible()) await page.locator('.zs-category-expand').first().click();
    const option = page.locator('.zs-category-suboption').nth(index);
    const name = await option.locator('.zs-category-label').textContent();
    await option.click();
    await page.waitForFunction(expected=>document.querySelector('.zs-category-trigger-label')?.textContent===expected, `${categoryNames[0]} / ${name}`);
    assert.ok(new URL(page.url()).searchParams.has('subcategory'));
    await page.locator('.zs-category-trigger').click();
    assert.equal(await page.locator('.zs-category-suboption[aria-pressed="true"] .zs-category-label').textContent(), name);
    assert.equal(await page.locator('.zs-menu-count, .zs-sub-count').count(), 0);
    await page.keyboard.press('Escape');
  }
  await page.locator('.zs-category-trigger').click();
  await page.locator('.zs-category-menu .zs-category-option').first().click();
  assert.equal(new URL(page.url()).searchParams.has('category'), false);
  for (let categoryIndex = 0; categoryIndex < categoryNames.length; categoryIndex++) {
    await page.locator('.zs-category-trigger').click();
    const group = page.locator('.zs-category-menu-group').nth(categoryIndex);
    await group.locator('.zs-category-option-main, .zs-category-option').first().click();
    await page.waitForFunction(name=>document.querySelector('.zs-category-trigger-label')?.textContent===name,categoryNames[categoryIndex]);
    const selectedCategory = new URL(page.url()).searchParams.get('category');
    assert.ok(selectedCategory);
    await page.locator('.zs-category-trigger').click();
    assert.equal(await group.locator('[aria-pressed="true"]').count(),1);
    assert.equal(await group.locator('.lucide-check').count(),0);
    const expansion = group.locator('.zs-category-expand');
    if (await expansion.count()) {
      if (await expansion.getAttribute('aria-expanded') !== 'true') await expansion.press('Space');
      assert.equal(new URL(page.url()).searchParams.get('category'), selectedCategory);
      const subs = group.locator('.zs-category-suboption');
      for (let subIndex = 0; subIndex < await subs.count(); subIndex++) {
        const label = await subs.nth(subIndex).locator('.zs-category-label').textContent();
        await subs.nth(subIndex).press('Enter');
        await group.locator('.zs-category-suboption[aria-pressed="true"] .zs-category-label').filter({hasText:label}).waitFor({state:'attached'});
        await page.locator('.zs-category-trigger').click();
        assert.equal(await group.locator('.zs-category-suboption[aria-pressed="true"] .zs-category-label').textContent(),label);
        assert.equal(new URL(page.url()).searchParams.get('category'), selectedCategory);
        assert.equal(await page.locator('.zs-category-expand[aria-expanded="true"]').count(),1);
        assert.equal(await expansion.getAttribute('aria-expanded'),'true');
        const visible = await group.locator('.zs-category-suboption[aria-pressed="true"]').evaluate(el=>{
          const r=el.getBoundingClientRect(),menu=el.closest('.zs-category-menu-scroll').getBoundingClientRect();
          return r.top>=menu.top && r.bottom<=menu.bottom;
        });
        assert.equal(visible,true);
        assert.equal(await group.locator('.zs-category-option-main').getAttribute('aria-pressed'),'false');
        assert.equal(await group.locator('.zs-category-parent-check').count(),0);
        assert.equal(await group.locator('.is-selected').count(),1);
        const expectedPath = `${categoryNames[categoryIndex]} / ${label}`;
        assert.equal(await page.locator('.zs-category-trigger-label').textContent(),expectedPath);
        assert.equal(await page.locator('.zs-category-trigger').getAttribute('aria-label'),`Category: ${expectedPath}`);
        assert.equal(await group.locator('.zs-category-menu-row').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');


      }
    } else assert.equal(await group.locator('.lucide-chevron-right, .lucide-chevron-down').count(),0);
    await page.keyboard.press('Escape');
  }
  for (const width of [320,375,390,768,1024,1280,1440,1920]) {
    await page.setViewportSize({width,height:width===320?464:1024});
    await page.locator('.zs-category-trigger').click();
    const group = page.locator('.zs-category-menu-group').nth(4);
    await group.locator('.zs-category-option-main').click();
    await page.waitForFunction(()=>document.querySelector('.zs-category-trigger-label')?.textContent==='Home & Living');
    await page.locator('.zs-category-trigger').click();
    const control=group.locator('.zs-category-expand');
    if(await control.getAttribute('aria-expanded')!=='true') await control.click();
    const selectionScrollBefore=await page.evaluate(()=>scrollY);
    await group.locator('.zs-category-suboption').last().click();
    await page.waitForFunction(()=>document.querySelector('.zs-category-trigger-label')?.textContent==='Home & Living / Special occasions');
    await page.locator('.zs-category-trigger').click();
    assert.equal(await page.evaluate(()=>scrollY),selectionScrollBefore,`No page scroll after selection at ${width}`);
    const selected=group.locator('.zs-category-suboption[aria-pressed="true"]');
    await selected.waitFor();
    const geometry=await selected.evaluate(el=>{
      const r=el.getBoundingClientRect(),menu=el.closest('.zs-category-menu-scroll').getBoundingClientRect();
      return {top:r.top,bottom:r.bottom,menuTop:menu.top,menuBottom:menu.bottom};
    });
    assert.ok(geometry.top>=geometry.menuTop && geometry.bottom<=geometry.menuBottom,`Selected child visible at ${width}`);
    assert.equal(await page.locator('.zs-category-expand[aria-expanded="true"]').count(),1);
    const scrollWidth=await page.locator('.zs-category-menu-scroll').evaluate(el=>getComputedStyle(el,'::-webkit-scrollbar').width);
    assert.equal(scrollWidth,'5px');
    assert.equal(await group.locator('.zs-category-option-main').getAttribute('aria-pressed'),'false');
    assert.equal(await page.locator('.zs-category-menu [aria-pressed="true"]').count(),1);
    assert.equal(await page.locator('.zs-category-trigger > .lucide-armchair').count(),1);
    const path='Home & Living / Special occasions';
    assert.equal(await page.locator('.zs-category-trigger-label').textContent(),path);
    assert.equal(await page.locator('.zs-category-trigger').getAttribute('aria-label'),`Category: ${path}`);
    const labelStyle=await page.locator('.zs-category-trigger-label').evaluate(el=>({overflow:el.scrollWidth>el.clientWidth,textOverflow:getComputedStyle(el).textOverflow}));
    assert.equal(labelStyle.textOverflow,'ellipsis');
    if([1280,1440].includes(width)) assert.equal(labelStyle.overflow,true);

    if([320,375,1440].includes(width)) await page.screenshot({path:new URL(`after-selected-${width}.png`,output).pathname.replace(/^\/(\w:)/,'$1')});
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({width:1440,height:1024});
  report.interactions.push('Selected child only highlighted; full accessible trigger path with ellipsis and parent icon; one open branch at all eight requested widths; 5px scrollbar');
  await page.locator('.zs-category-trigger').click();
  await page.locator('.zs-category-menu .zs-category-option').first().click();
  await page.locator('.zs-category-trigger').click();
  await page.locator('.zs-search input').click();
  assert.equal(await page.locator('.zs-category-trigger').getAttribute('aria-expanded'),'false');
  await page.locator('.zs-category-trigger').focus();
  const scrollBefore = await page.evaluate(()=>({document:scrollY,dashboard:document.querySelector('.af-dashboard-scroll')?.scrollTop||0}));
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.zs-category-menu .zs-category-option').first().evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.zs-category-trigger').evaluate(el=>el===document.activeElement),true);
  const scrollAfter = await page.evaluate(()=>({document:scrollY,dashboard:document.querySelector('.af-dashboard-scroll')?.scrollTop||0}));
  assert.deepEqual(scrollAfter,scrollBefore);
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.locator('.zs-category-trigger').click();
  assert.equal(await page.locator('.zs-category-expand svg').first().evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion:'no-preference' });
  report.interactions.push('All seven fixture categories and all nine subcategories; leaf selection; selected parent emphasis plus expansion; Space, Enter, Tab; outside dismissal; reduced motion');
  const search = page.getByRole('searchbox', { name: searchLabels[catalogPage] });
  await search.fill('QA product 122');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('q') === 'QA product 122');
  await page.locator('.zp-product-title').filter({hasText:'QA product 122'}).waitFor();
  await search.fill('');
  await page.waitForFunction(() => !new URL(location.href).searchParams.has('q') && document.querySelectorAll('.zs-grid > article').length === 9);
  await page.locator('.zs-sort-trigger').click();
  await page.locator('.zs-sort-option[data-sort-value="high"]').click();
  await page.waitForFunction(()=>document.querySelector('.zp-product-title')?.textContent==='QA product 122');
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await page.waitForFunction(() => new URL(location.href).searchParams.get('page') === '2');
  await page.locator('.zs-filter-button').click();
  const categories = page.locator('.zs-filter-section').first();
  assert.equal(await categories.locator('.zs-facet-count').count(), 0);
  await categories.locator('input[type="checkbox"]').first().check();
  await page.locator('.zs-filter-apply').click();
  await page.waitForFunction(() => new URL(location.href).searchParams.has('category'));
  report.interactions.push('Category filter applied; search result and descending price order verified; next-page navigation');
  const largePage = await browser.newPage();
  largePage.on('pageerror', error=>report.errors.push(error.message));
  const largeProducts=[...products,...Array.from({length:8},(_,i)=>({...products[0],id:200+i,product_id:`QA-extra-${i}`,category:`Dynamic category ${i}`,subcategory:'One child'}))];
  await largePage.route('**/api/products/**', route=>route.fulfill({json:largeProducts}));
  await largePage.goto(process.env.STORE_QA_URL || `http://127.0.0.1:5175/dashboard-preview/${catalogPage}`);
  await largePage.locator('.zs-view-all-cats-btn').waitFor({state:'attached'});
  await largePage.locator('.zs-category-trigger').click();
  await largePage.locator('.zs-view-all-cats-btn').click();
  const dialog=largePage.locator('.zs-catalog-categories-dialog');
  await dialog.waitFor();
  assert.equal(await dialog.locator('.zs-cat-count').count(),0);
  await dialog.locator('.zs-all-cat-subs button').first().click();
  await dialog.waitFor({state:'hidden'});
  await largePage.locator('.zs-category-trigger').click();
  await largePage.locator('.zs-view-all-cats-btn').click();
  await dialog.waitFor();
  assert.equal(await dialog.locator('.zs-all-cat-btn.is-selected').count(),0);
  await dialog.locator('.zs-all-cat-subs button[aria-pressed="true"]').waitFor();
  assert.equal(await dialog.locator('.lucide-check').count(),0);
  await largePage.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await largePage.close();
  report.interactions.push('Large dynamic catalog: existing All categories dialog selects and identifies only the actual child, without product counts or checkmarks');
  assert.deepEqual(report.errors,[]);
  await writeFile(new URL('report.json',output),JSON.stringify(report,null,2));
  console.log(JSON.stringify({catalogPage,viewports:report.viewports.length,interactions:report.interactions,errors:report.errors,consoleErrors:report.consoleErrors}));
} finally { await browser.close(); }

