import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FlixieApi, SessionChanged } from '../src/web/api';
import { account } from '../src/web/models';
import { catalogueSearchPage } from '../src/web/catalogueSearch';
import { site } from '../src/site';

const directory = resolve('.impeccable/review/people-search-favourites');
await mkdir(directory, { recursive: true });
const output = resolve(directory, `test-${process.pid}.mjs`);
const compiled = await build({ stdin: { contents: `export {default as PersonPage} from './src/web/PersonPage';export {default as SearchPage} from './src/web/SearchPage';export {default as DownloadPrompt} from './src/web/DownloadPrompt';export {SessionContext} from './src/web/auth';`, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' } });
await writeFile(output, compiled.outputFiles[0].contents);
const runtime = await import(pathToFileURL(output).href);
after(() => unlink(output));
const identity = { uid: 'fictional-alex-uid', token: async () => 'fictional-token' };
const kate = { id: 204, name: 'Kate Winslet', department: 'Acting', biography: 'Public biography. '.repeat(70), profileImgUrl: '/kate.jpg', dateOfBirth: '1975-10-05', placeOfBirth: 'Reading, Berkshire, England, UK' };
const searchRows = [
  { ...kate, media_type: 'person', known_for_department: 'Acting', known_for: [{ title: 'Titanic' }, { name: 'Mare of Easttown' }] },
  { id: 348, title: 'Alien', media_type: 'movie', poster_path: '/alien.jpg' },
  { id: 115004, name: 'Mare of Easttown', media_type: 'tv', poster_path: '/mare.jpg' },
];
const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
const profile = (saved: boolean) => ({ id: 'fictional-alex', username: 'Fictional Alex', externalId: identity.uid, favoritePeople: saved ? [kate] : [] });
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => { resolve = yes; });
  return { promise, resolve };
}

test('mixed catalogue search preserves film/TV identities and real people without exposing private or malformed fields', () => {
  const parsed = catalogueSearchPage({ results: [...searchRows, searchRows[0], { ...searchRows[0], id: 0 }, { ...searchRows[0], id: 9, adult: true }, { id: 3, name: 'Invalid', media_type: 'company' }] }, 'all', 1);
  assert.deepEqual(parsed.items.map(item => item.kind), ['person', 'movie', 'show']);
  const person = parsed.items[0];
  assert.equal(person.kind, 'person');
  if (person.kind === 'person') { assert.equal(person.name, 'Kate Winslet'); assert.deepEqual(person.knownFor, ['Titanic', 'Mare of Easttown']); }
  assert(!JSON.stringify(parsed).includes('biography'));
  assert.equal(catalogueSearchPage({ results: searchRows }, 'person', 1).items.length, 1);
  assert.equal(catalogueSearchPage({ results: [{ ...searchRows[0], id: 525, profileImgUrl: 'javascript:bad' }] }, 'person', 1).items[0].kind, 'person');
  assert.throws(() => catalogueSearchPage({}, 'all', 1));
  assert.throws(() => catalogueSearchPage({ results: [], page: 2 }, 'all', 1));
});

test('people filters and pagination use anonymous existing search endpoints; film-only consumers still receive only titles', async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const api = new FlixieApi('https://example.invalid', () => ({ ...identity, token: async () => { throw Error('Public search must not request a token'); } }), async (url, init) => {
    calls.push({ url: String(url), init });
    const page = Number(new URL(String(url)).searchParams.get('page'));
    return reply({ page, totalPages: 3, results: searchRows });
  });
  const controller = new AbortController();
  const result = await api.searchCatalogue('Kate & Winslet', 'person', 2, controller.signal);
  assert.equal(calls[0].url, 'https://example.invalid/search?value=Kate%20%26%20Winslet&type=person&page=2');
  assert.equal(calls[0].init?.signal, controller.signal);
  assert.equal(new Headers(calls[0].init?.headers).has('Authorization'), false);
  assert.equal(calls[0].init?.cache, 'no-store'); assert.equal(calls[0].init?.credentials, 'omit');
  assert.equal(result.items[0].kind, 'person'); assert.equal(result.totalPages, 3);
  assert.deepEqual((await api.search('Kate')).map(item => item.kind), ['movie', 'show']);
});

