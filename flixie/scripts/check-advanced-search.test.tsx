import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { FlixieApi } from '../src/web/api';
import { catalogueSearchPage, featuredPerson, searchCredits } from '../src/web/catalogueSearch';
import { talentCredits } from '../src/web/personDetails';
import { sharedTitles } from '../src/web/sharedTitles';
import { parseRoute } from '../src/web/routing';

const directory = resolve('.impeccable/review/advanced-search');
await mkdir(directory, { recursive: true });
const output = resolve(directory, `test-${process.pid}.mjs`);
const compiled = await build({ stdin: { contents: `export {default as AdvancedSearchPage} from './src/web/AdvancedSearchPage';export {default as SearchPage} from './src/web/SearchPage';export {SessionContext} from './src/web/auth';`, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' } });
await writeFile(output, compiled.outputFiles[0].contents);
const runtime = await import(pathToFileURL(output).href);
after(() => unlink(output));
const people = [
  { id: 11288, name: 'Robert Pattinson', media_type: 'person', known_for_department: 'Acting' },
  { id: 525, name: 'Christopher Nolan', media_type: 'person', known_for_department: 'Directing' },
  { id: 910003, name: 'Fictional Filmmaker', media_type: 'person', known_for_department: 'Writing' },
];
const row = (id: number, title: string, type = 'movie', extra = {}) => ({ id, title, type, releaseDate: '2026-07-17', popularity: 10, ...extra });
const credits = (allCredits: unknown[] = [], crewCredits: unknown[] = [], knownForCredits: unknown[] = []) => ({ allCredits, crewCredits, knownForCredits });
const first = credits([row(11, 'The Odyssey', 'movie', { popularity: 30 }), row(12, 'Tenet'), row(11, 'Fictional Shared Series', 'tv'), row(22, 'Alien')]);
const second = credits([], [row(11, 'The Odyssey', 'movie', { job: 'Director', posterPath: '/odyssey.jpg' }), row(11, 'The Odyssey', 'movie', { job: 'Writer' }), row(12, 'Tenet', 'movie', { job: 'Director' }), row(11, 'Fictional Shared Series', 'tv', { job: 'Executive Producer' })]);
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(yes => { resolve = yes; }); return { promise, resolve }; }

test('full credit matching keeps movie/TV identities, roles, metadata and popularity; excludes known-for-only titles', () => {
  const a = talentCredits(credits([...first.allCredits, row(11, 'The Odyssey', 'movie', { posterPath: '/fallback.jpg', popularity: 40 })], [row(11, 'The Odyssey', 'movie', { job: '' })], [row(99, 'Known for only')]));
  const b = talentCredits(credits([], [...second.crewCredits, row(99, 'Known for only')], [row(22, 'Alien')]));
  const result = sharedTitles(a, b);
  assert.deepEqual(result.map(title => `${title.kind}:${title.id}`), ['movie:11', 'show:11', 'movie:12']);
  assert.deepEqual(result[0].firstRoles, ['Cast', 'Crew']);
  assert.deepEqual(result[0].secondRoles, ['Director', 'Writer']);
  assert.equal(result[0].posterPath, '/fallback.jpg'); assert.equal(result[0].popularity, 40);
  assert.deepEqual(sharedTitles(talentCredits(credits()), b), []);
  assert.throws(() => talentCredits({ allCredits: [] }));
});

test('Advanced Search has a public Search route without changing ordinary query routing', () => {
  assert.deepEqual(parseRoute('/app/search', '?advanced=1'), { page: 'search', query: '', advanced: true });
  assert.deepEqual(parseRoute('/app/search', '?q=Alien'), { page: 'search', query: 'Alien' });
});

async function setup() {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://127.0.0.1/app/search?advanced=1' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, history: dom.window.history, PopStateEvent: dom.window.PopStateEvent, IS_REACT_ACT_ENVIRONMENT: true });
  dom.window.scrollTo = () => {};
  dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  const calls: { path: string; signal?: AbortSignal; init?: RequestInit }[] = [];
  const control = { failCredits: false, failSearch: false, pageCount: 1, second, pending: null as null | Promise<Response>, alternate: credits() };
  const api = new FlixieApi('https://example.invalid', () => null, async (url, init) => {
    const path = new URL(String(url)); calls.push({ path: path.pathname + path.search, signal: init?.signal as AbortSignal, init });
    if (path.pathname === '/search') {
      if (control.failSearch) return reply({ error: 'People could not be loaded.' }, 500);
      const q = path.searchParams.get('value')!.toLowerCase();
      return reply({ page: Number(path.searchParams.get('page')), totalPages: control.pageCount, results: people.filter(person => person.name.toLowerCase().includes(q)) });
    }
    if (control.pending) return control.pending;
    if (control.failCredits) return reply({ error: 'Credits could not be loaded.' }, 500);
    return reply(path.pathname === '/people/11288/credits' ? first : path.pathname === '/people/525/credits' ? control.second : control.alternate);
  });
  // Ordinary Search has separate public discovery panels on desktop.
  api.detectedCountry = async () => 'GB';
  api.discovery = async () => [];
  const { createRoot } = await import('react-dom/client'); const root = createRoot(document.getElementById('root')!);
  const render = (visible = true, advanced = true, query = '') => act(async () => root.render(visible ? createElement(runtime.SessionContext.Provider, { value: { api, user: null } }, createElement(runtime.SearchPage, { query, advanced, actions: { saved: () => false, busyIds: new Set() } })) : null));
  const buttons = () => [...document.querySelectorAll('button')];
  const button = (text: string) => buttons().find(button => button.textContent?.includes(text))!;
  const click = (element: HTMLElement) => act(async () => element.click());
  const choose = async (slot: string, name: string) => {
    await click(button(slot));
    assert.equal(document.activeElement?.id, 'fx-person-query');
    const input = document.querySelector('dialog input') as HTMLInputElement;
    await act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(input, name); input.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
    await act(async () => document.querySelector('dialog form')!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
  };
  return { dom, calls, control, render, button, click, choose, text: () => document.body.textContent!, close: async () => { await act(async () => root.unmount()); dom.window.close(); } };
}

test('Search exposes the feature and an empty-state entry, with a disabled incomplete pair', async () => {
  const ui = await setup(); try {
    await ui.render(true, false); assert(document.querySelector('a[href="/app/search?advanced=1"]')); assert(ui.text().includes('Who worked together?'));
    await ui.render(); assert(ui.button('Find shared titles').disabled); assert(!ui.calls.length);
    await ui.choose('First person', 'Robert'); await ui.click(ui.button('Robert Pattinson')); assert(ui.button('Find shared titles').disabled);
  } finally { await ui.close(); }
});

test('example goes directly to both credit lists, shows full film/TV roles, and filters without further requests', async () => {
  const ui = await setup(); try {
    await ui.render(); await ui.click(ui.button('Try this pair'));
    assert(ui.text().includes('The Odyssey')); assert(ui.text().includes('Tenet')); assert(ui.text().includes('Fictional Shared Series'));
    assert(ui.text().includes('Director, Writer')); assert(!ui.text().includes('Alien'));
    assert.equal(document.querySelectorAll('.fx-shared-list > li').length, 3);
    assert.equal(document.querySelector('.fx-shared-list a')?.getAttribute('href'), '/movies/11');
    const reads = ui.calls.length; await ui.click(ui.button('Shows'));
    assert.equal(document.querySelectorAll('.fx-shared-list > li').length, 1); assert.equal(document.querySelector('.fx-shared-list a')?.getAttribute('href'), '/shows/11');
    await ui.click(ui.button('Films')); assert.equal(document.querySelectorAll('.fx-shared-list > li').length, 2); assert.equal(ui.calls.length, reads);
    assert(ui.calls.every(call => !call.init?.method || call.init.method === 'GET'));
    assert(ui.calls.every(call => !new Headers(call.init?.headers).has('Authorization')));
    assert.deepEqual(ui.calls.map(call => call.path), ['/people/11288/credits', '/people/525/credits']);
    assert.equal(document.querySelectorAll('.fx-pair-choice img').length, 2);
  } finally { await ui.close(); }
});

test('picker excludes the other person, cancels without changes, pages, and retries failed searches', async () => {
  const ui = await setup(); try {
    await ui.render(); await ui.click(ui.button('Try this pair')); ui.control.pageCount = 2;
    await ui.choose('Second person', 'Robert'); assert(!document.querySelector('.fx-person-picker-list')); assert(ui.text().includes('No people found'));
    await ui.click(ui.button('Next')); assert(ui.calls.at(-1)?.path.includes('page=2'));
    await ui.click(document.querySelector('button[aria-label="Close"]') as HTMLElement);
    assert(ui.text().includes('Christopher Nolan'));
    ui.control.failSearch = true; await ui.choose('Second person', 'Fictional'); assert(document.querySelector('dialog .fx-error'));
    ui.control.failSearch = false; await ui.click(ui.button('Try again')); await ui.click(ui.button('Fictional Filmmaker'));
    assert(ui.text().includes('No titles in common yet')); assert(!ui.text().includes('The Odyssey'));
  } finally { await ui.close(); }
});

test('credit failure is distinct from empty and retry recovers the same selected pair', async () => {
  const ui = await setup(); try {
    ui.control.failCredits = true; await ui.render(); await ui.click(ui.button('Try this pair'));
    assert(!ui.text().includes('No titles in common yet')); assert(ui.text().includes('Try again'));
    ui.control.failCredits = false; await ui.click(ui.button('Try again')); assert(ui.text().includes('The Odyssey'));
  } finally { await ui.close(); }
});

test('changing a person rejects obsolete credit responses, even when transport ignores abort', async () => {
  const ui = await setup(); try {
    const pending = deferred<Response>(); ui.control.pending = pending.promise;
    await ui.render(); await ui.click(ui.button('Try this pair'));
    const oldSignals = ui.calls.filter(call => call.path.includes('/credits')).map(call => call.signal);
    ui.control.pending = null; await ui.choose('Second person', 'Fictional'); await ui.click(ui.button('Fictional Filmmaker'));
    assert(oldSignals.every(signal => signal?.aborted)); assert(ui.text().includes('No titles in common yet'));
    await act(async () => pending.resolve(reply(second))); assert(!ui.text().includes('The Odyssey'));
  } finally { await ui.close(); }
});

test('Back restoration retains people, selected media filter and shared-title results', async () => {
  const ui = await setup(); try {
    await ui.render(); await ui.click(ui.button('Try this pair')); await ui.click(ui.button('Shows'));
    const snapshot = history.state; assert.equal(snapshot.fxAdvancedSearch.filter, 'show');
    await ui.render(false); history.pushState(null, '', '/shows/11');
    const restored = new Promise<void>(resolve =>
      ui.dom.window.addEventListener('popstate', () => resolve(), {once:true}));
    history.back();
    await restored;
    await ui.render();
    assert(ui.text().includes('Robert Pattinson')); assert(ui.text().includes('Christopher Nolan'));
    assert.equal(document.querySelectorAll('.fx-shared-list > li').length, 1);
    assert.equal(ui.button('Shows').getAttribute('aria-pressed'), 'true');
  } finally { await ui.close(); }
});


test('a filtered empty state can return to all shared titles without more reads', async () => {
  const ui = await setup(); try {
    ui.control.second = credits([], second.crewCredits.filter(value => (value as { type?: string }).type !== 'tv'));
    await ui.render(); await ui.click(ui.button('Try this pair')); const reads = ui.calls.length;
    await ui.click(ui.button('Shows')); assert(ui.text().includes('No shared shows'));
    await ui.click(ui.button('Show all shared titles')); assert(ui.text().includes('The Odyssey'));
    assert.equal(document.querySelectorAll('.fx-shared-list > li').length, 2); assert.equal(ui.calls.length, reads);
  } finally { await ui.close(); }
});

test('picker focuses search and late debounce never resets an explicitly selected page', async () => {
  const ui = await setup(); try {
    ui.control.pageCount = 2; await ui.render(); await ui.choose('First person', 'Robert');
    await ui.click(ui.button('Next'));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 450)); });
    assert(ui.text().includes('Page 2 of 2')); assert(ui.calls.at(-1)?.path.includes('page=2'));
  } finally { await ui.close(); }
});

