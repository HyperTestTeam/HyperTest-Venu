import { House, /* Link2, */ Store, UserRound, Wallet, Activity, Zap, Share2, Tag, GraduationCap, CircleHelp } from 'lucide-react';
export const navigation = [
  ['dashboard', 'Home', House],
  // ['converter', 'Link Converter', Link2],
  ['store', 'Zaylo Store', Store],
  ['account', 'My Account', UserRound],
  ['earnings', 'My Earnings', Wallet],
  ['activity', 'My Activity', Activity],
  ['flash-deals', 'Flash Deals', Zap],
  ['most-shared', 'Most Shared Deals', Share2],
  ['top-deals', 'Today’s Top Deals', Tag],
  ['learning', 'Learning Centre', GraduationCap],
  ['support', 'Contact Us', CircleHelp],
];

// Group existing destinations once; desktop, drawer and quick navigation reuse these entries.
export const navigationGroups = [
  { label: 'Workspace', paths: ['dashboard', 'store'] },
  { label: 'Account', paths: ['account'] },
  { label: 'Affiliate', paths: ['earnings', 'activity'] },
  { label: 'Discover', paths: ['flash-deals', 'most-shared', 'top-deals'] },
  { label: 'Support', paths: ['learning', 'support'] },
].map(group => ({ ...group, items: group.paths.map(path => navigation.find(([route]) => route === path)) }));

export const SIDEBAR_PREFERENCE_KEY = 'zaylope.sidebar.collapsed';
export function readSidebarPreference(storage) {
  try { return storage?.getItem(SIDEBAR_PREFERENCE_KEY) === 'true'; } catch { return false; }
}
export function writeSidebarPreference(storage, collapsed) {
  try { storage?.setItem(SIDEBAR_PREFERENCE_KEY, String(collapsed)); } catch { /* Optional non-sensitive preference. */ }
}
