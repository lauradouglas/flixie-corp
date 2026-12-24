import { useEffect, useRef, useState } from 'react';
import { useSession } from './auth';
import { Loading, ErrorState } from './components';
import { errorMessage, useLoad } from './hooks';
import { maxSavedProviders } from './watchProviders';

export default function PickerServices({onState}: {onState: (state: {editing: boolean; busy: boolean}) => void}) {
  const {api, user} = useSession();
  const owner = useRef({uid: user!.externalId, id: user!.id}), active = useRef(true), lock = useRef(false);
  const saved = useLoad(`picker-services:${owner.current.uid}`, signal => api.savedProviders(owner.current.id, signal));
  const [editing, setEditing] = useState(false), [ids, setIds] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const region = user!.country;
  const all = useLoad(`picker-provider-choices:${region}:${editing}`, signal =>
    editing ? api.providerChoices(region, signal) : Promise.resolve([]));
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; onState({editing: false, busy: false}); };
  }, [onState]);
  useEffect(() => { onState({editing, busy}); }, [editing, busy, onState]);

  // A previously saved service may be missing from today's catalogue. Keep it removable.
  const choices = all.data ?? [];
  const available = new Set(choices.map(p => p.id));
  const matches = (p: {name: string}) => p.name.toLowerCase().includes(query.trim().toLowerCase());
  const previous = (saved.data ?? []).filter(p => !available.has(p.id) && matches(p));
  const visible = choices.filter(matches);
  const atLimit = ids.size >= maxSavedProviders;
  const overLimit = ids.size > maxSavedProviders;
  function toggle(id: number) {
    setIds(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < maxSavedProviders) next.add(id);
      return next;
    });
  }
  async function save() {
    if (lock.current || overLimit || !all.data || all.error || all.loading) return;
    lock.current = true;
    setBusy(true); setError('');
    try {
      const confirmed = await api.saveProviders(owner.current.uid, owner.current.id, [...ids]);
      if (active.current) {
        saved.updateData(() => confirmed);
        setEditing(false);
      }
    } catch (error) {
      if (active.current) setError(errorMessage(error));
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  }
  function option(p: {id: number; name: string}) {
    return <label className="fx-check" key={p.id}>
      <input type="checkbox" disabled={busy || (atLimit && !ids.has(p.id))}
        checked={ids.has(p.id)} onChange={() => toggle(p.id)}/>{p.name}
    </label>;
  }
  return <section className="fx-pick-services">
    <div className="fx-section-head">
      <h4>Your services{user!.country ? ` · ${user!.country === 'GB' ? 'UK' : user!.country}` : ''}</h4>
      {!editing && <button className="fx-text-button" type="button" disabled={saved.loading || !!saved.error} onClick={() => {
        setIds(new Set(saved.data?.map(p => p.id))); setEditing(true); setQuery(''); setError('');
      }}>Change</button>}
    </div>
    {saved.loading ? <Loading layout="providers" label="Loading your services…"/> :
      saved.error ? <ErrorState message={saved.error} retry={saved.retry}/> :
      <p>{saved.data?.map(p => p.name).join(' · ') || 'No streaming services saved yet.'}</p>}
    {editing && <>
      <p className="fx-small fx-muted" role="status">
        {ids.size} of {maxSavedProviders} services selected.
        {overLimit ? ` Remove services until you have ${maxSavedProviders} or fewer to save.` :
          atLimit ? ' Remove a service to add another.' : ''}
      </p>
      <label className="fx-pick-select">Find a service
        <input type="search" value={query} disabled={busy} onChange={e => setQuery(e.target.value)}/>
      </label>
      {all.loading ? <Loading layout="providers" label="Loading streaming services…"/> :
        all.error ? <ErrorState message={all.error} retry={all.retry}/> :
        <>
          {!visible.length && !previous.length && <p role="status">{query.trim()
            ? 'No matching services.' : 'No streaming services listed for your country.'}</p>}
          <div className="fx-pick-language-options">{visible.map(option)}</div>
          {previous.length > 0 && <>
            <p className="fx-small fx-muted">Previously saved services aren’t currently listed for your country. Untick any you want to remove.</p>
            <div className="fx-pick-language-options">{previous.map(option)}</div>
          </>}
          <p className="fx-small fx-muted">Availability by JustWatch via TMDB</p>
        </>}
      {error && <ErrorState message={error}/>}
      <div className="fx-pick-chips">
        <button type="button" className="fx-button" disabled={busy} onClick={() => { setEditing(false); setError(''); }}>Cancel changes</button>
        <button type="button" className="fx-button fx-primary" disabled={busy || overLimit || all.loading || !!all.error}
          onClick={() => void save()}>{busy ? 'Saving…' : 'Save services'}</button>
      </div>
    </>}
  </section>;
}
