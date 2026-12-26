import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSession } from './auth';
import { Poster } from './components';
import { pendingFilm, signupEntry, signupJourney, signupOwner, type PendingSave } from './signupJourney';
import { safeNext } from './routing';
import { mediaKey, type Film } from './models';

export function useSignupJourney() {
  const journey = signupJourney();
  const state = useSyncExternalStore(journey.subscribe, journey.getSnapshot, journey.getSnapshot);
  useEffect(() => {
    if (!state.pending) return;
    const selected=state.pending;
    const timer = setTimeout(() => {
      if(journey.getSnapshot().pending?.id===selected.id)journey.clear();
    }, Math.max(0, selected.expiresAt-Date.now()));
    return () => clearTimeout(timer);
  }, [state.pending?.id]);
  return { ...state, journey };
}

/** Public SSR links carry only a media reference; resolve its real title before auth. */
export function useSaveLink(page:string) {
  const { api }=useSession();
  const [attempt,setAttempt]=useState(0);
  const [result,setResult]=useState({key:'',loading:false,error:''});
  const query=new URLSearchParams(typeof window==='undefined'?'':window.location.search);
  const match=['join','sign-in'].includes(page)?/^(movie|show):([1-9]\d{0,9})$/.exec(query.get('save')??''):null;
  const reference=match && Number(match[2])<=2147483647 ? `${match[1]}:${match[2]}` : '';
  const next=safeNext(query.get('next'));
  const key=reference?`${reference}:${next}`:'';
  useEffect(()=>{
    if(!reference)return;
    const abort=new AbortController();
    const journey=signupJourney(), pending=journey.getSnapshot().pending;
    if(pending && `${pending.film.kind}:${pending.film.id}`===reference){setResult({key,loading:false,error:''});return;}
    setResult({key,loading:true,error:''});
    const [kind,id]=reference.split(':');
    void api.title(Number(id),kind as Film['kind'],abort.signal).then(film=>{
      if(abort.signal.aborted)return;
      if(film.id!==Number(id)||film.kind!==kind)throw Error('Unexpected title');
      // A URL alone never authorises a write for a restored signed-in account.
      journey.select(film,signupEntry(next),next,true);
      setResult({key,loading:false,error:''});
    }).catch(()=>{
      if(!abort.signal.aborted)setResult({key,loading:false,error:'The film you selected couldn’t be loaded. Please try again.'});
    });
    return()=>abort.abort();
  },[api,reference,next,attempt]);
  const loading=Boolean(key)&&(result.key!==key||result.loading);
  const error=key===result.key?result.error:'';
  return {ready:!loading&&!error,error,retry:()=>setAttempt(value=>value+1)};
}

/** Resume only after the matching account and its Watchlist have been resolved. */
export function usePendingSave(library: { data?: Film[] | ReadonlySet<string>; loading: boolean; error: string }, onSaved:(film:Film, alreadySaved:boolean)=>void) {
  const { user, identity, loading, api } = useSession();
  const { pending, journey } = useSignupJourney();
  const owner = user ? signupOwner(identity?.uid ?? user.externalId,user.id) : null;
  const current = useRef(owner), callback = useRef(onSaved);
  current.current=owner; callback.current=onSaved;
  useEffect(() => {
    if (!user || !owner || loading || library.loading || library.error || !library.data || !pending) return;
    const claimed = journey.claim(owner);
    if (!claimed) return;
    const film = pendingFilm(claimed);
    const exists = Array.isArray(library.data)
      ? library.data.some(item => item.kind === film.kind && item.id === film.id)
      : library.data.has(mediaKey(film));
    // The atomic claim also prevents React StrictMode/effect rerenders from saving twice.
    void (exists ? Promise.resolve() : api.save(user.id,film,true)).then(() => {
      if (current.current !== owner) return;
      const completed=journey.saved(claimed.id,owner,exists);
      if(!completed&&!exists)journey.recordSave(owner,film);
      callback.current(film,exists);
    }).catch(() => {
      if (current.current===owner) journey.failed(claimed.id,owner);
    });
  }, [owner, loading, library.loading, library.error, library.data, pending, api, journey]);
}

export function SelectedFilm({ pending }: { pending:PendingSave }) {
  return <div className="fx-signup-selection"><Poster film={pending.film}/><div><span className="fx-small fx-muted">Your selected {pending.film.kind==='show'?'show':'film'}</span><strong>{pending.film.title}</strong><p>Your selection stays with you through signup or sign-in.</p></div></div>;
}

export function PendingSaveNotice({ onContinue, hidden=false, libraryError, retryLibrary }: { onContinue:()=>void; hidden?:boolean; libraryError?:string; retryLibrary?:()=>void }) {
  const { pending, journey } = useSignupJourney();
  const { user } = useSession();
  if (!pending || hidden) return null;
  const failed = pending.phase==='failed';
  return <aside className="fx-pending-save" aria-label="Selected film" role="status">
    <div><strong>{pending.film.title} {failed?'hasn’t been saved yet.':'is still selected.'}</strong><p>{failed?'Your account is ready. Try saving again.':libraryError&&user?'Your Watchlist couldn’t be checked. Retry to finish saving.':pending.phase==='saving'?'Saving to your Watchlist…':user&&!pending.requiresConfirmation?'Checking your Watchlist…':'Continue when you’re ready to keep it in your Watchlist.'}</p></div>
    <div className="fx-pending-controls">
      {pending.phase!=='saving' && (!user || failed || libraryError || pending.requiresConfirmation) && <button type="button" className="fx-button fx-primary" onClick={()=>failed?journey.retry():user&&libraryError?retryLibrary?.():user?journey.confirmSelection():onContinue()}>{failed?'Retry save':user&&libraryError?'Retry Watchlist':'Continue to save'}</button>}
      <button type="button" className="fx-text-button" disabled={pending.phase==='saving'} onClick={()=>journey.clear()}>Clear selection</button>
    </div>
  </aside>;
}
