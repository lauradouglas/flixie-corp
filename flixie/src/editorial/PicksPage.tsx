import { useContext, useEffect, useRef, useState, type CSSProperties } from 'react';
import { SessionContext } from '../web/auth';
import { ReleaseArticle } from './ReleaseArticle';
import { releaseGuideFor } from './releaseSchedule';
import { posterGrid } from './posterGrid';
import { ReaderPoll } from './ReaderPoll';
import { publishedPickHref } from './guideLinks';
import { GuideNavigation } from './GuideNavigation';
import { usePublishedPicks } from './publishedPicks';
import { ChartNoAxesColumn, ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, Star } from 'lucide-react';
import { Poster as PosterFallback } from '../web/components';
import { PickActionsProvider, PickCollectionEntry, PickFilmActions } from './PickFilmActions';
import Footer from '../components/Footer';
import WebsiteAnalyticsChoice from '../components/WebsiteAnalyticsChoice';
import PublicBrowseHeader from '../web/PublicBrowseHeader';
import { type PageId } from '../site';
import {
  flixiePicks, castGuide, doomsdayGuide, interstellarGuide, pickDocumentTitle,
  pickCoverFilms,
  pickMediaPath,
  pickSubject,
  pickMediaKind,
  pickPath,
  pickPosterPath,
  picksPath,
  type FlixiePick,
  type PickFilm,
} from './flixiePicks';

function Poster({ film, eager = false }: { film: PickFilm; eager?: boolean }) {
  const src = pickPosterPath(film),
    [failed, setFailed] = useState('');
  if (!src || failed === src)
    return (
      <PosterFallback
        className="fx-pick-poster"
        film={{ title: film.title, posterPath: '' }}
      />
    );
  return (
    <img
      src={src}
      onError={() => setFailed(src)}
      alt={`${film.title} poster`}
      width={500}
      height={750}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className="fx-pick-poster"
    />
  );
}
function Metadata({ pick }: { pick: FlixiePick }) {
  const count = pick.mediaCount ?? pick.films.length,
    hasShows =
      pick.hasShows ||
      pick.films.some((film) => pickMediaKind(film) === 'show');
  return (
    <div className="fx-pick-meta">
      {(pick.mediaCount ?? pick.films.length) > 0 && (
        <span>
          {pick.mediaCount ?? pick.films.length}{' '}
          {hasShows
            ? count === 1
              ? 'title'
              : 'titles'
            : count === 1
              ? 'film'
              : 'films'}
        </span>
      )}
      <span>{pick.readMinutes} min read</span>
      {pick.spoilerFree && <span>Spoiler-free</span>}
    </div>
  );
}
export function PickCover({pick, eager = false}: {pick: FlixiePick; eager?: boolean}) {
  const covers = pickCoverFilms(pick);
  if (!covers.length) return null;
  return <div className="fx-pick-card-art" aria-label="A selection of titles in this pick">
    {covers.map(film => <Poster key={film.id} film={film} eager={eager}/>)}
  </div>;
}

function GuidePreview({pick}: {pick: FlixiePick}) {
  return <article className="fx-pick-card">
    <a className="fx-guide-link" href={pickPath(pick)} aria-label={pick.title}>
      <PickCover pick={pick}/>
      <div className="fx-pick-card-copy">
        <h3>{pick.title}<ArrowUpRight size={19} aria-hidden="true"/></h3>
        <Metadata pick={pick}/>
      </div>
    </a>
  </article>;
}

