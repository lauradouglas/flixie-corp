import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement as h } from 'react';

// Run the production page, AuthProvider and API adapter. Only Firebase's SDK
// boundary and HTTP are fictional; the page must restore the existing account.
const firebaseBoundary = `
const auth={currentUser:null};
const listeners=new Set();
export const control={subscriptions:0,restore(member=true){auth.currentUser=member?{uid:'fictional-picks-member',getIdToken:async()=> 'fixture-token'}:null;listeners.forEach(fn=>fn(auth.currentUser));}};
export const getAuth=()=>auth;
export function onIdTokenChanged(_,listener){control.subscriptions++;listeners.add(listener);queueMicrotask(()=>listener(auth.currentUser));return()=>listeners.delete(listener);}
export const browserLocalPersistence={};
export const setPersistence=async()=>{};
export const connectAuthEmulator=()=>{};
export const signOut=async()=>control.restore(false);
export const sendPasswordResetEmail=async()=>{};
export const signInWithEmailAndPassword=async()=>{};
export const createUserWithEmailAndPassword=async()=>{};
export const signInWithPopup=async()=>{};
export class OAuthProvider{}
export const EmailAuthProvider = { credential: () => { throw Error('Unexpected account action'); } };
export async function reauthenticateWithCredential(){throw Error('Unexpected account action');}
export const reauthenticateWithPopup = reauthenticateWithCredential, updatePassword = reauthenticateWithCredential;
export class GoogleAuthProvider{}
`;
let sequence = 0;
async function fixture({ member = true, index = false, deferProfile = false, deferRatings = false } = {}) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://www.flixie.co.uk/picks' });
  const originalFetch = globalThis.fetch;
  Object.assign(globalThis, {
    window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement, Event: dom.window.Event,
    Element: dom.window.Element, IS_REACT_ACT_ENVIRONMENT: true,
  });
  dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
  dom.window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  dom.window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const file = resolve(`.impeccable/review/picks-session-${process.pid}-${sequence++}.mjs`);
  await mkdir(resolve('.impeccable/review'), { recursive: true });
  const bundled = await build({
    stdin: { contents: `export {default as PicksPage} from './src/editorial/PicksPage'; export {flixiePicks} from './src/editorial/flixiePicks'; export {control} from 'firebase/auth';`, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic',
    loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' },
    plugins: [{ name: 'fictional-firebase', setup(plugin) {
      plugin.onResolve({ filter: /^firebase\/(auth|app)$/ }, args => ({ path: args.path, namespace: 'fictional-firebase' }));
      plugin.onLoad({ filter: /.*/, namespace: 'fictional-firebase' }, args => ({ contents: args.path === 'firebase/auth' ? firebaseBoundary : `export const getApps=()=>[{name:'flixie-web'}];export const initializeApp=()=>({});export const getApp=()=>({});`, loader: 'js' }));
    } }],
  });
  await writeFile(file, bundled.outputFiles[0].text);
  const runtime = await import(pathToFileURL(file).href);
  const initial = runtime.flixiePicks[0];
  const post = { ...initial, films: initial.films.map((film, index) => ({ ...film, founderRating: index === 0 ? 8 : null })) };
  dom.window.history.replaceState(null, '', index ? '/picks' : '/picks/' + post.slug);
  let profileCalls = 0, saves = 0, saved = false, score = 6, ratingReads = 0, libraryReads = 0;
  const companion = { id: 'fixture-sam', username: 'Sam', avatar: {}, profileBadges: [{ badge: 'BORDER_CHRISTMAS_LIGHTS' }] };
  let latestWatch = { watchedAt: '2026-11-15T12:00:00Z' as string | null, watchedAtCinema: true, notes: 'That last scene.', companions: [companion], externalName: null };
  let releaseProfile = () => {};
  const profileReady = deferProfile ? new Promise<void>(resolve => { releaseProfile = resolve; }) : Promise.resolve();
  let releaseRatings = () => {};
  const ratingsReady = deferRatings ? new Promise<void>(resolve => { releaseRatings = resolve; }) : Promise.resolve();
  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input));
    if (url.pathname.startsWith('/picks')) return Response.json(url.pathname === '/picks' ? { items: [post], hasMore: false } : post);
    assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer fixture-token');
    if (url.pathname === '/users/external-id/fictional-picks-member') {
      profileCalls++;
      await profileReady;
      return Response.json({ id: 'fixture-reader', externalId: 'fictional-picks-member', username: 'Reader', firstName: 'Reader', completedSetup: true, profileBadges: ['FOUNDER'] });
    }
    if (url.pathname === '/users/me/picks/' + post.slug + '/ratings') {
      ratingReads++;
      await ratingsReady;
      assert.equal(url.searchParams.get('include'), 'latest-watch');
      return Response.json({ ratings: { 'movie:329865': score, 'show:11324': 4 }, watches: { 'movie:329865': latestWatch } });
    }
    if (url.pathname === '/friends/fixture-reader') return Response.json({ friendships: [{ friend: companion }], pendingFriends: [{ friend: { id: 'pending', username: 'Pending' } }] });
    if (url.pathname === '/watch-requests/log-watch') {
      assert.equal(options?.method, 'POST');
      const body = JSON.parse(String(options.body));
      score = body.rating;
      latestWatch = { watchedAt: body.watchedAt, watchedAtCinema: body.watchedAtCinema, notes: body.notes, companions: body.companionIds?.includes(companion.id) ? [companion] : [], externalName: body.externalCompanionName ?? null };
      return Response.json({ id: 'fictional-watch' });
    }
    if (url.pathname === '/users/fixture-reader/watchlists') {
      libraryReads++;
      assert.equal(url.search, '?membershipOnly=true');
      // Older servers still send the full title and watched state.
      return Response.json({
        movieWatchlistWithWatchedStatus: saved ? [{movie: {id: 329865, title: 'Arrival'}, watched: false}] : [],
        showWatchlistWithWatchedStatus: [],
      });
    }
    if (url.pathname === '/users/fixture-reader/movie/watchlist/329865') {
      assert.equal(options?.method, 'POST');
      saves++; saved = true;
      return Response.json({ id: 'fixture-save' });
    }
    throw Error('Unexpected fixture HTTP: ' + url.pathname);
  };
  runtime.control.restore(member);
  const { createRoot } = await import('react-dom/client');
  let root = createRoot(dom.window.document.getElementById('root')!);
  const render = () => act(async () => { root.render(h(runtime.PicksPage, index ? {} : { pick: post })); });
  await render();
  return {
    dom, runtime, ratingReads: () => ratingReads, profileCalls: () => profileCalls, saves: () => saves, libraryReads: () => libraryReads,
    header: () => dom.window.document.querySelector('header.fx-top')!,
    async releaseRatings() { await act(async () => releaseRatings()); },
    async releaseProfile() { await act(async () => releaseProfile()); },
    async refresh() { await act(async () => root.unmount()); root = createRoot(dom.window.document.getElementById('root')!); await render(); },
    async click(label: string) { await act(async () => {
      const button = [...dom.window.document.querySelectorAll<HTMLButtonElement>('button')].find(node => node.getAttribute('aria-label') === label);
      assert(button, 'Missing action: ' + label); assert.equal(button.disabled, false); button.click();
    }); },
    async close() { releaseRatings(); releaseProfile(); await act(async () => root.unmount()); dom.window.close(); globalThis.fetch = originalFetch; await unlink(file); },
  };
}

