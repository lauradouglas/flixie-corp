import { EpisodeMessage } from './EpisodeMessage';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CheckCheck, ChevronRight, Undo2 } from 'lucide-react';
import { useSession } from './auth';
import { ApiError } from './api';
import { Empty, ErrorState, Loading } from './components';
import EpisodeCatchUpSheet from './EpisodeCatchUpSheet';
import CurrentEpisode from './CurrentEpisode';
import { errorMessage, useLoad } from './hooks';
import { imageUrl, viewDate, type JsonObject } from './models';
import { episodeReleased, remainingEpisodes, seasonWithProgress, showEpisodeSpoilers, viewingPosition, watchedCount,
  type SeasonProgressChange, type EpisodeSpoilerChoice, type ShowEpisode, type ShowSeason } from './showSeasons';
import './show-seasons.css';
import {updateReminder} from './seasonReminder';
import {episodePreference} from './memberActions';
import {SeasonTools,seasonFinished} from './SeasonTools';

export interface EpisodeShortcut {
  next?: ShowEpisode;
  disabled: boolean;
  saving: boolean;
  markWatched: () => void;
  error: string;
}

interface Props {
  id: number;
  revision?: number;
  onChange: () => void;
  onSignIn: () => void;
  previewCount?: number;
  initialIndex?: JsonObject;
  renderShortcut?: (shortcut: EpisodeShortcut) => React.ReactNode;
}

export default function ShowSeasons(props: Props) {
  const { user } = useSession();
  // Retained progress and pending saves belong to exactly this account and show.
  return <SeasonEpisodes key={`${user?.externalId ?? 'guest'}:${user?.id ?? ''}:${props.id}`} {...props}/>;
}

