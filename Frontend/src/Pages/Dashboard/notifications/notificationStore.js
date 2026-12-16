import API, { API_BASE_URL } from '../../../Services/api.js';
import { getStoredAuthToken } from '../../../Services/authSession.js';
import { getCouponCoins, getWithdrawals } from '../services/earningsService.js';
import { initialNotifications } from './notificationMockData.js';
import { normalizeBackendNotification } from './notificationNormalizer.js';
export { normalizeBackendNotification };

const STORAGE_PREFIX = 'zaylopeNotifications:';
const SEEN_PREFIX = 'zaylopeNotificationSeen:';
const META_PREFIX = 'zaylopeNotificationMeta:';
const EVENT_NAME = 'zaylope:notifications-updated';
const META_EVENT_NAME = 'zaylope:notification-meta-updated';
const INCOMING_EVENT_NAME = 'zaylope:notification-incoming';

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

function getMetaKey() {
  return `${META_PREFIX}${getIdentityEmail()}`;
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

function readMeta() {
  try {
    const raw = sessionStorage.getItem(getMetaKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          canSend: Boolean(parsed.canSend),
          latestId: Number.isFinite(Number(parsed.latestId)) ? Number(parsed.latestId) : 0,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return { canSend: false, latestId: 0 };
}

function writeMeta(nextMeta) {
  const normalized = {
    canSend: Boolean(nextMeta?.canSend),
    latestId: Number.isFinite(Number(nextMeta?.latestId)) ? Number(nextMeta.latestId) : 0,
  };
  try {
    sessionStorage.setItem(getMetaKey(), JSON.stringify(normalized));
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(META_EVENT_NAME, { detail: normalized }));
  }
  return normalized;
}

export function getNotificationMeta() {
  return readMeta();
}

export function subscribeNotificationMeta(listener) {
  if (typeof window === 'undefined') return () => {};
  const onMeta = () => listener(readMeta());
  window.addEventListener(META_EVENT_NAME, onMeta);
  return () => {
    window.removeEventListener(META_EVENT_NAME, onMeta);
  };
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

function mergeIncomingBackendItem(rawItem, { notifyIncoming = false } = {}) {
  const normalized = normalizeBackendNotification(rawItem);
  if (!normalized) return null;

  const current = getStoredNotifications();
  const existingIdx = current.findIndex((item) => item.id === normalized.id);
  let nextList;
  const isBrandNew = existingIdx === -1;

  if (isBrandNew) {
    nextList = [normalized, ...current].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 50);
  } else {
    nextList = current.map((item, idx) => (idx === existingIdx ? normalized : item));
  }

  const seen = readSeenSet();
  if (normalized.apiId) {
    seen.add(`admin:${normalized.apiId}`);
    writeSeenSet(seen);
    const meta = readMeta();
    if (normalized.apiId > meta.latestId) {
      writeMeta({ ...meta, latestId: normalized.apiId });
    }
  }

  saveStoredNotifications(nextList);
  if (notifyIncoming && isBrandNew && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(INCOMING_EVENT_NAME, { detail: normalized }));
  }
  return normalized;
}

export function subscribeNotifications(listener) {
  if (typeof window === 'undefined') return () => {};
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

export async function syncBackendNotifications() {
  const token = getStoredAuthToken();
  if (!token) return getStoredNotifications();

  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    try {
      const [notifRes, coinsRes, withdrawalsRes] = await Promise.allSettled([
        API.get('notifications/', { timeout: 25_000 }),
        getCouponCoins({ timeout: 25_000 }),
        getWithdrawals({ sync: false, timeout: 25_000 }),
      ]);

      const seen = readSeenSet();
      const firstRun = seen.size === 0;
      const newItems = [];
      let backendList = null;

      if (notifRes.status === 'fulfilled') {
        const data = notifRes.value?.data || {};
        const rawList = Array.isArray(data.notifications) ? data.notifications : [];
        backendList = rawList.map(normalizeBackendNotification).filter(Boolean);
        const maxId = Number(data.latest_id) || backendList.reduce((acc, item) => Math.max(acc, item.apiId || 0), 0);
        writeMeta({ canSend: Boolean(data.can_send), latestId: maxId });

        for (const item of backendList) {
          const key = `admin:${item.apiId || item.id}`;
          if (!seen.has(key)) {
            seen.add(key);
            if (!firstRun && !item.read && typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent(INCOMING_EVENT_NAME, { detail: item }));
            }
          }
        }
      }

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

      const current = getStoredNotifications();
      const nonBackendCurrent = current.filter((item) => item.source !== 'backend');
      const resolvedBackend = backendList !== null
        ? backendList
        : current.filter((item) => item.source === 'backend');

      if (backendList !== null || newItems.length > 0) {
        const merged = [...resolvedBackend, ...newItems, ...nonBackendCurrent]
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
          .slice(0, 50);
        saveStoredNotifications(merged);
        return merged;
      }
      return current;
    } catch {
      return getStoredNotifications();
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

export async function markNotificationRead(notification, isRead = true) {
  if (!notification) return;
  const current = getStoredNotifications();
  const next = current.map((item) => (item.id === notification.id ? { ...item, read: isRead } : item));
  saveStoredNotifications(next);

  if (notification.apiId) {
    try {
      await API.patch(`notifications/${notification.apiId}/`, { is_read: isRead });
    } catch {
      await syncBackendNotifications();
    }
  }
}

export async function markAllNotificationsRead() {
  const current = getStoredNotifications();
  const next = current.map((item) => ({ ...item, read: true }));
  saveStoredNotifications(next);

  if (getStoredAuthToken()) {
    try {
      await API.post('notifications/mark-all-read/', {});
    } catch {
      await syncBackendNotifications();
    }
  }
}

export async function deleteSingleNotification(notification) {
  if (!notification) return;
  const current = getStoredNotifications();
  const next = current.filter((item) => item.id !== notification.id);
  saveStoredNotifications(next);

  if (notification.apiId) {
    try {
      await API.delete(`notifications/${notification.apiId}/`);
    } catch {
      await syncBackendNotifications();
    }
  }
}

export async function clearAllNotifications() {
  saveStoredNotifications([]);
  if (getStoredAuthToken()) {
    try {
      await API.delete('notifications/clear/');
    } catch {
      await syncBackendNotifications();
    }
  }
}

export async function sendAdminNotification(payload) {
  const response = await API.post('notifications/send/', payload);
  await syncBackendNotifications();
  return response.data;
}

export function startNotificationStream({ onIncoming } = {}) {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return () => {};
  }

  let stopped = false;
  let controller = null;
  let retryTimer = null;
  let retryDelayMs = 1500;

  const onIncomingEvent = (event) => {
    if (typeof onIncoming === 'function' && event?.detail) {
      onIncoming(event.detail);
    }
  };
  window.addEventListener(INCOMING_EVENT_NAME, onIncomingEvent);

  const scheduleReconnect = (delayMs) => {
    if (stopped) return;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (!stopped) connect();
    }, delayMs);
  };

  async function connect() {
    if (stopped) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      scheduleReconnect(3000);
      return;
    }

    const token = getStoredAuthToken();
    if (!token) {
      scheduleReconnect(5000);
      return;
    }

    controller = new AbortController();
    const lastId = readMeta().latestId || 0;

    try {
      const response = await fetch(`${API_BASE_URL}notifications/stream/?last_id=${lastId}`, {
        method: 'GET',
        headers: {
          Authorization: `Token ${token}`,
          Accept: 'text/event-stream',
        },
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Stream unavailable (${response.status})`);
      }

      retryDelayMs = 1500;
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let shouldImmediateReconnect = false;

      while (!stopped) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary;
        while ((boundary = buffer.indexOf('\n\n')) !== -1) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);

          let eventName = 'message';
          const dataLines = [];
          for (const line of frame.split(/\r?\n/)) {
            if (!line || line.startsWith(':')) continue;
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (eventName === 'notification' && dataLines.length) {
            try {
              const payload = JSON.parse(dataLines.join('\n'));
              mergeIncomingBackendItem(payload, { notifyIncoming: true });
            } catch {
              // Ignore malformed event payload
            }
          } else if (eventName === 'reconnect') {
            shouldImmediateReconnect = true;
          }
        }
      }

      if (!stopped) {
        scheduleReconnect(shouldImmediateReconnect ? 250 : 2000);
      }
    } catch (error) {
      if (stopped || error?.name === 'AbortError') return;
      const nextDelay = retryDelayMs;
      retryDelayMs = Math.min(retryDelayMs * 2, 15_000);
      scheduleReconnect(nextDelay);
    }
  }

  const handleVisibility = () => {
    if (stopped) return;
    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      syncBackendNotifications();
      if (!controller || controller.signal.aborted) {
        if (retryTimer) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        connect();
      }
    }
  };

  window.addEventListener('focus', handleVisibility);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  syncBackendNotifications().finally(() => {
    if (!stopped) connect();
  });

  return () => {
    stopped = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (controller) controller.abort();
    window.removeEventListener(INCOMING_EVENT_NAME, onIncomingEvent);
    window.removeEventListener('focus', handleVisibility);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
  };
}