test('an existing member keeps their account on the Picks index, article and refresh', async () => {
  for (const index of [true, false]) {
    const f = await fixture({ index });
    try {
      const checkMember = () => {
        assert(f.header().querySelector('a[aria-label="Your profile"][href="/app/profile"]'), 'Picks must show the restored member');
        assert(f.header().querySelector('[data-badges="FOUNDER"]'), 'Keep this member’s own avatar border');
        assert.equal(f.header().querySelector('.fx-guest-sign-in'), null);
        assert.equal(f.header().querySelector('a[href^="/app/join"]'), null);
      };
      checkMember();
      assert.equal(f.profileCalls(), 1);
      assert.equal(f.libraryReads(), index ? 0 : 1);
      assert.equal(f.runtime.control.subscriptions, 1, 'Header/actions must share one session');
      if (!index) {
        await f.click('Save Arrival to Watchlist');
        assert.equal(f.saves(), 1);
        assert.equal(f.libraryReads(), 1, 'saving from an article does not reload the watchlist');
        assert.equal(f.dom.window.document.querySelector('dialog'), null);
      }
      await f.refresh();
      checkMember();
      assert.equal(f.profileCalls(), 2);
      assert.equal(f.libraryReads(), index ? 0 : 2);
      assert.equal(f.runtime.control.subscriptions, 2);
    } finally { await f.close(); }
  }
});

test('Picks does not ask a member to sign in while their existing profile is restoring', async () => {
  const f = await fixture({ deferProfile: true });
  try {
    assert.equal(f.header().querySelector('.fx-guest-sign-in'), null);
    assert.equal(f.header().querySelector('a[href^="/app/join"]'), null);
    assert.match(f.header().textContent!, /Checking account/);
    await f.releaseProfile();
    assert(f.header().querySelector('a[aria-label="Your profile"]'));
  } finally { await f.close(); }
});

test('signing out in Picks clears the member header and restores guest reading/actions', async () => {
  const f = await fixture();
  try {
    await f.click('Sign out');
    assert(f.header().querySelector('.fx-guest-sign-in'));
    assert.equal(f.header().querySelector('a[aria-label="Your profile"]'), null);
    assert.match(f.dom.window.document.querySelector('h1')!.textContent!, /Films that hit differently/);
    await f.click('Rate and review Arrival');
    assert.match(f.dom.window.document.querySelector('dialog')!.textContent!, /Welcome back/);
    assert.equal(f.saves(), 0);
  } finally { await f.close(); }
});


