export const products = [
  { id: 'tote', name: 'Everyday canvas tote', category: 'Lifestyle', price: 699, original: 999, rate: 8, color: '#e9eddf', shape: 'bag', shares: 128 },
  { id: 'headphones', name: 'Studio wireless headphones', category: 'Electronics', price: 2499, original: 3299, rate: 6, color: '#eee7f5', shape: 'headphones', shares: 96 },
  { id: 'bottle', name: 'Insulated everyday bottle', category: 'Lifestyle', price: 899, original: 1199, rate: 8, color: '#e1efec', shape: 'bottle', shares: 84 },
  { id: 'lamp', name: 'Soft glow desk lamp', category: 'Home', price: 1599, original: 1999, rate: 7, color: '#f6ecda', shape: 'lamp', shares: 72 },
  { id: 'speaker', name: 'Pocket portable speaker', category: 'Electronics', price: 1299, original: 1799, rate: 6, color: '#e6e9f3', shape: 'speaker', shares: 63 },
  { id: 'planter', name: 'Little green ceramic planter', category: 'Home', price: 549, original: 799, rate: 8, color: '#f0e4dc', shape: 'plant', shares: 51 },
];
export const campaigns = [
  { id: 'everyday', name: 'Everyday favourites', category: 'Lifestyle', start: '2026-11-01', end: '2026-11-30', product: 'tote' },
  { id: 'sound', name: 'A little more sound', category: 'Electronics', start: '2026-12-01', end: '2026-12-15', product: 'headphones' },
  { id: 'home', name: 'Make room for comfort', category: 'Home', start: '2026-10-01', end: '2026-10-31', product: 'lamp' },
];
export const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
export function campaignStatus(campaign, today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) {
  return today < campaign.start ? 'Upcoming' : today > campaign.end ? 'Ended' : 'Live';
}
