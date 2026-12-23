import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import getRouteLoadingMessage from '../src/Components/Loading/routeLoadingMessage.js';
import {motionKinds,routeLoadingKind} from '../src/Components/Loading/motionAssets.js';

const profileAssetNames = new Set(['profile-loading', 'upload-pending']);

test('all 25 motion assets and 2 profile assets are registered, decorative, local and safe to inline',async()=>{
 assert.equal(Object.keys(motionKinds).length,27);
 const files=await fs.readdir(new URL('../src/assets/motion/',import.meta.url));
 assert.equal(files.filter(f=>f.endsWith('.svg')).length,25);
 for(const name of Object.values(motionKinds)){
  const folder = profileAssetNames.has(name) ? 'profile' : 'motion';
  const svg=await fs.readFile(new URL(`../src/assets/${folder}/${name}.svg`,import.meta.url),'utf8');
  assert.match(svg,/<svg[^>]+viewBox=/);assert.match(svg,/aria-hidden="true"/);
  assert.doesNotMatch(svg,/<script|foreignObject|\bon\w+=|<image|<use|<a\b/i);
  assert.match(svg,/prefers-reduced-motion/);
  if(folder==='motion'&&(name.endsWith('loading')||name==='startup-indicator'))assert.match(svg,new RegExp(`@keyframes zp-${name}`));
 }
});
test('contextual route feedback maps to actual page types without fetching data',()=>{
 for(const [route,kind]of [['store','products'],['flash-deals','deals'],['earnings','earnings'],['activity','activity'],['notifications','notifications'],['account','account'],['support','spinner']])assert.equal(routeLoadingKind(`/dashboard/${route}`),kind);
 for(const [route,label]of [['/','Loading ZayloPe…'],['/about','Loading ZayloPe…'],['/dashboard/earnings','Preparing your workspace…'],['/dashboard/store','Preparing your workspace…'],['/dashboard-preview/earnings','Preparing your workspace…']])assert.equal(getRouteLoadingMessage(route),label);
});
test('shared feedback contains no artificial loading duration or business requests; both layouts contain local Suspense',async()=>{
 const shared=await fs.readFile(new URL('../src/Components/Loading/LoadingFeedback.jsx',import.meta.url),'utf8');
 assert.doesNotMatch(shared,/setTimeout|setInterval|fetch\(|API\.|axios|Math\.random/);
 assert.match(shared,/BrandLogo linked=\{false\}/);
 assert.match(shared,/if \(animated\) return <ZayloPeLoader scope="viewport" label=\{label\} \/>/);
 for(const layout of ['AffiliateDashboardLayout','DashboardPreviewLayout']){
  const s=await fs.readFile(new URL(`../src/Pages/Dashboard/layouts/${layout}.jsx`,import.meta.url),'utf8');
 assert.match(s,/<Suspense fallback=\{<ZayloPeLoader scope="content" label=\{getRouteLoadingMessage\(location\.pathname\)\} \/>\}>/);
 }
 const shell=await fs.readFile(new URL('../src/auth/SessionShell.jsx',import.meta.url),'utf8');
 assert.match(shell,/<AppLoading/);assert.match(shell,/kind=\{unavailable \? 'error' : 'startup'\}/);
 const app=await fs.readFile(new URL('../src/App.jsx',import.meta.url),'utf8');
 assert.doesNotMatch(app,/Suspense fallback=\{<AppLoading/);
 assert.match(app,/<Suspense fallback=\{<RouteLoadingFallback \/>\}>/);
 assert.match(app,/function RouteLoadingFallback\(\)[\s\S]*?useLocation\(\)[\s\S]*?getRouteLoadingMessage\(location\.pathname\)/);
 assert.match(app,/<DashboardStartup>\s*<AffiliateDashboardLayout\s*\/>\s*<\/DashboardStartup>/);
 const loader=await fs.readFile(new URL('../src/Components/ZayloPeLoader.jsx',import.meta.url),'utf8');
 const styles=await fs.readFile(new URL('../src/Components/ZayloPeLoader.css',import.meta.url),'utf8');
 assert.match(loader,/assets\/brand\/zaylope-icon\.svg/);
 assert.match(loader,/width="52" height="52"/);
 assert.match(styles,/width: 96px/);
 assert.match(styles,/animation: zp-brand-loader-rotate 1\.3s linear infinite/);
 assert.match(styles,/transparent calc\(100% - 3\.5px\)/);
 const entry=await fs.readFile(new URL('../index.html',import.meta.url),'utf8');
 assert.match(entry,/rel="preload" as="image" type="image\/svg\+xml" href="\/src\/assets\/brand\/zaylope-icon\.svg"/);
 assert.match(styles,/prefers-reduced-motion: reduce/);
 assert.match(styles,/af-page-content:has\(> \.zp-brand-loader--content\)/);
 const startup=await fs.readFile(new URL('../src/auth/DashboardStartup.jsx',import.meta.url),'utf8');
 assert.match(startup,/<AuthGate protectedRoute loadingFallback=\{null\}/);
 assert.match(startup,/<Suspense fallback=\{null\}/);
 assert.doesNotMatch(startup,/setTimeout|setInterval|\.restore\(|API\./);
});
