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
  const discount = hasPrice && Number.isFinite(product.original) && product.original > product.price
    ? Math.floor((1 - product.price / product.original) * 10_000) / 100
    : 0;
  const isDemo = product.priceVerified !== true && product.isDemo !== false;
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

  const earningRateLabel = !hasRate
    ? 'Rate unavailable'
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
    earnings: hasPrice && hasRate ? preciseMoney(Math.round(product.price * product.rate) / 100) : null,
    eligible,
    isDemo,
  };
}
