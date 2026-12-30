// Local-only review of real website components, replacing Firebase/API I/O.
// No real accounts, database writes, email or analytics requests are made.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

import { interstellarFixture, castFixture, watchOrderPoll } from './interstellar-fixture.mjs';

const interstellar = process.argv.includes('--interstellar');
const directory=resolve('.impeccable/review/', interstellar ? 'interstellar-preview' : 'signup-preview');
await mkdir(directory,{recursive:true});
let feed = resolve('.generated/published-picks.json');
if (interstellar) {
  const snapshot = JSON.parse(await readFile(feed, 'utf8'));
  const articles = [interstellarFixture(), castFixture()];
  snapshot.posts = [...articles, ...snapshot.posts.filter(post=>!articles.some(a=>a.slug===post.slug))];
  const guide = snapshot.posts.find(p=>p.slug==='what-to-watch-before-avengers-doomsday');
  if (guide) Object.assign(guide, { poll: watchOrderPoll(), subjectMovieId: 1003596, subjectMovieTitle: 'Avengers: Doomsday' });
  feed = resolve(directory, 'local-picks.json');
  await writeFile(feed, JSON.stringify(snapshot));
}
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
const profile={id:'fictional-member',externalId:'fictional-preview',username:'demo_film_friend',firstName:'Sam',avatar:{},profileBadges:[],country:localStorage.getItem('flixie_fixture_country')??'GB',completedSetup:true};
const respond=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
const title=(id,kind='movie')=>titles.titles.find(item=>item.id===Number(id)&&item.kind===kind)??{id:Number(id),kind,title:'Fictional preview film',posterPath:'',releaseDate:'2026'};
// Public movie details normally arrive after the small static catalogue.
const filmDetails={
  1003596:{backdropPath:'/tXNt66khUBZcusc22INKCeGRr4l.jpg',tagline:'Meet your doom.',runtime:152,
    videos:[{key:'irVNGjRFZGk',name:'Official Trailer',site:'YouTube'}]},
  157336:{backdropPath:'/5XNQBqnBwPA9yT0jZ0p3s8bbLh0.jpg',
    videos:[{key:'zSWdZVtXT7E',name:'Trailer',site:'YouTube'}]},
};
window.fetch=async(input,init={})=>{
  const url=new URL(String(input),location.origin),path=url.pathname;
  const member=localStorage.getItem('flixie_fixture_member')==='yes';
  const saved=JSON.parse(localStorage.getItem('flixie_fixture_saved')??'[]');
  const countries=[{id:1,name:'United Kingdom',abbreviation:'GB'},{id:2,name:'United States',abbreviation:'US'},{id:3,name:'Canada',abbreviation:'CA'}];
  if(path==='/utils/countries')return respond(countries);
  if(path.startsWith('/utils/streaming-providers/')){
    const countryId=Number(path.split('/').at(-1)),region=countries.find(c=>c.id===countryId)?.abbreviation;
    if(!region)return respond({},404);
    const local=region==='GB'?[[38,'BBC iPlayer'],[41,'ITVX']]:region==='CA'?[[230,'Crave']]:[[15,'Hulu']];
    const services=[[8,'Netflix'],...local,[9,'Amazon Prime Video'],[337,'Disney+'],[350,'Apple TV'],[11,'MUBI']];
    return respond({countryId,region,watchProviders:services.map(([id,providerName])=>({id,providerName}))});
  }
  if(path.includes('/users/external-id/'))return respond(member?profile:{},member?200:404);
  if(path==='/users/'&&init.method==='POST'){
    const {countryId}=JSON.parse(init.body);
    profile.country=countries.find(c=>c.id===countryId)?.abbreviation??'GB';
    localStorage.setItem('flixie_fixture_country',profile.country);
    localStorage.setItem('flixie_fixture_member','yes');
    return respond(profile);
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
  const logged=JSON.parse(localStorage.getItem('flixie_fixture_log')??'null');
  if(path==='/watch-requests/log-watch'&&init.method==='POST'){
    const {movieId,rating,watchedAt,draftId}=JSON.parse(init.body);
    localStorage.setItem('flixie_fixture_log',JSON.stringify({movieId,rating,watchedAt}));
    return respond({id:draftId??'fictional-watch'});
  }
  if(path.endsWith('/movie/watches'))return respond(logged?[{...logged,id:'fictional-watch',userId:profile.id,movie:title(logged.movieId)}]:[]);
  if(path==='/guest/country')return respond({country:'GB'});
  // Fictional options exercise both movie layouts without a live catalogue or member data.
  if(path.endsWith('/cinema-status')){
    const region=url.searchParams.get('region');
    return respond({region,inCinemas:path.includes('/1003596/')&&region==='GB',
      checkedAt:new Date().toISOString(),source:'TMDB now playing'});
  }
  if(path.endsWith('/watch-providers'))return respond({watchProviders:[]});
  if(path.endsWith('/watch/providers')){
    const [,,id,region]=path.split('/');
    const rentals=[{id:2,providerName:'Apple TV',logoPath:'/9ghgSC0MA082EL6HLCW3GalykFD.jpg'},
      {id:3,providerName:'Prime Video',logoPath:'/pvske1MyAoymrs5bguRfVqYiM9a.jpg'}];
    if(id==='157336'&&region==='GB')return respond({
      stream:[{id:8,providerName:'Netflix',logoPath:'/pbpMk2JmcoNnQwx5JGpXngfoWtp.jpg'}],rent:rentals,buy:rentals});
    if(id==='157336'&&region==='CA')return respond({stream:[{id:230,providerName:'Crave'}],rent:[],buy:[]});
    return respond({stream:[],rent:[],buy:[]});
  }
  if(path==='/picks/links/shows')return respond({items:posts.posts.map(post=>({
    post, showIds:[...new Set([post.subjectShowId,...post.films.filter(f=>f.mediaKind==='show'||f.showId).map(f=>f.mediaId??f.showId)].filter(Boolean))]
  })).filter(item=>item.showIds.length)});
  if(path==='/picks/links/movies')return respond({items:posts.posts.map(post=>({
    post, movieIds:[...new Set([post.subjectMovieId,...post.films.filter(f=>f.mediaKind!=='show'&&!f.showId).map(f=>f.mediaId??f.movieId)].filter(Boolean))]
  }))});
  if(path==='/picks')return respond({items:posts.posts,hasMore:false,page:1});
  if(path.startsWith('/picks/'))return respond(posts.posts.find(post=>post.slug===path.split('/')[2])??{},posts.posts.some(post=>post.slug===path.split('/')[2])?200:404);
  if(path.startsWith('/users/me/picks/') && path.endsWith('/poll')){
    const post=posts.posts.find(post=>post.slug===path.split('/')[4]);
    if(!member || !post?.poll) return respond({},404);
    const key='flixie_fixture_vote_'+post.slug;
    if(init.method==='PUT'){
      const {filmId}=JSON.parse(init.body);
      if(!post.poll.options.some(o=>o.filmId===filmId))return respond({},400);
      localStorage.setItem(key,filmId);
    }
    const filmId=localStorage.getItem(key);
    if(!filmId)return respond({filmId:null});
    // Ninety-nine fictional readers plus the preview member.
    const results=post.poll.options.map((o,i)=>({filmId:o.filmId,percentage:[26,32,16,12,5,8][i]+Number(o.filmId===filmId)}));
    return respond({filmId,totalVotes:100,results});
  }
  if(path.startsWith('/users/me/picks/'))return respond({ratings:{},watches:{}});
  if(path.includes('/movies/id/')){
    const id=path.split('/')[3];
    return respond({...title(id),...filmDetails[id]});
  }
  if(path.includes('/shows/id/'))return respond(title(path.split('/')[3],'show'));
  if(path.includes('/movies/popular')||path.includes('/movies/now_playing'))return respond(titles.titles.filter(item=>item.kind==='movie').slice(0,12));
  if(path.includes('/shows/popular'))return respond(titles.titles.filter(item=>item.kind==='show').slice(0,8));
  if(path.includes('/user/rating'))return respond(logged&&Number(path.split('/')[2])===logged.movieId?{rating:logged.rating,movieId:logged.movieId,userId:profile.id}:null);
  if(path==='/search'){
    const value=(url.searchParams.get('value')??'').toLowerCase();
    const results=titles.titles.filter(item=>item.title.toLowerCase().includes(value))
      .map(item=>({...item,media_type:item.kind==='movie'?'movie':'tv'}));
    return respond({results,page:1,total_pages:1});
  }
  return respond([]);
};
const tools=document.createElement('aside');tools.style='padding:8px 16px;background:#302244;color:white;font:12px/1.5 system-ui;display:flex;gap:12px;align-items:center;flex-wrap:wrap';tools.setAttribute('aria-label','Local fictional fixture');
tools.innerHTML='<span>Fictional local preview</span><button type="button">New member demo</button><button type="button">Returning member demo</button><button type="button">Fail next save</button>';
tools.querySelectorAll('button').forEach((button,index)=>{button.style='min-height:36px;padding:5px 10px;background:#fff;color:#241336;border-radius:5px';button.onclick=()=>{if(index===2){localStorage.setItem('flixie_fixture_fail','yes');button.textContent='Next save will fail';return;}for(const key of ['flixie_fixture_vote_what-to-watch-before-avengers-doomsday','flixie_fixture_vote_what-to-watch-after-interstellar','flixie_fixture_saved','flixie_fixture_log','flixie_fixture_signed_in','flixie_fixture_member','flixie_fixture_country'])localStorage.removeItem(key);sessionStorage.removeItem('flixie_signup_journey_v1');if(index===1)localStorage.setItem('flixie_fixture_member','yes');location.href='/movies/${interstellar?'157336':'348'}';};});document.body.prepend(tools);
await import('./src/main.tsx');
`;
await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'esm',platform:'browser',outfile:resolve(directory,'fixture.js'),jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':JSON.stringify({PROD:true,DEV:false,VITE_REGIONAL_SIGNUP:'true'})},plugins:[{name:'fictional-boundaries',setup(plugin){
  plugin.onResolve({filter:/^(firebase\/(auth|app)|posthog-js)$/},args=>({path:args.path,namespace:'fixture'}));
  plugin.onLoad({filter:/.*/,namespace:'fixture'},args=>({loader:'js',contents:args.path==='firebase/auth'?firebase:args.path==='firebase/app'?`export const getApps=()=>[{name:'flixie-web'}];export const getApp=()=>({});export const initializeApp=()=>({});`:`export default {init(){},opt_in_capturing(){},opt_out_capturing(){},capture(){}};`}));
  plugin.onResolve({filter:/\/(flixie-picks|published-picks)\.json$/},()=>({path:feed}));
}}]});
const index=await readFile('dist/index.html','utf8');
// The fixture bundles the components without Vite's dynamic CSS loader.
const webStyles=(await readdir('dist/assets')).filter(file=>/^(watch-log|WebApp|WatchLog|PicksPage|flixie-picks)-.*[.]css$/.test(file));
const css=[...index.matchAll(/<link[^>]*href="([^"]+\.css)"[^>]*>/g)].map(match=>`<link rel="stylesheet" href="${match[1]}">`).join('');
const connectedCss=webStyles.map(file=>`<link rel="stylesheet" href="/assets/${file}">`).join('');
await writeFile(resolve(directory,'index.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow">${css}${connectedCss}<title>Flixie local signup review</title></head><body><div id="root"></div><script type="module" src="/__signup_fixture/fixture.js"></script></body></html>`);
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
const server=createServer(async(request,response)=>{
  try {
    const path=new URL(request.url,'http://127.0.0.1').pathname;
    const asset=path.startsWith('/__signup_fixture/')?resolve(directory,path.slice('/__signup_fixture/'.length)):resolve('dist','.'+path);
    if(!asset.startsWith(directory+sep)&&asset!==resolve('dist')&&!asset.startsWith(resolve('dist')+sep))throw Error('Invalid path');
    const isAsset=Boolean(extname(path));const file=isAsset?asset:resolve(directory,'index.html');
    const body=await readFile(file);
    response.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Robots-Tag':'noindex'});response.end(body);
  }catch{response.writeHead(404);response.end('Not found');}
});
const port = interstellar ? 4199 : 4197;
server.listen(port,'127.0.0.1',()=>console.log('Fictional signup review: http://127.0.0.1:'+port+'/movies/'+(interstellar?'157336':'348')+' — production I/O disabled.'));
