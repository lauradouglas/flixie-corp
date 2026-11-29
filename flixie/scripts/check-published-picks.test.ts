import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPublishedPicks } from '../src/editorial/publishedPicks';
import {
  flixiePicks,
  pickMediaPath,
  pickPosterPath,
  pickPosterUrl,
} from '../src/editorial/flixiePicks';

test('public catalog reads published API pages without credentials and reads newly created slugs', async () => {
  const post = { ...flixiePicks[0], slug: 'new-from-admin' };
  const calls: string[] = [];
  const transport: typeof fetch = async (input, init) => {
    calls.push(String(input));
    assert.equal(init?.credentials, 'omit');
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.headers, undefined);
    return new Response(
      JSON.stringify(
        String(input).includes('/picks?')
          ? { items: [post], hasMore: true }
          : post
      ),
      { headers: { 'Content-Type': 'application/json' } }
    );
  };
  const options = { base: 'http://127.0.0.1:3000', transport };
  assert.equal(
    (await loadPublishedPicks({ ...options, page: 2 })).hasMore,
    true
  );
  assert.equal(
    (await loadPublishedPicks({ ...options, slug: post.slug })).items[0].slug,
    post.slug
  );
  assert.equal(calls[0], 'http://127.0.0.1:3000/picks?page=2');
  assert.equal(calls[1], 'http://127.0.0.1:3000/picks/new-from-admin');
});
test('a withdrawn post stays unavailable; a transport error is recoverable', async () => {
  const options = { base: 'http://127.0.0.1:3000', slug: flixiePicks[0].slug };
  assert.deepEqual(
    (
      await loadPublishedPicks({
        ...options,
        transport: async () => new Response('{}', { status: 404 }),
      })
    ).items,
    []
  );
  await assert.rejects(
    loadPublishedPicks({
      ...options,
      transport: async () => new Response('{}', { status: 503 }),
    }),
    /Couldn’t load/
  );
});
test('same-number movie and show references link to their own media; API posters retain portrait art', () => {
  assert.equal(
    pickPosterUrl(flixiePicks[0].films[0], 'http://127.0.0.1:5196'),
    'http://127.0.0.1:5196/picks/posters/arrival.jpg'
  );
  const movie = flixiePicks[0].films[0],
    show = {
      ...movie,
      mediaId: movie.movieId,
      mediaKind: 'show' as const,
      poster: '',
      posterPath: '/tv.jpg',
    };
  assert.equal(pickMediaPath(movie), '/movies/329865');
  assert.equal(pickMediaPath(show), '/shows/329865');
  assert.equal(pickPosterPath(show), 'https://image.tmdb.org/t/p/w500/tv.jpg');
});


test('hosting serves poster files before the new-post reader fallback', () => {
  const config = JSON.parse(readFileSync(new URL('../public/staticwebapp.config.json', import.meta.url), 'utf8')) as {routes: Array<{route: string; rewrite?: string; headers?: Record<string, string>}>};
  const firstMatch = (path: string) => config.routes.find(rule => rule.route.endsWith('*') ? path.startsWith(rule.route.slice(0, -1)) : path === rule.route);
  for (const film of flixiePicks[0].films) {
    const rule = firstMatch('/picks/posters/' + film.poster);
    assert.equal(rule?.route, '/picks/posters/*');
    assert.equal(rule?.rewrite, undefined, 'Poster artwork must stay an image response');
  }
  assert.equal(firstMatch('/picks/brand-new-post')?.rewrite, '/picks-reader.html');
  assert.equal(firstMatch('/picks/brand-new-post')?.headers?.['X-Robots-Tag'], 'noindex');
});
