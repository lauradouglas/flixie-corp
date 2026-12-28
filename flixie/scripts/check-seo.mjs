import assert from 'node:assert/strict';
import { readFile, access, readdir } from 'node:fs/promises';
import { pages, site, isIndexable, flixiePicks } from '../.ssr/entry-server.js';
import { deployedIndex } from './sync-picks.mjs';

const config = JSON.parse(await readFile('dist/staticwebapp.config.json', 'utf8'));
assert.equal(config.navigationFallback, undefined, 'Unknown paths must not become the homepage');
assert.equal(config.responseOverrides['404'].rewrite, '/404.html');
assert.equal(config.trailingSlash, 'never');
const normalizedRoutes = config.routes.map(rule => rule.route.replace(/\/+$/, '') || '/');
assert.equal(new Set(normalizedRoutes).size, normalizedRoutes.length, 'Azure route rules must be unique after trailing-slash normalization');
for (const rule of config.routes) {
  assert.ok(!(rule.rewrite && rule.statusCode !== undefined), `${rule.route}: Azure forbids statusCode with rewrite`);
  assert.ok(!(rule.rewrite && rule.redirect), `${rule.route}: cannot rewrite and redirect together`);
}
const sitemap = await readFile('dist/sitemap.xml', 'utf8');
// Check the actual publication input independently of the generated page
// registry. A missing article in both the router and sitemap must still fail.
const published = JSON.parse(await readFile('.generated/published-picks.json', 'utf8')).posts;
assert.deepEqual(deployedIndex(sitemap), published.map(({slug, updatedAt, publishedAt}) => ({
  slug, updatedAt: new Date(updatedAt ?? publishedAt).toISOString(),
})), 'Every published article and its latest edit must be in the sitemap');
const listed = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
assert.deepEqual(listed, Object.keys(pages).filter(isIndexable).map(key => site.origin + pages[key].path));
assert.match(await readFile('dist/robots.txt', 'utf8'), /Sitemap: https:\/\/www\.flixie\.co\.uk\/sitemap\.xml/);
const documents = new Map();
const entry = (await readFile('dist/index.html', 'utf8')).match(/<script[^>]+src="(\/assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(entry, 'Missing shared browser entry');
const sharedCode = await readFile('dist' + entry, 'utf8');
const rootArtwork = /["']\/[A-Za-z0-9_-]{20,}\.(?:jpe?g|png|webp)["']/i;
for (const asset of await readdir('dist/assets')) {
  if (asset.endsWith('.js')) {
    const code = await readFile('dist/assets/' + asset, 'utf8');
    assert.ok(!rootArtwork.test(code), asset + ': bare artwork path in browser bundle');
  }
}
for (const [key, page] of Object.entries(pages)) {
  const directory = key.startsWith('pick-') || key.startsWith('title-');
  const file = key === 'home' ? 'index.html' : page.path.slice(1) + (directory ? '/index.html' : '.html');
  const html = await readFile(`dist/${file}`, 'utf8');
  documents.set(page.path, html);
  assert.ok(!rootArtwork.test(html), key + ': bare artwork path in HTML');
  const picks = JSON.parse(html.match(/<script type="application\/json" id="flixie-picks">(.*?)<\/script>/s)?.[1] ?? '[]');
  if (key.startsWith('pick-')) {
    assert.deepEqual(picks, flixiePicks.filter(pick => 'pick-' + pick.slug === key), key + ': full article for hydration');
  } else {
    const count = key === 'picks' ? flixiePicks.length : ['home','webApp'].includes(key) ? 5 : 0;
    assert.deepEqual(picks.map(p => p.slug), flixiePicks.slice(0, count).map(p => p.slug));
    for (const pick of picks) {
      assert.equal(pick.poll, undefined, 'Only the reader needs the ballot');
      assert.equal(pick.intro.length, 0);
      assert.ok(pick.films.length <= 4 && pick.films.every(film => !film.paragraphs.length));
    }
  }
  const embedded = html.match(/<script type="application\/json" id="flixie-snapshot">(.*?)<\/script>/s);
  if (key.startsWith('person-') || key.startsWith('title-')) {
    assert.ok(embedded, key + ': missing initial detail');
    const snapshot = JSON.parse(embedded[1]);
    const fileData = await readFile('dist/snapshots/' + key + '.json','utf8');
    assert.ok(!rootArtwork.test(fileData), key + ': bare artwork path in saved snapshot');
    assert.deepEqual(snapshot, JSON.parse(fileData));
    if (key.startsWith('person-')) {
      assert.deepEqual(Object.keys(snapshot), ['person']);
      assert.equal('person-' + snapshot.person.person.id, key);
    } else {
      assert.deepEqual(Object.keys(snapshot), ['title','related']);
      assert.equal('title-' + snapshot.title.kind + '-' + snapshot.title.id, key);
      assert.ok(snapshot.related.length <= 4);
    }
  } else assert.equal(embedded, null, key + ': unexpected detail snapshot');
  if (['home','webApp','mediaShare','personShare'].includes(key) || key.startsWith('title-') || key.startsWith('person-')) {
    assert.match(html, /class="flixie-web" data-opening=""/, `${key}: the first frame must respect session restoration`);
    if (['webApp','mediaShare','personShare'].includes(key)) {
      assert.match(html, /class="fx-startup"/);
      assert.doesNotMatch(html, /fx-public-top|fx-guest-sign-in|fx-guest-join|<footer/, `${key}: no temporary guest layout`);
    } else {
      assert.match(html, /fx-public-top/, `${key}: preserve public navigation without JavaScript`);
    }
    const links = html.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g) || [];
    const cssPaths = links.map(link => /href="([^"]+)"/.exec(link)?.[1]).filter(path => path?.startsWith('/assets/'));
    const css = (await Promise.all(cssPaths.map(path => readFile(`dist${path}`, 'utf8')))).join('\n');
    for (const selector of ['.fx-film-detail', '.fx-skeleton-detail', '.fx-public-main', '.fx-person-hero'])
      assert.ok(css.includes(selector), `${key}: ${selector} must be styled before JavaScript hydration`);
  }
  assert.match(html, /<meta name="darkreader-lock"\s*\/?\s*>/, `${key}: own-theme colours must survive browser recolouring`);
  assert.equal([...html.matchAll(/<h1\b/g)].length, 1, `${key}: one visible page heading`);
  assert.equal([...html.matchAll(/<title>/g)].length, 1, `${key}: one title`);
  assert.equal([...html.matchAll(/<meta name="description"/g)].length, 1);
  assert.match(html, /data-prerendered="true"/);
  assert.doesNotMatch(html, /style="[^"]*opacity:0(?:;|")/, `${key}: content must be visible before JS`);
  assert.doesNotMatch(html, /href="#"/, `${key}: no fake links`);
  assert.doesNotMatch(html, /<!--page-head-->/);
  if (isIndexable(key)) {
    assert.equal([...html.matchAll(/rel="canonical"/g)].length, 1);
    assert.ok(html.includes(`rel="canonical" href="${site.origin}${page.path}"`));
    const schema = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
    assert.equal(schema.length, 1);
    const graph = JSON.parse(schema[0][1]);
    assert.ok(graph['@graph'].some(entity => entity['@type'] === 'SoftwareApplication'));
    if (key.startsWith('title-')) {
      const type = key.startsWith('title-movie-') ? 'Movie' : 'TVSeries';
      assert.ok(graph['@graph'].some(entity => entity['@type'] === type && entity.name === page.label), key);
      if (type === 'Movie') {
        const webpage = graph['@graph'].find(entity => entity['@type'] === 'WebPage');
        assert.deepEqual(webpage.hasPart, {'@type':'WebPageElement', name:'Where to watch', about:webpage.mainEntity});
        assert.match(html, /<h2>Where to watch<\/h2>/);
        assert.match(html, /<h3>Where to watch<\/h3>/);
        assert.equal((html.match(/class="fx-loading fx-loading-providers"[^>]*data-nosnippet/g) ?? []).length, 2);
      }
    }
    const organization = graph['@graph'].find(entity => entity['@type'] === 'Organization');
    assert.ok(organization, `${key}: brand organization is present`);
    const logo = new URL(organization.logo);
    assert.equal(logo.origin, site.origin);
    await access(`dist${logo.pathname}`);
    const entityIds = new Set(graph['@graph'].map(entity => entity['@id']).filter(Boolean));
    const checkReferences = value => {
      if (!value || typeof value !== 'object') return;
      if (Object.keys(value).length === 1 && value['@id']) {
        assert.ok(entityIds.has(value['@id']), `${key}: unresolved schema reference ${value['@id']}`);
      }
      Object.values(value).forEach(checkReferences);
    };
    checkReferences(graph);
    assert.doesNotMatch(schema[0][1], /aggregateRating|ACTUAL_|PLACEHOLDER/);
  } else {
    assert.match(html, /name="robots" content="noindex"/);
    assert.doesNotMatch(html, /rel="canonical"/);
    assert.ok(config.routes.some(route => route.route === page.path && route.headers?.['X-Robots-Tag'] === 'noindex'));
  }
  if (key !== 'home') {
    const rule = config.routes.find(route => route.route === page.path);
    if (key === 'notFound') {
      assert.equal(rule.statusCode, 404);
      assert.equal(rule.rewrite, undefined);
    } else if (key.startsWith('pick-')) {
      assert.equal(rule, undefined, 'Azure serves the article directory at its canonical URL');
    } else if (key.startsWith('title-')) {
      assert.deepEqual(rule, {route: page.path}, key + ': serve the directory index');
      const fallback = config.routes.find(route => route.route === '/' + page.path.split('/')[1] + '/*');
      assert.ok(config.routes.indexOf(rule) < config.routes.indexOf(fallback), key + ': must precede noindex wildcard');
    } else {
      assert.equal(rule.rewrite, `/${file}`);
    }
    assert.ok(!config.routes.some(route => route.route === page.path + '/'), 'Use trailingSlash instead of duplicate route aliases');
  }
  for (const match of html.matchAll(/(?:src|href)="(\/(?:assets|images)\/[^"?#]+)"/g)) await access(`dist${match[1]}`);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, `${key}: duplicate element IDs`);
}
for (const pick of flixiePicks) {
  const path = '/picks/' + pick.slug;
  const paragraph = pick.intro.find(text => text.length > 40);
  if (paragraph) assert.ok(!sharedCode.includes(JSON.stringify(paragraph)), path + ': article copy in the shared bundle');
  const html = documents.get(path);
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
  const article = graph.find(entity => entity['@type'] === 'BlogPosting');
  assert.match(html, /property="og:type" content="article"/);
  assert.equal(article.headline, pick.title);
  if (pick.poll) {
    assert.ok(html.includes('id="reader-poll"'));
    assert.ok(!html.includes('class="fx-poll-shares"'));
  }
  if (pick.slug === 'avengers-doomsday-cast-non-superhero-movies') {
    assert.equal(article.about.url, site.origin+'/movies/1003596');
    assert.match(html, /<title>Avengers: Doomsday Cast/);
  }
  if (pick.slug === 'what-to-watch-after-interstellar') {
    assert.equal(article.about.url, site.origin + '/movies/157336');
    assert.match(html, /<title>What to Watch After Interstellar/);
    assert.ok(html.includes('Your next recommended watch'));
    for (const film of pick.films) assert.ok(html.includes('href="#pick-film-' + film.id + '"'));
  }
  assert.equal(article.dateModified, pick.updatedAt);
  assert.equal(article.datePublished, pick.publishedAt);
  assert.ok(documents.get('/picks').includes('href="' + path + '"'), 'Hub must link to ' + path);
  assert.ok(sitemap.includes('<loc>' + site.origin + path + '</loc><lastmod>' + new Date(pick.updatedAt ?? pick.publishedAt).toISOString() + '</lastmod>'));
}
// These links must exist before hydration, and disappear if a guide is withdrawn.
const decemberGuide = '/picks/december-2026-uk-cinema-picks';
for (const [destination, sources] of [
  ['/picks/january-2027-movie-release-dates-uk-us', [
    decemberGuide, '/picks/2027-movie-release-dates-uk-us', '/picks/films-to-start-the-new-year-right',
  ]],
  ['/picks/what-to-watch-before-avengers-doomsday', [decemberGuide, '/picks/avengers-doomsday-cast-non-superhero-movies']],
  ['/picks/avengers-doomsday-cast-non-superhero-movies', ['/picks/what-to-watch-before-avengers-doomsday']],
]) {
  const guide = flixiePicks.find(post => '/picks/' + post.slug === destination);

  for (const path of sources) {
    const html = documents.get(path);
    if (html) assert.equal(html.includes('href="' + destination + '"'), Boolean(guide), path + ' → ' + destination);
  }
}
// Check every article, including films outside the four covers. No movie mapping table.
for (const [path, html] of documents) {
  if (!/^\/(movies|shows)\/\d+$/.test(path)) continue;
  for (const post of flixiePicks) {
    const included = (post.subjectMovieId && path === '/movies/' + post.subjectMovieId) ||
      (post.subjectShowId && path === '/shows/' + post.subjectShowId) ||
      post.films.some((film) =>
        (film.mediaKind === 'show' || film.showId ? '/shows/' : '/movies/') +
          (film.mediaId ?? film.movieId ?? film.showId) === path);
    assert.equal(html.includes('href="/picks/' + post.slug + '"'), included, path + ' → ' + post.slug);
  }
}
// Every indexed title is reachable from real server-rendered browse links.
const catalogHtml=documents.get('/films');
for(const [key,page] of Object.entries(pages).filter(([key])=>key.startsWith('title-')))
  assert.ok(catalogHtml.includes(`href="${page.path}"`),`${key}: missing crawlable catalogue link`);
// Check actual public anchors, excluding the catalogue, script payloads and
// self-links. Report new additions without blocking the weekly refresh.
const destinations = new Set();
for (const [path, html] of documents) {
  if (path === '/films' || !listed.includes(site.origin + path)) continue;
  for (const [, href] of html.matchAll(/<a\b[^>]*href="(\/(?:movies|shows|people)\/\d+)"/g)) {
    if (path !== href) destinations.add(href);
  }
}
const detailPaths = listed.map(url => new URL(url).pathname).filter(path => /^\/(movies|shows|people)\/\d+$/.test(path));
const missing = detailPaths.filter(path => !destinations.has(path));
console.log(`Internal links beyond the catalogue reach ${detailPaths.length - missing.length}/${detailPaths.length} detail pages.`);
if (missing.length) console.warn('Review internal links for', missing.join(', '));
for (const id of [525, 1892, 1813]) {
  const path = '/people/' + id;
  if (documents.has(path)) assert.ok(documents.get('/movies/157336').includes('href="' + path + '"'), 'Interstellar → ' + path);
}
for (const [path, html] of documents) {
  for (const [, href] of html.matchAll(/<a\b[^>]*href="([^"?]+)"/g)) {
    if (!href.startsWith('/') && !href.startsWith('#')) continue;
    const [targetPath, fragment] = href.split('#');
    if (/^\/(?:images|assets)\//.test(targetPath)) { await access(`dist${targetPath}`); continue; }
    if(targetPath.startsWith('/web/')){await access(`dist${targetPath}`);continue;}
    if(targetPath.startsWith('/app/')){assert.ok(config.routes.some(rule=>rule.route==='/app/*'&&rule.rewrite==='/app.html'));continue;}
    if (!documents.has(targetPath) && /^\/(movies|shows|people)\/[1-9]\d*$/.test(targetPath)) {
      const wildcard = '/' + targetPath.split('/')[1] + '/*';
      const fallback = config.routes.find(rule => rule.route === wildcard);
      assert.ok(fallback?.rewrite && fallback.headers?.['X-Robots-Tag'] === 'noindex', `${path}: missing public-detail fallback ${href}`);
      await access(`dist${fallback.rewrite}`); continue;
    }
    const target = documents.get(targetPath || path);
    assert.ok(target, `${path}: broken internal link ${href}`);
    if (fragment) assert.ok(target.includes(`id="${fragment}"`), `${path}: missing anchor ${href}`);
  }
}
assert.match(documents.get('/faqs'), /<details[\s>]/);
assert.match(documents.get('/faqs'), /How do I rate a movie\?/);
assert.match(documents.get('/faqs'), /select your rating out of 10/);
assert.match(documents.get('/welcome'), /Illustrative app demo/);
assert.match(documents.get('/'), /Popular films/);
assert.match(documents.get('/'), /Popular TV this week/);
assert.match(documents.get('/'), /href="\/welcome"/);
assert.match(documents.get('/404'), /This page could not be found/);
assert.doesNotMatch(documents.get('/invite'), /Invited by @/);
const og = await readFile('dist/og/flixie-companion.png');
assert.equal(og.readUInt32BE(16), 1200);
assert.equal(og.readUInt32BE(20), 630);
const assets = await readdir('dist/assets');
assert.ok(assets.some(name => name.startsWith('FaqView-')) && assets.some(name => name.startsWith('PrivacyView-')), 'Pages should be code-split');
console.log(`SEO checks passed: ${documents.size} rendered pages, ${listed.length} sitemap URLs, metadata/schema, links, assets, FAQ content, noindex, 404 and route configuration.`);
