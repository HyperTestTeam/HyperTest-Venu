import { campaigns, campaignStatus } from '../../mocks/productCatalogMockData.js';
import { isProductEligible } from '../../services/demoAffiliateLinkProvider.js';

export const preciseMoney = value =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

export const productMoney = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }).format(value);

const JEWELLERY_PATTERN = /\b(?:jewel(?:ry|lery)?|jhumka|earring|earrings|bangle|bangles|necklace|bracelet|bracelets|ring|rings|pendant|anklet|choker|mangalsutra|maang|kundan|stud|studs|hoop|hoops|nosepin|brooch)\b/i;
const FOOTWEAR_PATTERN = /\b(?:footwear|shoe|shoes|sneaker|sneakers|sandal|sandals|heel|heels|boot|boots|slipper|slippers|loafer|loafers|flip.?flop)\b/i;
const ACCESSORY_PATTERN = /\b(?:watch|watches|bag|bags|handbag|handbags|wallet|wallets|belt|belts|glass|glasses|glases|sunglass|sunglasses|eyewear|backpack|tote|purse|clutch|cap|hat|scarf)\b/i;
const CLOTHING_PATTERN = /\b(?:shirt|shirts|t-shirt|t-shirts|tee|kurti|kurtis|kurta|top|tops|dress|dresses|jeans|trouser|trousers|hoodie|hoodies|frock|frocks|saree|sarees|lehenga|jacket|jackets|suit|apparel|clothing|garment)\b/i;
const FABRIC_VALUE_PATTERN = /\b(?:cotton|polyester|denim|fleece|silk|linen|rayon|wool|viscose|georgette|chiffon|nylon|spandex|lycra|velvet|satin|khadi|crepe|jersey)\b/i;
const PLATING_FINISH_PATTERN = /\b(?:plated|finish|polish|matte|rhodium|enamel|oxidised|oxidized|antique|gold|silver|pearl|kundan)\b/i;

export function detectProductDomain(product) {
  if (!product || typeof product !== 'object') return 'general';
  const context = [product.category, product.subCategory, product.name, product.slug].filter(Boolean).join(' ');
  const materialContext = [product.qualityFabricType, product.material].filter(Boolean).join(' ');
  if (JEWELLERY_PATTERN.test(context)) return 'jewellery';
  if (FOOTWEAR_PATTERN.test(context)) return 'footwear';
  if (ACCESSORY_PATTERN.test(context)) return 'accessories';
  if (CLOTHING_PATTERN.test(context) || FABRIC_VALUE_PATTERN.test(materialContext)) return 'clothing';
  if (PLATING_FINISH_PATTERN.test(materialContext)) return 'jewellery';
  return 'general';
}

export function getProductSpecifications(product) {
  if (!product || typeof product !== 'object') return [];
  const domain = detectProductDomain(product);
  const fabricOrMaterial = typeof product.qualityFabricType === 'string' ? product.qualityFabricType.trim() : '';
  const explicitMaterial = typeof product.material === 'string' ? product.material.trim() : '';
  const materialValue = fabricOrMaterial || explicitMaterial;
  const sizeValue = typeof product.sizes === 'string' ? product.sizes.trim() : '';
  const productType = typeof product.productType === 'string' ? product.productType.trim() : '';
  const brandValue = typeof product.brand === 'string' ? product.brand.trim() : '';

  const materialLabel = domain === 'jewellery'
    ? 'Material / Finish'
    : domain === 'clothing'
      ? 'Fabric'
      : 'Material';

  const sizeLabel = domain === 'clothing' ? 'Available sizes' : 'Size';

  const specs = [
    { key: 'material', label: materialLabel, value: materialValue, domain },
    ...(explicitMaterial && fabricOrMaterial && explicitMaterial.toLowerCase() !== fabricOrMaterial.toLowerCase()
      ? [{ key: 'secondaryMaterial', label: 'Base material', value: explicitMaterial, domain }]
      : []),
    { key: 'size', label: sizeLabel, value: sizeValue, domain },
    ...(productType && !/^regular product$/i.test(productType)
      ? [{ key: 'collection', label: 'Collection', value: productType, domain }]
      : []),
    ...(brandValue && !/^zaylo$/i.test(brandValue)
      ? [{ key: 'brand', label: 'Brand', value: brandValue, domain }]
      : []),
  ];

  return specs.filter(spec => typeof spec.value === 'string' && spec.value.trim().length > 0);
}

