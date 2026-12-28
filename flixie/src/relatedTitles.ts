import type { CatalogCard } from './catalogCards';

type Source = Pick<CatalogCard, 'id' | 'kind' | 'genres'>;

// Keep the curated space/Nolan recommendations in editorial order.
const features = [
  [157336, 62, 686, 286217, 49047, 17431, 1272, 419704, 329865],
  [157336, 27205, 577922, 1124, 77, 374720, 320, 11660, 872585, 155, 49026, 272],
];

// Closest instalments first. Only entries in the supplied catalogue can
// become links. Movie and TV IDs have separate namespaces.
const groups = {
  movie: [
    [841, 438631, 693134, 1170608], // Dune
    [24428, 99861, 299536, 299534, 1003596, 1003598], // Avengers
    [348, 679, 8077, 70981, 126889, 945961], // Alien
    [272, 155, 49026], [78, 335984], [238, 240], [19995, 76600],
    [120, 121, 122], // The Lord of the Rings
    [671, 672, 673, 674, 675, 767, 12444, 12445], // Harry Potter
    [1893, 1894, 1895, 11, 1891, 1892, 140607, 181808, 181812, 1417668], // Star Wars
    [70160, 101299, 131631, 131634, 1300968], // The Hunger Games
    [557, 558, 559], [1930, 102382], [315635, 429617, 634649, 969681],
    [324857, 569094, 911916], // Spider-Verse
    [1771, 100402, 271110, 822119], [1726, 10138, 68721],
    [10195, 76338, 284053, 616037], [118340, 283995, 447365], [284052, 453395],
    [150540, 1022789], [808, 421892], [411, 1147572],
    // Thematic pairs and short sequences within the current catalogue.
    [98, 652, 1368337, 37958], // Ancient epics
    [1381071, 1288438], [426063, 1421903, 1233413],
    [1272, 2103, 17431], // Isolation in space
    [324544, 9387, 76341], [354912, 508442],
    [530385, 493922], [545611, 453395, 569094],
    [940009, 78], [10494, 11324], [290098, 496243, 11423],
    [447332, 1058424, 755898], // Invasion and survival
    [771, 1078446, 562], // Christmas under siege
    [1437511, 155],
    [1423191, 1507696], [372058, 129], [632856, 10437, 508965, 645757],
  ],
  show: [
    [1396, 60059], [1399, 94997], [61889, 202555, 62126],
    [83867, 82856, 114461], [1433, 1434, 456],
    [76331, 90812, 62852], [250307, 1416, 1408],
    [15621, 2947, 1425], [13916, 114410, 95479],
    [95, 63174, 119051], [99966, 208825, 1402],
    [63247, 42009, 95396], [76669, 291507, 119051, 66732],
  ],
};

// Film to series links also work in the other direction.
const companions: [number, number][] = [
  [1311031, 85937], [1218925, 114410], [980431, 246], [16320, 1437],
  [13475, 85949], [414906, 194764], [11, 83867], [1892, 82856],
  [1437511, 71446], // Heists
  [1765072, 76331], [1765072, 62852], [1765072, 90812], // Corporate power
];

export function relatedTitles<T extends CatalogCard>(source: Source, catalog: T[]) {
  const connections = new Map<number, number>();
  for (const group of groups[source.kind]) {
    const index = group.indexOf(source.id);
    if (index < 0) continue;
    group.forEach((id, i) => connections.set(id, Math.min(connections.get(id) ?? Infinity, Math.abs(i - index))));
  }
  if (source.kind === 'movie') {
    for (const group of features) {
      if (!group.includes(source.id)) continue;
      for (const id of group) if (!connections.has(id)) connections.set(id, connections.size + 10);
    }
  }

  const genres = new Set(source.genres);
  const otherMedia = new Set(companions.flatMap(([movie, show]) => {
    if (source.kind === 'movie') return source.id === movie ? [show] : [];
    return source.id === show ? [movie] : [];
  }));
  // Prefer a close genre match over a long list that happens to overlap.
  // Break ties near this title instead of always linking to the first rows.
  const from = catalog.findIndex(t => t.kind === source.kind && t.id === source.id);
  return catalog.map((title, index) => {
    const sameKind = title.kind === source.kind;
    const editorial = sameKind ? connections.get(title.id) : otherMedia.has(title.id) ? 1 : undefined;
    const shared = title.genres.filter(genre => genres.has(genre)).length;
    const similarity = shared / Math.max(1, genres.size + title.genres.length - shared);
    const score = similarity + (sameKind ? 0.2 : 0) + (title.genres[0] === source.genres[0] ? 0.1 : 0);
    return {title, editorial: editorial ?? Number.MAX_SAFE_INTEGER, score, distance: Math.abs(index - from)};
  }).filter(({title}) => title.kind !== source.kind || title.id !== source.id)
    .sort((a, b) => a.editorial - b.editorial
      || b.score - a.score || a.distance - b.distance)
    .slice(0, 4).map(({title}) => title);
}
