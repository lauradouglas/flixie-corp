import {
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
  type RefObject,
} from 'react';
import { ChevronRight, Ellipsis, Pin, Search, Shuffle, SlidersHorizontal } from 'lucide-react';
import {MatchReason, useWatchlistMood} from './WatchlistMood';
import {ShowMore} from './ShowMore';
import {mediaKey} from './models';
import { useSession } from './auth';
import { Empty, ErrorState, Link, Poster, Sheet } from './components';
import { errorMessage, useLoad } from './hooks';
import { MemberCache, useMemberFeed } from './useMemberFeed';
import { titlePath } from './routing';
import { PosterRail } from './DesktopBrowse';
import { PhoneMeta, SaveTitle } from './PhoneBrowse';
import { providerOffers } from './watchProviders';
import {
  defaultWatchlistFilters,
  selectWatchlist,
  watchlistFilterCount,
  watchlistSorts,
  type WatchlistFilters,
} from './watchlistSelection';
import { imageUrl, type Film } from './models';
import type { PageActions } from './pages';

function pickReleased(pool: Film[], previous?: Film) {
  const rest = pool.filter((f) => f.id !== previous?.id || f.kind !== previous.kind);
  return rest.length ? rest[Math.floor(Math.random() * rest.length)] : pool[0];
}

// A long library should never start a provider lookup for every saved film.
function ViewingOption({ film, actions }: { film: Film; actions: PageActions }) {
  const { api, user } = useSession(),
    country = user?.country || 'GB';
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const offer = useLoad([visible, country, film.kind, film.id].join(':'), async (signal) => {
    if (!visible) return null;
    return providerOffers(await api.options(film, country, signal), film)[0] ?? null;
  }).data;
  const logo = offer && imageUrl(offer.logo, 'w92');
  const service = offer?.name.replace(/^Amazon Prime Video$/, 'Prime Video');
  return (
    <button className="fxp-option" ref={ref} onClick={() => actions.open({ type: 'options', film })}>
      {logo && <img src={logo} alt="" loading="lazy" onError={(e) => (e.currentTarget.hidden = true)} />}
      {offer
        ? offer.kinds.includes('stream')
          ? service
          : offer.kinds.includes('rent')
            ? 'Rent on ' + service
            : 'Buy on ' + service
        : 'Where to watch'}{' '}
      <ChevronRight size={15} />
    </button>
  );
}

