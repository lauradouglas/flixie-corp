import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { account, film } from '../src/web/models';
import { phoneTitleFacts } from '../src/web/TitlePresentation';
import { FlixieApi } from '../src/web/api';
import { flixiePicks, pickCoverFilms } from '../src/editorial/flixiePicks';
import { friendOpinions } from '../src/web/titleDetails';
import type { Session } from '../src/web/auth';
import type { Action } from '../src/web/actions';

test('phone movie headers use the current release date, older year and compact runtime', () => {
  const facts = (releaseDate: string, runtime: number) =>
    phoneTitleFacts(film({ id: 348, releaseDate, runtime }), '2026-12-31');
  assert.equal(facts('2026-12-16', 152).line, '16 Dec 2026 · 2h 32m');
  assert.equal(facts('1979-05-25', 120).line, '1979 · 2h');
  assert.equal(facts('', 45).line, '45m');
  assert.deepEqual(facts('2027-01-02', 0), { expected: 'Expected 2 Jan 2027', line: '' });
});

test('phone show headers use the air years and season count, leaving future dates out of the range', () => {
  const facts = (data: Record<string, unknown>) =>
    phoneTitleFacts(film({ id: 76331, firstAirDate: '2018-06-03', episodeRuntime: 60, ...data }, 'show'), '2026-12-31');
  assert.equal(facts({ lastAirDate: '2023-05-28', numberOfSeasons: 4 }).line, '2018–2023 · 4 seasons');
  assert.equal(facts({ status: 'Returning Series', seasons: [{}] }).line, '2018–present · 1 season');
  assert.equal(facts({ lastAirDate: '2018-08-01', numberOfSeasons: 0 }).line, '2018');
  assert.deepEqual(facts({ status: 'Planned', firstAirDate: '2027-04-12' }), { expected: 'Expected 12 Apr 2027', line: '' });
});

