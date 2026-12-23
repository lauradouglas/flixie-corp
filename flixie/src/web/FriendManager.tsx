import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Search, UserPlus, UserRoundMinus } from 'lucide-react';
import { useSession } from './auth';
import { Avatar, Empty, ErrorState, Link, Loading, Sheet } from './components';
import { errorMessage } from './hooks';
import { MemberCache, useMemberFeed } from './useMemberFeed';
import type { Person } from './models';
import { connectionState, type FriendRequest } from './social';
import { profilePath } from './routing';
import './social.css';
type Connections = {friends: Person[]; requests: FriendRequest[]};
export default function FriendManager({revision,onChanged,onRemoved}:{revision:number;onChanged:()=>void;onRemoved:(id:string)=>void}){
  const {api,user}=useSession(),owner=useRef({uid:user!.externalId,id:user!.id}),active=useRef(true),lock=useRef(false),searchAbort=useRef<AbortController|null>(null);
  const cache = useContext(MemberCache);
  const data = useMemberFeed(cache?.connections, owner.current.id, async signal => {
    const [friends, requests] = await Promise.all([
      api.profileFriends(signal), api.friendRequests(owner.current.uid, owner.current.id, signal),
    ]);
    return {friends, requests};
  }, revision);
  const [finding,setFinding]=useState(false),[query,setQuery]=useState(''),[results,setResults]=useState<Person[]|null>(null),[searching,setSearching]=useState(false),[searchError,setSearchError]=useState(''),[busy,setBusy]=useState(''),[error,setError]=useState(''),[status,setStatus]=useState(''),[tab,setTab]=useState<'incoming'|'sent'>('incoming'),[removing,setRemoving]=useState<Person|null>(null);
  useEffect(()=>{active.current=true;return()=>{active.current=false;searchAbort.current?.abort();};},[]);
  const incoming=data.data?.requests.filter(r=>r.status==='PENDING'&&r.to.id===owner.current.id)??[],sent=data.data?.requests.filter(r=>r.status==='PENDING'&&r.from.id===owner.current.id)??[];
  function refresh(){onChanged();setError('');}
  async function search(event:FormEvent){event.preventDefault();searchAbort.current?.abort();const controller=new AbortController();searchAbort.current=controller;setSearching(true);setSearchError('');setResults(null);
    try{const people=await api.searchPeople(owner.current.uid,owner.current.id,query,controller.signal);if(active.current&&!controller.signal.aborted)setResults(people);}catch(error){if(active.current&&!controller.signal.aborted)setSearchError(errorMessage(error));}finally{if(active.current&&!controller.signal.aborted)setSearching(false);}}
  async function act(key: string, run: () => Promise<(current: Connections) => Connections>, message: string) {
    if (lock.current || !data.data) return;
    lock.current = true;
    setBusy(key); setError(''); setStatus('');
    try {
      const apply = await run();
      if (!active.current) return;
      const snapshot = cache?.connections.snapshot;
      const updated = apply(snapshot?.key === owner.current.id ? snapshot.data : data.data);
      if (cache) cache.connections.snapshot = {key: owner.current.id, data: updated, savedAt: Date.now()};
      data.updateData(() => updated);
      setRemoving(null); setStatus(message);
    } catch (error) {
      if (active.current) setError(`${errorMessage(error)} Refresh your friends and requests before trying again.`);
    } finally {
      lock.current = false;
      if (active.current) setBusy('');
    }
  }
  async function invite(person: Person) {
    const sent = await api.sendFriendRequest(owner.current.uid, owner.current.id, person);
    const request: FriendRequest = {...sent, from: user!, to: person, status: 'PENDING'};
    return (current: Connections) => ({...current, requests: [request, ...current.requests.filter(item => item.id !== sent.id)]});
  }
  async function reply(request: FriendRequest, status: 'ACCEPTED' | 'DECLINED') {
    const saved = await api.replyToFriend(owner.current.uid, owner.current.id, request.id, status);
    if (saved.requesterId !== request.from.id) throw new Error('The friend request changed.');
    return (current: Connections) => {
      const friends = saved.status === 'ACCEPTED' && !current.friends.some(item => item.id === saved.requesterId)
        ? [...current.friends, request.from].sort((a,b) => a.username.localeCompare(b.username))
        : current.friends;
      return {friends, requests: current.requests.filter(item => item.id !== saved.id)};
    };
  }
  async function cancel(id: string) {
    const saved = await api.cancelFriendRequest(owner.current.uid, owner.current.id, id);
    return (current: Connections) => ({...current, requests: current.requests.filter(item => item.id !== saved.id)});
  }
  async function remove(id: string) {
    const saved = await api.removeFriend(owner.current.uid, owner.current.id, id);
    if (active.current) onRemoved(saved.friendId);
    return (current: Connections) => ({...current, friends: current.friends.filter(item => item.id !== saved.friendId)});
  }
  const requestRows=tab==='incoming'?incoming:sent;
  return <section className="fx-social" aria-labelledby="friends-heading"><div className="fx-section-head"><h2 id="friends-heading">Your friends{data.data?` · ${data.data.friends.length}`:''}</h2><button type="button" className="fx-button fx-primary" disabled={!!busy} onClick={()=>setFinding(value=>!value)}><UserPlus size={18} aria-hidden="true"/>{finding?'Close search':'Add friends'}</button></div>
    {finding&&<form className="fx-people-search" onSubmit={e=>void search(e)}><label>Find people by username<input type="search" value={query} onChange={e=>setQuery(e.target.value)} minLength={2} maxLength={50} autoComplete="off" placeholder="Search a username" disabled={!!busy}/></label><button className="fx-button" disabled={searching||!!busy||query.trim().length<2}><Search size={18} aria-hidden="true"/>{searching?'Searching…':'Search people'}</button>
      {searchError&&<ErrorState message={searchError}/>} {results&&<div className="fx-people-results" aria-live="polite">{results.length?<ul className="fx-social-list">{results.map(person=>{const relation=connectionState(person.id,owner.current.id,data.data?.friends??[],data.data?.requests??[]);return <li key={person.id}><Link to={profilePath(person.id)} className="fx-social-person"><Avatar person={person}/><strong>@{person.username}</strong></Link><button type="button" className="fx-button" disabled={!!busy||data.loading||!!data.error||relation!=='none'} onClick={()=>void act(`add:${person.id}`,()=>invite(person),`Friend request sent to @${person.username}.`)}>{busy===`add:${person.id}`?'Sending…':({none:'Add friend',friends:'Friends',incoming:'Incoming request',sent:'Request sent',self:'You'})[relation]}</button></li>;})}</ul>:<p>No matching people. Try another username.</p>}</div>}
    </form>}
    {status&&<p className="fx-social-status" role="status">{status}</p>}{error&&!removing&&<ErrorState message={error} retry={refresh}/>}
    {data.loading?<Loading layout="rows" label="Loading your friends and requests…"/>:data.error?<ErrorState message={data.error} retry={data.retry}/>:<>
      {data.data?.friends.length?<ul className="fx-social-list">{data.data.friends.map(person=><li key={person.id}><Link to={profilePath(person.id)} className="fx-social-person"><Avatar person={person}/><strong>@{person.username}</strong><ArrowRight size={17} aria-hidden="true"/></Link><button className="fx-text-button" type="button" disabled={!!busy} aria-label={`Remove @${person.username} as a friend`} onClick={()=>{setError('');setRemoving(person);}}><UserRoundMinus size={17} aria-hidden="true"/>Remove</button></li>)}</ul>:<Empty title="Find your film people">Search for a username and send a friend request to get started.</Empty>}
      <section className="fx-friend-requests" aria-labelledby="friend-requests-heading"><div className="fx-section-head"><h2 id="friend-requests-heading">Friend requests</h2><button type="button" className="fx-text-button" disabled={!!busy} onClick={refresh}>Refresh</button></div><div className="fx-social-tabs" role="group" aria-label="Friend request direction"><button type="button" className="fx-button" aria-pressed={tab==='incoming'} onClick={()=>setTab('incoming')}>Incoming · {incoming.length}</button><button type="button" className="fx-button" aria-pressed={tab==='sent'} onClick={()=>setTab('sent')}>Sent · {sent.length}</button></div>
        {requestRows.length?<ul className="fx-social-list">{requestRows.map(request=>{const peer=tab==='incoming'?request.from:request.to;return <li key={request.id}><Link to={profilePath(peer.id)} className="fx-social-person"><Avatar person={peer}/><strong>@{peer.username}</strong></Link><div className="fx-social-actions">{tab==='incoming'?<><button className="fx-button fx-primary" type="button" disabled={!!busy} onClick={()=>void act(request.id,()=>reply(request,'ACCEPTED'),`You and @${peer.username} are now friends.`)}>Accept</button><button className="fx-button" type="button" disabled={!!busy} onClick={()=>void act(request.id,()=>reply(request,'DECLINED'),'Friend request declined.')}>Decline</button></>:<button className="fx-button" type="button" disabled={!!busy} onClick={()=>void act(request.id,()=>cancel(request.id),'Friend request cancelled.')}>Cancel request</button>}</div></li>;})}</ul>:<p className="fx-muted">{tab==='incoming'?'No incoming friend requests.':'No pending requests sent.'}</p>}
      </section>
    </>}
    {removing&&<Sheet title={`Remove @${removing.username}?`} presentation="modal" dismissible={!busy} onClose={()=>setRemoving(null)}><div className="fx-social-confirm"><p>You’ll stop sharing friend activity. You can send another friend request later.</p>{error&&<ErrorState message={error}/>}<div className="fx-social-actions"><button type="button" className="fx-button" disabled={!!busy} onClick={()=>setRemoving(null)}>Keep friend</button><button type="button" className="fx-button fx-primary" disabled={!!busy} onClick={()=>void act(`remove:${removing.id}`,()=>remove(removing.id),'Friend removed.')}>{busy?'Removing…':'Remove friend'}</button></div></div></Sheet>}
  </section>;
}
