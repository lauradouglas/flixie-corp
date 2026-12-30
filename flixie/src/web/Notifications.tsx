import { LockedEpisode } from './EpisodeMessage';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Bell, Check, CheckCheck, RefreshCw } from 'lucide-react';
import { useSession } from './auth';
import { Avatar, Empty, ErrorState, Link, Loading, Sheet } from './components';
import {object,text} from './models';
import {useLoad,errorMessage} from './hooks';
import type { SharedInbox } from './useInbox';
import { navigate } from './routing';
import type { InboxItem } from './social';
import './social.css';
import './notifications.css';

export function NotificationBell({ first, current, expanded = false, onOpen }: {
  first: SharedInbox; current: boolean; expanded?: boolean; onOpen?: () => void;
}) {
  const unread = first.unreadCount;
  const label = unread ? `Notifications, ${unread} unread` : first.error ? 'Notifications, inbox unavailable' : 'Notifications';
  const content = <><Bell size={21} aria-hidden="true" />{!!unread && <span aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}</>;
  return onOpen
    ? <button type="button" className="fx-icon-button fx-notification-bell" aria-label={label} aria-haspopup="dialog" aria-expanded={expanded} onClick={onOpen}>{content}</button>
    : <Link to="/app/notifications" className="fx-icon-button fx-notification-bell" aria-current={current ? 'page' : undefined} aria-label={label}>{content}</Link>;
}

type InboxProps = { first: SharedInbox };

export function NotificationPanel({ onClose, ...props }: InboxProps & { onClose: () => void; onNavigate: () => void }) {
  return <Sheet title="Notifications" className="fx-notification-panel" onClose={onClose}>
    <NotificationsPage {...props} panel />
  </Sheet>;
}

