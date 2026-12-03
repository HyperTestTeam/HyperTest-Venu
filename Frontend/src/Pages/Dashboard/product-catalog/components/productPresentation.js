import { campaigns, campaignStatus } from '../../mocks/productCatalogMockData.js';

export const preciseMoney = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
export function productPresentation(product) {
  const campaign = campaigns.find(item => item.category === product.category);
  const status = campaign ? campaignStatus(campaign) : null;
  const hasPrice = Number.isFinite(product.price) && product.price >= 0;
  const hasRate = Number.isFinite(product.rate) && product.rate >= 0 && product.rate <= 100;
  const discount = hasPrice && Number.isFinite(product.original) && product.original > product.price
    ? Math.round((1 - product.price / product.original) * 100) : 0;
  return {
    status,
    offerText: status === 'Ended' ? 'Sample offer ended' : status === 'Upcoming' ? 'Sample offer upcoming' : status === 'Live' ? 'Sample offer active' : 'Offer availability unverified',
    showDiscount: status === 'Live' && discount > 0,
    discount,
    hasPrice,
    earnings: hasPrice && hasRate ? preciseMoney(Math.round(product.price * product.rate) / 100) : null,
  };
}
