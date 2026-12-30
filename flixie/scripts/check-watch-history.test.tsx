import {after, test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, writeFile, unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
import {act, createElement} from 'react';
import {FlixieApi, SessionChanged} from '../src/web/api';
import {account, watchlist} from '../src/web/models';
import {filmHistory, watchedPage, selectWatched, watchedDate} from '../src/web/watchedLibrary';
import {appRouteTitle, parseRoute} from '../src/web/routing';
import {userProfile} from '../src/web/userProfiles';
import {historyFixture, historyResponse} from './fixtures/watch-history';

const fixture = historyFixture();
const owner = 'fixture-casey';
const filters = {kind: 'movie', sort: 'dateDesc', query: ''} as const;
const films = watchedPage(fixture.movies, owner, 'movie');
const series = watchedPage(fixture.shows, owner, 'show');
const items = [...films.items, ...series.items];
const alienWatches = fixture.watches.filter(entry => entry.movieId === 348);
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

test('full watched collection includes unsaved and legacy titles, distinct movie/TV IDs and separate viewings', () => {
  assert.equal(items.length, 5);
  assert.equal(items.filter(item => item.film.id === 348).length, 2);
  assert.equal(filmHistory(alienWatches, owner, 348).length, 2);
  assert(items.some(item => item.film.title === 'Interstellar'));
  assert(!watchlist(fixture.library).some(item => item.title === 'Interstellar'));
  assert(items.some(item => item.film.id === 569094));
  assert.equal(filmHistory([], owner, 569094).length, 0);
});
test('missing dates and ratings stay unknown; show dates describe collection membership', () => {
  const memento = items.find(item => item.film.title === 'Memento')!;
  assert.equal(memento.rating, null); assert.equal(memento.date, null); assert.equal(watchedDate(memento), 'Date unsure');
  assert.equal(watchedDate(items.find(item => item.film.kind === 'show')!), 'Added to watched 12 Dec 2026');
  assert.equal(watchedDate({...memento, film: {...memento.film, kind: 'show'}}), 'Added date unknown');
});
test('removed records and duplicate watches do not inflate history, and foreign owners fail closed', () => {
  const parsed = watchedPage([...fixture.movies, {...fixture.movies[0], removed: true}], owner, 'movie');
  assert.equal(parsed.items.length + series.items.length, 5);
  const entries = filmHistory([...alienWatches, alienWatches[0], {...alienWatches[0], id: 'removed', removed: true}], owner, 348);
  assert.equal(entries.length, 2);
  assert.throws(() => filmHistory([{...alienWatches[0], userId: 'someone-else'}], owner, 348));
  assert.throws(() => filmHistory(alienWatches, owner, 77));
  assert.throws(() => filmHistory([{...alienWatches[0], movieId: 77}], owner, 77));
  assert.throws(() => watchedPage({}, owner, 'movie'));
  assert.throws(() => watchedPage(fixture.movies, 'someone-else', 'movie'));
  assert.throws(() => watchedPage({items: [], total: 2, nextCursor: 'again'}, owner, 'movie', 'again'));
  assert.throws(() => watchedPage(fixture.movies, owner, 'movie', 'cursor'));
});
test('legacy collections filter without mutation and keep unknown dates last in either direction', () => {
  const before = JSON.stringify(items);
  assert.deepEqual(selectWatched(films, {...filters, query:' ALIEN ', sort:'titleAsc'}).map(item => item.film.title), ['Alien']);
  assert.deepEqual(selectWatched(series, {...filters, kind:'show'}).map(item => item.film.title), ['Alien: Earth']);
  assert.equal(selectWatched(films, {...filters, sort:'dateAsc'}).at(-1)!.film.title, 'Memento');
  assert.equal(selectWatched(films, filters).at(-1)!.film.title, 'Memento');
  assert.equal(JSON.stringify(items), before);
});
test('Watched URL is private, scoped to Watchlist, and has a non-personal page title', () => {
  const route = parseRoute('/app/watchlist', '?view=watched');
  assert.deepEqual(route, {page: 'watchlist', query: '', view: 'watched'});
  assert.equal(appRouteTitle(route), 'Your Watched History | Flixie');
  assert.deepEqual(parseRoute('/app/profile', '?view=watched'), {page: 'profile', query: ''});
});
test('history transport authenticates all reads, passes cancellation, and discards late old-account responses', async () => {
  let uid = 'fictional-uid'; const calls: string[] = [], controller = new AbortController();
  const api = new FlixieApi('https://fixture.invalid', () => ({uid, token: async () => 'fictional-token'}), async (url, init) => {
    const target = new URL(String(url)); calls.push(target.pathname + target.search);
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fictional-token');
    assert.equal(init?.signal, controller.signal);
    return reply(historyResponse(fixture, target));
  });
  const page = await api.watchedLibrary(uid, owner, filters, controller.signal);
  assert.equal(page.items.length, 4);
  assert.equal(page.items[0].watchCount, 2);
  assert.equal(page.items[0].reviewed, true);
  assert.deepEqual(calls, ['/users/fixture-casey/movies/watched?page=true&limit=40&sort=dateDesc']);
  assert.equal((await api.movieWatchHistory(uid, owner, 348, controller.signal)).length, 2);
  assert.equal(calls[1], '/users/fixture-casey/movie/348/watches');
  uid = 'different-uid';
  await assert.rejects(api.watchedLibrary('fictional-uid', owner, filters, controller.signal), SessionChanged);
  await assert.rejects(api.movieWatchHistory('fictional-uid', owner, 348, controller.signal), SessionChanged);
  const late = new FlixieApi('https://fixture.invalid', () => ({uid, token: async () => 'fixture'}), async () => {uid = 'switched'; return reply([]);});
  uid = 'opening'; await assert.rejects(late.watchedLibrary('opening', owner, filters, controller.signal), SessionChanged);
  uid = 'opening'; await assert.rejects(late.movieWatchHistory('opening', owner, 348, controller.signal), SessionChanged);
});

const output = resolve(`.impeccable/review/watch-history-tests-${process.pid}.mjs`);
await mkdir(resolve('.impeccable/review'), {recursive: true});
const compiled = await build({stdin: {contents: `export {ConnectedApp} from './src/web/WebApp';export {SessionContext} from './src/web/auth';`, resolveDir: process.cwd(), loader: 'tsx'}, bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: {'.css': 'empty'}, define: {'import.meta.env': '{}'}});
await writeFile(output, compiled.outputFiles[0].contents);
const runtime = await import(pathToFileURL(output).href); after(() => unlink(output));
async function setup(path = '/app/watchlist') {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {url: 'https://www.flixie.co.uk' + path});
  dom.window.scrollTo = () => {};
  dom.window.matchMedia = () => ({matches: false, addEventListener() {}, removeEventListener() {}}) as unknown as MediaQueryList;
  dom.window.HTMLDialogElement.prototype.showModal = function () {this.setAttribute('open', '');};
  dom.window.HTMLDialogElement.prototype.close = function () {this.removeAttribute('open');};
  Object.assign(globalThis, {window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Element: dom.window.Element, history: dom.window.history, PopStateEvent: dom.window.PopStateEvent, IS_REACT_ACT_ENVIRONMENT: true});
  const me = account({id: 'fixture-casey', externalId: 'fictional-uid', username: 'fictional_casey', completedSetup: true, profileBadges: ['OG_USER', 'FRAME:OG_USER']}, 'fictional-uid');
  const control = {reads: 0, detailedReads: 0, urls: [] as URL[], signals: [] as (AbortSignal | null | undefined)[], size: 40, legacy: false, fail: false, held: null as Promise<Response> | null};
  const api = new FlixieApi('https://fixture.invalid', () => ({uid: session.user.externalId, token: async () => 'fictional-token'}), async (url, init) => {
    control.reads++; control.signals.push(init?.signal);
    const target = new URL(String(url)); control.urls.push(target);
    if (control.fail) return reply({error: 'History unavailable. Please retry.'}, 503);
    const data = historyFixture(session.user.id), path = new URL(String(url)).pathname;
    if (control.held && (path.endsWith('/movies/watched') || path.endsWith('/watches'))) return control.held;
    if (session.user.id === 'fictional-new-owner') return reply(path.endsWith('/movies/watched') ? [{userId: session.user.id, movie: {id: 999, title: 'Obsession'}, watchedAt: null}] : []);
    if (control.legacy && path.endsWith('/movies/watched')) return reply(data.movies);
    return reply(historyResponse(data, target, control.size));
  });
  api.watchSoon = async () => [];
  api.terms = async () => ({accepted: true}); api.inbox = async () => ({items: [], nextCursor: null, unreadCount: 0});
  api.watchlist = async () => watchlist(fixture.library); api.watchlistDetails = async () => {control.detailedReads++; return watchlist(fixture.library);};
  api.userProfile = async id => userProfile({...fixture.profile, ...(id === 'me' ? {} : {id, relationship: 'friend'})});
  const session = {api, user: me, identity: null, loading: false, error: '', local: true};
  const {createRoot} = await import('react-dom/client'); const root = createRoot(document.getElementById('root')!);
  const render = () => act(async () => root.render(createElement(runtime.SessionContext.Provider, {value: session}, createElement(runtime.ConnectedApp))));
  await render();
  const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('button')];
  const button = (label: string) => buttons().find(node => node.textContent?.trim() === label)!;
  const click = (element: Element) => act(async () => (element as HTMLElement).click());
  const set = (element: HTMLInputElement | HTMLSelectElement, value: string) => act(async () => {
    const prototype = element.tagName === 'SELECT' ? dom.window.HTMLSelectElement.prototype : dom.window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new dom.window.Event(element.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true}));
  });
  return {dom, doc: dom.window.document, api, session, control, render, button, click, set, close: async () => {await act(async () => root.unmount()); dom.window.close();}};
}

