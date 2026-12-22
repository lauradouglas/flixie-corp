import { catalogTitles, type CatalogTitle } from './catalog';

// The catalogue grid and recommendations need neither synopses nor taglines.
export type CatalogCard = Pick<CatalogTitle, 'id' | 'kind' | 'title' | 'posterPath' | 'releaseDate' | 'genres'>;
declare const __CATALOG_CARDS__: CatalogCard[];
export const cards: CatalogCard[] = typeof __CATALOG_CARDS__ === 'undefined' ? catalogTitles : __CATALOG_CARDS__;
