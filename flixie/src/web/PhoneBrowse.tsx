import {useFilmScores} from './filmScores';
import { useState, type ReactNode } from 'react';
import { BookmarkCheck, BookmarkPlus, ChevronRight, Search, Star } from 'lucide-react';
import { Link, Poster } from './components';
import { navigate, titlePath } from './routing';
import type { PageActions } from './pages';
import type { Film } from './models';

export function PhoneSearch({ query = '', scope = 'all' }: { query?: string; scope?: string }) {
  const [term, setTerm] = useState(query);
  return (
    <form
      role="search"
      method="get"
      action="/app/search"
      className="fxp-field"
      onSubmit={(event) => {
        event.preventDefault();
        navigate(
          '/app/search' +
            (term.trim()
              ? '?q=' + encodeURIComponent(term.trim()) + (scope === 'collection' || scope === 'company' ? '&scope=' + scope : '')
              : ''),
        );
      }}
    >
      <button type="submit" aria-label="Search">
        <Search size={20} />
      </button>
      <input
        type="search"
        name="q"
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        enterKeyHint="search"
        aria-label="Search films, shows or people"
        placeholder="Search films, shows or people"
      />
    </form>
  );
}
export function Score({ film }: { film: Film }) {
  return useFilmScores().visible(film) && film.score != null && film.score > 0 && film.score <= 10 ? (
    <span
      className="fxp-score"
      aria-label={`${film.scoreSource ?? ''} rating ${film.score.toFixed(1)} out of 10`}
    >
      <Star size={13} fill="currentColor" aria-hidden="true" />
      {film.score.toFixed(1)}
    </span>
  ) : null;
}
export function phoneDuration(time: Film['runtime']) {
  return time && time > 0
    ? [time >= 60 && Math.floor(time / 60) + 'h', time % 60 > 0 && (time % 60) + 'm']
        .filter(Boolean)
        .join(' ')
    : '';
}
export function PhoneMeta({ film }: { film: Film }) {
  const duration = phoneDuration(film.runtime);
  return (
    <div className="fxp-meta">
      <span>
        {[
          /^\d{4}/.exec(film.releaseDate)?.[0],
          film.kind === 'show' ? 'TV show' : film.genres[0] || 'Film',
          duration && duration + (film.kind === 'show' ? ' / ep' : ''),
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      <Score film={film} />
    </div>
  );
}
export function PhoneRail({
  films,
  heading,
  children,
  showAll = true,
}: {
  films: Film[];
  heading: string;
  children?: ReactNode;
  showAll?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!films.length) return null;
  return (
    <section className="fxp-section">
      <div className="fxp-line">
        <h2>{heading}</h2>
        {showAll && films.length > 3 && (
          <button onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
            {expanded ? 'Show less' : 'See all'} <ChevronRight size={16} />
          </button>
        )}
      </div>
      <div className="fxp-rail" data-expanded={expanded}>
        {films.map((film) => (
          <Link key={film.kind + film.id} to={titlePath(film.id, film.kind)}>
            <Poster film={film} />
            <strong>{film.title}</strong>
            <Score film={film} />
          </Link>
        ))}
      </div>
      {children}
    </section>
  );
}
export function SaveTitle({
  film,
  actions,
  iconOnly = false,
}: {
  film: Film;
  actions: PageActions;
  iconOnly?: boolean;
}) {
  const saved = actions.saved(film),
    Icon = saved ? BookmarkCheck : BookmarkPlus;
  return (
    <button
      type="button"
      className={iconOnly ? 'fxp-icon' : 'fx-button fx-primary'}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${film.title} from watchlist` : `Save ${film.title} to watchlist`}
      disabled={actions.busyIds.has(film.kind + ':' + film.id)}
      onClick={() => void actions.save(film, !saved)}
    >
      <Icon size={19} />
      {!iconOnly && (saved ? 'Saved' : 'Watchlist')}
    </button>
  );
}
export function PhoneFeature({
  films,
  actions,
  heading,
  reason,
  renderSlide,
}: {
  films: Film[];
  actions: PageActions;
  heading: string;
  reason?: (film: Film) => ReactNode;
  renderSlide?: (film: Film, index: number) => ReactNode;
}) {
  const [index, setIndex] = useState(0),
    [all, setAll] = useState(false);
  const slides = films.slice(0, 4),
    active = index < slides.length ? index : 0,
    film = slides[active];
  const [start, setStart] = useState<number>();
  if (!film) return null;
  const link = titlePath(film.id, film.kind);
  return (
    <section className="fxp-feature">
      <div className="fxp-line">
        <h2>{heading}</h2>
        {films.length > 1 && (
          <button aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Show less' : 'See all'}
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      {all ? (
        <div className="fxp-rail" data-expanded="true">
          {films.map((f) => (
            <Link key={f.kind + f.id} to={titlePath(f.id, f.kind)}>
              <Poster film={f} />
              <strong>{f.title}</strong>
              <Score film={f} />
            </Link>
          ))}
        </div>
      ) : (
        <>
          <article
            className={renderSlide ? 'fxp-slide' : 'fxp-hero'}
            onTouchStart={(e) => setStart(e.touches[0].clientX)}
            onTouchEnd={(e) => {
              const dx = e.changedTouches[0].clientX - (start ?? 0);
              if (start !== undefined && Math.abs(dx) > 55)
                setIndex((active + slides.length + (dx < 0 ? 1 : -1)) % slides.length);
              setStart(undefined);
            }}
          >
            {renderSlide ? renderSlide(film, active) : <>
            <Link to={link}>
              <Poster film={film} />
            </Link>
            <div>
              <h3>
                <Link to={link}>{film.title}</Link>
              </h3>
              <PhoneMeta film={film} />
              {reason ? reason(film) : film.overview && <p>{film.overview}</p>}
              <SaveTitle film={film} actions={actions} />
              <button className="fxp-more" onClick={() => actions.open({ type: 'options', film })}>
                Where to watch <ChevronRight size={16} />
              </button>
            </div>
            </>}
          </article>
          {slides.length > 1 && (
            <div className="fxp-dots">
              {slides.map((slide, i) => (
                <button
                  key={slide.kind + slide.id}
                  aria-label={'Feature ' + slide.title}
                  aria-pressed={i === active}
                  onClick={() => setIndex(i)}
                >
                  <span />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
