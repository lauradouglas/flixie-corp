import { ArrowRight, BookOpen } from 'lucide-react';
import { useGuideLinks } from './useGuideLinks';

type Props = { path: string; initial?: boolean };

export function GuideNavigation({ path, initial = false }: Props) {
  const links = useGuideLinks(path, initial);
  if (!links.length) return null;
  return (
    <nav className="fx-guide-navigation" aria-label="Related Flixie guides">
      {links.map(({ href, label }) => (
        <a
          key={href}
          className={path.startsWith('/movies/') ? 'fx-text-button fx-guide-wide' : 'fx-text-button'}
          href={href}
        >
          {label}
          <ArrowRight size={17} aria-hidden="true" />
        </a>
      ))}
    </nav>
  );
}

export function FilmPickTeaser({ path, initial = false }: Props) {
  const [guide, ...others] = useGuideLinks(path, initial);
  if (!guide) return null;
  const covers = guide.feature.covers;
  return (
    <nav className="fx-film-picks" aria-label="Flixie Picks">
      <a href={guide.href} className="fx-film-pick">
        <div>
          <span>
            <BookOpen size={17} aria-hidden="true" />
            Flixie Picks
          </span>
          <h2>{guide.label}</h2>
          <span>
            Find your next watch <ArrowRight size={17} aria-hidden="true" />
          </span>
        </div>
        {covers.length === 4 && (
          <div className="fx-film-pick-art" aria-hidden="true">
            {covers.map((src, i) => (
              <img key={i} width="100" height="150" src={src} alt="" loading="lazy" decoding="async" />
            ))}
          </div>
        )}
      </a>
      {others.map(({ href, label }) => (
        <a className="fx-text-button" key={href} href={href}>
          {label}<ArrowRight size={17} aria-hidden="true" />
        </a>
      ))}
    </nav>
  );
}
