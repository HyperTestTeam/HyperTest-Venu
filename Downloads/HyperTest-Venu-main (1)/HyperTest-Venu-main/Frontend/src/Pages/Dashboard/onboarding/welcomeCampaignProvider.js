import { loadCatalog } from '../services/productCatalogService';
import { selectWelcomeCampaign } from './welcomeCampaigns';

// Only approved campaigns belong here. Production has no approved promotions yet.
// Future backend adapter replaces retrieval here, not the modal or selector.
const approvedCampaigns = [];
export async function getWelcomeCampaign({ now = new Date() } = {}) {
  const campaigns = approvedCampaigns;
  // Current production catalog deliberately returns []; sample data must never
  // substantiate a live offer, even if mock catalog is enabled elsewhere.
  const catalog = campaigns.some(c => c.type === 'flash' || c.type === 'featured')
    ? await loadCatalog({ demoMode: false, mockMode: false }).catch(() => []) : [];
  return selectWelcomeCampaign(campaigns, { now, catalog });
}
