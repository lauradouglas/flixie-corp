import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogPeople } from '../src/peopleCatalog';
import { personBiographyPreview } from '../src/web/personDetails';

const snapshot = catalogPeople.find(row => row.person.id === 525)!;
const output = resolve('.impeccable/review/person-presentation', 'test-' + process.pid + '.mjs');
await mkdir(resolve('.impeccable/review/person-presentation'), { recursive: true });
const compiled = await build({ stdin: { contents: "export {PersonContent, PublicPersonShell} from './src/web/PersonPage';", resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' } });
await writeFile(output, compiled.outputFiles[0].contents);
const runtime = await import(pathToFileURL(output).href);
after(() => unlink(output));

async function setup(personSnapshot = snapshot) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://127.0.0.1/people/525' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(createElement(runtime.PersonContent, personSnapshot)));
  const doc = dom.window.document;
  return {
    doc,
    click: async (selector: string) => act(async () => (doc.querySelector(selector) as HTMLElement).click()),
    jumpTo: async (hash: string) => act(async () => {
      const changed = new Promise<void>(resolve => dom.window.addEventListener('hashchange', () => resolve(), { once: true }));
      doc.querySelector<HTMLAnchorElement>(`.fx-person-section-links a[href="${hash}"]`)!.click();
      await changed;
      assert.equal(dom.window.location.hash, hash);
    }),
    value: async (selector: string, value: string) => act(async () => {
      const element = doc.querySelector(selector) as HTMLInputElement | HTMLSelectElement;
      const prototype = element.tagName === 'INPUT' ? dom.window.HTMLInputElement.prototype : dom.window.HTMLSelectElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
      element.dispatchEvent(new dom.window.Event(element.tagName === 'INPUT' ? 'input' : 'change', { bubbles: true }));
    }),
    close: async () => { await act(async () => root.unmount()); dom.window.close(); },
  };
}

test('biography preview ends at complete supplied copy, including long paragraphs and sparse text', () => {
  assert.equal(personBiographyPreview(snapshot.person.biography), snapshot.person.biography.split('\n\n')[0]);
  assert.equal(personBiographyPreview('Short biography.'), 'Short biography.');
  assert.equal(personBiographyPreview(''), '');
  const compact = personBiographyPreview(snapshot.person.biography, 220);
  assert(compact.length < personBiographyPreview(snapshot.person.biography).length);
  assert(compact.endsWith('.'));
  const longSentence = 'A'.repeat(700);
  assert.equal(personBiographyPreview(longSentence), longSentence, 'unpunctuated copy is never chopped');
  const singleParagraph = 'A complete sentence. '.repeat(70);
  const preview = personBiographyPreview(singleParagraph);
  assert(singleParagraph.startsWith(preview));
  assert(preview.endsWith('.'));
  assert(preview.length < singleParagraph.length);
});

test('read full biography and read less keep one accessible passage with the exact original copy', async () => {
  const t = await setup();
  try {
    const paragraph = () => t.doc.querySelector('.fx-person-biography p')!;
    const toggle = () => t.doc.querySelector('.fx-person-bio-toggle')!;
    const visiblePreview = () => [...paragraph().childNodes].filter(node => !(node instanceof window.HTMLElement && node.hidden)).map(node => node.textContent).join('');
    assert.equal(paragraph().textContent, snapshot.person.biography);
    assert.equal(visiblePreview(), personBiographyPreview(snapshot.person.biography));
    assert.equal(paragraph().querySelector('[hidden]')!.textContent, snapshot.person.biography.slice(personBiographyPreview(snapshot.person.biography).length));
    assert.equal(paragraph().childNodes[0].textContent, personBiographyPreview(snapshot.person.biography, 220));
    assert.equal(toggle().getAttribute('aria-controls'), paragraph().id);
    assert.equal(toggle().getAttribute('aria-expanded'), 'false');
    await t.click('.fx-person-bio-toggle');
    assert.equal(paragraph().textContent, snapshot.person.biography);
    assert.equal(toggle().getAttribute('aria-expanded'), 'true');
    assert.equal(t.doc.querySelectorAll('.fx-person-biography p').length, 1);
    await t.click('.fx-person-bio-toggle');
    assert.equal(paragraph().textContent, snapshot.person.biography);
    assert.equal(visiblePreview(), personBiographyPreview(snapshot.person.biography));
  } finally { await t.close(); }
});

test('public person HTML includes one linked Known for section before Filmography without account controls', () => {
  const markup = renderToStaticMarkup(createElement(runtime.PublicPersonShell, { snapshot }));
  const doc = new JSDOM(markup).window.document;
  assert.equal(doc.querySelectorAll('#person-known-for').length, 1);
  const highlights = doc.querySelector('.fx-public-main .fx-person-overview > #person-known-for')!;
  assert.equal(highlights.parentElement!.nextElementSibling!.id, 'person-credits');
  assert.deepEqual([...highlights.querySelectorAll('a')].map(a => a.getAttribute('href')),
    snapshot.credits.knownFor.map(c => `/${c.kind === 'movie' ? 'movies' : 'shows'}/${c.id}`));
  assert.equal(doc.querySelector('.fx-save-film, .fx-person-favourite'), null);
  assert.ok(doc.querySelector('.fx-download-prompt'));
});

test('guests can jump from the full filmography back to Known for and open a title', async () => {
  const t = await setup();
  try {
    const active = () => t.doc.querySelector('.fx-person-section-links [aria-current]')?.getAttribute('href');
    assert.equal(active(), '#person-known-for');
    await t.jumpTo('#person-credits');
    assert.equal(active(), '#person-credits');
    await t.jumpTo('#person-known-for');
    assert.equal(active(), '#person-known-for');
    assert.equal(t.doc.querySelector('#person-known-for a')?.getAttribute('href'), '/movies/157336');
    assert.equal(t.doc.querySelector('#person-known-for .fx-save-film'), null);
  } finally { await t.close(); }
});

test('without highlights section navigation starts at Filmography and identifies the selected destination', async () => {
  const t = await setup({ ...snapshot, credits: { ...snapshot.credits, knownFor: [] } });
  try {
    assert.equal(t.doc.querySelector('#person-known-for, a[href="#person-known-for"]'), null);
    assert.equal(t.doc.querySelector('.fx-person-section-links [aria-current]')!.getAttribute('href'), '#person-credits');
    await t.jumpTo('#person-photos');
    assert.equal(t.doc.querySelector('.fx-person-section-links [aria-current]')!.getAttribute('href'), '#person-photos');
    assert(t.doc.querySelector('#person-photos'));
    await t.jumpTo('#person-credits');
    assert.equal(t.doc.querySelector('.fx-person-section-links [aria-current]')!.getAttribute('href'), '#person-credits');
  } finally { await t.close(); }
});

test('typing in Filmography reuses role counts and years, and expanding reuses the selected credits', async () => {
  let roleReads = 0, dateReads = 0;
  const all = snapshot.credits.all.map(credit => ({
    ...credit,
    get acting() { roleReads++; return credit.acting; },
    get releaseDate() { dateReads++; return credit.releaseDate; },
  }));
  const t = await setup({...snapshot, credits: {...snapshot.credits, all}});
  try {
    assert(roleReads > 0 && dateReads > 0);
    roleReads = dateReads = 0;
    await t.value('input[type=search]', 'zz-unmatched');
    assert.equal(roleReads, 0);
    assert.equal(dateReads, 0);
    await t.value('input[type=search]', '');
    dateReads = 0;
    await t.click('.fx-person-more');
    assert(dateReads <= 2 * t.doc.querySelectorAll('.fx-person-credit-grid > a').length,
      'only visible cards should read their release dates');
  } finally { await t.close(); }
});

test('all credits remain available 24 at a time and combined role, type, year and search filters keep working', async () => {
  const t = await setup();
  try {
    const cards = () => t.doc.querySelectorAll('.fx-person-credit-grid > a');
    assert.equal(cards().length, 24);
    await t.click('.fx-person-more');
    assert.equal(cards().length, 48);
    const directing = [...t.doc.querySelectorAll<HTMLButtonElement>('.fx-person-role-filters button')].find(button => button.textContent!.startsWith('Directing'))!;
    await act(async () => directing.click());
    await t.value('.fx-person-credit-filters label:nth-child(2) select', 'movie');
    await t.value('.fx-person-credit-filters label:nth-child(3) select', '2014');
    await t.value('input[type=search]', 'Interstellar');
    assert.equal(cards().length, 1);
    assert.equal(cards()[0].getAttribute('href'), '/movies/157336');
    assert.match(cards()[0].textContent!, /Director/);
    await t.value('input[type=search]', 'No such fictional title');
    assert.equal(cards().length, 0);
    assert.match(t.doc.querySelector('.fx-empty')!.textContent!, /No matching credits/);
    await t.click('.fx-empty button');
    assert.equal(cards().length, 24);
    assert.equal(t.doc.querySelector('.fx-person-role-filters [aria-pressed=true]')!.textContent!.startsWith('All roles'), true);
  } finally { await t.close(); }
});

test('photo disclosure, keyboard next/previous, closing and full credit role text remain accessible', async () => {
  const t = await setup();
  try {
    assert.equal(t.doc.querySelectorAll('.fx-person-photo-rail button').length, 8);
    assert(t.doc.querySelector('.fx-person-known-grid small')!.textContent!.includes('Director'));
    await t.click('#person-photos > .fx-text-button');
    assert.equal(t.doc.querySelectorAll('.fx-person-photo-rail button').length, snapshot.person.photos.length);
    await t.click('.fx-person-photo-rail button');
    const dialog = t.doc.querySelector('dialog')!;
    assert(dialog.hasAttribute('open'));
    assert.equal(t.doc.body.style.overflow, 'hidden');
    await act(async () => dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    assert.equal(t.doc.querySelector('.fx-photo-navigation p')!.textContent, '2 / 15');
    await act(async () => dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })));
    assert.equal(t.doc.querySelector('.fx-photo-navigation p')!.textContent, '1 / 15');
    await t.click('button[aria-label=Close]');
    assert.equal(t.doc.querySelector('dialog'), null);
    assert.equal(t.doc.body.style.overflow, '');
  } finally { await t.close(); }
});
