// Real person-page UI and API contracts with isolated, fictional account I/O.
// No live API/authentication requests or real writes.
import { build } from 'esbuild';
import { build as viteBuild } from 'vite';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const directory = resolve('.impeccable/review/person-presentation/preview');
await mkdir(directory, { recursive: true });
const entry = `import {createRoot} from 'react-dom/client';
import {ConnectedApp} from './src/web/WebApp';
import {SessionContext} from './src/web/auth';
import {FlixieApi} from './src/web/api';
import {account} from './src/web/models';
import {catalogPeople} from './src/peopleCatalog';
import './src/theme.css';
import './src/web/styles.css';
const params = new URLSearchParams(location.search);
const guest = params.has('guest');
const snapshot = catalogPeople.find(row => row.person.id === 525);
const person = snapshot.person;
const source = params.has('sparse') ? {...person,biography:'',birthDate:'',birthplace:'',imdbId:'',portrait:'',photos:[]} : params.has('long') ? {...person,name:'Christopher Nolan with a deliberately long fictional preview name'} : person;
const rawPerson = {...source,profileImgUrl:source.portrait,dateOfBirth:source.birthDate,dateOfDeath:source.deathDate,placeOfBirth:source.birthplace,images:source.photos.map(photo=>({personId:source.id,imageUrl:photo.path}))};
const rawCredit = c => ({...c,type:c.kind==='movie'?'movie':'tv',characters:c.roles});
const highlights = params.has('noHighlights') ? [] : snapshot.credits.knownFor;
const rawCredits = {allCredits:snapshot.credits.all.filter(c=>c.acting).map(rawCredit),crewCredits:snapshot.credits.all.flatMap(c=>c.jobs.map(job=>({...rawCredit(c),...job,characters:[]}))),knownForCredits:highlights.map(rawCredit)};
const user = account({id:'fictional-person-preview',externalId:'fictional-person-preview-uid',username:'fictional_preview',firstName:'Alex',completedSetup:true,country:'GB',profileBadges:['OG_USER','FRAME:OG_USER']},'fictional-person-preview-uid');
let saved=true,writes=0;
window.personFixture={get saved(){return saved},get writes(){return writes},ready:true};
window.fetch=async()=>{throw Error('Live requests are disabled in the person-page fixture.')};
const api = new FlixieApi('http://fictional.invalid',()=>guest?null:{uid:user.externalId,token:async()=>'fictional-token'},async(url,init)=>{
 const path=new URL(String(url));let data;
 if(path.pathname==='/users/me/terms')data={accepted:true};
 else if(path.pathname.endsWith('/watchlists'))data={movieWatchlistWithWatchedStatus:[],showWatchlistWithWatchedStatus:[]};
 else if(path.pathname.startsWith('/notifications/'))data={items:[],unreadCount:0,nextCursor:null};
 else if(path.pathname==='/people/525')data=rawPerson;
 else if(path.pathname==='/people/525/credits')data=rawCredits;
 else if(path.pathname==='/profiles/me')data={id:user.id,relationship:'self',detailsVisible:true,favouritePeople:saved?[rawPerson]:[]};
 else if(path.pathname==='/users/'+user.id)data={id:user.id,externalId:user.externalId,favoritePeople:saved?[rawPerson]:[]};
 else if(path.pathname==='/people/525/favorite/'+user.id){writes++;saved=init.method==='POST';data={id:'fictional-favourite',userId:user.id,favourite:saved,personId:525};}
 else throw Error('No fixture for '+path.pathname);
 return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
});
const session={api,user:guest?null:user,identity:guest?null:{uid:user.externalId},loading:false,error:'',local:false,signIn:async()=>{},join:async()=>{},provider:async()=>{},signOut:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};
createRoot(document.getElementById('root')).render(<SessionContext.Provider value={session}><div className="flixie-web"><ConnectedApp/></div></SessionContext.Provider>);
`;
await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,external:['/web/*'],format:'esm',platform:'browser',outfile:resolve(directory,'fixture.js'),jsx:'automatic',define:{'import.meta.env':'{}'}});
// Compile only the base styles. A previous full build can contain stale member
// grid rules that override the person page bundled from source above.
const { output } = await viteBuild({ logLevel: 'warn', build: {
  write: false, copyPublicDir: false, rollupOptions: { input: 'src/index.css' },
}});
const baseCss = output.find(file => file.type === 'asset' && file.fileName.endsWith('.css'));
if (!baseCss) throw Error('Missing base styles for the person preview.');
await writeFile(resolve(directory,'base.css'),baseCss.source);
await writeFile(resolve(directory,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Flixie local person-page preview</title><link rel="stylesheet" href="/__person_fixture/base.css"><link rel="stylesheet" href="/__person_fixture/fixture.css"></head><body style="margin:0"><div id="root"></div><script type="module" src="/__person_fixture/fixture.js"></script></body></html>');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
if(process.argv.includes('--build-only'))process.exit(0);
createServer(async(request,response)=>{
 try{
  const path=new URL(request.url,'http://127.0.0.1').pathname;
  const file=path.startsWith('/__person_fixture/')?resolve(directory,path.slice('/__person_fixture/'.length)):path.startsWith('/web/')?resolve('public','.'+path):resolve(directory,'index.html');
  if(![directory,resolve('public')].some(base=>file.startsWith(base+sep)))throw Error('Invalid path');
  const body=await readFile(file);
  response.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Robots-Tag':'noindex'});response.end(body);
 }catch{response.writeHead(404);response.end('Not found')}
}).listen(4275,'127.0.0.1',()=>console.log('Person preview: http://127.0.0.1:4275/people/525 — fictional account I/O only.'));
