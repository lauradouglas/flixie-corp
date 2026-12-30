import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FlixieApi, SessionChanged } from '../src/web/api';
import { account, film, diaryEntry } from '../src/web/models';
import { diaryWeek, diaryWeekLabel } from '../src/web/diaryDates';
import { annualStats, ownerMilestones, lifetimeStats, statsFor, tasteLabel } from '../src/web/profileStatsData';
import { visibleLists } from '../src/web/userProfiles';
import {
  listActions,
  listMembers,
  listBody,
  orderedTitles,
  titleLists,
  listGroups,
} from '../src/web/listManagement';

const me = account({ id: 'viewer', externalId: 'fictional', username: 'Alex' }, 'fictional');
const owned = {
  id: 'abc',
  userId: me.id,
  visibility: 'PRIVATE',
  name: 'Favourites',
  isOwner: true,
  canEdit: true,
  scope: 'PERSONAL',
};
const shared = {
  ...owned,
  id: 'shared',
  name: 'With Maya',
  userId: 'maya',
  scope: 'FRIENDS',
  isOwner: false,
  visibility: 'FRIENDS',
  participants: [{ id: 'maya', profileBadges: [{ badge: 'OG_USER' }] }],
};
const [mine, theirs] = visibleLists([owned, shared], me.id, 'self');
const movie = film({ id: 348, title: 'Alien', runtime: 117 }),
  show = film({ id: 348, name: 'Fictional TV' }, 'show');
const signal = new AbortController().signal;
const draft = {
  name: ' New list ',
  scope: 'PERSONAL',
  visibility: 'PRIVATE',
  collaboratorIds: [],
  groupId: '',
} as const;
function client(handle: (path: string, method: string, body: any) => unknown) {
  return new FlixieApi(
    'http://127.0.0.1:0',
    () => ({ uid: me.externalId, token: async () => 'fake' }),
    async (url, init) => {
      const path = new URL(String(url)).pathname;
      const result = handle(path, init?.method || 'GET', init?.body ? JSON.parse(String(init.body)) : null);
      return result === null ? new Response(null, { status: 204 }) : Response.json(result);
    },
  );
}

test('weeks run Monday to Sunday through leap days, New Year and daylight saving', () => {
  assert.deepEqual(diaryWeek('2025-01-01'), [
    '2024-12-30',
    '2024-12-31',
    '2025-01-01',
    '2025-01-02',
    '2025-01-03',
    '2025-01-04',
    '2025-01-05',
  ]);
  assert.match(diaryWeekLabel(diaryWeek('2025-01-01')), /2024.*2025/);
  assert.equal(diaryWeek('2024-03-03')[3], '2024-02-29');
  assert.equal(diaryWeek('2026-03-29', 1)[0], '2026-03-30');
  assert.equal(diaryWeek('2026-10-26', -1)[6], '2026-10-25');
});

test('yearly stats preserve the distinction between watches, unique films, episodes and all-time ratings', async () => {
  const api = client((path, method) => {
    assert.equal(path, '/users/viewer/movie/wrapped/2025');
    assert.equal(method, 'GET');
    return {
      year: 2025,
      totalMoviesWatched: 1,
      totalWatchCount: 3,
      totalEstimatedWatchHours: 5.9,
      monthlyWatchCounts: [
        { month: 12, watchCount: 1 },
        { month: 3, watchCount: 2 },
      ],
      mostRewatchedMovies: [{ movieId: 348, title: 'Alien', watchCount: 3 }],
      topDirectors: [{ name: 'Ridley Scott', id: 578, watchCount: 1 }],
      insights: { firstWatches: 1, rewatches: 2, episodes: 6, confirmedPlans: 4, distribution: [0, 1] },
    };
  });
  const data = await statsFor(api, me, signal).annual(2025);
  assert.equal(data.minutes, 354);
  assert.equal(data.unique, 1);
  assert.equal(data.watches, 3);
  assert.equal(data.months[2], 2);
  assert.equal(data.months[11], 1);
  assert.equal(data.repeats[0].watches, 3);
  assert.equal(data.insights?.rewatches, 2);
  assert.equal(data.insights?.episodes, 6);
  assert.equal(data.insights?.plans, 4);
  assert.equal(data.insights?.distribution.length, 10);
  assert.equal(data.directors[0].id, 578);
  assert.throws(() => annualStats({ ...data, year: 2024 }, 2025));
  assert.equal(tasteLabel(['Comedy', 'Horror']), 'Darkness Devotee');
});

