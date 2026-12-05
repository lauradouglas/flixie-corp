import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { PickArticle } from '../src/editorial/PicksPage';
import { flixiePicks, pickMediaPath } from '../src/editorial/flixiePicks';

for (const [count, compactRows, wideRows] of [
  [1, [1], [1]],
  [4, [4], [4]],
  [8, [4, 4], [8]],
  [10, [4, 3, 3], [5, 5]],
  [11, [4, 4, 3], [6, 5]],
  [12, [4, 4, 4], [6, 6]],
  [17, [4, 4, 3, 3, 3], [6, 6, 5]],
] as const) {
  test(`${count} article posters use balanced rows and preserve title destinations`, () => {
    const base = flixiePicks[0];
    const films = Array.from({ length: count }, (_, index) => ({
      ...base.films[index % base.films.length],
      id: `fixture-${index}`,
    }));
    const dom = new JSDOM(renderToStaticMarkup(<PickArticle pick={{ ...base, films }} />));
    const ribbon = dom.window.document.querySelector<HTMLElement>('.fx-pick-ribbon')!;
    const links = [...ribbon.querySelectorAll<HTMLAnchorElement>('a')];
    for (const [suffix, expectedRows] of [['', compactRows], ['-wide', wideRows]] as const) {
      const tracks = Number(ribbon.style.getPropertyValue(`--pick-tracks${suffix}`));
      const rowCounts = expectedRows.map(() => 0);
      const occupied = new Set<string>();
      for (const link of links) {
        const row = Number(link.style.getPropertyValue(`--pick-row${suffix}`));
        const column = Number(link.style.getPropertyValue(`--pick-column${suffix}`));
        assert(row >= 1 && row <= expectedRows.length);
        assert(column >= 1 && column + 1 <= tracks);
        rowCounts[row - 1]++;
        for (const track of [column, column + 1]) {
          const cell = `${row}:${track}`;
          assert(!occupied.has(cell), 'Poster cells must not overlap');
          occupied.add(cell);
        }
      }
      assert.deepEqual(rowCounts, expectedRows);
      for (let row = 1; row <= expectedRows.length; row++) {
        const columns = links
          .filter(link => Number(link.style.getPropertyValue(`--pick-row${suffix}`)) === row)
          .map(link => Number(link.style.getPropertyValue(`--pick-column${suffix}`)));
        assert.equal(columns[0] - 1, tracks - (columns.at(-1)! + 1), 'Each row is centred');
      }
    }
    assert.deepEqual(links.map(link => link.getAttribute('href')), films.map(pickMediaPath));
    assert.deepEqual(links.map(link => link.getAttribute('aria-label')), films.map(film => `View ${film.title}`));
    assert(links.every(link => link.querySelector('img')?.alt.endsWith(' poster')));
    dom.window.close();
  });
}

test('a prose-only article has no empty poster grid', () => {
  const dom = new JSDOM(renderToStaticMarkup(<PickArticle pick={{ ...flixiePicks[0], films: [] }} />));
  assert.equal(dom.window.document.querySelector('.fx-pick-ribbon'), null);
  dom.window.close();
});
