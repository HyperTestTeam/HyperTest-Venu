import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {normalizeApiProduct} from '../src/Pages/Dashboard/services/productCatalogService.js';
import {getProductSpecifications,productPresentation} from '../src/Pages/Dashboard/product-catalog/components/productPresentation.js';

test('specifications use supplied category/collection and retain numeric zero without fabricated fields',()=>{
 const p=normalizeApiProduct({id:1,product_name:'Fixture',category:'Electronics',collection:{name:'Winter'},attributes:{Weight:0,Empty:'',Unsupported:false}});
 const specs=getProductSpecifications(p);
 assert.equal(specs.find(s=>s.label==='Category').value,'Electronics');
 assert.equal(specs.find(s=>s.label==='Collection').value,'Winter');
 assert.equal(specs.find(s=>s.label==='Weight').value,'0');
 assert.ok(!specs.some(s=>['Empty','Unsupported','Material','Size'].includes(s.label)));
 assert.deepEqual(getProductSpecifications({}),[]);
});

test('sub-cent earnings round to two decimals, backend values override calculation, missing money stays absent',()=>{
 const p=normalizeApiProduct({id:1,product_name:'Fixture',selling_price:'.01',mrp:1000,commission_type:'Percentage',commission_value:'19.36',status:true,in_stock:true,affiliate_enabled:true});
 assert.equal(productPresentation(p).earnings,'₹0.00');
 assert.equal(productPresentation({...p,backendEarnings:12.34}).earnings,'₹12.34');
 assert.equal(productPresentation({...p,backendEarnings:0}).earnings,'₹0.00');
 assert.equal(productPresentation({...p,price:null,rate:null,commissionValue:null}).earnings,null);
});

test('native sharing uses the confirmed link, handles cancellation quietly and falls back only when needed',async()=>{
 const source=await fs.readFile(new URL('../src/Pages/Dashboard/pages/AffiliateDashboardPage.jsx',import.meta.url),'utf8');
 const start=source.indexOf('  const share = async');
 const body=source.slice(start,source.indexOf('  // =====================================================',start));
 const product={id:'P-1',name:'Selected product',price:0.01};
 const link={status:'ready',url:'https://zaylope.in/r/ZP-MEM-42/AbCdEf123456?product=P-1',isDemo:false};
 for(const outcome of ['success','abort','error','unsupported']){
  const calls=[],fallback=[],notices=[];
  const navigator=outcome==='unsupported'?{}:{share:async data=>{calls.push(data);if(outcome==='abort')throw Object.assign(Error('Cancelled'),{name:'AbortError'});if(outcome==='error')throw Error('Unavailable');}};
  const share=new Function('affiliateLinkService','authContext','money','navigator','notify','setSharing',`${body};return share;`)({getOrCreateLink:()=>assert.fail('Confirmed link must not be recreated')},{},()=> '₹0.01',navigator,n=>notices.push(n),s=>fallback.push(s));
  await share(product,link);
  assert.equal(fallback.length,['error','unsupported'].includes(outcome)?1:0);
  assert.equal(notices.length,0);
  if(calls.length){assert.equal(calls[0].title,product.name);assert.equal(calls[0].url,link.url);assert.ok(calls[0].text.includes('₹0.01'));}
 }
});
