import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FlixieApi, SessionChanged } from '../src/web/api';
import { SessionContext, type Session } from '../src/web/auth';
import { PickArticle } from '../src/editorial/PicksPage';
import { ReaderPoll } from '../src/editorial/ReaderPoll';
import { guideLinksFor } from '../src/editorial/guideLinks';
import { pickDocumentTitle, pickMediaPath, pickPath } from '../src/editorial/flixiePicks';
import { interstellarFixture, castFixture, watchOrderPoll } from './interstellar-fixture.mjs';

const interstellarPath = '/movies/157336';
const pick = interstellarFixture();

test('the published guide links Interstellar and six films to public, named recommendations and a separate poll', () => {
  const [link] = guideLinksFor([pick]);
  assert.equal(link.href, pickPath(pick));
  assert.deepEqual(link.from, [interstellarPath, ...pick.films.map(pickMediaPath)]);
  assert.equal(new Set(link.feature!.covers).size, 4);
  assert.deepEqual(guideLinksFor([]), []);
  assert.match(pickDocumentTitle(pick), /^What to Watch After Interstellar/);
  const dom = new JSDOM(renderToStaticMarkup(<PickArticle pick={pick} />));
  const doc = dom.window.document;
  assert.equal(doc.querySelector('h1')!.textContent, pick.title);
  assert.equal(doc.querySelector('#moments')!.textContent, 'Your next recommended watch');
  const links = [...doc.querySelectorAll('.fx-moments-grid a')];
  assert.equal(links.length, 6);
  for (const [index, a] of links.entries()) {
    const film = pick.films[index];
    assert.equal(a.querySelector('strong')!.textContent, film.title);
    assert.equal(a.querySelector('span')!.textContent, film.cue);
    const section = doc.querySelector(a.getAttribute('href')!)!;
    assert.equal(section.querySelector('h2 a')!.getAttribute('href'), pickMediaPath(film));
    assert.ok(section.textContent!.includes(film.paragraphs[0]));
    assert.ok(doc.querySelector('#reader-poll input[value="' + film.id + '"]'));
  }
  assert.ok(doc.querySelector('a[href="#reader-poll"]'));
  assert.equal(doc.querySelector('input:checked'), null);
  assert.equal(doc.querySelector('#reader-question')!.textContent, pick.poll.question);
  assert.ok(doc.querySelector('a[href="' + interstellarPath + '"]'));
  dom.window.close();
});

