import {
  flixiePicks,
  interstellarGuide,
  interstellarPath,
  pickCoverFilms,
  pickPosterPath,
  pickMediaPath,
  pickPath,
  type FlixiePick,
} from './flixiePicks';

const december = '/picks/december-2026-uk-cinema-picks';
const features: Record<string, string[]> = {
  [interstellarGuide]: [interstellarPath],
  'january-2027-movie-release-dates-uk-us': [
    december,
    '/picks/2027-movie-release-dates-uk-us',
    '/picks/films-to-start-the-new-year-right',
  ],
  'what-to-watch-before-avengers-doomsday': [december, '/movies/1003596'],
};

// Include only published destinations. Keep the small navigation list available
// on client-side title changes without shipping full articles. Only the mobile feature needs four cover paths.
export function guideLinksFor(posts: readonly FlixiePick[]) {
  return posts
    .filter((post) => Object.hasOwn(features, post.slug))
    .map((post) => ({
      href: pickPath(post),
      label: post.title,
      ...(post.slug === interstellarGuide && {
        feature: { path: interstellarPath, covers: pickCoverFilms(post).map(pickPosterPath).filter(Boolean) },
      }),
      from: [...features[post.slug], ...post.films.map(pickMediaPath)],
    }));
}

declare const __GUIDE_LINKS__: ReturnType<typeof guideLinksFor>;
export const guideLinks = typeof __GUIDE_LINKS__ === 'undefined' ? guideLinksFor(flixiePicks) : __GUIDE_LINKS__;
