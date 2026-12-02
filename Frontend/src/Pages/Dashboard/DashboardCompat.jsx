import { Link } from 'react-router-dom';
import API from '../../Services/api';
const vercelEnvironment = import.meta.env.VITE_VERCEL_ENV;
const localDevelopment = import.meta.env.DEV && !vercelEnvironment;
const previewDeployment = vercelEnvironment === 'preview';
export const ROUTES={home:'/',about:'/about',howItWorks:'/how-it-works',membership:'/membership',register:'/register',login:'/login',privacyPolicy:'/privacy-policy'};
export const affiliatePath=(segment='')=>{
  const isPreview=import.meta.env.DEV&&typeof window!=='undefined'&&window.location.pathname.startsWith('/dashboard-preview');
  const base=isPreview?'/dashboard-preview':'/dashboard';
  return segment && segment !== 'dashboard' ? `${base}/${segment}` : base;
};
export const environment={
  demoDashboardEnabled:true,
  footerEarningsDisclaimerApproved:false,
  // Mock catalogue is opt-in and allowed only for local development or Vercel Preview.
  mockCatalogEnabled: import.meta.env.VITE_ENABLE_MOCK_CATALOG === 'true'
    && (localDevelopment || previewDeployment),
  zayloStoreDomains: import.meta.env.VITE_ZAYLO_STORE_DOMAINS || '',
};
export const getAuthToken=session=>session.getItem('zaylopeToken');
export const clearAuthSession=session=>{session.removeItem('zaylopeToken');session.removeItem('zaylopeUserName');session.removeItem('zaylopeEmail');};
export const createInFlightRequest=()=> (key,fn)=>fn();
export const apiClient=API;
export const supportContact={email:'support@zaylope.com',phone:'+91 87546 49852'};
export function BrandLogo(){return <Link to="/" className="brand"><span className="brand-mark" aria-hidden="true">Z</span><span>Zaylo<span className="brand-green">Pe</span></span></Link>}
export default BrandLogo;
