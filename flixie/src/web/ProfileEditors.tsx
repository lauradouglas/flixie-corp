import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { useSession } from './auth';
import { Avatar, Empty, ErrorState, Loading, Sheet } from './components';
import { errorMessage, useLoad } from './hooks';
import { avatarBorder, number, object, list, text, type JsonObject } from './models';
import { badgeLabels, type UserProfile } from './userProfiles';

export function ProfileEditor({ profile, onClose }: { profile: UserProfile; onClose: () => void }) {
  const session=useSession(), [username,setUsername]=useState(profile.username), [bio,setBio]=useState(profile.bio);
  const [country,choose]=useState(session.user.country);
  const countries=useLoad('account-countries:'+profile.id,async signal=>{
    const data=await session.api.request('/utils/countries',{signal});
    const rows=list(Array.isArray(data)?data:object(data).countries).map(object).map(c=>({id:number(c.id),code:text(c.abbreviation),name:text(c.name)})).filter(c=>c.id&&c.code&&c.name).sort((a,b)=>a.name.localeCompare(b.name));
    if(!rows.length)throw Error('Countries could not be loaded.');
    return rows;
  });
  const saved=useRef({country:session.user.country,username:profile.username,bio:profile.bio}), active=useRef(true);
  const ownerUid=useRef(session.user!.externalId);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{active.current=true;return ()=>{active.current=false;};},[]);
  async function submit(event:FormEvent) {
    event.preventDefault(); if(busy)return;
    setBusy(true);setError('');
    try {
      if(username.trim()!==saved.current.username) {await session.api.editProfile(ownerUid.current,profile.id,'username',username.trim());saved.current.username=username.trim();}
      if(bio.trim()!==saved.current.bio) {await session.api.editProfile(ownerUid.current,profile.id,'bio',bio.trim());saved.current.bio=bio.trim();}
      if(country!==saved.current.country){
        const item=countries.data?.find(c=>c.code===country);
        if(!item)throw Error('Choose a country.');
        await session.api.editProfile(ownerUid.current,profile.id,'countryId',item.id);
        saved.current.country=country;
      }
      await session.reloadProfile(); if(active.current)onClose();
    } catch(e) {if(active.current)setError(`${errorMessage(e)} Your edits are still here; retry saves only remaining changes.`);}
    finally {if(active.current)setBusy(false);}
  }
  return <Sheet title="Edit profile" onClose={onClose} dismissible={!busy}>
    <form className="fx-profile-editor" onSubmit={submit}>
      <label>Username<input value={username} onChange={e=>setUsername(e.target.value)} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_.]+" autoComplete="username" disabled={busy} aria-describedby="profile-username-help" /></label>
      <p className="fx-small fx-muted" id="profile-username-help">3–20 letters, numbers, underscores or full stops.</p>
      <label>Account country<select value={country} disabled={busy||!countries.data} onChange={e=>choose(e.target.value)}>
      {!countries.data?.some(c=>c.code===country)&&<option value={country}>{country}</option>}
      {countries.data?.map(c=><option key={c.id} value={c.code}>{c.name}</option>)}</select></label>
      {countries.error?<button type="button" className="fx-text-button" onClick={countries.retry}>Retry countries</button>:<p className="fx-small fx-muted">Used for cinema releases and streaming services.</p>}
      <label>Bio<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={1000} rows={4} disabled={busy} /></label>
      <p className="fx-small fx-muted">{bio.length}/1,000 characters</p>
      {error&&<p role="alert" className="fx-form-error">{error}</p>}
      <div className="fx-button-row"><button type="submit" className="fx-button fx-primary" disabled={busy||(username.trim()===saved.current.username&&bio.trim()===saved.current.bio&&country===saved.current.country)}>{busy?'Saving…':'Save changes'}</button><button type="button" className="fx-button" disabled={busy} onClick={onClose}>Cancel</button></div>
    </form>
  </Sheet>;
}

export function AvatarEditor({ profile, borders=false, onClose }: {profile:UserProfile;borders?:boolean;onClose:()=>void}) {
  const session=useSession(), active=useRef(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const ownerUid=useRef(session.user!.externalId);
  const currentId=number(profile.avatar.id), currentBorder=avatarBorder(profile.profileBadges)||'NONE';
  const [selected,setSelected]=useState<number|null>(currentId),[border,setBorder]=useState(currentBorder);
  const result=useLoad(`avatar-choices:${profile.id}`,signal=>borders?Promise.resolve([] as JsonObject[]):session.api.avatars(signal));
  useEffect(()=>{active.current=true;return ()=>{active.current=false;};},[]);
  const changed=borders?border!==currentBorder:selected!==currentId;
  async function save() {
    if(busy||!changed)return;setBusy(true);setError('');
    try {if(borders)await session.api.chooseBorder(ownerUid.current,border);else await session.api.chooseAvatar(ownerUid.current,selected);await session.reloadProfile();if(active.current)onClose();}
    catch(e){if(active.current)setError(errorMessage(e));}finally{if(active.current)setBusy(false);}
  }
  return <Sheet title={borders?'Choose your avatar border':'Choose your avatar'} onClose={onClose} dismissible={!busy}>
    <p className="fx-muted">{borders?'Choose from your earned borders.':'The same Flixie avatars you use in the app.'}</p>
    {borders && <div className="fx-border-preview" aria-live="polite">
      <Avatar large person={{...profile,profileBadges:[...profile.profileBadges.filter(key=>!key.startsWith('FRAME:')),`FRAME:${border}`]}}/>
      <strong>{border === 'NONE' ? 'No border' : badgeLabels[border]}</strong>
    </div>}
    {borders?<div className="fx-avatar-options" aria-label="Avatar borders">
      {['NONE',...Object.keys(badgeLabels).filter(key=>profile.profileBadges.includes(key))].map(key=><button type="button" key={key} aria-pressed={border===key} onClick={()=>setBorder(key)} disabled={busy}>
        <Avatar large person={{...profile,profileBadges:[...profile.profileBadges.filter(b=>!b.startsWith('FRAME:')),`FRAME:${key}`]}} />
        <span>{key==='NONE'?'No border':badgeLabels[key]}</span>{border===key&&<Check size={16} aria-hidden="true" />}
      </button>)}
    </div>:result.loading?<Loading layout="avatars" label="Loading avatars…"/>:result.error?<ErrorState message={result.error} retry={result.retry}/>:<div className="fx-avatar-options" aria-label="Profile avatars">
      <button type="button" aria-pressed={selected===null} onClick={()=>setSelected(null)} disabled={busy}><Avatar large person={{...profile,avatar:{}}}/><span>Use initials</span>{selected===null&&<Check size={16} aria-hidden="true"/>}</button>
      {result.data?.map(avatar=><button type="button" key={Number(avatar.id)} aria-pressed={selected===avatar.id} disabled={busy} onClick={()=>setSelected(Number(avatar.id))}>
        <Avatar large person={{...profile,avatar}}/><span>{String(avatar.displayName||'Flixie avatar')}</span>{selected===avatar.id&&<Check size={16} aria-hidden="true"/>}
      </button>)}
      {!result.data?.length&&<Empty title="No avatars available">You can use your initials and try again later.</Empty>}
    </div>}
    {error&&<p role="alert" className="fx-form-error">{error}</p>}
    <div className="fx-button-row fx-profile-editor-actions"><button className="fx-button fx-primary" disabled={busy||!changed} onClick={()=>void save()}>{busy?'Saving…':'Save choice'}</button><button className="fx-button" disabled={busy} onClick={onClose}>Cancel</button></div>
  </Sheet>;
}
