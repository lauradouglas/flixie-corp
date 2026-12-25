import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { render, snapshotForPage, renderHead, flixiePicks, pages, isIndexable, site, picksForPage } from '../.ssr/entry-server.js';
import { assertHostingBudget } from './lib/hosting-budget.mjs';
import { embeddedData } from './lib/artwork-data.mjs';

const template = await readFile('dist/index.html', 'utf8');
const year = new Date().getFullYear();
const config = JSON.parse(await readFile('public/staticwebapp.config.json', 'utf8'));
// Keep the public extensionless Apple URL, serving JSON through its typed target.
await writeFile('dist/.well-known/apple-app-site-association.json', await readFile('public/.well-known/apple-app-site-association'));
const fallbackRoutes=(config.routes||[]).filter(rule=>['/movies/*','/shows/*','/people/*'].includes(rule.route));
const routes = [...(config.routes || []).filter(rule=>!fallbackRoutes.includes(rule)), { route: '/index.html', redirect: '/', statusCode: 301 }];
// Preserve the original published .html aliases. New numeric title URLs
// have no public .html alias.
// This compatibility list is frozen; do not append every newly indexed movie.
const legacyTitleAliases=new Set(['/movies/348','/movies/1368337','/movies/634649',
  '/movies/157336','/movies/666277','/movies/1339713','/shows/15621','/shows/76331']);
await mkdir('dist/snapshots', {recursive:true});
for (const [key, page] of Object.entries(pages)) {
  const article = key.startsWith('pick-');
  const title = key.startsWith('title-');
  const file = key === 'home' ? 'index.html' : page.path.slice(1) + (article || title ? '/index.html' : '.html');
  const snapshot = snapshotForPage(key);
  let embedded = '';
  if (snapshot) {
    const data = embeddedData(snapshot);
    await writeFile('dist/snapshots/' + key + '.json', data);
    embedded = '<script type="application/json" id="flixie-snapshot">' + data + '</script>';
  }
  const picks = picksForPage(key);
  if (picks.length) {
    const data = embeddedData(picks);
    embedded += '<script type="application/json" id="flixie-picks">' + data + '</script>';
  }
  const html = template.replace('<!--page-head-->', () => renderHead(key) + embedded).replace('<div id="root"></div>', `<div id="root" data-prerendered="true" data-page="${key}" data-year="${year}">${await render(key, year)}</div>`);
  if (html.includes('<!--page-head-->') || !html.includes('data-prerendered')) throw new Error(`Rendering failed for ${key}`);
  await mkdir(`dist/${file}`.slice(0,`dist/${file}`.lastIndexOf('/')),{recursive:true});
  await writeFile(`dist/${file}`, html);
  // Azure trailingSlash=never serves each article directory at its clean URL.
  if (key === 'home' || article) continue;
  // Azure treats trailing-slash variants as the same route; trailingSlash handles redirects.
  if (key !== 'notFound' && (!title || legacyTitleAliases.has(page.path)))
    routes.push({ route: page.path + '.html', redirect: page.path, statusCode: 301 });
  if (title) {
    // Azure stops at the first match. Serve the directory's own index.html
    // before the noindex wildcard, without repeating every ID in a rewrite.
    routes.push({route: page.path});
    continue;
  }
  routes.push({ route: page.path, ...(key === 'notFound' ? { statusCode: 404 } : { rewrite: `/${file}` }), ...(isIndexable(key) ? {} : { headers: { 'X-Robots-Tag': 'noindex' } }) });
}
// Azure counts actual bytes. Whitespace need not grow with the catalogue.
// Exact canonical/legacy redirects still precede noindex shared-title fallbacks.
const routing=JSON.stringify({ ...config, routes:[...routes,...fallbackRoutes] })+'\n';
assertHostingBudget({routingBytes:Buffer.byteLength(routing)});
await writeFile('dist/staticwebapp.config.json',routing);
const articleDates = new Map(flixiePicks.map(pick => ['/picks/' + pick.slug, pick.updatedAt ?? pick.publishedAt]));
const urls = Object.keys(pages).filter(isIndexable).map(key => {
  const path = pages[key].path;
  const updated = articleDates.get(path);
  const lastmod = updated ? '<lastmod>' + new Date(updated).toISOString() + '</lastmod>' : '';
  return '  <url><loc>' + site.origin + path + '</loc>' + lastmod + '</url>';
});
await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site.origin}/sitemap.xml\n`);
console.log(`Prerendered ${Object.keys(pages).length} pages; generated canonical routes, sitemap and robots.txt.`);
