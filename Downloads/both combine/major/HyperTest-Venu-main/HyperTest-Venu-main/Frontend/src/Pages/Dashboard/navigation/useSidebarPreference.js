import { useEffect, useSyncExternalStore } from 'react';

const compactQuery = '(min-width: 768px) and (max-width: 1199px)';
const subscribe = callback => {
  const media = window.matchMedia(compactQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
};
const snapshot = () => window.matchMedia(compactQuery).matches;

export default function useSidebarPreference(closeDrawer) {
  const compact = useSyncExternalStore(subscribe, snapshot, () => false);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const dismiss = () => { if (media.matches) closeDrawer(false); };
    media.addEventListener('change', dismiss);
    return () => media.removeEventListener('change', dismiss);
  }, [closeDrawer]);
  return { compact };
}
