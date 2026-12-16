import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BellRing,
  Check,
  CheckCheck,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Send,
  Store,
  Trash2,
} from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';
import { initialNotifications } from './notificationMockData';
import {
  clearAllNotifications,
  deleteSingleNotification,
  formatNotificationDateTime,
  getNotificationMeta,
  markAllNotificationsRead,
  markNotificationRead,
  sendAdminNotification,
  subscribeNotificationMeta,
  syncBackendNotifications,
} from './notificationStore';
import './notifications.css';

const FILTER_TABS = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'read', label: 'Read' },
];

const ADMIN_CATEGORIES = ['Announcement', 'Product', 'Offer', 'Earnings', 'System'];
const ADMIN_AUDIENCES = [
  { value: 'ALL', label: 'All users' },
  { value: 'AFFILIATES', label: 'All affiliates' },
  { value: 'ACTIVE_MEMBERS', label: 'Active members only' },
];

export default function NotificationsPage({ notifications = [], setNotifications }) {
  const [filter, setFilter] = useState('all');
  const [syncing, setSyncing] = useState(false);
  const [canSend, setCanSend] = useState(() => getNotificationMeta().canSend);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('Announcement');
  const [targetAudience, setTargetAudience] = useState('ALL');
  const [actionRoute, setActionRoute] = useState('');
  const [actionLabel, setActionLabel] = useState('');
  const [sending, setSending] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminSuccess, setAdminSuccess] = useState('');
  const [, setTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 30000);
    const unsubMeta = subscribeNotificationMeta((meta) => setCanSend(Boolean(meta?.canSend)));
    syncBackendNotifications();
    return () => {
      clearInterval(timer);
      unsubMeta();
    };
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await syncBackendNotifications();
    } finally {
      setSyncing(false);
    }
  };

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications],
  );
  const readCount = notifications.length - unreadCount;

  const visibleNotifications = useMemo(() => {
    if (filter === 'unread') return notifications.filter((item) => !item.read);
    if (filter === 'read') return notifications.filter((item) => item.read);
    return notifications;
  }, [notifications, filter]);

  const markAsRead = (notification) => {
    markNotificationRead(notification, true);
  };

  const toggleRead = (notification) => {
    markNotificationRead(notification, !notification.read);
  };

  const deleteNotification = (notification) => {
    deleteSingleNotification(notification);
  };

  const markAllAsRead = () => {
    markAllNotificationsRead();
  };

  const clearAll = () => {
    clearAllNotifications();
  };

  const restoreDefaults = () => {
    setNotifications(initialNotifications);
    setFilter('all');
  };

  const handleSendAdminNotification = async (event) => {
    event.preventDefault();
    setAdminError('');
    setAdminSuccess('');

    if (!title.trim() || !message.trim()) {
      setAdminError('Please enter both a title and message.');
      return;
    }

    setSending(true);
    try {
      const result = await sendAdminNotification({
        title: title.trim(),
        message: message.trim(),
        category,
        target_audience: targetAudience,
        action_route: actionRoute.trim(),
        action_label: actionLabel.trim(),
      });
      setTitle('');
      setMessage('');
      setActionRoute('');
      setActionLabel('');
      setAdminSuccess(
        `Notification sent to ${result?.recipients_count ?? 0} recipient(s) in real time.`,
      );
    } catch (err) {
      setAdminError(err?.response?.data?.error || 'Unable to send notification.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="af-notifications-page">
      <div className="af-notif-header">
        <div className="af-page-heading">
          <div className="af-notif-title-row">
            <h1>Your updates</h1>
            <span className="af-notif-live-pill">
              <i aria-hidden="true" /> Live
            </span>
            {unreadCount > 0 && (
              <span className="af-notif-unread-pill">{unreadCount} unread</span>
            )}
          </div>
          <p>
            Real-time admin announcements, Zaylo Store updates, withdrawal alerts, coin credits, and link activity.
          </p>
        </div>

        <div className="af-notif-top-actions">
          <button
            type="button"
            className="af-notif-btn"
            onClick={handleSync}
            disabled={syncing}
          >
            <RefreshCw size={15} className={syncing ? 'zp-spin' : ''} aria-hidden="true" />
            <span>{syncing ? 'Syncing...' : 'Sync'}</span>
          </button>
          <button
            type="button"
            className="af-notif-btn"
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
          >
            <CheckCheck size={16} aria-hidden="true" />
            <span>Mark all as read</span>
          </button>
          <button
            type="button"
            className="af-notif-btn af-notif-btn-danger"
            onClick={clearAll}
            disabled={notifications.length === 0}
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>Clear all</span>
          </button>
        </div>
      </div>

      {canSend && (
        <section className="af-panel af-notif-admin-composer" aria-label="Send real-time admin notification">
          <div className="af-notif-admin-head">
            <span className="af-notif-welcome-icon" aria-hidden="true">
              <Megaphone size={20} />
            </span>
            <div>
              <h2>Send real-time notification</h2>
              <p>Broadcast an instant update to ZayloPe users.</p>
            </div>
          </div>

          <form className="af-notif-admin-form" onSubmit={handleSendAdminNotification}>
            <div className="af-notif-admin-grid">
              <input
                type="text"
                placeholder="Notification title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Notification category"
              >
                {ADMIN_CATEGORIES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                aria-label="Target audience"
              >
                {ADMIN_AUDIENCES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </div>

            <textarea
              rows={3}
              placeholder="Write your announcement or update..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />

            <div className="af-notif-admin-grid af-notif-admin-actions-row">
              <input
                type="text"
                placeholder="Optional route (e.g. store, flash-deals, earnings)"
                value={actionRoute}
                onChange={(e) => setActionRoute(e.target.value)}
                maxLength={120}
              />
              <input
                type="text"
                placeholder="Optional button label (e.g. Explore Zaylo Store)"
                value={actionLabel}
                onChange={(e) => setActionLabel(e.target.value)}
                maxLength={80}
              />
              <button
                type="submit"
                className="af-notif-store-cta"
                disabled={sending}
              >
                <Send size={15} aria-hidden="true" />
                <span>{sending ? 'Sending...' : 'Send notification'}</span>
              </button>
            </div>

            {adminError && <p className="af-notif-admin-alert is-error" role="alert">{adminError}</p>}
            {adminSuccess && <p className="af-notif-admin-alert is-success" role="status">{adminSuccess}</p>}
          </form>
        </section>
      )}

      <section className="af-notif-welcome-banner">
        <div className="af-notif-welcome-left">
          <span className="af-notif-welcome-icon" aria-hidden="true">
            <Store size={20} />
          </span>
          <div>
            <strong>Welcome to Zaylo Store</strong>
            <p>
              Discover eligible products, create affiliate links, and manage your updates here.
            </p>
          </div>
        </div>
        <Link to={affiliatePath('store')} className="af-notif-store-cta">
          <span>Visit Zaylo Store</span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <div className="af-panel af-notif-panel">
        <div className="af-notif-toolbar">
          <div className="af-notif-tabs" role="tablist" aria-label="Filter notifications">
            {FILTER_TABS.map((tab) => {
              const count =
                tab.value === 'all'
                  ? notifications.length
                  : tab.value === 'unread'
                    ? unreadCount
                    : readCount;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.value}
                  className={`af-notif-tab${filter === tab.value ? ' active' : ''}`}
                  onClick={() => setFilter(tab.value)}
                >
                  <span>{tab.label}</span>
                  <small>{count}</small>
                </button>
              );
            })}
          </div>
        </div>

        {visibleNotifications.length > 0 ? (
          <div className="af-notif-list">
            {visibleNotifications.map((notification) => (
              <article
                key={notification.id}
                className={`af-notif-item${notification.read ? ' is-read' : ' is-unread'}`}
              >
                <div className="af-notif-main">
                  <div className="af-notif-meta">
                    <span className={`af-notif-status${notification.read ? ' read' : ' unread'}`}>
                      {notification.read ? 'Read' : 'Unread'}
                    </span>
                    {notification.category && (
                      <span className="af-notif-category">{notification.category}</span>
                    )}
                    {notification.sender && (
                      <span className="af-notif-sender">From {notification.sender}</span>
                    )}
                    {(notification.createdAt || notification.time) && (
                      <time
                        className="af-notif-time"
                        dateTime={
                          notification.createdAt
                            ? new Date(Number(notification.createdAt)).toISOString()
                            : undefined
                        }
                      >
                        {formatNotificationDateTime(notification.createdAt, notification.time)}
                      </time>
                    )}
                  </div>
                  <h3>{notification.title}</h3>
                  <p>{notification.text}</p>
                  {notification.actionRoute && (
                    <Link
                      to={affiliatePath(notification.actionRoute)}
                      className="af-notif-action-link"
                      onClick={() => markAsRead(notification)}
                    >
                      <span>{notification.actionLabel || 'Open'}</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  )}
                </div>

                <div className="af-notif-actions">
                  <button
                    type="button"
                    className={`af-notif-read-btn${notification.read ? ' is-read' : ''}`}
                    onClick={() => toggleRead(notification)}
                    aria-label={
                      notification.read
                        ? `Mark "${notification.title}" as unread`
                        : `Mark "${notification.title}" as read`
                    }
                  >
                    <Check size={15} aria-hidden="true" />
                    <span>{notification.read ? 'Read' : 'Mark as read'}</span>
                  </button>
                  <button
                    type="button"
                    className="af-notif-delete-btn"
                    onClick={() => deleteNotification(notification)}
                    aria-label={`Delete "${notification.title}"`}
                    title="Delete notification"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="af-notif-empty">
            <BellRing size={34} aria-hidden="true" />
            <h2>
              {notifications.length === 0
                ? 'You’re all caught up'
                : `No ${filter} notifications`}
            </h2>
            <p>
              {notifications.length === 0
                ? 'All notifications have been cleared.'
                : 'Switch tabs or restore welcome store notifications.'}
            </p>
            {notifications.length === 0 && (
              <button
                type="button"
                className="af-notif-restore-btn"
                onClick={restoreDefaults}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Restore welcome updates</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
