import { ArrowRight, BookOpen } from 'lucide-react';
import { guideLinks } from './guideLinks';

export function GuideNavigation({ path }: { path: string }) {
  const links = guideLinks.filter((link) => link.from.includes(path));
  if (!links.length) return null;
  return (
    <nav className="fx-guide-navigation" aria-label="Related Flixie guides">
      {links.map(({ href, label, feature }) => (
        <a
          key={href}
          className={feature?.path === path ? 'fx-text-button fx-guide-wide' : 'fx-text-button'}
          href={href}
        >
          {label}
          <ArrowRight size={17} aria-hidden="true" />
        </a>
      ))}
    </nav>
  );
}

export function FilmPickTeaser({ path }: { path: string }) {
  const guide = guideLinks.find((link) => link.feature?.path === path);
  if (!guide?.feature) return null;
  const covers = guide.feature.covers;
  return (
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
  );
}