const output = resolve(`.impeccable/review/mobile-title-${process.pid}.mjs`);
await mkdir(resolve('.impeccable/review'), { recursive: true });
const compiled = await build({ stdin: { contents: `export {MyLists} from './src/web/MyLists';export {default as PersonPage} from './src/web/PersonPage';export {TitlePage} from './src/web/pages';export {SessionContext} from './src/web/auth';export {websiteAnalytics} from './src/websiteAnalytics';export {default as ShowRating} from './src/web/ShowRating';`, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' } });
await writeFile(output, compiled.outputFiles[0].contents);
const runtime = await import(pathToFileURL(output).href);
after(() => unlink(output));

async function setup(kind: 'movie' | 'show', guest = false, initialRating: number | null = kind === 'show' ? 8 : null, withGallery = false, mobile = false) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://127.0.0.1/movies/348' });
  Object.defineProperty(dom.window, 'matchMedia', { value: () => Object.assign(new dom.window.EventTarget(), {matches:true}) });
  dom.window.HTMLElement.prototype.scrollTo = () => {};
  dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  const title = film({ id: 348, title: kind === 'movie' ? 'Alien' : 'The Newsroom',
    ...(kind === 'movie' ? { backdropUrl: '/actual-landscape.jpg' } : { backdropPath: '/actual-landscape.jpg' }),
    ...(mobile && kind === 'movie' ? {tagline:'In space no one can hear you scream.', videos:[{key:'M1234567890',movieId:348}]} : {}),
    posterPath: '/portrait.jpg', overview: 'A real synopsis.', genres: ['Drama'], tmdbVoteAverage: 8, tmdbVoteCount: 75 }, kind);
  let favourite = false, saved = false, watched = false, rating = initialRating;
  const opens: Action[] = [], changes: string[] = [];
  const api = Object.assign(new FlixieApi('http://127.0.0.1:0', () => null, async () => { throw Error('Unexpected network'); }), {
    title: async () => title, credits: async () => ({ cast: withGallery ? Array.from({length:12}, (_,index) => ({id:index+1,name:`Fictional performer ${index+1}`,portrait:'',character:`Complete character name ${index+1}`,order:index})) : [], directors: [{ id: 525, name: 'Christopher Nolan' }] }), titleReviews: async () => [], images: async () => withGallery ? Array.from({length:10}, (_,index) => ({id:`image-${index}`,path:index<8?'/landscape-still.jpg':'/portrait-poster.jpg',kind:index<8?'still':'poster',width:index<8?1280:1000,height:index<8?720:1500})) : [], titleFriends: async () => ({ friends: [], average: null, ratedCount: 0, watchedCount: 0, recommendedCount: 0 }), options: async () => ({ stream: [], rent: [], buy: [] }), savedProviders: async () => [], cinemaStatus: async () => ({}), detectedCountry: async () => 'GB',
    favouriteRanking: async () => favourite ? [{ film: title, rank: 1 }] : [], setFavourite: async () => { favourite = !favourite; changes.push('favourite'); return favourite ? [{film:title,rank:1}] : []; },
    seasons: async () => [{ id: 1, number: 1, name: 'Season 1', episodes: [{ id: 11, number: 1, season: 1, name: 'Pilot', date: '2012-06-24', still: '', runtime: 60, overview: 'Public episode description.', watched }] }],
    movieRating: async () => rating,
    movieWatchHistory: async () => [],
    watchSoon: async () => [],
    showRating: async () => ({rating,recommendation:'neutral' as const}), rateShow: async (_uid: string, _owner: string, _show: number, value: number, _recommendation: 'recommend' | 'neutral' | 'avoid') => { rating = value; changes.push('show-rating'); },
    setEpisodeProgress: async () => { watched = !watched; changes.push('episode'); },
  });
  const owner = account({ id: 'fictional-owner', externalId: 'fictional-uid', username: 'Preview', country: { abbreviation: 'GB' } }, 'fictional-uid');
  const session: Session = { user: guest ? null : owner, identity: null, api, loading: false, error: '', local: true, signIn: async () => {}, join: async () => {}, provider: async () => {}, signOut: async () => {}, reset: async () => {}, reloadProfile: async () => {} };
  const render = async (id = 348, mediaKind = kind) => act(async () => root.render(createElement(runtime.SessionContext.Provider, { value: session }, createElement(runtime.TitlePage, { id, kind: mediaKind, mobile, revision: changes.length, actions: { open: (action: Action) => opens.push(action), saved: () => saved, save: async (_film: unknown, value: boolean) => { saved = value; changes.push('watchlist'); await render(); }, busyIds: new Set(), refresh: () => {}, toast: () => {} } }))));
  await render();
  return { dom, opens, changes, title, api, session, render, renderNode: async (content: React.ReactNode) => act(async () => root.render(createElement(runtime.SessionContext.Provider, {value:session},content))), click: async (selector: string) => act(async () => { (dom.window.document.querySelector(selector) as HTMLElement).click(); }), close: async () => { await act(async () => root.unmount()); dom.window.close(); } };
}

for (const kind of ['movie', 'show', 'person'] as const) {
  test(`only a signed-in ${kind} page imports a live preview, including after session restoration`, async () => {
    const t = await setup('movie', true);
    try {
      const identity = { uid: 'member', token: async () => 'fixture-token' };
      const user = account({ id: 'fixture', externalId: identity.uid, username: 'Fixture' }, identity.uid);
      const calls: { path: string; method?: string; auth: string | null }[] = [];
      const client = new FlixieApi('https://example.invalid', () => identity, async (url, init) => {
        const path = new URL(String(url)).pathname;
        calls.push({ path, method: init?.method, auth: new Headers(init?.headers).get('authorization') });
        if (init?.method === 'POST') return new Response(null, { status: path.endsWith('/905') ? 503 : 204 });
        if (path.endsWith('/credits')) return Response.json({ allCredits: [], crewCredits: [], knownForCredits: [] });
        const id = Number(path.split('/').at(-1));
        return Response.json({ id, name: 'Preview fixture', cataloguePreview: id !== 904 });
      });
      // Keep unrelated page services isolated, but exercise the real detail and import requests.
      const api = Object.assign(t.api, {
        title: client.title.bind(client), person: client.person.bind(client),
        personCredits: client.personCredits.bind(client), importViewedItem: client.importViewedItem.bind(client),
      });
      const actions = { saved: () => false, busyIds: new Set(), save: async () => {}, refresh() {}, open() {}, toast() {} };
      const render = (id: number, member: boolean, uid?: string) => t.renderNode(
        createElement(runtime.SessionContext.Provider, {
          value: { ...t.session, api, user: member ? user : null, identity: uid ? { uid } : null },
        }, kind === 'person' ? createElement(runtime.PersonPage, { id }) :
          createElement(runtime.TitlePage, { id, kind, revision: 0, actions })),
      );
      const writes = () => calls.filter(call => call.method === 'POST');
      await render(904, true, 'member'); // Already stored
      await render(905, false); // A public page may load before Firebase restores the session
      await render(905, false, 'member');
      await render(905, true, 'different-user');
      assert.deepEqual(writes(), []);
      assert.ok(calls.some(call => call.path.endsWith('/905')));
      // The verified viewer's season index also carries their progress.
      // An unresolved or mismatched identity must always get a public read.
      assert.ok(calls.every(call => call.auth === (kind === 'show' && call.path === '/shows/id/904'
        ? 'Bearer fixture-token' : null)));
      assert.ok(calls.filter(call => call.path.endsWith('/905')).every(call => call.auth === null));
      await render(905, true, 'member');
      await render(905, true, 'member');
      assert.deepEqual(writes(), [{ path: `/users/me/catalogue/${kind}/905`, method: 'POST', auth: 'Bearer fixture-token' }]);
      assert.match(t.dom.window.document.querySelector('h1')!.textContent!, /Preview fixture/);
      await render(906, true, 'member'); // Already signed in before visiting the next page
      assert.deepEqual(writes().map(call => call.path), [
        `/users/me/catalogue/${kind}/905`, `/users/me/catalogue/${kind}/906`,
      ]);
      assert.deepEqual(t.changes, []);
    } finally { await t.close(); }
  });
}

test('rated film and show actions display the owner’s score and retain their existing rating flow', async () => {
  for (const kind of ['movie', 'show'] as const) {
    const t = await setup(kind, false, 9);
    try {
      const button = t.dom.window.document.querySelector('.fx-title-rate')!;
      assert.equal(button.textContent, 'Your rating · 9/10');
      assert.match(button.getAttribute('aria-label')!, /Your rating: 9 out of 10/);
      await t.click('.fx-title-rate');
      assert.equal(t.opens.at(-1)?.type, kind === 'movie' ? 'log' : 'rate-show');
    } finally { await t.close(); }
  }
});

test('unrated members and guests keep the original rate action without a personal score', async () => {
  for (const kind of ['movie', 'show'] as const) for (const guest of [false, true]) {
    const t = await setup(kind, guest, null);
    try {
      assert.equal(t.dom.window.document.querySelector('.fx-title-rate')!.textContent, kind === 'movie' ? 'Rate & review' : 'Rate');
      assert(!t.dom.window.document.querySelector('.fx-title-rate')!.textContent!.includes('/10'));
    } finally { await t.close(); }
  }
});

test('saving a film rating refreshes the score without leaving the title page', async () => {
  const t = await setup('movie', false, 8);
  try {
    t.api.movieRating = async () => 9;
    t.changes.push('watch-saved'); await t.render();
    assert.equal(t.dom.window.document.querySelector('.fx-title-rate')!.textContent, 'Your rating · 9/10');
    t.api.movieRating = async () => null;
    t.changes.push('rating-cleared'); await t.render();
    assert.equal(t.dom.window.document.querySelector('.fx-title-rate')!.textContent, 'Rate & review');
  } finally { await t.close(); }
});

test('saving a show rating refreshes the personal score on the title page', async () => {
  const t = await setup('show');
  try {
    await t.click('.fx-title-rate');
    const action = t.opens.at(-1)!;
    assert.equal(action.type, 'rate-show');
    await t.renderNode(createElement(runtime.ShowRating, { film: t.title, onClose() {}, onSaved() {} }));
    await t.click('input[value="6"]');
    const grid = t.dom.window.document.querySelector('.fx-watch-rating-grid')!;
    assert.equal(t.dom.window.document.querySelector('.fx-watch-score')?.getAttribute('aria-label'), '6 out of 10');
    assert.deepEqual([...grid.previousElementSibling!.children].map(label => label.textContent), ['1 = Not for me', '10 = Loved it']);
    assert.equal(grid.nextElementSibling, null, 'No sentiment labels below the second row');
    await t.click('input[value="9"]');
    await act(async () => t.dom.window.document.querySelector('form')!.dispatchEvent(new t.dom.window.Event('submit', { bubbles: true, cancelable: true })));
    assert(t.changes.includes('show-rating'));
    await t.render();
    assert.equal(t.dom.window.document.querySelector('.fx-title-rate')!.textContent, 'Your rating · 9/10');
  } finally { await t.close(); }
});

test('late rating replies cannot show another account’s or another title’s score', async () => {
  const t = await setup('show');
  let finish!: (value: { rating: number | null; recommendation: 'neutral' }) => void;
  try {
    t.api.showRating = () => new Promise<{ rating: number | null; recommendation: 'neutral' }>(resolve => { finish = resolve; });
    t.changes.push('reload'); await t.render();
    const previousTitle = finish;
    await t.render(349);
    await act(async () => previousTitle({ rating: 10, recommendation: 'neutral' }));
    assert.equal(t.dom.window.document.querySelector('.fx-title-rate')!.textContent, 'Rate');
    await act(async () => finish({ rating: 7, recommendation: 'neutral' }));
    assert.equal(t.dom.window.document.querySelector('.fx-title-rate')!.textContent, 'Your rating · 7/10');
    t.changes.push('reload'); await t.render(349);
    const previousAccount = finish;
    t.session.user = { ...t.session.user!, id: 'other-owner', externalId: 'other-uid' };
    await t.render(349);
    await act(async () => previousAccount({ rating: 10, recommendation: 'neutral' }));
    assert.equal(t.dom.window.document.querySelector('.fx-title-rate')!.textContent, 'Rate');
    t.session.user = null; await t.render(349);
    await act(async () => finish({ rating: 9, recommendation: 'neutral' }));
    assert.equal(t.dom.window.document.querySelector('.fx-title-rate')!.textContent, 'Rate');
  } finally { await t.close(); }
});

test('a failed personal-rating read can be retried without blocking the title or rating action', async () => {
  const t = await setup('movie', false, 8);
  try {
    t.api.movieRating = async () => { throw Error('Fictional rating failure'); };
    t.changes.push('reload'); await t.render();
    assert(t.dom.window.document.querySelector('h1'));
    assert.equal(t.dom.window.document.querySelector('.fx-title-rate')!.textContent, 'Rate & review');
    assert.match(t.dom.window.document.querySelector('[role="alert"]')!.textContent!, /Your rating could not be loaded/);
    await t.click('.fx-title-rate'); assert.equal(t.opens.at(-1)?.type, 'log');
    t.api.movieRating = async () => 8;
    await t.click('.fx-detail-lower .fx-error button');
    assert.equal(t.dom.window.document.querySelector('.fx-title-rate')!.textContent, 'Your rating · 8/10');
    assert.equal(t.dom.window.document.querySelector('[role="alert"]'), null);
  } finally { await t.close(); }
});

test('movie friends opens the matching activity, score group and searchable private directory', async () => {
  const t = await setup('movie');
  const doc = t.dom.window.document;
  try {
    const rows = [
      { userId: 'a', username: 'Ada', rating: 10, watchCount: 3, recommends: true, favorited: true, profileBadges: ['OG_USER'] },
      { userId: 'b', username: 'Bryn', rating: 9, reviewSnippet: 'hidden spoiler' },
      { userId: 'c', username: 'Cal', rating: 10, onWatchlist: true },
      { userId: 'd', username: 'Dee', onWatchlist: true },
      { userId: 'e', username: 'Eve', rating: 8, watched: true },
    ];
    t.api.titleFriends = async () => friendOpinions({ friends: [...rows, rows[0]] });
    t.changes.push('new activity');
    await t.render();
    const area = doc.querySelector('#title-friends')!;
    const dialog = () => doc.querySelector('dialog[open]')!;
    const close = () => t.click('dialog[open] [aria-label="Close"]');
    assert.match(area.textContent!, /9.3\/10.*From 4 ratings/);
    assert.match(area.textContent!, /See all 5 friends/);
    assert.equal(area.querySelector('.fx-movie-people'), null);
    assert.deepEqual([...area.querySelectorAll('.fx-movie-signals button > span:first-of-type')].map(e => e.textContent),
      ['1 recommends it', '1 favourited it', '1 rewatched it', 'On 2 watchlists']);
    await t.click('.fx-movie-signals li:nth-child(3) button');
    assert.equal(dialog().querySelectorAll('li').length, 1);
    assert.match(dialog().textContent!, /Watched 3 times/);
    assert.equal(dialog().querySelector('a')?.getAttribute('href'), '/app/profiles/a');
    assert.equal(dialog().querySelector('.fx-avatar')?.getAttribute('data-badges'), 'OG_USER');
    await close();
    await t.click('.fx-movie-signals li:nth-child(4) button');
    assert.deepEqual([...dialog().querySelectorAll('li strong')].map(e => e.textContent), ['Cal', 'Dee']);
    assert.match(dialog().querySelector('li:last-child')!.textContent!, /Unrated/);
    await close();
    await t.click('.fx-movie-average button');
    assert.equal(area.querySelector('.fx-movie-signals'), null);
    assert.deepEqual([...area.querySelectorAll('.fx-movie-grades li')].map(e =>
      [e.querySelector('.fx-grade-link')?.textContent, e.querySelector('.fx-grade-count')?.textContent?.trim()]),
      [['10/10','2 friends'], ['9/10','1 friend'], ['8/10','1 friend'], ['Unrated','1 friend']]);
    assert.equal(area.querySelector('.fx-grade-link')?.getAttribute('aria-label'), '10/10, 2 friends');
    assert.equal(area.querySelector('.fx-grade-faces a')?.getAttribute('href'), '/app/profiles/a');
    await t.click('.fx-grade-link');
    assert.equal(dialog().querySelectorAll('li').length, 2);
    const search = dialog().querySelector('input')!;
    async function find(value: string) {
      Object.getOwnPropertyDescriptor(t.dom.window.HTMLInputElement.prototype, 'value')!.set!.call(search, value);
      await act(async () => search.dispatchEvent(new t.dom.window.Event('input', { bubbles: true })));
    }
    await find('bRy');
    assert.match(dialog().textContent!, /No matches/);
    const select = dialog().querySelector('select')!;
    select.value = 'All friends';
    await act(async () => select.dispatchEvent(new t.dom.window.Event('change', { bubbles: true })));
    assert.equal(dialog().querySelectorAll('li').length, 1);
    assert.match(dialog().textContent!, /Bryn/);
    assert.doesNotMatch(dialog().textContent!, /hidden spoiler/);
    await close();
    await t.click('.fx-movie-average button');
    assert(area.querySelector('.fx-movie-signals'));
    await t.click('.fx-movie-all');
    assert.equal(dialog().querySelectorAll('li').length, 5);
    t.session.user = null;
    await t.render();
    assert.equal(dialog(), null);
    assert.equal(doc.querySelector('.fx-movie-friends'), null);
    assert.equal(doc.body.style.overflow, '');
  } finally { await t.close(); }
});

test('unrated activity and small groups stay readable without inventing a score', async () => {
  const t = await setup('movie');
  try {
    t.api.titleFriends = async () => friendOpinions({ friends: [
      {userId: 'a', username: 'Alex', watched: true}, {userId: 'b', username: 'Blair', favorited: true},
    ] });
    t.changes.push('saves');
    await t.render();
    const area = t.dom.window.document.querySelector('#title-friends')!;
    assert.match(area.textContent!, /No ratings yet/);
    assert.equal(area.querySelectorAll('li').length, 2);
    assert.equal(area.querySelector('.fx-movie-average button'), null);
    assert.equal(area.querySelector('.fx-friend-rating'), null);
  } finally { await t.close(); }
});

test('mobile film guests get favourite, share and a single app link before viewing options', async () => {
  const t = await setup('movie', true, null, false, true);
  try {
    const doc = t.dom.window.document;
    const order = ['.fx-film-pair','.fx-open-app','.fx-film-viewing'];
    const rows = [...doc.querySelectorAll(order.join(','))];
    assert.equal(rows.length, order.length);
    order.forEach((selector, index) => assert(rows[index].matches(selector), selector));
    assert.equal(doc.querySelector('.fx-open-app')!.getAttribute('href'), 'flixie:///movies/348?source=shared_link');
    assert.deepEqual([...doc.querySelectorAll('.fx-film-pair button')].map(b=>b.textContent), ['Rate & log','Save for later','Share']);
    await t.click('.fx-breadcrumb .fx-title-favourite');
    assert.equal(t.opens.at(-1)?.type,'login');
    assert.deepEqual(t.changes, []);
  } finally { await t.close(); }
});

test('mobile film members see both action rows and the app link before country-specific viewing options', async () => {
  const t = await setup('movie', false, 9, false, true);
  try {
    const events:string[]=[];
    const analytics=runtime.websiteAnalytics();
    await analytics.choose('accepted');
    analytics.capture=(name:string)=>events.push(name);
    const doc = t.dom.window.document;
    const detail = doc.querySelector('.fx-film-detail')!;
    assert.match(detail.querySelector(':scope > .fx-title-artwork img')!.getAttribute('src')!, /actual-landscape/);
    assert.match(detail.querySelector(':scope > .fx-poster')!.getAttribute('src')!, /portrait/);
    assert(doc.querySelector('.fx-cinematic-title > .fx-breadcrumb .fx-title-home'));
    assert(doc.querySelector('.fx-cinematic-title > .fx-breadcrumb .fx-trailer-play'));
    assert.equal(detail.querySelector('.fx-detail-heading .fx-tagline')!.textContent, 'In space no one can hear you scream.');
    const pair = doc.querySelector('.fx-film-pair')!;
    assert.equal(pair.firstElementChild!.textContent, 'Rate & log');
    assert.equal(detail.querySelector('.fx-personal-score')!.textContent, 'Your rating · 9/10');
    assert.equal(pair.lastElementChild!.textContent, 'Watchlist');
    const more = pair.nextElementSibling!;
    assert(more.matches('.fx-film-more'));
    assert(more.firstElementChild!.matches('.fx-title-favourite'));
    assert(more.querySelector('.fx-add-to-lists'));
    assert(more.querySelector('.fx-title-together'));
    assert(doc.querySelector('.fx-breadcrumb .fx-title-share'));
    await t.click('.fx-mobile-plan');
    assert.deepEqual(t.opens.at(-1), {type:'plan-film', film:t.title});
    const app = doc.querySelector('.fx-film-controls + .fx-open-app')!;
    assert.equal(app.textContent, 'Open in the Flixie app');
    const viewing = app.nextElementSibling!.querySelector('.fx-film-viewing')!;
    assert.equal(viewing.getAttribute('aria-label'), 'Where to watch');
    assert.equal(doc.querySelectorAll('.fx-provider-overview').length, 1);
    assert.match(viewing.textContent!, /No listings yet/);
    await t.click('.fx-title-rate');
    assert.deepEqual(t.opens.at(-1), {type:'log',film:t.title});
    assert.deepEqual(t.changes, []);
    await t.click('.fx-title-watchlist');
    assert.equal(pair.lastElementChild!.textContent, 'Saved');
    await t.click('.fx-title-watchlist');
    assert.equal(pair.lastElementChild!.getAttribute('aria-pressed'), 'false');
    assert.equal(events.filter(name=>name==='website_watchlist_clicked').length,1,'removal is not a save attempt');
    await t.click('.fx-title-favourite');
    assert.deepEqual(t.changes, ['watchlist','watchlist','favourite']);
    const rental = {id:2,providerName:'Apple TV'};
    Object.assign(t.api, {
      options: async () => ({stream:[{id:8,providerName:'Netflix'}],rent:[rental],buy:[rental]}),
      cinemaStatus: async () => ({region:'GB',source:'TMDB now playing',inCinemas:true,checkedAt:new Date().toISOString()}),
    });
    await t.click('.fx-film-country');
    await act(async () => [...doc.querySelectorAll<HTMLButtonElement>('.fx-country-list button')]
      .find(button => button.textContent === 'Canada')!.click());
    assert.deepEqual([...doc.querySelectorAll('.fx-film-offer strong')].map(e=>e.textContent), ['Stream','Rent or buy']);
    await t.click('.fx-film-offer');
    const options = t.opens.at(-1);
    assert(options?.type === 'options' && options.viewing?.country === 'CA');
    await act(async () => options.viewing!.chooseCountry('GB'));
    assert.equal(doc.querySelector('.fx-film-offer strong')!.textContent,'In cinemas');
    assert.equal(t.session.user?.country, 'GB');
  } finally { await t.close(); }
});

for (const kind of ['show', 'movie'] as const) {
  for (const mobile of [true, false]) {
    test((mobile ? 'mobile' : 'desktop') + ' ' + kind + ' displays one live Picks card after viewing options', async () => {
      const originalFetch = globalThis.fetch;
      const t = await setup(kind, !mobile, null, false, mobile);
      try {
        const doc = t.dom.window.document;
        const post = flixiePicks[0];
        const reads: string[] = [];
        const ids = kind === 'show' ? {showIds:[348]} : {movieIds:[348]};
        let withdrawn = false;
        globalThis.fetch = async (url, init) => {
          assert.equal(init?.credentials, 'omit');
          reads.push(new URL(String(url)).pathname);
          return Response.json({ items: withdrawn ? [] : ['new-pick','also-featured'].map(slug => ({
            ...ids, post:{...post, slug, title:slug, films:pickCoverFilms(post)}
          })) });
        };
        Object.defineProperty(doc, 'visibilityState', { value:'visible' });
        const refresh = () => act(async () => { doc.dispatchEvent(new t.dom.window.Event('visibilitychange')); });
        await refresh();
        assert.deepEqual(reads,[kind === 'show' ? '/picks/links/shows' : '/picks/links/movies']);
        const section = doc.querySelector('nav[aria-label="Flixie Picks"]');
        assert(section);
        assert.equal(section.previousElementSibling?.getAttribute('aria-label'),'Where to watch');
        assert.equal(doc.querySelectorAll('.fx-film-pick').length,1);
        assert.equal(doc.querySelectorAll('.fx-related .fx-guide-navigation').length,0);
        assert.equal(section.querySelectorAll('.fx-film-pick-art img').length,4);
        assert.deepEqual([...section.querySelectorAll('a')].map(a=>a.getAttribute('href')),
          ['/picks-reader?post=new-pick','/picks-reader?post=also-featured']);
        if (kind === 'show') assert(doc.querySelector('#title-episodes'));
        withdrawn = true;
        await refresh();
        assert.equal(doc.querySelector('.fx-film-picks'),null);
        assert(doc.querySelector('[aria-label="Where to watch"]'));
      } finally {
        globalThis.fetch = originalFetch;
        await t.close();
      }
    });
  }
}

for (const kind of ['movie','show'] as const) {
  test('mobile ' + kind + ' saves to Watchlist and waits for a friend and confirmation before sending', async () => {
    const t = await setup(kind, false, null, false, true);
    try {
      const doc = t.dom.window.document;
      const requests: unknown[] = [];
      Object.assign(t.api, {
        assertIdentity: () => {},
        closeDirectory: async () => ({friends:[{id:'maya', firstName:'Maya',username:'maya',avatar:{},profileBadges:['OG_USER']}]}),
        pairCollection: async () => ({pending:[],agreed:[],together:[]}),
        changePair: async (uid: string, who: string, request: {film: typeof t.title; draft: string; note: string}) => {
          assert(request.draft);
          requests.push([uid,who,request.film.kind,request.film.id,request.note]);
        },
      });
      await t.click('.fx-title-together');
      assert.deepEqual(t.changes,['watchlist']);
      const send = () => doc.querySelector<HTMLButtonElement>('.fx-title-pair-picker .fx-primary')!;
      assert(send().disabled);
      await t.click('.fx-pair-person');
      assert.deepEqual(requests, []);
      assert(!send().disabled);
      await t.click('.fx-title-pair-picker .fx-primary');
      assert.deepEqual(requests,[['fictional-uid','maya',kind,348,'']]);
      assert.equal(doc.querySelector('.fx-title-pair-picker'),null);
    } finally { await t.close(); }
  });
}

test('a mobile rewatch opens a new log and the previous watch links to the diary', async () => {
  const t = await setup('movie', false, 8, false, true);
  try {
    Object.assign(t.api, {movieWatchHistory: async () => [{id:'watch-id',rating:8,watchedAt:'2026-12-26',recommended:true}]});
    t.changes.push('refresh');
    await t.render();
    const doc = t.dom.window.document;
    assert.equal(doc.querySelector('.fx-title-history')?.getAttribute('href'), '/app/diary?entry=watch-id');
    assert.match(doc.querySelector('.fx-title-history')!.textContent!, /Watched once.*8\/10.*26 Dec 2026/);
    assert.equal(doc.querySelector('.fx-title-rate')?.textContent, 'Log again');
    await t.click('.fx-title-rate');
    assert.deepEqual(t.opens.at(-1), {type:'log',film:t.title});
    Object.assign(t.api, {assertIdentity:()=>{}, priority:async (id:number,value:boolean) => t.changes.push('soon:'+id+':'+value)});
    await t.click('.fx-title-watchlist');
    await t.click('.fx-title-soon');
    assert.equal(doc.querySelector('.fx-title-soon')?.getAttribute('aria-pressed'), 'true');
    assert.equal(t.changes.at(-1),'soon:348:true');
  } finally { await t.close(); }
});

test('an episode shortcut retries a failed save and follows the season list when the change is undone', async () => {
  const t = await setup('show', false, null, false, true);
  try {
    const doc = t.dom.window.document;
    const save = t.api.setEpisodeProgress;
    Object.assign(t.api, {setEpisodeProgress: async () => { throw Error('Unable to mark episode'); }});
    await t.click('.fx-title-episode');
    assert.match(doc.querySelector('.fx-film-controls [role=alert]')!.textContent!, /Unable to mark/);
    assert.equal(doc.querySelector('.fx-episode-list button')?.getAttribute('aria-pressed'),'false');
    Object.assign(t.api, {setEpisodeProgress:save});
    await t.click('.fx-title-episode');
    assert.equal(doc.querySelector('.fx-film-pair .fx-title-rate')?.textContent,'Rate show');
    await t.click('.fx-episode-list button');
    assert(doc.querySelector('.fx-film-pair .fx-title-episode'));
    assert.deepEqual(t.changes,['episode','episode']);
  } finally { await t.close(); }
});

test('a mobile TV page retains its show rating and season actions', async () => {
  const t = await setup('show', false, 8, false, true);
  try {
    const doc = t.dom.window.document;
    assert.equal(doc.querySelector('.fx-title-episode')?.getAttribute('aria-label'), 'Mark season 1 episode 1 watched');
    assert.equal(doc.querySelector('.fx-film-more .fx-title-rate')?.textContent, 'Your 8/10');
    await t.click('.fx-title-episode');
    assert.deepEqual(t.changes,['episode']);
    assert.equal(doc.querySelector('.fx-episode-list button')?.getAttribute('aria-pressed'), 'true');
    assert.equal(doc.querySelector('.fx-title-episode'), null);
    assert.equal(doc.querySelector('.fx-film-pair .fx-title-rate')?.textContent, 'Your 8/10');
    assert(doc.querySelector('.fx-film-pair .fx-title-watchlist'));
    await t.click('.fx-title-rate');
    assert.equal(t.opens.at(-1)?.type, 'rate-show');
    assert(t.dom.window.document.querySelector('#title-episodes'));
  } finally { await t.close(); }
});

for(const kind of ['movie','show'] as const) for (const mobile of [false,true]) {
 test('signed-in '+kind+' list picker loads on demand and writes the selected media type on '+(mobile?'mobile':'desktop'),async()=>{
  const t=await setup(kind,false,null,false,mobile);
  try{
   const doc=t.dom.window.document;
   const calls:string[]=[];
   Object.assign(t.api,{assertIdentity:()=>{},profileLists:async()=>[{id:'list',canEdit:true,name:'Film club'}],
    request:async(path:string,init:{body?:{movieIds:number[];showIds:number[]}})=>{
     calls.push(path);
     if(!init.body)return {listIds:[]};
     assert.deepEqual(init.body,kind==='show'?{movieIds:[],showIds:[348]}:{movieIds:[348],showIds:[]});
     return {items:[{listId:'list',[kind+'Id']:348}]};
    }});
   assert.equal(doc.querySelector('dialog'),null);
   await t.click('.fx-add-to-lists');await t.click('.fx-list-sheet input[type="checkbox"]');
   await t.click('.fx-list-sheet .fx-primary');
   assert.deepEqual(calls,['/users/fictional-owner/lists/containing/'+kind+'/348','/users/fictional-owner/lists/list/items']);
   assert.equal(doc.querySelector('.fx-list-sheet'),null);
  }finally{await t.close()}
 });
}

test('mobile title actions retain movie watchlist, favourite, review, provider and score-info outcomes', async () => {
  const t = await setup('movie');
  try {
    const doc = t.dom.window.document;
    assert.equal(doc.querySelectorAll('h1').length, 1);
    assert.equal(doc.querySelector('.fx-title-home')!.getAttribute('aria-label'), 'Home');
    assert.equal(doc.querySelector('.fx-title-home')!.getAttribute('href'), '/app');
    assert.match(doc.querySelector('.fx-title-artwork source')!.getAttribute('srcset')!, /actual-landscape/);
    assert.match(doc.querySelector('.fx-poster')!.getAttribute('src')!, /portrait/);
    await act(async () => doc.querySelector('.fx-title-artwork img')!.dispatchEvent(new t.dom.window.Event('error')));
    assert.equal(doc.querySelector('.fx-title-artwork'), null, 'failed landscape artwork falls back to the app ground');
    assert.equal(doc.querySelector('.fx-person-name')!.getAttribute('href'), '/people/525');
    await t.click('.fx-title-watchlist'); assert(t.changes.includes('watchlist')); assert.equal(doc.querySelector('.fx-title-watchlist')!.getAttribute('aria-pressed'), 'true');
    await t.click('.fx-title-favourite'); assert(t.changes.includes('favourite')); assert.equal(doc.querySelector('.fx-title-favourite')!.getAttribute('aria-pressed'), 'true');
    await t.click('.fx-title-rate'); assert.equal(t.opens.at(-1)?.type, 'log');
    assert.equal(doc.querySelector('.fx-title-options'), null);
    await t.click('.fx-provider-overview-heading button'); assert.equal(t.opens.at(-1)?.type, 'options');
    await t.click('.fx-title-rating-info'); assert(doc.querySelector('dialog[open]')); assert.match(doc.querySelector('dialog')!.textContent!, /wider community/);
  } finally { await t.close(); }
});

test('cinematic movie pages retain every section and gallery action, with one review entry and honest private empty states', async () => {
  const t = await setup('movie', false, null, true);
  try {
    const doc = t.dom.window.document;
    assert.equal(doc.querySelectorAll('h1').length, 1);
    assert.equal(doc.querySelectorAll('.fx-provider-overview').length, 1);
    assert.equal(doc.querySelectorAll('.fx-title-rate').length, 1);
    assert.match(doc.querySelector('.fx-title-about')!.textContent!, /A real synopsis/);
    assert.match(doc.querySelector('#title-friends')!.textContent!, /Only visible to you.*Be the first in your circle/s);
    assert.equal(doc.querySelectorAll('.fx-friend-opinions li').length, 0);
    for (const link of doc.querySelectorAll<HTMLAnchorElement>('.fx-title-section-links a')) assert(doc.querySelector(link.hash));
    assert(doc.querySelector('.fx-open-app'));
    assert(doc.querySelector('.fx-download-prompt a.fx-store-apple'));
    assert(doc.querySelector('.fx-download-prompt a.fx-store-google'));
    assert(doc.querySelector('.fx-related'));
    assert.equal(doc.querySelectorAll('.fx-cast-member').length, 10);
    await act(async () => [...doc.querySelectorAll<HTMLButtonElement>('#title-cast button')].find(button => button.textContent?.includes('Show more cast'))!.click());
    assert.equal(doc.querySelectorAll('.fx-cast-member').length, 12);
    assert.match(doc.querySelector('#title-cast')!.textContent!, /Complete character name 12/);
    assert.equal(doc.querySelectorAll('.fx-photo-thumb').length, 6);
    const firstStill = doc.querySelector<HTMLImageElement>('.fx-photo-thumb img')!;
    await act(async () => firstStill.dispatchEvent(new t.dom.window.Event('load')));
    assert.equal(firstStill.getAttribute('data-loading'), 'false', 'loaded gallery artwork is revealed');
    await act(async () => [...doc.querySelectorAll<HTMLButtonElement>('#title-photos button')].find(button => button.textContent?.includes('Show more stills'))!.click());
    assert.equal(doc.querySelectorAll('.fx-photo-thumb').length, 8);
    await act(async () => [...doc.querySelectorAll<HTMLButtonElement>('.fx-photo-filters button')].find(button => button.textContent?.includes('Posters'))!.click());
    assert.equal(doc.querySelectorAll('.fx-photo-thumb').length, 2);
    await t.click('.fx-photo-thumb');
    assert.match(doc.querySelector('dialog[open]')!.textContent!, /Poster 1 of 2/);
    assert.match(doc.querySelector('.fx-photo-viewer img')!.getAttribute('src')!, /portrait-poster/);
    await act(async () => doc.querySelector('.fx-photo-viewer img')!.dispatchEvent(new t.dom.window.Event('load')));
    assert.equal(doc.querySelector('.fx-photo-viewer img')!.getAttribute('data-loading'), 'false');
    await t.click('.fx-photo-navigation button:last-child');
    assert.match(doc.querySelector('dialog[open]')!.textContent!, /Poster 2 of 2/);
    await t.click('dialog button[aria-label="Close"]');
    assert.equal(doc.querySelector('dialog'), null);
    assert.match(doc.querySelector('#title-reviews')!.textContent!, /No public reviews yet/);
    await t.click('.fx-write-review');
    const review = t.opens.at(-1)!;
    assert.equal(review.type, 'log');
    if (review.type === 'log') assert.equal(review.film.id, 348);
  } finally { await t.close(); }
});

test('guest cinematic review entry opens sign-in without revealing a private friends feed', async () => {
  const t = await setup('movie', true);
  try {
    assert.equal(t.dom.window.document.querySelector('.fx-friend-privacy'), null);
    assert.equal(t.dom.window.document.querySelector('.fx-friend-opinions'), null);
    await t.click('.fx-write-review');
    assert.equal(t.opens.at(-1)?.type, 'login');
    assert.equal(t.changes.length, 0);
  } finally { await t.close(); }
});

test('show keeps episode tracking and spoiler controls; guests see public episode details and sign-in gates', async () => {
  for (const guest of [false, true]) {
    const t = await setup('show', guest);
    try {
      const doc = t.dom.window.document;
      await t.click('.fx-title-rate'); assert.equal(t.opens.at(-1)?.type, guest ? 'login' : 'rate-show');
      assert.equal(doc.querySelector('.fx-title-home')!.getAttribute('href'), guest ? '/' : '/app');
      assert(doc.querySelector('a[href="#title-episodes"]'));
      const spoilers = doc.querySelector('input[type="checkbox"]') as HTMLInputElement;
      assert.equal(spoilers.checked, true);
      await t.click('input[type="checkbox"]');
      assert.equal(doc.querySelector('.fx-episode-copy h3')!.textContent, 'Episode 1');
      await t.click('input[type="checkbox"]');
      assert.match(doc.querySelector('.fx-episode-copy')!.textContent!, /Pilot/);
      await t.click('.fx-episode-list button');
      if (guest) { assert.equal(t.opens.at(-1)?.type, 'login'); assert.equal(t.changes.length, 0); }
      else { assert(t.changes.includes('episode')); assert.equal(doc.querySelector('.fx-episode-list button')!.getAttribute('aria-pressed'), 'true'); }
    } finally { await t.close(); }
  }
});


test('show rating loads the current value, preserves the draft on failure, and saves once', async () => {
  const t = await setup('show'); let saved = false, attempts = 0;
  t.api.rateShow = async (_uid, _owner, _show, rating, recommendation) => { attempts++; assert.equal(rating,9); assert.equal(recommendation,'avoid'); if(attempts===1) throw Error('Fictional save failure'); };
  try {
    await t.renderNode(createElement(runtime.ShowRating,{film:t.title,onClose(){},onSaved(){saved=true;}}));
    const doc=t.dom.window.document;
    assert(doc.querySelector('dialog.fx-mobile-task[open]'));
    assert((doc.querySelector('input[value="8"]') as HTMLInputElement).checked);
    await t.click('input[value="9"]');
    await act(async()=>[...doc.querySelectorAll('button')].find(b=>b.textContent==='No')!.click());
    await act(async()=>doc.querySelector('form')!.dispatchEvent(new t.dom.window.Event('submit',{bubbles:true,cancelable:true})));
    assert.match(doc.querySelector('[role="alert"]')!.textContent!,/Fictional save failure/); assert(!saved);
    assert((doc.querySelector('input[value="9"]') as HTMLInputElement).checked);
    await act(async()=>{const form=doc.querySelector('form')!;form.dispatchEvent(new t.dom.window.Event('submit',{bubbles:true,cancelable:true}));form.dispatchEvent(new t.dom.window.Event('submit',{bubbles:true,cancelable:true}));});
    assert(saved);assert.equal(attempts,2);
  }finally{await t.close();}
});

test('show rating transport uses the captured account and validates input, response identity and session changes',async()=>{
  let uid='fixture-uid';const requests:{url:string;body:unknown}[]=[];
  const api=new FlixieApi('http://127.0.0.1:0',()=>({uid,token:async()=> 'fixture-token'}),async(url,options)=>{requests.push({url:String(url),body:JSON.parse(String(options?.body))});return new Response(JSON.stringify(null),{status:200,headers:{'Content-Type':'application/json'}});});
  assert.deepEqual(await api.showRating(uid,'fixture-owner',15621),{rating:null,recommendation:'neutral'});
  await api.rateShow(uid,'fixture-owner',15621,9,'recommend');
  assert(requests[0].url.endsWith('/shows/15621/user/rating'));assert.deepEqual(requests[1].body,{userId:'fixture-owner',rating:9,recommendation:'recommend'});
  await assert.rejects(()=>api.rateShow(uid,'fixture-owner',15621,11,'recommend'));assert.equal(requests.length,2);
  const captured=uid;uid='different-account';await assert.rejects(()=>api.rateShow(captured,'fixture-owner',15621,9,'recommend'));assert.equal(requests.length,2);
  let responseOwner='fixture-owner';
  const checked=new FlixieApi('http://127.0.0.1:0',()=>({uid,token:async()=> 'fixture-token'}),async()=>new Response(JSON.stringify({userId:responseOwner,showId:15621,rating:9,recommendation:'avoid'}),{status:200,headers:{'Content-Type':'application/json'}}));
  assert.deepEqual(await checked.showRating(uid,'fixture-owner',15621),{rating:9,recommendation:'avoid'});
  responseOwner='someone-else';
  await assert.rejects(()=>checked.showRating(uid,'fixture-owner',15621),/Your rating could not be loaded/);
});

test('movie rating transport reads only the captured owner and title and rejects invalid scores', async () => {
  let uid = 'fixture-uid';
  let response: unknown = { userId: 'fixture-owner', movieId: 348, rating: 8 };
  const requests: { url: string; body: unknown; authorization: string | null; signal: AbortSignal | null | undefined }[] = [];
  const api = new FlixieApi('http://127.0.0.1:0', () => ({ uid, token: async () => 'fixture-token' }), async (url, options) => {
    requests.push({ url: String(url), body: JSON.parse(String(options?.body)), authorization: new Headers(options?.headers).get('Authorization'), signal: options?.signal });
    return new Response(JSON.stringify(response), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  const controller = new AbortController();
  assert.equal(await api.movieRating(uid, 'fixture-owner', 348, controller.signal), 8);
  assert.equal(requests[0].url, 'http://127.0.0.1:0/movies/348/user/rating');
  assert.deepEqual(requests[0].body, { userId: 'fixture-owner' });
  assert.equal(requests[0].authorization, 'Bearer fixture-token');
  assert.equal(requests[0].signal, controller.signal);
  response = null;
  assert.equal(await api.movieRating(uid, 'fixture-owner', 348), null);
  for (const invalid of [
    { userId: 'someone-else', movieId: 348, rating: 8 },
    { userId: 'fixture-owner', movieId: 349, rating: 8 },
    ...[null, 0, 11, 8.5].map(rating => ({ userId: 'fixture-owner', movieId: 348, rating })),
  ]) {
    response = invalid;
    await assert.rejects(() => api.movieRating(uid, 'fixture-owner', 348), /Your rating could not be loaded/);
  }
  const count = requests.length;
  uid = 'different-account';
  await assert.rejects(() => api.movieRating('fixture-uid', 'fixture-owner', 348));
  assert.equal(requests.length, count);
});

test('a show shares its title and season index, loads only the selected episodes and expands cast on demand', async () => {
  const t = await setup('show', true);
  try {
    const paths: string[] = [];
    const active = {uid:'fictional-uid', token:async () => 'fixture-token'};
    const client = new FlixieApi('https://example.invalid', () => active, async (url, init) => {
      const {pathname, searchParams} = new URL(String(url));
      paths.push(pathname);
      if (pathname === '/shows/id/1416') {
        assert.equal(searchParams.get('seasonIndex'),'true');
        assert.equal(searchParams.get('userId'),'fixture');
        assert.equal(init?.cache,'no-store');
        assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer fixture-token');
        return Response.json({id:1416,title:'Grey’s Anatomy',seasons:[1,2].map(n=>({
          id:100+n,showId:1416,seasonNumber:n,episodeCount:2,episodesPending:true,
          progress:n===1?[{episodeId:11,episodeNumber:1,watched:true}]:[],
        }))});
      }
      assert.equal(new Headers(init?.headers).get('Authorization'), null);
      if (pathname.endsWith('/credits')) {
        const preview = searchParams.get('preview') === 'true';
        return Response.json({castCount:31,cast:Array.from({length:preview?10:31},(_,i)=>({id:i+1,name:'Performer '+i}))});
      }
      const n = Number(pathname.split('/').at(-1));
      return Response.json({id:100+n,showId:1416,seasonNumber:n,episodes:[1,2].map(i=>({
        id:10*n+i,showId:1416,seasonNumber:n,episodeNumber:i,airDate:'2020-04-02',name:'Episode '+i,
      }))});
    });
    Object.assign(t.api, {title:client.title.bind(client),seasons:client.seasons.bind(client),
      seasonEpisodes:client.seasonEpisodes.bind(client),credits:client.credits.bind(client)});
    Object.assign(t.session,{identity:{uid:active.uid},user:account({id:'fixture',externalId:active.uid},active.uid)});
    await t.render(1416,'show');
    const doc=t.dom.window.document;
    assert.equal(doc.querySelector('#title-episodes li button')?.getAttribute('aria-pressed'),'true');
    assert.equal(doc.querySelectorAll('#title-cast a').length,10);
    assert.match(doc.querySelector('#title-cast')!.textContent!,/31 cast members/);
    assert.equal(paths.filter(path=>path.startsWith('/shows/id/')).length,1);
    assert.deepEqual(paths.filter(path=>path.includes('/seasons/')), ['/shows/1416/seasons/1']);
    const select=doc.querySelector<HTMLSelectElement>('#title-episodes select')!;
    await act(async()=>{select.value='2';select.dispatchEvent(new t.dom.window.Event('change',{bubbles:true}));});
    assert.equal(doc.querySelector('#title-episodes li button')?.getAttribute('aria-pressed'),'false');
    assert.deepEqual(paths.filter(path=>path.includes('/seasons/')), ['/shows/1416/seasons/1','/shows/1416/seasons/2']);
    assert.equal(paths.filter(path=>path.startsWith('/shows/id/')).length,1);
    assert.equal(paths.filter(path=>path.endsWith('/credits')).length,1);
    await t.click('#title-cast button');
    assert.equal(doc.querySelectorAll('#title-cast a').length,30);
    assert.equal(paths.filter(path=>path.endsWith('/credits')).length,2);
  } finally { await t.close(); }
});

for (const kind of ['movie', 'show'] as const) {
  test(`${kind} reviews switch from the public preview to every member review and back on sign-out`, async () => {
    const t = await setup(kind, true);
    try {
      const id = kind === 'movie' ? 1368337 : 76331;
      const member = { uid: 'fixture-uid', token: async () => 'fixture-token' };
      const user = account({ id: 'fixture', externalId: member.uid, username: 'Fixture' }, member.uid);
      const calls: string[] = [];
      const rows = Array.from({ length: kind === 'movie' ? 3 : 7 }, (_, index) => ({
        id: 'review-' + index, title: 'Review ' + index, body: 'Fixture text ' + index,
        containsSpoilers: index === 1, rating: 8, createdAt: new Date(2026, 11, index + 1).toISOString(),
        user: { id: index ? 'alex' : 'kit', username: index ? 'Alex' : 'Kit',
          profileBadges: [{ badge: 'OG_USER' }], firstName: 'Hidden fixture name' },
      }));
      const client = new FlixieApi('https://example.invalid', () => member, async (url, init) => {
        const path = new URL(String(url)).pathname;
        const auth = new Headers(init?.headers).get('authorization');
        calls.push(path);
        assert.equal(init?.cache, 'no-store');
        if (path.startsWith('/guest/')) {
          assert.equal(auth, null);
          return Response.json(rows.slice(0, 1));
        }
        assert.equal(auth, 'Bearer fixture-token');
        return Response.json(rows);
      });
      t.api.titleReviews = client.titleReviews.bind(client);
      const render = (identity: { uid: string } | null, profile: typeof user | null, loading = false) =>
        t.renderNode(createElement(runtime.SessionContext.Provider, {
          value: { ...t.session, identity, user: profile, loading },
        }, createElement(runtime.TitlePage, { id, kind, revision: 0, actions: {
          saved: () => false, busyIds: new Set(), save: async () => {}, refresh() {}, open() {}, toast() {},
        } })));
      // The page must request reviews for the same title as its metadata.
      t.api.title = async () => film({ id, title: kind === 'movie' ? 'The Odyssey' : 'Fixture show' }, kind);
      const section = () => t.dom.window.document.querySelector('#title-reviews')!;
      const tab = () => t.dom.window.document.querySelector('a[href="#title-reviews"]')!.textContent;
      const guestPath = `/guest/titles/${kind}/${id}/reviews`;
      await render(null, null);
      assert.equal(section().querySelectorAll('article').length, 1);
      assert.equal(tab(), 'Reviews (1)');
      await render(member, null, true);
      assert.equal(tab(), 'Reviews');
      assert.deepEqual(calls, [guestPath]);
      await render(member, user);
      assert.deepEqual(calls, [guestPath, `/users/${kind === 'movie' ? 'MOVIE' : 'SHOW'}/${id}/reviews`]);
      assert.equal(section().querySelector('h2')?.textContent, `Reviews (${rows.length})`);
      assert.equal(tab(), `Reviews (${rows.length})`);
      assert.equal(section().querySelectorAll('article').length, rows.length);
      assert.equal(section().querySelector('h3')?.textContent, rows.at(-1)!.title);
      assert.equal(section().querySelectorAll('[data-badges="OG_USER"]').length, rows.length);
      assert.doesNotMatch(section().textContent!, /public review|Hidden fixture name|Review 1|Fixture text 1/i);
      await t.click('.fx-reveal-review');
      assert.match(section().textContent!, /Review 1.*Fixture text 1/s);
      await render(null, null);
      assert.equal(section().querySelectorAll('article').length, 1);
      assert.doesNotMatch(section().textContent!, /Fixture text 1|Alex/);
      assert.equal(tab(), 'Reviews (1)');
      assert.equal(calls.at(-1), guestPath);
    } finally { await t.close(); }
  });
}

test('members see the title count before opening Reviews, then the live list takes precedence', async () => {
  const t = await setup('movie', true);
  const observer = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
  const {window} = t.dom;
  try {
    Object.assign(globalThis, {IntersectionObserver: class { observe() {} disconnect() {} }});
    window.HTMLElement.prototype.scrollIntoView = () => {};
    const member = {uid: 'fixture-uid', token: async () => 'local'};
    Object.assign(t.session, {identity: member, user: account({id:'owner',externalId:member.uid}, member.uid)});
    const paths: string[] = [];
    const client = new FlixieApi('https://example.invalid', () => member, async (url, init) => {
      const {pathname, search} = new URL(String(url));
      paths.push(pathname + search);
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer local');
      assert.equal(init?.cache, 'no-store');
      if (pathname.endsWith('/reviews')) return Response.json([{id:'latest',user:{id:'reader'},body:'New review'}]);
      if (pathname.includes('/349/')) return Response.json({reviewCount: 0});
      if (pathname.includes('/350/')) return Response.json({items:[]});
      return Response.json({reviewCount: 3, items:[
        {user:{id:'casey',username:'Casey'},watched:true,watchCount:3,rating:8,recommended:true},
        {user:{id:'list-only',username:'Robin'},list:{id:'favourites'}},
      ]});
    });
    Object.assign(t.api, {movieFriendDetails: client.movieFriendDetails.bind(client),
      titleReviewCount: client.titleReviewCount.bind(client), titleReviews: client.titleReviews.bind(client),
      title: async (id:number,kind:'movie'|'show') => film({id,title:'Fixture'},kind)});
    const tab = () => window.document.querySelector('a[href="#title-reviews"]')!.textContent;
    await t.render(1368337);
    assert.equal(tab(), 'Reviews (3)');
    const friends = () => window.document.querySelector('#title-friends')!.textContent!;
    assert.match(friends(), /Casey.*Recommends.*Watched 3 times/);
    assert.doesNotMatch(friends(), /Robin/);
    await t.render(349, 'show');
    assert.equal(tab(), 'Reviews (0)');
    await t.render(350);
    assert.equal(tab(), 'Reviews');
    assert.doesNotMatch(friends(), /Casey/);
    assert.deepEqual(paths, ['/movies/id/1368337/friends-activity?userId=owner&view=detail',
      '/shows/349/friend-summary?includeReviewCount=true','/movies/id/350/friends-activity?userId=owner&view=detail']);
    await t.render(1368337);
    assert.equal(tab(), 'Reviews (3)');
    await act(async () => {
      window.history.replaceState(null, '', '#title-reviews');
      window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    });
    assert.equal(paths.length, 5);
    assert.equal(paths.at(-1), '/users/MOVIE/1368337/reviews?page=true');
    assert.equal(tab(), 'Reviews (1)');
    assert.match(window.document.querySelector('#title-reviews')!.textContent!, /New review/);
  } finally {
    if (observer) Object.defineProperty(globalThis, 'IntersectionObserver', observer);
    else Reflect.deleteProperty(globalThis, 'IntersectionObserver');
    await t.close();
  }
});

test('show photos wait for scrolling and a reviews jump reveals only its target', async () => {
  const t = await setup('show', true);
  const observer = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
  const visible = new Map<string, () => void>();
  const reads: string[] = [];
  const { window } = t.dom;
  try {
    class Observer {
      constructor(private notify: (entries: {isIntersecting: boolean}[]) => void) {}
      observe(node: Element) { visible.set(node.id, () => this.notify([{isIntersecting:true}])); }
      disconnect() {}
    }
    Object.assign(globalThis, {IntersectionObserver: Observer});
    window.HTMLElement.prototype.scrollIntoView = () => {};
    Object.assign(t.api, {
      images: async () => { reads.push('photos'); return []; },
      titleReviews: async () => { reads.push('reviews'); return []; },
    });
    await t.render(349);
    assert.ok(window.document.querySelector('.fx-provider-overview[aria-busy=false]'));
    assert.ok(window.document.querySelector('.fx-episode-list li'));
    assert.deepEqual(reads, []);
    await act(async () => {
      window.history.replaceState(null, '', '#title-reviews');
      window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    });
    assert.deepEqual(reads, ['reviews']);
    assert.match(window.document.querySelector('#title-reviews')!.textContent!, /No public reviews yet/);
    await act(async () => visible.get('title-photos')!());
    assert.deepEqual(reads, ['reviews', 'photos']);
  } finally {
    if (observer) Object.defineProperty(globalThis, 'IntersectionObserver', observer);
    else Reflect.deleteProperty(globalThis, 'IntersectionObserver');
    await t.close();
  }
});

test('guest movie trailers reuse title data, open on tap, switch videos and remove the player on close or navigation', async () => {
  const t = await setup('movie', true);
  const doc = t.dom.window.document;
  const player = () => doc.querySelector<HTMLIFrameElement>('.fx-trailer-player iframe');
  const second = 'aaaaaaa_b-1', first = 'BBBBBBBBB02';
  let reads = 0;
  Object.assign(t.api, {
    title: async (id: number) => film({id, title:'The Odyssey', videos:id === 101 ? [
      {key:'bad/path', name:'Wrong'},
      {key:'PPPPPPPPPPP', movieId:102, name:'Wrong title'},
      {key:'MMMMMMMMMMM', showId:101, name:'Wrong kind'},
      {key:'SSSSSSSSSSS', videoTypeName:'Featurette'},
      {key:'WWWWWWWWWWW', site:'Vimeo'},
      {key:second, name:'Teaser Trailer', official:true, movieId:101},
      {key:first, name:'Trailer', official:true, videoTypeName:'Trailer'},
      {key:second, name:'Duplicate'},
    ] : []}),
    trailers: async () => { reads++; return []; },
  });
  try {
    await t.render(101);
    assert.equal(player(), null);
    assert.equal(doc.querySelector('.fx-trailer-play')?.textContent, 'Watch trailer');
    await t.click('.fx-trailer-play');
    assert.equal(new URL(player()!.src).origin, 'https://www.youtube-nocookie.com');
    assert.equal(new URL(player()!.src).pathname, '/embed/' + first);
    const choices = doc.querySelector<HTMLSelectElement>('.fx-trailer-player select')!;
    assert.equal(choices.options.length, 2);
    const old = player();
    await act(async () => { choices.value = second; choices.dispatchEvent(new t.dom.window.Event('change', {bubbles:true})); });
    assert.equal(old!.isConnected, false);
    assert.equal(new URL(player()!.src).pathname, '/embed/' + second);
    assert.equal(doc.querySelector<HTMLAnchorElement>('.fx-trailer-player a')!.href, 'https://www.youtube.com/watch?v=' + second);
    await t.click('.fx-trailer-player [aria-label=Close]');
    assert.equal(player(), null);
    await t.click('.fx-trailer-play');
    await t.render(102);
    assert.equal(player(), null);
    assert.equal(doc.querySelector('.fx-trailer-play'), null);
    assert.equal(reads, 0);
    assert.deepEqual(t.opens, []);
  } finally { await t.close(); }
});

test('show trailers use a public series read and a late response or outage never adds a trailer to a different show', async () => {
  const t = await setup('show');
  const doc = t.dom.window.document;
  const requests: {path:string; auth:string | null}[] = [];
  let finish!: (response: Response) => void;
  const client = new FlixieApi('https://example.invalid', () => ({uid:'viewer', token:async () => 'private'}), async (url, init) => {
    const path = new URL(String(url)).pathname;
    requests.push({path, auth:new Headers(init?.headers).get('Authorization')});
    if (path === '/shows/101/videos') return new Promise<Response>(resolve => { finish = resolve; });
    if (path === '/shows/102/videos') return Response.json({trailers:[{key:'j_ABCdeFG12', showId:102, name:'Official Trailer'}]});
    if (path === '/movies/104/trailers') return Response.json([{key:'M1234567890', movieId:104}]);
    return new Response(null, {status:503});
  });
  Object.assign(t.api, {
    title: async (id: number, kind:'movie'|'show') => film({id,title:'Fictional ' + id}, kind),
    trailers: client.trailers.bind(client),
  });
  try {
    await t.render(101);
    assert.equal(doc.querySelector('.fx-trailer-play'), null);
    await t.render(102);
    assert.equal(doc.querySelector('iframe'), null);
    await t.click('.fx-trailer-play');
    await act(async () => finish(Response.json({trailers:[{key:'L1234567890', showId:101}]})));
    assert.match(doc.querySelector('iframe')!.src, /embed\/j_ABCdeFG12/);
    assert.equal(doc.querySelector('.fx-trailer-player select'), null);
    await t.render(103);
    assert.equal(doc.querySelector('iframe,.fx-trailer-play'), null);
    assert.equal(doc.querySelector('h1')!.textContent, 'Fictional 103');
    await t.render(104, 'movie');
    assert.ok(doc.querySelector('.fx-trailer-play'));
    assert.deepEqual(requests.map(item => item.path), ['/shows/101/videos','/shows/102/videos','/shows/103/videos','/movies/104/trailers']);
    assert.ok(requests.every(item => item.auth === null));
  } finally { await t.close(); }
});

function reviewRows(count: number) {
  return Array.from({length: count}, (_, index) => ({
    id: 'review-' + index, title: 'Review #' + index, body: 'Content #' + index,
    containsSpoilers: index === 4, createdAt: '2026-12-12T00:00:00.000Z',
    user: {id: 'author-' + index, username: 'Reader ' + index, profileBadges: [{badge: 'OG_USER'}]},
  }));
}

for (const kind of ['movie', 'show'] as const) {
  test(`${kind} reviews keep the first total, page on request, retry in place and protect spoilers`, async () => {
    const t = await setup(kind, true);
    try {
      const rows = reviewRows(25);
      const member = {uid: 'reader', token: async () => 'fixture'};
      Object.assign(t.session, {identity: member, user: account({id: 'reader', externalId: member.uid}, member.uid)});
      const cursors: (string | null)[] = [];
      const client = new FlixieApi('https://fixture.invalid', () => member, async (input, init) => {
        const url = new URL(String(input));
        assert.equal(url.pathname, '/users/' + kind.toUpperCase() + '/348/reviews');
        assert.equal(url.searchParams.get('page'), 'true');
        assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer fixture');
        const cursor = url.searchParams.get('cursor');
        cursors.push(cursor);
        if (!cursor) return Response.json({items: rows.slice(0, 4), total: 25, nextCursor: 'page +/='});
        if (cursors.length === 2) return Response.json({}, {status: 503});
        if (cursor === 'page +/=') return Response.json({items: rows.slice(4, 24), nextCursor: 'last'});
        return Response.json({items: rows.slice(23), nextCursor: null});
      });
      Object.assign(t.api, {titleReviews: client.titleReviews.bind(client)});
      await t.render();
      const section = document.querySelector('#title-reviews')!;
      const assertCount = (size: number) => {
        assert.equal(section.querySelector('h2')?.textContent, 'Reviews (25)');
        assert.equal(document.querySelector('a[href="#title-reviews"]')?.textContent, 'Reviews (25)');
        assert.equal(section.querySelectorAll('article').length, size);
        assert.equal(section.querySelectorAll('[data-badges="OG_USER"]').length, size);
      };
      assertCount(4);
      assert.deepEqual(cursors, [null]);
      const more = () => section.querySelector<HTMLButtonElement>('.fx-list-more button');
      assert.equal(more()?.textContent, 'Show more reviews');
      await act(async () => { const button = more()!; button.click(); button.click(); });
      assertCount(4);
      assert.deepEqual(cursors, [null, 'page +/=']);
      await t.click('#title-reviews [role="alert"] button');
      assertCount(24);
      assert.doesNotMatch(section.textContent!, /Content #4/);
      await t.click('#title-reviews .fx-reveal-review');
      await t.click('#title-reviews .fx-list-more button');
      assertCount(25);
      assert.equal(more(), null);
      assert.deepEqual([...section.querySelectorAll('h3')].map(h => h.textContent), rows.map(r => r.title));
      assert.deepEqual(cursors, [null, 'page +/=', 'page +/=', 'last']);
    } finally { await t.close(); }
  });

  test(`${kind} review paging resets on revision, navigation and sign-out, ignoring late pages`, async () => {
    const t = await setup(kind, true);
    try {
      const member = {uid: 'reader', token: async () => 'fixture'};
      Object.assign(t.session, {identity: member, user: account({id: 'reader', externalId: member.uid}, member.uid)});
      let size = 0;
      let release!: () => void;
      let continuation: AbortSignal | undefined;
      const client = new FlixieApi('https://fixture.invalid', () => member, async (input, init) => {
        const url = new URL(String(input));
        if (url.pathname.startsWith('/guest/')) {
          assert.equal(url.search, '');
          return Response.json([]);
        }
        if (url.searchParams.has('cursor')) {
          continuation = init?.signal ?? undefined;
          await new Promise<void>(resolve => { release = resolve; });
          return Response.json({items: reviewRows(5).slice(4), nextCursor: null});
        }
        return Response.json({items: reviewRows(Math.min(size, 4)), total: size, nextCursor: size > 4 ? 'next' : null});
      });
      Object.assign(t.api, {titleReviews: client.titleReviews.bind(client)});
      const count = () => document.querySelectorAll('#title-reviews article').length;
      const more = '#title-reviews .fx-list-more button';
      await t.render();
      assert.equal(count(), 0);
      assert.match(document.querySelector('#title-reviews')!.textContent!, /No reviews yet/);
      size = 4;
      t.changes.push('review');
      await t.render();
      assert.equal(count(), 4);
      assert.equal(document.querySelector(more), null);
      size = 5;
      t.changes.push('review');
      await t.render();
      await t.click(more);
      await t.render(349);
      assert(continuation?.aborted);
      await act(async () => release());
      assert.equal(count(), 4);
      await t.click(more);
      Object.assign(t.session, {identity: null, user: null});
      await t.render(349);
      assert(continuation?.aborted);
      await act(async () => release());
      assert.equal(count(), 0);
      assert.equal(document.querySelector(more), null);
      assert.match(document.querySelector('#title-reviews')!.textContent!, /No public reviews yet/);
    } finally { await t.close(); }
  });
}

test('movie credits wait for expansion, keep the preview on failure and reuse the full cast', async () => {
  const t = await setup('movie', true);
  try {
    const paths: string[] = [];
    const cast = Array.from({length:32}, (_,i) => ({
      id: i+1, name: 'Actor '+i, character: 'Character '+i, order: i, profileImage: i ? '/actor.jpg' : null,
    }));
    const crewMembers = [101,102].map(id => ({id, name:'Director '+id, job:'Director'}));
    let finish: (response: Response) => void;
    const client = new FlixieApi('https://example.invalid', () => null, async url => {
      const path = String(url).slice('https://example.invalid'.length);
      paths.push(path);
      if (path.includes('/350/')) return Response.json({castMembers: [], hasMoreCast: false});
      if (path.includes('/351/')) return Response.json({castMembers: cast.slice(0,6), hasMoreCast: false});
      if (path.includes('/352/')) return Response.json({castMembers: cast.slice(0,12)});
      if (path.endsWith('?view=detail'))
        return Response.json({castMembers:cast.slice(0,6).reverse(), crewMembers, hasMoreCast:true});
      if (path.includes('/353/')) return new Promise<Response>(resolve => { finish = resolve; });
      if (paths.length === 2) return new Response(null, {status:503});
      return Response.json({castMembers:[...cast,cast[0]]});
    });
    Object.assign(t.api, {credits:client.credits.bind(client), title:async (id:number) => film({id,title:'Alien'})});
    const doc = t.dom.window.document;
    const count = () => doc.querySelectorAll('#title-cast a').length;
    const section = () => doc.querySelector('#title-cast')!.textContent!;
    await t.render(349);
    assert.deepEqual(paths, ['/movies/349/credits?view=detail']);
    assert.equal(count(), 6);
    assert.match(section(), /Actor 0Character 0.*Show more cast/);
    assert.doesNotMatch(section(), /6 cast members/);
    assert.ok(doc.querySelector('[aria-label="No portrait available for Actor 0"]'));
    for (const id of [101,102]) assert.equal(doc.querySelector('.fx-director a[href="/people/'+id+'"]')?.textContent, 'Director '+id);
    await t.click('#title-cast button');
    assert.equal(count(), 6);
    await t.click('#title-cast .fx-error button');
    assert.equal(count(), 30);
    await t.click('#title-cast button');
    assert.equal(count(), 32);
    assert.match(section(), /32 cast members/);
    assert.deepEqual(paths.slice(1), ['/movies/349/credits','/movies/349/credits']);
    await t.render(351);
    assert.match(section(), /6 cast members/);
    assert.equal(doc.querySelector('#title-cast button'), null);
    await t.render(352);
    await t.click('#title-cast button');
    assert.equal(count(),12);
    assert.equal(paths.filter(path => path.includes('/352/')).length, 1);
    await t.render(353);
    await t.click('#title-cast button');
    assert.equal(paths.at(-1), '/movies/353/credits');
    await t.render(350);
    await act(async () => { finish(Response.json({castMembers:cast})); });
    assert.equal(count(), 0);
    assert.match(section(), /Cast details are not available/);
  } finally { await t.close(); }
});

test('movie photos defer both reads, keep hidden posters accessible and share one gallery across the rail and viewer', async () => {
  const t = await setup('movie', true);
  const observer = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
  const {window} = t.dom, doc = window.document;
  try {
    let reveal: () => void;
    Object.assign(globalThis, {IntersectionObserver: class {
      constructor(private notify: (entries:{isIntersecting:boolean}[]) => void) {}
      observe(node: Element) { if (node.id === 'title-photos') reveal = () => this.notify([{isIntersecting:true}]); }
      disconnect() {}
    }});
    const paths: string[] = [];
    const stills = Array.from({length:14}, (_,i) => ({imageUrl:'/scene-'+i+'.jpg'}));
    const posters = [{imageUrl:'/poster.jpg'}];
    let finish: (response: Response) => void;
    const client = new FlixieApi('https://example.invalid', () => null, async url => {
      const {pathname,search} = new URL(String(url));
      paths.push(pathname+search);
      if (search === '?view=detail') return Response.json({backdrops:stills.slice(0,12),posters:[],galleryCount:15});
      if (paths.length === 2) return new Response(null, {status:503});
      return new Promise<Response>(resolve => { finish = resolve; });
    });
    Object.assign(t.api, {images:client.images.bind(client), title:async (id:number) => film({id,title:'Alien'})});
    await t.render(349);
    assert.deepEqual(paths, []);
    await act(async () => reveal());
    assert.deepEqual(paths, ['/movies/349/images?view=detail']);
    const thumbs = () => doc.querySelectorAll('.fx-photo-thumb').length;
    const posterTab = '.fx-photo-filters button:last-child';
    assert.equal(thumbs(),6);
    assert.equal(doc.querySelector('.fx-photo-filters span'),null);
    assert.equal(doc.querySelector<HTMLButtonElement>(posterTab)!.disabled,false);
    await t.click(posterTab);
    assert.equal(thumbs(),6);
    await t.click('#title-photos .fx-error button');
    await t.click('.fx-photo-filters button:first-child');
    await t.click('.fx-photo-thumb');
    await act(async () => {
      doc.querySelector('dialog')!.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    });
    const src = () => doc.querySelector('.fx-photo-viewer img')!.getAttribute('src')!;
    assert.match(src(), /scene-1\.jpg/);
    await act(async () => {
      finish(Response.json({backdrops:[...stills].reverse(), posters:[...posters,...posters], galleryCount:16}));
    });
    assert.match(src(), /scene-1\.jpg/);
    assert.match(doc.querySelector('dialog')!.textContent!, /Still 13 of 14/);
    await t.click('.fx-photo-navigation button:last-child');
    assert.match(src(), /scene-0\.jpg/);
    await t.click('dialog button[aria-label="Close"]');
    await t.click('#title-photos .fx-text-button');
    assert.equal(thumbs(),14);
    await t.click(posterTab);
    assert.equal(thumbs(),1);
    assert.match(doc.querySelector(posterTab)!.textContent!, /Posters 1/);
    assert.deepEqual(paths.slice(1), ['/movies/349/images?view=gallery','/movies/349/images?view=gallery']);
  } finally {
    if (observer) Object.defineProperty(globalThis, 'IntersectionObserver', observer);
    else Reflect.deleteProperty(globalThis, 'IntersectionObserver');
    await t.close();
  }
});

test('complete and legacy image sets, including poster-only films and TV, need no second read', async () => {
  const t = await setup('movie', true);
  try {
    const paths: string[] = [];
    const image = {imageUrl:'/poster.jpg'};
    const client = new FlixieApi('https://example.invalid', () => null, async url => {
      const {pathname,search} = new URL(String(url));
      paths.push(pathname+search);
      if (pathname.includes('/350/')) return Response.json({backdrops:[],posters:[],galleryCount:0});
      if (pathname.includes('/351/')) return Response.json({backdrops:[{file_path:'/still.jpg'}],posters:[image],galleryCount:2});
      if (pathname.includes('/352/')) return Response.json({posters:[image,image],galleryCount:2});
      return Response.json({backdrops:Array.from({length:13},(_,i) => ({imageUrl:'/still-'+i+'.jpg'}))});
    });
    Object.assign(t.api, {images:client.images.bind(client),
      title:async (id:number, kind:'movie'|'show') => film({id,title:'Fixture'},kind)});
    const section = () => t.dom.window.document.querySelector('#title-photos')!;
    await t.render(350);
    assert.match(section().textContent!, /No images available/);
    await t.render(351);
    assert.match(section().textContent!, /Stills 1Posters 1/);
    await t.click('.fx-photo-filters button:last-child');
    await t.render(352);
    assert.ok(section().querySelector('.fx-poster-rail'));
    assert.equal(section().querySelectorAll('.fx-photo-thumb').length,1);
    await t.render(353);
    await t.click('#title-photos .fx-text-button');
    assert.equal(section().querySelectorAll('.fx-photo-thumb').length,13);
    await t.render(354, 'show');
    assert.deepEqual(paths, [...[350,351,352,353].map(id => '/movies/'+id+'/images?view=detail'),'/shows/354/images']);
  } finally { await t.close(); }
});

test('a fresh movie gallery wraps from the first still to the real last still, then reuses the rail', async () => {
  const t = await setup('movie', true);
  try {
    const paths: string[] = [];
    const client = new FlixieApi('https://example.invalid', () => null, async url => {
      const {search} = new URL(String(url));
      paths.push(search);
      return Response.json({galleryCount:13, backdrops:Array.from({length:search === '?view=detail' ? 12 : 13},
        (_,i) => ({imageUrl:'/still-'+i+'.jpg'}))});
    });
    Object.assign(t.api, {images:client.images.bind(client),title:async (id:number) => film({id,title:'Alien'})});
    await t.render(349);
    await t.click('.fx-photo-thumb');
    assert.deepEqual(paths,['?view=detail']);
    await t.click('.fx-photo-navigation button:first-child');
    assert.match(t.dom.window.document.querySelector('dialog')!.textContent!, /Still 13 of 13/);
    await t.click('dialog button[aria-label="Close"]');
    await t.click('#title-photos .fx-text-button');
    assert.equal(t.dom.window.document.querySelectorAll('.fx-photo-thumb').length,13);
    assert.deepEqual(paths,['?view=detail','?view=gallery']);
  } finally { await t.close(); }
});

test('private movie details follow the viewer and revision and ignore late results after sign-out', async () => {
  const t = await setup('movie', true);
  const observer = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
  try {
    Object.assign(globalThis, {IntersectionObserver: class {observe() {} disconnect() {}}});
    const paths: string[] = [];
    let finish: (response:Response) => void;
    const client = new FlixieApi('https://example.invalid', () =>
      t.session.identity && {uid: t.session.identity.uid, token:async () => 'local'}, async url => {
      paths.push(new URL(String(url)).search);
      if (paths.length === 3) return new Promise<Response>(resolve => {finish = resolve;});
      return Response.json({items:[],reviewCount:paths.length});
    });
    Object.assign(t.api, {movieFriendDetails:client.movieFriendDetails.bind(client)});
    const login = (id:string) => Object.assign(t.session, {identity:{uid:id},
      user:account({id,externalId:id},id)});
    const tab = () => t.dom.window.document.querySelector('a[href="#title-reviews"]')!.textContent;
    login('first');
    await t.render();
    assert.equal(tab(),'Reviews (1)');
    t.changes.push('review');
    await t.render();
    assert.equal(tab(),'Reviews (2)');
    login('second');
    await t.render();
    assert.equal(tab(),'Reviews');
    Object.assign(t.session,{identity:null,user:null});
    await t.render();
    await act(async () => {finish(Response.json({items:[{user:{id:'private',username:'Casey'},rating:5}],reviewCount:9}));});
    assert.equal(tab(),'Reviews');
    assert.doesNotMatch(t.dom.window.document.querySelector('#title-friends')!.textContent!, /Casey/);
    assert.deepEqual(paths,['?userId=first&view=detail','?userId=first&view=detail','?userId=second&view=detail']);
  } finally {
    if (observer) Object.defineProperty(globalThis, 'IntersectionObserver', observer);
    else Reflect.deleteProperty(globalThis, 'IntersectionObserver');
    await t.close();
  }
});

test('a confirmed removal refreshes the open list even if the overview resolves immediately', async () => {
  const t = await setup('movie');
  try {
    let present = true, reads = 0;
    Object.assign(t.api, {
      assertIdentity: () => {},
      profileLists: async () => [{ id: 'mine', ownerId: 'fictional-owner', canEdit: true, isOwner: true,
        scope: 'PERSONAL', visibility: 'PRIVATE', name: 'Weekend films', count: present ? 1 : 0, posters: [], updatedAt: '' }],
      profileListItems: async () => { reads++; return present ? [t.title] : []; },
      request: async (path: string, options: {method: string}) => {
        assert.equal(path, '/users/fictional-owner/lists/mine/movies/348');
        assert.equal(options.method, 'DELETE');
        present = false;
        return { removed: true };
      },
    });
    await t.renderNode(createElement(runtime.MyLists));
    await t.click('.fx-profile-list-links button');
    await t.click('dialog [aria-label="Remove Alien from list"]');
    await t.click('dialog .fx-primary');
    assert.equal(reads, 2);
    assert.equal(t.dom.window.document.querySelectorAll('dialog .fx-profile-film').length, 0);
    assert.match(t.dom.window.document.querySelector('dialog')!.textContent!, /No films or shows yet/);
  } finally { await t.close(); }
});

test('the reviews section opens the show review form or asks a guest to sign in', async () => {
  for (const guest of [false,true]) {
    const t=await setup('show',guest);
    try {
      await t.click('#title-reviews .fx-write-review');
      const action=t.opens.at(-1)!;
      assert.equal(action.type,guest?'login':'rate-show');
      if(action.type==='rate-show')assert.equal(action.film.kind,'show');
      assert.equal(t.changes.length,0);
    } finally {await t.close();}
  }
});
