import { clearAuthSessionStorage, getStoredAuthToken } from '../../Services/authSession';
import API from '../../Services/api';
import { CLEAR_EVENT, authEpoch } from '../../auth/contract.js';
export const ROUTES={home:'/',about:'/about',howItWorks:'/how-it-works',membership:'/membership',register:'/register',login:'/login',privacyPolicy:'/privacy-policy'};
export const affiliatePath=(segment='')=>{
  const isPreview=Boolean(typeof import.meta!=='undefined'&&import.meta.env?.DEV)&&typeof window!=='undefined'&&window.location.pathname.startsWith('/dashboard-preview');
  const base=isPreview?'/dashboard-preview':'/dashboard';
  return segment && segment !== 'dashboard' ? `${base}/${segment}` : base;
};
export const environment={
  demoDashboardEnabled:true,
  footerEarningsDisclaimerApproved:false,
  // Sample catalog content is opt-in for any deployment.
  mockCatalogEnabled: (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_ENABLE_MOCK_CATALOG : undefined) === 'true',
  // Client-presentation demo configuration for ₹599 Member Rewards (no backend API yet).
  // Kept separate from live-data mode and never used as a fallback for failed API requests.
  memberRewardsDemoEnabled: (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_ENABLE_MEMBER_REWARDS_DEMO : undefined) !== undefined
    ? import.meta.env.VITE_ENABLE_MEMBER_REWARDS_DEMO === 'true'
    : (typeof import.meta !== 'undefined' && import.meta.env?.VITE_ENABLE_MOCK_CATALOG === 'true')
      || Boolean(typeof import.meta !== 'undefined' && import.meta.env?.DEV),
  // Local development uses the existing demo provider by default so real
  // Django products remain shareable while production tracking is offline.
  // Deployed builds remain opt-in through the existing flag.
  demoAffiliateLinksEnabled: (typeof import.meta !== 'undefined' && import.meta.env?.DEV)
    ? true
    : (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_ENABLE_DEMO_AFFILIATE_LINKS : undefined) === 'true',
  zayloStoreDomains: (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_ZAYLO_STORE_DOMAINS : undefined) || '',
  zayloStoreUrl: (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_ZAYLO_STORE_URL : undefined) || '',
};
export const getAuthToken = (session = null) => getStoredAuthToken(session);
export const clearAuthSession = (session = null) => { clearAuthSessionStorage(session); if (typeof window !== 'undefined') window.dispatchEvent(new Event(CLEAR_EVENT)); };
export const createInFlightRequest = () => {
  const pending = new Map();
  return (resourceKey, fn) => {
    const key = `${authEpoch()}:${resourceKey}`;
    if (pending.has(key)) return pending.get(key);
    const request = Promise.resolve()
      .then(fn)
      .finally(() => {
        if (pending.get(key) === request) {
          pending.delete(key);
        }
      });
    pending.set(key, request);
    return request;
  };
};
export const apiClient=API;
export const supportContact={email:'support@zaylope.com',phone:'+91 87546 49852'};
export { default as BrandLogo } from '../../Components/BrandLogo/BrandLogo';
export { default } from '../../Components/BrandLogo/BrandLogo';
