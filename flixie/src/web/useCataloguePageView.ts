import { useEffect } from 'react';
import { pageFromPath } from '../site';
import { websiteAnalytics } from '../websiteAnalytics';
import { useSession } from './auth';

// Only detail pages supply a public catalogue name. Never infer it from the
// browser title, the URL, a search result or a member profile.
export function useCataloguePageView(path: string, name: string | undefined, loading: boolean) {
  const session = useSession();
  const authenticated = session.loading ? 'pending' : Boolean(session.user || session.identity);
  useEffect(() => {
    const current = () => window.location.pathname.replace(/\/$/, '') === path;
    if (!current()) return;
    const analytics = websiteAnalytics();
    const page = pageFromPath(path);
    if (name || !loading) {
      void analytics.start(page, path, authenticated, name);
      return;
    }

    // Consent may arrive while the data is loading. Hold that view until we
    // have a name, or keep just the ID if the visitor leaves first.
    void analytics.start(page, path, 'pending');
    const leave = () => { void analytics.start(page, path, authenticated); };
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      if (!current()) leave();
    };
  }, [path, name, loading, authenticated]);
}
