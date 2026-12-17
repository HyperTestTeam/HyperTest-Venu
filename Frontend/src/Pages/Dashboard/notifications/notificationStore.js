import { getCouponCoins, getWithdrawals } from '../services/earningsService';
import { initialNotifications } from './notificationMockData';
import { authVersion } from '../../../Services/authSession';

const STORAGE_PREFIX = 'zaylopeNotifications:';
const SEEN_PREFIX = 'zaylopeNotificationSeen:';
const EVENT_NAME = 'zaylope:notifications-updated';

function getIdentityEmail() {
  try {
    return (sessionStorage.getItem('zaylopeEmail') || 'guest').trim().toLowerCase() || 'guest';
  } catch {
    return 'guest';
  }
}
function getStorageKey() {
  return `${STORAGE_PREFIX}${getIdentityEmail()}`;
}

function getSeenKey() {
  return `${SEEN_PREFIX}${getIdentityEmail()}`;
}

function readSeenSet() {
  try {
    const raw = localStorage.getItem(getSeenKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {
    // Ignore storage errors
  }
  return new Set();
}

function writeSeenSet(seenSet) {
  try {
    const recent = Array.from(seenSet).slice(-120);
    localStorage.setItem(getSeenKey(), JSON.stringify(recent));
  } catch {
    // Ignore storage errors
  }
}

export function getStoredNotifications() {
  try {
    const raw = localStorage.getItem(getStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => ({
          ...item,
          createdAt: Number.isFinite(Number(item?.createdAt)) ? Number(item.createdAt) : Date.now(),
        }));
      }
    }
  } catch {
    // Ignore storage errors
  }
  const now = Date.now();
  return initialNotifications.map((item, idx) => ({
    ...item,
    createdAt: item.createdAt || now - idx * 600_000,
  }));
}

export function saveStoredNotifications(nextList) {
  try {
    localStorage.setItem(getStorageKey(), JSON.stringify(nextList));
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: nextList }));
  }
}

export function pushNotification({
  id,
  title,
  text,
  category = 'Update',
  actionLabel = '',
  actionRoute = '',
  dedupeKey = '',
}) {
  if (!title) return null;

  if (dedupeKey) {
    const seen = readSeenSet();
    if (seen.has(dedupeKey)) return null;
    seen.add(dedupeKey);
    writeSeenSet(seen);
  }

  const current = getStoredNotifications();
  const nextItem = {
    id: id || `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    text: text || '',
    category,
    actionLabel,
    actionRoute,
    createdAt: Date.now(),
    time: 'Just now',
    read: false,
  };

  const nextList = [nextItem, ...current].slice(0, 50);
  saveStoredNotifications(nextList);
  return nextItem;
}

export function subscribeNotifications(listener) {
  if (typeof window === 'undefined') return () => { };
  const onCustom = () => listener(getStoredNotifications());
  const onStorage = (e) => {
    if (e.key === getStorageKey()) {
      listener(getStoredNotifications());
    }
  };
  window.addEventListener(EVENT_NAME, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function formatNotificationDateTime(createdAt, fallbackLabel = '') {
  const ts = Number.isFinite(Number(createdAt)) ? Number(createdAt) : Date.now();
  const date = new Date(ts);
  const formattedDate = date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const relative = formatRelativeTime(ts, fallbackLabel);
  return relative === formattedDate ? formattedDate : `${relative} · ${formattedDate}`;
}

export function formatRelativeTime(createdAt, fallbackLabel = '') {
  if (!createdAt || !Number.isFinite(Number(createdAt))) {
    return fallbackLabel || 'Earlier';
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(createdAt)) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(Number(createdAt)).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

let syncInFlight = null;
let syncState = { version: '', loading: false, error: '' };
export function getNotificationSyncState() {
  return syncState.version === authVersion() ? syncState : { loading: false, error: '' };
}

export async function syncBackendNotifications() {
  let token = '';
  try {
    token = sessionStorage.getItem('zaylopeToken') || '';
  } catch {
    token = '';
  }
  if (!token) return getStoredNotifications();

  if (syncInFlight) return syncInFlight;
  const version = authVersion();
  const publishSync = next => {
    if (version !== authVersion()) return;
    syncState = { ...syncState, ...next, version };
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: getStoredNotifications() }));
  };
  publishSync({ loading: true, error: '' });

  syncInFlight = (async () => {
    try {
      const [coinsRes, withdrawalsRes] = await Promise.allSettled([
        getCouponCoins({ timeout: 25_000 }),
        getWithdrawals({ sync: false, timeout: 25_000 }),
      ]);
      if (version !== authVersion()) return getStoredNotifications();
      if (coinsRes.status === 'rejected' || withdrawalsRes.status === 'rejected') publishSync({ error: 'Some notifications could not be updated. Please try again.' });

      const seen = readSeenSet();
      const firstRun = seen.size === 0;
      const newItems = [];

      if (coinsRes.status === 'fulfilled') {
        const txns = Array.isArray(coinsRes.value?.data?.transactions)
          ? coinsRes.value.data.transactions
          : [];
        for (const txn of txns.slice(0, 10)) {
          const key = `coin:${txn.id}`;
          if (!seen.has(key)) {
            seen.add(key);
            if (!firstRun) {
              const isCredit = txn.type === 'CREDIT';
              newItems.push({
                id: `coin-${txn.id}`,
                title: isCredit ? 'Coupon Coins credited' : 'Coupon Coins redeemed',
                text: `${isCredit ? '+' : '-'}${Number(txn.amount || 0).toLocaleString('en-IN')} coins · ${txn.description || 'Wallet update'}`,
                category: 'Coins',
                actionLabel: 'View My Earnings',
                actionRoute: 'earnings',
                createdAt: txn.created_at ? new Date(txn.created_at).getTime() : Date.now(),
                read: false,
              });
            }
          }
        }
      }

      if (withdrawalsRes.status === 'fulfilled') {
        const list = Array.isArray(withdrawalsRes.value?.data?.withdrawals)
          ? withdrawalsRes.value.data.withdrawals
          : [];
        for (const w of list.slice(0, 10)) {
          const key = `wd:${w.id}:${w.status}`;
          if (!seen.has(key)) {
            seen.add(key);
            if (!firstRun) {
              newItems.push({
                id: `wd-${w.id}-${w.status}`,
                title: `Withdrawal #${w.id} · ${w.status}`,
                text: `₹${Number(w.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} via ${w.payment_method === 'BANK' ? 'Bank Account' : 'UPI'}.`,
                category: 'Earnings',
                actionLabel: 'View My Earnings',
                actionRoute: 'earnings',
                createdAt: w.created_at ? new Date(w.created_at).getTime() : Date.now(),
                read: false,
              });
            }
          }
        }
      }

      writeSeenSet(seen);

      if (newItems.length > 0) {
        const current = getStoredNotifications();
        const merged = [...newItems, ...current].slice(0, 50);
        saveStoredNotifications(merged);
        return merged;
      }
      return getStoredNotifications();
    } catch {
      return getStoredNotifications();
    } finally {
      syncInFlight = null;
      publishSync({ loading: false });
    }
  })();

  return syncInFlight;
}
