import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, type FlixieApi } from '../src/web/api';
import { film, type Account } from '../src/web/models';
import { inboxItem } from '../src/web/social';
import { parseFiles, readExports } from '../src/web/importFiles';
import { transfer, importBody, type Preview } from '../src/web/libraryTransfer';
import { acceptedSuggestions, serviceMatch, watchlistFriends } from '../src/web/watchlistMatches';
import { providerOffers } from '../src/web/watchProviders';
import { defaultWatchlistFilters } from '../src/web/watchlistSelection';

const owner = { id: 'fictional-viewer', externalId: 'fictional-uid' } as Account;
const signal = new AbortController().signal;
const noop = () => {};
const csv = {
  name: 'ratings.csv',
  csv: '\uFEFFDate,Name,Year,Letterboxd URI,Rating\r\n2025-05-04,"Alien, the film",1979,https://boxd.it/abc,4.5',
};
test('library preview combines files by identity, preserves half stars and keeps TV distinct', () => {
  const result = parseFiles([
    csv,
    { ...csv, csv: csv.csv.replace('4.5', '3') },
    {
      name: 'watchlist.csv',
      csv: 'Date,Name,Year,Letterboxd URI\n2026-02-04,"Alien, the film",1979,https://boxd.it/abc/',
    },
    {
      name: 'ratings.csv',
      csv: 'Const,Title,Title Type,Year,Your Rating,Date Rated\ntt123456,Severance,tvSeries,2022,8,2024-02-31\ntt123457,Pilot,tvEpisode,2022,5,2024-02-28',
    },
  ]);
  assert.equal(result.rows.length, 2);
  assert.equal(result.conflicts, 1);
  assert.equal(result.skipped, 1);
  const [a, b] = result.rows;
  assert.equal(a.title, 'Alien, the film');
  assert.equal(a.rating, 9);
  assert.equal(a.ratingDate, '2025-05-04');
  assert.equal(a.watchlist, true);
  assert.equal(b.rating, 8);
  assert.equal(b.ratingDate, undefined);
  assert.equal(b.mediaType, 'show');
  assert.throws(() => importBody(a, true, true, true));
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        importBody({ ...a, match: { id: 348, mediaType: 'movie', title: 'Alien' } }, true, false, true),
      ),
    ),
    { id: 348, mediaType: 'movie', watchlist: true },
  );
});
test('reads just the supported Letterboxd files from a deflated export and rejects corrupt input', async () => {
  const zip = Buffer.from(
    'UEsDBBQAAAAIAPSSnl1q9g0YUAAAAFIAAAALAAAAcmF0aW5ncy5jc3ZzSSxJ1fFLzE3ViUxNLNLxSS0pSS1Kyq9IUQgN8tQJSizJzEvnMjIwMtU1ACITHceczNQ8HUNLc0udjJKSgmIrfX2Qar3MEv3EpGQdEz1TAFBLAwQUAAAACAD0kp5d0cEG0gkAAAAHAAAACwAAAHJldmlld3MuY3N2KyjKLEssSQUAUEsDBBQAAAAIAPSSnl3i1ogNCAAAAAYAAAATAAAAbGlzdHMvd2F0Y2hsaXN0LmNzdstMz8svSgUAUEsBAhQDFAAAAAgA9JKeXWr2DRhQAAAAUgAAAAsAAAAAAAAAAAAAAIABAAAAAHJhdGluZ3MuY3N2UEsBAhQDFAAAAAgA9JKeXdHBBtIJAAAABwAAAAsAAAAAAAAAAAAAAIABeQAAAHJldmlld3MuY3N2UEsBAhQDFAAAAAgA9JKeXeLWiA0IAAAABgAAABMAAAAAAAAAAAAAAIABqwAAAGxpc3RzL3dhdGNobGlzdC5jc3ZQSwUGAAAAAAMAAwCzAAAA5AAAAAAA',
    'base64',
  );
  const { rows } = await readExports([new File([zip], 'export.zip')]);
  assert.deepEqual(
    rows.map((r) => [r.title, r.rating]),
    [['Alien', 9]],
  );
  await assert.rejects(readExports([new File([zip.slice(0, -12)], 'broken.zip')]));
  assert.throws(() => parseFiles([{ ...csv, csv: csv.csv + ',"' }]));
  assert.throws(() =>
    parseFiles([{ name: 'reviews.csv', csv: 'Name,Letterboxd URI,Rating,Review\nAlien,x,4,private' }]),
  );
});
test('matching sends only title metadata and falls back for older servers. Commit preserves previous entries', async () => {
  const rows: Preview[] = [
    { title: 'Alien', mediaType: 'movie', rating: 9, watchlist: false },
    { title: 'The Odyssey', mediaType: 'movie', watchlist: true },
  ];
  const calls: string[] = [];
  const api = {
    assertIdentity: (uid: string) => assert.equal(uid, owner.externalId),
    request: async (path: string, { body }: any) => {
      calls.push(path);
      if (path.endsWith('/resolve-batch')) throw new ApiError('Missing', 404);
      if (path.endsWith('/resolve')) {
        assert.equal(body.userId, owner.id);
        assert.ok(!('rating' in body) && !('watchlist' in body));
        return { match: { ...body, id: body.title === 'Alien' ? 348 : 1 } };
      }
      assert.ok(path.endsWith('/commit-batch'));
      assert.deepEqual(
        body.rows.map((r: any) => r.id),
        [348, 1],
      );
      return { results: [{ rating: 'kept' }, { watchlist: 'added' }] };
    },
  } as unknown as FlixieApi;
  await transfer(api, owner, rows, false, true, true, noop, () => false);
  assert.equal(calls.length, 3);
  assert.ok(rows.every((r) => r.match && !r.done));
  await transfer(api, owner, rows, true, true, true, noop, () => false);
  assert.ok(rows.every((r) => r.done));
  assert.equal(rows[0].kept, true);
  assert.throws(() => importBody(rows[0], true, true, true));
});
test('an account change or unexpected batch response cannot mark a title imported', async () => {
  const row: Preview = {
    title: 'Alien',
    mediaType: 'movie',
    watchlist: true,
    match: { id: 348, title: 'Alien', mediaType: 'movie' },
  };
  let reads = 0;
  const api = {
    assertIdentity: () => {
      if (++reads === 2) throw Error('Account changed');
    },
    request: async () => ({ watchlist: 'added' }),
  } as unknown as FlixieApi;
  await assert.rejects(
    transfer(api, owner, [row], true, true, true, noop, () => false),
    /Account changed/,
  );
  await assert.rejects(
    transfer(api, owner, [row, { ...row }], true, true, true, noop, () => false),
    /confirm this batch/,
  );
  assert.equal(row.done, undefined);
});
test('friend filters keep movie and show IDs distinct and use only accepted close friend suggestions', async () => {
  const api = {
    request: async (path: string) => {
      if (path.startsWith('/movies/'))
        return {
          items: [
            { movieId: 22, friends: [{ watched: true }] },
            { movieId: 88, friends: [{ watched: true }] },
          ],
        };
      if (path.startsWith('/shows/')) return { items: [{ showId: 22, friends: [{ recommends: true }] }] };
      const item = {
        sender: { id: 'maya', username: 'Maya' },
        title: { id: 22 },
        type: 'movie',
        status: 'accepted',
      };
      return {
        items: [
          item,
          { ...item, type: 'show', status: 'pending' },
          { ...item, type: 'show', isCloseFriend: false },
        ],
      };
    },
  } as unknown as FlixieApi;
  const result = await watchlistFriends(
    api,
    [film({ id: 22, title: 'Alien' }), film({ id: 22, title: 'Severance' }, 'show')],
    signal,
  );
  assert.deepEqual([...result.watched], ['movie:22']);
  assert.deepEqual([...result.recommended], ['show:22']);
  assert.deepEqual([...(await acceptedSuggestions(api, signal)).get('maya')!.keys], ['movie:22']);
});
test('rentals require opt-in, purchases never qualify as a subscription', () => {
  const offers = providerOffers(
    {
      stream: [{ id: 1, providerName: 'First' }],
      rent: [{ id: 2, providerName: 'Second' }],
      buy: [{ id: 3, providerName: 'Third' }],
    },
    { id: 1, kind: 'movie' },
  );
  const filters = { ...defaultWatchlistFilters, service: 'mine' };
  const services = [{ id: 2, name: 'Second' }];
  assert.equal(serviceMatch(offers, services, filters), false);
  assert.equal(serviceMatch(offers, services, { ...filters, includeRentals: true }), true);
  assert.equal(serviceMatch(offers, services, { ...filters, service: 'choose', providers: [1] }), true);
  assert.equal(
    serviceMatch(offers, services, { ...filters, service: 'choose', providers: [3], includeRentals: true }),
    false,
  );
});
test('alerts route to the right member content and ignore untrusted destinations', () => {
  const dest = (type: string, data: object) =>
    inboxItem({ id: 'alert', userId: owner.id, type, data }, owner.id).destination;
  assert.equal(dest('AVAILABILITY_ALERT', { mediaType: 'show', mediaId: 22 }).href, '/shows/22');
  assert.equal(dest('AVAILABILITY_ALERT', { mediaType: 'movie', mediaId: 22 }).href, '/movies/22');
  assert.equal(
    dest('AVAILABILITY_ALERT', { event: 'WATCHLIST_MOVIE_DIGEST', availabilityDate: '2026-11-21' }).href,
    '/app/watchlist?available=2026-11-21',
  );
  assert.equal(dest('LIST_SHARED', { listId: 'list-1' }).href, '/app/profile?list=list-1');
  assert.equal(dest('EPISODE_MESSAGE', { episodeThreadId: 'thread-1' }).detail, 'episode');
  assert.equal(dest('COMMUNITY_INVITE', { invitationId: 'invite-1' }).detail, 'community');
  assert.equal(dest('GROUP_INVITE', { requestId: 'invite-2' }).detail, 'group');
  assert.equal(dest('COMMUNITY_REPLY', { route: 'https://wrong.example/movies/3' }).native, true);
  assert.equal(dest('LIST_SHARED', { listId: '../settings' }).native, true);
  assert.throws(() => inboxItem({ id: 'alert', userId: 'another', type: 'LIST_SHARED' }, owner.id));
});

