import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Heart } from 'lucide-react';
import { useSession } from './auth';
import { errorMessage, useLoad } from './hooks';
import type { Talent } from './personDetails';
import type { PageActions } from './pages';

export default function PersonFavourite({ person, actions, revision, children }: { person: Talent; actions: PageActions; revision: number; children: (parts: { action: ReactNode; feedback: ReactNode }) => ReactNode }) {
  const { api, user } = useSession();
  const favourite = useLoad(`person-favourite:${user?.externalId}:${user?.id}:${person.id}:${revision}`,
    signal => user ? api.favouritePeople(user.externalId, user.id, signal, person.id) : Promise.resolve([]));
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const active = useRef(true), lock = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const enabled = favourite.data?.some(item => item.id === person.id) ?? false;
  async function toggle() {
    if (!user) { actions.open({ type: 'login' }); return; }
    if (lock.current || favourite.loading || favourite.error) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const updated = await api.setPersonFavourite(user.externalId, user.id, person.id, !enabled, favourite.data);
      if (!active.current) return;
      favourite.updateData(() => updated);
      actions.toast(enabled ? 'Removed from your favourite people' : 'Added to your favourite people');
    } catch (error) {
      if (active.current) { setError(errorMessage(error)); favourite.retry(); }
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  }
  const action = <div className="fx-person-favourite">
    <button type="button" className="fx-person-favourite-button" aria-pressed={enabled}
      aria-label={`${enabled ? 'Remove' : 'Add'} ${person.name} ${enabled ? 'from' : 'to'} favourite people`}
      disabled={busy || Boolean(user && (favourite.loading || favourite.error))} onClick={() => void toggle()}>
      <Heart size={18} fill={enabled ? 'currentColor' : 'none'} aria-hidden="true" />
      {busy ? 'Saving…' : user && favourite.loading ? 'Loading…' : enabled ? 'Favourited' : 'Favourite'}
    </button>
  </div>;
  const feedback = (error || favourite.error) ? <div className="fx-person-favourite-error"><p role="alert">{error || favourite.error}</p>
    <button type="button" className="fx-text-button" disabled={busy} onClick={() => { setError(''); favourite.retry(); }}>Reload favourites</button>
  </div> : null;
  return children({ action, feedback });
}