test('person favourites need just the authenticated POST or DELETE and its confirmed state', async () => {
  let saved = false;
  const calls: { url: string; init?: RequestInit }[] = [];
  const api = new FlixieApi('https://example.invalid', () => identity, async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/profiles/')) return reply({error:'Not found'},404);
    if (new URL(String(url)).pathname === '/users/fictional-alex') return reply(profile(saved));
    saved = init?.method === 'POST';
    return reply({ id: 'fixture-favourite', personId: 204, userId: 'fictional-alex', favourite: saved });
  });
  assert.equal((await api.setPersonFavourite(identity.uid, 'fictional-alex', 204, true))[0].id, 204);
  assert.equal(calls.length, 1);
  const post = calls.find(call => call.init?.method === 'POST')!;
  assert.equal(post.url, 'https://example.invalid/people/204/favorite/fictional-alex');
  assert.equal(new Headers(post.init?.headers).get('Authorization'), 'Bearer fictional-token');
  assert.equal(post.init?.body, '{}');
  await api.setPersonFavourite(identity.uid, 'fictional-alex', 204, true);
  assert.equal(calls.length, 2, 'a replay also takes one write');
  assert.deepEqual(await api.setPersonFavourite(identity.uid, 'fictional-alex', 204, false), []);
  assert.deepEqual(calls.map(call => call.init?.method), ['POST','POST','DELETE']);
});

test('a targeted favourite check accepts only the requested person and owner without loading the library', async () => {
  const calls: string[] = [];
  const signal = new AbortController().signal;
  const membership = {id: 'fictional-alex', personId: 204, favourite: true};
  let data: unknown = membership;
  const api = new FlixieApi('https://example.invalid', () => identity, async (url, init) => {
    calls.push(String(url));
    assert.equal(init?.signal, signal);
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fictional-token');
    return reply(data);
  });
  const read = (id = 204) => api.favouritePeople(identity.uid, membership.id, signal, id);
  assert.deepEqual(await read(), [{id: 204}]);
  data = {...membership, favourite: false};
  assert.deepEqual(await read(), []);
  for (const wrong of [{id:'fictional-maya'}, {personId:525}, {favourite:'false'}, {favourite:null}]) {
    data = {...membership, ...wrong};
    await assert.rejects(read());
  }
  await assert.rejects(read(-1));
  assert.deepEqual(calls, Array(6).fill('https://example.invalid/profiles/me?favouritePersonId=204'));
});

test('person membership checks a complete list only if the capped profile cannot answer or the route is missing', async () => {
  const paths: string[] = [];
  let status = 200;
  const api = new FlixieApi('https://example.invalid', () => identity, async url => {
    const path = new URL(String(url)).pathname;
    paths.push(path);
    return path === '/profiles/me' ? reply({id:'fictional-alex', relationship:'self', detailsVisible:true,
      favouritePeople:Array.from({length:30}, (_, i) => ({id:i + 1}))}, status) : reply(profile(true));
  });
  const forPerson = (id: number) => api.favouritePeople(identity.uid, 'fictional-alex', undefined, id);
  assert.ok((await forPerson(2)).some(person => person.id === 2));
  assert.deepEqual(paths.splice(0), ['/profiles/me']);
  assert.ok((await forPerson(204)).some(person => person.id === 204));
  assert.deepEqual(paths.splice(0), ['/profiles/me','/users/fictional-alex']);
  status = 404;
  assert.ok((await forPerson(204)).some(person => person.id === 204));
  assert.deepEqual(paths.splice(0), ['/profiles/me','/users/fictional-alex']);
  status = 403;
  await assert.rejects(forPerson(204));
  assert.deepEqual(paths, ['/profiles/me']);
});

test('denied reads, invalid people, malformed acknowledgements and unconfirmed writes never report success', async () => {
  for (const variant of ['wrong-owner', 'wrong-identity', 'missing-list', 'denied', 'receipt', 'readback']) {
    let writes = 0;
    const api = new FlixieApi('https://example.invalid', () => identity, async (_url, init) => {
      if (init?.method === 'POST') { writes++; return reply(variant === 'receipt' ? { personId: 525, userId: 'fictional-alex', favourite: true } : { personId: 204, userId: 'fictional-alex', favourite: false }); }
      if (variant === 'denied') return reply({ error: 'Sign in to continue.' }, 403);
      return reply(variant === 'wrong-owner' ? { ...profile(false), id: 'fictional-robin' } : variant === 'wrong-identity' ? { ...profile(false), externalId: 'fictional-robin-uid' } : variant === 'missing-list' ? { ...profile(false), favoritePeople: null } : profile(false));
    });
    await assert.rejects(['receipt', 'readback'].includes(variant) ? api.setPersonFavourite(identity.uid, 'fictional-alex', 204, true) : api.favouritePeople(identity.uid, 'fictional-alex'));
    assert.equal(writes, ['receipt', 'readback'].includes(variant) ? 1 : 0);
    await assert.rejects(api.setPersonFavourite(identity.uid, 'fictional-alex', -1, true));
  }
});

