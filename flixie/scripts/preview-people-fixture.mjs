// Real website components and API contracts with fictional local account I/O.
// Public Kate Winslet metadata is provided by TMDB through Flixie's public endpoint.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const directory = resolve('.impeccable/review/people-search-favourites/preview');
await mkdir(directory, { recursive: true });
const entry = `
import {createRoot} from 'react-dom/client';
import {ConnectedApp} from './src/web/WebApp';
import {SessionContext} from './src/web/auth';
import {FlixieApi} from './src/web/api';
import {account} from './src/web/models';
import {catalogPeople} from './src/peopleCatalog';
import catalogue from './src/catalog/titles.json';
import './src/theme.css';
import './src/web/styles.css';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const kate={id:204,name:'Kate Winslet',profileImgUrl:'/surklDlLW6g2D7EqycEQwHXsoD1.jpg',department:'Acting',dateOfBirth:'1975-10-05',placeOfBirth:'Reading, Berkshire, England, UK',imdbId:'nm0000701',images:[],biography:'Kate Elizabeth Winslet is an English actress. Primarily known for her roles as headstrong and complicated women in independent films, particularly period dramas, she has received numerous accolades, including an Academy Award, two Primetime Emmy Awards, five BAFTA Awards and five Golden Globe Awards. She was appointed Commander of the Order of the British Empire in 2012.\\n\\nThis local preview uses public person facts and fictional account data. '.repeat(4)};
const movies=catalogue.titles.filter(f=>['Titanic','Alien','Interstellar','The Holiday'].includes(f.title));
const personMovies=movies.filter(f=>f.title==='Titanic');
const credit=f=>({id:f.id,type:f.kind==='show'?'tv':'movie',title:f.title,posterPath:f.posterPath,releaseDate:f.releaseDate,characters:['Example role'],popularity:10});
let saved=false,writes=0,failNext=false;
window.peopleFixture={get saved(){return saved},get writes(){return writes},failNextSave(){failNext=true}};
window.fetch=async()=>{throw Error('Live service calls are disabled in this local fixture.')};
const user=account({id:'fictional-alex',externalId:'fictional-alex-uid',username:'fictional_alex',firstName:'Alex',country:'GB',completedSetup:true,profileBadges:['OG_USER','FRAME:OG_USER']},'fictional-alex-uid');
const profile=()=>({id:user.id,username:user.username,firstName:'Alex',relationship:'self',detailsVisible:true,activityVisible:true,sharing:true,stats:{films:12,shows:4,watchlist:0,ratings:8,reviews:0},favouritePeople:saved?[kate]:[],favouriteMovies:[],favouriteShows:[],genres:[],profileBadges:user.profileBadges});
const api=new FlixieApi('http://fictional.invalid',()=>({uid:user.externalId,token:async()=>'fictional-token'}),async(url,init)=>{
const path=new URL(String(url));let data;
if(path.pathname==='/users/me/terms')data={accepted:true};
else if(path.pathname.endsWith('/watchlists'))data={movieWatchlistWithWatchedStatus:[],showWatchlistWithWatchedStatus:[]};
else if(path.pathname.startsWith('/notifications/'))data={items:[],unreadCount:0,nextCursor:null};
else if(path.pathname==='/people/204')data=kate;
else if(path.pathname==='/people/204/credits')data={allCredits:personMovies.map(credit),crewCredits:[],knownForCredits:personMovies.map(credit)};
else if(path.pathname==='/users/'+user.id)data={id:user.id,externalId:user.externalId,favoritePeople:saved?[kate]:[]};
else if(path.pathname==='/profiles/me')data=profile();
else if(path.pathname.match(/^\\/profiles\\/me\\/(activity|reviews)$/))data={items:[],nextCursor:null};
else if(path.pathname==='/people/204/favorite/'+user.id){writes++;await pause(500);if(failNext){failNext=false;return new Response(JSON.stringify({error:'This fictional save failed. Please try again.'}),{status:400})}saved=init.method==='POST';data={id:'fictional-favourite',userId:user.id,favourite:saved,personId:204};}
else if(path.pathname==='/search'){
 const scope=path.searchParams.get('type'),q=path.searchParams.get('value').toLowerCase();
 const people=[{...kate,media_type:'person',known_for_department:'Acting',known_for:[{title:'Titanic'},{title:'Mare of Easttown'}]},...catalogPeople.map(({person:p})=>({id:p.id,name:p.name,profileImgUrl:p.portrait,media_type:'person',known_for_department:p.department,known_for:[]}))];
 const rows=[...people,...movies.map(f=>({...f,media_type:f.kind==='show'?'tv':'movie'})),{id:115004,name:'Mare of Easttown',media_type:'tv',poster_path:'/78aJbJQe3FLW08nwyKuY24wXtOX.jpg'}];
 data={page:1,totalPages:1,results:rows.filter(row=>(scope==='all'||row.media_type===scope)&&(q==='all'||(row.name??row.title).toLowerCase().includes(q)))};
}else throw Error('No local fixture for '+path.pathname);
return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
});
const session={api,user,identity:{uid:user.externalId},loading:false,error:'',local:false,signIn:async()=>{},join:async()=>{},provider:async()=>{},signOut:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};
createRoot(document.getElementById('root')).render(<SessionContext.Provider value={session}><div className="flixie-web"><ConnectedApp/></div></SessionContext.Provider>);
`;
await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,external:['/web/*'],format:'esm',platform:'browser',outfile:resolve(directory,'fixture.js'),jsx:'automatic',define:{'import.meta.env':'{}'}});
const baseCss=(await readdir('dist/assets')).find(name=>/^index-.*\.css$/.test(name));
await writeFile(resolve(directory,'base.css'),await readFile(resolve('dist/assets',baseCss)));
await writeFile(resolve(directory,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Flixie local people preview</title><link rel="stylesheet" href="/__people_fixture/base.css"><link rel="stylesheet" href="/__people_fixture/fixture.css"><style>html:root{color-scheme:dark}body{margin:0;background:var(--fx-bg)}</style></head><body><div id="root"></div><script type="module" src="/__people_fixture/fixture.js"></script></body></html>');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
if(process.argv.includes('--build-only'))process.exit(0);
createServer(async(request,response)=>{
 try{
  const path=new URL(request.url,'http://127.0.0.1').pathname;
  const file=path.startsWith('/__people_fixture/')?resolve(directory,path.slice('/__people_fixture/'.length)):path.startsWith('/web/')?resolve('public','.'+path):resolve(directory,'index.html');
  if(![directory,resolve('public'),resolve('dist')].some(base=>file.startsWith(base+sep)))throw Error('Invalid path');
  const body=await readFile(file);response.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Robots-Tag':'noindex'});response.end(body);
 }catch{response.writeHead(404);response.end('Not found')}
}).listen(4201,'127.0.0.1',()=>console.log('Local people preview: http://127.0.0.1:4201/people/204 — fictional account I/O only.'));
