import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Bell, Check, CheckCheck, RefreshCw } from 'lucide-react';
import { useSession } from './auth';
import { Avatar, Empty, ErrorState, Link, Loading, Sheet } from './components';
import { errorMessage, useLoad } from './hooks';
import { navigate } from './routing';
import type { InboxItem } from './social';
import './social.css';
import './notifications.css';

export function NotificationBell({ revision, current, expanded = false, onOpen }: {
  revision: number; current: boolean; expanded?: boolean; onOpen?: () => void;
}) {
  const { api, user } = useSession(), [tick, setTick] = useState(0), owner = user!;
  const result = useLoad(`bell:${owner.id}:${revision}:${tick}`, signal => api.inbox(owner.externalId, owner.id, null, signal));
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') setTick(n => n + 1); };
    const timer = setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [owner.id]);
  const unread = result.data?.unreadCount;
  const label = unread ? `Notifications, ${unread} unread` : result.error ? 'Notifications, inbox unavailable' : 'Notifications';
  const content = <><Bell size={21} aria-hidden="true" />{!!unread && <span aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}</>;
  return onOpen
    ? <button type="button" className="fx-icon-button fx-notification-bell" aria-label={label} aria-haspopup="dialog" aria-expanded={expanded} onClick={onOpen}>{content}</button>
    : <Link to="/app/notifications" className="fx-icon-button fx-notification-bell" aria-current={current ? 'page' : undefined} aria-label={label}>{content}</Link>;
}

type InboxProps = { revision: number; onChanged: () => void };

export function NotificationPanel({ onClose, ...props }: InboxProps & { onClose: () => void; onNavigate: () => void }) {
  return <Sheet title="Notifications" className="fx-notification-panel" onClose={onClose}>
    <NotificationsPage {...props} panel />
  </Sheet>;
}

