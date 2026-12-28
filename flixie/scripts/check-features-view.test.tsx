import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import FeaturesView from '../src/components/FeaturesView';
import { featureContent, featurePageIds } from '../src/featureContent';
import { featureVisuals } from '../src/featureVisuals';

test('the prerendered tour links every feature once and shows its first preview without JavaScript', async () => {
  const dom = new JSDOM(renderToStaticMarkup(<FeaturesView />));
  const { document } = dom.window;
  const groups = [...document.querySelectorAll('nav section')];
  assert.deepEqual(groups.map(group => group.querySelector('h2')?.textContent), ['Discover', 'Keep track', 'With friends']);
  assert.deepEqual(groups.map(group => group.querySelectorAll('a').length), [3, 3, 3]);
  const links = [...document.querySelectorAll('nav a')].map(a => a.getAttribute('href'));
  assert.deepEqual(links.sort(), featurePageIds.map(key => featureContent[key].path).sort());
  assert(document.querySelector('a[href="#download"]'));
  assert(document.querySelector('a[href="/app"]'));
  const posters = [...document.querySelectorAll<HTMLImageElement>('figure img[alt=""]')];
  assert.equal(new Set(posters.map(img => img.src)).size, 4);
  assert(posters.every(img => img.height > img.width));
  assert.equal(document.querySelector('figure button img')?.getAttribute('src'), featureVisuals.recommendations.src);
  for (const img of document.images) await access('public' + img.src);
  dom.window.close();
});

test('tour controls follow the directory, wrap, and enlarge the selected screenshot', async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const { document, KeyboardEvent } = dom.window;
  Object.assign(globalThis, { window: dom.window, document, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  try {
    await act(async () => root.render(<FeaturesView />));
    const next = document.querySelector<HTMLButtonElement>('[aria-label="Next app preview"]')!;
    const previous = document.querySelector<HTMLButtonElement>('[aria-label="Previous app preview"]')!;
    const image = () => document.querySelector<HTMLImageElement>('figure button img')!;
    const labels = [...document.querySelectorAll('nav strong')].map(el => el.textContent);
    for (const label of labels) {
      const key = featurePageIds.find(id => featureContent[id].label === label)!;
      const visual = featureVisuals[key];
      assert.equal(image().getAttribute('src'), visual.src);
      assert.equal(image().getAttribute('alt'), visual.alt);
      assert(document.querySelector('figcaption')?.textContent?.includes(label));
      await act(async () => next.click());
    }
    assert.equal(image().getAttribute('src'), featureVisuals.recommendations.src);
    await act(async () => previous.click());
    assert.equal(image().getAttribute('src'), featureVisuals.communities.src);
    const press = (key: string) => act(async () => {
      next.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });
    await press('ArrowRight');
    assert.equal(image().src, featureVisuals.recommendations.src);
    await press('ArrowLeft');
    assert.equal(image().src, featureVisuals.communities.src);
    await act(async () => next.click());
    await act(async () => next.click());
    const dialog = document.querySelector('dialog')!;
    // JSDOM has no native modal methods. The browser handles focus and Escape.
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };
    image().click();
    assert(dialog.open);
    assert.equal(dialog.querySelector('img')?.src, featureVisuals.watchlist.src);
    assert.equal(dialog.querySelector('h2')?.textContent, featureContent.watchlist.label);
    dialog.querySelector('button')!.click();
    assert(!dialog.open);
    dialog.scrollTop = 80;
    await act(async () => next.click());
    document.querySelector<HTMLButtonElement>('figcaption [aria-haspopup="dialog"]')!.click();
    assert(dialog.open);
    assert.equal(dialog.scrollTop, 0);
    assert.equal(dialog.querySelector('img')?.src, featureVisuals.whereToWatch.src);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
  }
});
