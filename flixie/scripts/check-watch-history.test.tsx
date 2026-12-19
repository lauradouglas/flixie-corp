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
import {watchedLibrary, selectWatched, watchedDate} from '../src/web/watchedLibrary';
import {appRouteTitle, parseRoute} from '../src/web/routing';
import {userProfile} from '../src/web/userProfiles';
import {historyFixture} from './fixtures/watch-history';

const fixture = historyFixture();
const items = watchedLibrary(fixture.movies, fixture.shows, fixture.watches, 'fixture-casey');
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

test('full watched collection includes unsaved and legacy titles, distinct movie/TV IDs and separate viewings', () => {
  assert.equal(items.length, 5);
  assert.equal(items.filter(item => item.film.id === 348).length, 2);
  assert.equal(items.find(item => item.film.title === 'Alien')!.entries.length, 2);
  assert(items.some(item => item.film.title === 'Interstellar'));
  assert(!watchlist(fixture.library).some(item => item.title === 'Interstellar'));
  assert.equal(items.find(item => item.film.id === 569094)!.entries.length, 0);
});
test('missing dates and ratings stay unknown; show dates describe collection membership', () => {
  const memento = items.find(item => item.film.title === 'Memento')!;
  assert.equal(memento.rating, null); assert.equal(memento.date, null); assert.equal(watchedDate(memento), 'Date unsure');
  assert.equal(watchedDate(items.find(item => item.film.kind === 'show')!), 'Added to watched 12 Dec 2026');
  assert.equal(watchedDate({...memento, film: {...memento.film, kind: 'show'}}), 'Added date unknown');
});
test('removed records and duplicate watches do not inflate history, and foreign owners fail closed', () => {
  const parsed = watchedLibrary([...fixture.movies, {...fixture.movies[0], removed: true}], fixture.shows, [...fixture.watches, fixture.watches[0], {...fixture.watches[0], id: 'removed', removed: true}], 'fixture-casey');
  assert.equal(parsed.length, 5); assert.equal(parsed[0].entries.length, 2);
  assert.throws(() => watchedLibrary(fixture.movies, fixture.shows, [{...fixture.watches[0], userId: 'someone-else'}], 'fixture-casey'));
  assert.throws(() => watchedLibrary({}, [], [], 'fixture-casey'));
});
test('query, media and sorting combine without mutating source; unknown dates stay last in either direction', () => {
  const before = JSON.stringify(items);
  assert.deepEqual(selectWatched(items, ' ALIEN ', 'movie', 'titleAsc').map(item => item.film.title), ['Alien']);
  assert.deepEqual(selectWatched(items, '', 'show', 'dateDesc').map(item => item.film.title), ['Alien: Earth']);
  assert.equal(selectWatched(items, '', 'movie', 'dateAsc').at(-1)!.film.title, 'Memento');
  assert.equal(selectWatched(items, '', 'movie', 'dateDesc').at(-1)!.film.title, 'Memento');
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
    const path = new URL(String(url)).pathname; calls.push(path);
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fictional-token'); assert.equal(init?.signal, controller.signal);
    return reply(path.endsWith('/movies/watched') ? fixture.movies : path.endsWith('/shows/watched') ? fixture.shows : fixture.watches);
  });
  assert.equal((await api.watchedLibrary(uid, 'fixture-casey', controller.signal)).length, 5);
  assert.equal(calls.length, 3); assert(calls.every(path => path.startsWith('/users/fixture-casey/')));
  uid = 'different-uid'; await assert.rejects(api.watchedLibrary('fictional-uid', 'fixture-casey'), SessionChanged);
  const late = new FlixieApi('https://fixture.invalid', () => ({uid, token: async () => 'fixture'}), async () => {uid = 'switched'; return reply([]);});
  uid = 'opening'; await assert.rejects(late.watchedLibrary('opening', 'fixture-casey'), SessionChanged);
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
  const control = {reads: 0, fail: false, held: null as Promise<Response> | null};
  const api = new FlixieApi('https://fixture.invalid', () => ({uid: session.user.externalId, token: async () => 'fictional-token'}), async url => {
    control.reads++;
    if (control.fail) return reply({error: 'History unavailable. Please retry.'}, 503);
    const data = historyFixture(session.user.id), path = new URL(String(url)).pathname;
    if (control.held && path.endsWith('/movies/watched')) return control.held;
    if (session.user.id === 'fictional-new-owner') return reply(path.endsWith('/movies/watched') ? [{userId: session.user.id, movie: {id: 999, title: 'Obsession'}, watchedAt: null}] : []);
    return reply(path.endsWith('/movies/watched') ? data.movies : path.endsWith('/shows/watched') ? data.shows : data.watches);
  });
  api.terms = async () => ({accepted: true}); api.inbox = async () => ({items: [], nextCursor: null, unreadCount: 0});
  api.watchlist = async () => watchlist(fixture.library); api.watchlistDetails = async () => watchlist(fixture.library);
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

test('switch lazily loads complete history, removes the heading and retains both searches and sorting', async () => {
  const t = await setup(); try {
    assert.equal(t.control.reads, 0); assert.equal(t.doc.querySelector('#watchlist-heading'), null);
    await t.set(t.doc.querySelector<HTMLInputElement>('.fx-watchlist-search input')!, 'Spider-Man');
    await t.click(t.button('Watched'));
    assert.equal(t.dom.window.location.search, '?view=watched'); assert.equal(t.doc.querySelectorAll('.fx-watched-row').length, 4);
    assert.match(t.doc.querySelector('#watched-results')!.textContent!, /Interstellar/);
    await t.set(t.doc.querySelector<HTMLInputElement>('.fx-watched-search input')!, 'Memento');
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
    await t.click(t.button('2 watches'));
    const sheet = t.doc.querySelector('dialog.fx-watched-history')!;
    assert.match(sheet.textContent!, /18 December 2026/); assert.match(sheet.textContent!, /31 October 2025/);
    assert.equal(sheet.querySelectorAll('.fx-watched-entries > li').length, 2);
    assert(!t.doc.body.textContent!.includes('Fictional spoiler review'));
    await t.click([...sheet.querySelectorAll('button')].find(node => node.textContent?.startsWith('Read your review'))!);
    assert(!t.doc.body.textContent!.includes('Fictional spoiler review'));
    assert(t.doc.querySelector('.fx-review-reader'));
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
