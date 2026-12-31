import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement as h } from 'react';
import { account, film, plan, diaryEntry } from '../src/web/models';
import { FlixieApi } from '../src/web/api';
import { inboxItem } from '../src/web/social';
import { userProfile } from '../src/web/userProfiles';
import { watchlistArrivals } from '../src/web/watchlistArrivals';
import { restoreImport, saveImport, forgetImport } from '../src/web/importCheckpoint';

const out = resolve('.impeccable/review/parity-' + process.pid + '.mjs');
await mkdir(resolve('.impeccable/review'), { recursive: true });
const compiled = await build({
  stdin: {
    contents: `
 export {EditReview} from './src/web/EditReview';
 export {SessionContext} from './src/web/auth';
 export {FilmScores} from './src/web/filmScores';
 export {PlanParticipation} from './src/web/PlanParticipation';
 export {CloseDirectory,FriendshipFilms} from './src/web/CloseFriends';
 export {SocialSpace} from './src/web/SocialSpace';
 export {LockedEpisode,EpisodeMessage} from './src/web/EpisodeMessage';
 export {EntitySearch} from './src/web/EntitySearch';
 export {default as CollectionsPage} from './src/web/CollectionsPage';
 export {MemberDiary} from './src/web/MemberDiary';
 export {ProfileEditor} from './src/web/ProfileEditors';
 export {default as UserProfilePage, ProfileLibrary} from './src/web/UserProfilePage';
 `,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  packages: 'external',
  jsx: 'automatic',
  loader: { '.css': 'empty' },
  define: { 'import.meta.env': '{}' },
});
await writeFile(out, compiled.outputFiles[0].contents);
const ui = await import(pathToFileURL(out).href);
after(() => unlink(out));
const alex = account({ id: 'alex', externalId: 'uid', username: 'Alex' }, 'uid'),
  maya = { id: 'maya', username: 'Maya', avatar: {}, profileBadges: ['OG_USER', 'FRAME:OG_USER'] };
const alien = { id: 348, title: 'Alien', watched: false, onWatchlist: false };
const stubActions = {
  save: async () => {},
  saved: () => false,
  busyIds: new Set(),
  open: () => {},
  toast: () => {},
};
async function setup(mock: Record<string, unknown> = {}, path = '/app/friends') {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', {
    url: 'http://127.0.0.1' + path,
  });
  const w = dom.window,
    doc = w.document;
  Object.assign(globalThis, {
    window: w,
    document: doc,
    location: w.location,
    history: w.history,
    HTMLElement: w.HTMLElement,
    HTMLDialogElement: w.HTMLDialogElement,
    sessionStorage: w.sessionStorage,
    localStorage: w.localStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (fn: FrameRequestCallback) => setTimeout(fn, 0),
    cancelAnimationFrame: clearTimeout,
  });
  w.scrollTo = () => {};
  w.matchMedia = () =>
    ({ matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const { createRoot } = await import('react-dom/client'),
    root = createRoot(doc.getElementById('root')!);
  const api = { assertIdentity: (id: string) => assert.equal(id, 'uid'), ...mock };
  const render = (child: ReturnType<typeof h>) =>
    act(async () =>
      root.render(
        h(ui.SessionContext.Provider, { value: { user: alex, api, reloadProfile: async () => {} } }, child),
      ),
    );
  const click = async (name: string) => {
    const button = [...doc.querySelectorAll('button')].find((b) => b.textContent.trim() === name);
    assert(button, name + ' not found in ' + doc.body.textContent);
    assert(!button.disabled);
    await act(async () => button.click());
  };
  const close = async () => {
    await act(async () => root.unmount());
    w.close();
  };
  return { doc, render, click, close };
}
test('profile displays every shared favourite inline and still opens the numbered gallery', async () => {
  const t = await setup();
  const profile = userProfile({
    ...maya,
    relationship: 'friend',
    detailsVisible: true,
    favouriteMovies: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, title: i === 9 ? 'Alien' : 'Film ' + (i + 1) })),
    favouriteShows: Array.from({ length: 9 }, (_, i) => ({ id: i + 1, name: 'Show ' + (i + 1) })),
  });
  try {
    await t.render(h(ui.ProfileLibrary, { profile }));
    const grids = t.doc.querySelectorAll('.fx-profile-favourites > .fx-rank-grid');
    assert.equal(grids[0].children.length, 10);
    assert.equal(grids[0].lastElementChild?.getAttribute('href'), '/movies/10');
    assert.equal(grids[1].children.length, 9);
    assert.equal(grids[1].lastElementChild?.getAttribute('href'), '/shows/9');
    const buttons = t.doc.querySelectorAll('.fx-profile-favourites > .fx-month-bar button');
    assert.deepEqual(Array.from(buttons, b => b.textContent?.trim()), ['View ranking', 'View ranking']);
    assert.deepEqual(Array.from(buttons, b => b.getAttribute('aria-label')), [
      'View ranking for favourite films',
      'View ranking for favourite shows',
    ]);
    await t.click('View ranking');
    const ranked = t.doc.querySelectorAll('dialog[open] .fx-full-ranking strong');
    assert.equal(ranked.length, 10);
    assert.equal(ranked[9].textContent, '10 Alien');
    assert.doesNotMatch(t.doc.body.textContent, /Edit ranking|Save ranking|Remove/);
  } finally {
    await t.close();
  }
});
test('profile owner goes straight to the film and TV editors, with read-only public preview', async () => {
  const profile = userProfile({
    id: alex.id, username: alex.username, relationship: 'self',
    detailsVisible: true, publicDetails: true, sharing: true,
    favouriteMovies: [alien, { id: 13, title: 'The Odyssey' }],
    favouriteShows: [{ id: 11, name: 'Severance' }, { id: 27, name: 'The Bear' }],
  });
  const saved: unknown[] = [], removed: unknown[] = [];
  const t = await setup({
    userProfile: async () => profile, profileLists: async () => [], continued: async () => [],
    savedProviders: async () => [], profileSection: async () => ({ items: [], nextCursor: null }),
    favouriteRanking: async (_uid: string, _owner: string, kind: string) =>
      (kind === 'movie' ? profile.movies : profile.shows).map((film, i) => ({ id: 'f' + i, rank: i + 1, film })),
    saveFavouriteRanking: async (uid: string, owner: string, kind: string, entries: { id: string }[]) =>
      { saved.push([uid, owner, kind, entries.map(e => e.id)]); return entries; },
    setFavourite: async (...args: unknown[]) => { removed.push(args); return []; },
  }, '/app/profile');
  async function press(label: string) {
    const button = t.doc.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    assert(button && !button.disabled, label);
    await act(async () => button.click());
  }
  try {
    await t.render(h(ui.UserProfilePage, { revision: 0 }));
    assert.doesNotMatch(t.doc.body.textContent, /View ranking/);
    await press('Edit ranking for favourite films');
    assert.equal(t.doc.querySelectorAll('dialog[open]').length, 1);
    assert.equal(t.doc.querySelectorAll('dialog[open] .fx-ranking-list li').length, 2);
    await press('Move Alien down');
    assert.match(t.doc.body.textContent, /Save your ranking before adding/);
    await t.click('Save ranking');
    assert.deepEqual(saved, [['uid', 'alex', 'movie', ['f1', 'f0']]]);
    await press('Edit ranking for favourite shows');
    await press('Move The Bear up');
    await t.click('Save ranking');
    assert.deepEqual(saved[1], ['uid', 'alex', 'show', ['f1', 'f0']]);
    await press('Edit ranking for favourite shows');
    await t.click('Add shows');
    assert.equal(t.doc.querySelectorAll('dialog[open]').length, 1);
    assert(t.doc.querySelector('dialog[open] #fx-favourite-search'));
    await t.click('Done');
    await press('Edit ranking for favourite films');
    await press('Remove Alien from favourites');
    await t.click('Keep');
    assert.deepEqual(removed, []);
    await press('Remove Alien from favourites');
    await t.click('Confirm removal');
    assert.deepEqual(removed, [['uid', 'alex', 'movie', 348, false]]);
    await t.click('Preview');
    await press('View ranking for favourite shows');
    assert.equal(t.doc.querySelectorAll('dialog[open] .fx-full-ranking strong').length, 2);
    assert.doesNotMatch(t.doc.body.textContent, /Edit ranking|Save ranking|Remove/);
  } finally {
    await t.close();
  }
});
test('Rate films first hides both a shared average and member scores for a logged, unrated visit, then reveals them after rating', async () => {
  const t = await setup();
  const p = plan({
    id: 'plan',
    revision: 1,
    ownerId: 'alex',
    status: 'completed',
    selectedMovieId: 348,
    films: [alien],
    people: [
      { user: alex, logged: true, response: 'joined', watchEntryId: 'rewatch' },
      { user: maya, logged: true, response: 'joined', recapRating: 9 },
    ],
  });
  const show = (rated: number) =>
    t.render(
      h(
        ui.FilmScores.Provider,
        { value: { enabled: true, visible: (f: { id: number }) => f.id === rated } },
        h(ui.PlanParticipation, { plan: p, replace: () => {} }),
      ),
    );
  try {
    await show(7);
    assert.match(t.doc.body.textContent, /Rate the film/);
    assert.doesNotMatch(t.doc.body.textContent, /9(?:\.0)?\/10|shared ratings/);
    assert.equal(t.doc.querySelector('a')?.getAttribute('href'), '/app/diary?entry=rewatch');
    await show(348);
    assert.match(t.doc.body.textContent, /9\.0\/10/);
    assert.match(t.doc.body.textContent, /Maya · 9\/10/);
  } finally {
    await t.close();
  }
});
test('Close Friends uses requests and never activates a legacy grant on invitation', async () => {
  const calls: string[] = [];
  const api = new FlixieApi(
    'https://example.invalid',
    () => ({ uid: 'uid', token: async () => '' }),
    async (url, options) => {
      const path = new URL(String(url)).pathname;
      calls.push(options.method + ' ' + path);
      const change = JSON.parse(String(options.body));
      return Response.json({
        id: 'invite',
        status:
          change.decision === 'cancel'
            ? 'cancelled'
            : change.decision === 'decline'
              ? 'declined'
              : 'pending',
      });
    },
  );
  await api.inviteClose('uid', maya.id);
  await api.respondClose('uid', 'invite', 'decline');
  await api.respondClose('uid', 'invite', 'cancel');
  assert.deepEqual(calls, [
    'POST /users/me/close-friends/requests',
    'PUT /users/me/close-friends/requests/invite',
    'PUT /users/me/close-friends/requests/invite',
  ]);
  let accepted = false;
  const t = await setup({
    closeDirectory: async () => ({
      friends: accepted ? [maya] : [],
      requests: accepted ? [] : [{ id: 'invite', user: maya, incoming: true }],
    }),
    respondClose: async (...args: unknown[]) => {
      assert.deepEqual(args, ['uid', 'invite', 'accept']);
      accepted = true;
    },
  });
  try {
    await t.render(h(ui.CloseDirectory, { changed: () => {} }));
    await t.click('Accept');
    assert.match(t.doc.body.textContent, /Films together/);
    assert.doesNotMatch(t.doc.body.textContent, /Decline/);
  } finally {
    await t.close();
  }
});
test('Close Friends and group inbox destinations stay on web and check the recipient', () => {
  const destination = (type: string, recipientId = 'alex') =>
    inboxItem(
      {
        id: 'notice',
        userId: 'alex',
        type,
        data: { actorId: 'maya', recipientId, groupId: 'film-night', requestId: 'watch' },
      },
      'alex',
    ).destination;
  assert.equal(destination('CLOSE_FRIEND_REQUEST').href, '/app/friends?tab=close');
  assert.equal(destination('CLOSE_FRIEND_ACTIVITY').href, '/app/profiles/maya');
  assert.equal(destination('GROUP_REQUEST').href, '/app/friends?tab=groups&group=film-night&request=watch');
  assert.equal(destination('CLOSE_FRIEND_REQUEST', 'other').native, true);
});
test('watchlist releases request only saved films in groups of four and keep unknown results distinct', async () => {
  const ids: number[][] = [];
  const api = {
    assertIdentity: () => {},
    request: async (path: string, { body }: { body: { movieIds: number[] } }) => {
      assert.equal(path, '/users/me/watchlist-opportunities');
      ids.push(body.movieIds);
      return {
        servicesConfigured: true,
        items: body.movieIds.map((movieId) => ({
          movieId,
          onServices: movieId === 2,
          recentProviders: movieId === 2 ? ['Cinema club'] : [],
          cinemaChecked: movieId !== 5,
          cinemaDate: movieId === 1 ? '2026-12-01' : null,
        })),
      };
    },
  } as unknown as FlixieApi;
  const rows = [1, 2, 3, 4, 5].map((id) => film({ id })).concat(film({ id: 9 }, 'show'));
  const services = await watchlistArrivals(api, alex, rows, 'services', new AbortController().signal);
  assert.deepEqual(ids, [[1, 2, 3, 4], [5]]);
  assert.deepEqual([...services.ids], [2]);
  const cinema = await watchlistArrivals(api, alex, rows, 'cinema', new AbortController().signal);
  assert.equal(cinema.unknown, 1);
  assert.deepEqual([...cinema.ids], [1]);
});
test('import previews restore confirmed saves and choices only for the original member', async () => {
  const t = await setup();
  try {
    const draft = {
      ratings: false,
      watch: true,
      rows: [{ title: 'Alien', mediaType: 'movie' as const, done: true, watchlist: true }],
    };
    assert(saveImport('alex', draft, false));
    assert.equal(restoreImport('maya'), null);
    assert.equal(localStorage.length, 0);
    assert.deepEqual(restoreImport('alex'), { ...draft, remember: false });
    assert(saveImport('alex', draft, true));
    sessionStorage.clear();
    assert(restoreImport('alex').rows[0].done);
    forgetImport('alex');
    assert.equal(restoreImport('alex'), null);
  } finally {
    await t.close();
  }
});
test('studios open a film catalogue and a collection links to its series', async () => {
  const t = await setup({
    request: async (path: string) => ({
      results: path.includes('/movies') ? [alien] : [{ id: 17, name: 'Alien Collection' }],
    }),
  });
  try {
    await t.render(h(ui.EntitySearch, { query: 'Alien', scope: 'company', actions: stubActions }));
    await t.click('Alien Collection');
    assert(t.doc.querySelector('a[href="/movies/348"]'));
    await t.render(
      h(ui.EntitySearch, { key: 'collection', query: 'Alien', scope: 'collection', actions: stubActions }),
    );
    assert(t.doc.querySelector('a[href="/app/collections?series=17"]'));
  } finally {
    await t.close();
  }
});
test('logging the final collection film refreshes progress and shows the personal rating', async () => {
  let watched = false;
  let afterSave: (() => void) | undefined;
  const t = await setup({
    request: async () => ({
      id: 17, name: 'Alien Collection', backdropPath: '/space.jpg',
      films: [
        { ...alien, posterPath: '/alien.jpg', watched: true, rating: 8 },
        { id: 679, title: 'Aliens', posterPath: '/aliens.jpg', watched, rating: watched ? 9 : null },
      ],
    }),
  }, '/app/collections?series=17');
  try {
    await t.render(h(ui.CollectionsPage, { actions: {
      ...stubActions,
      open(action: {type: string; film: {id: number}; onSaved: () => void}) {
        assert.equal(action.type, 'log');
        assert.equal(action.film.id, 679);
        afterSave = action.onSaved;
      },
    }}));
    const progress = () => t.doc.querySelector('progress')!;
    const status = () => t.doc.querySelectorAll('.fx-collection-status')[1].textContent!;
    assert.equal(progress().value, 1);
    assert.equal(progress().max, 2);
    assert.equal(status(), 'Unwatched');
    const image = t.doc.querySelector('.fx-title-artwork img')!;
    assert.match(image.getAttribute('src')!, /space\.jpg$/);
    await act(async () => image.dispatchEvent(new window.Event('error')));
    assert(!t.doc.querySelector('.fx-title-artwork'));
    assert.equal(t.doc.querySelectorAll('img.fx-poster').length, 2);
    await act(async () => t.doc.querySelector<HTMLButtonElement>('[aria-label="Log watch for Aliens"]')!.click());
    assert(afterSave);
    watched = true;
    await act(async () => afterSave!());
    assert.equal(progress().value, 2);
    assert.match(status(), /Watched.*Your rating 9\/10/);
    assert.doesNotMatch(t.doc.body.textContent!, /Watch the rest/);
  } finally {
    await t.close();
  }
});
test('curated progress uses the challenge target even when more films are listed', async () => {
  const t = await setup({
    request: async (path:string) => path.includes('/flixie-lists/')
      ? {watched: path.endsWith('/refresh-progress') ? 2 : 1, required: 2, total: 3, items: [{movieId:348,watched:true}]}
      : {title:'Space', items:[alien, {...alien,id:2}, {...alien,id:3}].map(movie=>({movie}))},
  }, '/app/collections?list=space');
  try {
    await t.render(h(ui.CollectionsPage, {actions:stubActions}));
    const progress = () => t.doc.querySelector('progress')!;
    assert.equal(progress().max, 2);
    assert.equal(progress().value, 1);
    assert.equal(t.doc.querySelector('.fx-collection-status')?.textContent, 'Watched and rated');
    await t.click('Refresh progress');
    assert.equal(progress().value, 2);
  } finally {
    await t.close();
  }
});
test('Watch the rest skips watched and saved films and confirms a successful batch', async () => {
  const t = await setup(
    {
      request: async (path: string, options: { body?: unknown }) => {
        if (path.includes('receipt=true')) {
          assert.deepEqual(options.body, { movieIds: [348] });
          return {
            saved: [{ userId: 'alex', id: 'saved', movieId: 348, removed: false }],
            failedMovieIds: [],
          };
        }
        return {
          id: 17,
          name: 'Alien',
          films: [alien, { ...alien, id: 2, watched: true }, { ...alien, id: 3, onWatchlist: true }],
        };
      },
    },
    '/app/collections?series=17',
  );
  try {
    await t.render(h(ui.CollectionsPage, { actions: stubActions }));
    await t.click('Watch the rest');
    await t.click('Add 1 to watchlist');
    assert.match(t.doc.body.textContent, /Added 1/);
  } finally {
    await t.close();
  }
});
test('marking a locked episode watched refreshes the envelope after progress is saved', async () => {
  let refresh = false;
  const t = await setup({
    setEpisodeProgress: async (...args: unknown[]) => {
      assert.deepEqual(args, ['uid', 'alex', 11, 23, true]);
    },
  });
  try {
    await t.render(
      h(ui.LockedEpisode, {
        item: { showId: 11, episodeId: 23, season: 1, episode: 2 },
        refresh: () => {
          refresh = true;
        },
      }),
    );
    await t.click('Mark watched to unlock');
    assert(refresh);
  } finally {
    await t.close();
  }
});
test('spoiler discussions withhold replies until reveal, and members can vote on a poll', async () => {
  let revealed = false,
    vote = false;
  const t = await setup({
    request: async (path: string, opts: { body?: unknown }) => {
      if (path.startsWith('/community/genres'))
        return { items: [{ id: 27, name: 'Horror', joined: true }] };
      if (path === '/community/private') return { items: [] };
      if (path.endsWith('/discussions')) return { items: [{ id: 'alien', spoiler: 'full' }] };
      if (path.includes('/replies')) {
        assert(revealed);
        return { items: [{ id: 'r', user: maya, body: 'The ending' }] };
      }
      if (path.endsWith('/poll/vote')) {
        assert.deepEqual(opts.body, { optionId: 'pick' });
        vote = true;
        return {};
      }
      if (path.includes('/alien')) {
        revealed = path.endsWith('reveal=true');
        return {
          title: 'Alien',
          spoiler: 'full',
          body: 'A twist',
          poll: { totalVotes: 0, options: [{ title: 'Alien', id: 'pick', votes: 0 }] },
        };
      }
      return { name: 'Horror', joined: true, canCreatePoll: false };
    },
  });
  try {
    await t.render(h(ui.SocialSpace, { groups: false }));
    await t.click('Horror');
    await t.click('Spoiler discussion');
    assert.doesNotMatch(t.doc.body.textContent, /A twist|The ending/);
    await t.click('Reveal discussion and replies');
    assert.match(t.doc.body.textContent, /The ending/);
    const button = t.doc.querySelector<HTMLButtonElement>('.fx-poll-choice');
    await act(async () => button.click());
    assert(vote);
  } finally {
    await t.close();
  }
});
test('group chat requires accepted membership and reads only the linked conversation', async () => {
  const t = await setup({
    request: async (path: string) =>
      path.startsWith('/groups/user')
        ? ['ACCEPTED', 'PENDING'].map((inviteStatus, i) => ({
            id: 'g' + i,
            name: i ? 'Other' : 'Cinema',
            ownerId: 'alex',
            members: [{ user: alex, inviteStatus }],
          }))
        : path === '/conversations/group'
          ? { id: 'chat', pgGroupId: 'g0', type: 'group', memberIds: ['alex'] }
          : { messages: [{ id: 'message', senderId: 'alex', type: 'text', text: 'Alien tonight?' }] },
  });
  try {
    await t.render(h(ui.SocialSpace, { groups: true }));
    assert.doesNotMatch(t.doc.body.textContent, /Other/);
    await t.click('Cinema · 1 member');
    await t.click('Chat');
    assert.match(t.doc.body.textContent, /Alien tonight/);
  } finally {
    await t.close();
  }
});

