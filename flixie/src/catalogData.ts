// The prerenderer, development server and source tests can read the entire
// catalogue. Vite substitutes catalogData.browser.ts in the client build.
import titles from './catalog/titles.json';
import people from './catalog/people.json';
import type { CatalogTitle } from './catalog';
import type { PersonSnapshot } from './peopleCatalog';

export interface Snapshot {
  title?: CatalogTitle;
  related?: import('./catalogCards').CatalogCard[];
  person?: PersonSnapshot;
}
export const initial: Snapshot = {};
export const titleData = titles;
export const personData = people;
export async function loadSnapshot(_page: string, _signal: AbortSignal): Promise<Snapshot | undefined> {
  return undefined;
}
export const ids = {
  movie: titles.titles.filter(t => t.kind === 'movie').map(t => t.id),
  show: titles.titles.filter(t => t.kind === 'show').map(t => t.id),
  person: people.people.map(p => p.person.id),
};
export const examples = (titles.titles as CatalogTitle[])
  .filter(t => t.title === 'The Odyssey' || t.title === 'Arrival').slice(0, 2)
  .map(({id, kind, title, posterPath}) => ({id, kind, title, posterPath}));
