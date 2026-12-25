import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { act, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MobileNavigation, { activeNavigation, appNavigation } from '../src/web/MobileNavigation';
import { parseRoute } from '../src/web/routing';

test('mobile navigation exposes five real destinations and keeps the own profile separate',()=>{
  const html=renderToStaticMarkup(<MobileNavigation active="plans"/>);
  const links=[...html.matchAll(/<a\s[^>]*>/g)].map(match=>match[0]);
  assert.equal(links.length,5);
  for(const path of ['/app','/app/watchlist','/app/diary','/app/friends','/app/plans'])assert(links.some(link=>link.includes(`href="${path}"`)));
  assert(!html.includes('href="/app/profile"'));assert(html.includes('aria-label="Film diary"'));assert(html.includes('aria-label="Watch Plans"'));
  assert.equal(links.filter(link=>link.includes('aria-current="page"')).length,1);assert(links.find(link=>link.includes('aria-current="page"'))?.includes('href="/app/plans"'));
  assert.deepEqual(appNavigation.map(item=>item.page),['home','watchlist','diary','friends','plans','profile']);
});
test('route changes and browser history identify the correct destination, including profiles and discovery',()=>{
  for(const [path,expected] of [['/app','home'],['/app/watchlist','watchlist'],['/app/diary','diary'],['/app/friends','friends'],['/app/plans','plans'],['/app/profile','profile'],['/movies/348','home'],['/shows/15621','home'],['/people/525','home'],['/app/search?q=Alien','home'],['/app/profiles/alex','profile'],['/app/profiles/jamie','friends']] as const){
    const url=new URL(path,'https://example.invalid');assert.equal(activeNavigation(parseRoute(url.pathname,url.search),'alex'),expected,path);
  }
  assert.equal(activeNavigation(parseRoute('/app/sign-in'),'alex'),null);
  const profile=renderToStaticMarkup(<MobileNavigation active="profile"/>);assert(!profile.includes('aria-current="page"'));
});

test('text zoom preserves all five links, Watchlist selection and bottom clearance', async t => {
  const dom = new JSDOM('<div class="flixie-web"></div>', { url: 'https://example.invalid/app' });
  const { window } = dom;
  const container = window.document.querySelector<HTMLElement>('.flixie-web')!;
  const observed = new Set<Element>();
  let notify: () => void;
  const frames = new Map<number, FrameRequestCallback>();
  let nextId = 0;
  function resize() {
    notify();
    notify();
    assert.equal(frames.size, 1);
    const [callback] = frames.values();
    frames.clear();
    callback(0);
  }
  class Observer {
    constructor(callback: () => void) { notify = callback; }
    observe(element: Element) { observed.add(element); }
    disconnect() { observed.clear(); }
  }
  const globals = { window, document: window.document, ResizeObserver: Observer,
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      frames.set(++nextId, callback);
      return nextId;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
    IS_REACT_ACT_ENVIRONMENT: true };
  for (const [name, value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => prior ? Object.defineProperty(globalThis, name, prior) : Reflect.deleteProperty(globalThis, name));
  }
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(container);
  function Member() {
    const [active, setActive] = useState<'home'|'watchlist'>('home');
    return <MobileNavigation active={active} backToWatchlist={() => setActive('watchlist')}/>;
  }
  await act(async () => root.render(<Member/>));
  const nav = container.querySelector('nav')!;
  nav.style.cssText = 'padding-left:4px;padding-right:4px;column-gap:2px';
  let width = 320;
  let zoom = 1;
  Object.defineProperty(nav, 'clientWidth', { get: () => width });
  nav.getBoundingClientRect = () => new window.DOMRect(0, 0, width,
    !width ? 0 : nav.hasAttribute('data-selected-label') ? 98 : 68);
  const names = [...nav.querySelectorAll('a > span')];
  assert.equal(names.length, 5);
  names.forEach((name, i) => {
    assert.ok(observed.has(name));
    name.getBoundingClientRect = () => new window.DOMRect(0,0,[48,64,48,51,48][i]*zoom,18*zoom);
  });
  resize();
  assert.equal(nav.hasAttribute('data-selected-label'), false);
  assert.equal(container.style.getPropertyValue('--fx-bottom-nav-height'), '68px');
  zoom = 2;
  resize();
  assert.ok(nav.hasAttribute('data-selected-label'));
  assert.equal(container.style.getPropertyValue('--fx-bottom-nav-height'), '98px');
  await act(async () => nav.querySelector<HTMLAnchorElement>('a[aria-label="Watchlist"]')!.click());
  // Navigation also schedules focus on the page content.
  for (const callback of frames.values()) callback(0);
  frames.clear();
  assert.equal(nav.querySelector('[aria-current=page]')?.textContent,'Watchlist');
  assert.equal(nav.querySelectorAll('a[aria-label]').length,5);
  width = 844;
  resize();
  assert.equal(nav.hasAttribute('data-selected-label'), false);
  width = 0;
  resize();
  assert.equal(container.dataset.mobileNav, undefined);
  assert.equal(container.style.getPropertyValue('--fx-bottom-nav-height'), '');
  notify();
  await act(async () => root.unmount());
  assert.equal(frames.size, 0);
  assert.equal(observed.size, 0);
  window.close();
});
