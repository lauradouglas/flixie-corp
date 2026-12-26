import { useEffect, useState } from 'react';
import { makeConfig } from '../web/config';
import { guideLinks, linksForPath, movieLinksFromIndex, type GuideLink } from './guideLinks';

let pending: Promise<GuideLink[]> | undefined;

// The mobile card and desktop navigation share the same anonymous read.
// Respect the API's short HTTP cache across subsequent movie visits.
function publishedMovieLinks() {
  if (pending) return pending;
  const api = makeConfig(import.meta.env ?? {}, window.location.hostname).apiUrl;
  pending = fetch(api + '/picks/links/movies', { credentials: 'omit' })
    .then(async (response) => {
      if (!response.ok) throw Error('Picks unavailable');
      return movieLinksFromIndex(await response.json());
    })
    .finally(() => { pending = undefined; });
  return pending;
}

export function useGuideLinks(path: string, initial: boolean) {
  const [published, setPublished] = useState<GuideLink[]>();
  const movie = /^\/movies\/[1-9]\d*$/.test(path);
  useEffect(() => {
    // The transient public shell already carries the SEO snapshot.
    // Only the interactive title page should revalidate it.
    if (!movie || initial) return;
    let active = true;
    function refresh() {
      if (document.visibilityState === 'hidden') return;
      void publishedMovieLinks()
        .then((links) => { if (active) setPublished(links); })
        .catch(() => { /* Keep the last public snapshot during outages. */ });
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [path, movie, initial]);
  return linksForPath(movie && published ? published : guideLinks, path);
}
