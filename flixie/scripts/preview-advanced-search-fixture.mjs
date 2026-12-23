// Loopback-only preview: real website screens with isolated, fictional catalogue I/O.
// No sign-in, account mutations or live API fallback. Film artwork uses existing public metadata.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const directory = resolve('.impeccable/review/advanced-search/preview');
await mkdir(directory, { recursive: true });
const entry = `
import {createRoot} from 'react-dom/client';
import {ConnectedApp} from './src/web/WebApp';
import {SessionContext} from './src/web/auth';
import {FlixieApi} from './src/web/api';
import catalogue from './src/catalog/titles.json';
import {catalogPeople} from './src/peopleCatalog';
import './src/theme.css';
import './src/web/styles.css';
const people=[[11288,'Robert Pattinson','Acting'],[525,'Christopher Nolan','Directing'],[910003,'Fictional Filmmaker','Writing']].map(([id,name,department],index)=>({id,name,known_for_department:department,media_type:'person',profileImgUrl:catalogPeople.find(p=>p.person.name===name)?.person.portrait??'',known_for:[{title:index===2?'Fictional feature':'Tenet'}]}));
const movies=['The Odyssey','Tenet','Alien'].map(name=>catalogue.titles.find(f=>f.title===name));
const series={id:910010,kind:'show',title:'Fictional Shared Series',posterPath:'',releaseDate:'2026-01-10',overview:'A fictional television credit for testing the shared-show filter. This is not a real collaboration.'};
const credit=(f,job)=>({id:f.id,type:f.kind==='show'?'tv':'movie',title:f.title,posterPath:f.posterPath,releaseDate:f.releaseDate,characters:job?[]:['Fixture role'],job,popularity:f.title==='The Odyssey'?100:10});
const params=new URLSearchParams(location.search),scenario=params.get('fixture');
let failCredits=scenario==='error',reads=0;
window.advancedSearchFixture={get reads(){return reads},failNextCredits(){failCredits=true}};
window.fetch=async()=>{throw Error('Live service calls are disabled in this isolated preview.')};
const api=new FlixieApi('https://fictional.invalid',()=>null,async(url,init)=>{
 if(init?.method&&init.method!=='GET')throw Error('Writes are disabled.');
 const path=new URL(String(url));let data;reads++;
 if(path.pathname==='/search'){
  const q=path.searchParams.get('value').toLowerCase();data={page:Number(path.searchParams.get('page')),totalPages:1,results:people.filter(p=>p.name.toLowerCase().includes(q))};
 }else if(people.some(p=>path.pathname==='/people/'+p.id+'/credits')){
  await new Promise(resolve=>setTimeout(resolve,250));
  if(failCredits){failCredits=false;return new Response(JSON.stringify({error:'Credits are temporarily unavailable. Please try again.'}),{status:503})}
  const first=path.pathname==='/people/11288/credits',second=path.pathname==='/people/525/credits';
  data={allCredits:first?[...movies,series].map(f=>credit(f)):[],crewCredits:second&&scenario!=='empty'?[...movies.slice(0,2),...(scenario==='films-only'?[]:[series])].map(f=>credit(f,'Director')).concat(credit(movies[0],'Writer')):[],knownForCredits:[]};
 }else if(/^\\/(movies|shows)\\/id\\//.test(path.pathname))data=[...movies,series].find(f=>String(f.id)===path.pathname.split('/').pop());
 else if(path.pathname.endsWith('/credits'))data={cast:[],crew:[]};
 else if(path.pathname.includes('/reviews'))data=[];
 else if(path.pathname.includes('/rating'))data={averageRating:null,totalRatings:0};
 else if(path.pathname.includes('/watch/providers'))data={results:{}};
 else if(path.pathname.includes('/images'))data=[];
 else if(path.pathname.includes('/recommendations')||path.pathname.includes('/similar'))data={results:[]};
 else throw Error('No local fixture for '+path.pathname);
 return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
});
const session={api,user:null,identity:null,loading:false,error:'',local:false,signIn:async()=>{},join:async()=>{},provider:async()=>{},signOut:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};
createRoot(document.getElementById('root')).render(<SessionContext.Provider value={session}><div className="flixie-web"><ConnectedApp/></div></SessionContext.Provider>);
`;
await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,external:['/web/*'],format:'esm',platform:'browser',outfile:resolve(directory,'fixture.js'),jsx:'automatic',define:{'import.meta.env':'{}'}});
const baseCss=(await readdir('dist/assets')).find(name=>/^index-.*\.css$/.test(name));
if(!baseCss)throw Error('Build the website first so the preview uses production CSS.');
await writeFile(resolve(directory,'base.css'),await readFile(resolve('dist/assets',baseCss)));
await writeFile(resolve(directory,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Flixie local advanced search preview</title><link rel="stylesheet" href="/__advanced_fixture/base.css"><link rel="stylesheet" href="/__advanced_fixture/fixture.css"><style>html:root{color-scheme:dark}body{margin:0;background:var(--fx-bg)}html:has(body[data-fixture-light]),body[data-fixture-light] .flixie-web{color-scheme:light}</style></head><body><div id="root"></div><script>const p=new URLSearchParams(location.search);if(p.has("light"))document.body.dataset.fixtureLight="";if(p.has("large"))document.documentElement.style.fontSize="200%";</script><script type="module" src="/__advanced_fixture/fixture.js"></script></body></html>');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
if(process.argv.includes('--build-only'))process.exit(0);
createServer(async(request,response)=>{
 try{
  const path=new URL(request.url,'http://127.0.0.1').pathname;
  if(path==='/__device'){
   const params=new URL(request.url,'http://127.0.0.1').searchParams;
   const width=Math.min(1440,Math.max(280,Number(params.get('width'))||390)),height=Math.min(2400,Math.max(320,Number(params.get('height'))||844));
   const scenario=['error','empty','films-only'].includes(params.get('fixture'))?'&amp;fixture='+params.get('fixture'):'';
   const options=(params.has('light')?'&amp;light=1':'')+(params.has('large')?'&amp;large=1':'')+scenario;
   response.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','X-Robots-Tag':'noindex'});
   response.end('<!doctype html><html lang="en"><head><title>Flixie responsive fixture</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#151522}iframe{display:block;border:0}</style></head><body><iframe title="Flixie device preview" width="'+width+'" height="'+height+'" src="/app/search?advanced=1'+options+'"></iframe></body></html>');return;
  }
  const file=path.startsWith('/__advanced_fixture/')?resolve(directory,path.slice('/__advanced_fixture/'.length)):path.startsWith('/web/')?resolve('public','.'+path):resolve(directory,'index.html');
  if(![directory,resolve('public')].some(base=>file.startsWith(base+sep)))throw Error('Invalid path');
  response.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Robots-Tag':'noindex'});response.end(await readFile(file));
 }catch{response.writeHead(404);response.end('Not found')}
}).listen(4206,'127.0.0.1',()=>console.log('Local advanced search: http://127.0.0.1:4206/app/search — isolated public-catalogue fixture, no writes.'));
