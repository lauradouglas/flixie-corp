import { test } from 'node:test';
import assert from 'node:assert/strict';
import { titleMetadata } from '../src/titleMetadata';
import { catalogTitles, catalogKey, catalogPages } from '../src/catalog';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { usePublicPageMetadata } from '../src/web/publicPageMetadata';
import { renderToStaticMarkup } from 'react-dom/server';
import { UkViewingNote } from '../src/web/UkViewingNote';
import { providerOffers } from '../src/web/watchProviders';

const alien = { kind: 'movie' as const, id: 348, title: 'Alien', releaseDate: '1979-05-25' };

test('UK and US descriptions use regional public offers without changing film titles or claiming exclusivity', () => {
  const shop = {id:10, providerName:'Amazon Video'};
  const offers = providerOffers({stream:[], rent:[shop], buy:[shop]}, alien);
  const us = titleMetadata(alien, {country:'US', offers, inCinemas:false});
  assert.equal(us.title, titleMetadata(alien).title);
  assert.equal(us.description, 'Where to watch Alien (1979) in the US. Rent or buy on Amazon Video.');
  const gb = titleMetadata(alien, {country:'GB', inCinemas:true, offers:[]});
  assert.equal(gb.title, us.title);
  assert.equal(gb.description, 'Where to watch Alien (1979) in the UK. In cinemas.');
  assert.doesNotMatch(titleMetadata(alien, {country:'GB', inCinemas:false}).description, /Amazon|unavailable|only/i);
  assert.deepEqual(titleMetadata(alien, {country:'CA', offers, inCinemas:false}), titleMetadata(alien));
});

test('movie and show metadata keeps year, search intent and complete descriptions', () => {
  const metadata = titleMetadata(alien);
  assert.equal(metadata.title, 'Alien (1979) | Flixie');
  assert.equal(titleMetadata({ ...alien, title: 'The Odyssey', releaseDate: '2026' }).title, 'The Odyssey (2026) | Flixie');
  assert.equal(metadata.description, 'Check whether Alien (1979) is in cinemas and see where to stream, rent or buy it in your country. Save it to your Flixie watchlist.');
  assert.equal(titleMetadata({ ...alien, kind: 'show', title: 'Upcoming show', releaseDate: '' }).title, 'Upcoming show: Watchlist & Where to Watch | Flixie');
  assert.equal(titleMetadata({ ...alien, title: 'Unknown', releaseDate: 'TBA' }).title, 'Unknown | Flixie');
});

test('prerendered catalog metadata uses the same formatter as hydrated title pages', () => {
  for (const title of catalogTitles) {
    const metadata = titleMetadata(title);
    const page = catalogPages[catalogKey(title) as keyof typeof catalogPages];
    assert.equal(page.title, metadata.title);
    assert.equal(page.description, metadata.description);
    if (title.kind !== 'movie' || title.id !== 1311031) assert(page.description.endsWith('watchlist.'));
  }
});

test('Infinity Castle has a UK streaming answer in search and on the UK viewing panel', () => {
  const film = catalogTitles.find(t => t.id === 1311031 && t.kind === 'movie')!;
  assert.match(titleMetadata(film).title, /Infinity Castle \(2025\).*UK/);
  assert.match(titleMetadata(film).description, /Crunchyroll in the UK/);
  const note = (title: typeof film, country: string) =>
    renderToStaticMarkup(createElement(UkViewingNote, { film: title, country }));
  const html = note(film, 'GB');
  assert.match(html, /Japanese audio with English subtitles or the English dub/);
  assert.match(html, /href="https:\/\/www\.crunchyroll\.com\/series\/G8DHV7809\//);
  assert.equal(note(film, 'US'), '');
  assert.equal(note({ ...film, kind: 'show' }, 'GB'), '');
  assert.match(titleMetadata({ ...film, kind: 'show' }).title, /Watchlist/);
});

test('loading a title preserves its year and updates search and social descriptions', async () => {
  const dom = new JSDOM('<div id="root"></div><title>Old</title><meta name="description"><meta property="og:title"><meta name="twitter:title"><meta property="og:description"><meta name="twitter:description">', { url: 'https://www.flixie.co.uk/movies/348' });
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  globalThis.document = dom.window.document;
  const root = createRoot(document.getElementById('root')!);
  const metadata = titleMetadata(alien);
  function Page() {
    usePublicPageMetadata('/movies/348', metadata.title, metadata.description);
    return null;
  }
  try {
    await act(async () => root.render(createElement(Page)));
    assert.equal(document.title, metadata.title);
    for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]'])
      assert.equal(document.querySelector(selector)?.getAttribute('content'), metadata.description);
    for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]'])
      assert.equal(document.querySelector(selector)?.getAttribute('content'), metadata.title);
  } finally {
    await act(async () => root.unmount());
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
    dom.window.close();
  }
});