test('guests can preview a match, members confirm and change one vote, and other accounts never see it', async (t) => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://www.flixie.co.uk' + pickPath(pick) });
  const window = dom.window;
  const document = window.document;
  Object.assign(globalThis, {
    window,
    document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.matchMedia = () =>
    ({ matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  t.after(async () => {
    await act(async () => root.unmount());
    window.close();
  });
  const writes: string[] = [];
  const choices = new Map<string, string>();
  let owner = '';
  let fail = false;
  let reads = 0;
  const api = new FlixieApi(
    'https://fixture.invalid',
    () => (owner ? { uid: owner, token: async () => 'fixture' } : null),
    async (url, init) => {
      assert.equal(new URL(String(url)).pathname, '/users/me/picks/' + pick.slug + '/poll');
      assert.ok(owner);
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        assert.deepEqual(Object.keys(body), ['filmId']);
        if (fail) return Response.json({ error: 'fictional outage' }, { status: 503 });
        writes.push(body.filmId);
        choices.set(owner, body.filmId);
      } else reads++;
      const filmId = choices.get(owner);
      if (!filmId) return Response.json({ filmId: null });
      return Response.json({
        filmId,
        totalVotes: 4,
        results: pick.poll.options.map(({ filmId: id }: { filmId: string }) => ({
          filmId: id,
          percentage: (id === 'martian' ? 75 : 0) + (id === filmId ? 25 : 0),
        })),
      });
    },
  );
  const render = async (uid = '') => {
    owner = uid;
    const session = { api, loading: false, user: uid ? { externalId: uid } : null } as Session;
    await act(async () =>
      root.render(
        <SessionContext.Provider value={session}>
          <ReaderPoll pick={pick} poll={pick.poll} />
        </SessionContext.Provider>,
      ),
    );
  };
  const click = async (selector: string) => {
    const target = document.querySelector<HTMLElement>(selector);
    assert.ok(target && !target.matches(':disabled'), selector);
    await act(async () => target.click());
  };
  await render();
  await click('input[value=martian]');
  assert.equal(document.querySelector('.fx-poll-match strong')!.textContent, 'The Martian');
  assert.equal(document.querySelector('.fx-poll-match')!.getAttribute('href'), '#pick-film-martian');
  assert.equal(reads, 0);
  assert.equal(document.querySelector('.fx-poll-shares'), null);
  await click('button[type=submit]');
  assert.ok(document.querySelector('dialog'));
  await render('sam');
  assert.equal(document.querySelector<HTMLInputElement>('input:checked')?.value, 'martian');
  assert.equal(writes.length, 0);
  assert.equal(document.querySelector('.fx-poll-shares'), null);
  await click('button[type=submit]');
  assert.match(document.querySelector('[role=status]')!.textContent!, /Docking/);
  const percentages = () => [...document.querySelectorAll('.fx-poll-shares b')].map((b) => b.textContent);
  assert.deepEqual(percentages(), ['0%', '100%', '0%', '0%', '0%', '0%']);
  await click('.fx-poll-result button');
  await click('input[value=aftersun]');
  fail = true;
  await click('button[type=submit]');
  assert.ok(document.querySelector('[role=alert]'));
  assert.equal(choices.get('sam'), 'martian');
  fail = false;
  await click('button[type=submit]');
  assert.equal(document.querySelector('.fx-poll-match strong')!.textContent, 'Aftersun');
  assert.deepEqual(percentages(), ['25%', '75%', '0%', '0%', '0%', '0%']);
  await render('alex');
  assert.deepEqual(percentages(), []);
  assert.equal(document.querySelector('input:checked, .fx-poll-result'), null);
  await render('sam');
  assert.match(document.querySelector('[role=status]')!.textContent!, /video messages/);
  assert.deepEqual(percentages(), ['25%', '75%', '0%', '0%', '0%', '0%']);
  assert.deepEqual(writes, ['martian', 'aftersun']);
});

test('a different vote receipt or changed account cannot confirm a ballot', async () => {
  let uid = 'sam';
  const api = new FlixieApi(
    'https://fixture.invalid',
    () => ({ uid, token: async () => 'fixture' }),
    async () => Response.json({ filmId: 'moon' }),
  );
  await assert.rejects(api.readerVote('sam', pick.slug, 'martian'), /could not be confirmed/);
  uid = 'alex';
  await assert.rejects(api.readerVote('sam', pick.slug, 'moon'), SessionChanged);
});

test('the cast guide contains six roles without a ballot and links to the Doomsday watch-order guide', () => {
  const cast = castFixture();
  const watch = { ...pick, subjectMovieId: 1003596, slug: 'what-to-watch-before-avengers-doomsday', poll: watchOrderPoll() };
  const links = guideLinksFor([watch, cast]);
  assert.equal(links[0].feature?.path, '/movies/1003596');
  assert.ok(links[0].from.includes(pickPath(cast)));
  assert.ok(links[1].from.includes(pickPath(watch)));
  assert.equal(watch.poll.options[1].filmId, 'show-84958');
  const dom = new JSDOM(renderToStaticMarkup(<PickArticle pick={cast} />));
  const doc = dom.window.document;
  assert.equal(doc.querySelectorAll('.fx-moment-label').length, 6);
  assert.equal(doc.querySelector('.fx-moments-grid strong')!.textContent, 'Chris Evans');
  assert.equal(doc.querySelector('.fx-moments-grid span')!.textContent, 'Knives Out');
  for (const link of doc.querySelectorAll('.fx-moments-grid a')) assert.ok(doc.querySelector(link.getAttribute('href')!));
  assert.match(doc.querySelector('.fx-moment-label')!.textContent!, /Chris Evans/);
  assert.equal(doc.querySelector('#reader-poll, .fx-poll-link'), null);
  dom.window.close();
});