import { eligibleSeason, updateReminder } from '../src/web/seasonReminder';
test('Home asks only the current viewer about a verified completed season and remembers dismissal', async () => {
  const storage = new Map<string, string>();
  const api = {
    request: async (path: string) => {
      assert.equal(path, '/shows/123/season-ratings/2/reminder');
      return { showId: 123, seasonNumber: 2, showTitle: 'Severance', eligible: true };
    },
  } as unknown as FlixieApi;
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (k: string) => storage.get(k),
        setItem: (k: string, v: string) => storage.set(k, v),
      },
    },
  });
  try {
    updateReminder(owner.id, 123, 2, 'check');
    assert.equal(await eligibleSeason(api, 'another', signal), null);
    assert.equal((await eligibleSeason(api, owner.id, signal))?.title, 'Severance');
    updateReminder(owner.id, 123, 2, 'dismiss');
    updateReminder(owner.id, 123, 2, 'check');
    assert.equal(await eligibleSeason(api, owner.id, signal), null);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

import { ratedMovies } from '../src/web/filmScores';
test('rating privacy reveals only the current member’s confirmed film scores', () => {
  const ids = ratedMovies(
    [
      { movieId: 1, userId: owner.id, rating: 7 },
      { movieId: 2, userId: owner.id, rating: null },
      { movieId: 3, userId: owner.id, removed: true, rating: 9 },
      { movie: { id: 4 }, userId: owner.id, rating: 10 },
    ],
    owner.id,
  );
  assert.deepEqual([...ids], [1, 4]);
  assert.throws(() => ratedMovies([{ userId: 'another', movieId: 3, rating: 9 }], owner.id));
  assert.throws(() => ratedMovies(null, owner.id));
});
