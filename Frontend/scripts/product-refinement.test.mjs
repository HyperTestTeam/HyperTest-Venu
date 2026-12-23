import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {normalizeApiProduct} from '../src/Pages/Dashboard/services/productCatalogService.js';
import {getProductSpecifications,productPresentation} from '../src/Pages/Dashboard/product-catalog/components/productPresentation.js';
import {parseProductSizes,specificationDisplayValue} from '../src/Pages/Dashboard/product-catalog/components/productSpecificationDisplay.js';

test('size presentation sorts standard sizes, removes duplicates and retains custom systems and units',()=>{
 const raw=' XL, s, M, XL, 42, 38, UK 10, UK 6, 2-3 years, Free Size, One Size, 10 x 20 cm ';
 assert.deepEqual(parseProductSizes(raw),['S','M','XL','38','42','2-3 years','UK 6','UK 10','Free Size','One Size','10 x 20 cm']);
 assert.deepEqual(parseProductSizes(['XXL','XS','XXL','N/A']),['XS','XXL']);
 assert.deepEqual(parseProductSizes(' , ; N/A | —'),[]);
 assert.deepEqual(parseProductSizes('3 years, 6-12 months, 12-18 months, 2 years'),['6-12 months','12-18 months','2 years','3 years']);
 assert.deepEqual(parseProductSizes('3Y, 1Y, 2Y'),['1Y','2Y','3Y']);
 assert.deepEqual(parseProductSizes('Age 3-4, Custom fit, Age 1-2'),['Age 3-4','Custom fit','Age 1-2']);
 assert.equal(raw.includes(' XL, s'),true);
});

test('specifications retain custom units, avoid duplicate aliases and omit unavailable/internal fields',()=>{
 const p={category:'Accessories',name:'watch',qualityFabricType:'N/A',material:'leather',sizes:'N/A',brand:'silk',specifications:[{label:'Material',value:'leather'},{label:'Weight',value:42,unit:'g'},{label:'Model',value:'AB-42 LTE'},{label:'internalId',value:99},{label:'api_token',value:'private'}],attributes:{Warranty:{value:2,unit:'years'},Empty:'unavailable',Capacity:0}};
 const copy=JSON.stringify(p),specs=getProductSpecifications(p);
 assert.equal(specs.filter(s=>/material/i.test(s.key)).length,1);
 assert.equal(specs.find(s=>s.label==='Weight').value,'42 g');
 assert.equal(specs.find(s=>s.label==='Warranty').value,'2 years');
 assert.equal(specs.find(s=>s.label==='Capacity').value,'0');
 assert.ok(!specs.some(s=>/internal|token|empty|size/i.test(s.label)));
 assert.equal(specificationDisplayValue(specs.find(s=>s.key==='material')),'Leather');
 assert.equal(specificationDisplayValue(specs.find(s=>s.key==='brand')),'silk');
 assert.equal(specificationDisplayValue(specs.find(s=>s.label==='Model')),'AB-42 LTE');
 assert.equal(JSON.stringify(p),copy);
 assert.deepEqual(getProductSpecifications({material:'N/A',sizes:' , ',attributes:{Empty:null}}),[]);
});

test('specifications use supplied category/collection and retain numeric and boolean values without fabricated fields',()=>{
 const p=normalizeApiProduct({id:1,product_name:'Fixture',category:'Electronics',collection:{name:'Winter'},attributes:{Weight:0,Empty:'',Waterproof:false}});
 const specs=getProductSpecifications(p);
 assert.equal(specs.find(s=>s.label==='Category').value,'Electronics');
 assert.equal(specs.find(s=>s.label==='Collection').value,'Winter');
 assert.equal(specs.find(s=>s.label==='Weight').value,'0');
 assert.equal(specs.find(s=>s.label==='Waterproof').value,'false');
 assert.ok(!specs.some(s=>['Empty','Material','Size'].includes(s.label)));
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
