// Local-only review of real website components, replacing Firebase/API I/O.
// No real accounts, database writes, email or analytics requests are made.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const directory=resolve('.impeccable/review/article-preview');
await mkdir(directory,{recursive:true});
const firebase=`
const auth={currentUser:localStorage.getItem('flixie_fixture_signed_in')==='yes'?user():null};
const listeners=new Set();
function user(){return {uid:'fictional-preview',email:'demo@example.invalid',getIdToken:async()=> 'fictional-local-token'};}
function complete(){auth.currentUser=user();localStorage.setItem('flixie_fixture_signed_in','yes');listeners.forEach(fn=>fn(auth.currentUser));return {user:auth.currentUser};}
export const getAuth=()=>auth, browserLocalPersistence={};export const setPersistence=async()=>{},connectAuthEmulator=()=>{};
export function onIdTokenChanged(_,listener){listeners.add(listener);queueMicrotask(()=>listener(auth.currentUser));return()=>listeners.delete(listener);}
export const EmailAuthProvider = { credential: () => { throw Error('Unexpected account action'); } };
export async function reauthenticateWithCredential(){throw Error('Unexpected account action');}
export const reauthenticateWithPopup = reauthenticateWithCredential, updatePassword = reauthenticateWithCredential;
export class GoogleAuthProvider{}export class OAuthProvider{}
export const signInWithEmailAndPassword=async()=>{localStorage.setItem('flixie_fixture_member','yes');return complete();};
export const createUserWithEmailAndPassword=async()=>complete();
export const signInWithPopup=async()=>complete();
export const signOut=async()=>{auth.currentUser=null;localStorage.removeItem('flixie_fixture_signed_in');listeners.forEach(fn=>fn(null));};export const sendPasswordResetEmail=async()=>{};
`;
const entry=`
import titles from './src/catalog/titles.json';
import posts from './.generated/published-picks.json';
const profile={id:'fictional-member',externalId:'fictional-preview',username:'demo_film_friend',firstName:'Sam',avatar:{},profileBadges:[],country:'GB',completedSetup:true};
const respond=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
const title=(id,kind='movie')=>titles.titles.find(item=>item.id===Number(id)&&item.kind===kind)??{id:Number(id),kind,title:'Fictional preview film',posterPath:'',releaseDate:'2026'};

const livePosts=[...posts.posts];
while(posts.posts.length<6){const index=posts.posts.length;posts.posts.push({...livePosts[index%livePosts.length],slug:'fictional-preview-guide-'+index,title:'Local guide example '+(index+1),deck:'Fictional extra article for checking the five-post Home limit.'});}
window.__articleFixture={posts:posts.posts.map(p=>({slug:p.slug,title:p.title})),requests:[]};
window.fetch=async(input,init={})=>{
  const url=new URL(String(input),location.origin),path=url.pathname;
  window.__articleFixture.requests.push({path,method:init.method??'GET',body:init.body?JSON.parse(init.body):null});
  const member=localStorage.getItem('flixie_fixture_member')==='yes';
  const saved=JSON.parse(localStorage.getItem('flixie_fixture_saved')??'[]');
  if(path.includes('/users/external-id/'))return respond(member?profile:{},member?200:404);
  if(path==='/users/'&&init.method==='POST'){localStorage.setItem('flixie_fixture_member','yes');return respond(profile);}
  if(path==='/watch-requests/log-watch'){
    const body=JSON.parse(init.body),records=JSON.parse(localStorage.getItem('flixie_article_fixture_watches')??'{}');
    records[body.draftId]??={id:body.draftId,...body};localStorage.setItem('flixie_article_fixture_watches',JSON.stringify(records));
    if(localStorage.getItem('flixie_fixture_fail')==='yes'){localStorage.removeItem('flixie_fixture_fail');return respond({error:'This fictional save could not be confirmed.'},503);}
    return respond(records[body.draftId]);
  }
  if(path.endsWith('/watchlists') && url.searchParams.get('membershipOnly')==='true') {
    return respond({
      movieWatchlist:saved.filter(item=>item.kind==='movie').map(item=>({movieId:item.id})),
      showWatchlist:saved.filter(item=>item.kind==='show').map(item=>({showId:item.id})),
    });
  }
  if(path.endsWith('/movies/watchlist') && init.method==='POST' && url.searchParams.get('receipt')==='true') {
    const {movieIds}=JSON.parse(init.body);
    const next=saved.filter(item=>item.kind!=='movie'||!movieIds.includes(item.id));
    localStorage.setItem('flixie_fixture_saved',JSON.stringify([...next,...movieIds.map(id=>({id,kind:'movie'}))]));
    if(localStorage.getItem('flixie_fixture_fail')==='yes'){localStorage.removeItem('flixie_fixture_fail');return respond({error:'This fictional save could not be confirmed.'},503);}
    return respond({saved:movieIds.map(movieId=>({movieId,id:'fixture-'+movieId,userId:profile.id,removed:false})),failedMovieIds:[]});
  }
  if(path.includes('/watchlist/')){
    if(localStorage.getItem('flixie_fixture_fail')==='yes'){localStorage.removeItem('flixie_fixture_fail');return respond({error:'This fictional save failed. Please retry.'},503);}
    const parts=path.split('/'),kind=parts[3],id=Number(parts[5]);
    const next=saved.filter(item=>item.id!==id||item.kind!==kind);if(init.method==='POST')next.push({id,kind});
    localStorage.setItem('flixie_fixture_saved',JSON.stringify(next));return respond({id:'fictional-save'});
  }
  if(path.endsWith('/watchlists'))return respond({detailsIncluded:true,movieWatchlist:saved.filter(item=>item.kind==='movie').map(item=>({movie:title(item.id)})),showWatchlist:saved.filter(item=>item.kind==='show').map(item=>({show:title(item.id,'show')}))});
  if(path==='/users/me/terms')return respond({accepted:true});
  if(path==='/guest/country')return respond({country:'GB'});
  if(path==='/picks')return respond({items:posts.posts,hasMore:false,page:1});
  if(path.startsWith('/picks/'))return respond(posts.posts.find(post=>post.slug===path.split('/')[2])??{},posts.posts.some(post=>post.slug===path.split('/')[2])?200:404);
  if(path.startsWith('/users/me/picks/')){const entries=Object.values(JSON.parse(localStorage.getItem('flixie_article_fixture_watches')??'{}'));return respond({ratings:Object.fromEntries(entries.filter(r=>r.rating).map(r=>['movie:'+r.movieId,r.rating])),watches:Object.fromEntries(entries.map(r=>['movie:'+r.movieId,{watchedAt:r.watchedAt,notes:'',watchedAtCinema:false}]))});}
  if(path.includes('/movies/id/'))return respond(title(path.split('/')[3]));
  if(path.includes('/shows/id/'))return respond(title(path.split('/')[3],'show'));
  if(path.includes('/movies/popular')||path.includes('/movies/now_playing'))return respond(titles.titles.filter(item=>item.kind==='movie').slice(0,12));
  if(path.includes('/shows/popular'))return respond(titles.titles.filter(item=>item.kind==='show').slice(0,8));
  if(path.includes('/user/rating'))return respond(null);
  if(path.includes('/search/'))return respond(titles.titles.filter(item=>item.title.toLowerCase().includes((url.searchParams.get('query')??url.searchParams.get('q')??'alien').toLowerCase())));
  return respond([]);
};
const tools=document.createElement('aside');tools.style='padding:8px 16px;background:#302244;color:white;font:12px/1.5 system-ui;display:flex;gap:12px;align-items:center;flex-wrap:wrap';tools.setAttribute('aria-label','Local fictional fixture');
tools.innerHTML='<span>Fictional local preview · real signup/API/analytics disabled</span><button type="button">Guest article</button><button type="button">Signed-in Home</button><button type="button">Fail next save</button><button type="button">Back to article</button>';
tools.querySelectorAll('button').forEach((button,index)=>{button.style='min-height:36px;padding:5px 10px;background:#fff;color:#241336;border-radius:5px';button.onclick=()=>{if(index===2){localStorage.setItem('flixie_fixture_fail','yes');button.textContent='Next save will fail';return;}if(index===3){location.href='/picks/'+posts.posts[0].slug;return;}for(const key of ['flixie_fixture_saved','flixie_fixture_signed_in','flixie_fixture_member','flixie_article_fixture_watches'])localStorage.removeItem(key);sessionStorage.clear();if(index===1){localStorage.setItem('flixie_fixture_member','yes');localStorage.setItem('flixie_fixture_signed_in','yes');localStorage.setItem('flixie_fixture_saved',JSON.stringify([348,329865,77,419430,157336,27205].map(id=>({id,kind:'movie'}))));}location.href=index===1?'/app':'/picks/'+posts.posts[0].slug;};});document.body.prepend(tools);
await import('./src/main.tsx');
`;
await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'esm',platform:'browser',outfile:resolve(directory,'fixture.js'),jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':JSON.stringify({PROD:true,DEV:false})},plugins:[{name:'fictional-boundaries',setup(plugin){
  plugin.onResolve({filter:/^(firebase\/(auth|app)|posthog-js)$/},args=>({path:args.path,namespace:'fixture'}));
  plugin.onLoad({filter:/.*/,namespace:'fixture'},args=>({loader:'js',contents:args.path==='firebase/auth'?firebase:args.path==='firebase/app'?`export const getApps=()=>[{name:'flixie-web'}];export const getApp=()=>({});export const initializeApp=()=>({});`:`export default {init(){},opt_in_capturing(){},opt_out_capturing(){},capture(){}};`}));
  plugin.onResolve({filter:/\/flixie-picks\.json$/},()=>({path:resolve('.generated/published-picks.json')}));
}}]});
const index=await readFile('dist/index.html','utf8');
const css=(await readdir('dist/assets')).filter(name=>name.endsWith('.css')).map(name=>`<link rel="stylesheet" href="/assets/${name}">`).join('');
await writeFile(resolve(directory,'index.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow">${css}<title>Flixie local signup review</title></head><body><div id="root"></div><script type="module" src="/__article_fixture/fixture.js"></script></body></html>`);
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
const server=createServer(async(request,response)=>{
  try {
    const path=new URL(request.url,'http://127.0.0.1').pathname;
    const asset=path.startsWith('/__article_fixture/')?resolve(directory,path.slice('/__article_fixture/'.length)):resolve('dist','.'+path);
    if(!asset.startsWith(directory+sep)&&asset!==resolve('dist')&&!asset.startsWith(resolve('dist')+sep))throw Error('Invalid path');
    const isAsset=Boolean(extname(path));const file=path==='/favicon.ico'?resolve('dist/web/flixie-f.png'):isAsset?asset:resolve(directory,'index.html');
    const body=await readFile(file);
    response.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Robots-Tag':'noindex'});response.end(body);
  }catch{response.writeHead(404);response.end('Not found');}
});
server.listen(4198,'127.0.0.1',()=>console.log('Fictional article and Home review: http://127.0.0.1:4198/ — production I/O disabled.'));
