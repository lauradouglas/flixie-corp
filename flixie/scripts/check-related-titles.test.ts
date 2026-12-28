import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { relatedTitles } from '../src/relatedTitles';
import { catalogTitles } from '../src/catalog';
import { PublicTitleShell } from '../src/web/PublicTitleShell';
import { publishedFilmCredits } from '../src/peopleCatalog';
import { TitleCredits } from '../src/web/TitleCredits';
import { JSDOM } from 'jsdom';

test('Interstellar links to published cast and director pages before and after live credits arrive', () => {
  const title = catalogTitles.find(t => t.kind === 'movie' && t.id === 157336)!;
  const published = publishedFilmCredits(title)!;
  const check = (html: string) => {
    const doc = new JSDOM(html).window.document;
    const names = [...doc.querySelectorAll<HTMLAnchorElement>('.fx-director a')];
    for (const [name, id] of [['Christopher Nolan',525],['Matt Damon',1892],['Anne Hathaway',1813]]) {
      const links = names.filter(a => a.textContent === name);
      assert.equal(links.length, 1);
      assert.equal(links[0].getAttribute('href'), '/people/' + id);
    }
  };
  check(renderToStaticMarkup(createElement(PublicTitleShell, {title})));
  check(renderToStaticMarkup(createElement(TitleCredits, {published, live:{
    directors: published.directors,
    cast:[{id:1,name:'First'},{id:1813,name:'Anne Hathaway'},{id:2,name:'Third'}],
  }})));
  assert.equal(publishedFilmCredits({id:title.id,kind:'show'}), undefined);
  for (const id of [1233413, 209112]) {
    assert.equal(publishedFilmCredits({id,kind:'movie'}), undefined, 'thanks and executive producers are not directors');
  }
});

test('related links connect franchises, series and adaptations without mixing equal movie and TV IDs', () => {
  for (const [kind, id, targetKind, target] of [
    ['movie',348,'movie',679], ['movie',12444,'movie',12445],
    ['show',1396,'show',60059], ['show',94997,'show',1399],
    ['movie',1311031,'show',85937], ['show',85937,'movie',1311031],
    ['movie',1437511,'show',71446], ['movie',1078446,'movie',562],
    ['show',1402,'show',99966],
  ] as const) {
    const source = catalogTitles.find(t => t.id === id && t.kind === kind)!;
    const related = relatedTitles(source, catalogTitles);
    assert.ok(related.some(t => t.kind === targetKind && t.id === target), source.title);
    assert.equal(new Set(related.map(t => t.kind + '/' + t.id)).size, 4);
    assert.equal(related.includes(source), false);
  }
  const movie = catalogTitles.find(t => t.id === 1402 && t.kind === 'movie')!;
  assert.equal(relatedTitles(movie, catalogTitles).some(t => t.id === 99966), false);
});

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
