import test from 'node:test';
import assert from 'node:assert/strict';
import {publishedIndex, publishedSnapshot, deployedIndex} from './sync-picks.mjs';
import {embeddedData, escapeArtworkPaths} from './lib/artwork-data.mjs';

test('TMDB keys round-trip without advertising site-root artwork or closing the data script', () => {
  const posterPath = '/kohUtEueIVyDXC30MaOdi36aAwn.jpg';
  const cdn = 'https://image.tmdb.org/t/p/w500' + posterPath;
  const post = {films: [{posterPath, cdn}], title: '</script>', local: '/picks/posters/arrival.jpg'};
  const data = embeddedData(post);
  assert.ok(!data.includes('"' + posterPath) && !data.includes('</script>'));
  assert.ok(data.includes(cdn) && data.includes(post.local));
  assert.deepEqual(JSON.parse(data), post);
  assert.equal(escapeArtworkPaths("posterPath:'" + posterPath + "'"),
    "posterPath:'\\u002f" + posterPath.slice(1) + "'");
});

const updatedAt = '2026-11-30T22:06:15.748Z';
const items = Array.from({length: 24}, (_,i) => ({slug: 'film-guide-' + i, updatedAt}));
const page = n => ({page:n, items:items.slice((n-1)*20, n*20), hasMore:n===1});
const load = async path => {
  if (path.includes('?page=')) return page(Number(path.split('=').at(-1)));
  const slug = path.split('/').at(-1);
  return {slug, title:'December guide', publishedAt:updatedAt, updatedAt, intro:['The UK cinema dates.'],
    films:[{title:'Movie',founderRating:9}], coverFilmIds:[], challenge:{id:'active-only'}};
};

test('every published article across pages gets complete crawler content, including older articles',async()=>{
  const index = await publishedIndex(load);
  assert.equal(index.length,24);
  const snapshot = JSON.parse(await publishedSnapshot(index,load));
  assert.deepEqual(snapshot.posts.map(p=>p.slug),items.map(p=>p.slug));
  assert.equal(snapshot.posts[23].intro[0],'The UK cinema dates.');
  assert(!JSON.stringify(snapshot).includes('founderRating'));
  assert(!JSON.stringify(snapshot).includes('active-only'));
});
test('unavailable, duplicate or concurrently edited results never replace the published snapshot',async()=>{
  await assert.rejects(publishedIndex(async path => path.endsWith('1') ? page(1) : {...page(2),items:[items[0]]}), /duplicate/);
  await assert.rejects(publishedIndex(async()=>({page:1,items:[]})),/Incomplete/);
  await assert.rejects(publishedSnapshot(items,async p=>({...await load(p),updatedAt:'2026-12-01'})),/changed/);
  assert.deepEqual(JSON.parse(await publishedSnapshot(await publishedIndex(async()=>({page:1,items:[],hasMore:false})),load)).posts,[]);
});
test('live sitemap comparison detects publish, edit and archive and ignores non-editorial URLs',()=>{
  const prefix = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.flixie.co.uk/picks</loc></url>';
  const entry = '<url><loc>https://www.flixie.co.uk/picks/film-guide-0</loc><lastmod>'+updatedAt+'</lastmod></url>';
  const live = deployedIndex(prefix+entry+'</urlset>');
  assert.deepEqual(live,[items[0]]);
  assert.notDeepEqual(live,[items[0], items[1]]);
  assert.notDeepEqual(live,[{...items[0],updatedAt:'2026-12-01T12:00:00.000Z'}]);
  assert.notDeepEqual(live,[]);
  assert.throws(()=>deployedIndex('<html>Unavailable</html>'),/Invalid/);
});