export function productPresentation(product) {
  if (!product || typeof product !== 'object') {
    return {
      status: null,
      campaign: null,
      offerText: 'Product unavailable',
      priceLabel: 'Price',
      earningRateLabel: 'Rate unavailable',
      eligibilityText: 'Unavailable for affiliate sharing.',
      description: '',
      showDiscount: false,
      discount: 0,
      hasPrice: false,
      hasRate: false,
      earnings: null,
      eligible: false,
      isDemo: true,
    };
  }

  const campaign = product.isApiProduct ? null : campaigns.find(item => item.category === product.category) || null;
  const status = campaign ? campaignStatus(campaign) : null;
  const hasPrice = Number.isFinite(product.price) && product.price > 0;
  const hasRate = Number.isFinite(product.rate) && product.rate > 0 && product.rate <= 100;
  const hasFixedCommission = product.commissionType === 'fixed'
    && Number.isFinite(product.commissionValue) && product.commissionValue >= 0;
  const hasCommission = hasFixedCommission
    || (product.commissionType === 'percentage' && hasRate);
  const earningsAmount = Number.isFinite(product.backendEarnings) && product.backendEarnings >= 0
    ? product.backendEarnings
    : product.commissionType === 'fixed'
      ? (hasFixedCommission ? product.commissionValue : null)
      : hasRate && hasPrice ? product.price * product.rate / 100 : null;
  const discount = hasPrice && Number.isFinite(product.original) && product.original > product.price
    ? Math.floor((1 - product.price / product.original) * 10_000) / 100
    : 0;
  // Affiliate link mode is independent from catalog provenance. Real Django
  // products must never become demo products merely because a demo URL is used.
  const isDemo = !product.isApiProduct && product.priceVerified !== true && product.isDemo !== false;
  const eligible = isProductEligible(product);

  const offerText = status === 'Ended'
    ? 'Sample offer ended'
    : status === 'Upcoming'
      ? 'Sample offer upcoming'
      : status === 'Live'
        ? 'Sample offer active'
        : isDemo
          ? 'Demo offer · illustrative'
          : 'Offer availability unverified';

  const priceLabel = !isDemo
    ? 'Starting Price'
    : status === 'Ended'
      ? 'Sample · Ended'
      : 'Sample Price';

  const earningRateLabel = !hasCommission
    ? 'Rate unavailable'
    : product.commissionType === 'fixed'
      ? 'Fixed earnings'
      : isDemo
        ? `Sample ${product.rate}%`
        : `Earn Up to ${product.rate}%`;

  const eligibilityText = !eligible
    ? 'Currently unavailable for affiliate sharing.'
    : isDemo
      ? 'Demo eligibility only · no live commission tracking.'
      : 'Eligible for affiliate commission on qualifying orders.';

  const description = typeof product.description === 'string' && product.description.trim()
    ? product.description.trim()
    : `Share ${product.name} from the ${product.category || 'Zaylo'} collection. ${isDemo ? 'Displayed prices and potential earnings are illustrative samples.' : ''}`.trim();

  return {
    status,
    campaign,
    offerText,
    priceLabel,
    earningRateLabel,
    eligibilityText,
    description,
    showDiscount: (status === 'Live' || !isDemo) && discount > 0,
    discount,
    hasPrice,
    hasRate,
    earnings: earningsAmount !== null ? preciseMoney(earningsAmount) : null,
    earningsAmount,
    earningsSubLabel: product.commissionType === 'percentage' && hasRate ? `${product.rate}% of eligible sale` : 'Per eligible sale',
    eligible,
    isDemo,
  };
}