test('the article shows distinct personal and founder scores, saves a new rating in place and restores Watchlist membership', async () => {
  const f = await fixture();
  try {
    const doc = f.dom.window.document;
    const arrival = () => doc.getElementById('pick-film-arrival')!;
    assert.match(arrival().textContent!, /Flixie Founder 8\/10/);
    assert.match(arrival().textContent!, /Your rating 6\/10/);
    assert.match(arrival().textContent!, /15 November 2026/);
    assert.match(arrival().textContent!, /At the cinema/);
    assert.match(arrival().textContent!, /Private noteThat last scene/);
    assert.match(arrival().textContent!, /Watched with.*Sam/);
    assert.ok(arrival().querySelector('[data-badges="BORDER_CHRISTMAS_LIGHTS"]'));
    assert.equal(f.ratingReads(), 1, 'One private request serves the whole article');
    const shutter = doc.getElementById('pick-film-shutter-island')!;
    assert.doesNotMatch(shutter.textContent!, /Flixie Founder|Your rating/, 'A show with the same ID is a different title');
    await f.click('Your rating: 6 out of 10. Rate and review Arrival');
    const assertRating = (rating: number | null) => {
      assert.deepEqual([...doc.querySelectorAll('.fx-watch-rating-option span')].map(label => label.textContent),
        Array.from({ length: 10 }, (_, index) => String(index + 1)), 'Every numeric choice stays visible');
      assert.deepEqual([...doc.querySelectorAll<HTMLInputElement>('.fx-watch-rating-grid input:checked')].map(input => input.value),
        rating === null ? [] : [String(rating)], 'Only the chosen score is selected');
      assert.equal(doc.querySelector('.fx-watch-score')?.getAttribute('aria-label'),
        rating === null ? 'No rating' : `${rating} out of 10`);
    };
    assertRating(6);
    const guide = doc.querySelector('.fx-watch-rating-grid')!.previousElementSibling!;
    assert.deepEqual([...guide.children].map(label => label.textContent), ['1 = Not for me', '10 = Loved it']);
    assert.equal(doc.querySelector('.fx-watch-scale')?.textContent?.trim(), 'Clear rating');
    await act(async () => doc.querySelector<HTMLInputElement>('#fx-rating-2')!.click());
    assertRating(2);
    await act(async () => doc.querySelector<HTMLButtonElement>('.fx-watch-scale button')!.click());
    assertRating(null);
    await act(async () => doc.querySelector<HTMLInputElement>('#fx-rating-7')!.click());
    assertRating(7);
    await act(async () => doc.querySelector<HTMLInputElement>('.fx-watch-date input[type=checkbox]')!.click());
    assert.equal(doc.getElementById('fx-watch-date'), null);
    await act(async () => doc.querySelector<HTMLButtonElement>('.fx-watch-people-toggle')!.click());
    assert.doesNotMatch(doc.querySelector('.fx-watch-people')!.textContent!, /Pending/);
    await act(async () => doc.querySelector<HTMLInputElement>('.fx-watch-friend-list input')!.click());
    await act(async () => doc.querySelector<HTMLButtonElement>('dialog button[type=submit]')!.click());
    assert.match(arrival().textContent!, /Your rating 7\/10/);
    assert.match(arrival().textContent!, /Flixie Founder 8\/10/);
    assert.match(arrival().textContent!, /No date/);
    assert.match(arrival().textContent!, /Watched with.*Sam/);
    assert.doesNotMatch(arrival().textContent!, /That last scene/);
    await f.click('Save Arrival to Watchlist');
    await f.refresh();
    assert.equal(arrival().querySelector('[aria-pressed="true"]')?.textContent, 'In Watchlist');
    assert.match(arrival().textContent!, /Your rating 7\/10/);
    await f.click('Sign out');
    assert.match(arrival().textContent!, /Flixie Founder 8\/10/);
    assert.doesNotMatch(arrival().textContent!, /Your rating|In Watchlist|latest diary entry|Watched with|Private note/);
    assert.match(arrival().textContent!, /Rate & review/);
  } finally { await f.close(); }
});


test('signing in to rate from the article restores the saved score before opening the film form', async () => {
  const f = await fixture({ member: false, deferRatings: true });
  try {
    await f.click('Rate and review Arrival');
    await act(async () => f.runtime.control.restore(true));
    assert.equal(f.dom.window.document.querySelector('#fx-rating-6'), null);
    await f.releaseRatings();
    assert.equal(f.dom.window.document.querySelector<HTMLInputElement>('#fx-rating-6')?.checked, true);
  } finally { await f.close(); }
});
