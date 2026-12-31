import { CloseDirectory } from './CloseFriends';
import { SocialSpace } from './SocialSpace';
import {useFilmScores} from './filmScores';
import {usePhoneViewport} from './phoneViewport';
import ReviewActions from './ReviewActions';
import {usePersonalPicks} from './PersonalPicks';
import {ActivityReaction,HomeWelcome,PhoneDiscovery} from './PhoneHome';
import {DesktopFeature,CinemaRail} from './DesktopBrowse';
import {Heart, UsersRound} from 'lucide-react';
import {PhoneRail} from './PhoneBrowse';
import { usePublicPageMetadata } from './publicPageMetadata';
import {PicksHomeSection} from '../editorial/PicksPage';
import { titleMetadata } from '../titleMetadata';
import { relatedTitles } from '../relatedTitles';
import { TitlePickTeaser } from '../editorial/GuideNavigation';
import { InitialTitle } from "./PublicTitleShell";
import { CastSection, FriendsSection, PhotosSection } from "./TitleSections";
import { ProviderOverview } from "./ProviderOverview";
import { useTitleViewing } from './useTitleViewing';
import {createPortal} from 'react-dom';
import {websiteAnalytics} from '../websiteAnalytics';
import MobileTitleActions, {MobileFilmAvailability} from './MobileFilmActions';
import { DiaryRow, DiaryViews, PagedDiary } from "./Diary";
import { useDiaryPage } from "./useDiaryPage";
import { ShowMore } from './ShowMore';

