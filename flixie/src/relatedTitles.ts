import type { CatalogCard } from './catalogCards';

// Editorial connections supplement genre overlap; only published pages qualify.
const groups = [
  [438631, 693134, 1170608, 841], // Dune trilogy and the 1984 adaptation
  [24428, 99861, 299536, 299534, 1003596, 1003598],
  [157336, 62, 686, 286217, 49047, 17431, 1272, 419704, 329865],
  [157336, 27205, 577922, 1124, 77, 374720, 320, 11660, 872585, 155, 49026, 272],
];
export function relatedTitles<T extends CatalogCard>(source: Pick<CatalogCard, 'id' | 'kind' | 'genres'>, catalog: T[]) {
  const connections = new Map<number, number>();
  if (source.kind === 'movie') {
    for (const group of groups) {
      if (!group.includes(source.id)) continue;
      for (const id of group) if (!connections.has(id)) connections.set(id, connections.size);
    }
  }
  const genres = new Set(source.genres);
  return catalog.filter(title => title.id !== source.id || title.kind !== source.kind)
    .map((title, order) => {
      const editorial = title.kind === 'movie' ? connections.get(title.id) ?? -1 : -1;
      const overlap = title.genres.reduce((count, genre) => count + Number(genres.has(genre)), 0);
      return { title, order, editorial, overlap };
    })
    .sort((a, b) => (a.editorial < 0 ? 1 : 0) - (b.editorial < 0 ? 1 : 0)
      || (a.editorial >= 0 && b.editorial >= 0 ? a.editorial - b.editorial : 0)
      || b.overlap - a.overlap || a.order - b.order)
    .slice(0, 4).map(({ title }) => title);
}
