import { affiliatePath, environment } from '../DashboardCompat';
import { products } from '../mocks/productCatalogMockData.js';
// There is currently no verified catalog endpoint in the destination API.
export async function loadCatalog({ demoMode = false, mockMode = false } = {}) {
  return demoMode || mockMode ? products : [];
}
export function demoLink(product) {
  return `${window.location.origin}${affiliatePath('store')}?product=${encodeURIComponent(product.id)}&demo=1`;
}
export function validateStoreUrl(value, domains = environment.zayloStoreDomains) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Enter a complete HTTPS product URL.'); }
  const allowed = domains.split(',').map(host => host.trim().toLowerCase()).filter(Boolean);
  if (!allowed.length) throw new Error('Approved Zaylo store domains are not configured. Choose a sample product below to try the demo.');
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowed.includes(url.hostname.toLowerCase()) || !url.pathname.startsWith('/products/') || url.pathname === '/products/') throw new Error('Use an HTTPS /products/ URL from a configured Zaylo store domain.');
  return `${url.origin}${url.pathname}`;
}