test('switch lazily loads watched titles, removes the heading and retains both searches and sorting', async () => {
  const t = await setup(); try {
    assert.equal(t.control.reads, 0); assert.equal(t.doc.querySelector('#watchlist-heading'), null);
    await t.set(t.doc.querySelector<HTMLInputElement>('.fx-watchlist-search input')!, 'Spider-Man');
    await t.click(t.button('Watched'));
    assert.equal(t.dom.window.location.search, '?view=watched'); assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 4);
    assert.match(t.doc.querySelector('#watched-results')!.textContent!, /Interstellar/);
    await t.set(t.doc.querySelector<HTMLInputElement>('.fx-watched-search input')!, 'Memento');
    await act(async () => {await new Promise(resolve => setTimeout(resolve, 300));});
    await t.set(t.doc.querySelector<HTMLSelectElement>('.fx-watched-toolbar select')!, 'titleDesc');
    await t.click(t.doc.querySelector('.fx-library-switch button')!);
    assert.equal(t.doc.querySelector<HTMLInputElement>('.fx-watchlist-search input')!.value, 'Spider-Man');
    await t.click(t.button('Watched'));
    assert.equal(t.doc.querySelector<HTMLInputElement>('.fx-watched-search input')!.value, 'Memento');
    assert.equal(t.doc.querySelector<HTMLSelectElement>('.fx-watched-toolbar select')!.value, 'titleDesc');
    assert.match(t.doc.querySelector('#watched-results')!.textContent!, /Date unsureNo rating/);
    await t.click(t.doc.querySelector('[aria-label="Clear watched search"]')!);
    assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 4);
  } finally {await t.close();}
});
test('repeat count opens separate dated watches and spoiler reviews stay behind disclosure', async () => {
  const t = await setup('/app/watchlist?view=watched'); try {
    assert.equal(t.doc.querySelectorAll('.fx-watched-metadata button').length, 1);
    assert.equal(t.control.reads, 1);
    assert.match(t.doc.querySelector('#watched-results')!.textContent!, /Reviewed/);
    await t.click(t.button('2 watches'));
    assert.deepEqual(t.control.urls.map(url => url.pathname), ['/users/fixture-casey/movies/watched', '/users/fixture-casey/movie/348/watches']);
    const sheet = t.doc.querySelector('dialog.fx-watched-history')!;
    assert.match(sheet.textContent!, /18 December 2026/); assert.match(sheet.textContent!, /31 October 2025/);
    assert.equal(sheet.querySelectorAll('.fx-watched-entries > li').length, 2);
    assert(!t.doc.body.textContent!.includes('Fictional spoiler review'));
    await t.click([...sheet.querySelectorAll('button')].find(node => node.textContent?.startsWith('Read your review'))!);
    assert(!t.doc.body.textContent!.includes('Fictional spoiler review'));
    assert(t.doc.querySelector('.fx-review-reader'));
    await t.click(t.button('Reveal review'));
    assert.match(t.doc.querySelector('.fx-review-reader')!.textContent!, /Fictional spoiler review/);
  } finally {await t.close();}
});
test('single and legacy titles retain history in the action menu; shows keep their added date', async () => {
  const t = await setup('/app/watchlist?view=watched'); try {
    await t.click(t.doc.querySelector('[aria-label="Actions for Memento"]')!);
    await t.click(t.button('Watch history'));
    assert.match(t.doc.querySelector('.fx-watched-history')!.textContent!, /Date unsure/);
    await t.click(t.doc.querySelector('.fx-watched-history [aria-label="Close"]')!);
    await t.click(t.button('Shows'));
    assert.match(t.doc.querySelector('#watched-results')!.textContent!, /Alien: EarthAdded to watched 12 Dec 2026/);
    assert.equal(t.doc.querySelector('.fx-watched-poster')!.getAttribute('href'), '/shows/348');
    assert.equal(t.control.detailedReads, 0);
    assert.equal(t.doc.querySelector('.fx-watchlist-search'), null);
    await t.click(t.doc.querySelector('.fx-library-switch button')!);
    assert.equal(t.control.detailedReads, 1);
    assert(t.doc.querySelector('.fx-watchlist-search'));
  } finally {await t.close();}
});
test('own Profile shortcut opens Watched and preserves the member avatar border; friends get no private shortcut', async () => {
  const t = await setup('/app/profile'); try {
    assert(t.doc.querySelector('.fx-profile-header .fx-avatar[data-badges="OG_USER"]'));
    const shortcut = t.doc.querySelector('.fx-profile-history')!; assert(shortcut);
    assert.match(shortcut.textContent!, /4 films · 1 show$/);
    await t.click(shortcut);
    assert.equal(t.dom.window.location.pathname + t.dom.window.location.search, '/app/watchlist?view=watched');
    assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 4);
  } finally {await t.close();}
  const friend = await setup('/app/profiles/fictional-robin'); try {assert.equal(friend.doc.querySelector('.fx-profile-history'), null);} finally {await friend.close();}
});
test('read failure offers retry without claiming an empty history', async () => {
  const t = await setup(); try {
    t.control.fail = true; await t.click(t.button('Watched'));
    assert(t.doc.querySelector('[role="alert"]')); assert(!t.doc.body.textContent!.includes('No watch history yet'));
    t.control.fail = false; await t.click([...t.doc.querySelectorAll('button')].find(node => node.textContent?.trim() === 'Try again')!);
    assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 4);
  } finally {await t.close();}
});
test('switching accounts clears private filters and prevents an old completion from replacing the new history', async () => {
  const t = await setup(); try {
    let finish!: (response: Response) => void;
    t.control.held = new Promise<Response>(resolve => {finish = resolve;});
    await t.click(t.button('Watched'));
    t.control.held = null;
    t.session.user = {...t.session.user, id: 'fictional-new-owner', externalId: 'fictional-new-uid'};
    await t.render();
    assert.match(t.doc.querySelector('#watched-results')!.textContent!, /Obsession/);
    await act(async () => {finish(reply(fixture.movies));});
    assert.match(t.doc.querySelector('#watched-results')!.textContent!, /Obsession/);
    assert(!t.doc.querySelector('#watched-results')!.textContent!.includes('Alien'));
    assert.equal(t.doc.querySelector<HTMLInputElement>('.fx-watched-search input')!.value, '');
  } finally {await t.close();}
});

