import { useEffect, useState } from 'react';
import { makeConfig } from '../web/config';
import { flixiePicks, type FlixiePick } from './flixiePicks';

export async function loadPublishedPicks({
  slug,
  page = 1,
  signal,
  base,
  transport = fetch,
}: {
  slug?: string;
  page?: number;
  signal?: AbortSignal;
  base?: string;
  transport?: typeof fetch;
} = {}) {
  const api =
    base ?? makeConfig(import.meta.env ?? {}, window.location.hostname).apiUrl;
  // The list route returns cover summaries. Only an article needs the slug route.
  const response = await transport(
    api + (slug ? `/picks/${encodeURIComponent(slug)}` : `/picks?page=${page}`),
    { signal, credentials: 'omit', cache: 'default' }
  );
  if (response.status === 404 && slug)
    return { items: [] as FlixiePick[], hasMore: false };
  if (!response.ok)
    throw Error('Couldn’t load Flixie Picks. Please try again.');
  const raw = await response.json();
  const items = (slug ? [raw] : raw.items) as FlixiePick[];
  if (
    !Array.isArray(items) ||
    items.some(
      (post) =>
        !post ||
        !Array.isArray(post.films) ||
        typeof post.title !== 'string' ||
        !/^\w+(?:-\w+)*$/.test(post.slug)
    )
  )
    throw Error('This post couldn’t be read. Please try again.');
  return { items, hasMore: !slug && raw.hasMore === true };
}
export function usePublishedPicks(
  slug?: string,
  initial?: FlixiePick,
  page = 1,
  reader = false
) {
  const [state, setState] = useState(() => ({
    items: initial ? [initial] : reader ? [] : [...flixiePicks],
    hasMore: false,
    loading: reader && !initial,
    error: '',
  }));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (reader && !slug) return;
    const abort = new AbortController();
    setState((old) => ({ ...old, loading: true, error: '' }));
    void loadPublishedPicks({ slug, page, signal: abort.signal })
      .then((value) => {
        if (!abort.signal.aborted)
          setState({ ...value, loading: false, error: '' });
      })
      .catch((error) => {
        if (!abort.signal.aborted)
          setState((old) => ({
            ...old,
            loading: false,
            error: (error as Error).message,
          }));
      });
    return () => abort.abort();
  }, [slug, page, attempt, reader]);
  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
