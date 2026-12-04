import { ukViewingGuide } from './editorial/ukViewing';
import type { Film } from './web/models';

/** Shared by prerendering and client navigation so hydration preserves search metadata. */
export function titleMetadata(title: Pick<Film, 'id' | 'kind' | 'title' | 'releaseDate'>) {
  const guide = ukViewingGuide(title);
  if (guide) return { title: guide.searchTitle, description: guide.description };
  const year = /^\d{4}(?:-|$)/.test(title.releaseDate) ? title.releaseDate.slice(0, 4) : '';
  const name = `${title.title}${year ? ` (${year})` : ''}`;
  if (title.kind === 'movie') return {
    title: `Where to Watch ${name} | Flixie`,
    description: `Check whether ${name} is in cinemas and see where to stream, rent or buy it in your country. Save it to your Flixie watchlist.`,
  };
  return {
    title: `${name}: Watchlist & Where to Watch | Flixie`,
    description: `Find where to watch ${name}, explore its cast and read public reviews. Save it to your Flixie watchlist.`,
  };
}