test('paging keeps prior rows on failure, retries the same cursor, and stops after the last page', async () => {
  const t = await setup();
  try {
    t.control.size = 2;
    await t.click(t.button('Watched'));
    assert.equal(t.control.reads, 1);
    assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 2);
    assert.equal(t.doc.querySelector('.fx-watched-count')!.textContent, '4 films watched');
    t.control.fail = true;
    await t.click(t.button('Load more films'));
    assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 2);
    assert(t.doc.querySelector('.fx-watched-page [role="alert"]'));
    t.control.fail = false;
    await t.click(t.button('Try again'));
    assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 4);
    assert.equal(t.doc.querySelector('.fx-watched-more'), null);
    assert.deepEqual(t.control.urls.map(url => url.searchParams.get('cursor')), [null, '2', '2']);
    assert(t.control.urls.every(url => url.pathname.endsWith('/movies/watched')));
    await t.click(t.doc.querySelector('[aria-label="Refresh watch history"]')!);
    assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 2);
    assert(!t.control.urls.at(-1)!.searchParams.has('cursor'));
  } finally { await t.close(); }
});

test('rapid search finds a title beyond page one, resets paging and sends sorting to the server', async () => {
  const t = await setup();
  try {
    t.control.size = 2;
    await t.click(t.button('Watched'));
    assert.doesNotMatch(t.doc.querySelector('#watched-results')!.textContent!, /Memento/);
    const input = t.doc.querySelector<HTMLInputElement>('.fx-watched-search input')!;
    await t.set(input, 'Mem');
    await t.set(input, ' Memento ');
    await act(async () => {await new Promise(resolve => setTimeout(resolve, 300));});
    assert.deepEqual(t.control.urls.map(url => url.searchParams.get('q')), [null, 'Memento']);
    assert.equal(t.doc.querySelector('.fx-watched-count')!.textContent, '1 match');
    assert.match(t.doc.querySelector('#watched-results')!.textContent!, /Memento/);
    await t.set(t.doc.querySelector<HTMLSelectElement>('.fx-watched-toolbar select')!, 'titleAsc');
    assert.equal(t.control.urls.at(-1)!.searchParams.get('sort'), 'titleAsc');
    assert.equal(t.control.urls.at(-1)!.searchParams.get('q'), 'Memento');
    await t.click(t.doc.querySelector('[aria-label="Clear watched search"]')!);
    await t.click(t.button('Load more films'));
    const params = t.control.urls.at(-1)!.searchParams;
    assert.equal(params.get('sort'), 'titleAsc');
    assert.equal(params.get('q'), null);
    assert.equal(params.get('cursor'), '2');
  } finally { await t.close(); }
});

