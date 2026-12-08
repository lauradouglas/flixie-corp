import { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { useSession } from './auth';
import { errorMessage, useLoad } from './hooks';
import type { Talent } from './personDetails';
import type { PageActions } from './pages';

export default function PersonFavourite({ person, actions, revision }: { person: Talent; actions: PageActions; revision: number }) {
  const { api, user } = useSession();
  const favourite = useLoad(`person-favourite:${user?.externalId}:${user?.id}:${person.id}:${revision}`,
    signal => user ? api.favouritePeople(user.externalId, user.id, signal) : Promise.resolve([]));
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const active = useRef(true), lock = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const enabled = favourite.data?.some(item => item.id === person.id) ?? false;
  async function toggle() {
    if (!user) { actions.open({ type: 'login' }); return; }
    if (lock.current || favourite.loading || favourite.error) return;
    lock.current = true; setBusy(true); setError('');
    try {
      await api.setPersonFavourite(user.externalId, user.id, person.id, !enabled);
      if (!active.current) return;
      actions.toast(enabled ? 'Removed from your favourite people' : 'Added to your favourite people');
      actions.refresh(); favourite.retry();
    } catch (error) {
      if (active.current) { setError(errorMessage(error)); favourite.retry(); }
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  }
  return <div className="fx-person-favourite">
    <button type="button" className="fx-button" aria-pressed={enabled}
      aria-label={`${enabled ? 'Remove' : 'Add'} ${person.name} ${enabled ? 'from' : 'to'} favourite people`}
      disabled={busy || Boolean(user && (favourite.loading || favourite.error))} onClick={() => void toggle()}>
      <Heart size={18} fill={enabled ? 'currentColor' : 'none'} aria-hidden="true" />
      {busy ? 'Saving…' : user && favourite.loading ? 'Loading…' : enabled ? 'Favourited' : 'Favourite'}
    </button>
    {(error || favourite.error) && <div className="fx-person-favourite-error"><p role="alert">{error || favourite.error}</p>
      <button type="button" className="fx-text-button" disabled={busy} onClick={() => { setError(''); favourite.retry(); }}>Reload favourites</button>
    </div>}
  </div>;
}
