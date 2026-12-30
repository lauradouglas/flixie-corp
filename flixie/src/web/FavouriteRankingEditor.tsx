import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useSession } from './auth';
import { ApiError } from './api';
import { Empty, ErrorState, Loading, Poster, Sheet } from './components';
import { errorMessage } from './hooks';
import type { MediaKind } from './models';
import { moveFavourite, rankingChanged, type RankedFavourite } from './favouriteRanking';
import './favourite-ranking.css';

export default function FavouriteRankingEditor({ kind, onClose, onSaved, onAdd, onRemoved }: {
  kind: MediaKind; onClose: () => void; onSaved: (saved: RankedFavourite[]) => void;
  onAdd: () => void; onRemoved: (title: string, saved:RankedFavourite[]) => void;
}) {
  const { api, user } = useSession();
  const owner = useRef({ uid: user!.externalId, id: user!.id });
  const active = useRef(true), saving = useRef(false), request = useRef(0);
  const [original, setOriginal] = useState<RankedFavourite[]>([]), [items, setItems] = useState<RankedFavourite[]>([]);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [conflict, setConflict] = useState(false), [announcement, setAnnouncement] = useState('');
  const rows = useRef(new Map<string, HTMLLIElement>());
  const [confirming, setConfirming] = useState<string | null>(null);
  const changed = rankingChanged(original, items);
  const label = kind === 'movie' ? 'films' : 'shows';
  async function load(signal?: AbortSignal) {
    const ticket = ++request.current;
    setLoading(true); setError(''); setConflict(false); setConfirming(null);
    try {
      const values = await api.favouriteRanking(owner.current.uid, owner.current.id, kind, signal);
      if (active.current && ticket === request.current) { setOriginal(values); setItems(values); setAnnouncement(''); }
    } catch (e) { if (active.current && ticket === request.current && !signal?.aborted) setError(errorMessage(e)); }
    finally { if (active.current && ticket === request.current) setLoading(false); }
  }
  useEffect(() => {
    active.current = true;
    const controller = new AbortController(); void load(controller.signal);
    return () => { active.current = false; controller.abort(); };
  }, []);
  function move(from: number, to: number) {
    if (saving.current) return;
    const next = moveFavourite(items, from, to);
    if (next === items) return;
    setConfirming(null); setItems(next); setAnnouncement(`${items[from].film.title} is now number ${to + 1} of ${items.length}.`);
    const id = items[from].id, direction = to < from ? 'up' : 'down';
    requestAnimationFrame(() => {
      const row = rows.current.get(id);
      const preferred = row?.querySelector<HTMLButtonElement>(`button[data-direction="${direction}"]:not(:disabled)`);
      (preferred ?? row?.querySelector<HTMLButtonElement>('button[data-direction]:not(:disabled)'))?.focus();
    });
  }
  async function remove(item: RankedFavourite) {
    if (saving.current || changed || conflict || confirming !== item.id) return;
    saving.current = true; setBusy(true); setError('');
    try {
      const saved = await api.setFavourite(owner.current.uid, owner.current.id, kind, item.film.id, false);
      if (active.current) onRemoved(item.film.title,saved);
    } catch (e) {
      if (active.current) setError(errorMessage(e));
    } finally {
      saving.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function save() {
    if (saving.current || !changed || conflict) return;
    saving.current = true; setBusy(true); setError('');
    try {
      const saved = await api.saveFavouriteRanking(owner.current.uid, owner.current.id, kind, items, original);
      if (active.current) onSaved(saved);
    } catch (e) {
      if (active.current) { setError(errorMessage(e)); setConflict(e instanceof ApiError && e.code === 'FAVOURITES_CHANGED'); }
    } finally { saving.current = false; if (active.current) setBusy(false); }
  }
  return <Sheet title={`Rank favourite ${label}`} presentation="modal" className="fx-ranking-modal" onClose={onClose} dismissible={!busy}>
    <div className="fx-ranking-content">
      <p className="fx-ranking-intro">Your favourites, in your order. Use the arrows to move a title.</p>
      {!loading && !conflict && (!error || items.length > 0) && (
        <div className="fx-ranking-actions">
          <span>{items.length} of 10 spots filled</span>
          {changed ? (
            <span>Save your ranking before adding or removing favourites.</span>
          ) : items.length < 10 && (
            <button type="button" className="fx-text-button" onClick={onAdd} disabled={busy}>
              <Plus size={16} /> Add {label}
            </button>
          )}
        </div>
      )}
      {loading ? <Loading layout="posterRows" label="Loading your favourites…" /> : error && !items.length ? <ErrorState message={error} retry={() => void load()} /> : !items.length ? <Empty title={`No favourite ${label} yet`}>Add favourites in Flixie and they’ll appear here.</Empty> : <>
        {items.length === 1 && <p className="fx-ranking-help">Add another favourite to change their order.</p>}
        <ol className="fx-ranking-list" aria-label={`Favourite ${label} ranking`}>
          {items.map((item, index) => <li key={item.id} ref={element => { if (element) rows.current.set(item.id, element); else rows.current.delete(item.id); }}>
            <span className="fx-ranking-number" aria-hidden="true">{index + 1}</span>
            <Poster film={item.film} />
            <div className="fx-ranking-title">
              <strong>{item.film.title}</strong>
              {item.film.releaseDate && <small>{item.film.releaseDate.slice(0, 4)}</small>}
              {confirming === item.id ? (
                <div className="fx-ranking-actions">
                  <span>Remove from favourites?</span>
                  <button type="button" className="fx-text-button" disabled={busy} onClick={() => setConfirming(null)}>Keep</button>
                  <button type="button" className="fx-text-button" disabled={busy} onClick={() => void remove(item)}>Confirm removal</button>
                </div>
              ) : (
                <button type="button" className="fx-text-button" aria-label={`Remove ${item.film.title} from favourites`}
                  disabled={busy || changed || conflict} onClick={() => setConfirming(item.id)}>
                  <Trash2 size={14} /> Remove
                </button>
              )}
            </div>
            <div className="fx-ranking-moves">
              <button type="button" className="fx-icon-button" data-direction="up" aria-label={`Move ${item.film.title} up`} title="Move up" disabled={busy || conflict || index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={19} aria-hidden="true" /></button>
              <button type="button" className="fx-icon-button" data-direction="down" aria-label={`Move ${item.film.title} down`} title="Move down" disabled={busy || conflict || index === items.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={19} aria-hidden="true" /></button>
            </div>
          </li>)}
        </ol>
      </>}
      {error && items.length > 0 && <div className="fx-ranking-error"><p role="alert">{error}</p><button type="button" className="fx-text-button" disabled={busy} onClick={() => void load()}>Reload favourites</button></div>}
      <p className="fx-sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
    </div>
    <div className="fx-ranking-footer">
      <button type="button" className="fx-button" onClick={onClose} disabled={busy}>Cancel</button>
      <button type="button" className="fx-button fx-primary" disabled={loading || busy || conflict || items.length < 2 || !changed} onClick={() => void save()}>{busy ? 'Saving…' : 'Save ranking'}</button>
    </div>
  </Sheet>;
}
