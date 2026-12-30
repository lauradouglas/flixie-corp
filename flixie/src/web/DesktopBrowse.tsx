import { useEffect, useState, useRef, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, MonitorPlay, Star } from 'lucide-react';
import { Link, Poster } from './components';
import { PhoneMeta, SaveTitle, Score } from './PhoneBrowse';
import { saveSignupHref } from './signupJourney';
import { titlePath } from './routing';
import type { Film } from './models';
import type { PageActions } from './pages';

export function SharedCredits({ compact = false }: { compact?: boolean }) {
  return (
    <Link className="fxp-prompt fxd-credits" to="/app/search?advanced=1">
      <div>
        <h2>Who worked together?</h2>
        {!compact && <p>Pick two people to see the films and shows they share.</p>}
        <strong>
          Choose people <ArrowRight size={16} />
        </strong>
      </div>
      <img src="/web/pip-director.png" alt="" />
    </Link>
  );
}

export function BrowseRow({
  film,
  actions,
  onOpen,
}: {
  film: Film;
  actions?: PageActions;
  onOpen?: () => void;
}) {
  return (
    <article className="fxp-row">
      <Link className="fxp-title" to={titlePath(film.id, film.kind)} onNavigate={onOpen}>
        <Poster film={film} />
        <div>
          <h3>{film.title}</h3>
          <PhoneMeta film={film} />
        </div>
      </Link>
      {actions ? (
        <SaveTitle film={film} actions={actions} iconOnly />
      ) : (
        <a className="fx-text-button" href={saveSignupHref(film, titlePath(film.id, film.kind))}>
          Save
        </a>
      )}
    </article>
  );
}

function Arrows({
  label,
  move,
  first = false,
  last = false,
}: {
  label: string;
  move: (step: number) => void;
  first?: boolean;
  last?: boolean;
}) {
  return (
    <div className="fxd-arrows">
      <button disabled={first} aria-label={'Previous ' + label} onClick={() => move(-1)}>
        <ChevronLeft size={18} />
      </button>
      <button disabled={last} aria-label={'Next ' + label} onClick={() => move(1)}>
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

// The same native scroller works with a trackpad, keyboard or the arrow controls.
export function PosterRail({
  heading,
  count,
  children,
  tools,
  id,
}: {
  heading: string;
  count: number;
  children: ReactNode;
  tools?: ReactNode;
  id?: string;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [edges, setEdges] = useState({ first: true, last: true });
  useEffect(() => {
    const el = rail.current;
    if (!el || expanded) return;
    function measure() {
      if (!el) return;
      const first = el.scrollLeft < 2,
        last = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      setEdges((prev) => (prev.first === first && prev.last === last ? prev : { first, last }));
    }
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(el);
    el.addEventListener('scroll', measure);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      el.removeEventListener('scroll', measure);
    };
  }, [count, expanded]);
  const more = expanded || !edges.first || !edges.last;
  if (!count) return null;
  function move(step: number) {
    const el = rail.current;
    if (el)
      el.scrollBy({
        left: step * el.clientWidth,
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
  }
  return (
    <section id={id} className="fxd-shelf">
      <div className="fxd-heading">
        <h2>{heading}</h2>
        {tools}
        {more && (
          <button className="fx-text-button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Show less' : 'See all'} <ChevronRight size={16} />
          </button>
        )}
        {more && !expanded && <Arrows {...edges} label={heading.toLowerCase() + ' titles'} move={move} />}
      </div>
      <div
        ref={rail}
        className="fxd-posters"
        role="group"
        aria-label={heading}
        tabIndex={more && !expanded ? 0 : undefined}
        data-expanded={expanded}
      >
        {children}
      </div>
    </section>
  );
}

export function CinemaRail({ films, tools }: { films: Film[]; tools?: ReactNode }) {
  return (
    <PosterRail id="public-cinema" heading="In cinemas" count={films.length} tools={tools}>
      {films.map((film) => (
        <Link to={titlePath(film.id, film.kind)} key={film.id}>
          <Poster film={film} />
          <strong>{film.title}</strong>
          <div className="fxp-meta">
            {film.genres[0] || film.releaseDate?.slice(0, 4)} <Score film={film} />
          </div>
        </Link>
      ))}
    </PosterRail>
  );
}

export function DesktopFeature({
  heading,
  films,
  actions,
  reason,
}: {
  heading: string;
  films: Film[];
  actions?: PageActions;
  reason?: (film: Film) => ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const slides = films.slice(0, actions ? 4 : 1);
  const current = index < slides.length ? index : 0;
  const film = slides[current];
  if (!film) return null;
  const href = titlePath(film.id, film.kind);
  return (
    <section className="fxd-feature" aria-label={heading}>
      <div className="fxd-heading">
        <h2>{heading}</h2>
        {slides.length > 1 && (
          <Arrows
            label="featured title"
            move={(step) => setIndex((current + step + slides.length) % slides.length)}
          />
        )}
      </div>
      <div className="fxd-feature-body">
        <Link to={href} aria-label={'View ' + film.title}>
          <Poster film={film} />
        </Link>
        <div>
          <div aria-live="polite">
            <h3>
              <Link to={href}>{film.title}</Link>
            </h3>
            <PhoneMeta film={film} />
            {film.overview && <p className="fxd-summary">{film.overview}</p>}
            {reason && (
              <div className="fxd-reason">
                <Star size={17} />
                <span>{reason(film)}</span>
              </div>
            )}
          </div>
          <div className="fx-button-row">
            {actions ? (
              <>
                <SaveTitle film={film} actions={actions} />
                <button className="fx-button" onClick={() => actions.open({ type: 'options', film })}>
                  <MonitorPlay size={18} /> Where to watch
                </button>
              </>
            ) : (
              <>
                <a className="fx-button fx-primary" href={saveSignupHref(film, href)}>
                  Watchlist
                </a>
                <Link className="fx-button" to={href}>
                  Where to watch
                </Link>
              </>
            )}
          </div>
          {slides.length > 1 && (
            <div className="fxd-dots">
              {slides.map((item, n) => (
                <button
                  key={item.kind + item.id}
                  aria-pressed={n === current}
                  aria-label={'Show ' + item.title}
                  onClick={() => setIndex(n)}
                >
                  <span />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