test('all-time library counts undated films but does not invent a year or keep removed films', () => {
  const entry = { movie: movie.raw, userId: me.id };
  const data = lifetimeStats(
    [entry, { ...entry, movie: { id: 1, title: 'B' }, watchedAt: '2025-06-01' }, { ...entry, removed: true }],
    [
      { ...entry, rating: 9 },
      { ...entry, rating: 7 },
    ],
    me.id,
  );
  assert.equal(data.average, 8);
  assert.equal(data.minutes, 117);
  assert.deepEqual(data.years, [[2025, 1]]);
  assert.throws(() => lifetimeStats([], [{ ...entry, userId: 'another' }], me.id));
  assert.equal(lifetimeStats([], [], me.id).average, null);
});

test('milestones keep the next target per family and require owner data', () => {
  const data = ownerMilestones({
    visibility: 'owner',
    collectionsPending: true,
    items: [
      { family: 'film', earned: true, target: 5, earnedAt: '2025-03-01' },
      { family: 'film', target: 10, progress: 7 },
      { family: 'film', target: 25 },
      { family: 'social', target: 3 },
      { family: 'tv', earned: true, target: 5, earnedAt: '2026-03-01' },
    ],
  });
  assert.deepEqual(
    data.next.map((r) => r.target),
    [10, 3],
  );
  assert.equal(data.earned[0].family, 'tv');
  assert(data.pending);
  assert.throws(() => ownerMilestones({ visibility: 'friends', items: [] }));
});

test('public preview strips shared and private rows, even for the owner', () => {
  assert.equal(theirs.participants[0].profileBadges[0], 'OG_USER');
  const rows = [
    owned,
    shared,
    { ...shared, id: 'forbidden', visibility: 'PRIVATE' },
    { ...owned, visibility: 'PUBLIC', id: 'open' },
  ];
  assert.deepEqual(
    visibleLists(rows, me.id, 'self').map((r) => r.id),
    ['abc', 'shared', 'open'],
  );
  const preview = visibleLists(rows, me.id, 'public');
  assert.deepEqual(
    preview.map((r) => r.id),
    ['open'],
  );
  assert(!preview[0].canEdit && !preview[0].isOwner);
});

test('create from a show, edit access and remove a list use only the signed-in account', async () => {
  const calls: string[] = [];
  const api = client((path, method, body) => {
    calls.push(method + ' ' + path);
    if (method === 'DELETE') return null;
    if (method === 'POST') assert.deepEqual(body.showIds, [348]);
    else {
      assert.deepEqual(body.collaboratorIds, ['maya']);
      assert(!body.showIds);
    }
    return { ...owned, ...body, items: [{ showId: 348 }] };
  });
  const actions = listActions(api, me);
  assert.equal(await actions.save({ ...draft, collaboratorIds: [] }, undefined, show), 'abc');
  await actions.save(
    { ...draft, scope: 'FRIENDS', visibility: 'FRIENDS', collaboratorIds: ['maya', 'maya'] },
    mine,
  );
  await actions.delete(mine);
  await actions.leave(theirs);
  assert.deepEqual(calls, [
    'POST /users/viewer/lists',
    'PATCH /users/viewer/lists/abc',
    'DELETE /users/viewer/lists/abc',
    'DELETE /users/viewer/lists/shared/members/viewer',
  ]);
  await assert.rejects(actions.delete(theirs));
  await assert.rejects(actions.leave(mine));
  assert.equal(calls.length, 4);
});

