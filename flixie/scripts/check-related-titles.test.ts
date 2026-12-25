import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { relatedTitles } from '../src/relatedTitles';
import { catalogTitles } from '../src/catalog';
import { PublicTitleShell } from '../src/web/PublicTitleShell';

test('Dune pages link to Part Three while it is in the public catalogue', () => {
  for (const id of [438631, 693134, 841]) {
    const title = catalogTitles.find(t => t.kind === 'movie' && t.id === id)!;
    const html = renderToStaticMarkup(createElement(PublicTitleShell, {title}));
    assert.ok(html.includes('href="/movies/1170608"'));
    const withoutPartThree = catalogTitles.filter(t => t.id !== 1170608);
    assert.ok(!relatedTitles(title, withoutPartThree).some(t => t.id === 1170608));
  }
});

test('published Nolan and space films link to Interstellar with four distinct relevant choices', () => {
  for (const id of [62, 686, 286217, 577922, 374720]) {
    const source = catalogTitles.find(t => t.kind === 'movie' && t.id === id)!;
    assert(source);
    const related = relatedTitles(source, catalogTitles);
    assert.equal(related.length, 4);
    assert.equal(new Set(related.map(t => `${t.kind}/${t.id}`)).size, 4);
    assert(related.some(t => t.kind === 'movie' && t.id === 157336));
    assert(!related.some(t => t.kind === source.kind && t.id === source.id));
  }
});
test('Interstellar links to published related space films in the prerendered HTML', () => {
  const source = catalogTitles.find(t => t.kind === 'movie' && t.id === 157336)!;
  const html = renderToStaticMarkup(createElement(PublicTitleShell, { title: source }));
  for (const id of [62, 686, 286217, 49047]) assert(html.includes(`href="/movies/${id}"`));
  const trimmed = catalogTitles.filter(t => t.id !== 686);
  assert(!relatedTitles(source, trimmed).some(t => t.id === 686));
});

test('all six Avengers pages link to four distinct published Avengers neighbours', () => {
  const ids = [24428, 99861, 299536, 299534, 1003596, 1003598];
  for (const id of ids) {
    const source = catalogTitles.find(t => t.kind === 'movie' && t.id === id)!;
    assert(source);
    const related = relatedTitles(source, catalogTitles);
    assert.equal(related.length, 4);
    assert.equal(new Set(related.map(t => t.id)).size, 4);
    assert(related.every(t => t.kind === 'movie' && ids.includes(t.id) && t.id !== id));
  }
});