test('a plan link edits the exact viewing, saves cinema and recommendation and updates its spoiler-tagged review', async () => {
  const visit = diaryEntry({
    id: 'second',
    userId: 'alex',
    movie: alien,
    rating: 8,
    watchedAt: '2026-05-12T19:00:00Z',
    reviews: [
      {
        id: 'review',
        userId: 'alex',
        watchEntryId: 'second',
        body: 'Worth another watch',
        containsSpoilers: true,
      },
    ],
  });
  const writes: unknown[] = [];
  const t = await setup(
    {
      diary: async () => [{ ...visit, id: 'first', review: null }, visit],
      diaryEpisodes: async () => [],
      request: async () => ({}),
      editMemory: async (...args: unknown[]) => writes.push(args),
      addMovieReview: async (...args: unknown[]) => {
        writes.push(args);
        return { id: 'review', watchEntryId: 'second' };
      },
    },
    '/app/diary?entry=second',
  );
  try {
    await t.render(h(ui.MemberDiary, { user: alex, revision: 1, onSaved: () => {} }));
    const form = t.doc.querySelector<HTMLFormElement>('.fx-memory-form');
    assert(form);
    const selects = form.querySelectorAll('select');
    await act(async () => {
      selects[0].value = 'yes';
      selects[0].dispatchEvent(new window.Event('change', { bubbles: true }));
    });
    assert(form.closest('dialog.fx-watch-modal'));
    assert.match(form.textContent, /Contains spoilers/);
    for (const name of ['Watched at the cinema']) {
      const label = [...form.querySelectorAll('label')].find((l) => l.textContent.includes(name));
      assert(label);
      await act(async () => label.querySelector('input').click());
    }
    await t.click('Save changes');
    assert.deepEqual(writes, [
      ['uid', 'alex', 'second', { recommended: true, watchedAtCinema: true }],
      [
        'alex',
        348,
        'second',
        { title: '', rating: 8, body: 'Worth another watch', recommended: true, containsSpoilers: true },
      ],
    ]);
  } finally {
    await t.close();
  }
});
test('account country saves the catalogue id and reloads the member', async () => {
  let saved: unknown[];
  const t = await setup({
    request: async () => [{ id: 12, name: 'France', abbreviation: 'FR' }],
    editProfile: async (...args: unknown[]) => {
      saved = args;
    },
  });
  try {
    await t.render(
      h(ui.ProfileEditor, { profile: { id: 'alex', username: 'alex', bio: '' }, onClose: () => {} }),
    );
    const select = t.doc.querySelector('select');
    await act(async () => {
      select.value = 'FR';
      select.dispatchEvent(new window.Event('change', { bubbles: true }));
    });
    await t.click('Save changes');
    assert.deepEqual(saved, ['uid', 'alex', 'countryId', 12]);
  } finally {
    await t.close();
  }
});
test('shared film nights exclude pending confirmations and can be narrowed to a year', async () => {
  const t = await setup({
    request: async () => ({
      years: [2026, 2025],
      nights: [
        { id: 'movie', movie: alien, date: '2025-01-01', status: 'accepted' },
        { id: 'no', movie: { ...alien, title: 'Unconfirmed' }, date: '2026-01-01', status: 'pending' },
      ],
    }),
  });
  try {
    await t.render(h(ui.FriendshipFilms, { id: 'maya' }));
    assert.match(t.doc.body.textContent, /Alien/);
    assert.doesNotMatch(t.doc.body.textContent, /Unconfirmed/);
    const select = t.doc.querySelector('select');
    await act(async () => {
      select.value = '2026';
      select.dispatchEvent(new window.Event('change', { bubbles: true }));
    });
    assert.doesNotMatch(t.doc.body.textContent, /Alien/);
  } finally {
    await t.close();
  }
});

test('a standalone TV review edits the original without creating a viewing or another review', async () => {
  let saved = false;
  const draft = { id: 'old', body: 'Still a favourite', title: 'Season finale', containsSpoilers: false };
  const t = await setup({
    request: async (path: string, options: { method: string; body: object }) => {
      assert.equal(path, '/users/me/reviews/show/old');
      assert.equal(options.method, 'PATCH');
      assert.deepEqual(options.body, { body: draft.body, title: draft.title, containsSpoilers: true });
      return { id: 'old', mediaType: 'show', ...options.body };
    },
  });
  try {
    await t.render(
      h(ui.EditReview, {
        kind: 'show',
        review: draft,
        close: () => {},
        saved: () => {
          saved = true;
        },
      }),
    );
    await act(async () => t.doc.querySelector<HTMLInputElement>('input[type=checkbox]').click());
    await t.click('Save review');
    assert(saved);
  } finally {
    await t.close();
  }
});