import {MemberDiary} from './MemberDiary';
import { homeSavedFilms, homeWatchlistPreview } from "./homeSelection";
import { useWatchlistItems, type WatchlistLibrary } from './useWatchlistLibrary';
import { MemberCache, useMemberFeed } from './useMemberFeed';
import {TitleLists} from './TitleLists';
import TitleFavourite from './TitleFavourite';
import TitleTrailer from './TitleTrailer';
import CommunityRating from './CommunityRating';
import { GuestTitleActions, MobileGuestActions, TitleAppLink, TitleArtwork, TitleMetadata } from './TitlePresentation';
import { TitleCredits } from './TitleCredits';
import './community-rating.css';
import { DeferredTitleSection, useTitleSection } from './DeferredTitleSection';
import {updateReminder} from './seasonReminder';
import {HomeSeasonReminder} from './SeasonTools';
import ShowSeasons from './ShowEpisodesSection';
import { EpisodePosition } from './CurrentEpisode';
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookmarkPlus,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Shuffle,
  Share2,
  Star,
} from "lucide-react";
import { useSession } from "./auth";
import {
  AvatarLink,
  Empty,
  ErrorState,
  FilmCard,
  Link,
  Loading,
  Poster,
  SectionHeading,
} from "./components";
import { useLoad, errorMessage } from "./hooks";
import { useCatalogueVisit } from "./useCatalogueVisit";
import { useCataloguePageView } from "./useCataloguePageView";
import {
  film,
  list,
  number,
  object,
  text,
  viewDate,
  progressLabel,
  type Account,
  type Activity,
  type ContinuedShow,
  type DiaryEntry,
  type Film,
  type TitleReview,
} from "./models";
import { personPath, profilePath, titlePath } from "./routing";
import { activityTarget, reactionKey, type ReactionSummary } from './reactionState';
import { ActivityReactions } from './ActivityReactions';
import FriendManager from './FriendManager';
import { catalogTitle, catalogPath } from "../catalog";
import { initial as initialSnapshot } from '../catalogData';
import { useCatalogSnapshot } from './useCatalogSnapshot';
import type { CatalogCard } from '../catalogCards';
import DownloadPrompt from "./DownloadPrompt";
import type { Action } from "./actions";
import { FilmSpotlight, PlanTicket } from './HomeFeature';
import { homePlan } from './planSelection';
import { sharedMediaOpenLink, sharedMediaStore } from "../mediaShare";
type Resource<T> = {
  data?: T;
  loading: boolean;
  error: string;
  retry: () => void;
};
export interface PageActions {
  open: (action: Action) => void;
  save: (film: Film, enabled: boolean) => Promise<void>;
  saved: (film: Film) => boolean;
  busyIds: Set<string>;
  refreshLibrary?: () => void;
  episodeChanged?: (showId: number) => void;
  toast: (message: string) => void;
}
export function Shelf({
  films,
  actions,
}: {
  films: Film[];
  actions: PageActions;
}) {
  return (
    <div className="fx-film-shelf">
      {films.map((f) => (
        <FilmCard
          key={`${f.kind}:${f.id}`}
          film={f}
          saved={actions.saved(f)}
          onSave={actions.save}
          busy={actions.busyIds.has(`${f.kind}:${f.id}`)}
        />
      ))}
    </div>
  );
}
function activityVerb({kind, progress, review}: Activity) {
  if (review && kind.includes('watched')) return 'watched and reviewed';
  if (progress) return progress.season === 1 && progress.episode === 1
    ? 'started watching' : progressLabel(progress).toLowerCase() + ' of';
  if (kind.includes("rating")) return "rated";
  if (kind.includes("watchlist")) return "saved";
  if (kind.includes("favorite")) return "favourited";
  if (kind.includes("review")) return "reviewed";
  if (kind.includes("watched")) return "watched";
  return "shared";
}
export function ActivityRows({ items, actions, reacts=false }: { items: Activity[]; reacts?:boolean; actions?: (item: Activity) => React.ReactNode }) {
  const scores=useFilmScores();
  return (
    <div>
      {items
        .filter((item) => item.film)
        .map((item) => (
          <div className="fx-activity" key={`${item.person.id}:${item.kind}:${item.id}`}>
            <AvatarLink person={item.person} />
            <div>
              <p>
                <Link to={profilePath(item.person.id)} className="fx-profile-name-link"><strong>{item.person.username}</strong></Link>{" "}
                {activityVerb(item)}{" "}
                <Link to={titlePath(item.film!.id, item.film!.kind)}>
                  <strong>{item.film!.title}</strong>
                </Link>
                {scores.visible(item.film) && item.rating !== null && (
                  <span className="fx-score"> {item.rating}/10</span>
                )}
              </p>
              {actions && item.review && (item.review.spoiler
                ? <details className="fx-feed-review"><summary>Show review with spoilers</summary><p>{item.review.body}</p></details>
                : <p className="fx-feed-review">{item.review.body}</p>)}
              <time dateTime={item.createdAt}>{viewDate(item.createdAt)}</time>
              {actions?.(item)}
              {reacts&&item.person.id&&item.id&&item.kind&&<ActivityReaction item={item}/>}
            </div>
            <span className="fx-activity-poster" aria-hidden="true"><Poster film={item.film!}/></span>
          </div>
        ))}
    </div>
  );
}
export function ContinueCard({
  show,
  actions,
  owner,
  onMarked,
}: {
  onMarked: () => void;
  show: ContinuedShow;
  actions: PageActions;
  owner: string;
}) {
  const { api } = useSession();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [marked, setMarked] = useState<number>();
  // Use the same UTC release day as the show page and the Home summary.
  const today = new Date().toISOString().slice(0, 10);
  const next = show.next && show.next.airDate <= today && show.next.id !== marked ? show.next : null;
  async function mark() {
    if (!next || busy) return;
    setBusy(true);
    setError("");
    try {
      await api.markEpisode(owner, show.showId, next.id);
      updateReminder(owner,show.showId,next.seasonNumber,'check');
      setMarked(next.id);
      actions.episodeChanged?.(show.showId);
      onMarked();
      actions.toast("Episode marked watched");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="fx-show-row">
        <Link className="fx-poster-button" to={titlePath(show.showId, "show")}>
          <Poster film={{ title: show.title, posterPath: show.posterPath }} />
        </Link>
        <div>
          <h3>
            <Link to={titlePath(show.showId, "show")}>{show.title}</Link>
          </h3>
          <div aria-live="polite" aria-atomic="true">
            {next && <p className="fx-show-position">
              <EpisodePosition season={next.seasonNumber} episode={next.episodeNumber}/>
            </p>}
            <p>{show.watched} of {show.total} episodes watched</p>
          </div>
          <progress
            value={show.watched}
            max={show.total || 1}
            aria-label={`${show.title} progress`}
          />
          {next && (
            <button type="button" className="fx-text-button" disabled={busy} onClick={mark}>
              <Check size={16} aria-hidden="true"/>
              {busy ? "Saving…" : "Mark watched"}
              <span className="fx-visually-hidden"> (Next: S{next.seasonNumber} · E{next.episodeNumber})</span>
            </button>
          )}
        </div>
      </div>
      {error && <ErrorState message={error} />}
    </>
  );
}
export function HomePage({
  user,
  library,
  actions,
  revision,
  libraryRevision = 0,
}: {
  libraryRevision?: number;
  user: Account;
  library: WatchlistLibrary;
  actions: PageActions;
  revision: number;
}) {
  const { api } = useSession();
  const cache = useContext(MemberCache);
  // Start the first visible artwork before the other Home feeds compete for a connection.
  const trending = useMemberFeed(cache?.trending, `${user.id}:${user.country}`, signal => api.trendingMovies(signal));
  const soon = useMemberFeed(cache?.soon, user.id, () => api.watchSoon());
  const details = useWatchlistItems(library, user, libraryRevision);
  const diary = useMemberFeed(cache?.diary, user.id, signal => api.diary(user.id, true, signal));
  const shows = useMemberFeed(cache?.shows, user.id, signal => api.continued(user.id, signal));
  const friends = useMemberFeed(cache?.friends, user.id, signal => api.friends(user.id, 3, signal));
  const planFeed = useMemberFeed(cache?.plans, user.id, signal => api.plans(signal, 'upcoming'), revision);
  const savedTitles = details.items;
  const next = homePlan(planFeed.data ?? [], user.id);
  const savedMovies = new Map(savedTitles.filter(f => f.kind === 'movie').map(f => [f.id, f]));
  const marked = (soon.data ?? []).filter(f => f.kind === 'movie' && savedMovies.has(f.id))
    .map(f => savedMovies.get(f.id)!);
  const savedPreview = homeSavedFilms(marked, savedTitles);
  const chart = trending.data ?? [];
  const savedFallback = !next && !trending.loading && !chart.length;
  const spotlight = savedFallback ? savedPreview.map(entry => entry.film) : chart;
  // A partial list has the wrong order. Inserting releases at the front of
  // an existing scroller also makes browsers anchor it to the wrong film.
  const ordering = library.loading || (savedTitles.length > 0 && (soon.loading || details.loading));
  const shown = ordering ? [] : homeWatchlistPreview(soon.data, savedTitles);
  const phone=usePhoneViewport();
  const savedShelf = useRef<HTMLDivElement>(null);
  const [shelfEdge, setShelfEdge] = useState({ start: true, end: true });
  const previewKey = shown.map(({film}) => `${film.kind}:${film.id}`).join(',');
  function measureShelf() {
    const node = savedShelf.current;
    const next = { start: !node || node.scrollLeft <= 2, end: !node || node.scrollLeft + node.clientWidth >= node.scrollWidth - 2 };
    setShelfEdge(previous => previous.start === next.start && previous.end === next.end ? previous : next);
  }
  useEffect(() => {
    measureShelf();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measureShelf);
    if (savedShelf.current) observer?.observe(savedShelf.current);
    window.addEventListener('resize', measureShelf);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measureShelf); };
  }, [previewKey,phone]);
  function scrollSaved(direction: -1 | 1) {
    const node = savedShelf.current;
    if (node) node.scrollBy({left: direction * node.clientWidth, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  }
  const [reminderRevision,recheck]=useState(0);
  const reminder=<HomeSeasonReminder revision={reminderRevision}/>;
  const personal=usePersonalPicks(), picks=personal.picks;
  const discover = picks.length ? picks : chart.filter(f=>!actions.saved(f)&&!personal.isHidden(f));
  const suggestions = discover.length ? discover : savedTitles;
  const continueSection=(<section className="fx-rail-section"><h2>Continue watching</h2>
            {shows.data?.[0] ? (
              <ContinueCard
                key={shows.data[0].showId}
                onMarked={()=>{shows.retry();recheck(n=>n+1)}}
                show={shows.data[0]}
                actions={actions}
                owner={user.id}
              />
            ) : shows.error ? (
              <ErrorState
                message="TV progress could not be loaded."
                retry={shows.retry}
              />
            ) : shows.loading ? (
              <Loading layout="posterRows" count={1} label="Loading your shows…"/>
            ) : (
              <p className="fx-muted fx-rail-copy">
                Your shows will appear here when you start tracking episodes.
              </p>
            )}
          </section>);
  const activitySection=(<section className="fx-rail-section"><SectionHeading to="/app/friends" label="View all">
              Friends’ activity
            </SectionHeading>
            {friends.data?.length ? (
              <ActivityRows reacts items={friends.data.slice(0, 3)} />
            ) : friends.error ? (
              <ErrorState
                message="Friends’ activity could not be loaded."
                retry={friends.retry}
              />
            ) : friends.loading ? <Loading layout="activity" label="Loading friends’ activity…"/> : (
              <p className="fx-muted fx-rail-copy">
                Your friends’ recent films will appear here.
              </p>
            )}
          </section>);
  if(phone) return <>
    <div className="fxp">
      <HomeWelcome user={user} plan={next} actions={actions}/>
    </div>
    {chart.length > 0 ? (
      <FilmSpotlight key={user.id} films={chart} actions={actions} trending phone canSave={!library.loading && !library.error}/>
    ) : trending.loading && <Loading layout="saved" label="Loading trending films…"/>}
    {trending.error && <ErrorState message="Trending films could not be loaded." retry={trending.retry}/>}
    <div className="fxp fxp-member">
      {planFeed.error && <ErrorState message="Watch Plans could not be loaded." retry={planFeed.retry}/>}
      {(shows.loading||shows.error||shows.data?.length) ? continueSection:null}
      {reminder}
      <PhoneDiscovery personal={personal} actions={actions} region={user.country}/>
      {library.error&&<ErrorState message={library.error} retry={library.retry}/>}
      <PhoneRail films={shown.map(item=>item.film)} heading="Your watchlist" showAll={false}>
        <Link className="fx-text-button" to="/app/watchlist">Open Watchlist <ArrowRight size={17}/></Link>
      </PhoneRail>
      {activitySection}
      <PicksHomeSection/>
    </div>
  </>;
  return <div className="fxd fxd-home">
    <div className="fx-home-tonight fxd-intro">
      <HomeWelcome desktop user={user} plan={next} actions={actions}/>
      <div className="fx-button-row">
        <button className="fx-button fx-primary" onClick={()=>actions.open({type:'picker'})}><Shuffle size={18}/> Pick for me</button>
        <button className="fx-button fx-home-pick" onClick={()=>actions.open({type:'picker',together:true})}>
          <UsersRound size={18}/> Pick together
        </button>
      </div>
    </div>
    <div className="fxd-top-film">
      {spotlight.length ? <FilmSpotlight key={user.id} films={spotlight} actions={actions}
        trending={!savedFallback} canSave={!library.loading && !library.error}/> :
        next ? <PlanTicket key={next.id} plan={next} owner={user.id} home onOpen={()=>actions.open({type:'plan',plan:next})}/> :
        trending.loading || library.loading || planFeed.loading ? <Loading layout="saved" label="Loading films…"/> :
        <Empty title="Find your next film"><Link className="fx-text-button" to="/app/explore">Explore films &amp; TV <ArrowRight size={17}/></Link></Empty>}
    </div>
    {trending.error && <ErrorState message="Trending films could not be loaded." retry={trending.retry}/>}
    {reminder}
    {personal.tools}
    {(savedFallback&&!picks.length) || !suggestions.length ? (
      <div className="fxd-duo fxd-progress">
        {continueSection}
        {activitySection}
      </div>
    ) : (
      <div className="fxd-duo">
        <DesktopFeature heading={picks.length?'For you':discover.length?'Explore films':'From your watchlist'}
          films={suggestions} actions={actions} reason={picks.length?personal.reason:undefined}/>
        <aside className="fxd-aside fx-rail">
          {continueSection}
          {activitySection}
        </aside>
      </div>
    )}
    <HomeCinema country={user.country}/>
    <div className="fxd-saved">
          {library.error && <ErrorState message={library.error} retry={library.retry}/>}
          {planFeed.error ? <ErrorState message="Watch Plans could not be loaded." retry={planFeed.retry}/> :
            planFeed.data?.length === 0 && <span className="fx-visually-hidden">No film nights planned yet.</span>}
          {(ordering || shown.length > 0) && (
            <section>
              <div className="fx-home-watchlist-tools">
                <SectionHeading to="/app/watchlist" label="View all">
                  {shown.some(item => item.upcomingDate || item.watchSoon) ? 'Coming up in your watchlist' : 'Your watchlist'}
                </SectionHeading>
                {!ordering && !(shelfEdge.start && shelfEdge.end) && <div className="fx-home-watchlist-controls" role="group" aria-label="Browse saved titles">
                  <button className="fx-icon-button" aria-label="Previous saved titles" disabled={shelfEdge.start} onClick={()=>scrollSaved(-1)}><ChevronLeft size={20}/></button>
                  <button className="fx-icon-button" aria-label="Next saved titles" disabled={shelfEdge.end} onClick={()=>scrollSaved(1)}><ChevronRight size={20}/></button>
                </div>}
              </div>
              {ordering ? <Loading layout="watchlistShelf" label="Loading your watchlist…" count={savedTitles.length || undefined}/> : <div className="fx-home-watchlist-preview">
                <div className="fx-film-shelf" ref={savedShelf} onScroll={measureShelf} tabIndex={0} role="group" aria-label="Your saved films and TV">
                  {shown.map(({film, watchSoon, upcomingDate}) => <div key={`${film.kind}:${film.id}`}>
                    <FilmCard film={film} saved={actions.saved(film)} onSave={actions.save} busy={actions.busyIds.has(`${film.kind}:${film.id}`)}/>
                    {watchSoon && <p className="fx-home-watchlist-label fx-home-watch-soon"><BookmarkCheck size={14} aria-hidden="true"/><span>Watch soon</span></p>}
                    {upcomingDate && <p className="fx-home-watchlist-label"><CalendarDays size={14} aria-hidden="true"/><span><span className="fx-visually-hidden">Release </span><time dateTime={upcomingDate}>{new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(`${upcomingDate}T00:00:00Z`))}</time></span></p>}
                  </div>)}
                </div>
              </div>}
              {details.error && <p className="fx-home-watchlist-note" role="alert">Release dates could not be loaded. Your saved titles are still shown. <button className="fx-text-button" onClick={details.retry}>Try release dates again</button></p>}
              {soon.error && <p className="fx-home-watchlist-note" role="alert">Watch soon picks could not be loaded. <button className="fx-text-button" onClick={soon.retry}>Try Watch soon again</button></p>}
            </section>
          )}
    </div>
              <div className="fx-home-evening">
            {(diary.loading || diary.error || diary.data?.[0]) && (
              <section className="fx-rail-section">
                <SectionHeading to="/app/diary" label="Open diary">Last in your diary</SectionHeading>
                {diary.loading ? <Loading layout="diary" count={1} label="Loading your recent film night…"/>
                  : diary.error ? <ErrorState message="Your recent film night could not be loaded." retry={diary.retry}/>
                  : diary.data?.[0] ? <DiaryRow entry={diary.data[0]} /> : null}
              </section>
            )}
          </div>

    <PicksHomeSection/>
  </div>;
}

