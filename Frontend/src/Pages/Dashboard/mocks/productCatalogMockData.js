export const LEGACY_PRODUCT_ID_MAP = Object.freeze({
  tote: 'ZYL100001',
  headphones: 'ZYL100002',
  bottle: 'ZYL100003',
  lamp: 'ZYL100004',
  speaker: 'ZYL100005',
  planter: 'ZYL100006',
});

export const products = [
  {
    id: 'ZYL100001',
    legacyId: 'tote',
    categoryId: 'CAT_LIFESTYLE',
    category: 'Lifestyle',
    subCategory: 'Bags',
    name: 'Everyday canvas tote',
    slug: 'everyday-canvas-tote',
    sku: 'ZYL-LIF-100001',
    variantId: null,
    assetId: 'tote',
    image: '/affiliate/products/tote.svg',
    price: 699,
    original: 999,
    rate: 8,
    color: '#e9eddf',
    shape: 'bag',
    shares: 128,
  },
  {
    id: 'ZYL100002',
    legacyId: 'headphones',
    categoryId: 'CAT_ELECTRONICS',
    category: 'Electronics',
    subCategory: 'Headphones',
    name: 'Studio wireless headphones',
    slug: 'studio-wireless-headphones',
    sku: 'ZYL-ELC-100002',
    variantId: null,
    assetId: 'headphones',
    image: '/affiliate/products/headphones.svg',
    price: 2499,
    original: 3299,
    rate: 6,
    color: '#eee7f5',
    shape: 'headphones',
    shares: 96,
  },
  {
    id: 'ZYL100003',
    legacyId: 'bottle',
    categoryId: 'CAT_LIFESTYLE',
    category: 'Lifestyle',
    subCategory: 'Drinkware',
    name: 'Insulated everyday bottle',
    slug: 'insulated-everyday-bottle',
    sku: 'ZYL-LIF-100003',
    variantId: null,
    assetId: 'bottle',
    image: '/affiliate/products/bottle.svg',
    price: 899,
    original: 1199,
    rate: 8,
    color: '#e1efec',
    shape: 'bottle',
    shares: 84,
  },
  {
    id: 'ZYL100004',
    legacyId: 'lamp',
    categoryId: 'CAT_HOME',
    category: 'Home',
    subCategory: 'Lighting',
    name: 'Soft glow desk lamp',
    slug: 'soft-glow-desk-lamp',
    sku: 'ZYL-HOM-100004',
    variantId: null,
    assetId: 'lamp',
    image: '/affiliate/products/lamp.svg',
    price: 1599,
    original: 1999,
    rate: 7,
    color: '#f6ecda',
    shape: 'lamp',
    shares: 72,
  },
  {
    id: 'ZYL100005',
    legacyId: 'speaker',
    categoryId: 'CAT_ELECTRONICS',
    category: 'Electronics',
    subCategory: 'Audio',
    name: 'Pocket portable speaker',
    slug: 'pocket-portable-speaker',
    sku: 'ZYL-ELC-100005',
    variantId: null,
    assetId: 'speaker',
    image: '/affiliate/products/speaker.svg',
    price: 1299,
    original: 1799,
    rate: 6,
    color: '#e6e9f3',
    shape: 'speaker',
    shares: 63,
  },
  {
    id: 'ZYL100006',
    legacyId: 'planter',
    categoryId: 'CAT_HOME',
    category: 'Home',
    subCategory: 'Decor',
    name: 'Little green ceramic planter',
    slug: 'little-green-ceramic-planter',
    sku: 'ZYL-HOM-100006',
    variantId: null,
    assetId: 'planter',
    image: '/affiliate/products/planter.svg',
    price: 549,
    original: 799,
    rate: 8,
    color: '#f0e4dc',
    shape: 'plant',
    shares: 51,
  },
  {
    id: 'ZYL100007',
    legacyId: null,
    categoryId: 'CAT_ELECTRONICS',
    category: 'Electronics',
    subCategory: 'Headphones',
    name: 'Studio wireless headphones',
    slug: 'studio-wireless-headphones-mk2',
    sku: 'ZYL-ELC-100007',
    variantId: null,
    assetId: 'headphones',
    image: '/affiliate/products/headphones.svg',
    price: 2999,
    original: 3799,
    rate: 7,
    color: '#eee7f5',
    shape: 'headphones',
    shares: 58,
    description: 'Updated acoustic edition of Studio wireless headphones with extended battery life.',
  },
  {
    id: 'ZYL100008',
    legacyId: null,
    categoryId: 'CAT_ELECTRONICS',
    category: 'Electronics',
    subCategory: 'Headphones',
    name: 'Commuter ANC over-ear headphones',
    slug: 'commuter-anc-over-ear-headphones',
    sku: 'ZYL-ELC-100008',
    variantId: null,
    assetId: 'headphones',
    image: '/affiliate/products/headphones.svg',
    price: 3499,
    original: 4499,
    rate: 7,
    color: '#eee7f5',
    shape: 'headphones',
    shares: 47,
  },
];

