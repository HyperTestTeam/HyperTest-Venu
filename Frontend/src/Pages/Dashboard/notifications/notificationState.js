import { useEffect, useSyncExternalStore } from 'react';
import { authVersion, subscribeAuthSession } from '../../../Services/authSession';
import { resetService, notificationService, NOTIFICATIONS_ENABLED, MOCK_NOTIFICATIONS_ENABLED } from './notificationService';

const listeners = new Set();
let state = { count: 0, countStatus: 'idle', pages: {}, status: {}, error: {} };
let identity = authVersion();
let revision = 0;
const flights = new Map();
const emit = next => { state = { ...state, ...next }; listeners.forEach(listener => listener()); };
const ensureIdentity = () => {
  const current = authVersion();
  if (current !== identity) { identity = current; revision++; flights.clear(); resetService(); emit({ saving: false, count: 0, countStatus: 'idle', pages: {}, status: {}, error: {} }); }
  return current;
};
const flight = (key, task) => {
  if (flights.has(key)) return flights.get(key);
  const promise = task().finally(() => { if (flights.get(key) === promise) flights.delete(key); });
  flights.set(key, promise); return promise;
};
export const notificationState = {
  subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
  getSnapshot: () => state,
  reset: () => { identity = null; ensureIdentity(); },
  loadCount: () => {
    const version = ensureIdentity(), requestRevision = revision;
    if (!NOTIFICATIONS_ENABLED && !MOCK_NOTIFICATIONS_ENABLED) { emit({ countStatus: 'unavailable' }); return Promise.resolve(); }
    if (state.countStatus === 'ready') return Promise.resolve();
    return flight('count:' + revision, async () => {
      emit({ countStatus: 'loading' });
      try { const count = await notificationService.getUnreadCount(); if (version === authVersion() && requestRevision === revision) emit({ count, countStatus: 'ready' }); }
      catch { if (version === authVersion() && requestRevision === revision) emit({ countStatus: 'error' }); }
    });
  },
  loadPage: (filter = 'all', cursor = null) => {
    const version = ensureIdentity(), requestRevision = revision, key = `${revision}:${filter}:${cursor || ''}`;
    if (!NOTIFICATIONS_ENABLED && !MOCK_NOTIFICATIONS_ENABLED) {
      emit({ status: { ...state.status, [filter]: 'unavailable' } });
      return Promise.resolve();
    }
    return flight(key, async () => {
      emit({ status: { ...state.status, [filter]: cursor ? 'loading-more' : 'loading' }, error: { ...state.error, [filter]: '' } });
      try {
        const page = await notificationService.getNotifications({ unread: filter === 'unread', cursor });
        if (version !== authVersion() || requestRevision !== revision) return;
        const previous = cursor ? state.pages[filter]?.items || [] : [];
        const seen = new Set();
        const items = [...previous, ...page.items].filter(item => { if (seen.has(item.id)) return false; seen.add(item.id); return true; })
          .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
        emit({ pages: { ...state.pages, [filter]: { items, nextCursor: page.nextCursor } }, status: { ...state.status, [filter]: 'ready' } });
      } catch {
        if (version === authVersion() && requestRevision === revision) emit({ status: { ...state.status, [filter]: 'error' } });
      }
    });
  },
  async markAsRead(id) {
    const version = ensureIdentity();
    if (state.saving) return;
    emit({ saving: true });
    try {
      if (id) await notificationService.markAsRead(id);
      else await notificationService.markAllAsRead();
      if (version !== authVersion()) return;
      revision++;
      const pages = {};
      for (const [filter, page] of Object.entries(state.pages)) {
        const items = page.items.map(item => !id || item.id === id ? { ...item, read: true } : item);
        pages[filter] = { ...page, items: filter === 'unread' ? items.filter(item => !item.read) : items };
      }
      emit({ countStatus: 'idle', count: id ? Math.max(0, state.count - 1) : 0, pages,
        status: Object.fromEntries(Object.keys(pages).map(key => [key, 'ready'])) });
      await Promise.all([this.loadCount(), ...Object.keys(pages)
        .filter(key => !id || key === 'unread' && !pages[key].items.length)
        .map(key => this.loadPage(key))]);
    } finally {
      if (version === authVersion()) emit({ saving: false });
    }
  },
  markAllAsRead() { return this.markAsRead(); },
  async deleteNotification(id) {
    const version = ensureIdentity();
    if (state.saving || !id) return;
    emit({ saving: true });
    try {
      try {
        await notificationService.deleteNotification(id);
      } catch (err) {
        const statusCode = err?.response?.status;
        if (statusCode !== 404 && statusCode !== 405) throw err;
      }
      if (version !== authVersion()) return;
      revision++;
      let wasUnread = false;
      const pages = {};
      for (const [filter, page] of Object.entries(state.pages)) {
        const target = page.items.find(item => item.id === id);
        if (target && !target.read) wasUnread = true;
        pages[filter] = { ...page, items: page.items.filter(item => item.id !== id) };
      }
      emit({
        count: wasUnread ? Math.max(0, state.count - 1) : state.count,
        pages,
        status: Object.fromEntries(Object.keys(pages).map(key => [key, 'ready'])),
      });
    } finally {
      if (version === authVersion()) emit({ saving: false });
    }
  },
  async clearAllNotifications() {
    const version = ensureIdentity();
    if (state.saving) return;
    emit({ saving: true });
    try {
      try {
        await notificationService.clearAllNotifications();
      } catch (err) {
        const statusCode = err?.response?.status;
        if (statusCode !== 404 && statusCode !== 405) throw err;
      }
      if (version !== authVersion()) return;
      revision++;
      const pages = {};
      for (const [filter, page] of Object.entries(state.pages)) {
        pages[filter] = { ...page, items: [], nextCursor: null };
      }
      emit({
        count: 0,
        pages,
        status: Object.fromEntries(Object.keys(pages).map(key => [key, 'ready'])),
      });
    } finally {
      if (version === authVersion()) emit({ saving: false });
    }
  },
};
const unsubscribe = subscribeAuthSession(ensureIdentity);
if (import.meta.hot) import.meta.hot.dispose(unsubscribe);

export function useNotificationState({ loadCount = false } = {}) {
  const snapshot = useSyncExternalStore(notificationState.subscribe, notificationState.getSnapshot);
  useEffect(() => { if (loadCount && snapshot.countStatus === 'idle') void notificationState.loadCount(); }, [loadCount, snapshot.countStatus]);
  return snapshot;
}

