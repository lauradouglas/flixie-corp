// Local UI fixture: fictional watches only; no account/API writes or authentication.
import {build} from 'esbuild';
import {createServer} from 'node:http';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const directory=resolve('.impeccable/review/diary-calendar');
await mkdir(directory,{recursive:true});
const entry=`
import {createRoot} from 'react-dom/client';
import {DiaryViews} from './src/web/Diary';
import {ProviderOverview} from './src/web/ProviderOverview';
import {useTitleViewing} from './src/web/useTitleViewing';
import {SessionContext} from './src/web/auth';
import {film} from './src/web/models';
import titles from './src/catalog/titles.json';
import './src/theme.css';
import './src/web/styles.css';
import './src/web/diary.css';
const movies=[348,634649,1368337,157336].map(id=>film(titles.titles.find(f=>f.id===id&&f.kind==='movie')));
const now=new Date(),month=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
const entries=[1,2,3,4,9].flatMap((count,index)=>Array.from({length:count},(_,watch)=>({
 id:'fictional-'+index+'-'+watch,movie:movies[watch%movies.length],watchedAt:month+'-'+String(index+6).padStart(2,'0'),
 rating:7,notes:'',watchedAtCinema:false,review:null
})));
window.fetch=async()=>{throw Error('Account/API requests are disabled in this local diary fixture.');};
document.documentElement.style.colorScheme='dark';
const more=new URLSearchParams(location.search).has('more');
const watchUrl='https://www.themoviedb.org/movie/348-alien/watch?locale=GB';
const offers={stream:[{id:337,providerName:'Disney Plus',logoPath:'/5eZ872CghnHFLB1j8grszbrx0dx.png',watchUrl}],rent:[{id:2,providerName:'Apple TV Store',logoPath:'/qdEGArH3lKfFnAtYXMkSYk5wxuG.png',watchUrl},{id:10,providerName:'Amazon Video',logoPath:'/jn6TLbtaTZntTRX9UYucHJvpQx1.png',watchUrl}],buy:[]};
const session={user:{id:'fictional-diary-preview',externalId:'fictional-preview',country:'GB'},identity:{uid:'fictional-preview'},loading:false,api:{options:async()=>offers,savedProviders:async()=>more?[]:[{id:337,name:'Disney Plus'}],cinemaStatus:async()=>null,detectedCountry:async()=>'GB'}};
function PreviewProviders(){return <ProviderOverview film={movies[0]} viewing={useTitleViewing(movies[0])} onOptions={()=>{window.fixtureOptionsCount=(window.fixtureOptionsCount??0)+1;}} onSignIn={()=>{}}/>;}
createRoot(document.getElementById('root')).render(<SessionContext.Provider value={session}><div className="flixie-web"><main className="fx-main" style={{maxWidth:1200,margin:'0 auto',padding:'24px 16px'}}>{location.pathname==='/providers'?<section className="fx-cinematic-watch" style={{maxWidth:440}}><PreviewProviders/></section>:<><h1>Film diary</h1><p>Local fictional diary · account writes disabled</p><DiaryViews entries={entries}/></>}</main></div></SessionContext.Provider>);
`;
await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,external:['/web/*'],format:'esm',platform:'browser',jsx:'automatic',outfile:resolve(directory,'fixture.js'),define:{'import.meta.env':'{"PROD":true}'}});
const mime={'.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><link rel="stylesheet" href="/__diary_fixture/fixture.css"><title>Fictional diary calendar preview</title></head><body style="margin:0;background:var(--fx-bg)"><div id="root"></div><script type="module" src="/__diary_fixture/fixture.js"></script></body></html>';
createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path==='/favicon.ico'){res.writeHead(204);res.end();return;}
 if(path==='/'||path==='/providers'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end(html);return;}
 const file=path.startsWith('/__diary_fixture/')?resolve(directory,path.slice('/__diary_fixture/'.length)):resolve('public','.'+path);
 if(![directory,resolve('public')].some(base=>file.startsWith(base+sep)))throw Error('Invalid path');
 const body=await readFile(file);
 res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store'});res.end(body);
}catch{res.writeHead(404);res.end('Not found');}}).listen(4296,'127.0.0.1',()=>console.log('Fictional diary preview: http://127.0.0.1:4296/'));
