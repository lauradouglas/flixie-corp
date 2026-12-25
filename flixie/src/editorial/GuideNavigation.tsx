import { ArrowRight } from 'lucide-react';
import { guideLinks } from './guideLinks';

export function GuideNavigation({ path }: { path: string }) {
  const links = guideLinks.filter(link => link.from.includes(path));
  if (!links.length) return null;
  return (
    <nav className="fx-guide-navigation" aria-label="Related Flixie guides">
      {links.map(({ href, label }) => (
        <a key={href} className="fx-text-button" href={href}>
          {label}<ArrowRight size={17} aria-hidden="true" />
        </a>
      ))}
    </nav>
  );
}
