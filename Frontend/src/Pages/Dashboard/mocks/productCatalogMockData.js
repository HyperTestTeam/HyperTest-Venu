import catalogData from './productCatalogMockData.json';

export const products = catalogData.products;
export const campaigns = catalogData.campaigns;
export const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
export function campaignStatus(campaign, today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) {
  return today < campaign.start ? 'Upcoming' : today > campaign.end ? 'Ended' : 'Live';
}
