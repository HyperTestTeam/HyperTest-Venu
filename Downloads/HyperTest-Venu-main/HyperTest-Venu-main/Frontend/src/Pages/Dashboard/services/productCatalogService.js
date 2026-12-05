import { environment } from '../DashboardCompat';
import { products } from '../mocks/productCatalogMockData.js';
import { buildDemoDestinationUrl } from './demoAffiliateLinkProvider.js';
// There is currently no verified catalog endpoint in the destination API.
export async function loadCatalog({ demoMode = false, mockMode = false } = {}) {
  return demoMode || mockMode ? products : [];
}
export function demoLink(product, trackingCode = '') {
  return buildDemoDestinationUrl({
    productId: product?.id,
    uniqueId: trackingCode || product?.id,
    trackingCode: trackingCode || '',
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    basePath: trackingCode ? '/r' : '/demo/product',
    storeUrl: environment.zayloStoreUrl,
  }) || '';
}
export function validateStoreUrl(value, domains = environment.zayloStoreDomains) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Enter a complete HTTPS product URL.'); }
  const allowed = domains.split(',').map(host => host.trim().toLowerCase()).filter(Boolean);
  if (!allowed.length) throw new Error('Approved Zaylo store domains are not configured. Choose a sample product below to try the demo.');
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowed.includes(url.hostname.toLowerCase()) || !url.pathname.startsWith('/products/') || url.pathname === '/products/') throw new Error('Use an HTTPS /products/ URL from a configured Zaylo store domain.');
  return `${url.origin}${url.pathname}`;
}
