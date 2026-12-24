import {useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {Sparkles, X} from 'lucide-react';
import {useSession} from './auth';
import {ErrorState} from './components';
import {useLoad} from './hooks';
import {mediaKey, type Film} from './models';
import {concerns, moods} from './moods';
import {collectionPageSize} from './ShowMore';
import type {WatchlistFilters} from './watchlistSelection';
import type {WatchlistFit} from './api';

export function useWatchlistMood(candidates: Film[], filters: WatchlistFilters, revision: number, pending: boolean) {
  const {api, user} = useSession();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const position = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState('');
  const [avoid, setAvoid] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState<string>();
  const [limit, setLimit] = useState(collectionPageSize);
  // A changed selection invalidates the whole search. Only the explicit action
  // can submit a new set, including when the user changes a filter back.
  const scope = open && user && !pending
    ? JSON.stringify([user.id, revision, filters, mood, avoid, candidates.map(mediaKey)]) : '';
  const active = !!scope && submitted === scope;
  useEffect(() => { if (!active) setSubmitted(undefined); }, [active]);
  const result = useLoad(active ? scope : '', signal => active
    ? api.watchlistMatches(user.externalId, candidates, mood, avoid, signal)
    : Promise.resolve(null));
  const matches = active ? result.data : null;

  function clear() {
    setSubmitted(undefined);
    setMood('');
    setAvoid([]);
    setOpen(false);
  }
  useLayoutEffect(() => {
    if (open || position.current == null) return;
    trigger.current?.focus({preventScroll:true});
    window.scrollTo({top:position.current, behavior:'instant'});
    position.current = undefined;
  }, [open]);

  const toggle = <button type="button" ref={trigger} className="fx-button fx-watchlist-filter-toggle"
    aria-expanded={open} aria-controls={id} onClick={() => {
      if (open) clear();
      else { position.current = window.scrollY; setOpen(true); }
    }}>
    <Sparkles size={17} aria-hidden="true"/>Match a mood
  </button>;
  const panel = <div id={id} className="fx-watchlist-mood" hidden={!open}>
    {open && <>
      <div className="fx-mood-controls">
        <label>Mood<select value={mood} onChange={e => setMood(e.target.value)}>
          <option value="">Choose a mood</option>
          {moods.map(([value,label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <fieldset>
          <legend>Anything to avoid?</legend>
          <div>{concerns.map(([value,label]) => <label key={value}>
            <input type="checkbox" checked={avoid.includes(value)} onChange={e =>
              setAvoid(e.target.checked ? [...avoid,value] : avoid.filter(item => item !== value))}/>
            {label}
          </label>)}</div>
        </fieldset>
      </div>
      <p className="fx-small fx-muted">Matches use your current filters. If you exclude a theme, titles without enough information about it are left out.</p>
      <div className="fx-mood-actions">
        <button type="button" className="fx-button fx-primary" disabled={!mood || !scope || !candidates.length || active}
          onClick={() => {setLimit(collectionPageSize); setSubmitted(scope);}}>
          {active && result.loading ? 'Finding matches…' : 'Find matches'}
        </button>
        <button type="button" className="fx-text-button" onClick={clear}><X size={16} aria-hidden="true"/>Clear mood</button>
      </div>
      {active && result.error && <ErrorState message={result.error} retry={result.retry}/>}
    </>}
  </div>;
  // Keep the selected sort within each confidence tier, across all batches.
  const ordered = matches && [
    ...candidates.filter(item => matches.get(mediaKey(item))?.tier === 'match'),
    ...candidates.filter(item => matches.get(mediaKey(item))?.tier === 'possible'),
  ];
  return {toggle, panel, matches, ordered, clear, limit, showMore:() => setLimit(value => value + collectionPageSize)};
}

export function MatchReason({fit}: {fit: WatchlistFit}) {
  return <div className="fx-match-reason fx-small">
    <strong>{fit.tier === 'match' ? 'Mood match' : 'Possible match'}</strong>
    {fit.reasons.map((reason,index) => <p key={index}>{reason}</p>)}
  </div>;
}
