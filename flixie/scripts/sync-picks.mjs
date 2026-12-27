import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const fixture = new URL('../src/editorial/flixie-picks.json', import.meta.url);
const directory = new URL('../.generated/', import.meta.url);
const output = new URL('published-picks.json', directory);
const temporary = new URL('published-picks.tmp', directory);
const api = new URL(process.env.FLIXIE_PICKS_API_URL ?? 'https://flixie-api-fmcehvaecwdheccm.northeurope-01.azurewebsites.net');
const origin = 'https://www.flixie.co.uk';
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
if (api.username || api.password || (api.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(api.hostname))) {
  throw Error('Use a public HTTPS or loopback editorial API.');
}

async function get(url) {
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw Error('Editorial publication check returned HTTP ' + response.status);
  return response;
}

async function getPublished(path) {
  return (await get(new URL(path, api))).json();
}

export async function publishedIndex(load = getPublished) {
  const posts = [];
  const seen = new Set();
  for (let page = 1; page <= 1000; page++) {
    const result = await load('/picks?page=' + page);
    if (result.page !== page || !Array.isArray(result.items) || typeof result.hasMore !== 'boolean' ||
        (result.hasMore && !result.items.length)) throw Error('Incomplete editorial index page ' + page);
    for (const item of result.items) {
      if (typeof item.slug !== 'string' || item.slug.length > 120 || !slugPattern.test(item.slug) || seen.has(item.slug) ||
          !Number.isFinite(Date.parse(item.updatedAt))) throw Error('Invalid or duplicate published article');
      seen.add(item.slug);
      posts.push({ slug: item.slug, updatedAt: new Date(item.updatedAt).toISOString() });
    }
    if (!result.hasMore) return posts;
  }
  throw Error('Editorial API pagination limit reached');
}

export function deployedIndex(sitemap) {
  if (!sitemap.includes('<urlset ') || !sitemap.includes('</urlset>')) throw Error('Invalid production sitemap');
  const entries = [];
  for (const [, block] of sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const location = block.match(/<loc>([^<]+)<\/loc>/)?.[1];
    if (!location?.startsWith(origin + '/picks/')) continue;
    const slug = location.slice((origin + '/picks/').length);
    if (!slugPattern.test(slug)) throw Error('Unexpected article URL in production sitemap');
    entries.push({ slug, updatedAt: block.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1] ?? null });
  }
  return entries;
}

export async function publishedSnapshot(index, load = getPublished) {
  const posts = [];
  for (let offset = 0; offset < index.length; offset += 4) {
    const group = await Promise.all(index.slice(offset, offset + 4).map(async ({slug, updatedAt}) => {
      const detail = await load('/picks/' + slug);
      if (detail.slug !== slug || Date.parse(detail.updatedAt) !== Date.parse(updatedAt) || !Number.isFinite(Date.parse(detail.publishedAt)) ||
          !detail.title || !Array.isArray(detail.films) || !Array.isArray(detail.intro) || !Array.isArray(detail.coverFilmIds)) {
        throw Error('Incomplete or concurrently changed article ' + slug);
      }
      return detail;
    }));
    posts.push(...group);
  }
  return JSON.stringify({schemaVersion: 1, posts}, (key, value) => key === 'founderRating' || key === 'challenge' ? undefined : value, 2) + '\n';
}

async function main() {
  if (process.argv.includes('--check-live')) {
    const [index, sitemap] = await Promise.all([publishedIndex(), get(origin + '/sitemap.xml').then(r => r.text())]);
    console.log('changed=' + (JSON.stringify(index) !== JSON.stringify(deployedIndex(sitemap))));
    return;
  }
  await mkdir(directory, {recursive: true});
  let content;
  try {
    content = await publishedSnapshot(await publishedIndex());
  } catch (error) {
    if (process.env.CI) throw error;
    console.warn('Editorial API unavailable. Using the last local snapshot for this development build:', error.message);
    content = await readFile(output, 'utf8').catch(() => readFile(fixture, 'utf8'));
  }
  await writeFile(temporary, content);
  await rename(temporary, output);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
