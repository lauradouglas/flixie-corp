// Complete existing website views with deterministic fictional member data.
// No live API, authentication, analytics or account writes are permitted.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const directory=resolve(tmpdir(),'flixie-responsive-review-20261208');
await mkdir(directory,{recursive:true});
const entry=`
import {createRoot} from 'react-dom/client';
import App from './src/App';
import {loadView} from './src/views';
import {pageFromPath} from './src/site';
import {account,film,plan,diaryEntry} from './src/web/models';
import {diaryDateKey,indexDiary} from './src/web/diaryDates';
import {diaryPageSize} from './src/web/diaryPage';
import {userProfile} from './src/web/userProfiles';
import {inboxPage} from './src/web/social';
import {catalogPeople} from './src/peopleCatalog';
import catalogue from './src/catalog/titles.json';
import published from './.generated/published-picks.json';
import './src/theme.css';
import './src/web/styles.css';
const params=new URLSearchParams(location.search);
const empty=params.has('empty');
const guest=params.has('guest')||(!location.pathname.startsWith('/app')&&!params.has('member'))||['/app/sign-in','/app/join'].includes(location.pathname);
const long=params.has('long');
const me=account({id:'fictional-alex',externalId:'fictional-alex-uid',username:'fictional_alex',firstName:long?'Alexandra-Catherine':'Alex',completedSetup:true,country:{abbreviation:'GB'},profileBadges:['OG_USER','FRAME:OG_USER']},'fictional-alex-uid');
const people=[{id:'fictional-maya',username:long?'maya_loves_long_films':'maya_cinema',firstName:'Maya',avatar:{},profileBadges:['VERIFIED','FRAME:VERIFIED']},{id:'fictional-robin',username:'robin_film_club',firstName:'Robin',avatar:{},profileBadges:['OG_USER','FRAME:OG_USER']}];
const largeLibrary=params.has('largeLibrary');
const movies=catalogue.titles.filter(f=>f.kind==='movie').slice(0,largeLibrary?72:18).map(f=>film(f));
if(params.has('artwork')){
 const index=movies.findIndex(movie=>movie.id===157336);
 if(index>=0){
   const [feature]=movies.splice(index,1);
   movies.unshift(film({...feature.raw,backdropPath:'/rAiYTfKGqDCRIIqo664sY9XZIvQ.jpg'}));
 }
}
const shows=catalogue.titles.filter(f=>f.kind==='show').map(f=>film(f,'show'));
const titles=[...movies,...shows];
const searchable=[...catalogue.titles.map(item=>film(item,item.kind)),...catalogPeople.map(({person})=>({...person,kind:'person',knownFor:[]}))];
// Only this explicit fictional scenario substitutes catalogue dates.
const futureDate=days=>{const date=new Date();date.setDate(date.getDate()+days);return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');};
const homeTitles=params.has('priority')?titles.map((item,index)=>({...item,releaseDate:index===12?futureDate(7):index===13?futureDate(2):index===14?futureDate(30):'2000-01-01'})):titles;
let fixtureSaved=[...homeTitles],detailReads=0;
const title=(id,kind='movie')=>titles.find(f=>f.id===id&&f.kind===kind)??film({...catalogue.titles.find(f=>f.id===id),id,title:kind==='show'?'The Newsroom':'The Lord of the Rings: The Return of the King',genres:['Drama','Science Fiction']},kind);
const dates=offset=>{const date=new Date();date.setDate(date.getDate()+offset);date.setHours(19,30,0,0);return date.toISOString()};
const diary=movies.slice(0,8).map((movie,index)=>diaryEntry({id:'fictional-watch-'+index,userId:me.id,movie:movie.raw,watchedAt:dates(-index),rating:9-index%3,notes:'A fictional film night with friends, a favourite scene and plenty to talk about afterwards.',watchedAtCinema:index%2===0,reviews:index===0?[{id:'fictional-review',userId:me.id,watchEntryId:'fictional-watch-0',title:'A film worth revisiting',body:'A fictional review with enough detail to check reading and line wrapping.',containsSpoilers:true}]:[]}));
const stackedDiary=[1,2,3,4,9].flatMap((count,index)=>Array.from({length:count},(_,watch)=>({...diary[watch%diary.length],id:'fictional-stack-'+index+'-'+watch,watchedAt:new Date(new Date().getFullYear(),new Date().getMonth(),index+6,19).toISOString()})));
const plans=movies.slice(0,4).map((movie,index)=>plan({id:'fictional-plan-'+index,status:index===3?'cancelled':'active',confirmed:index===0,selectedMovieId:movie.id,films:[movie.raw],people:[{user:me,response:'joined'},...people.map((user,i)=>({user,response:i?'pending':'joined'}))],schedule:{at:dates(index===2?-5:index+1),dateOnly:false},where:{kind:'cinema',venue:long?'The Independent Picturehouse with a long venue name and a separate dinner booking':'Fictional Picturehouse'}}));
const profile=id=>userProfile({...me,...(id==='me'?{}:people[0]),relationship:id==='me'?'self':'friend',detailsVisible:true,activityVisible:true,sharing:true,createdAt:'2025-01-01',bio:'Film nights, thoughtful reviews and finding the next good watch with friends. This account exists only in the local responsive fixture.',stats:{films:124,shows:18,watchlist:titles.length,ratings:117,reviews:12},favouriteMovies:movies.slice(0,6).map(f=>f.raw),favouriteShows:shows.map(f=>f.raw),favouritePeople:catalogPeople.map(({person:p})=>({id:p.id,name:p.name,department:p.department,profileImgUrl:p.portrait})),genres:[{name:'Science Fiction'},{name:'Drama'},{name:'Mystery'}]});
const activities=movies.slice(0,6).map((f,index)=>({id:'fictional-activity-'+index,kind:'watched_movie',person:people[index%people.length],film:f,rating:8,createdAt:dates(-index)}));
const shared={...activities[0],kind:'movie-rating',id:'fictional-shared'};
const community=[shared,{...activities[1],kind:'show-review',film:shows[0],review:{body:'The newsroom finally hears the truth.',spoiler:true}}];
const votes=new Map();
let shareOpinions=false;
const summary=id=>({mine:votes.get(id)??null,counts:{'❤️':2,...(votes.has(id)?{[votes.get(id)]:votes.get(id)==='❤️'?3:1}:{})}});
activities.unshift({...shared,kind:'show_progress',film:shows[0],rating:null,id:'fictional-catch-up',progress:{season:2,episode:4}},
  {...shared,kind:'show_progress',film:shows[0],person:people[1],rating:null,id:'fictional-start',progress:{season:1,episode:1}},shared);
// Home and the first show share fictional progress for this page visit.
const finale=params.has('finale');
const watched=new Set(Array.from({length:finale?9:3},(_,index)=>101+index));
const season=id=>{
 const tracked=id===shows[0]?.id;
 const length=tracked?(finale?10:12):4;
 return (tracked?[1]:[1,2]).map(number=>({
   id:number,number,name:'Season '+number,
   episodes:Array.from({length},(_,i)=>({
     id:number*100+i+1,season:number,number:i+1,name:i?'A very unexpected visitor':'Pilot',
     overview:'An old friend returns with news that will change everything for the team.',
     still:'',date:'2025-01-01',runtime:52,watched:tracked?watched.has(101+i):i===0,
   })),
 }));
};
const setEpisodeProgress=(uid,owner,id,episode,value)=>{
 if(guest||uid!==me.externalId||owner!==me.id||id!==shows[0].id||!season(id)[0].episodes.some(e=>e.id===episode))
   throw Error('Unknown fictional episode');
 if(value)watched.add(episode);else watched.delete(episode);
 window.responsiveFixture.mutations++;
 return {watched:value};
};
const providers=[{id:8,providerName:'Netflix',logoPath:'/t2yyOv40HZeVlLjYsCsPHnWLk4W.jpg'},{id:9,providerName:'Amazon Prime Video',logoPath:'/emthp39XA2YScoYL1p0sdbAH2WA.jpg'}];
const paidProviders=[{id:2,providerName:'Apple TV Store',logoPath:'/qdEGArH3lKfFnAtYXMkSYk5wxuG.png'},{id:10,providerName:'Amazon Video',logoPath:'/jn6TLbtaTZntTRX9UYucHJvpQx1.png'}];
const notices=people.map((sender,index)=>({id:'private-invite:fictional-inbox-'+index,userId:me.id,type:index?'MOVIE_WATCH_REQUEST':'FRIEND_REQUEST',data:index?{simplePlanId:'fictional-plan-0'}:{},title:index?'Your next film night is ready':'Friend request',message:'A fictional update with a longer message to check wrapping, actions and complete user borders.',read:index===1,notificationReceived:dates(-1),senderUser:sender}));
let favouritePeople=[];
const diaryRows=()=>empty?[]:params.has('stacked')?stackedDiary:largeLibrary?movies.map((movie,index)=>({
  ...diary[index%diary.length], id:'fictional-large-'+index, movie, watchedAt:index<44?dates(-Math.floor(index/3)):null,
  review:index===0?diary[0].review:null,
})):diary;
const diaryIndex=query=>indexDiary(diaryRows().map(entry=>({entry,date:diaryDateKey(entry.watchedAt)})),query);
const apiData={
 log:(owner,input,draftId)=>{
   const movie=searchable.find(item=>item.kind==='movie'&&item.id===input.movieId);
   if(guest||owner!==me.id||!movie)throw Error('Unknown fixture watch');
   const id='fictional-'+draftId;
   diary.unshift(diaryEntry({...input,id,userId:me.id,movie:movie.raw}));
   window.responsiveFixture.mutations++;
   return {id};
 },
 terms:()=>({accepted:true}),watchlist:()=>empty?[]:params.has('priority')?fixtureSaved.map(item=>({...item,releaseDate:''})):fixtureSaved,
 watchlistDetails:()=>{if(params.has('dateError')&&detailReads++===0)throw Error('Fictional release metadata unavailable');return empty?[]:fixtureSaved;},
 watchSoon:()=>empty?[]:params.has('priority')?[homeTitles[7],homeTitles[2]]:movies.slice(0,2),
 trendingMovies:()=>params.has('noTrends')?[]:movies.slice(0,12),
 save:(_,item,enabled)=>{fixtureSaved=enabled?[...fixtureSaved.filter(saved=>saved.kind!==item.kind||saved.id!==item.id),item]:fixtureSaved.filter(saved=>saved.kind!==item.kind||saved.id!==item.id);window.responsiveFixture.mutations++;},
 diary:(owner,latest,signal,filters,cursor)=>{
   if(owner!==me.id||guest)throw Error('Unknown fixture diary');
   if(latest)return diaryRows().slice(0,1);
   if(params.has('legacyDiary'))return diaryRows();
   const {months,days}=diaryIndex(filters.query);
   const rows=filters.scope==='list'?[...months.values()].flat():months.get(filters.scope)??days.get(filters.scope)??[];
   const start=Number(cursor??0),end=start+diaryPageSize;
   return {items:rows.slice(start,end).map(row=>row.entry),total:rows.length,undated:months.get('undated')?.length??0,nextCursor:end<rows.length?String(end):null};
 },
 diaryCalendar:(uid,owner,month,query)=>{
   if(guest||uid!==me.externalId||owner!==me.id)throw Error('Unknown fixture diary');
   return new Map([...diaryIndex(query).days].filter(([date])=>date.startsWith(month)).map(([date,rows])=>
     [date,{count:rows.length,posters:rows.slice(0,3).map(row=>row.entry.movie)}]));
 },
 watchedLibrary:(_,__,filters)=>{
   const collection=empty?[]:filters.kind==='show'?shows:movies;
   return {items:collection.map(film=>({film,date:null,rating:null,watchCount:null,reviewed:false})),nextCursor:null,total:collection.length,paged:false};
 },
 continued:()=>{
   const show=shows[0],episodes=season(show.id)[0].episodes,next=episodes.find(e=>!e.watched);
   return next&&watched.size?[{showId:show.id,title:show.title,posterPath:show.posterPath,watched:watched.size,total:episodes.length,
     next:{id:next.id,seasonNumber:next.season,episodeNumber:next.number,airDate:next.date}}]:[];
 },
 setEpisodeProgress,
 markEpisode:(owner,id,episode)=>setEpisodeProgress(me.externalId,owner,id,episode,true),
 communitySharing:()=>shareOpinions,setCommunitySharing:value=>{if(guest)throw Error('Unknown fictional member');shareOpinions=value;return value;},
 aroundFlixie:()=>empty?[]:community,
 activityReactions:targets=>new Map(targets.map(t=>[JSON.stringify([t.ownerId,t.activityType,t.activityId,t.community]),summary(t.activityId)])),
 reactToActivity:(t,emoji)=>{
   if(guest||!(t.community?community:activities).some(i=>i.person.id===t.ownerId&&i.id===t.activityId))throw Error('Unknown fictional post');
   if(emoji)votes.set(t.activityId,emoji);else votes.delete(t.activityId);
   return summary(t.activityId);
 },
 friends:(_,limit=20)=>activities.slice(0,limit),plans:()=>empty||params.has('noPlan')?[]:plans,watchPlan:(_,id)=>plans.find(p=>p.id===id),
 profileFriends:()=>people,friendRequests:()=>[{id:'fictional-request',from:people[1],to:me,status:'PENDING',createdAt:dates(-1)}],searchPeople:()=>people,
 pickerGroups:()=>[{id:'fictional-film-club',name:'The Friday Night Film Club',members:[me,...people]}],
 savedProviders:()=>providers.map(p=>({id:p.id,name:p.providerName})),providerChoices:()=>providers,
 inbox:(_uid,_id,_cursor,_signal,mode)=>{
   const unreadCount=notices.filter(n=>!n.read).length;
   return mode==='count'?{unreadCount}:inboxPage({items:notices,unreadCount,nextCursor:null},me.id);
 },
 setNotificationRead:(_,id,read)=>{const notice=notices.find(n=>n.id===id);if(!notice)throw Error('Unknown fictional notification');notice.read=read;window.responsiveFixture.mutations++;return {id,read};},
 readAllNotifications:()=>{notices.forEach(notice=>notice.read=true);window.responsiveFixture.mutations++;return {success:true};},
 userProfile:(id)=>profile(id),profileSection:()=>({items:movies.slice(0,3).map(f=>({id:'fictional-post-'+f.id,type:'movie_review',film:f,createdAt:dates(-1),rating:8,title:'A thoughtful film night',body:'A fictional review about the story, characters and why it is worth discussing with friends.',containsSpoilers:false})),nextCursor:null}),
 favouriteRanking:(_,__,kind)=> (kind==='show'?shows:movies.slice(0,6)).map((film,index)=>({id:'fictional-favourite-'+index,rank:index+1,film})),
 favouritePeople:()=>{if(params.has('favouriteError'))throw Error('Your favourite people could not be loaded. Please try again.');return favouritePeople;},setPersonFavourite:(_,__,id,enabled)=>{favouritePeople=enabled?[...favouritePeople,{id}]:favouritePeople.filter(p=>p.id!==id);window.responsiveFixture.mutations++;return favouritePeople;},avatars:()=>Array.from({length:9},(_,i)=>({id:i+1,displayName:'Fictional avatar '+(i+1)})),
 title:(id,kind)=>title(id,kind),titleReviewCount:()=>people.length,titleReviews:()=>people.map((person,index)=>({id:'fictional-public-review-'+index,person,title:'An excellent film to discuss',body:'A fictional public review with enough detail to check the layout at narrow widths and larger text.',containsSpoilers:index===1,rating:8,createdAt:dates(-1)})),
 credits:()=>({cast:catalogPeople.map(({person:p},i)=>({id:p.id,name:p.name,portrait:p.portrait,character:'Example character',order:i})),directors:catalogPeople.slice(0,1).map(p=>({id:p.person.id,name:p.person.name}))}),
 titleFriends:(_,kind)=>kind==='show'&&!empty?{friends:activities.slice(0,2).map(({person,progress})=>({person,progress,rating:null,watched:false,recommends:false})),average:null,watchedCount:0,recommendedCount:0,ratedCount:0}:empty?{friends:[],average:null,watchedCount:0,recommendedCount:0,ratedCount:0}:params.has('noRatings')?{friends:people.map(person=>({person,rating:null,watched:true,recommends:false})),average:null,watchedCount:2,recommendedCount:0,ratedCount:0}:{friends:people.map((person,index)=>({person,rating:index?null:9,watched:!!index,recommends:!index})),average:9,watchedCount:1,recommendedCount:1,ratedCount:1},
 images:()=>movies.slice(0,4).map(f=>({id:String(f.id),path:f.posterPath,kind:'poster',width:1000,height:1500})),
 options:(film,country)=>{if(params.has('optionError'))throw Error('Viewing options could not be loaded. Please try again.');const link=provider=>({...provider,watchUrl:'https://www.themoviedb.org/'+(film.kind==='show'?'tv':'movie')+'/'+film.id+'/watch?locale='+country});return empty?{stream:[],rent:[],buy:[]}:{stream:providers.map(link),rent:paidProviders.map(link),buy:paidProviders.map(link)};},cinemaStatus:()=>null,movieRating:()=>8,showRating:()=>({rating:8,recommendation:'recommend'}),
 seasons:id=>season(id),person:id=>catalogPeople.find(p=>p.person.id===id)?.person??catalogPeople[0].person,personCredits:id=>catalogPeople.find(p=>p.person.id===id)?.credits??catalogPeople[0].credits,
 search:()=>titles,searchCatalogue:(term,scope='all',page=1)=>{
   const matches=searchable.filter(item=>(scope==='all'||item.kind===(scope==='tv'?'show':scope))
     &&(item.kind==='person'?item.name:item.title).toLowerCase().includes(term.toLowerCase()));
   return {items:matches.slice((page-1)*20,page*20),page,totalPages:Math.max(1,Math.ceil(matches.length/20))};
 },
 detectedCountry:()=>'GB',discovery:kind=>kind==='show'?shows:movies,cinemaDiscovery:()=>movies.slice(0,4),
 pickForUs:()=>({choices:movies.slice(0,3).map(film=>({film,reasons:['Fits your saved film taste','Available on a service in this fictional fixture'],offers:['Netflix · GB · Subscription']})),message:'',outcome:'complete',incomplete:false}),
};
window.responsiveFixture={missing:[],calls:[],mutations:0};
const api=new Proxy({}, {get:(_,key)=>{
 if(key==='assertIdentity')return uid=>{if(guest||uid!==me.externalId)throw Error('Unknown fixture identity');};
 return async(...args)=>{window.responsiveFixture.calls.push(String(key));if(apiData[key])return apiData[key](...args);window.responsiveFixture.missing.push(String(key));throw Error('Missing local fixture method: '+String(key));};
}});
window.responsiveSession={api,user:guest?null:me,identity:guest?null:{uid:me.externalId},loading:false,error:'',local:false,signIn:async()=>{},join:async()=>{},provider:async()=>{},signOut:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};
// Exercise inter-guide spacing even with a single published post in the local snapshot.
const fixturePicks = params.has('guides') && published.posts.length === 1
  ? [published.posts[0], ...['Four films to watch with friends','A quiet night in','One more twist','Films for a Sunday afternoon'].map((name,i) => {
      const post=published.posts[0];
      const films=movies.slice(i*4,i*4+4).map(item=>({id:String(item.id),title:item.title,posterPath:item.posterPath,mediaId:item.id,mediaKind:'movie'}));
      return {...post,title:name,slug:'fictional-guide-'+i,films,coverFilmIds:films.map(f=>f.id),mediaCount:films.length};
    })] : published.posts;
window.fetch=async(url,options={})=>{
 if(options.method&&!['GET','HEAD'].includes(options.method))throw Error('Account writes are disabled in this local fixture.');
 const {pathname:path,searchParams}=new URL(String(url),location.origin);
 if(path==='/picks'){
   const limit=Number(searchParams.get('limit'))||20;
   return Response.json({items:fixturePicks.slice(0,limit),hasMore:fixturePicks.length>limit,page:1});
 }
 if(path.startsWith('/picks/')){const post=published.posts.find(p=>p.slug===decodeURIComponent(path.slice(7)));return post?Response.json(post):new Response('{}',{status:404});}
 throw Error('Live network fetch is disabled in this local fixture: '+path);
};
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
const assets = resolve(process.env.FLIXIE_FIXTURE_DIST ?? 'dist','assets');
const baseCss=(await readdir(assets)).find(name=>/^index-.*\.css$/.test(name));
await writeFile(resolve(directory,'base.css'),await readFile(resolve(assets,baseCss)));
await writeFile(resolve(directory,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>Flixie local responsive review</title><link rel="stylesheet" href="/__responsive_fixture/base.css"><link rel="stylesheet" href="/__responsive_fixture/fixture.css"><style>body{margin:0;background:var(--fx-bg)}</style></head><body><div id="root"></div><script type="module" src="/__responsive_fixture/fixture.js"></script></body></html>');
if(process.argv.includes('--build-only'))process.exit(0);
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
createServer(async(request,response)=>{try{
 const path=new URL(request.url,'http://127.0.0.1').pathname;
 if(path==='/favicon.ico'){response.writeHead(204);response.end();return;}
 const file=path.startsWith('/__responsive_fixture/')?resolve(directory,path.slice('/__responsive_fixture/'.length)):extname(path)?resolve('public','.'+path):resolve(directory,'index.html');
 if(![directory,resolve('public')].some(base=>file.startsWith(base+sep)))throw Error('Invalid path');
 const body=await readFile(file);response.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Robots-Tag':'noindex'});response.end(body);
}catch{response.writeHead(404);response.end('Not found')}}).listen(4203,'127.0.0.1',()=>console.log('Responsive review fixture: http://127.0.0.1:4203/app — fictional I/O only.'));
