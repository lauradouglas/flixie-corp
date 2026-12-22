import { useEffect, useState } from 'react';
import { loadSnapshot, type Snapshot } from '../catalogData';
import { pageFromPath } from '../site';
import { catalogTitle } from '../catalog';
import { catalogPerson } from '../peopleCatalog';

// Direct visits already have their snapshot in the document. On in-app
// navigation avoid downloading a second filmography when the API responds
// promptly. A slow or failed request can still use the matching public page.
export function useCatalogSnapshot(path: string, needed: boolean) {
  const page = pageFromPath(path);
  const [saved, setSaved] = useState<{page: string; data: Snapshot}>();
  useEffect(() => {
    if (!page.startsWith('title-') && !page.startsWith('person-')) return;
    if (!needed || catalogTitle(page) || catalogPerson(page)) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      void loadSnapshot(page, controller.signal).then(data => {
        if (!controller.signal.aborted && data) setSaved({page, data});
      }).catch(() => { /* Live reads have independent retry controls. */ });
    }, 500);
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [page, needed]);
  return saved?.page === page ? saved.data : undefined;
}