export default function NotificationsPage({ first, panel = false, onNavigate }: InboxProps & { panel?: boolean; onNavigate?: () => void }) {
  const { api, user } = useSession();
  const owner = useRef({ uid: user!.externalId, id: user!.id }), active = useRef(true), lock = useRef(false);
  const [selected,select]=useState<InboxItem>();
  const [extra, setExtra] = useState<InboxItem[]>([]), [cursor, setCursor] = useState<string | null | undefined>();
  const [filter, setFilter] = useState<'all' | 'unread'>('all'), [busy, setBusy] = useState(''), [error, setError] = useState('');
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const items = [...new Map([...(first.data?.items ?? []), ...extra].map(item => [item.id, item])).values()];
  const next = cursor === undefined ? first.data?.nextCursor : cursor;
  function refresh() { setExtra([]); setCursor(undefined); first.retry(); setError(''); }
  async function action(key: string, run: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true; setBusy(key); setError('');
    try { await run(); }
    catch (error) { if (active.current) setError(errorMessage(error)); }
    finally { lock.current = false; if (active.current) setBusy(''); }
  }
  function updateRead(id: string | null, read: boolean) {
    first.updateRead(id, read);
    if (active.current) setExtra(previous => previous.map(item => id === null || item.id === id ? { ...item, read } : item));
  }
  async function setRead(item: InboxItem, read: boolean) {
    await api.setNotificationRead(owner.current.uid, item.id, read);
    updateRead(item.id, read);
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
    updateRead(null, true);
  })}><CheckCheck size={17} aria-hidden="true" />Mark all read</button>;
  return <section className={`fx-notifications${panel ? ' fx-notifications-in-panel' : ''}`} aria-label="Notification inbox">
    {selected&&<NoticeDetail key={selected.id} item={selected} close={()=>select(undefined)} refresh={refresh}/>}
    {!panel && <div className="fx-welcome"><div><h1>Notifications</h1><p>Invitations, requests and updates from your film people.</p></div></div>}
    <div className="fx-notifications-toolbar">
      <div className="fx-notifications-filters" role="group" aria-label="Notification filter">
        <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All activity</button>
        <button type="button" aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>Unread{first.data ? <span>{first.data.unreadCount}</span> : null}</button>
      </div>
      <button type="button" className="fx-icon-button" aria-label="Refresh inbox" title="Refresh inbox" disabled={!!busy || first.refreshing} onClick={refresh}><RefreshCw size={18} aria-hidden="true" /></button>
      <div className="fx-notifications-read-all">{markAll}</div>
    </div>
    <div className="fx-notifications-scroll" aria-busy={first.refreshing}>
      {first.error && first.data && <ErrorState message={first.error} retry={refresh} />}
      {error && <ErrorState message={error} />}
      {first.loading ? <Loading layout="activity" label="Loading notifications…" /> : first.error && !first.data ? <ErrorState message={first.error} retry={first.retry} /> : visible.length ? <ul className="fx-notifications-list">{visible.map(item => <li key={item.id} data-unread={!item.read}>
        {item.sender ? <Avatar person={item.sender} /> : <img src="/web/flixie-f.png" alt="" width={34} height={34} />}
        <div className="fx-notifications-copy">
          <ItemHeading>{item.title}{!item.read && <span className="fx-notifications-dot" role="img" aria-label="Unread" />}</ItemHeading>
          {item.sender && <p className="fx-notifications-sender">@{item.sender.username}</p>}
          <p className="fx-notifications-message">{item.message}</p>
          {item.createdAt && Number.isFinite(new Date(item.createdAt).getTime()) && <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>}
          <div className="fx-notifications-actions">
            {item.destination.native ? <a className="fx-text-button" href={item.destination.href}>{item.destination.label}<ArrowUpRight size={15} aria-hidden="true" /></a> : <button className="fx-text-button" type="button" disabled={!!busy} onClick={() => void action(item.id, async () => {
              if (!item.read) await setRead(item, true);
              if(active.current&&item.destination.detail){select(item);return}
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

function NoticeDetail({item,close,refresh}:{item:InboxItem;close:()=>void;refresh:()=>void}){
 const {api,user}=useSession(),{detail,key}=item.destination;
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const invite='/community/invitations/'+encodeURIComponent(key);
 const preview=useLoad(item.id,async signal=>{
 if(detail==='community')return object(await api.request(invite,{signal}));
 if(detail==='episode')return object(await api.request('/users/me/close-friends/episode-messages/'+encodeURIComponent(key),{signal}));
 return {}
 });
 const [messages,set]=useState<{mine:boolean;text:string}[]>();
 async function respond(yes:boolean){
 if(busy)return;
 setBusy(true);setError('');
 try{
 api.assertIdentity(user.externalId);
 if(detail==='episode'){set(await api.openEpisode(user.externalId,key));return}
 if(detail==='community')await api.request(invite+'/accept',{method:'POST',body:{}});
 else await api.request('/requests/update',{method:'POST',body:{id:key,status:yes?'ACCEPTED':'DECLINED',response:''}});
 setNotice(yes?'Invitation accepted.':'Invitation declined.');refresh()
 }catch(e){setError(errorMessage(e))}finally{setBusy(false)}
 }
 return <Sheet title={item.title} onClose={close} dismissible={!busy}>
 <p>{item.message}</p>
 {error&&<p role="alert">{error}</p>}
 {notice?<p role="status">{notice}</p>:preview.loading?<p>Opening…</p>:preview.error?<ErrorState message={preview.error} retry={preview.retry}/>:detail==='episode'?
 messages?messages.map((line,i)=><p key={i}><strong>{line.mine?'You':item.sender?.username||'Friend'}</strong> {line.text}</p>):preview.data?.watched===true?<button className="fx-button" disabled={busy} onClick={()=>respond(true)}>Open messages</button>:<LockedEpisode item={preview.data??{}} refresh={preview.retry}/>:
 <>{detail==='community'&&<><h3>{text(preview.data?.name)}</h3><p>{text(preview.data?.description)}</p></>}
 <div className="fxt-line"><button className="fx-button fx-primary" disabled={busy} onClick={()=>respond(true)}>Accept invitation</button>
 {detail==='group'&&<button className="fx-button" disabled={busy} onClick={()=>respond(false)}>Decline</button>}</div></>}
 </Sheet>
}