export function PickCard({
  pick,
  eager = false,
}: {
  pick: FlixiePick;
  eager?: boolean;
}) {
  return (
    <article className="fx-pick-card">
      <PickCover pick={pick} eager={eager}/>
      <div className="fx-pick-card-copy">
        <h2>
          <a href={pickPath(pick)}>{pick.title}</a>
        </h2>
        <p>{pick.deck}</p>
        <Metadata pick={pick} />
        <a className="fx-button fx-primary" href={pickPath(pick)}>
          Read the picks <ArrowRight size={18} aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}
const homeLimit = (limit: number) => Math.max(1, Math.min(5, Math.floor(limit) || 5));
export function PicksHomeSection({ limit = 5 }: { limit?: number }) {
  const result = usePublishedPicks({limit: homeLimit(limit)});
  return <PicksHomeCarousel items={result.items} limit={limit}/>;
}

// The prerendered Home shell is replaced immediately after hydration.
// Only the connected page needs to refresh the published list.
export function PicksHomeCarousel({ items = flixiePicks, limit = 5 }: { items?: readonly FlixiePick[]; limit?: number }) {
  const picks = items.slice(0, homeLimit(limit));
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: picks.length < 2 });
  useEffect(() => {
    const node = rail.current;
    if (!node) return;
    const measure = () => setEdges({ start: node.scrollLeft < 2,
      end: node.scrollLeft + node.clientWidth >= node.scrollWidth - 2 });
    measure();
    node.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(node);
    return () => { node.removeEventListener('scroll', measure); window.removeEventListener('resize', measure); observer?.disconnect(); };
  }, [picks.map(p => p.slug).join(':')]);
  function move(direction: number) {
    const node = rail.current;
    if (!node) return;
    const first = node.children[0], second = node.children[1];
    if (!first || !second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    node.scrollBy({ left: direction * step,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  if (!picks.length) return null;
  return <section className="fx-picks-home fx-discovery-section" aria-labelledby="flixie-picks-heading">
    <div className="fx-discovery-heading">
      <h2 id="flixie-picks-heading">Flixie Picks</h2>
      <a href={picksPath}>See more <ArrowRight size={17} aria-hidden="true" /></a>
    </div>
    {picks.length > 1 && <div className="fx-picks-carousel-controls" aria-label="Browse Flixie Picks">
      <button type="button" className="fx-icon-button" aria-label="Previous Flixie Picks" disabled={edges.start} onClick={() => move(-1)}><ArrowLeft size={20}/></button>
      <button type="button" className="fx-icon-button" aria-label="Next Flixie Picks" disabled={edges.end} onClick={() => move(1)}><ArrowRight size={20}/></button>
    </div>}
    <div className="fx-picks-carousel" ref={rail} role="region" aria-label="Latest Flixie Picks" tabIndex={0}
      onKeyDown={event => { if (event.target === event.currentTarget && ['ArrowLeft','ArrowRight'].includes(event.key)) {event.preventDefault();move(event.key === 'ArrowRight' ? 1 : -1);} }}>
      {picks.map((pick) => <GuidePreview key={pick.slug} pick={pick}/>)}
    </div>
  </section>;
}

function WatchChallenge({challenge}: Pick<FlixiePick, 'challenge'>) {
  if (!challenge || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(challenge.id)
      || !(Date.parse(challenge.challengeEndsAt) > Date.now()) || !challenge.joinDescription) return null;
  return <aside className="fx-pick-challenge" aria-label="Watch challenge">
    {challenge.rewardPipKey === 'redCarpet2026' &&
      <img src="/pip-red-carpet-2026.png" width="100" height="100" alt="" loading="lazy" />}
    <div>
      <h2>Watch challenge</h2>
      <p>{challenge.joinDescription}</p>
      <div className="fx-pick-challenge-actions">
        <a className="fx-button fx-primary" href={`flixie:///flixie-lists/${challenge.id}`}>
          View challenge in Flixie <ArrowRight size={18} aria-hidden="true" />
        </a>
        <a className="fx-picks-film-link" href="/download">Get the app</a>
      </div>
    </div>
  </aside>;
}

export function PickArticle({ pick }: { pick: FlixiePick }) {
  const guide = releaseGuideFor(pick);
  if (guide) return (
    <ReleaseArticle key={pick.slug} pick={pick} guide={guide} Poster={Poster}>
      <WatchChallenge challenge={pick.challenge} />
      <PickClosing pick={pick} />
    </ReleaseArticle>
  );
  const moments = pick.slug === interstellarGuide;
  const cast = pick.slug === castGuide;
  const grid = cast || moments;
  const filmName = 'Interstellar';
  const highlight = moments ? pick.title.indexOf(filmName) : -1;
  const compactGrid = posterGrid(pick.films.length, 4);
  const wideGrid = posterGrid(pick.films.length, 8);
  const accent =
    pick.titleAccent && pick.title.endsWith(pick.titleAccent)
      ? pick.titleAccent
      : '';
  return (
    <article className={moments ? "fx-pick-article fx-moments" : cast ? "fx-pick-article fx-cast-guide" : "fx-pick-article"}>
      <a href={picksPath} className="fx-picks-back">
        <ArrowLeft size={18} aria-hidden="true" />
        Flixie Picks
      </a>
      <header className="fx-pick-header">
        <h1>
          {highlight >= 0 ? <>
            {pick.title.slice(0, highlight)}<em>{filmName}</em>{pick.title.slice(highlight + filmName.length)}
          </> : accent ? (
            <>
              {pick.title.slice(0, -accent.length)}
              <span>{accent}</span>
            </>
          ) : (
            pick.title
          )}
        </h1>
        {!moments && <p className="fx-pick-deck">{pick.deck}</p>}
        <p className="fx-pick-byline">
          By <strong>{pick.byline}</strong>
        </p>
        <Metadata pick={pick} />
      </header>
      {grid && <div className="fx-moments-lead">
        {moments && pick.intro.map((text,i) => <p key={i}>{text} {i === pick.intro.length-1 && 'Tap a poster to see why they go together.'}</p>)}
        <h2 id="moments" tabIndex={-1}>{cast ? 'Pick an actor' : 'Your next recommended watch'}</h2>
        <nav className="fx-moments-grid" aria-label="Film recommendations">
          {pick.films.map(film => <a key={film.id} href={`#pick-film-${film.id}`}>
            <Poster film={film} eager/>
            {cast ? <><strong>{film.cue.split(' as ')[0]}</strong><span>{film.title}</span></> :
              <><strong>{film.title}</strong><span>{film.cue}</span></>}
          </a>)}
        </nav>
      </div>}
      {!grid && pick.films.length > 0 && (
        <div
          className="fx-pick-ribbon"
          aria-label="Titles in this pick"
          style={{
            '--pick-tracks': compactGrid.columns * 2,
            '--pick-tracks-wide': wideGrid.columns * 2,
          } as CSSProperties}
        >
          {pick.films.map((film, index) => (
            <a
              key={film.id}
              href={pickMediaPath(film)}
              aria-label={`View ${film.title}`}
              style={{
                '--pick-row': compactGrid.positions[index].row,
                '--pick-column': compactGrid.positions[index].column,
                '--pick-row-wide': wideGrid.positions[index].row,
                '--pick-column-wide': wideGrid.positions[index].column,
              } as CSSProperties}
            >
              <Poster film={film} eager />
            </a>
          ))}
        </div>
      )}
      <PickCollectionEntry pick={pick} compact={moments}/>
      {pick.poll && <a className="fx-poll-link" href="#reader-poll"><ChartNoAxesColumn size={18} aria-hidden="true"/>{moments ? 'Vote for your favourite scene' : pick.slug === doomsdayGuide ? 'Vote for your rewatch' : 'Reader poll'}<ArrowRight size={16} aria-hidden="true"/></a>}
      <div className="fx-pick-reading" id="pick-save-start">
        {!moments && <div className="fx-pick-intro">
          {pick.intro.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>}
        <WatchChallenge challenge={pick.challenge} />
        {!grid && pick.films.length > 0 && (
          <details className="fx-pick-jump">
            <summary>
              Jump to a title
              <ChevronDown size={18} aria-hidden="true" />
            </summary>
            <nav aria-label="Titles in this pick">
              {pick.films.map((film) => (
                <a
                  key={film.id}
                  href={`#pick-film-${film.id}`}
                  onClick={(event) =>
                    event.currentTarget
                      .closest('details')
                      ?.removeAttribute('open')
                  }
                >
                  {film.title}
                </a>
              ))}
            </nav>
          </details>
        )}
        <div className="fx-pick-films">
          {pick.films.map((film) => (
            <section
              className="fx-pick-film"
              id={`pick-film-${film.id}`}
              tabIndex={grid ? -1 : undefined}
              key={film.id}
              aria-labelledby={`pick-${film.id}-title`}
            >
              <div className="fx-pick-film-heading">
                <a
                  className="fx-pick-poster-link"
                  href={pickMediaPath(film)}
                  aria-label={`View ${film.title}`}
                >
                  <Poster film={film} />
                </a>
                <div>
                  {grid && <p className="fx-moment-label">{film.cue}</p>}
                  <h2 id={`pick-${film.id}-title`}>
                    <a href={pickMediaPath(film)}>{film.title}</a>
                  </h2>
                  <div className="fx-pick-film-meta">
                    {film.year && <span>{film.year}</span>}
                    {typeof film.founderRating === 'number' && Number.isInteger(film.founderRating) && film.founderRating >= 1 && film.founderRating <= 10 && (
                      <span className="fx-pick-founder-rating">
                        <Star size={14} aria-hidden="true" fill="currentColor" />
                        Flixie Founder <strong>{film.founderRating}/10</strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="fx-pick-film-copy">
                {film.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {!grid && <p className="fx-pick-cue" hidden={!film.cue}>
                  <strong>
                    {pick.cueLabel ??
                      (pick.slug ===
                      'films-that-hit-differently-the-second-time'
                        ? 'On the rewatch'
                        : 'Worth noticing')}
                    :
                  </strong>{' '}
                  {film.cue}
                </p>}
                <PickFilmActions
                  film={film}
                  returnTo={publishedPickHref(pick) + `#pick-film-${film.id}`}
                />
                <a className="fx-picks-film-link" href={pickMediaPath(film)}>
                  View {film.title}
                  <ArrowRight size={17} aria-hidden="true" />
                </a>
                {grid && <a className="fx-picks-film-link" href="#moments">All {pick.films.length} films</a>}
              </div>
            </section>
          ))}
        </div>
        {pick.poll && <ReaderPoll key={pick.slug} pick={pick} poll={pick.poll}/>}
        <PickClosing pick={pick} />
      </div>
    </article>
  );
}

function PickClosing({ pick }: { pick: FlixiePick }) {
  const subject = pickSubject(pick);
  const moments = pick.slug === interstellarGuide;
  return (
    <>
        <section className="fx-pick-close">
          <h2>{pick.closingTitle}</h2>
          <p>{pick.closing}</p>
          {moments && <PickCollectionEntry pick={pick} compact/>}
          {subject?.name && (
            <a className="fx-picks-film-link" href={subject.path}>
              <ArrowLeft size={17} aria-hidden="true"/>Back to {subject.name}
            </a>
          )}
          <GuideNavigation path={pickPath(pick)} />
          <a href={picksPath} className="fx-picks-film-link">
            All Flixie Picks
            <ArrowRight size={17} aria-hidden="true" />
          </a>
        </section>
        <details className="fx-pick-sources">
          <summary>Title details &amp; artwork</summary>
          <p>
            Film and TV details come from Flixie’s catalogue. Reference links
            and editorial observations are supplied by Flixie.
          </p>
          <ol>
            {pick.films
              .filter((film) => film.source?.startsWith('https://'))
              .map((film) => (
                <li key={film.id}>
                  <a href={film.source} target="_blank" rel="noreferrer">
                    {film.title}
                  </a>
                  {film.yearSource && (
                    <>
                      {' '}
                      ·{' '}
                      <a
                        href={film.yearSource}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Production-year reference
                      </a>
                    </>
                  )}
                </li>
              ))}
          </ol>
          {pick.films
            .filter((film) => film.yearNote)
            .map((film) => (
              <p key={film.id}>{film.yearNote}</p>
            ))}
          <p>
            Posters are promotional artwork shown in their original portrait
            proportions.
          </p>
        </details>
    </>
  );
}

function PicksAnalytics({ page }: { page: PageId }) {
  const session = useContext(SessionContext);
  return <WebsiteAnalyticsChoice page={page}
    authenticated={!session || session.loading ? 'pending' : Boolean(session.user || session.identity)} />;
}

export default function PicksPage({
  pick: initial,
  reader = false,
}: {
  pick?: FlixiePick;
  reader?: boolean;
}) {
  const [slug, setSlug] = useState(initial?.slug);
  const [indexPage, setIndexPage] = useState(1);
  useEffect(() => {
    if (!reader) return;
    const candidate = window.location.pathname.split('/')[2] || new URLSearchParams(window.location.search).get('post');
    setSlug(candidate && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(candidate) && candidate.length <= 120 ? candidate : undefined);
  }, [reader]);
  const article = Boolean(initial) || reader;
  const result = usePublishedPicks({slug, initial, page: indexPage, reader: article});
  const pick = article ? result.items[0] : undefined;
  const path = pick ? publishedPickHref(pick) : picksPath;
  const page: PageId = initial
    ? `pick-${initial.slug}`
    : reader
      ? 'pickReader'
      : 'picks';
  useEffect(() => {
    if (pick) {
      document.title = pickDocumentTitle(pick);
    }
  }, [pick]);
  return (
    <div className="flixie-web">
      <a className="fx-skip" href="#picks-main">
        Skip to content
      </a>
      <PickActionsProvider slug={pick?.slug} onRated={result.retry}>
      <PublicBrowseHeader returnTo={path} fullPageNavigation />
      <main id="picks-main" className={pick?.slug === interstellarGuide ? "fx-picks-main fx-moments-main" : "fx-picks-main"}>
        {result.error && (
          <p className="fx-pick-action-error" role="alert">
            {result.error}{' '}
            <button className="fx-button" onClick={result.retry}>
              Try again
            </button>
          </p>
        )}
        {article ? (
          pick ? (
            <PickArticle pick={pick} />
          ) : result.loading ? (
            <section>
              <h1>Flixie Picks</h1>
              <p role="status">Loading post…</p>
            </section>
          ) : (
            <section>
              <h1>Post unavailable</h1>
              <p>
                This post may have been archived or the link may have changed.
              </p>
              <a href="/picks">All Flixie Picks</a>
            </section>
          )
        ) : (
          <>
            <h1>Flixie Picks</h1>
            <p className="fx-picks-intro">
              What’s coming to UK cinemas, films worth a second watch and double bills to save for later.
            </p>
            <div className="fx-picks-index">
              {result.items.map((item) => (
                <PickCard key={item.slug} pick={item} eager />
              ))}
            </div>
            {result.loading && <p role="status">Refreshing posts…</p>}
            {!result.items.length && !result.loading && !result.error && (
              <p>Our next Picks are on their way.</p>
            )}
            <nav aria-label="Post pages" className="fx-pick-pagination">
              <button
                className="fx-button"
                disabled={indexPage === 1}
                onClick={() => setIndexPage((value) => value - 1)}
              >
                Previous
              </button>
              <button className="fx-button" onClick={result.retry}>
                Refresh posts
              </button>
              <button
                className="fx-button"
                disabled={!result.hasMore}
                onClick={() => setIndexPage((value) => value + 1)}
              >
                Next
              </button>
            </nav>
          </>
        )}
      </main>
      <Footer year={new Date().getFullYear()} compact />
      <PicksAnalytics page={page} />
      </PickActionsProvider>
    </div>
  );
}