test('switching to Shows cancels pending pagination and a late film cannot replace a same-ID show', async () => {
  const t = await setup();
  try {
    t.control.size = 2;
    await t.click(t.button('Watched'));
    let finish!: (response: Response) => void;
    t.control.held = new Promise(resolve => {finish = resolve;});
    await t.click(t.button('Load more films'));
    const signal = t.control.signals.at(-1)!;
    assert(t.doc.querySelector<HTMLButtonElement>('.fx-watched-more')!.disabled);
    await t.click(t.button('Shows'));
    assert(signal.aborted);
    const shows = t.control.urls.at(-1)!;
    assert(shows.pathname.endsWith('/shows/watched'));
    assert(!shows.searchParams.has('cursor'));
    await act(async () => finish(reply({items: fixture.movies, total: 4, nextCursor: null})));
    assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 1);
    assert.match(t.doc.querySelector('#watched-results')!.textContent!, /Alien: Earth/);
    assert.equal(t.doc.querySelector('.fx-watched-more'), null);
  } finally { await t.close(); }
});

test('closing the per-film request cancels it, and a failed read can be retried in the dialog', async () => {
  const t = await setup('/app/watchlist?view=watched');
  try {
    let finish!: (response: Response) => void;
    t.control.held = new Promise(resolve => {finish = resolve;});
    await t.click(t.button('2 watches'));
    const signal = t.control.signals.at(-1)!;
    assert(t.doc.querySelector('dialog.fx-watched-history .fx-loading'));
    await t.click(t.doc.querySelector('.fx-watched-history [aria-label="Close"]')!);
    assert(signal.aborted);
    await act(async () => finish(reply(alienWatches)));
    assert.equal(t.doc.querySelector('dialog.fx-watched-history'), null);
    t.control.held = null;
    t.control.fail = true;
    await t.click(t.button('2 watches'));
    assert(t.doc.querySelector('dialog.fx-watched-history [role="alert"]'));
    t.control.fail = false;
    await t.click(t.button('Try again'));
    assert.equal(t.doc.querySelectorAll('.fx-watched-entries li').length, 2);
    assert(t.control.urls.slice(1).every(url => url.pathname.endsWith('/movie/348/watches')));
  } finally { await t.close(); }
});