const PRODUCT_BY_ID = new Map(products.map(item => [item.id, item]));
const PRODUCT_BY_SLUG = new Map(products.map(item => [item.slug, item]));

export const DASHBOARD_SECTION_PRODUCT_IDS = Object.freeze({
  trending: ['ZYL100001', 'ZYL100002', 'ZYL100003', 'ZYL100004', 'ZYL100005', 'ZYL100006', 'ZYL100007', 'ZYL100008'],
  flashDeals: ['ZYL100002', 'ZYL100003', 'ZYL100004', 'ZYL100005', 'ZYL100007'],
  mostShared: ['ZYL100001', 'ZYL100002', 'ZYL100003', 'ZYL100004', 'ZYL100008'],
  topDeals: ['ZYL100003', 'ZYL100001', 'ZYL100005', 'ZYL100007'],
  bestSellers: ['ZYL100003', 'ZYL100004', 'ZYL100005', 'ZYL100006', 'ZYL100008'],
  pickedForShare: ['ZYL100008', 'ZYL100007', 'ZYL100006', 'ZYL100005', 'ZYL100004', 'ZYL100003', 'ZYL100002', 'ZYL100001'],
});

export function resolveCanonicalProductId(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (Object.hasOwn(LEGACY_PRODUCT_ID_MAP, trimmed)) {
    return LEGACY_PRODUCT_ID_MAP[trimmed];
  }
  return trimmed;
}

export function getProductById(productId, catalog = products) {
  if (typeof productId !== 'string' || !productId.trim()) return null;
  if (catalog === products) {
    return PRODUCT_BY_ID.get(productId.trim()) || null;
  }
  return Array.isArray(catalog) ? catalog.find(item => item.id === productId.trim()) || null : null;
}

export function resolveCatalogProduct(identifier, catalog = products) {
  if (typeof identifier !== 'string' || !identifier.trim()) return null;
  const trimmed = identifier.trim();
  const canonical = resolveCanonicalProductId(trimmed);
  const direct = getProductById(canonical, catalog);
  if (direct) return direct;
  if (catalog === products) {
    return PRODUCT_BY_SLUG.get(trimmed) || null;
  }
  return Array.isArray(catalog)
    ? catalog.find(item => item.id === trimmed || item.legacyId === trimmed || item.slug === trimmed) || null
    : null;
}

export function getProductsByIds(ids, catalog = products) {
  if (!Array.isArray(ids) || !Array.isArray(catalog) || !catalog.length) return [];
  const lookup = catalog === products ? PRODUCT_BY_ID : new Map(catalog.map(item => [item.id, item]));
  const result = [];
  const seen = new Set();
  for (const id of ids) {
    const product = lookup.get(id);
    if (product && !seen.has(product.id)) {
      seen.add(product.id);
      result.push(product);
    }
  }
  return result;
}

export const campaigns = [
  {
    id: 'zaylo-electronics-mega',
    name: 'ZAYLO Electronics Mega Sale',
    category: 'Electronics',
    displayCategory: 'Electronics',
    start: '2026-12-01',
    end: '2026-12-15',
    product: 'ZYL100002',
    actionMode: 'category',
  },
  {
    id: 'zaylo-lifestyle-specials',
    name: 'ZAYLO Lifestyle Specials',
    category: 'Lifestyle',
    displayCategory: 'Lifestyle',
    start: '2026-11-01',
    end: '2026-11-30',
    product: 'ZYL100001',
    actionMode: 'product',
  },
  {
    id: 'zaylo-home-essentials',
    name: 'ZAYLO Home Essentials Sale',
    category: 'Home',
    displayCategory: 'Home & Living',
    start: '2026-10-01',
    end: '2026-10-31',
    product: 'ZYL100004',
    actionMode: 'product',
  },
  {
    id: 'zaylo-weekend-deals',
    name: 'ZAYLO Weekend Deals',
    category: 'Lifestyle',
    displayCategory: 'Selected Products',
    start: '2026-12-05',
    end: '2026-12-07',
    product: 'ZYL100001',
    actionMode: 'product',
  },
  {
    id: 'zaylo-1212-mega',
    name: 'ZAYLO 12.12 Mega Sale',
    category: 'Electronics',
    displayCategory: 'Selected Categories',
    start: '2026-12-12',
    end: '2026-12-12',
    product: 'ZYL100005',
    actionMode: 'product',
  },
  {
    id: 'zaylo-christmas-specials',
    name: 'ZAYLO Christmas Specials',
    category: 'Home',
    displayCategory: 'Festive Collection',
    start: '2026-12-20',
    end: '2026-12-26',
    product: 'ZYL100004',
    actionMode: 'product',
  },
  {
    id: 'zaylo-new-year',
    name: 'ZAYLO New Year Sale',
    category: 'Lifestyle',
    displayCategory: 'Selected Categories',
    start: '2026-12-28',
    end: '2027-01-02',
    product: 'ZYL100003',
    actionMode: 'product',
  },
];

export const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);

export function campaignStatus(campaign, today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) {
  return today < campaign.start ? 'Upcoming' : today > campaign.end ? 'Ended' : 'Live';
}
