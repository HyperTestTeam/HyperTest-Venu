import { createMock } from './notificationMockData';
import API from '../../../Services/api';

export const NOTIFICATIONS_ENABLED = import.meta.env.VITE_NOTIFICATIONS_API_ENABLED !== 'false';
export const MOCK_NOTIFICATIONS_ENABLED = __DEV_SERVER__ && import.meta.env.DEV && import.meta.env.VITE_NOTIFICATIONS_MOCK === 'true';
export const notificationUnavailable = new Error('Notifications are unavailable until the ZayloPe notification service is connected.');

const routes = {
  list: 'notifications/',
  count: 'notifications/unread-count/',
  read: id => `notifications/${encodeURIComponent(id)}/read/`,
  allRead: 'notifications/read-all/',
  remove: id => `notifications/${encodeURIComponent(id)}/`,
  clear: 'notifications/clear/',
};

const known = new Set(['product', 'flash_deal', 'affiliate_order', 'commission', 'payout', 'membership', 'account_security', 'system', 'warning']);
export function safeDestination(value) {
  if (typeof value !== 'string' || !/^\/dashboard(?:\/[a-z0-9-]+)?(?:\?[a-z0-9_=&%-]+)?$/i.test(value)) return null;
  return value;
}
export function adaptNotification(raw) {
  if (!raw || raw.id == null) return null;
  const category = String(raw.category || 'system');
  return {
    id: String(raw.id), category: known.has(category) ? category : 'system',
    title: String(raw.title || 'ZayloPe update'), message: String(raw.message || ''),
    imageUrl: typeof raw.image_url === 'string' && /^https:\/\//i.test(raw.image_url) ? raw.image_url : null,
    createdAt: raw.created_at && !Number.isNaN(Date.parse(raw.created_at)) ? raw.created_at : null,
    read: Boolean(raw.read_at || raw.is_read), destination: safeDestination(raw.action?.destination),
  };
}
export function adaptPage(data) {
  if (!Array.isArray(data?.items)) throw new Error();
  const seen = new Set();
  const items = (Array.isArray(data?.items) ? data.items : []).map(adaptNotification).filter(item => {
    if (!item || seen.has(item.id)) return false;
    seen.add(item.id); return true;
  });
  return { items, nextCursor: typeof data?.next_cursor === 'string' ? data.next_cursor : null };
}

const apiService = {
  async getNotifications({ cursor = null, unread = false } = {}) {
    const { data } = await API.get(routes.list, { params: { limit: 20, ...(cursor ? { cursor } : {}), ...(unread ? { unread: true } : {}) } });
    return adaptPage(data);
  },
  async getUnreadCount() { const { data } = await API.get(routes.count); if (!Number.isSafeInteger(data?.unread_count) || data.unread_count < 0) throw new Error(); return data.unread_count; },
  async markAsRead(id) { await API.post(routes.read(id)); },
  async markAllAsRead() { await API.post(routes.allRead); },
  async deleteNotification(id) { await API.delete(routes.remove(id)); },
  async clearAllNotifications() { await API.post(routes.clear); },
};
const unavailableService = Object.fromEntries(Object.keys(apiService).map(key => [key, async () => { throw notificationUnavailable; }]));
export let notificationService;
export function resetService() {
  notificationService = MOCK_NOTIFICATIONS_ENABLED
    ? createMock(adaptPage, new URLSearchParams(location.search).get('notificationScenario'))
    : NOTIFICATIONS_ENABLED ? apiService : unavailableService;
}
resetService();
