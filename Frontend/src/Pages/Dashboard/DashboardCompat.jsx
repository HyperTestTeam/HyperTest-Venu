import API from '../../Services/api';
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
  // Local development uses the existing demo provider by default so real
  // Django products remain shareable while production tracking is offline.
  // Deployed builds remain opt-in through the existing flag.
  demoAffiliateLinksEnabled: (typeof import.meta !== 'undefined' && import.meta.env?.DEV)
    ? true
    : (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_ENABLE_DEMO_AFFILIATE_LINKS : undefined) === 'true',
  zayloStoreDomains: (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_ZAYLO_STORE_DOMAINS : undefined) || '',
  zayloStoreUrl: (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_ZAYLO_STORE_URL : undefined) || '',
};
export const getAuthToken=session=>session.getItem('zaylopeToken');
export const clearAuthSession=session=>{session.removeItem('zaylopeToken');session.removeItem('zaylopeUserName');session.removeItem('zaylopeEmail');session.removeItem('zaylope:account_profile_display:v1');session.removeItem('zaylopeEarningsCache');};
export const createInFlightRequest = () => {
  const pending = new Map();
  return (key, fn) => {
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
