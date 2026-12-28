import { renderToString } from 'react-dom/server';
import App from './App';
import { loadView } from './views';
import type { PageId } from './site';
import { flixiePicks, pickCoverFilms, pickMediaKind, type FlixiePick } from './editorial/flixiePicks';
import { catalogTitle, catalogTitles } from './catalog';
import { catalogPerson, publishedFilmCredits } from './peopleCatalog';
import { relatedTitles } from './relatedTitles';

export { pages, isIndexable, site } from './site';
export { flixiePicks };
export { renderHead } from './seo';

// Match the cards in the initial HTML without sending the article archive
// to every visitor. Only an article page needs its full text and film list.
export function picksForPage(page: PageId): readonly FlixiePick[] {
  if (page.startsWith('pick-')) return flixiePicks.filter(pick => 'pick-' + pick.slug === page);
  if (page !== 'picks' && page !== 'home' && page !== 'webApp') return [];
  const items = page === 'picks' ? flixiePicks : flixiePicks.slice(0, 5);
  return items.map(({poll: _poll, ...pick}) => ({
    ...pick, intro: [], closing: '', closingTitle: '',
    mediaCount: pick.mediaCount ?? pick.films.length,
    hasShows: pick.hasShows || pick.films.some(film => pickMediaKind(film) === 'show'),
    films: pickCoverFilms(pick).map(film => ({
      ...film, paragraphs: [], cue: '', source: '',
    })),
  }));
}

export function snapshotForPage(page: PageId) {
  const title = catalogTitle(page);
  if (title) return { title: {...title, linkedCredits: publishedFilmCredits(title)}, related: relatedTitles(title, catalogTitles).map(
    ({id, kind, title, posterPath, releaseDate, genres}) => ({id, kind, title, posterPath, releaseDate, genres})
  ) };
  const person = catalogPerson(page);
  return person ? {person} : undefined;
}

export async function render(page: PageId, year: number) {
  const View = await loadView(page);
  return renderToString(<App page={page} year={year} View={View} />);
}
