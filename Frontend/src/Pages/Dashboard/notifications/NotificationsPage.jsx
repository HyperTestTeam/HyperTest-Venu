import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, Check, CheckCheck, ChevronRight, CircleAlert, Gift, ShieldCheck, ShoppingBag, Wallet, Zap } from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';
import { notificationState, useNotificationState } from './notificationState';
import './notifications.css';

const icons = { product: ShoppingBag, flash_deal: Zap, affiliate_order: ShoppingBag, commission: Wallet,
  payout: Wallet, membership: Gift, account_security: ShieldCheck, system: Bell, warning: CircleAlert };
const fullDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const dayKey = value => new Date(value).toDateString();
function relativeTime(value, now) {
  const minutes = Math.max(0, Math.round((now - new Date(value).getTime()) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 1440 && dayKey(value) === dayKey(now)) return relative.format(-Math.round(minutes / 60), 'hour');
  if (dayKey(value) === dayKey(now - 86400000)) return 'Yesterday';
  return shortDate.format(new Date(value));
}
function groupLabel(value, now) {
  if (!value) return 'Earlier';
  if (dayKey(value) === dayKey(now)) return 'Today';
  if (dayKey(value) === dayKey(now - 86400000)) return 'Yesterday';
  return 'Earlier';
}

function NotificationRow({ item, save, saving, now }) {
  const Icon = icons[item.category] || Bell;
  const [broken, setBroken] = useState(false);
  const path = item.destination?.replace(/^\/dashboard\/?/, '');
  return <li className={`nc-row${item.read ? '' : ' is-unread'} nc-category-${item.category}`}>
    <span className="nc-icon" aria-hidden="true">
      {item.imageUrl && !broken
        ? <img src={item.imageUrl} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        : <Icon size={20} strokeWidth={2} />}
    </span>
    <div className="nc-content">
      <h3>{!item.read && <span className="nc-dot" aria-hidden="true" />}{item.title}</h3>
      <p>{item.message}</p>
      {!item.read && (
        <button
          type="button"
          className="nc-mark-one"
          disabled={saving}
          onClick={() => void save(item.id)}
          aria-label={'Mark as read: ' + item.title}
        >
          <Check size={14} aria-hidden="true" />
          <span>Mark as read</span>
        </button>
      )}
      <span className="af-sr">{item.read ? 'Read' : 'Unread'}</span>
    </div>
    {item.createdAt && <time className="nc-time" dateTime={item.createdAt} title={fullDate.format(new Date(item.createdAt))} aria-label={fullDate.format(new Date(item.createdAt))}>
      {relativeTime(item.createdAt, now)}
    </time>}
    {item.destination && <Link className="nc-action" to={affiliatePath(path)} aria-label={'Open ' + item.title}
      onClick={() => { if (!item.read) void save(item.id); }}><ChevronRight size={20} aria-hidden="true" /></Link>}
  </li>;
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const { count, countStatus, pages, status, saving } = useNotificationState({ loadCount: true });
  const page = pages[filter];
  const phase = status[filter];
  const loading = !phase || phase === 'loading';
  const unavailable = phase === 'unavailable';
  useEffect(() => { if (!phase) void notificationState.loadPage(filter); }, [filter, phase]);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60000); return () => window.clearInterval(timer); }, []);

  async function save(id) {
    setFailed(false);
    try { if (id) await notificationState.markAsRead(id); else await notificationState.markAllAsRead(); }
    catch { setFailed(true); }
  }
  const retry = () => { void notificationState.loadCount(); void notificationState.loadPage(filter, page?.nextCursor); };
  const groups = [];
  for (const item of page?.items || []) {
    const label = groupLabel(item.createdAt, now);
    if (groups.at(-1)?.label !== label) groups.push({ label, items: [] });
    groups.at(-1).items.push(item);
  }
  return <section className="nc-page" aria-labelledby="nc-title">
    <div className="nc-heading">
      <button type="button" aria-label="Back to dashboard" onClick={() => navigate(window.history.state?.idx > 0 ? -1 : affiliatePath())}><ArrowLeft size={20} aria-hidden="true" /></button>
      <h1 id="nc-title">Notifications</h1>
    </div>
    {!unavailable && <div className="nc-toolbar">
      <div className="nc-filters" role="group" aria-label="Notification filter">
        <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
        <button type="button" aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>
          Unread <span className="nc-count" aria-live="polite">{countStatus === 'ready' || saving ? count : '–'}</span>
        </button>
      </div>
      <button type="button" className="nc-mark-all" disabled={!page || saving || !count} onClick={() => save()}>
        <CheckCheck size={18} aria-hidden="true" />Mark all as read
      </button>
    </div>}
    {failed && <p role="alert" className="nc-error">Couldn’t save your change. Please try again.</p>}
    {groups.map((group, index) => <section className="nc-group" key={`${group.label}-${index}`} aria-label={group.label}>
      <h2>{group.label}</h2>
      <ul className="nc-list">{group.items.map(item => <NotificationRow key={item.id} item={item} save={save} saving={saving} now={now} />)}</ul>
    </section>)}
    {loading && !page?.items.length && <div role="status" aria-label="Loading notifications" className="nc-skeletons">
      {[0, 1, 2].map(index => <div className="nc-skeleton" key={index}><span /><div><span /><span /></div></div>)}
    </div>}
    {unavailable && <div role="status" className="nc-message"><Bell /><h2>Notifications are unavailable</h2><p>Please check back later for updates.</p></div>}
    {(phase === 'error' || countStatus === 'error') && <div role="alert" className="nc-message">
      <p>{phase === 'error' ? 'Couldn’t load notifications.' : 'Couldn’t load the unread count.'}</p>
      <button type="button" onClick={phase === 'error' ? retry : notificationState.loadCount}>Try again</button>
    </div>}
    {phase === 'ready' && !page?.items.length && <div className="nc-message" role="status">
      <MotionArtwork kind="noNotifications" size={64} /><h2>{filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}</h2>
    </div>}
    {phase === 'loading-more' && <LoadingFeedback scope="inline" kind="notifications" label="Loading more notifications…" />}
    {phase === 'ready' && page?.nextCursor && <button type="button" className="nc-more" disabled={saving}
      onClick={() => notificationState.loadPage(filter, page.nextCursor)}>Load more</button>}
  </section>;
}
import { MotionArtwork, LoadingFeedback } from '../../../Components/Loading/LoadingFeedback';
