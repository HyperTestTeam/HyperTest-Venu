export const motionKinds = Object.freeze({
  startup: 'startup-indicator', products: 'products-loading', deals: 'deals-loading',
  earnings: 'earnings-loading', affiliate: 'affiliate-link-loading', coupon: 'coupon-loading',
  activity: 'activity-loading', search: 'search-loading', notifications: 'notifications-loading',
  account: 'account-loading', profileLoading: 'profile-loading', uploadPending: 'upload-pending',
  image: 'image-loading', withdrawal: 'withdraw-loading',
  export: 'export-loading', network: 'network-loading', refresh: 'refresh-loading', spinner: 'spinner-loading',
  noProducts: 'no-products', noResults: 'no-results', noLinks: 'no-links', noCoupons: 'no-coupons',
  noNotifications: 'no-notifications', noTransactions: 'no-transactions', offline: 'offline',
  error: 'request-error', success: 'success',
});

export function routeLoadingKind(pathname) {
  if (/earnings/.test(pathname)) return 'earnings';
  if (/activity/.test(pathname)) return 'activity';
  if (/notification/.test(pathname)) return 'notifications';
  if (/account/.test(pathname)) return 'account';
  if (/deal/.test(pathname)) return 'deals';
  if (/store/.test(pathname)) return 'products';
  return 'spinner';
}
