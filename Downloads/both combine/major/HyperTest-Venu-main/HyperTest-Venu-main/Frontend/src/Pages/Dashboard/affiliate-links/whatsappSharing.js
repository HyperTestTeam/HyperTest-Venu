import { productMoney as money } from '../product-catalog/components/productPresentation.js';

export function buildWhatsAppMessage(product, affiliateUrl, { isDemo = true } = {}) {
  if (!product || typeof product.name !== 'string' || !product.name.trim()) {
    throw new TypeError('A product name is required to create a WhatsApp message.');
  }
  if (typeof affiliateUrl !== 'string' || !affiliateUrl.trim()) {
    throw new TypeError('A product link is required to create a WhatsApp message.');
  }

  const hasPrice = Number.isFinite(product.price) && product.price >= 0;
  const price = hasPrice
    ? product.priceVerified === true
      ? `Price: ${money(product.price)}.`
      : `Sample price: ${money(product.price)} (illustrative; not a verified offer).`
    : '';

  const linkLine = isDemo
    ? `Demo link (no live affiliate tracking): ${affiliateUrl.trim()}`
    : affiliateUrl.trim();

  return [
    product.name.trim(),
    price,
    linkLine,
  ].filter(Boolean).join('\n');
}

export function buildWhatsAppShareUrl(product, affiliateUrl, options = {}) {
  return `https://wa.me/?text=${encodeURIComponent(buildWhatsAppMessage(product, affiliateUrl, options))}`;
}