function HomeCinema({country}:{country:string}) {
  const {api}=useSession();
  const cache=useContext(MemberCache);
  const cinema=useMemberFeed(cache?.cinema,country,signal=>api.cinemaDiscovery(country,signal));
  if(cinema.loading)return <Loading layout="cinema" label="Checking cinema releases…"/>;
  if(cinema.error)return <ErrorState message="Cinema listings could not be loaded." retry={cinema.retry}/>;
  return <CinemaRail films={cinema.data??[]}/>;
}
export {default as WatchlistPage} from './Watchlist';
export function DiaryPage({user,revision,onSaved,onLog}:{user:Account;revision:number;onSaved:()=>void;onLog:()=>void}) {
  const [weekly, setWeekly] = useState(() => new URLSearchParams(window.location.search).has('entry'));
  const [month,setMonth] = useState<string>(), [week,setWeek] = useState<string>();
  return <>
    <div className="fx-library-switch" role="group" aria-label="Diary views">
      <button aria-pressed={!weekly} onClick={()=>setWeekly(false)}>Film diary</button>
      <button aria-pressed={weekly} onClick={()=>setWeekly(true)}>Weekly &amp; TV</button>
    </div>
    {weekly ? <div className="fx-user-profile fx-refresh">
      <div className="fx-welcome fx-diary-heading"><h1>My diary</h1></div>
      <MemberDiary user={user} revision={revision} initialMonth={month} initialWeek={week ?? new Date().toLocaleDateString('sv-SE')}
        onSaved={(m,w)=>{setMonth(m);setWeek(w);onSaved();}}/>
    </div> : <FilmDiaryPage user={user} revision={revision} onLog={onLog}/>}
  </>;
}
function FilmDiaryPage({
  user,
  revision,
  onLog,
}: {
  user: Account;
  revision: number;
  onLog: () => void;
}) {
  const result = useDiaryPage(user, revision);
  return (
    <>
      <div className="fx-welcome fx-diary-heading"><h1>Film diary</h1>
        <button type="button" className="fx-button fx-diary-log" aria-haspopup="dialog" onClick={onLog}>
          <Plus size={17} aria-hidden="true" />Log a watch
        </button>
      </div>
      {result.initial && result.loading ? (
        <Loading layout="diary" label="Loading your diary…" />
      ) : result.initial && result.error ? (
        <ErrorState message={result.error} retry={result.retry} />
      ) : result.initial && !(result.legacy?.length || result.page?.total) ? (
        <Empty title="Your first film night belongs here">
          Choose Log a watch and find the film you watched to start your diary.
        </Empty>
      ) : result.legacy ? <DiaryViews entries={result.legacy} /> : <PagedDiary result={result} />}
    </>
  );
}
function SocialActivity({items, community, viewer}: {items: Activity[]; community: boolean; viewer: string}) {
  const {api} = useSession();
  const targets = items.flatMap(item => activityTarget(item, community) ?? []);
  const state = useLoad(JSON.stringify([viewer, community, targets]),
    signal => targets.length ? api.activityReactions(targets, signal) : Promise.resolve(new Map<string, ReactionSummary>()));
  return <>
    <ActivityRows items={items} actions={item => {
      const target = activityTarget(item, community);
      if (!target) return null;
      const key = reactionKey(target);
      const summary = state.data?.get(key);
      return summary && <ActivityReactions target={target} summary={summary} viewer={viewer}
        onChange={next => state.updateData(data => new Map(data).set(key, next))} />;
    }} />
    {state.error && <ErrorState message="Reactions could not be loaded." retry={state.retry} />}
  </>;
}