test('owner favourite reads project native list shapes to unique valid person IDs', async () => {
  const controller = new AbortController();
  let list: unknown[] = [204, { id: 204, name: 'Kate', private: 'not projected' }, { personId: 525 }, { person: { id: 287 } }];
  const api = new FlixieApi('https://example.invalid', () => identity, async (_url, init) => {
    assert.equal(init?.signal, controller.signal);
    return reply({ ...profile(false), favoritePeople: list });
  });
  assert.deepEqual(await api.favouritePeople(identity.uid, 'fictional-alex', controller.signal), [{ id: 204 }, { id: 525 }, { id: 287 }]);
  for (const invalid of [null, {}, { id: 0 }, { personId: -1 }, { id: 1.5 }, { id: 'invalid' }]) {
    list = [invalid];
    await assert.rejects(api.favouritePeople(identity.uid, 'fictional-alex', controller.signal));
  }
});

test('account changes while obtaining a token cannot write for either account', async () => {
  let current = identity, writes = 0;
  const api = new FlixieApi('https://example.invalid', () => ({...current, token: async () => { current = {...identity, uid:'fictional-robin-uid'}; return 'fixture'; }}), async (_url, init) => {
    if (init?.method === 'POST') writes++;
    return reply(profile(false));
  });
  await assert.rejects(api.setPersonFavourite(identity.uid, 'fictional-alex', 204, true), SessionChanged);
  assert.equal(writes, 0);
});

async function setup(guest = false) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { url: 'http://127.0.0.1/app/search?q=Kate' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, history: dom.window.history, PopStateEvent: dom.window.PopStateEvent, IS_REACT_ACT_ENVIRONMENT: true });
  dom.window.scrollTo = () => {};
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  let saved = false, writes = 0, refreshes = 0, logins = 0, fail = false;
  const pending = { write: null as null | Promise<Response> };
  const toasts: string[] = [], reads: string[] = [];
  const session = { user: guest ? null : account({ id: 'fictional-alex', externalId: identity.uid, username: 'Fictional Alex' }, identity.uid), api: new FlixieApi('https://example.invalid', () => session.user ? { ...identity, uid: session.user.externalId } : null, async (url, init) => {
    const path = new URL(String(url));
    if (path.pathname === '/search') { reads.push(path.search); return reply({ page: Number(path.searchParams.get('page')), totalPages: 2, results: searchRows }); }
    if (path.pathname === '/people/204') return reply(kate);
    if (path.pathname.endsWith('/credits')) return reply({ allCredits: [], crewCredits: [], knownForCredits: [] });
    if (path.pathname === '/profiles/me') {
      assert.equal(path.search, '?favouritePersonId=204');
      reads.push(path.pathname);
      return reply({id:'fictional-alex', personId:204, favourite:saved});
    }
    if (path.pathname === '/users/fictional-alex') throw Error('Unexpected full library read');
    writes++;
    if (pending.write) return pending.write;
    if (fail) return reply({ error: 'This favourite could not be saved.' }, 400);
    saved = init?.method === 'POST';
    return reply({ id: 'fixture-favourite', userId: 'fictional-alex', personId: 204, favourite: saved });
  }) };
  const actions = { saved: () => false, save: async () => {}, busyIds: new Set<string>(), open: () => { logins++; }, refresh: () => { refreshes++; }, toast: (value: string) => { toasts.push(value); } };
  const render = (page: 'search' | 'person', query = 'Kate') => act(async () => root.render(createElement(runtime.SessionContext.Provider, { value: session }, createElement(page === 'search' ? runtime.SearchPage : runtime.PersonPage, page === 'search' ? { key: query, query, actions } : { id: 204, actions, revision: refreshes }))));
  const button = (text: string) => [...document.querySelectorAll('button')].find(button => button.textContent === text)!;
  return { dom, doc: dom.window.document, session, actions, pending, toasts, reads, render, button, writes: () => writes, logins: () => logins, refreshes: () => refreshes,
    fail: (value: boolean) => { fail = value; },
    click: (button: HTMLElement) => act(async () => button.click()),
    close: async () => { await act(async () => root.unmount()); dom.window.close(); } };
}

