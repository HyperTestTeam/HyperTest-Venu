import { chromium } from 'file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

for (const factor of [0.8, 1, 1.25, 1.5]) {
  const dir = await mkdtemp(join(tmpdir(), 'zp-zoom-'));
  await mkdir(join(dir,'Default'));
  const level = Math.log(factor)/Math.log(1.2);
  await writeFile(join(dir,'Default','Preferences'),JSON.stringify({partition:{default_zoom_level:{x:level}}}));
  const browser = await chromium.launchPersistentContext(dir,{channel:'chrome',viewport:null,args:['--window-size=1440,900']});
  try {
    const page = browser.pages()[0];
    await page.goto('http://localhost:5173/dashboard-preview/notifications');
    await page.locator('.nc-row').first().waitFor({timeout:7000});
    await page.locator('.af-earnings-trigger').click();
    await page.waitForTimeout(240);
    const dimensions = await page.evaluate(()=>[innerWidth,devicePixelRatio,document.documentElement.scrollWidth]);
    const edges = await page.evaluate(()=>{ const t=document.querySelector('.af-earnings-trigger').getBoundingClientRect(), p=document.querySelector('.af-popover-earnings').getBoundingClientRect(); return [t.left,t.right,t.bottom,p.left,p.right,p.top]; });
    console.log(factor,dimensions,edges);
    assert.ok(Math.abs(edges[5]-edges[2]-8)<1);
    assert.ok(Math.abs(edges[4]-edges[1])<1);
    if(dimensions[0]>=1280) assert.ok(Math.abs(edges[3]-edges[0])<1);
    assert.ok(Math.abs(dimensions[1] - factor) < 0.01);
    assert.ok(dimensions[2]<=dimensions[0]);
  } finally { await browser.close(); }
}