test('shared editors can add a film and show with the same numeric ID and remove just the show', async () => {
  const api = client((path, method, body) => {
    if (method === 'POST') {
      assert.equal(path, '/users/viewer/lists/shared/items');
      assert.deepEqual(body, { movieIds: [348], showIds: [348] });
      return {
        items: [
          { listId: 'shared', movieId: 348 },
          { listId: 'shared', showId: 348 },
        ],
      };
    }
    assert.equal(path, '/users/viewer/lists/shared/shows/348');
    return { removed: true };
  });
  const actions = listActions(api, me);
  await actions.add(theirs, [movie, show]);
  await actions.remove(theirs, show);
  await assert.rejects(actions.remove({ ...theirs, canEdit: false }, movie));
  await assert.rejects(
    listActions(
      client(() => ({ items: [{ listId: 'other', showId: 348 }] })),
      me,
    ).add(theirs, [show]),
  );
  assert.deepEqual(
    orderedTitles([show, movie], 'Title', '').map((f) => f.kind),
    ['movie', 'show'],
  );
});

test('group picker requires accepted membership, excludes personal data and validates list scope', async () => {
  const rows = await listGroups(
    client(() =>
      ['PENDING', 'ACCEPTED'].map((status, i) => ({
        id: 'g' + i,
        name: 'Film club',
        members: [{ inviteStatus: status, user: me }],
      })),
    ),
    me,
    signal,
  );
  assert.deepEqual(rows, [{ id: 'g1', name: 'Film club' }]);
  const body = listBody({
    ...draft,
    scope: 'GROUP',
    groupId: 'g1',
    visibility: 'FRIENDS',
    collaboratorIds: ['maya'],
  });
  assert.deepEqual(body, { name: 'New list', scope: 'GROUP', visibility: 'FRIENDS', groupId: 'g1' });
  assert.throws(() => listBody({ ...draft, scope: 'FRIENDS', visibility: 'FRIENDS', collaboratorIds: [] }));
});

test('list membership uses the media kind and aborts account-mismatched writes before transport', async () => {
  const api = client((path) =>
    path.endsWith('/containing/show/348') ? { listIds: ['shared'] } : [owned, shared],
  );
  const result = await titleLists(api, me, show, signal);
  assert.deepEqual(
    result.map((item) => item.includes),
    [false, true],
  );
  await assert.rejects(listActions(api, { ...me, externalId: 'other' }).delete(mine), SessionChanged);
});

test('Diary keeps shared watch companions once with their badges, excludes the owner and hides revoked invites', async () => {
  const friend = { id: 'sam', username: 'Sam', profileBadges: [{ badge: 'FOUNDER' }] };
  const memory = {
    id: 'x',
    userId: me.id,
    movie: movie.raw,
    watchPlanConfirmations: [
      { request: { requesterId: me.id, recipient: friend, participants: [{ user: me }, { user: friend }] } },
    ],
    groupPlanResponses: [{ request: { responses: [{ responder: friend }, { responder: me }] } }],
    externalInvite: { displayName: 'Private', revokedAt: '2025-01-01' },
  };
  const parsed = diaryEntry(memory);
  assert.deepEqual(
    parsed.companions?.map((p) => [p.id, p.profileBadges]),
    [['sam', ['FOUNDER']]],
  );
  assert.equal(parsed.externalCompanion, undefined);
  await assert.rejects(client(() => [memory]).diary('another'), /could not be confirmed/);
});

test('collaborator can view the owner and badge borders only while still authorised', async () => {
  const data = { id: 'shared', ownerId: 'maya', canEdit: true, members: [shared.participants[0], me] };
  const api = client((path) => (path === '/users/viewer/lists/shared/members' ? data : null));
  const members = await listMembers(api, me, theirs, signal);
  assert.deepEqual(
    members.map((p) => p.id),
    ['maya', 'viewer'],
  );
  assert.deepEqual(members[0].profileBadges, ['OG_USER']);
  data.canEdit = false;
  await assert.rejects(listMembers(api, me, theirs, signal), /access/);
});
