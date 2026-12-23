// Loopback-only UI preview using the real member shell and fictional accounts.
// All API reads/writes stay in memory; real sign-in and network fetch are disabled.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const directory = resolve('.impeccable/review/notification-panel/preview');
await mkdir(directory, { recursive: true });
const entry = `
import {createRoot} from 'react-dom/client';
import {ConnectedApp} from './src/web/WebApp';
import {SessionContext} from './src/web/auth';
import {account,film} from './src/web/models';
import catalogue from './src/catalog/titles.json';
import './src/theme.css';
import './src/web/styles.css';
const params=new URLSearchParams(location.search);
const me=account({id:'fictional-alex',externalId:'fictional-alex-uid',username:'alex_film_nights',firstName:'Alex',completedSetup:true,country:{abbreviation:'GB'},profileBadges:['OG_USER','FRAME:OG_USER']},'fictional-alex-uid');
const people=[{id:'fictional-maya',username:'maya_cinema',firstName:'Maya',avatar:{},profileBadges:['VERIFIED','FRAME:VERIFIED']},{id:'fictional-robin',username:'robin_film_club',firstName:'Robin',avatar:{},profileBadges:['OG_USER','FRAME:OG_USER']}];
const titles=['The Odyssey','Alien','Spider-Man','Obsession'].map(name=>catalogue.titles.find(f=>f.title===name)).filter(Boolean).map(f=>film(f));
const labels=[['Your watch summary is ready','Everyone has responded to the Watch Plan for The Odyssey. View your summary.'],['Community replies','People have replied to your community post.'],['New community reaction','Someone reacted to your community post.'],['A film night for Alien','Maya invited you to watch Alien this Friday.'],['Friend request','Robin would like to be your friend on Flixie.'],['Spider-Man is on your watchlist','A fictional availability update for your saved film.'],['A recommendation for you','Maya thinks you would enjoy Obsession.']];
let notices=params.has('empty')?[]:labels.map(([title,message],index)=>({id:'fictional-notice:'+index,title,message,read:index>4,createdAt:new Date(Date.UTC(2026,11,19-index,10,30)).toISOString(),sender:people[index%2],destination:index===2?{native:true,href:'/download',label:'Open in Flixie'}:{native:false,href:index===4?'/app/friends':'/app/plans?plan=fictional-plan',label:index===4?'View request':'View Watch Plan'}}));
let failRead=params.has('error'),failWrite=false,failPanel=params.has('inboxError'),inboxReads=0;
window.notificationFixture={writes:[],failNextWrite(){failWrite=true},failNextRead(){failRead=true}};
const api={terms:async()=>({accepted:true}),watchlist:async()=>titles,watchlistDetails:async()=>titles,watchSoon:async()=>[],diary:async()=>[],continued:async()=>[],friends:async()=>[],plans:async()=>[],profileFriends:async()=>people,friendRequests:async()=>[],
 trendingMovies:async()=>[],
 inbox:async(_uid,_id,cursor)=>{inboxReads++;if(failRead||failPanel&&inboxReads===2){failRead=false;failPanel=false;throw Error('Your notifications could not be loaded. Please try again.')}return {items:notices.slice(cursor?4:0,cursor?undefined:4).map(item=>({...item})),unreadCount:notices.filter(n=>!n.read).length,nextCursor:!cursor&&notices.length>4?'fictional-page-2':null}},
 setNotificationRead:async(uid,id,read)=>{if(failWrite){failWrite=false;throw Error('Your read status could not be saved. Please try again.')}notices=notices.map(n=>n.id===id?{...n,read}:n);window.notificationFixture.writes.push({uid,id,read});return {id,read}},
 readAllNotifications:async(uid)=>{notices=notices.map(n=>({...n,read:true}));window.notificationFixture.writes.push({uid,all:true});return {success:true}},
};
const session={api,user:me,identity:{uid:me.externalId},loading:false,error:'',local:false,signIn:async()=>{throw Error('Sign-in disabled in fixture')},join:async()=>{},provider:async()=>{},signOut:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};
window.fetch=async()=>{throw Error('Live services are disabled in this isolated local preview.')};
createRoot(document.getElementById('root')).render(<SessionContext.Provider value={session}><div className="flixie-web"><ConnectedApp/></div></SessionContext.Provider>);
`;
await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,external:['/web/*'],format:'esm',platform:'browser',outfile:resolve(directory,'fixture.js'),jsx:'automatic',define:{'import.meta.env':'{}'}});
const baseCss=(await readdir('dist/assets')).find(name=>/^index-.*\.css$/.test(name));
if(!baseCss)throw Error('Build the website first so the preview uses production CSS.');
await writeFile(resolve(directory,'base.css'),await readFile(resolve('dist/assets',baseCss)));
await writeFile(resolve(directory,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>Flixie fictional notification preview</title><link rel="stylesheet" href="/__notification_fixture/base.css"><link rel="stylesheet" href="/__notification_fixture/fixture.css"><style>html:root{color-scheme:dark}body{margin:0;background:var(--fx-bg)}html:has(body[data-fixture-light]),body[data-fixture-light] .flixie-web{color-scheme:light}</style></head><body><div id="root"></div><script>const p=new URLSearchParams(location.search);if(p.has("light"))document.body.dataset.fixtureLight="";if(p.has("large"))document.documentElement.style.fontSize="200%";</script><script type="module" src="/__notification_fixture/fixture.js"></script></body></html>');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
if(process.argv.includes('--build-only'))process.exit(0);
createServer(async(request,response)=>{
 try{
  const url=new URL(request.url,'http://127.0.0.1'),path=url.pathname;
  if(path==='/__device'){
   const width=Math.min(1920,Math.max(280,Number(url.searchParams.get('width'))||768)),height=Math.min(2400,Math.max(320,Number(url.searchParams.get('height'))||1024));
   const options=['light','large','empty','error'].filter(key=>url.searchParams.has(key)).map(key=>'&amp;'+key+'=1').join('');
   const route=width>640?'/app/watchlist?preview=1':'/app/notifications?preview=1';
   response.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','X-Robots-Tag':'noindex'});
   response.end('<!doctype html><html lang="en"><head><title>Flixie responsive notification fixture</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#151522}iframe{display:block;border:0}</style></head><body><iframe title="Flixie notification device preview" width="'+width+'" height="'+height+'" src="'+route+options+'"></iframe></body></html>');return;
  }
  const file=path.startsWith('/__notification_fixture/')?resolve(directory,path.slice('/__notification_fixture/'.length)):path.startsWith('/web/')?resolve('public','.'+path):resolve(directory,'index.html');
  if(![directory,resolve('public')].some(base=>file.startsWith(base+sep)))throw Error('Invalid path');
  response.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Robots-Tag':'noindex'});response.end(await readFile(file));
 }catch{response.writeHead(404);response.end('Not found')}
}).listen(4219,'127.0.0.1',()=>console.log('Fictional notifications: http://127.0.0.1:4219/app/watchlist'));