export default function NotificationsPage({ revision, onChanged, panel = false, onNavigate }: InboxProps & { panel?: boolean; onNavigate?: () => void }) {
  const { api, user } = useSession();
  const owner = useRef({ uid: user!.externalId, id: user!.id }), active = useRef(true), lock = useRef(false);
  const first = useLoad(`inbox:${owner.current.id}:${revision}`, signal => api.inbox(owner.current.uid, owner.current.id, null, signal));
  const [extra, setExtra] = useState<InboxItem[]>([]), [cursor, setCursor] = useState<string | null | undefined>();
  const [filter, setFilter] = useState<'all' | 'unread'>('all'), [busy, setBusy] = useState(''), [error, setError] = useState('');
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { setExtra([]); setCursor(undefined); }, [revision]);
  const items = [...new Map([...(first.data?.items ?? []), ...extra].map(item => [item.id, item])).values()];
  const next = cursor === undefined ? first.data?.nextCursor : cursor;
  function refresh() { setExtra([]); setCursor(undefined); first.retry(); onChanged(); setError(''); }
  async function action(key: string, run: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true; setBusy(key); setError('');
    try { await run(); if (active.current) onChanged(); }
    catch (error) { if (active.current) setError(errorMessage(error)); }
    finally { lock.current = false; if (active.current) setBusy(''); }
  }
  function updateRead(id: string | null, read: boolean) {
    first.updateData(page => ({
      ...page,
      unreadCount: id === null ? 0 : Math.max(0, page.unreadCount + (read ? -1 : 1)),
      items: page.items.map(item => id === null || item.id === id ? { ...item, read } : item),
    }));
    setExtra(previous => previous.map(item => id === null || item.id === id ? { ...item, read } : item));
  }
  async function setRead(item: InboxItem, read: boolean) {
    await api.setNotificationRead(owner.current.uid, item.id, read);
    if (active.current) updateRead(item.id, read);
  }
  async function more() {
    if (!next || lock.current) return;
    const pageCursor = next;
    lock.current = true; setBusy('more'); setError('');
    try {
      const page = await api.inbox(owner.current.uid, owner.current.id, pageCursor);
      if (!active.current) return;
      if (page.nextCursor === pageCursor) throw Error('More notifications could not be loaded. Try again.');
      setExtra(previous => [...previous, ...page.items]); setCursor(page.nextCursor);
    } catch (error) { if (active.current) setError(errorMessage(error)); }
    finally { lock.current = false; if (active.current) setBusy(''); }
  }
  const visible = filter === 'unread' ? items.filter(item => !item.read) : items;
  const ItemHeading = panel ? 'h3' : 'h2';
  const markAll = <button type="button" className="fx-text-button" disabled={!!busy || !first.data?.unreadCount} onClick={() => void action('all', async () => {
    await api.readAllNotifications(owner.current.uid);
    if (active.current) updateRead(null, true);
  })}><CheckCheck size={17} aria-hidden="true" />Mark all read</button>;
  return <section className={`fx-notifications${panel ? ' fx-notifications-in-panel' : ''}`} aria-label="Notification inbox">
    {!panel && <div className="fx-welcome"><div><h1>Notifications</h1><p>Invitations, requests and updates from your film people.</p></div></div>}
    <div className="fx-notifications-toolbar">
      <div className="fx-notifications-filters" role="group" aria-label="Notification filter">
        <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All activity</button>
        <button type="button" aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>Unread{first.data ? <span>{first.data.unreadCount}</span> : null}</button>
      </div>
      <button type="button" className="fx-icon-button" aria-label="Refresh inbox" title="Refresh inbox" disabled={!!busy || first.loading} onClick={refresh}><RefreshCw size={18} aria-hidden="true" /></button>
      <div className="fx-notifications-read-all">{markAll}</div>
    </div>
    <div className="fx-notifications-scroll" aria-busy={first.loading}>
      {error && <ErrorState message={error} />}
      {first.loading ? <Loading layout="activity" label="Loading notifications…" /> : first.error ? <ErrorState message={first.error} retry={first.retry} /> : visible.length ? <ul className="fx-notifications-list">{visible.map(item => <li key={item.id} data-unread={!item.read}>
        {item.sender ? <Avatar person={item.sender} /> : <img src="/web/flixie-f.png" alt="" width={34} height={34} />}
        <div className="fx-notifications-copy">
          <ItemHeading>{item.title}{!item.read && <span className="fx-notifications-dot" role="img" aria-label="Unread" />}</ItemHeading>
          {item.sender && <p className="fx-notifications-sender">@{item.sender.username}</p>}
          <p className="fx-notifications-message">{item.message}</p>
          {item.createdAt && Number.isFinite(new Date(item.createdAt).getTime()) && <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>}
          <div className="fx-notifications-actions">
            {item.destination.native ? <a className="fx-text-button" href={item.destination.href}>{item.destination.label}<ArrowUpRight size={15} aria-hidden="true" /></a> : <button className="fx-text-button" type="button" disabled={!!busy} onClick={() => void action(item.id, async () => {
              if (!item.read) await setRead(item, true);
              if (active.current) { navigate(item.destination.href); onNavigate?.(); }
            })}>{item.destination.label}<ArrowUpRight size={15} aria-hidden="true" /></button>}
            <button className="fx-icon-button fx-notifications-read" type="button" aria-label={`${item.read ? 'Mark unread' : 'Mark read'}: ${item.title}`} title={item.read ? 'Mark unread' : 'Mark read'} aria-pressed={item.read} disabled={!!busy} onClick={() => void action(item.id, () => setRead(item, !item.read))}><Check size={17} aria-hidden="true" /></button>
          </div>
        </div>
      </li>)}</ul> : <Empty title={filter === 'unread' ? (first.data?.unreadCount ? 'No unread updates on this page' : 'You’re all caught up') : 'No notifications yet'}>{filter === 'unread' ? (first.data?.unreadCount ? 'Load more notifications to see earlier unread activity.' : 'Your unread updates will appear here.') : 'Friend requests, Watch Plan invitations and activity will appear here.'}</Empty>}
      {next && <button className="fx-button fx-notifications-more" type="button" disabled={!!busy} onClick={() => void more()}>{busy === 'more' ? 'Loading…' : 'Load more notifications'}</button>}
    </div>
  </section>;
}
