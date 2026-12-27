import { useEffect, useState } from 'react';
import { makeConfig } from '../web/config';
import { guideLinks, linksForPath, titleLinksFromIndex, type GuideLink, type TitleCollection } from './guideLinks';

const pending = new Map<TitleCollection, Promise<GuideLink[]>>();

// Share in-flight requests within each ID space. The API controls HTTP freshness.
function publishedLinks(collection: TitleCollection) {
  const current = pending.get(collection);
  if (current) return current;
  const api = makeConfig(import.meta.env ?? {}, window.location.hostname).apiUrl;
  const request = fetch(api + '/picks/links/' + collection, { credentials: 'omit' })
    .then(async (response) => {
      if (!response.ok) throw Error('Picks unavailable');
      return titleLinksFromIndex(collection, await response.json());
    })
    .finally(() => pending.delete(collection));
  pending.set(collection, request);
  return request;
}

export function useGuideLinks(path: string, initial: boolean) {
  const [published, setPublished] = useState<{ collection: TitleCollection; links: GuideLink[] }>();
  const collection = /^\/shows\/[1-9]\d*$/.test(path) ? 'shows'
    : /^\/movies\/[1-9]\d*$/.test(path) ? 'movies' : undefined;
  useEffect(() => {
    // The transient public shell already carries the SEO snapshot.
    // Only the interactive title page should revalidate it.
    if (!collection || initial) return;
    let active = true;
    function refresh() {
      if (document.visibilityState !== 'visible') return;
      void publishedLinks(collection)
        .then((links) => { if (active) setPublished({ collection, links }); })
        .catch(() => { /* Keep the last public snapshot during outages. */ });
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [path, collection, initial]);
  return linksForPath(collection && published?.collection === collection ? published.links : guideLinks, path);
}
