import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { account } from '../src/web/models';
import type { InboxItem } from '../src/web/social';

const output = resolve(`.impeccable/review/notification-panel-${process.pid}.mjs`);
await mkdir(resolve('.impeccable/review'), { recursive: true });
const compiled = await build({ stdin: { contents: `export {ConnectedApp} from './src/web/WebApp';export {SessionContext} from './src/web/auth';`, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' } });
await writeFile(output, compiled.outputFiles[0].contents);
const runtime = await import(pathToFileURL(output).href);
after(() => unlink(output));

function notice(id = 'fictional-invite:one', read = false): InboxItem {
  return { id, type: 'FRIEND_REQUEST', event: '', requestId: null, planId: null, title: 'A film night for Alien', message: 'Maya invited you to watch Alien.', read, createdAt: '2026-12-19T10:00:00Z', sender: { id: 'fictional-maya', username: 'maya_cinema', firstName: 'Maya', avatar: {}, profileBadges: ['OG_USER', 'FRAME:OG_USER'] }, destination: { native: false, href: '/app/friends', label: 'View invitation' } };
}
async function setup({ wide = true, path = '/app/watchlist', initial = [notice(), notice('fictional-read', true)], initialFailure = false, counts = false } = {}) {
  const dom = new JSDOM('<!doctype html><head></head><body><div id="root"></div></body>', { url: 'https://www.flixie.co.uk' + path });
  dom.window.scrollTo = () => {};
  dom.window.HTMLElement.prototype.scrollTo = () => {};
  dom.window.HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', ''); this.querySelector<HTMLElement>('button')?.focus(); };
  dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  const mediaListeners = new Set<() => void>();
  const media = { matches: wide, media: '(min-width: 641px)', addEventListener: (_: string, listener: () => void) => mediaListeners.add(listener), removeEventListener: (_: string, listener: () => void) => mediaListeners.delete(listener) };
  Object.defineProperty(dom.window, 'matchMedia', { value: () => media });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Element: dom.window.Element, history: dom.window.history, PopStateEvent: dom.window.PopStateEvent, ResizeObserver: class { observe() {} disconnect() {} }, IS_REACT_ACT_ENVIRONMENT: true });
  let notices = initial.map(item => ({ ...item })), failWrite = false, failRead = initialFailure, inboxReads = 0, cursor: string | null = null, libraryReads = 0;
  const mutations: unknown[] = [];
  const reads: string[] = [];
  const me = account({ id: 'fictional-alex', externalId: 'fictional-alex-uid', username: 'fixture_alex', firstName: 'Alex', completedSetup: true, country: { abbreviation: 'GB' } }, 'fictional-alex-uid');
  const api = {
    request:async()=>[],cinemaDiscovery:async()=>[],
    trendingMovies: async () => [],
    terms: async () => ({ accepted: true }), watchlist: async () => { libraryReads++; return []; }, watchlistDetails: async () => [], watchSoon: async () => [], diary: async () => [], continued: async () => [], friends: async () => [], plans: async () => [], profileFriends: async () => [], friendRequests: async () => [],
    inbox: async (_uid: string, _id: string, pageCursor?: string, _signal?: AbortSignal, mode?: 'count') => {
      inboxReads++;
      reads.push(mode ?? 'page');
      if (failRead) throw Error('Inbox unavailable. Please try again.');
      if (counts && mode === 'count') return {unreadCount: notices.filter(item => !item.read).length};
      return { items: pageCursor ? [notice('fictional-older')] : notices.map(item => ({ ...item })), unreadCount: notices.filter(item => !item.read).length, nextCursor: pageCursor ? null : cursor };
    },
    setNotificationRead: async (uid: string, id: string, read: boolean) => {
      if (failWrite) throw Error('Could not save the read status. Please try again.');
      mutations.push({ uid, id, read }); notices = notices.map(item => item.id === id ? { ...item, read } : item); return { id, read };
    },
    readAllNotifications: async (uid: string) => { mutations.push({ uid, all: true }); notices = notices.map(item => ({ ...item, read: true })); return { success: true }; },
  };
  const session = { api, user: me, identity: { uid: me.externalId }, loading: false, error: '', local: false, signIn: async () => {}, join: async () => {}, provider: async () => {}, signOut: async () => {}, reset: async () => {}, reloadProfile: async () => {} };
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  const render = (overrides = {}) => act(async () => root.render(createElement(runtime.SessionContext.Provider, { value: { ...session, ...overrides } }, createElement(runtime.ConnectedApp))));
  await render();
  const doc = dom.window.document;
  const click = async (element: Element | null) => { assert(element); await act(async () => (element as HTMLElement).click()); };
  const bell = () => doc.querySelector<HTMLElement>('.fx-notification-bell')!;
  const panel = () => doc.querySelector<HTMLDialogElement>('.fx-notification-panel[open]');
  return { dom, doc, me, api, render, click, bell, panel, mutations, reads, get inboxReads() { return inboxReads; }, get libraryReads() { return libraryReads; }, setFailWrite: (value: boolean) => { failWrite = value; }, setFailRead: (value: boolean) => { failRead = value; }, setCursor: () => { cursor = 'fictional-page-2'; }, resize: async (value: boolean) => act(async () => { media.matches = value; mediaListeners.forEach(listener => listener()); }), close: async () => { await act(async () => root.unmount()); dom.window.close(); } };
}

test('the closed bell polls counts and only opens a page on demand, reusing a recent read', async context => {
  let now = Date.now();
  context.mock.method(Date, 'now', () => now);
  for (const wide of [false, true]) {
    const t = await setup({wide, counts:true});
    try {
      Object.defineProperty(t.doc, 'visibilityState', {value:'visible'});
      assert.deepEqual(t.reads, ['count']);
      assert.equal(t.bell().getAttribute('aria-label'), 'Notifications, 1 unread');
      now += 60_000;
      await act(async () => t.dom.window.dispatchEvent(new t.dom.window.Event('focus')));
      assert.deepEqual(t.reads, ['count','count']);
      await t.click(t.bell());
      assert.deepEqual(t.reads, ['count','count','page']);
      assert.equal(t.doc.querySelectorAll('.fx-notifications-list li').length, 2);
      await t.click(t.doc.querySelector('[aria-label^="Mark read:"]'));
      assert.equal(t.bell().getAttribute('aria-label'), 'Notifications');
      if (wide) {
        await t.click(t.panel()!.querySelector('[aria-label="Close"]'));
        await t.click(t.bell());
        assert.equal(t.panel()!.querySelector('[data-unread=true]'), null);
        assert.equal(t.inboxReads, 3);
      }
    } finally { await t.close(); }
  }
});

test('opening the inbox supersedes a slow count and ignores its late response', async context => {
  let now = Date.now();
  context.mock.method(Date, 'now', () => now);
  const t = await setup({counts:true});
  try {
    Object.defineProperty(t.doc, 'visibilityState', {value:'visible'});
    let finish!: () => void, pending: AbortSignal | undefined;
    const inbox = t.api.inbox;
    t.api.inbox = (...args) => args[4] === 'count' ? new Promise(resolve => {
      pending = args[3];
      finish = () => resolve({unreadCount:99});
    }) : inbox(...args);
    now += 60_000;
    await act(async () => t.dom.window.dispatchEvent(new t.dom.window.Event('focus')));
    await t.click(t.bell());
    assert.equal(pending?.aborted, true);
    assert.equal(t.panel()!.querySelectorAll('li').length, 2);
    await act(async () => finish());
    assert.equal(t.bell().getAttribute('aria-label'), 'Notifications, 1 unread');
    assert.equal(t.panel()!.querySelectorAll('li').length, 2);
  } finally { await t.close(); }
});

test('the bell coalesces focus and visibility events and shares a fresh first page on phones and desktop', async context => {
  let now = Date.now();
  context.mock.method(Date, 'now', () => now);
  for (const wide of [false, true]) {
    const t = await setup({wide});
    const wake = () => act(async () => {
      t.dom.window.dispatchEvent(new t.dom.window.Event('focus'));
      t.doc.dispatchEvent(new t.dom.window.Event('visibilitychange'));
    });
    try {
      Object.defineProperty(t.doc, 'visibilityState', {value:'visible', configurable:true});
      assert.equal(t.inboxReads, 1);
      now += 59_999;
      await wake();
      assert.equal(t.inboxReads, 1);
      Object.defineProperty(t.doc, 'visibilityState', {value:'hidden', configurable:true});
      now++;
      await wake();
      assert.equal(t.inboxReads, 1);
      Object.defineProperty(t.doc, 'visibilityState', {value:'visible'});
      await wake();
      await wake();
      assert.equal(t.inboxReads, 2);
      await t.click(t.bell());
      assert.equal(t.inboxReads, 2);
      await t.click(t.doc.querySelector('[aria-label^="Mark read:"]'));
      assert.equal(t.bell().getAttribute('aria-label'), 'Notifications');
      await t.click(t.doc.querySelector('[aria-label^="Mark unread:"]'));
      assert.equal(t.bell().getAttribute('aria-label'), 'Notifications, 1 unread');
      await t.click(t.doc.querySelector('.fx-notifications-read-all button'));
      assert.equal(t.bell().getAttribute('aria-label'), 'Notifications');
      assert.equal(t.inboxReads, 2);
      await t.click(t.doc.querySelector('[aria-label="Refresh inbox"]'));
      assert.equal(t.inboxReads, 3);
    } finally { await t.close(); }
  }
});

test('opening the panel during a poll shares the request and a late response cannot undo a read', async context => {
  let now = Date.now();
  context.mock.method(Date, 'now', () => now);
  const t = await setup();
  try {
    Object.defineProperty(t.doc, 'visibilityState', {value:'visible'});
    let finish!: () => void, calls = 0;
    t.api.inbox = () => new Promise(resolve => {
      calls++;
      finish = () => resolve({items: [notice()], unreadCount: 1, nextCursor: null});
    });
    now += 60_000;
    await act(async () => t.dom.window.dispatchEvent(new t.dom.window.Event('focus')));
    await t.click(t.bell());
    assert.equal(calls, 1);
    await t.click(t.panel()!.querySelector('[aria-label^="Mark read:"]'));
    await act(async () => finish());
    assert.equal(t.bell().getAttribute('aria-label'), 'Notifications');
    assert.equal(t.panel()!.querySelector('[data-unread=true]'), null);
  } finally { await t.close(); }
});

test('desktop bell opens a side panel without replacing or reloading the current page, and Close restores focus', async () => {
  const t = await setup();
  try {
    const page = t.doc.querySelector('main h1'), reads = t.libraryReads;
    t.bell().focus(); await t.click(t.bell());
    assert(t.panel()); assert.equal(t.dom.window.location.pathname, '/app/watchlist'); assert.equal(t.doc.querySelector('main h1'), page);
    assert.equal(t.bell().getAttribute('aria-expanded'), 'true'); assert.equal(t.doc.body.style.overflow, 'hidden');
    assert(t.panel()!.querySelector('.fx-avatar[data-badges="OG_USER"]'));
    await t.click(t.panel()!.querySelector('[aria-label^="Mark read:"]'));
    assert.equal(t.libraryReads, reads); assert.equal(t.doc.querySelector('main h1'), page);
    assert.equal(t.panel()!.querySelector('[data-unread=true]'), null);
    await t.click(t.panel()!.querySelector('[aria-label="Close"]'));
    assert.equal(t.panel(), null); assert.equal(t.doc.body.style.overflow, ''); assert.equal(t.doc.activeElement, t.bell());
  } finally { await t.close(); }
});

test('Unread filters immediately after acknowledged read changes; failed saves retain the unread row and allow retry', async () => {
  const t = await setup();
  try {
    await t.click(t.bell());
    await t.click([...t.panel()!.querySelectorAll('button')].find(button => button.textContent?.startsWith('Unread'))!);
    assert.equal(t.panel()!.querySelectorAll('li').length, 1);
    t.setFailWrite(true); await t.click(t.panel()!.querySelector('[aria-label^="Mark read:"]'));
    assert.match(t.panel()!.textContent!, /Could not save/); assert.equal(t.panel()!.querySelectorAll('li[data-unread=true]').length, 1); assert.equal(t.mutations.length, 0);
    t.setFailWrite(false); await t.click(t.panel()!.querySelector('[aria-label^="Mark read:"]'));
    assert.match(t.panel()!.textContent!, /You’re all caught up/);
    assert.deepEqual(t.mutations, [{ uid: t.me.externalId, id: 'fictional-invite:one', read: true }]);
  } finally { await t.close(); }
});

test('mark all read, mark unread and refresh work without resetting background content', async () => {
  const t = await setup();
  try {
    await t.click(t.bell());
    await t.click([...t.panel()!.querySelectorAll('button')].find(button => button.textContent?.includes('Mark all read'))!);
    assert.equal(t.panel()!.querySelectorAll('li[data-unread=true]').length, 0);
    await t.click(t.panel()!.querySelector('[aria-label^="Mark unread:"]'));
    assert.equal(t.panel()!.querySelectorAll('li[data-unread=true]').length, 1);
    await t.click(t.panel()!.querySelector('[aria-label="Refresh inbox"]'));
    assert.equal(t.panel()!.querySelectorAll('li').length, 2); assert.equal(t.panel()!.querySelectorAll('li[data-unread=true]').length, 1);
  } finally { await t.close(); }
});

test('notification destinations close the panel even when the destination is the current route', async () => {
  const t = await setup({ path: '/app/friends' });
  try {
    await t.click(t.bell());
    await t.click([...t.panel()!.querySelectorAll('button')].find(button => button.textContent?.includes('View invitation'))!);
    assert.equal(t.panel(), null); assert.equal(t.dom.window.location.pathname, '/app/friends'); assert.equal(t.mutations.length, 1);
  } finally { await t.close(); }
});

test('direct desktop inbox links open over Home; Escape and outside clicks dismiss with a usable fallback', async () => {
  const t = await setup({ path: '/app/notifications' });
  try {
    assert(t.panel());
    assert.match(t.doc.querySelector('main h1')!.textContent!, /^Good (morning|afternoon|evening), Alex$/);
    await act(async () => { t.panel()!.dispatchEvent(new t.dom.window.Event('cancel', { cancelable: true })); });
    assert.equal(t.panel(), null); assert.equal(t.dom.window.location.pathname, '/app');
    await t.click(t.bell());
    await act(async () => { t.panel()!.dispatchEvent(new t.dom.window.MouseEvent('click', { bubbles: true, clientX: -10, clientY: -10 })); });
    assert.equal(t.panel(), null);
  } finally { await t.close(); }
});

test('phones keep a page inbox, wide resizing opens its panel, and shrinking an open panel keeps inbox access', async () => {
  const t = await setup({ wide: false });
  try {
    assert.equal(t.bell().tagName, 'A'); await t.click(t.bell());
    assert.equal(t.dom.window.location.pathname, '/app/notifications'); assert.equal(t.panel(), null); assert.equal(t.doc.querySelector('main h1')?.textContent, 'Notifications');
    await t.resize(true); assert(t.panel());
    await t.click(t.panel()!.querySelector('[aria-label="Close"]'));
    await t.click(t.bell()); await t.resize(false);
    assert.equal(t.panel(), null); assert.equal(t.dom.window.location.pathname, '/app/notifications'); assert.equal(t.doc.querySelector('main h1')?.textContent, 'Notifications');
  } finally { await t.close(); }
});

test('inbox paging, initial retry and empty states remain available in the panel', async () => {
  const t = await setup({ initial: [], initialFailure: true });
  try {
    await t.click(t.bell()); assert.match(t.panel()!.textContent!, /Inbox unavailable/);
    t.setFailRead(false); await t.click([...t.panel()!.querySelectorAll('button')].find(button => button.textContent?.includes('Try again'))!);
    assert.match(t.panel()!.textContent!, /No notifications yet/);
    t.setCursor(); await t.click(t.panel()!.querySelector('[aria-label="Refresh inbox"]'));
    await t.click([...t.panel()!.querySelectorAll('button')].find(button => button.textContent?.includes('Load more notifications'))!);
    assert.equal(t.panel()!.querySelectorAll('li').length, 1); assert.match(t.panel()!.textContent!, /A film night for Alien/);
  } finally { await t.close(); }
});

test('changing accounts dismisses the private panel and late read completions cannot reopen it', async () => {
  const t = await setup();
  try {
    let complete!: () => void;
    t.api.setNotificationRead = () => new Promise(resolve => { complete = () => resolve({ id: 'fictional-invite:one', read: true }); });
    await t.click(t.bell()); await t.click(t.panel()!.querySelector('[aria-label^="Mark read:"]'));
    await t.render({ user: { ...t.me, id: 'fictional-other', externalId: 'fictional-other-uid' }, identity: { uid: 'fictional-other-uid' } });
    assert.equal(t.panel(), null);
    await act(async () => complete()); assert.equal(t.panel(), null);
  } finally { await t.close(); }
});

test('Home behind the desktop inbox greets the member by local time at noon and 6pm', async context => {
  const localTime = (hour: number, minute: number) => new Date(2026, 11, 20, hour, minute).getTime();
  context.mock.timers.enable({ apis: ['Date'], now: localTime(11, 59) });
  const t = await setup({ path: '/app/notifications' });
  const greeting = () => t.doc.querySelector('main h1')?.textContent;
  try {
    assert(t.panel());
    assert.equal(greeting(), 'Good morning, Alex');
    context.mock.timers.setTime(localTime(12, 0));
    await t.render();
    assert.equal(greeting(), 'Good afternoon, Alex');
    context.mock.timers.setTime(localTime(18, 0));
    await t.render();
    assert.equal(greeting(), 'Good evening, Alex');
    assert(t.panel());
  } finally { await t.close(); }
});

test('new members can dismiss the optional import prompt and return to the current page', async () => {
  const t=await setup();
  try {
    let dismissed=0;
    assert.equal(t.doc.querySelector('main .fxt-invite'),null);
    await t.render({offerImport:true,dismissImport:()=>{dismissed++}});
    const banner=t.doc.querySelector('main .fxt-invite')!;
    assert.equal(banner.querySelector('a')?.getAttribute('href'),'/app/import');
    await t.click(banner.querySelector('button'));
    assert.equal(dismissed,1);
    assert.equal(t.dom.window.location.pathname,'/app/watchlist');
    await t.render({offerImport:false});
    assert.equal(t.doc.querySelector('main .fxt-invite'),null);
  } finally {await t.close();}
});
