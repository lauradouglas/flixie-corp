import type { Snapshot } from './catalogData';
import type { CatalogTitle } from './catalog';

// Only identifiers belong to the shared router. Each prerendered detail
// document already has the data for its own first React render.
declare const __CATALOG_IDS__: { movie: number[]; show: number[]; person: number[] };
declare const __HOME_EXAMPLES__: Pick<CatalogTitle, 'kind' | 'id' | 'title' | 'posterPath'>[];
export const initial: Snapshot = JSON.parse(document.getElementById('flixie-snapshot')?.textContent || '{}');
export const titleData = {titles: initial.title ? [initial.title] : [], updatedAt: ''};
export const personData = {people: initial.person ? [initial.person] : [], updatedAt: ''};
export const ids = __CATALOG_IDS__;
export const examples = __HOME_EXAMPLES__;
export async function loadSnapshot(page: string, signal: AbortSignal): Promise<Snapshot | undefined> {
  const response = await fetch('/snapshots/' + page + '.json', {signal});
  if (!response.ok) return;
  const data: Snapshot = await response.json();
  if (data.title && page === 'title-' + data.title.kind + '-' + data.title.id) return data;
  if (data.person && page === 'person-' + data.person.person.id) return data;
}