test('legacy Watched results expand locally and a new sort resets the visible page', async () => {
  const t = await setup();
  try {
    t.control.held = Promise.resolve(reply(Array.from({length: 85}, (_, i) => ({
      userId: t.session.user.id, movie: {id: i + 1, title: 'Film ' + i},
    }))));
    await t.click(t.button('Watched'));
    const rows = () => t.doc.querySelectorAll('.fx-watched-row');
    assert.equal(rows().length, 40);
    await t.click(t.button('Load more films'));
    assert.equal(rows().length, 80);
    await t.click(t.button('Load more films'));
    assert.equal(rows().length, 85);
    assert(!t.button('Load more films'));
    await t.set(t.doc.querySelector<HTMLSelectElement>('.fx-watched-toolbar select')!, 'titleDesc');
    assert.equal(rows().length, 40);
    assert.match(rows()[0].textContent!, /Film 84/);
    assert.equal(t.control.reads, 1);
  } finally { await t.close(); }
});

test('a server returning the legacy film array can be searched and sorted without another full read', async () => {
  const t = await setup();
  try {
    t.control.legacy = true;
    await t.click(t.button('Watched'));
    await t.set(t.doc.querySelector<HTMLSelectElement>('.fx-watched-toolbar select')!, 'titleDesc');
    await t.set(t.doc.querySelector<HTMLInputElement>('.fx-watched-search input')!, 'Alien');
    await act(async () => {await new Promise(resolve => setTimeout(resolve, 300));});
    assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 1);
    assert.equal(t.control.reads, 1);
    await t.click(t.doc.querySelector('[aria-label="Actions for Alien"]')!);
    await t.click(t.button('Watch history'));
    assert.equal(t.doc.querySelectorAll('.fx-watched-entries li').length, 2);
    assert.equal(t.control.reads, 2);
  } finally { await t.close(); }
});
