export function mergeConfirmedCoupons(serverCoupons, confirmedCoupons) {
  if (!Array.isArray(serverCoupons)) return serverCoupons;
  const serverKeys = new Set(serverCoupons.map(couponKey));
  const seen = new Set(serverKeys);
  const missing = [];

  for (const coupon of confirmedCoupons || []) {
    const key = couponKey(coupon);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    missing.push(coupon);
  }

  return [...missing, ...serverCoupons];
}

export function couponKey(coupon) {
  if (coupon?.id != null) return `id:${coupon.id}`;
  if (coupon?.coupon_code) return `code:${coupon.coupon_code}`;
  return '';
}
