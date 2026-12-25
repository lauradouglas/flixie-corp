import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCheck } from 'lucide-react';
import { useSession } from './auth';
import { ErrorState, Sheet } from './components';
import { maxCatchUpEpisodes, prepareCatchUp, previewThrough } from './episodeCatchUp';
import { useLoad } from './hooks';
import type { SeasonProgressChange, ShowEpisode, ShowSeason } from './showSeasons';

interface Props {
  id: number;
  seasons: ShowSeason[];
  current: ShowSeason;
  details?: ShowEpisode[];
  initialEpisode?: number;
  onClose: () => void;
  onConfirm: (change: SeasonProgressChange) => void;
}

export default function EpisodeCatchUpSheet({id, seasons, current, details, initialEpisode, onClose, onConfirm}: Props) {
  const {api} = useSession();
  const [season, setSeason] = useState(current.number);
  const [selected, setSelected] = useState(initialEpisode);
  const loaded = useRef(new Map<number, ShowEpisode[]>(
    current.episodeCount !== undefined && details ? [[current.number, details]] : [],
  ));
  const {data, loading, error, retry} = useLoad(String(season), signal =>
    prepareCatchUp(seasons, season, loaded.current, s => api.seasonEpisodes(id, s, signal), signal));
  const choices = data?.ordered.filter(e => e.season === season) ?? [];
  const preview = data && selected && choices.some(e => e.id === selected) ? previewThrough(data, selected) : undefined;
  const count = preview?.change.episodes.length ?? 0;
  const tooMany = count > maxCatchUpEpisodes;
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected && data) summary.current?.scrollIntoView?.({block: 'start'});
  }, [selected, data]);

  return <Sheet title="Mark watched up to…" className="fx-catch-up" onClose={onClose}>
    <p>What’s the last episode you finished?</p>
    <label>Season
      <select value={season} onChange={event => {
        setSeason(Number(event.target.value));
        setSelected(undefined);
      }}>
        {seasons.filter(s => s.number > 0).map(s => <option key={s.id} value={s.number}>Season {s.number}</option>)}
      </select>
    </label>
    {loading ? <p role="status">{season === 1 ? 'Checking season 1…' : `Checking seasons 1–${season}…`}</p>
      : error ? <ErrorState message={error} retry={retry}/>
      : !choices.length ? <p role="status">{data?.stop === 'gap'
        ? 'Some episode details are missing. Choose an earlier season or refresh the show.'
        : 'There are no released episodes to mark in this season.'}</p>
      : <>
        <fieldset>
          <legend>Last episode watched</legend>
          <div className="fx-episode-numbers">
            {choices.map(e => <button key={e.id} type="button" className={`fx-button ${e.id === selected ? 'fx-primary' : ''}`}
              aria-label={`Episode ${e.number}`} aria-pressed={e.id === selected}
              onClick={() => setSelected(e.id)}>{e.number}</button>)}
          </div>
        </fieldset>
        {data?.stop === 'gap' &&
          <p>Some episode details are missing. You can mark up to the first gap.</p>}
        <div ref={summary} className="fx-catch-up-summary">
          <div role="status" aria-atomic="true">
            {preview ? <>
              <strong><CheckCheck aria-hidden="true" size={20}/>{preview.description}</strong>
              {preview.following && <span><ArrowRight aria-hidden="true" size={18}/>{preview.following}</span>}
              <p>{preview.existing > 0 && (preview.existing === 1 ? 'One episode is already marked. ' : `${preview.existing} episodes are already marked. `)}
                Your dates and ratings stay the same. New watches will be undated.</p>
            </> : selected && <p>We couldn’t verify that episode. Choose an earlier one or refresh the show.</p>}
          </div>
          {tooMany && <p>Choose an earlier episode to mark up to {maxCatchUpEpisodes.toLocaleString()} episodes at once.</p>}
          <button type="button" className="fx-button fx-primary" disabled={!count || tooMany}
            onClick={() => preview && onConfirm(preview.change)}>
            {!preview ? 'Choose an episode' : !count ? 'Already watched'
              : `Mark ${count} ${count === 1 ? 'episode' : 'episodes'} watched`}
          </button>
        </div>
      </>}
  </Sheet>;
}
