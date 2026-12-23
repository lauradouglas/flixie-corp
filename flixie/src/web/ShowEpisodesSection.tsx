import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { useSession } from './auth';
import { Empty, ErrorState, Loading } from './components';
import { errorMessage, useLoad } from './hooks';
import { imageUrl, viewDate, type JsonObject } from './models';
import { episodeReleased, showEpisodeSpoilers, type EpisodeSpoilerChoice, type ShowEpisode, type ShowSeason } from './showSeasons';
import './show-seasons.css';

interface Props {
  id: number;
  revision?: number;
  onChange: () => void;
  onSignIn: () => void;
  previewCount?: number;
  initialIndex?: JsonObject;
}

export default function ShowSeasons(props: Props) {
  const { user } = useSession();
  // Retained progress and pending saves belong to exactly this account and show.
  return <SeasonEpisodes key={`${user?.externalId ?? 'guest'}:${user?.id ?? ''}:${props.id}`} {...props}/>;
}

function SeasonEpisodes({ id, revision = 0, onChange, onSignIn, previewCount, initialIndex }: Props) {
  const { api, user } = useSession();
  const initialRevision = useRef(revision);
  const [seasons, setSeasons] = useState<ShowSeason[]>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [spoilerChoice, setSpoilerChoice] = useState<EpisodeSpoilerChoice>();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const lock = useRef(false);
  const mounted = useRef(false);
  const cancelRead = useRef<() => void>(() => {});
  const viewer = user?.externalId ?? null;
  const reveal = showEpisodeSpoilers(viewer, spoilerChoice);
  const retry = () => setAttempt(n => n + 1);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const cancel = () => { active = false; controller.abort(); };
    cancelRead.current = cancel;
    setLoading(true);
    setLoadError('');
    // Progress refreshes retain the existing rows, selection, focus and artwork.
    const index = revision === initialRevision.current && attempt === 0 ? initialIndex : undefined;
    void api.seasons(id, user ? { uid: user.externalId, id: user.id } : undefined, controller.signal, index)
      .then(data => {
        if (active) { setSeasons(data); setLoading(false); }
      })
      .catch(reason => {
        if (active) { setLoadError(errorMessage(reason)); setLoading(false); }
      });
    return cancel;
  }, [api, id, user?.externalId, user?.id, revision, attempt, initialIndex]);

  async function toggle(episode: ShowEpisode) {
    if (!user) { onSignIn(); return; }
    if (lock.current) return;
    lock.current = true;
    setBusy(episode.id);
    setError('');
    setStatus('');
    const watched = !episode.watched;
    try {
      await api.setEpisodeProgress(user.externalId, user.id, id, episode.id, watched);
      if (!mounted.current) return;
      // A read started before the save must not overwrite its acknowledgement.
      cancelRead.current();
      setLoading(false);
      setLoadError('');
      setSeasons(previous => previous?.map(season => ({
        ...season,
        watchedIds: season.watchedIds && season.number === episode.season
          ? [...season.watchedIds.filter(id => id !== episode.id), ...(watched ? [episode.id] : [])]
          : season.watchedIds,
        episodes: season.episodes.map(item => item.id === episode.id ? { ...item, watched } : item),
      })));
      setStatus(`Episode ${episode.number} marked ${watched ? 'watched' : 'unwatched'}.`);
      onChange();
    } catch (reason) {
      if (mounted.current) {
        setError(errorMessage(reason));
        // Reconcile uncertain saves without removing the usable episode list.
        retry();
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(null);
    }
  }

  const season = seasons?.find(s => s.number === selected)
    ?? seasons?.find(s => s.number > 0) ?? seasons?.[0];
  const indexed = season?.episodeCount !== undefined;
  const detail = useLoad(`season:${id}:${season?.id}:${season?.number}:${season?.episodeCount}:${attempt}`,
    signal => indexed && season.episodeCount ? api.seasonEpisodes(id, season, signal) : Promise.resolve([]));
  const watched = new Set(season?.watchedIds);
  const episodes = indexed
    ? (detail.data ?? []).map(e => ({...e, watched: watched.has(e.id)}))
    : season?.episodes ?? [];
  const canExpand = Boolean(previewCount && episodes.length > previewCount);
  const visibleEpisodes = !canExpand || expanded ? episodes : episodes.slice(0, previewCount);
  return <section id="title-episodes" className="fx-show-seasons">
    <h2>Seasons &amp; episodes</h2>
    {!seasons && loading ? <Loading layout="episodes" label="Loading seasons and episodes…"/>
      : !seasons && loadError ? <ErrorState message={loadError} retry={retry}/>
      : <>
        {loadError && <ErrorState message={`Episode progress could not be refreshed. ${loadError}`} retry={retry}/>}
        {!season ? <Empty title="Episodes aren’t available yet">Check back when season details are available.</Empty> : <>
          <div className="fx-season-controls">
            <label>Season<select value={season.number} onChange={event => { setSelected(Number(event.target.value)); setExpanded(false); setError(''); setStatus(''); }}>
              {seasons?.map(item => <option key={item.id} value={item.number}>
                {item.number === 0 ? 'Specials' : `Season ${item.number}`} · {item.episodeCount ?? item.episodes.length} episodes
              </option>)}
            </select></label>
            <label className="fx-check"><input type="checkbox" checked={reveal}
              onChange={event => setSpoilerChoice({ viewer, show: event.target.checked })}/>
              Show unwatched episode details
            </label>
          </div>
          <p className="fx-small fx-muted">{user
            ? `${season.watchedIds?.length ?? episodes.filter(episode => episode.watched).length} of ${season.episodeCount ?? episodes.length} watched`
            : 'Sign in to track what you’ve watched.'}</p>
          {error && <p role="alert" className="fx-form-error">{error}</p>}
          <p className="fx-sr-only" role="status">{status}</p>
          {indexed && detail.loading ? <Loading layout="episodes" label="Loading episodes…"/>
            : indexed && detail.error ? <ErrorState message={detail.error} retry={retry}/>
            : !episodes.length ? <p>No episodes are listed for this season yet.</p>
            : <ol className="fx-episode-list" id={`title-episode-list-${id}`}>{visibleEpisodes.map(episode => {
              const visible = reveal || episode.watched;
              const released = episodeReleased(episode);
              const src = visible ? imageUrl(episode.still, 'w500') : undefined;
              return <li key={episode.id}>
                <div className="fx-episode-still">{src
                  ? <img src={src} alt="" loading="lazy"/>
                  : <span>Episode {episode.number}</span>}</div>
                <div className="fx-episode-copy">
                  <h3>{visible ? `${episode.number}. ${episode.name}` : `Episode ${episode.number}`}</h3>
                  <p className="fx-small fx-muted">
                    {episode.date ? viewDate(episode.date) : 'Air date to be announced'}
                    {episode.runtime ? ` · ${episode.runtime} min` : ''}
                    {!released && episode.date ? ' · Upcoming' : ''}
                  </p>
                  {visible ? <p>{episode.overview || 'No episode description is available.'}</p>
                    : <details><summary>Show episode details · may contain spoilers</summary>
                      <h4>{episode.name}</h4><p>{episode.overview || 'No episode description is available.'}</p>
                    </details>}
                </div>
                <button type="button" className={`fx-button ${episode.watched ? 'fx-soft' : ''}`}
                  aria-pressed={episode.watched}
                  aria-label={`Mark season ${episode.season} episode ${episode.number} ${episode.watched ? 'unwatched' : 'watched'}`}
                  disabled={busy !== null || episode.season < 1 || (!episode.watched && !released)}
                  onClick={() => void toggle(episode)}>
                  {episode.watched && <Check size={17} aria-hidden="true"/>}
                  {busy === episode.id ? 'Saving…' : episode.season < 1 ? 'Special · details only'
                    : episode.watched ? 'Watched' : released ? 'Mark watched' : 'Not aired yet'}
                </button>
              </li>;
            })}</ol>}
          {canExpand && <button type="button" className="fx-text-button fx-all-episodes"
            aria-expanded={expanded} aria-controls={`title-episode-list-${id}`}
            onClick={() => setExpanded(value => !value)}>
            {expanded ? `Show first ${previewCount} episodes` : `View all ${episodes.length} episodes`}
            <ArrowRight size={16} aria-hidden="true"/>
          </button>}
        </>}
      </>}
  </section>;
}
