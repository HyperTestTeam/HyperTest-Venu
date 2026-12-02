import { BellRing, Check } from 'lucide-react';

export default function NotificationsPage({ notifications, setNotifications }) {
  return (
    <>
      <div className="af-page-heading">
        <h1>Your updates</h1>
        <p>Local demonstration notifications. Push notifications are not connected.</p>
        <button onClick={() => setNotifications(items => items.map(item => ({ ...item, read: true })))}>
          Mark all as read
        </button>{' '}
        <button onClick={() => setNotifications([])}>Clear notifications</button>
      </div>
      <div className="af-panel">
        {notifications.map(notification => (
          <article key={notification.id} className="af-list-row">
            <div>
              <small>{notification.read ? 'READ' : '● UNREAD'}</small>
              <h3>{notification.title}</h3>
              <p>{notification.text}</p>
            </div>
            <button
              disabled={notification.read}
              onClick={() => setNotifications(items => items.map(item => (
                item.id === notification.id ? { ...item, read: true } : item
              )))}
            >
              <Check size={16} /> Mark read
            </button>
          </article>
        ))}
        {!notifications.length && (
          <div className="af-empty">
            <BellRing size={36} />
            <h2>You’re all caught up</h2>
          </div>
        )}
      </div>
    </>
  );
}