type Props = {
  items: Film[];
  matches?: Film[];
  checking?:boolean;
  actions: PageActions;
  ready: boolean;
  filters: WatchlistFilters;
  setFilters: Dispatch<SetStateAction<WatchlistFilters>>;
  controls: ReactNode;
  notice: ReactNode;
  results: RefObject<HTMLDivElement | null>;
  openTitle: (link: HTMLAnchorElement) => void;
  active: boolean;
  limit:number; showMore:()=>void; revision:number;
  desktopTools?: ReactNode;
};
export default function LibraryView({
  items,
  matches,
  checking,
  actions,
  ready,
  filters,
  setFilters,
  controls,
  notice,
  results,
  openTitle,
  active, limit, showMore, revision,
  desktopTools,
}: Props) {
  const { api, user } = useSession(),
    cache = useContext(MemberCache);
  const soon = useMemberFeed(cache?.soon, user!.id, () => api.watchSoon());
  const desktop = Boolean(desktopTools);
  const [edit, setEdit] = useState<WatchlistFilters>(),
    [choice, setChoice] = useState<Film>(),
    [menu, setMenu] = useState<Film>();
  const [saving, setSaving] = useState(false),
    [all, setAll] = useState(false);
  const selected = selectWatchlist(matches??items, filters),
    count = watchlistFilterCount(filters);
  const mood = useWatchlistMood(selected,filters,revision,!!checking || (count>0 && !ready));
  const visible = mood.ordered ?? selected;
  const page = mood.matches ? mood : {limit, showMore};
  const filtered = Boolean(count || filters.query || filters.sort !== 'recent' || filters.media !== 'all');
  const movies = new Map(items.filter((f) => f.kind === 'movie').map((f) => [f.id, f]));
  const marked = (soon.data ?? []).map((f) => movies.get(f.id)).filter((f): f is Film => !!f);
  const pinned = (f: Film) => f.kind === 'movie' && marked.some((x) => x.id === f.id);
  const released = selectWatchlist(selected, { ...defaultWatchlistFilters, release: 'released' });
  const enabled = ready || !count;
  async function priority(film: Film) {
    if (!user || saving) return;
    setSaving(true);
    try {
      api.assertIdentity(user.externalId);
      await api.priority(film.id, !pinned(film));
      api.assertIdentity(user.externalId);
      soon.retry();
      setMenu(undefined);
    } catch (e) {
      actions.toast(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }
  function reset() {
    setFilters({ ...defaultWatchlistFilters });
  }
  return (
    <div className="fxp fxp-list">
      {desktopTools || (
        <div className="fxp-tools">
          <label className="fxp-field">
            <Search size={20} />
            <input
              type="search"
              aria-label="Search watchlist"
              placeholder="Search watchlist"
              value={filters.query}
              onChange={(e) => setFilters({ ...filters, query: e.target.value })}
            />
          </label>
          <button className="fxp-icon" aria-label="Sort and filter" onClick={() => setEdit(filters)}>
            <SlidersHorizontal size={20} />
            {count || null}
          </button>
        </div>
      )}
      {user && <div className="fx-watchlist-toolbar">{mood.toggle}</div>}
      {user && mood.panel}
      {!desktop && edit && (
        <Sheet
          title="Sort & filter"
          className="fxp-filter"
          onClose={() => {
            setFilters(edit);
            setEdit(undefined);
          }}
        >
          <label>
            Sort by
            <select
              value={filters.sort}
              onChange={(e) => setFilters({ ...filters, sort: e.target.value as WatchlistFilters['sort'] })}
            >
              {watchlistSorts.map(([value, label]) => (
                <option
                  key={value}
                  value={value}
                  disabled={!ready && !['recent', 'titleAsc', 'titleDesc'].includes(value)}
                >
                  {label}
                </option>
              ))}
            </select>
          </label>
          {controls}
          <div className="fxp-line">
            <button onClick={reset}>Reset</button>
            <button className="fx-button fx-primary" onClick={() => setEdit(undefined)}>
              {checking?'Apply filters':`Show ${selected.length} ${selected.length===1?'title':'titles'}`}
            </button>
          </div>
        </Sheet>
      )}
      {notice}
      {(soon.error || soon.refreshError) && (
        <ErrorState message="Watch soon couldn’t load." retry={soon.retry} />
      )}
      {desktop && !filtered && (
        <PosterRail heading="Watch soon" count={marked.length}>
          {marked.map((film) => (
            <div key={film.id}>
              <Link to={titlePath(film.id)} onFollow={openTitle}>
                <Poster film={film} />
                <strong>{film.title}</strong>
              </Link>
              {active && <ViewingOption film={film} actions={actions} />}
            </div>
          ))}
        </PosterRail>
      )}
      {!desktop && !filtered && !!marked.length && (
        <section>
          <div className="fxp-line">
            <h2>Watch soon</h2>
            <button aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'Show less' : 'See all ' + marked.length}
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="fxp-rail" data-expanded={all}>
            {marked.map((film) => (
              <div key={film.id}>
                <Link to={titlePath(film.id)} onFollow={openTitle}>
                  <Poster film={film} />
                </Link>
                {active && <ViewingOption film={film} actions={actions} />}
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="fxp-tabs fxp-types" role="group" aria-label="Watchlist type">
        {(['all', 'movie', 'show'] as const).map((value, i) => (
          <button
            key={value}
            aria-pressed={filters.media === value}
            onClick={() => setFilters({ ...filters, media: value })}
          >
            {['All', 'Films', 'Shows'][i]}
            {filters.media === value && <small>{selected.length}</small>}
          </button>
        ))}
        <button
          className="fx-button fx-primary"
          disabled={!enabled || !released.length}
          onClick={() => setChoice(pickReleased(released))}
        >
          <Shuffle size={16} />
          Pick one
        </button>
      </div>
      {filtered && (
        <div className="fxp-line fx-watchlist-results-summary">
          <p role="status">
            {selected.length} of {items.length} titles
          </p>
          <button onClick={reset}>Clear filters</button>
        </div>
      )}
      <div id="watchlist-results" ref={results}>
        {desktop && !enabled && !selected.length && !ready ? (
          <p role="status">Waiting for filter details…</p>
        ) : (
          mood.matches && !visible.length ? <Empty title="No matches for this mood">Try a different mood or <button type="button" className="fx-text-button" onClick={mood.clear}>clear the mood</button>.</Empty> :
          !checking&&!selected.length && <Empty title="No matching titles">Try another search or filter.</Empty>
        )}
        <div className={desktop ? 'fx-collection fxd-list-rows' : undefined}>
          {visible.slice(0,page.limit).map((film) => (
            <article key={film.kind + film.id} className={desktop ? 'fxp-row fx-film' : 'fxp-row'}>
              {desktop && <SaveTitle film={film} actions={actions} iconOnly />}
              <Link to={titlePath(film.id, film.kind)} onFollow={openTitle} className="fx-poster-button">
                <Poster film={film} />
              </Link>
              <div>
                <Link className="fx-film-title" onFollow={openTitle} to={titlePath(film.id, film.kind)}>
                  {pinned(film) && <Pin size={15} aria-label="Watch soon" />}
                  {film.title}
                </Link>
                <PhoneMeta film={film} />
                {mood.matches?.has(mediaKey(film)) && <MatchReason fit={mood.matches.get(mediaKey(film))!}/>}
                {active && <ViewingOption film={film} actions={actions} />}
              </div>
              <button
                className="fxp-icon"
                aria-label={'Actions for ' + film.title}
                onClick={() => setMenu(film)}
              >
                <Ellipsis />
              </button>
            </article>
          ))}
        </div>
        <ShowMore controls="watchlist-results" label="Show more saved titles" limit={page.limit} total={visible.length} onMore={page.showMore}/>
      </div>
      {menu && (
        <Sheet title={menu.title} onClose={() => setMenu(undefined)}>
          <div className="fxp-choices">
            {menu.kind === 'movie' && (
              <>
                <button
                  disabled={saving || soon.loading || soon.refreshing || !!soon.error || !!soon.refreshError}
                  onClick={() => void priority(menu)}
                >
                  {pinned(menu) ? 'Remove from' : 'Add to'} Watch soon
                </button>
                <button
                  onClick={() => {
                    setMenu(undefined);
                    actions.open({ type: 'log', film: menu });
                  }}
                >
                  Log a watch
                </button>
              </>
            )}
            <Link to={titlePath(menu.id, menu.kind)}>Title details</Link>
            <button
              disabled={actions.busyIds.has(menu.kind + ':' + menu.id)}
              onClick={() => {
                setMenu(undefined);
                void actions.save(menu, false);
              }}
            >
              Remove from Watchlist
            </button>
          </div>
        </Sheet>
      )}
      {choice && (
        <Sheet title="Tonight’s pick" onClose={() => setChoice(undefined)}>
          <div className="fxp-choice">
            <Poster film={choice} />
            <h2>{choice.title}</h2>
            <PhoneMeta film={choice} />
            <Link
              className="fx-button fx-primary"
              to={titlePath(choice.id, choice.kind)}
              onFollow={openTitle}
            >
              Title details
            </Link>
            {released.length > 1 && (
              <button className="fx-button" onClick={() => setChoice(pickReleased(released, choice))}>
                <Shuffle size={18} />
                Pick again
              </button>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