function SharingChoice({viewer, onSaved}: {viewer: string; onSaved: () => void}) {
  const {api} = useSession();
  const setting = useLoad(viewer, signal => api.communitySharing(signal));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function save(value: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      const confirmed = await api.setCommunitySharing(value);
      setting.updateData(() => confirmed);
      onSaved();
    } catch {
      setFailed(true);
      setting.retry();
    } finally {
      setBusy(false);
    }
  }
  return <details className="fx-feed-sharing">
    <summary>Sharing settings</summary>
    <p>Your ratings and reviews can appear in Around Flixie and your public lists on your community profile.
      Episode progress stays in Friends.</p>
    {setting.loading ? <span role="status">Loading your preference…</span> : setting.error ?
      <ErrorState message="Sharing preference unavailable." retry={setting.retry} /> :
      <label className="fx-check"><input type="checkbox" checked={setting.data === true}
        disabled={busy} onChange={event => save(event.target.checked)} />Share on Around Flixie</label>}
    {failed && <p role="alert">Couldn’t confirm your change. Check the setting and try again.</p>}
  </details>;
}

function AroundFlixie({viewer}: {viewer: string}) {
  const {api} = useSession();
  const feed = useLoad(viewer, signal => api.aroundFlixie(signal));
  return <>
    <SharingChoice viewer={viewer} onSaved={feed.retry} />
    {feed.loading ? <Loading layout="activity" label="Loading Around Flixie…" />
      : feed.error ? <ErrorState message={feed.error} retry={feed.retry} />
      : feed.data?.length ? <SocialActivity items={feed.data} community viewer={viewer} />
      : <Empty title="No recent posts">Shared ratings and reviews will appear here.</Empty>}
  </>;
}

