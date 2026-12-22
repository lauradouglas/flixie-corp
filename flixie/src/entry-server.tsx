import { renderToString } from 'react-dom/server';
import App from './App';
import { loadView } from './views';
export { pages, isIndexable, site } from './site';
export { flixiePicks } from './editorial/flixiePicks';
import { catalogTitle, catalogTitles } from './catalog';
import { catalogPerson } from './peopleCatalog';
import { relatedTitles } from './relatedTitles';
export function snapshotForPage(page: PageId) {
  const title = catalogTitle(page);
  if (title) return { title, related: relatedTitles(title, catalogTitles).map(
    ({id, kind, title, posterPath, releaseDate, genres}) => ({id, kind, title, posterPath, releaseDate, genres})
  ) };
  const person = catalogPerson(page);
  return person ? {person} : undefined;
}
export { renderHead } from './seo';
import type { PageId } from './site';
export async function render(page: PageId, year: number) {
  const View = await loadView(page);
  return renderToString(<App page={page} year={year} View={View} />);
}
