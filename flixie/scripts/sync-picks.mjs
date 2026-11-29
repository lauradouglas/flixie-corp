import { readFile, writeFile } from 'node:fs/promises';
const file = new URL('../src/editorial/flixie-picks.json', import.meta.url);
const base = (
  process.env.FLIXIE_PICKS_API_URL ??
  'https://flixie-api-fmcehvaecwdheccm.northeurope-01.azurewebsites.net'
).replace(/\/$/, '');
const url = new URL(base);
if (
  url.protocol !== 'https:' &&
  !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
)
  throw Error('Use HTTPS or a loopback Picks API.');
try {
  const get = async (path) => {
    const res = await fetch(base + path, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw Error('Published API status ' + res.status);
    return res.json();
  };
  const index = await get('/picks');
  if (!Array.isArray(index.items)) throw Error('Invalid published index');
  // Four current posts receive full prerendered pages within Azure Free's routing budget.
  // All published posts remain available through the live, paginated public reader.
  const posts = await Promise.all(
    index.items.map((post, index) =>
      index < 4 ? get('/picks/' + encodeURIComponent(post.slug)) : post
    )
  );
  await writeFile(
    file,
    // Founder scores come from the live article, so a withdrawn score cannot
    // be served later by an old prerender or an offline snapshot.
    JSON.stringify({ schemaVersion: 1, posts }, (key, value) => key === 'founderRating' ? undefined : value, 2) + '\n'
  );
  console.log(
    `Saved published Picks snapshot (${posts.length} posts; ${Math.min(4, posts.length)} full articles).`
  );
} catch (error) {
  const existing = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(existing.posts)) throw error;
  console.warn(
    'Picks snapshot unchanged: ' +
      error.message +
      '. Live readers still use the public API.'
  );
}