function SeasonEpisodes({ id, revision = 0, onChange, onSignIn, previewCount, initialIndex, renderShortcut }: Props) {
  const { api, user } = useSession();
  const initialRevision = useRef(revision);
  const [seasons, setSeasons] = useState<ShowSeason[]>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [extraDetails, setExtraDetails] = useState(() => new Map<number, ShowEpisode[]>());
  const [selected, setSelected] = useState<number | null>(null);
  const [jump, setJump] = useState<number>();
  const [expanded, setExpanded] = useState(false);
  const [spoilerChoice, setSpoilerChoice] = useState<EpisodeSpoilerChoice>();
  const [changed,setChanged]=useState<number>();
  const [busy, setBusy] = useState<number | 'season' | null>(null);
  const [receipt, setReceipt] = useState<SeasonProgressChange>();
  const [picker, setPicker] = useState<{episodeId?: number}>();
  const [progressRefresh, setProgressRefresh] = useState(0);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const feedback = useRef<HTMLSpanElement>(null);
  const lock = useRef(false);
  const mounted = useRef(false);
  const cancelRead = useRef<() => void>(() => {});
  const viewer = user?.externalId ?? null;
  const reveal = showEpisodeSpoilers(viewer, spoilerChoice);
  const retry = () => { setExtraDetails(new Map()); setAttempt(n => n + 1); };

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // A row shortcut may be far down an expanded season. Bring the result
  // and its Undo back into reach when the picker closes to save.
  useEffect(() => {
    if (busy === 'season') feedback.current?.focus();
  }, [busy]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const cancel = () => { active = false; controller.abort(); };
    cancelRead.current = cancel;
    setPicker(undefined);
    setLoading(true);
    setLoadError('');
    // Progress refreshes retain the existing rows, selection, focus and artwork.
    const index = revision === initialRevision.current && attempt === 0 && progressRefresh === 0 ? initialIndex : undefined;
    void api.seasons(id, user ? { uid: user.externalId, id: user.id } : undefined, controller.signal, index)
      .then(data => {
        if (!active) return;
        setSeasons(data);
        if (user) setSelected(value => value ?? viewingPosition(data)?.season?.number ?? data.find(s => s.number > 0)?.number ?? null);
        setLoading(false);
      })
      .catch(reason => {
        if (active) { setLoadError(errorMessage(reason)); setLoading(false); }
      });
    return cancel;
  }, [api, id, user?.externalId, user?.id, revision, attempt, progressRefresh, initialIndex]);

  function applyProgress(episodes: Pick<ShowEpisode, 'id' | 'season'>[], watched: boolean) {
    // A read started before the save must not overwrite its acknowledgement.
    cancelRead.current();
    setLoading(false);
    setLoadError('');
    const bySeason = new Map<number, Set<number>>();
    for (const episode of episodes) {
      const ids = bySeason.get(episode.season) ?? new Set<number>();
      ids.add(episode.id);
      bySeason.set(episode.season, ids);
    }
    setSeasons(previous => previous?.map(season => {
      const changed = bySeason.get(season.number);
      if (!changed) return season;
      return {
        ...season,
        watchedIds: season.watchedIds && [
          ...season.watchedIds.filter(id => !changed.has(id)), ...(watched ? changed : []),
        ],
        episodes: season.episodes.map(item => changed.has(item.id) ? {...item, watched} : item),
      };
    }));
    onChange();
  }

  async function save(change: ShowEpisode | SeasonProgressChange) {
    if (!user) { onSignIn(); return; }
    if (lock.current) return;
    lock.current = true;
    setBusy('episodes' in change ? 'season' : change.id);
    setError('');
    setStatus('');
    try {
      if ('episodes' in change) {
        const result = await api.changeSeasonProgress(user.externalId, user.id, id, change);
        if (!mounted.current) return;
        const undo = !!change.revision;
        const confirmed = new Set(result.episodeIds);
        applyProgress(change.episodes.filter(e => confirmed.has(e.id)), !undo);
        if (change.through && !undo && change.through.season !== season?.number) {
          setSelected(change.through.season);
          setExpanded(false);
        }
        setReceipt(undo ? undefined : {...change, revision:result.revision});
        setProgressRefresh(n => n + 1);
        const count = result.episodeIds.length;
        const label = count === 1 ? '1 episode' : count + ' episodes';
        setStatus(undo
          ? `Restored ${label}.${count < change.episodes.length ? ' Later edits were kept.' : ''}`
          : `Marked ${label} watched.`);
      } else {
        const watched = !change.watched;
        await api.setEpisodeProgress(user.externalId, user.id, id, change.id, watched);
        if (!mounted.current) return;
        applyProgress([change], watched);
        setStatus(`Episode ${change.number} marked ${watched ? 'watched' : 'unwatched'}.`);
      }
    } catch (reason) {
      if (mounted.current) {
        setError(errorMessage(reason));
        // Reconcile uncertain saves without removing the usable episode list.
        if ('episodes' in change && reason instanceof ApiError && reason.status === 409) api.clearPublicReads();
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
  const episodes = indexed
    ? seasonWithProgress(season, detail.data ?? [])
    : season?.episodes ?? [];
  // Only load additional public details if the next watch is outside the
  // season being browsed. Always reapply the latest private progress.
  const position = user && seasons ? viewingPosition(seasons, candidate => {
    if (candidate === season) return detail.data && episodes;
    const rows = extraDetails.get(candidate.id);
    return rows && rows.length === candidate.episodeCount ? seasonWithProgress(candidate, rows) : undefined;
  }, !!renderShortcut) : undefined;
  const other = position?.pending && position.season !== season ? position.season : undefined;
  const otherDetail = useLoad(`current:${id}:${other?.id}:${other?.number}:${other?.episodeCount}:${attempt}`,
    signal => other ? api.seasonEpisodes(id, other, signal) : Promise.resolve([]));
  useEffect(() => {
    const rows = otherDetail.data;
    if (other && rows) setExtraDetails(previous => new Map(previous).set(other.id, rows));
  }, [other, otherDetail.data]);

  function goToEpisode(episode: ShowEpisode) {
    if (episode.season !== season?.number) {
      setError('');
      setStatus('');
    }
    setSelected(episode.season);
    if (!visibleEpisodes.some(row => row.id === episode.id)) setExpanded(true);
    setJump(episode.id);
  }

  useEffect(() => {
    if (!jump || (indexed && detail.loading)) return;
    const row = document.getElementById(`show-${id}-episode-${jump}`);
    row?.focus({preventScroll: true});
    row?.scrollIntoView?.({block: 'center'});
    setJump(undefined);
  }, [id, jump, indexed, detail.loading]);

  const remaining = season && user ? remainingEpisodes(episodes, season.number) : [];
  const undo = receipt && (receipt.through?.season ?? receipt.episodes[0].season) === season?.number ? receipt : null;
  const canCatchUp = user && season?.supportsCatchUp && season.number > 0;
  const batchDisabled = busy !== null || loading || !!loadError;
  const canExpand = Boolean(previewCount && episodes.length > previewCount);
  const visibleEpisodes = !canExpand || expanded ? episodes : episodes.slice(0, previewCount);
  // The title shortcut and the season list share the same confirmed progress
  // and write lock, including while a different season is being browsed.
  const next = position?.next;
  return <>
    {renderShortcut?.({
      next, disabled: batchDisabled, saving: !!next && busy === next.id,
      markWatched: () => { if (next && !batchDisabled) void save(next); },
      error,
    })}
    <section id="title-episodes" className="fx-show-seasons">
    <h2>Seasons &amp; episodes</h2>
    {!seasons && loading ? <Loading layout="episodes" label="Loading seasons and episodes…"/>
      : !seasons && loadError ? <ErrorState message={loadError} retry={retry}/>
      : <>
        {loadError && <ErrorState message={`Episode progress could not be refreshed. ${loadError}`} retry={retry}/>}
        {!season ? <Empty title="Episodes aren’t available yet">Check back when season details are available.</Empty> : <>
          <div className="fx-episode-overview">
            {position && seasons?.some(s => s.number > 0 && watchedCount(s) > 0) && <div className="fx-current-place">
              {other && otherDetail.error
                ? <ErrorState message="Your next episode couldn’t be loaded." retry={otherDetail.retry}/>
                : position.pending
                  ? (other || !detail.error) && <p className="fx-muted fx-small">Finding your next episode…</p>
                  : <CurrentEpisode next={position.next} scheduled={position.scheduled} reveal={reveal} busy={busy}
                      onWatch={episode => void save(episode)} onJump={goToEpisode}/>}
            </div>}
            <div className="fx-season-tools">
              <div className="fx-season-controls">
                <label>Season<select disabled={busy === 'season'} value={season.number} onChange={event => { setJump(undefined); setSelected(Number(event.target.value)); setExpanded(false); setError(''); setStatus(''); }}>
                  {seasons?.map(item => <option key={item.id} value={item.number}>
                    {item.number === 0 ? 'Specials' : `Season ${item.number}`} · {item.episodeCount ?? item.episodes.length} episodes
                  </option>)}
                </select></label>
                <label className="fx-check"><input type="checkbox" checked={reveal}
                  onChange={event => setSpoilerChoice({ viewer, show: event.target.checked })}/>
                  Show unwatched episode details
                </label>
              </div>
              {canCatchUp && <button type="button" className="fx-button fx-catch-up-open" aria-haspopup="dialog"
                disabled={batchDisabled} onClick={() => setPicker({})}>
                <CheckCheck size={24} aria-hidden="true"/>
                <span>Mark watched up to…{seasons.some(s => s.number > 1)
                  ? <span className="fx-muted fx-small">Includes earlier seasons</span> : null}</span>
                <ChevronRight size={19} aria-hidden="true"/>
              </button>}
              {canCatchUp && picker && <EpisodeCatchUpSheet id={id} seasons={seasons} current={season}
                details={detail.data} initialEpisode={picker.episodeId} onClose={() => setPicker(undefined)}
                onConfirm={change => { setPicker(undefined); void save(change); }}/>}
              <p className="fx-small fx-muted">{user
                ? `${watchedCount(season)} of ${season.episodeCount ?? episodes.length} watched`
                : 'Sign in to track what you’ve watched.'}</p>
              {error && <p role="alert" className="fx-form-error">{error}</p>}
              <div className="fx-season-actions">
                {remaining.length > 0 && remaining.length <= 1000 &&
                  <button type="button" className="fx-button fx-soft" disabled={batchDisabled}
                    onClick={() => void save({episodes:remaining})}>
                    <Check size={16} aria-hidden="true"/>
                    Mark {remaining.length} released {remaining.length === 1 ? 'episode' : 'episodes'} watched
                  </button>}
                <span ref={feedback} tabIndex={-1} className="fx-small" role="status">{busy === 'season' ? 'Saving progress…' : status}</span>
                {undo && <button type="button" className="fx-text-button" disabled={batchDisabled}
                  onClick={() => void save(undo)} aria-label={undo.through
                    ? `Undo up to S${undo.through.season} E${undo.through.number}, restore previous episode progress`
                    : 'Undo marking released episodes watched'}>
                  <Undo2 size={16} aria-hidden="true"/>
                  {undo.through ? `Undo up to S${undo.through.season} E${undo.through.number}` : 'Undo'}
                </button>}
              </div>
            </div>
          </div>
          <p className="fx-small fx-muted">{user
            ? `${season.watchedIds?.length ?? episodes.filter(episode => episode.watched).length} of ${season.episodeCount ?? episodes.length} watched`
            : 'Sign in to track what you’ve watched.'}</p>
          {user&&season.number>0&&<SeasonTools key={season.id} showId={id} season={season.number} episodes={episodes} total={season.episodeCount??season.episodes.length} disabled={busy!==null||loading||!!loadError} changed={changed===season.number} reload={()=>{setChanged(season.number);retry();onChange()}}/>}
          {error && <p role="alert" className="fx-form-error">{error}</p>}
          <p className="fx-sr-only" role="status">{status}</p>
          {indexed && detail.loading ? <Loading layout="episodes" label="Loading episodes…"/>
            : indexed && detail.error ? <ErrorState message={detail.error} retry={retry}/>
            : !episodes.length ? <p>No episodes are listed for this season yet.</p>
            : <ol className="fx-episode-list" id={`title-episode-list-${id}`}>{visibleEpisodes.map(episode => {
              const visible = reveal || episode.watched;
              const released = episodeReleased(episode);
              const src = visible ? imageUrl(episode.still, 'w500') : undefined;
              return <li key={episode.id} tabIndex={-1} id={`show-${id}-episode-${episode.id}`}>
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
                <div className="fx-episode-actions">
                  <button type="button" className={`fx-button ${episode.watched ? 'fx-soft' : ''}`}
                    aria-pressed={episode.watched}
                    aria-label={`Mark season ${episode.season} episode ${episode.number} ${episode.watched ? 'unwatched' : 'watched'}`}
                    disabled={busy !== null || episode.season < 1 || (!episode.watched && !released)}
                    onClick={() => void save(episode)}>
                    {episode.watched && <Check size={17} aria-hidden="true"/>}
                    {busy === episode.id ? 'Saving…' : episode.season < 1 ? 'Special · details only'
                      : episode.watched ? 'Watched' : released ? 'Mark watched' : 'Not aired yet'}
                  </button>
                  {canCatchUp && released && (episode.season > 1 || episode.number > 1) &&
                    <button type="button" className="fx-text-button" aria-haspopup="dialog" disabled={batchDisabled}
                      aria-label={`Mark watched up to here, season ${episode.season} episode ${episode.number}`}
                      onClick={() => setPicker({episodeId: episode.id})}>Up to here</button>}
                </div>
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
  </section></>;
}
