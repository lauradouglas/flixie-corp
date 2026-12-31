// Complete existing website views with deterministic fictional member data.
// Only public catalogue reads may populate the cache. Authentication, analytics
// and live account writes are disabled inside the rendered preview.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
// Run: node --import tsx scripts/preview-cinematic-title-fixture.mjs
// Public title metadata is cached locally; all member data and actions are fictional.
const cache=resolve('.impeccable/review/cinematic-movie/public-titles.json');
let publicTitles;
try { publicTitles=JSON.parse(await readFile(cache,'utf8')); }
catch {
 const {FlixieApi}=await import('../src/web/api.ts');
 const publicApi=new FlixieApi('https://flixie-api-fmcehvaecwdheccm.northeurope-01.azurewebsites.net',()=>null);
 publicTitles={};
 await Promise.all([1003596,157336,348].map(async id=>{
  const [title,credits,images,cinema]=await Promise.all([publicApi.title(id,'movie'),publicApi.credits(id,'movie'),publicApi.images(id,'movie'),publicApi.cinemaStatus(id,'GB')]);
  publicTitles[id]={title,credits,images,cinema};
 }));
}
if(!publicTitles[76331]?.seasons||!publicTitles[76331]?.options||!publicTitles[157336]?.options){
 const {FlixieApi}=await import('../src/web/api.ts');
 const publicApi=new FlixieApi('https://flixie-api-fmcehvaecwdheccm.northeurope-01.azurewebsites.net',()=>null);
 const [title,credits,images,seasons]=await Promise.all([publicApi.title(76331,'show'),publicApi.credits(76331,'show'),publicApi.images(76331,'show'),publicApi.seasons(76331)]);
 const [showOptions,movieOptions]=await Promise.all([publicApi.options(title,'GB'),publicApi.options(publicTitles[157336].title,'GB')]);
 const providerList=options=>options.stream??options.flatrate??[];
 const fixtureProviders=providerList(showOptions).map(provider=>({id:provider.providerId??provider.provider_id??provider.id,name:provider.providerName??provider.provider_name??provider.name}));
 publicTitles[76331]={title,credits,images,seasons,options:showOptions,fixtureProviders};
 publicTitles[157336].options=movieOptions;
}
if (!publicTitles[76331].trailers) {
 const {FlixieApi}=await import('../src/web/api.ts');
 const publicApi=new FlixieApi('https://flixie-api-fmcehvaecwdheccm.northeurope-01.azurewebsites.net',()=>null);
 publicTitles[76331].trailers=await publicApi.trailers(76331,'show',AbortSignal.timeout(15000));
}
await mkdir(resolve('.impeccable/review/cinematic-movie'),{recursive:true});
await writeFile(cache,JSON.stringify(publicTitles));
const directory=resolve(tmpdir(),'flixie-cinematic-movie-20261213');
await mkdir(directory,{recursive:true});
const entry=`
import {createRoot} from 'react-dom/client';
import App from './src/App';
import {loadView} from './src/views';
import {pageFromPath} from './src/site';
import {account,film,plan,diaryEntry} from './src/web/models';
import {userProfile} from './src/web/userProfiles';
import {catalogPeople} from './src/peopleCatalog';
import catalogue from './src/catalog/titles.json';
import published from './.generated/published-picks.json';
import './src/theme.css';
import './src/web/styles.css';
const params=new URLSearchParams(location.search);
const guest=params.has('guest')||(!location.pathname.startsWith('/app')&&!params.has('member'))||['/app/sign-in','/app/join'].includes(location.pathname);
const long=params.has('long');
const populated=params.has('populated');
const actualTitles=${JSON.stringify(publicTitles)};
const me=account({id:'fictional-alex',externalId:'fictional-alex-uid',username:'fictional_alex',firstName:long?'Alexandra-Catherine':'Alex',completedSetup:true,country:{abbreviation:'GB'},profileBadges:['OG_USER','FRAME:OG_USER']},'fictional-alex-uid');
const people=[{id:'fictional-maya',username:long?'maya_loves_long_films':'maya_cinema',firstName:'Maya',avatar:{},profileBadges:['VERIFIED','FRAME:VERIFIED']},{id:'fictional-robin',username:'robin_film_club',firstName:'Robin',avatar:{},profileBadges:['OG_USER','FRAME:OG_USER']}];
const movies=catalogue.titles.filter(f=>f.kind==='movie').slice(0,params.has('longWatchlist')?180:18).map(f=>film(f));
const shows=catalogue.titles.filter(f=>f.kind==='show').map(f=>film(f,'show'));
const titles=[...movies,...shows];
const title=(id,kind='movie')=>{const result=actualTitles[id]?.title;if(result&&result.kind===kind){return params.has('noart')?{...result,raw:{...result.raw,backdropPath:'',backdropUrl:'',backdrop_path:''}}:long?{...result,title:result.title+' and a very long unexpected journey across the multiverse',overview:result.overview+' '+result.overview}:result;}return titles.find(f=>f.id===id&&f.kind===kind)??film({...catalogue.titles.find(f=>f.id===id),id,title:kind==='show'?'The Newsroom':'The Lord of the Rings: The Return of the King',genres:['Drama','Science Fiction']},kind)};
const dates=offset=>{const date=new Date();date.setDate(date.getDate()+offset);date.setHours(19,30,0,0);return date.toISOString()};
const diary=movies.slice(0,8).map((movie,index)=>diaryEntry({id:'fictional-watch-'+index,userId:me.id,movie:movie.raw,watchedAt:dates(-index),rating:9-index%3,notes:'A fictional film night with friends, a favourite scene and plenty to talk about afterwards.',watchedAtCinema:index%2===0,reviews:index===0?[{id:'fictional-review',userId:me.id,watchEntryId:'fictional-watch-0',title:'A film worth revisiting',body:'A fictional review with enough detail to check reading and line wrapping.',containsSpoilers:true}]:[]}));
const plans=movies.slice(0,4).map((movie,index)=>plan({id:'fictional-plan-'+index,status:index===3?'cancelled':'active',confirmed:index===0,selectedMovieId:movie.id,films:[movie.raw],people:[{user:me,response:'joined'},...people.map((user,i)=>({user,response:i?'pending':'joined'}))],schedule:{at:dates(index===2?-5:index+1),dateOnly:false},where:{kind:'cinema',venue:long?'The Independent Picturehouse with a long venue name and a separate dinner booking':'Fictional Picturehouse'}}));
const profile=id=>userProfile({...me,...(id==='me'?{}:people[0]),relationship:id==='me'?'self':'friend',detailsVisible:true,activityVisible:true,sharing:true,createdAt:'2025-01-01',bio:'Film nights, thoughtful reviews and finding the next good watch with friends. This account exists only in the local responsive fixture.',stats:{films:124,shows:18,watchlist:titles.length,ratings:117,reviews:12},favouriteMovies:movies.slice(0,6).map(f=>f.raw),favouriteShows:shows.map(f=>f.raw),favouritePeople:catalogPeople.map(({person:p})=>({id:p.id,name:p.name,department:p.department,profileImgUrl:p.portrait})),genres:[{name:'Science Fiction'},{name:'Drama'},{name:'Mystery'}]});
const activities=movies.slice(0,6).map((f,index)=>({id:'fictional-activity-'+index,kind:'watched_movie',person:people[index%people.length],film:f,rating:8,createdAt:dates(-index)}));
const season=id=>[1,2].map(number=>({id:number,number,name:'Season '+number,episodes:Array.from({length:4},(_,i)=>({id:number*100+i+1,season:number,number:i+1,name:i?'A very unexpected visitor':'Pilot',overview:'An old friend returns with news that will change everything for the team.',still:'',date:'2025-01-01',runtime:52,watched:i===0}))}));
const providers=[{id:8,providerName:'Netflix',logoPath:'/t2yyOv40HZeVlLjYsCsPHnWLk4W.jpg'},{id:9,providerName:'Amazon Prime Video',logoPath:'/emthp39XA2YScoYL1p0sdbAH2WA.jpg'}];
let favouritePeople=[];
let watchedEpisodes=3;
let localLibrary=params.has('unsaved') ? [] : [...titles];
let priority=movies.slice(0,2);
const localFavourites={movie:[],show:[]};
const localRatings=new Map();
// Newer catalogue snapshots contain the season index without episode rows.
const episodeData=Object.fromEntries(Object.entries(actualTitles).filter(([,item])=>item.seasons).map(([id,item])=>[id,item.seasons.map(row=>{
 const rows=row.episodes.length ? row.episodes : Array.from({length:row.episodeCount},(_,i)=>({
   id:row.id*1000+i+1,number:i+1,season:row.number,name:'Episode '+(i+1),date:'2025-01-01',runtime:50,still:'',overview:'Fictional preview episode.'
 }));
 const episodes=rows.map((episode,index)=>({...episode,watched:!guest&&(params.has('complete')||index===0)}));
 return {...row,episodes,watchedIds:episodes.filter(e=>e.watched).map(e=>e.id)};
})]));
let episodeAttempts=0;
function requireFixtureOwner(uid,owner){if(uid!==me.externalId||owner!==me.id)throw Error('Only the fictional preview account can be changed.');}

const apiData={
 terms:()=>({accepted:true}),watchlist:()=>localLibrary,watchlistDetails:()=>localLibrary,watchSoon:()=>priority,diary:()=>diary,
 watchedLibrary:(_uid,_owner,{kind})=>({items:kind==='show'?[]:diary.map(entry=>({film:entry.movie,rating:entry.rating,date:entry.watchedAt,watchCount:1,reviewed:!!entry.review})),total:kind==='show'?0:diary.length,nextCursor:null,paged:false}),
 movieWatchHistory:(_uid,_owner,id)=>params.has('rewatch') ? [
   {id:'preview-watch',movie:title(id),watchedAt:'2026-12-26',rating:8,recommended:true}
 ] : diary.filter(entry=>entry.movie.id===id),
 assertIdentity:uid=>requireFixtureOwner(uid,me.id),
 priority:(id,enabled)=>{priority=priority.filter(item=>item.id!==id);if(enabled)priority.push(title(id));},
 closeDirectory:uid=>{requireFixtureOwner(uid,me.id);return {friends:people,requests:[],legacy:[]}},
 pairCollection:(uid,id)=>{requireFixtureOwner(uid,me.id);return {pending:[],agreed:[],together:[],both:[]}},
 changePair:(uid,id)=>{requireFixtureOwner(uid,me.id);if(!people.some(person=>person.id===id))throw Error('Unknown preview friend');},
 profileLists:()=>[{id:'fixture-list',name:'Friday film club',canEdit:true}],
 request:(path,init)=>{if(path.includes('/lists/containing/'))return {listIds:[]};throw Error('Unavailable in this preview.');},
 trailers:(id,kind)=>kind==='show'?actualTitles[id]?.trailers??[]:[],
 trendingMovies:()=>movies.slice(0,3),
 continued:()=>watchedEpisodes>=12?[]:shows.slice(0,1).map(f=>({showId:f.id,title:f.title,posterPath:f.posterPath,watched:watchedEpisodes,total:12,
   next:{id:101+watchedEpisodes,seasonNumber:1,episodeNumber:watchedEpisodes+1,airDate:'2025-01-01'}})),
 markEpisode:(owner,id,episode)=>{if(owner!==me.id||id!==shows[0].id||episode!==101+watchedEpisodes)throw Error('Unknown fictional episode');watchedEpisodes++;window.responsiveFixture.mutations++;},
 friends:(_,limit=20)=>activities.slice(0,limit),plans:()=>plans,watchPlan:(_,id)=>plans.find(p=>p.id===id),
 profileFriends:()=>people,friendRequests:()=>[{id:'fictional-request',from:people[1],to:me,status:'PENDING',createdAt:dates(-1)}],searchPeople:()=>people,
 pickerGroups:()=>[{id:'fictional-film-club',name:'The Friday Night Film Club',members:[me,...people]}],
 savedProviders:()=>actualTitles[76331]?.fixtureProviders??providers.map(p=>({id:p.id,name:p.providerName})),providerChoices:()=>providers,
 inbox:()=>({items:people.map((sender,index)=>({id:'fictional-inbox-'+index,title:index?'Your next film night is ready':'Friend request',message:'A fictional update with a longer message to check wrapping, actions and complete user borders.',read:index===1,createdAt:dates(-1),sender,destination:{href:'/app/friends',label:'View friend request',native:false}})),unreadCount:1,nextCursor:null}),
 userProfile:(id)=>profile(id),profileSection:()=>({items:movies.slice(0,3).map(f=>({id:'fictional-post-'+f.id,type:'movie_review',film:f,createdAt:dates(-1),rating:8,title:'A thoughtful film night',body:'A fictional review about the story, characters and why it is worth discussing with friends.',containsSpoilers:false})),nextCursor:null}),
 favouriteRanking:(_,__,kind)=>localFavourites[kind].map((film,index)=>({id:'fictional-favourite-'+index,rank:index+1,film})),
 setFavourite:(uid,owner,kind,id,enabled)=>{requireFixtureOwner(uid,owner);localFavourites[kind]=enabled?[...localFavourites[kind].filter(f=>f.id!==id),title(id,kind)]:localFavourites[kind].filter(f=>f.id!==id);return apiData.favouriteRanking(uid,owner,kind);},
 save:(owner,film,enabled)=>{requireFixtureOwner(me.externalId,owner);localLibrary=enabled?[...localLibrary.filter(f=>f.id!==film.id||f.kind!==film.kind),film]:localLibrary.filter(f=>f.id!==film.id||f.kind!==film.kind);},
 setEpisodeProgress:(uid,owner,id,episodeId,watched)=>{requireFixtureOwner(uid,owner);if(params.has('saveError')&&episodeAttempts++===0)throw Error('Fictional preview save failed. Please retry.');episodeData[id]=episodeData[id].map(season=>{
   const episodes=season.episodes.map(episode=>episode.id===episodeId?{...episode,watched}:episode);
   return {...season,episodes,watchedIds:episodes.filter(e=>e.watched).map(e=>e.id)};
 });return {watched};},
 rateShow:(uid,owner,id,rating,recommendation)=>{requireFixtureOwner(uid,owner);localRatings.set(id,{rating,recommendation});},
 favouritePeople:()=>{if(params.has('favouriteError'))throw Error('Your favourite people could not be loaded. Please try again.');return favouritePeople;},setPersonFavourite:(_,__,id,enabled)=>{favouritePeople=enabled?[...favouritePeople,{id}]:favouritePeople.filter(p=>p.id!==id);window.responsiveFixture.mutations++;return favouritePeople;},avatars:()=>Array.from({length:9},(_,i)=>({id:i+1,displayName:'Fictional avatar '+(i+1)})),
 title:(id,kind)=>title(id,kind),titleReviewCount:()=>populated?people.length:0,titleReviews:()=>!populated?[]:people.map((person,index)=>({id:'fictional-public-review-'+index,person,title:'An excellent film to discuss',body:'A fictional public review with enough detail to check the layout at narrow widths and larger text.',containsSpoilers:index===1,rating:8,createdAt:dates(-1)})),
 credits:id=>actualTitles[id]?.credits??({cast:catalogPeople.map(({person:p},i)=>({id:p.id,name:p.name,portrait:p.portrait,character:'Example character',order:i})),directors:catalogPeople.slice(0,1).map(p=>({id:p.person.id,name:p.person.name}))}),
 titleFriends:()=>!populated?{friends:[],average:null,watchedCount:0,recommendedCount:0,ratedCount:0}:({friends:people.map(person=>({person,rating:8,watched:true,recommends:true})),average:8,watchedCount:2,recommendedCount:2,ratedCount:2}),
 images:id=>actualTitles[id]?.images??movies.slice(0,4).map(f=>({id:String(f.id),path:f.posterPath,kind:'poster',width:1000,height:1500})),
 options:film=>actualTitles[film.id]?.options??(populated?({stream:providers,rent:[providers[1]],buy:[providers[1]]}):({stream:[],rent:[],buy:[]})),cinemaStatus:id=>actualTitles[id]?.cinema??null,movieRating:()=>params.has('rated')?8:null,showRating:(_,__,id)=>localRatings.get(id)??({rating:params.has('rated')?9:null,recommendation:'recommend'}),
 seasonEpisodes:(id,row)=>episodeData[id].find(s=>s.id===row.id).episodes,
 movieFriendDetails:()=>({opinions:apiData.titleFriends(),reviewCount:apiData.titleReviewCount()}),
 seasons:id=>episodeData[id]??season(id),person:id=>catalogPeople.find(p=>p.person.id===id)?.person??catalogPeople[0].person,personCredits:id=>catalogPeople.find(p=>p.person.id===id)?.credits??catalogPeople[0].credits,
 search:()=>titles,searchCatalogue:()=>({items:[...titles,...catalogPeople.map(({person:p})=>({...p,kind:'person',knownFor:[]}))],page:1,totalPages:1}),
 detectedCountry:()=>'GB',discovery:kind=>kind==='show'?shows:movies,cinemaDiscovery:()=>movies.slice(0,4),
 pickForUs:()=>({choices:movies.slice(0,3).map(film=>({film,reasons:['Fits your saved film taste','Available on a service in this fictional fixture'],offers:['Netflix · GB · Subscription']})),message:'',outcome:'complete',incomplete:false}),
};
window.responsiveFixture={missing:[],calls:[],mutations:0};
const api=new Proxy({}, {get:(_,key)=>async(...args)=>{window.responsiveFixture.calls.push(String(key));
 if(params.has('slowTabs') && ['watchlistDetails','watchedLibrary','diary','friends','profileFriends','friendRequests','plans'].includes(key))
   await new Promise(done=>setTimeout(done,800));
 if(apiData[key])return apiData[key](...args);window.responsiveFixture.missing.push(String(key));throw Error('Missing local fixture method: '+String(key));}});
window.responsiveSession={api,user:guest?null:me,identity:guest?null:{uid:me.externalId},loading:false,error:'',local:false,signIn:async()=>{},join:async()=>{},provider:async()=>{},signOut:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};
window.fetch=async(url,options={})=>{
 if(options.method&&!['GET','HEAD'].includes(options.method))throw Error('Account writes are disabled in this local fixture.');
 const path=new URL(String(url),location.origin).pathname;
 if(path==='/picks')return Response.json({items:published.posts,hasMore:false,page:1});
 if(path.startsWith('/picks/')){const post=published.posts.find(p=>p.slug===decodeURIComponent(path.slice(7)));return post?Response.json(post):new Response('{}',{status:404});}
 throw Error('Live network fetch is disabled in this local fixture: '+path);
};
document.documentElement.style.colorScheme=params.has('light')?'light':'dark';
if(params.has('large'))document.documentElement.style.fontSize='32px';
if(params.has('capture')){
 document.documentElement.style.setProperty('scroll-behavior','auto','important');
 const eager=()=>{for(const image of document.images)image.loading='eager';};
 new MutationObserver(eager).observe(document.getElementById('root'),{childList:true,subtree:true});
}
const page=pageFromPath(location.pathname),View=await loadView(page);
createRoot(document.getElementById('root')).render(<App page={page} year={2026} View={View}/>);
window.responsiveFixture.ready=true;
`;
await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,external:['/web/*'],format:'esm',platform:'browser',outfile:resolve(directory,'fixture.js'),jsx:'automatic',define:{'import.meta.env':'{}'},plugins:[{name:'fictional-boundaries',setup(plugin){
 plugin.onResolve({filter:/(^|\/)auth$/},()=>({path:'session',namespace:'fixture'}));
 plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'js',resolveDir:process.cwd(),contents:`import {createContext,useContext} from 'react';export const SessionContext=createContext(null);export const useSession=()=>useContext(SessionContext)??window.responsiveSession;export const AuthProvider=({children})=>children;export const authMessage=error=>error.message;`}));
 plugin.onResolve({filter:/^posthog-js$/},()=>({path:'analytics',namespace:'no-analytics'}));
 plugin.onLoad({filter:/.*/,namespace:'no-analytics'},()=>({loader:'js',contents:`export default {init(){},opt_in_capturing(){},opt_out_capturing(){},capture(){}};`}));
 plugin.onResolve({filter:/\/flixie-picks\.json$/},()=>({path:resolve('.generated/published-picks.json')}));
}}]});
const baseCss=(await readdir('dist/assets')).find(name=>/^index-.*\.css$/.test(name));
await writeFile(resolve(directory,'base.css'),await readFile(resolve('dist/assets',baseCss)));
await writeFile(resolve(directory,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>Flixie cinematic movie local preview</title><link rel="stylesheet" href="/__cinematic_fixture/base.css"><link rel="stylesheet" href="/__cinematic_fixture/fixture.css"><style>body{margin:0;background:var(--fx-bg)}</style></head><body><div id="root"></div><script type="module" src="/__cinematic_fixture/fixture.js"></script></body></html>');
if(process.argv.includes('--build-only'))process.exit(0);
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
createServer(async(request,response)=>{try{
 const path=new URL(request.url,'http://127.0.0.1').pathname;
 const file=path.startsWith('/__cinematic_fixture/')?resolve(directory,path.slice('/__cinematic_fixture/'.length)):extname(path)?resolve('public','.'+path):resolve(directory,'index.html');
 if(![directory,resolve('public')].some(base=>file.startsWith(base+sep)))throw Error('Invalid path');
 const body=await readFile(file);response.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Robots-Tag':'noindex'});response.end(body);
}catch{response.writeHead(404);response.end('Not found')}}).listen(4207,'127.0.0.1',()=>console.log('Responsive review fixture: http://127.0.0.1:4207/movies/1003596?member — fictional I/O only.'));