test('search people, open their page and favourite/unfavourite through the real API integration', async () => {
  const t = await setup();
  try {
    await t.render('search');
    assert(t.doc.querySelector('a[href="/movies/348"]')); assert(t.doc.querySelector('a[href="/shows/115004"]'));
    await t.click(t.button('People'));
    assert.match(t.reads.at(-1)!, /type=person/);
    assert.equal(t.doc.querySelectorAll('.fx-search-person').length, 1);
    assert.equal(t.doc.querySelector('a[href="/movies/348"]'), null);
    const link = t.doc.querySelector('a[href="/people/204"]') as HTMLElement;
    assert.match(link.textContent!, /Known for Titanic, Mare of Easttown/);
    await t.click(link); assert.equal(t.dom.window.location.pathname, '/people/204');
    await t.render('person');
    await t.click(t.button('Favourite'));
    assert.equal(t.doc.querySelector('.fx-person-favourite button')?.getAttribute('aria-pressed'), 'true');
    assert.equal(t.toasts.at(-1), 'Added to your favourite people');
    await t.render('person');
    assert(t.button('Favourited'));
    await t.click(t.button('Favourited'));
    assert.equal(t.doc.querySelector('.fx-person-favourite button')?.getAttribute('aria-pressed'), 'false');
    assert.equal(t.writes(), 2); assert.equal(t.refreshes(), 0);
    assert.equal(t.reads.filter(path => path === '/profiles/me').length, 1, 'only the initial status read');
    const bio = t.doc.querySelector('.fx-person-biography p')!;
    await t.click(t.button('Read full biography'));
    assert.equal(t.doc.querySelector('.fx-person-biography p'), bio);
    assert.equal(t.button('Read less').getAttribute('aria-expanded'), 'true');
  } finally { await t.close(); }
});

test('changing search type and query resets pagination and keeps person-empty feedback specific', async () => {
  const t = await setup();
  try {
    await t.render('search'); await t.click(t.button('Next'));
    assert.match(t.reads.at(-1)!, /page=2/);
    await t.click(t.button('People')); assert.match(t.reads.at(-1)!, /type=person&page=1/);
    await t.render('search', 'Nolan'); assert.match(t.reads.at(-1)!, /value=Nolan&type=all&page=1/);
    t.session.api.searchCatalogue = async () => ({ items: [], page: 1, totalPages: 1 });
    await t.click(t.button('People'));
    assert.match(t.doc.body.textContent!, /No people found/);
  } finally { await t.close(); }
});

test('guest hearts open sign-in without a write; failed saves keep retry and never show a saved heart', async () => {
  const guest = await setup(true);
  try { await guest.render('person'); await guest.click(guest.button('Favourite')); assert.equal(guest.logins(), 1); assert.equal(guest.writes(), 0); }
  finally { await guest.close(); }
  const t = await setup();
  try {
    t.fail(true); await t.render('person'); await t.click(t.button('Favourite'));
    assert.match(t.doc.querySelector('[role=alert]')!.textContent!, /favourite could not be saved/);
    assert.equal(t.doc.querySelector('.fx-person-favourite button')?.getAttribute('aria-pressed'), 'false');
    assert.equal(t.toasts.length, 0);
    assert.equal(t.doc.querySelector('.fx-person-heading [role=alert]'), null, 'feedback must not stretch the name/action row');
    assert(t.doc.querySelector('.fx-person-details > .fx-person-favourite-error'));
    t.fail(false); await t.click(t.button('Reload favourites')); await t.click(t.button('Favourite'));
    assert(t.button('Favourited'));
  } finally { await t.close(); }
});

test('duplicate clicks are locked and a late completion after account change cannot affect the new viewer', async () => {
  const t = await setup(), pending = deferred<Response>();
  try {
    await t.render('person'); t.pending.write = pending.promise;
    const heart = t.button('Favourite');
    await act(async () => { heart.click(); heart.click(); });
    assert.equal(t.writes(), 1);
    t.session.user = null; await t.render('person');
    assert.equal(t.doc.querySelector('.fx-person-favourite button')?.getAttribute('aria-pressed'), 'false');
    await act(async () => pending.resolve(reply({ userId: 'fictional-alex', personId: 204 })));
    assert.equal(t.toasts.length, 0); assert.equal(t.refreshes(), 0);
    assert(t.button('Favourite'));
  } finally { await t.close(); }
});

test('download uses official local artwork, accessible store links and independent copy/actions for wide layouts', async () => {
  const doc = new JSDOM(renderToStaticMarkup(createElement(runtime.DownloadPrompt))).window.document;
  const links = [...doc.querySelectorAll('.fx-store-badges a')];
  assert.deepEqual(links.map(a => a.getAttribute('href')), [site.iosUrl, site.androidUrl]);
  assert.deepEqual(links.map(a => a.querySelector('img')?.alt), ['Download on the App Store', 'Get it on Google Play']);
  assert.equal(doc.querySelector('.fx-download-copy .fx-store-badges'), null);
  assert.equal(doc.querySelector('.fx-download-prompt > img')?.getAttribute('src'), '/web/flixie-f.png');
  assert((await readFile('public/web/stores/app-store.svg', 'utf8')).includes('<svg'));
  assert.equal((await readFile('public/web/stores/google-play.png')).subarray(1, 4).toString(), 'PNG');
});