test('scrolling bounds history writes and a title click preserves the latest scroll before leaving', async () => {
  const ui = await setup(); try {
    await ui.render(); await ui.click(ui.button('Try this pair'));
    const replace = history.replaceState.bind(history); let writes = 0;
    history.replaceState = (...args) => { writes++; replace(...args); };
    Object.defineProperty(window, 'scrollY', { value: 525, configurable: true });
    await act(async () => { for (let n = 0; n < 60; n++) window.dispatchEvent(new ui.dom.window.Event('scroll')); });
    assert.equal(writes, 0, 'a burst of scroll events must not write history for every frame');
    await ui.click(document.querySelector('.fx-shared-list a') as HTMLElement);
    assert.equal(window.location.pathname, '/movies/11');
    history.back(); await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(history.state.fxAdvancedSearch.scroll, 525);
    assert.equal(history.state.fxAdvancedSearch.pair[0].name, 'Robert Pattinson');
  } finally { await ui.close(); }
});

test('All puts real directing work under the matched profile and keeps direct results on credits failure', async () => {
  const ui = await setup();
  try {
    await ui.render(true, false, 'Nolan');
    const section = document.querySelector('.fx-search-credits')!;
    assert.equal(section.previousElementSibling?.querySelector('a')?.getAttribute('href'), '/people/525');
    assert.equal(section.querySelector('h2')?.textContent, 'Directed by Nolan');
    assert.deepEqual([...section.querySelectorAll('a')].map(a=>a.getAttribute('href')), ['/movies/11','/movies/12']);
    await ui.click(ui.button('People'));
    assert.equal(document.querySelectorAll('.fx-search-credits').length, 0);
    ui.control.failCredits = true;
    await ui.render(true, false, 'Robert Pattinson');
    await ui.click(ui.button('All'));
    assert.equal(document.querySelectorAll('.fx-search-credits').length, 0);
    assert.equal(document.querySelector('.fx-search-person a')?.getAttribute('href'), '/people/11288');
    assert.equal(document.querySelectorAll('[role=alert]').length,0);
  } finally { await ui.close(); }
});

test('featured work matches one clear identity, respects media type, removes direct hits and ranks at most four', () => {
  const {items} = catalogueSearchPage({results:[
    {media_type:'movie',id:11,title:'Direct match'},
    {...people[0],known_for:[{media_type:'tv',id:11,overview:'A public summary'}]}
  ]}, 'all', 1);
  assert.equal(featuredPerson('Pattinson',items), undefined);
  const match = featuredPerson(' ROBERT PATTINSON ', items)!;
  const result = searchCredits(match,talentCredits(credits([
    row(11,'Direct match','movie',{popularity:500}),
    row(12,'Fifth choice','movie',{popularity:1}),
    row(11,'A show','tv',{popularity:90,voteAverage:8.2}),
    row(13,'Third','movie',{popularity:20}),
    row(14,'Fourth','movie',{popularity:10}),
    row(15,'Second','movie',{popularity:25}),
  ])),items);
  assert.equal(result.heading, 'Known for');
  assert.deepEqual(result.titles.map(item=>item.title),['A show','Second','Third','Fourth']);
  assert.equal(result.titles[0].overview,'A public summary');
  assert.equal(result.titles[0].score,8.2);
});
