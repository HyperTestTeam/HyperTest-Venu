export const normalizeSearchText = value => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

export function isCatalogProductEligible(product) {
  return Boolean(product?.isApiProduct && product.status === 'active'
    && product.inStock === true && product.affiliateEligible === true
    && Number.isFinite(product.stockQuantity) && product.stockQuantity > 0
    && Number.isFinite(product.sellingPrice) && product.sellingPrice > 0
    && Number.isFinite(product.price) && product.price > 0);
}

function isWithinOptionalWindow(startRaw, endRaw, now = Date.now()) {
  const start = startRaw ? Date.parse(startRaw) : null;
  const end = endRaw ? Date.parse(endRaw) : null;
  if ((start !== null && !Number.isFinite(start)) || (end !== null && !Number.isFinite(end))) return false;
  if (start !== null && end !== null && start >= end) return false;
  return (start === null || now >= start) && (end === null || now < end);
}

export function isActiveFlashDeal(product, now = Date.now()) {
  if (!product?.isFlashDeal) return false;
  if (product.flashDealPrice !== null && product.flashDealPrice !== undefined
    && (!Number.isFinite(product.flashDealPrice) || product.flashDealPrice <= 0)) return false;
  return isWithinOptionalWindow(product.flashDealStart, product.flashDealEnd, now);
}

export function isActiveTopDeal(product, now = Date.now()) {
  if (!product?.isTodayTopDeal) return false;
  return isWithinOptionalWindow(product.topDealStart, product.topDealEnd, now);
}
