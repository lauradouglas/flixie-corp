// Loopback-only production screens with fictional private data and no live API writes.
import {build} from 'esbuild';
import {createServer} from 'node:http';
import {mkdir, readFile, writeFile, readdir, copyFile} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
const directory = resolve('.impeccable/review/watch-history/preview');
await mkdir(directory, {recursive: true});
const entry = `
import {createRoot} from 'react-dom/client';
import {ConnectedApp} from './src/web/WebApp';
import {SessionContext} from './src/web/auth';
import {FlixieApi} from './src/web/api';
import {account} from './src/web/models';
import {historyFixture, historyResponse} from './scripts/fixtures/watch-history';
import './src/theme.css';
import './src/web/styles.css';
const data=historyFixture(),parameters=new URLSearchParams(location.search);
for(const title of data.movies){title.movie.posterPath=title.movie.id===348?location.origin+'/__history_fixture/alien.jpg':title.movie.id===157336?location.origin+'/__history_fixture/interstellar.jpg':title.movie.id===77?location.origin+'/picks/posters/memento.jpg':'';}
for(const entry of data.watches)entry.movie.posterPath=data.movies.find(title=>title.movie.id===entry.movie.id)?.movie.posterPath??'';
const user=account({id:'fixture-casey',externalId:'fictional-casey-uid',username:'fictional_casey',firstName:'Casey',completedSetup:true,profileBadges:['OG_USER','FRAME:OG_USER']},'fictional-casey-uid');
let fail=parameters.get('fixture')==='error';
window.historyFixture={writes:0, reads:[]};
window.fetch=async()=>{throw Error('Live service calls are disabled in this isolated preview.');};
const api=new FlixieApi('https://fictional.invalid',()=>({uid:user.externalId,token:async()=>'fictional-token'}),async(url,init)=>{
 if(init?.method&&init.method!=='GET'){window.historyFixture.writes++;throw Error('Writes are disabled in this isolated preview.');}
 const path=new URL(String(url)).pathname;let value;
 if(path.endsWith('/watchlists'))value=data.library;
 else if(path==='/profiles/me')value=data.profile;
 else if(path.endsWith('/movies/watched')||path.endsWith('/shows/watched')||path.endsWith('/watches')){
  window.historyFixture.reads.push(String(url));
  if(fail){fail=false;return new Response(JSON.stringify({error:'History is temporarily unavailable. Please try again.'}),{status:503});}
  value=parameters.get('fixture')==='empty'?{items:[],total:0,nextCursor:null}:historyResponse(data,new URL(String(url)),parameters.get('fixture')==='paged'?2:40);
 }else if(path.includes('/profiles/'))value=data.profile;
 else throw Error('No local fixture for '+path);
 return new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
});
api.terms=async()=>({accepted:true});api.inbox=async()=>({items:[],unreadCount:0,nextCursor:null});
const session={api,user,identity:null,loading:false,error:'',local:true};
createRoot(document.getElementById('root')).render(<SessionContext.Provider value={session}><div className="flixie-web"><ConnectedApp/></div></SessionContext.Provider>);
`;
await build({stdin: {contents: entry, resolveDir: process.cwd(), loader: 'tsx'}, bundle: true, external: ['/web/*'], format: 'esm', platform: 'browser', outfile: resolve(directory, 'fixture.js'), jsx: 'automatic', define: {'import.meta.env': '{}'}});
const baseCss = (await readdir('dist/assets')).find(name => /^index-.*\.css$/.test(name));
if (!baseCss) throw Error('Build the website before running its local preview.');
await copyFile(resolve('dist/assets', baseCss), resolve(directory, 'base.css'));
const appRoot = process.env.FLIXIE_APP_FIXTURE_ROOT ?? resolve('../../Flixie-App-Code/flixie-app');
for (const [asset, filename] of [['assets/images/why-flixie-alien.jpg', 'alien.jpg'], ['assets/images/guest-favourites/interstellar.jpg', 'interstellar.jpg']]) {
  try {await copyFile(resolve(appRoot, asset), resolve(directory, filename));}
  catch {console.log(`Optional ${filename} artwork unavailable; the preview will use the poster fallback.`);}
}
await writeFile(resolve(directory, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Flixie local watch history preview</title><link rel="icon" href="/favicon-48.png"><link rel="stylesheet" href="/__history_fixture/base.css"><link rel="stylesheet" href="/__history_fixture/fixture.css"><style>html:root{color-scheme:dark}body{margin:0;background:var(--fx-bg)}html:has(body[data-fixture-light]),body[data-fixture-light] .flixie-web{color-scheme:light}</style></head><body><div id="root"></div><script>const p=new URLSearchParams(location.search);if(p.has("light"))document.body.dataset.fixtureLight="";if(p.has("large"))document.documentElement.style.fontSize="200%";</script><script type="module" src="/__history_fixture/fixture.js"></script></body></html>');
if (process.argv.includes('--build-only')) process.exit(0);
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};
createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1'), path = url.pathname;
    if (path === '/__device') {
      const width = Math.min(1440, Math.max(280, Number(url.searchParams.get('width')) || 390)), height = Math.min(1600, Math.max(320, Number(url.searchParams.get('height')) || 844));
      const query = new URLSearchParams({view: 'watched'});
      for (const key of ['large', 'light', 'fixture']) if (url.searchParams.has(key)) query.set(key, url.searchParams.get(key));
      response.writeHead(200, {'Content-Type': 'text/html', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex'});
      response.end('<!doctype html><html lang="en"><head><title>Flixie local device preview</title></head><body style="margin:0;background:#151522"><iframe title="Local Flixie watch history" style="display:block;border:0" width="' + width + '" height="' + height + '" src="/app/watchlist?' + query.toString().replaceAll('&', '&amp;') + '"></iframe></body></html>'); return;
    }
    const base = path.startsWith('/__history_fixture/') ? directory : path.startsWith('/assets/') ? resolve('dist') : resolve('public');
    const file = path.startsWith('/app') || path === '/' ? resolve(directory, 'index.html') : resolve(base, path.startsWith('/__history_fixture/') ? path.slice('/__history_fixture/'.length) : path.slice(1));
    if (!file.startsWith(base + sep) && file !== resolve(directory, 'index.html')) throw Error('Invalid local path');
    const content = await readFile(file);
    response.writeHead(200, {'Content-Type': mime[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex'});
    response.end(content);
  } catch {response.writeHead(404); response.end('Local fixture not found');}
}).listen(5195, '127.0.0.1', () => console.log('Isolated watch history preview: http://127.0.0.1:5195/app/watchlist?view=watched'));