export function FriendsPage({
  user,
  revision,
  onChanged,
  onPick,
}: {
  user: Account;
  revision: number;
  onChanged: () => void;
  onPick: () => void;
}) {
  const { api } = useSession();
  const cache = useContext(MemberCache);
  const [community, setCommunity] = useState(false);
  const result = useMemberFeed(cache?.activity, user.id, signal => api.friends(user.id, 20, signal), revision);
  const [filter, setFilter] = useState('');
  // A read already in flight must not put a removed friend's activity back on screen.
  const [removed, setRemoved] = useState<string[]>([]);
  const activity = result.data?.filter(item => !removed.includes(item.person.id));
  const people = [...new Map(activity?.map(item => [item.person.id, item.person])).values()];
  function removeActivity(id: string) {
    setRemoved(ids => [...ids, id]);
    if (cache) {
      cache.friends.snapshot = undefined;
      const snapshot = cache.activity.snapshot;
      const current = snapshot?.key === user.id ? snapshot.data : (result.data ?? []);
      // Replacing the snapshot also invalidates an older revalidation in useMemberFeed.
      cache.activity.snapshot = {key: user.id, data: current.filter(item => item.person.id !== id), savedAt: Date.now()};
    }
  }
  const tab = typeof window==='undefined'?null:new URLSearchParams(window.location.search).get('tab');
  const selected = people.some(person => person.id === filter) ? filter : '';
  return (
    <div className="fx-friends-page">
      <div className="fx-welcome">
        <h1>Friends</h1>
        <button className="fx-button fx-primary" onClick={onPick}><Shuffle size={17}/>Pick for us tonight</button>
      </div>
      <nav className="fxt-line fx-social-tabs" aria-label="Friends sections">
        {['activity','close','communities','groups'].map((value,i)=><Link key={value} className={'fx-button '+((tab||'activity')===value?'fx-primary':'')} to={'/app/friends'+(i?'?tab='+value:'')}>{['Activity','Close Friends','Communities','Groups'][i]}</Link>)}
      </nav>
      {tab==='close'?<CloseDirectory changed={onChanged}/>:tab==='communities'||tab==='groups'?<SocialSpace key={user.id+tab+window.location.search} groups={tab==='groups'}/>:<div className="fx-friends-columns">
        <section className="fx-friends-feed">
          <h2>Recent activity</h2>
          <div className="fx-feed-tabs" role="group" aria-label="Activity feed">
            <button aria-pressed={!community} onClick={() => setCommunity(false)}>Friends</button>
            <button aria-pressed={community} onClick={() => setCommunity(true)}>Around Flixie</button>
          </div>
          {community ? <AroundFlixie key={user.id} viewer={user.id} /> : <>
          {people.length > 1 && <div className="fx-friend-filters" role="group" aria-label="Activity by friend">
            <button aria-pressed={!selected} onClick={()=>setFilter('')}>Everyone</button>
            {people.map(person => <button key={person.id} aria-pressed={selected===person.id}
              onClick={()=>setFilter(person.id)}>{person.firstName || person.username}</button>)}
          </div>}
          {result.loading ? (
            <Loading layout="activity" label="Loading friends’ activity…" />
          ) : result.error ? (
            <ErrorState message={result.error} retry={result.retry} />
          ) : activity?.length ? (
            <SocialActivity key={user.id} viewer={user.id} community={false}
              items={activity.filter(item => !selected || item.person.id === selected)} />
          ) : (
            <Empty title="A film is better with someone to talk to">
              Your friends’ recent activity will appear here once you connect in
              Flixie.
            </Empty>
          )}
          </>}
        </section>
        <FriendManager key={user.id} revision={revision} onChanged={() => {setRemoved([]);onChanged();}} onRemoved={removeActivity}/>
      </div>}
    </div>
  );
}
export { PlansPage } from './PlansPage';
export { default as SearchPage } from './SearchPage';
function ReviewCard({review,film,refresh}:{review:TitleReview;film:Film;refresh:()=>void}) {
  const [revealed, setRevealed] = useState(false);
  const scores=useFilmScores();
  return (
    <article className="fx-review">
      <div className="fx-review-head">
        <AvatarLink person={review.person} />
        <div>
          <Link to={profilePath(review.person.id)} className="fx-profile-name-link"><strong>{review.person.username}</strong></Link>
          <small>{review.containsSpoilers ? "Contains spoilers" : "No spoilers"}</small>
        </div>
        {scores.visible(film) && review.rating !== null && (
          <span className="fx-review-score">
            {review.rating}
            <small>/10</small>
          </span>
        )}
      </div>
      {review.containsSpoilers && !revealed ? (
        <button className="fx-reveal-review" onClick={() => setRevealed(true)}>
          This review contains spoilers. Show review
        </button>
      ) : (
        <>
          {review.title && <h3>{review.title}</h3>}
          <p>{review.body}</p>
        </>
      )}
      <p className="fx-small fx-muted">{viewDate(review.createdAt)}</p>
      <ReviewActions review={review} film={film} refresh={refresh}/>
    </article>
  );
}
export function TitlePage({
  id,
  kind,
  mobile = false,
  watchlist,
  backToWatchlist,
  actions,
  revision,
}: {
  id: number;
  kind: "movie" | "show";
  mobile?: boolean;
  watchlist?: Pick<Resource<Film[]>, 'loading' | 'error' | 'retry'>;
  backToWatchlist?: () => void;
  actions: PageActions;
  revision: number;
}) {
  const { api, user, identity, loading: restoring } = useSession();
  const viewer = kind === 'show' && user && identity?.uid === user.externalId
    ? {uid:user.externalId, id:user.id} : null;
  // Wait on a cold visit. If auth starts refreshing after a guest read has
  // begun, keep that public response until we have a verified viewer.
  const [guestIndexId, setGuestIndexId] = useState<number>();
  const [showActions, setShowActions] = useState<HTMLDivElement | null>(null);
  const waiting = kind === 'show' && restoring && !viewer && guestIndexId !== id;
  const result = useLoad(`title:${kind}:${id}:${waiting ? 'pending' : viewer?.uid ?? 'guest'}:${viewer?.id ?? ''}`, signal => {
    if (waiting) return Promise.resolve(undefined);
    setGuestIndexId(kind === 'show' && !viewer ? id : undefined);
    return api.title(id, kind, signal, viewer);
  });
  useCatalogueVisit(kind, id, result.data?.id === id && result.data.raw.cataloguePreview === true);
  const credits = useLoad(`credits:${kind}:${id}`, signal =>
    api.credits(id, kind, signal, true),
  );
  const personalRating = useLoad(
    `personal-rating:${user?.externalId ?? 'guest'}:${user?.id ?? ''}:${kind}:${id}:${revision}`,
    (signal) => !user ? Promise.resolve(null) : kind === 'movie'
      ? api.movieRating(user.externalId, user.id, id, signal)
      : api.showRating(user.externalId, user.id, id, signal).then(value => value.rating),
  );
  const appLink = sharedMediaOpenLink(titlePath(id,kind), sharedMediaStore(navigator.userAgent,navigator.platform,navigator.maxTouchPoints));
  const initial = useContext(InitialTitle);
  const chart = useContext(MemberCache)?.trending.snapshot;
  // Show the film just opened from Home while the full, up-to-date record loads.
  const preview = kind === 'movie' && result.loading && user && chart?.key === `${user.id}:${user.country}`
    ? chart.data.find(item => item.id === id && item.kind === kind) : undefined;
  const path = titlePath(id, kind);
  const saved = useCatalogSnapshot(path, !result.data);
  const snapshot = initial?.id === id && initial.kind === kind ? initial : saved?.title ?? catalogTitle(path);
  const [cards, setCards] = useState<CatalogCard[]>();
  useEffect(() => {
    let active = true;
    void import('../catalogCards').then(({cards}) => { if (active) setCards(cards); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const title = useMemo(() => result.data ?? (snapshot
    ? film({...preview?.raw, ...snapshot}, kind) : preview), [result.data, snapshot, preview, kind]);
  const related = useMemo(() => cards && title ? relatedTitles(title, cards) : undefined, [cards, title]);
  const reviews = useTitleReviews(id, kind, revision, Boolean(title));
  // A missing API title renders as "Untitled". Keep the event ID-only in that case.
  const publicTitle = title?.kind === kind && title.id === id
    ? text(title.raw.title, text(title.raw.name)) : undefined;
  useCataloguePageView(titlePath(id, kind), publicTitle, waiting || result.loading);
  const viewing = useTitleViewing(title);
  const metadata = title ? titleMetadata(title, viewing.ready ? viewing : undefined) : undefined;
  usePublicPageMetadata(titlePath(id, kind), metadata?.title, metadata?.description);
  if ((waiting || result.loading) && !title) return <Loading layout="title" label={kind === "show" ? "Loading the show…" : "Loading the film…"} />;
  if (!title)
    return (
      <ErrorState
        message={result.error || "This title is unavailable."}
        retry={result.retry}
      />
    );
  const f = title;
  function shareTitle() {
    const url = 'https://www.flixie.co.uk' + titlePath(id,kind);
    if (navigator.share) void navigator.share({title:f.title,url}).catch(()=>{});
    else void navigator.clipboard.writeText(url).then(()=>actions.toast('Link copied')).catch(()=>actions.toast('Use the page address to share this film.'));
  }
  const checking = watchlist?.loading;
  const retryWatchlist = watchlist?.error ? watchlist.retry : undefined;
  const inWatchlist = checking || retryWatchlist ? undefined : actions.saved(f);
  const mobileFilm = mobile && kind === 'movie';
  const mobileMember = mobile && user;
  const controls = {film:f, actions, saved:inWatchlist, checking, retry:retryWatchlist,
    rating:personalRating.data, revision, onRated:result.retry};
  const controlKey = `${user?.externalId}:${user?.id}:${kind}:${id}`;
  const login = () => actions.open({type:'login'});
  const titleActions = mobile ? (mobileMember
    ? <div className="fx-film-controls" ref={mobileFilm ? undefined : setShowActions}>
        {mobileFilm && <MobileTitleActions key={controlKey} {...controls}/>}
      </div>
    : <MobileGuestActions film={f} onLogin={login} onShare={shareTitle}
        onRate={() => {
          if (!mobileFilm) return login();
          websiteAnalytics().capture('website_log_and_rate_clicked', {is_authenticated:false});
          actions.open({type:'login', log:f});
        }}
        onSave={() => {
          if (mobileFilm) websiteAnalytics().capture('website_watchlist_clicked', {is_authenticated:false});
          void actions.save(f, true);
        }}/>)
    : (!user ? <GuestTitleActions film={f} onLogin={()=>actions.open({type:'login'})} onSave={()=>void actions.save(f,true)} onShare={shareTitle}/> : <div className={`fx-detail-actions ${kind === "movie" ? "fx-has-review" : ""}`}>
                <button
                  className="fx-button fx-primary fx-title-primary fx-title-rate"
                  aria-label={personalRating.data != null ? `Your rating: ${personalRating.data} out of 10. ${kind === 'movie' ? 'Rate and review' : 'Edit rating for'} ${f.title}` : undefined}
                  onClick={() => actions.open(!user ? { type: "login" } : kind === 'movie' ? { type: 'log', film: f } : { type: 'rate-show', film: f, onSaved: result.retry })}
                >
                  <Check size={18} className="fx-title-desktop-label" aria-hidden="true"/>
                  <Star size={20} className="fx-title-mobile-label" aria-hidden="true"/>
                  {personalRating.data != null ? `Your rating · ${personalRating.data}/10` : kind === "movie" ? "Rate & review" : "Rate"}
                </button>
              <div className="fx-title-secondary-actions">
              <button
                aria-pressed={inWatchlist}
                aria-busy={checking}
                aria-label={checking ? 'Checking watchlist' : retryWatchlist ? 'Retry loading watchlist' : inWatchlist ? `Remove ${f.title} from watchlist` : `Save ${f.title} to watchlist`}
                className="fx-button fx-title-watchlist fx-title-secondary"
                disabled={checking || actions.busyIds.has(`${f.kind}:${f.id}`)}
                onClick={retryWatchlist ?? (() => void actions.save(f, !inWatchlist))}
              >
                {inWatchlist === undefined ? <Bookmark size={18} aria-hidden="true"/> : inWatchlist ? <BookmarkCheck size={18} aria-hidden="true" /> : <BookmarkPlus size={18} aria-hidden="true" />}
                <span className="fx-title-desktop-label">{checking ? 'Watchlist' : retryWatchlist ? 'Retry watchlist' : inWatchlist ? "In watchlist" : "Save to watchlist"}</span>
                <span className="fx-title-mobile-label">{retryWatchlist ? 'Retry' : 'Watchlist'}</span>
              </button>
              <TitleFavourite key={`${user?.externalId ?? 'guest'}:${kind}:${id}`} film={f} actions={actions} />
              <button
                className="fx-button fx-title-secondary fx-title-share"
                aria-label={`Share ${f.title}`}
                onClick={shareTitle}
              >
                <Share2 size={18} />
                Share
              </button>
              </div>
            </div>);
  const viewingOptions = <ProviderOverview film={f} viewing={viewing} onOptions={choice => actions.open({ type: "options", film: f, viewing: choice })} onSignIn={() => actions.open({ type: "login" })} />;
  const titleFriends = (<FriendsSection
        key={`friends:${user?.id ?? "guest"}:${kind}:${id}`}
        film={f}
        result={reviews.friends}
        onSignIn={() => actions.open({ type: "login" })}
      />);
  return (
    <>
      {result.error && <ErrorState message="The latest title details could not be loaded. Showing saved public details." retry={result.retry}/>}
      <div className="fx-title-view fx-cinematic-title" data-kind={kind}>
      <div className="fx-breadcrumb">
        <Link to={backToWatchlist ? "/app/watchlist" : user ? "/app" : "/"}
          className="fx-title-home" aria-label={backToWatchlist ? "Back to Watchlist" : "Home"} onFollow={backToWatchlist}>
          <ChevronLeft size={22} aria-hidden="true"/><span>{backToWatchlist ? "Watchlist" : "Home"}</span>
        </Link>
        <ArrowRight size={13} />
        <span>{f.title}</span>
        {mobileMember ? <button type="button" className="fx-title-extra fx-title-share" aria-label={`Share ${f.title}`} onClick={shareTitle}>
          <Share2 size={20} aria-hidden="true"/>
        </button> : mobileFilm && <button type="button" className="fx-title-extra fx-title-favourite" aria-label={`Add ${f.title} to favourites`} onClick={login}>
          <Heart size={21} aria-hidden="true"/>
        </button>}
        {result.data && <TitleTrailer key={`${kind}:${id}`} film={result.data}/>}
      </div>
      <div className="fx-film-detail">
        <TitleArtwork film={f}/>
        <Poster film={f} loading="eager" />
        <div className="fx-detail-body">
          <div className="fx-detail-heading">
            <h1>{f.title}</h1>
            <TitleMetadata film={f} live />
            {f.tagline && <p className="fx-tagline">{f.tagline}</p>}
          </div>
          <div className="fx-detail-lower">
            {titleActions}<TitleAppLink href={appLink}/>
            {mobileFilm && <MobileFilmAvailability film={f} actions={actions} viewing={viewing}/>}
            {f.overview && <section className="fx-title-about"><h2>About {kind === 'movie' ? 'the film' : 'the show'}</h2><p className="fx-synopsis">{f.overview}</p></section>}
            <TitleCredits published={snapshot?.linkedCredits} live={credits.data}/>
            <CommunityRating film={f} compactOnMobile pending={!result.data&&result.loading}/>
            {user && personalRating.error && <div className="fx-title-feedback"><ErrorState message="Your rating could not be loaded." retry={personalRating.retry}/></div>}
          </div>
        </div>
      </div>
      </div>
      <nav className="fx-title-section-links fx-cinematic-section-links" aria-label="On this title">
        {kind === 'show' && <a href="#title-episodes">Episodes</a>}
        <a href="#title-friends">Friends</a>
        <a href="#title-cast">Cast</a>
        <a href="#title-photos">Photos</a>
        <a href="#title-reviews" ref={reviews.tab}>Reviews{reviews.count != null && ` (${reviews.count})`}</a>
      </nav>
      <div className="fx-cinematic-content">
      {!mobileFilm && <div className="fx-cinematic-watch">
        {viewingOptions}
        <TitlePickTeaser path={path}/>
        {user && kind === 'movie' && <button className="fx-button fx-title-plan" onClick={() => actions.open({type:'plan-film',film:f})}>
          <CalendarDays size={17} aria-hidden="true"/>Plan a film night
        </button>}
        {user && !mobile && <TitleLists key={user.id+':'+kind+':'+id} film={f} notify={actions.toast}/>}
      </div>}
      <div className="fx-cinematic-main">
      {kind === 'show' && (waiting || result.loading
        ? <section id="title-episodes"><Loading layout="episodes" label="Loading seasons and episodes…"/></section>
        : <ShowSeasons id={id} initialIndex={result.data?.raw} previewCount={2}
            renderShortcut={mobileMember && showActions ? episode =>
              createPortal(<MobileTitleActions key={controlKey} {...controls} episode={episode}/>, showActions) : undefined}
            onChange={() => actions.episodeChanged?.(id)} onSignIn={() => actions.open({type:'login'})} />)}
      {kind === "movie" && user && Number(object(f.raw.collection).id)>0 && <Link className="fxt-invite" to={'/app/collections?series='+Number(object(f.raw.collection).id)}><strong>{text(object(f.raw.collection).name)||'View film collection'}</strong><ArrowRight size={20}/></Link>}
      {kind === "movie" && titleFriends}
      <CastSection
        key={`cast:${kind}:${id}`}
        members={credits.data?.cast ?? []}
        total={credits.data?.castCount}
        film={f}
        hasMoreCast={credits.data?.hasMoreCast}
        loading={credits.loading}
        error={credits.error}
        retry={credits.retry}
      />
      <DeferredTitleSection key={`photos:${kind}:${id}`} id="title-photos">
        <PhotosSection film={f} />
      </DeferredTitleSection>
      </div>
      <div className="fx-detail-bottom fx-cinematic-community">
        {kind === "show" && titleFriends}
        <TitleReviews film={f} actions={actions} reviews={reviews}/>
        {!user && (
          <aside className="fx-guest-friends">
            <img src="/web/pip-hoodie.png" alt="Pip" />
            <h2>Whose taste do you trust?</h2>
            <p>
              Keep your watchlist, diary and friends’ opinions together when you
              join Flixie.
            </p>
            <div className="fx-guest-friends-actions">
              <button
                className="fx-button fx-primary"
                onClick={() => actions.open({ type: "login" })}
              >
                Find your film people
                <ArrowRight size={16} />
              </button>
              <a className="fx-button" href="/download">
                Get the iPhone or Android app
              </a>
            </div>
          </aside>
        )}
      </div>
      </div>
      <DownloadPrompt />
      <section className="fx-related">
        <div className="fx-section-head">
          <h2>Keep exploring</h2>
          <a className="fx-text-button" href="/films">
            Browse films &amp; TV
            <ArrowRight size={16} />
          </a>
        </div>
        <div className="fx-film-shelf">
          {(related ?? saved?.related ?? (snapshot && snapshot === initial ? initialSnapshot.related : undefined) ?? [])
            .map((title) => (
              <a key={catalogPath(title)} href={catalogPath(title)}>
                <Poster film={title} />
                <span className="fx-film-title">{title.title}</span>
              </a>
            ))}
        </div>
      </section>
    </>
  );
}

function useTitleReviews(id: number, kind: Film['kind'], revision: number, enabled: boolean) {
  const {api, identity, user, loading: restoring} = useSession();
  const viewerUid = user && identity?.uid === user.externalId ? user.externalId : null;
  const waiting = restoring && !viewerUid;
  const scope = `${kind}:${id}:${viewerUid ? 'member:' + viewerUid : waiting ? 'pending' : 'guest'}`;
  const tab = useRef<HTMLAnchorElement>(null);
  // Guests have only a bounded preview. Load it once as the link comes into view.
  const {placeholder, ready} = useTitleSection('title-reviews', scope, enabled && !waiting, viewerUid ? undefined : tab);
  // Start the shared read alongside the title. Scrolling into Reviews must
  // not refetch it, but a later revision with cards open only needs opinions.
  const shareDetails = kind === 'movie' && viewerUid && typeof IntersectionObserver !== 'undefined';
  const loadFriends = enabled || shareDetails;
  const friends = useLoad(`title-friends:${scope}:${user?.id}:${revision}:${loadFriends}`, async signal => {
    if (!loadFriends || !user || waiting) return null;
    if (shareDetails && !ready)
      return api.movieFriendDetails(id, viewerUid, user.id, signal);
    return {opinions: await api.titleFriends(id, kind, signal), reviewCount: null};
  });
  const summary = useLoad(`review-count:${scope}:${revision}`, signal =>
    kind === 'show' && viewerUid && !ready && typeof IntersectionObserver !== 'undefined'
      ? api.titleReviewCount(id, kind, viewerUid, signal) : Promise.resolve(null));
  const key = `reviews:${scope}:${revision}:${ready}`;
  const reviews = useLoad(key, async signal => {
    if (!ready) return;
    const first = await api.titleReviews(id, kind, viewerUid, signal);
    if (Array.isArray(first)) return {items: first, total: first.length, nextCursor: null};
    return {...first, items: [...new Map(first.items.map(item => [item.id, item])).values()]};
  });
  const pending = useRef<AbortController | null>(null);
  const seen = useRef(new Set<string>());
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState('');
  useEffect(() => {
    setLoadingMore(false);
    setMoreError('');
    seen.current.clear();
    return () => { pending.current?.abort(); pending.current = null; };
  }, [key]);

  async function loadMore() {
    const page = reviews.data;
    if (!viewerUid || !page?.nextCursor || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setMoreError('');
    setLoadingMore(true);
    try {
      const next = await api.titleReviews(id, kind, viewerUid, controller.signal, page.nextCursor);
      if (controller.signal.aborted) return;
      const nextCursor = Array.isArray(next) ? null : next.nextCursor;
      if (nextCursor && (nextCursor === page.nextCursor || seen.current.has(nextCursor))) {
        throw Error('Reviews could not be loaded. Please try again.');
      }
      const items = new Map(page.items.map(item => [item.id, item]));
      for (const item of Array.isArray(next) ? next : next.items) {
        if (!items.has(item.id)) items.set(item.id, item);
      }
      seen.current.add(page.nextCursor);
      reviews.updateData(() => ({...page, items: [...items.values()], nextCursor}));
    } catch (error) {
      if (!controller.signal.aborted) setMoreError(errorMessage(error));
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setLoadingMore(false);
      }
    }
  }
  const count = reviews.data?.total ?? (kind === 'movie' ? friends.data?.reviewCount : summary.data);
  const heading = viewerUid || waiting ? 'Reviews' : 'Public reviews';
  return {...reviews, friends, loading: !ready || reviews.loading, heading, count, tab, placeholder, viewerUid,
    loadMore, loadingMore, moreError};
}

function TitleReviews({film: f, actions, reviews}: {film: Film; actions: PageActions; reviews: ReturnType<typeof useTitleReviews>}) {
  const {user} = useSession();
  return (
    <section id="title-reviews" ref={reviews.placeholder} className="fx-title-reviews">
      <div className="fx-section-head">
        <h2>{reviews.heading}{reviews.count != null && ` (${reviews.count})`}</h2>
        <button type="button" className="fx-text-button fx-write-review" onClick={() => actions.open(
          !user ? {type:"login"} : f.kind==='movie' ? {type:"log",film:f} : {type:'rate-show',film:f,onSaved:reviews.retry}
        )}>Write a review<ArrowRight size={16} aria-hidden="true"/></button>
      </div>
      {reviews.loading ? (
        <Loading layout="activity" label="Loading reviews…"/>
      ) : reviews.error ? (
        <ErrorState message={reviews.error} retry={reviews.retry} />
      ) : reviews.data?.items.length ? (
        <>
          {reviews.data.items.map(r => <ReviewCard key={r.id} review={r} film={f} refresh={reviews.retry} />)}
          {reviews.moreError ? <ErrorState message={reviews.moreError} retry={reviews.loadMore}/> :
            <ShowMore controls="title-reviews" label="Show more reviews" limit={reviews.data.items.length}
              total={reviews.count ?? reviews.data.items.length} hasMore={!!reviews.data.nextCursor}
              busy={reviews.loadingMore} onMore={reviews.loadMore}/>}
        </>
      ) : (
        <>
          <p className="fx-muted fx-rail-copy">{reviews.viewerUid ? 'No reviews yet.' : 'No public reviews yet.'}</p>
        </>
      )}
    </section>
  );
}
