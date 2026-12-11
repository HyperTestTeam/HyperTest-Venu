export const defaultWelcome = Object.freeze({
  id: 'daily-discovery', type: 'default', title: 'Discover something new',
  description: 'Explore products worth sharing.', artwork: '/affiliate/onboarding/onboarding-discover.svg',
  ctaLabel: 'Explore Products', destination: 'store',
});
export const welcomeDestinations = new Set(['store', 'flash-deals', 'learning', 'account', 'activity', 'earnings', 'top-deals', 'most-shared']);
const types = new Set(['flash', 'festival', 'featured', 'feature']);
export function selectWelcomeCampaign(campaigns = [], { now = new Date(), audience = 'returning', catalog = [] } = {}) {
  const time = now.getTime();
  const eligible = campaigns.filter(c => {
    if (!c || !c.id || !types.has(c.type) || c.enabled !== true || !Number.isFinite(c.priority)) return false;
    if (!c.title || !c.description || !c.ctaLabel || !c.artwork?.startsWith('/affiliate/') || !welcomeDestinations.has(c.destination)) return false;
    if (!(Date.parse(c.startsAt) <= time && time < Date.parse(c.expiresAt))) return false;
    if (!Array.isArray(c.audience) || !c.audience.some(a => a === 'all' || a === audience)) return false;
    if (c.type === 'flash' || c.type === 'featured') {
      if (!Array.isArray(c.productIds) || !c.productIds.length || !c.productIds.some(id => catalog.some(p => p.id === id))) return false;
    }
    if (c.type === 'flash' && c.destination !== 'flash-deals') return false;
    return true;
  });
  return [...eligible].sort((a,b) => b.priority - a.priority || a.id.localeCompare(b.id))[0] || defaultWelcome;
}
