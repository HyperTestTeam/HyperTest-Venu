import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BellRing,
  Check,
  CheckCheck,
  RefreshCw,
  RotateCcw,
  Store,
  Trash2,
} from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';
import { initialNotifications } from './notificationMockData';
import { formatNotificationDateTime, syncBackendNotifications, getNotificationSyncState } from './notificationStore';
import SectionSkeleton, { SectionError } from '../../../Components/Loading/SectionSkeleton';
import './notifications.css';

const FILTER_TABS = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'read', label: 'Read' },
];

export default function NotificationsPage({ notifications = [], setNotifications }) {
  const [filter, setFilter] = useState('all');
  const [syncing, setSyncing] = useState(false);
  const [, setTick] = useState(0);
  const syncStatus = getNotificationSyncState();

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(timer);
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

  const markAsRead = (id) => {
    setNotifications((items) =>
      items.map((item) => (item.id === id ? { ...item, read: true } : item)),
    );
  };

  const toggleRead = (id) => {
    setNotifications((items) =>
      items.map((item) => (item.id === id ? { ...item, read: !item.read } : item)),
    );
  };

  const deleteNotification = (id) => {
    setNotifications((items) => items.filter((item) => item.id !== id));
  };

  const markAllAsRead = () => {
    setNotifications((items) => items.map((item) => ({ ...item, read: true })));
  };

  const clearAll = () => {
    setNotifications([]);
  };

  const restoreDefaults = () => {
    setNotifications(initialNotifications);
    setFilter('all');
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
            Real-time Zaylo Store updates, withdrawal alerts, coin credits, and link activity.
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

      <section className="af-notif-welcome-banner">
        <div className="af-notif-welcome-left">
          <span className="af-notif-welcome-icon" aria-hidden="true">
            <Store size={20} />
          </span>
          <div>
            <strong>Welcome to Zaylo Store</strong>
            <p>
              Discover eligible products, create demo affiliate links, and manage your updates here.
            </p>
          </div>
        </div>
        <Link to={affiliatePath('store')} className="af-notif-store-cta">
          <span>Visit Zaylo Store</span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <div className="af-panel af-notif-panel">
        {syncStatus.error && <SectionError message={syncStatus.error} onRetry={handleSync} />}
        {syncStatus.loading && !notifications.length && <SectionSkeleton kind="notifications" label="Loading notifications" count={4} />}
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
                      onClick={() => markAsRead(notification.id)}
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
                    onClick={() => toggleRead(notification.id)}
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
                    onClick={() => deleteNotification(notification.id)}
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
