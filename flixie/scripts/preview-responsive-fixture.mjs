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
const diary=movies.slice(0,8).map((movie,index)=>diaryEntry({id:'fictional-watch-'+index,userId:me.id,movie:movie.raw,watchedAt:dates(-index),watchPlanConfirmations:params.has('profile')&&index===0?[{request:{requesterId:me.id,recipient:people[0]}}]:[],rating:9-index%3,notes:'A fictional film night with friends, a favourite scene and plenty to talk about afterwards.',watchedAtCinema:index%2===0,reviews:index===0?[{id:'fictional-review',userId:me.id,watchEntryId:'fictional-watch-0',title:'A film worth revisiting',body:'A fictional review with enough detail to check reading and line wrapping.',containsSpoilers:true}]:[]}));
const stackedDiary=[1,2,3,4,9].flatMap((count,index)=>Array.from({length:count},(_,watch)=>({...diary[watch%diary.length],id:'fictional-stack-'+index+'-'+watch,watchedAt:new Date(new Date().getFullYear(),new Date().getMonth(),index+6,19).toISOString()})));
const plans=movies.slice(0,4).map((movie,index)=>plan({id:'fictional-plan-'+index,status:index===3?'cancelled':'active',confirmed:index===0,selectedMovieId:movie.id,films:[movie.raw],people:[{user:me,response:'joined'},...people.map((user,i)=>({user,response:i?'pending':'joined'}))],schedule:{at:dates(index===2?-5:index+1),dateOnly:false},where:{kind:'cinema',venue:long?'The Independent Picturehouse with a long venue name and a separate dinner booking':'Fictional Picturehouse'}}));
// Local relationship scenarios for /app/profiles/fictional-maya?profile=public|friend|close
const relationship=params.get('profile');
const favouriteFilms=movies.slice(0,relationship?10:6);
const profile=id=>userProfile({...me,...(id==='me'?{}:people[0]),relationship:id==='me'?'self':relationship==='public'?'public':'friend',detailsVisible:true,publicDetails:true,activityVisible:relationship!=='public',sharing:true,createdAt:'2025-01-01',bio:'Film nights, thoughtful reviews and finding the next good watch with friends. This account exists only in the local responsive fixture.',stats:{films:124,shows:18,watchlist:titles.length,ratings:117,reviews:12},favouriteMovies:favouriteFilms.map(f=>f.raw),favouriteShows:shows.map(f=>f.raw),favouritePeople:catalogPeople.map(({person:p})=>({id:p.id,name:p.name,department:p.department,profileImgUrl:p.portrait})),genres:[{name:'Science Fiction'},{name:'Drama'},{name:'Mystery'}]});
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
 if(value)demoWatched.add(episode);else demoWatched.delete(episode);
 window.responsiveFixture.mutations++;
 return {watched:value};
};
const providers=[{id:8,providerName:'Netflix',logoPath:'/t2yyOv40HZeVlLjYsCsPHnWLk4W.jpg'},{id:9,providerName:'Amazon Prime Video',logoPath:'/emthp39XA2YScoYL1p0sdbAH2WA.jpg'}];
const paidProviders=[{id:2,providerName:'Apple TV Store',logoPath:'/qdEGArH3lKfFnAtYXMkSYk5wxuG.png'},{id:10,providerName:'Amazon Video',logoPath:'/jn6TLbtaTZntTRX9UYucHJvpQx1.png'}];
const notices=people.map((sender,index)=>({id:'private-invite:fictional-inbox-'+index,userId:me.id,type:index?'MOVIE_WATCH_REQUEST':'FRIEND_REQUEST',data:index?{simplePlanId:'fictional-plan-0'}:{},title:index?'Your next film night is ready':'Friend request',message:'A fictional update with a longer message to check wrapping, actions and complete user borders.',read:index===1,notificationReceived:dates(-1),senderUser:sender}));
let favouritePeople=[];
let watchedEpisodes=3;
const desktopDemo=params.has('desktopDemo');
const phoneDemo=params.has('phoneDemo')||desktopDemo;
if(phoneDemo) {
  if(desktopDemo)movies.forEach((movie,index)=>{movie.score=8.5-index/10;movie.scoreSource='TMDB'});
  fixtureSaved=(desktopDemo?[...movies.slice(0,9),...shows.slice(0,3)]:homeTitles.slice(0,9)).map((item,index)=>({...item,score:8.5-index/10,scoreSource:'TMDB'}));
}
let sampleSoon=movies.slice(0,desktopDemo?8:4);
const sharedTitle=item=>({title:{...item,type:item.kind},category:'agreed'});
const samplePair={friendId:people[0].id,sharing:true,matches:true,
  pending:[{...sharedTitle(movies[2]),id:'fictional-suggestion',mine:false,note:'Save this one together?'}],
  items:[sharedTitle(movies[0]),{...sharedTitle(movies[1]),category:'both'}],together:[]};
const sampleReactions={};
// Mutations stay in this tab. A reload restores all fictional lists and milestones.
let nextListId=1;
const localLists=empty?[]:[
 {id:'weekend',name:'Weekend films',ownerId:me.id,visibility:'PRIVATE',scope:'PERSONAL',films:movies.slice(0,4)},
 {id:'together',name:'Shared favourites',ownerId:people[0].id,visibility:'FRIENDS',scope:'FRIENDS',films:movies.slice(4,6),participants:[me]},
 {id:'public',name:'Sci-fi picks',ownerId:me.id,visibility:'PUBLIC',scope:'PERSONAL',films:movies.slice(6,10)},
];
const libraryPath='/users/'+me.id+'/lists';
const fixtureList=(path,method,body)=>{
 const [id,part,target]=path.slice(libraryPath.length+1).split('/');
 if(id==='containing')return {listIds:localLists.filter(l=>l.films.some(f=>f.kind===part&&f.id===Number(target))).map(l=>l.id)};
 const row=localLists.find(r=>r.id===id);
 if(part==='members'&&!target)return {id,ownerId:row.ownerId,canEdit:true,members:row.scope==='GROUP'?row.participants:[row.isOwner||row.ownerId===me.id?me:people[0],...row.participants]};
 window.responsiveFixture.mutations++;
 if(!id&&method==='POST'){
   const created={...body,id:'fictional-list-'+nextListId++,userId:me.id,ownerId:me.id,films:[],participants:body.scope==='GROUP'?[me,...people]:people.filter(p=>body.collaboratorIds?.includes(p.id))};
   created.films=titles.filter(f=>(f.kind==='movie'?body.movieIds:body.showIds)?.includes(f.id));
   created.items=created.films.map(f=>({[f.kind+'Id']:f.id}));
   localLists.unshift(created);return created;
 }
 if(!row)throw Error('Unknown fictional list');
 if(method==='DELETE'&&(part==='members'||!part)){localLists.splice(localLists.indexOf(row),1);return null}
 if(method==='PATCH'){
   Object.assign(row,body,{userId:me.id,participants:body.scope==='GROUP'?[me,...people]:people.filter(p=>body.collaboratorIds?.includes(p.id))});return row;
 }
 if(part==='items'){
   const added=titles.filter(f=>(f.kind==='movie'?body.movieIds:body.showIds).includes(f.id));
   row.films.push(...added);
   return {items:added.map(f=>({listId:id,[f.kind+'Id']:f.id}))};
 }
 if(method==='DELETE'){
   row.films=row.films.filter(f=>!(String(f.id)===target&&part===f.kind+'s'));return {removed:true};
 }
 throw Error('Unknown fictional mutation');
};
const demoSettings={communitySharing:true,communityProfileGenres:false,communityProfileDetails:true,communityReactionNotifications:true,communityReplyNotifications:true};
const demoWatched=new Set([101,201]),demoRatings={},demoReflections=[],demoAlerts={enabled:false};
const demoCollection={id:'fictional-space',title:'Beyond Earth',name:'The space collection',description:'A journey to the stars and back.',items:movies.slice(0,8).map(f=>({movie:f.raw})),challengeStartsAt:dates(-6),challengeEndsAt:dates(14)};
const seriesFilms=catalogue.titles.filter(item=>item.kind==='movie'&&[671,672,673,674,675,767,12444,12445].includes(item.id))
  .map(item=>film(item)).sort((a,b)=>a.releaseDate.localeCompare(b.releaseDate));
const series={id:1241,name:'Harry Potter Collection',overview:'Harry and his friends uncover the secrets of Hogwarts and face Lord Voldemort across eight films based on the novels by J.K. Rowling.'};
const demoProgress={joined:false,watched:2,required:5,items:movies.slice(0,8).map((m,i)=>({movieId:m.id,watched:i<2}))};
if(params.has('tools')){
 diary.push({...diary[0],id:'fictional-watch-prior',watchedAt:dates(-90),notes:'My first visit to the cinema.'});
 notices.unshift(...[
 ['LIST_SHARED','A shared list',{listId:'together'}],
 ['AVAILABILITY_ALERT','Streaming now',{mediaId:'157336',mediaType:'movie'}],
 ['EPISODE_MESSAGE','New episode message',{episodeThreadId:'test-thread'}],
 ['GROUP_INVITE','An invite from the Friday film club',{requestId:'invite-1'}],
 ['AVAILABILITY_ALERT','Now on your services',{event:'WATCHLIST_MOVIE_DIGEST',availabilityDate:'2026-12-29'}]
 ].map(([type,title,data],index)=>({id:'notice-'+index,userId:me.id,type,title,message:'A fictional update',data,read:false,createdAt:dates(-1)})));
}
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

 openEpisode:()=>[{text:'That was quite a finale',mine:false}],
 saveProviders:(_,__,ids)=>providers.filter(p=>ids.includes(p.id)),



 trailers:()=>[],
 assertIdentity:uid=>{if(uid!==me.externalId)throw Error('This fictional session has changed.')},
 request:(path,{body,method}={})=>{
   if(path==='/community/settings')return Object.assign(demoSettings,body);
   if(path==='/availability-alerts')return Object.assign(demoAlerts,body);
   if(path.startsWith('/availability-alerts/movies'))return {date:'2026-12-29',movieIds:[movies[0].id]};
   if(path==='/utils/genres')return ['Comedy','Drama','Horror','Animation','Romance','Science Fiction'].map((name,i)=>({id:i+1,name}));
   if(path.endsWith('/genres/favorites'))return body.genreIds;
   if(path==='/safety/blocks')return [];
   if(path==='/safety/reports'||path==='/requests/update')return {success:true};
   if(path.endsWith('/react'))return {reactions:body.reactionType?{[body.reactionType]:1}:{},myReaction:body.reactionType};
   if(path.includes('/episode-messages/'))return {watched:true};
   if(path.startsWith('/users/me/library-import/')){
    const convert=row=>path.includes('resolve')?{match:row.title==='Missing'?null:{...row,id:348}}:{rating:row.rating?'added':null,watchlist:row.watchlist?'added':null};
    return body.rows?{results:body.rows.map(convert)}:convert(body);
   }
   if(path==='/recommendations/from-highly-rated')return [];
   if(path.startsWith('/users/'+me.id+'/recommendations?'))return empty?[]:movies.slice(2,9).map(f=>({
     id:f.id,name:f.title,mediaType:f.kind,poster:f.posterPath,releaseDate:f.releaseDate,
     reasons:['Based on your favourite films']
   }));
   if(path.endsWith('/taste-swipes'))return {items:movies.slice(0,5).map(f=>({...f.raw,movieId:f.id,year:f.releaseDate.slice(0,4)}))};
   if(path.includes('/taste-swipes/')||path.endsWith('/not-interested'))return {revision:'fixture-revision'};
   if(path.endsWith('/friend-recommendations'))return {items:(body.movieIds||body.showIds).map((id,i)=>({[body.movieIds?'movieId':'showId']:id,friends:[{watched:i%2===0,recommends:i===0}]}))};
   if(path==='/users/me/close-friends/recommendations')return {items:[{id:'example',sender:people[0],type:'movie',title:movies[0],status:'accepted'}]};
   if(path.endsWith('/reminder')){
     const seasonNumber=Number(path.split('/')[4]);
     return {showId:Number(path.split('/')[2]),seasonNumber,eligible:!demoRatings[seasonNumber],showTitle:'Severance'};
   }
   if(path.includes('/season-ratings')){
     if(method==='PUT'||method==='DELETE'){const seasonNumber=Number(path.split('/').at(-1));demoRatings[seasonNumber]=body?.rating;return {seasonNumber,rating:body?.rating}}
     return {showId:Number(path.split('/')[2]),seasons:[1,2].map(n=>({seasonNumber:n,canRate:true,userRating:demoRatings[n]??null,community:{average:8.4}}))};
   }
   if(path.endsWith('/episodes/progress')){
     const episodeIds=body.episodes.map(r=>r.id);
     for(const id of episodeIds)body.action==='undo'?demoWatched.delete(id):demoWatched.add(id);
     return {revision:dates(0),episodeIds}
   }
   if(path.endsWith('/reflections'))return {items:demoReflections};
   if(path.endsWith('/reflection')){const result={...body,watchEntryId:path.split('/').at(-2)};demoReflections.unshift(result);return result}
   if(path.includes('/movie/watches/')&&method==='DELETE'){const index=diary.findIndex(e=>e.id===path.split('/').at(-1));if(index>=0)diary.splice(index,1);return null}
   if(path.startsWith('/curated-lists?'))return {items:[demoCollection]};
   if(path.startsWith('/curated-lists/'))return demoCollection;
   if(path.startsWith('/search/collection?')){
     const query=new URLSearchParams(path.split('?')[1]).get('value')?.toLowerCase();
     return {results:query&&series.name.toLowerCase().includes(query)?[{...series,posterPath:seriesFilms[0]?.posterPath}]:[]};
   }
   if(path==='/movies/collections/1241')return {...series,films:seriesFilms.map((f,i)=>({
     id:f.id,title:f.title,releaseDate:f.releaseDate,posterPath:f.posterPath,
     watched:f.id!==767,rating:f.id===767?null:7+i%3,onWatchlist:fixtureSaved.some(item=>item.kind==='movie'&&item.id===f.id)
   }))};
   if(path.startsWith('/movies/collections/'))return {...demoCollection,backdropPath:movies[0].raw.backdropPath,films:movies.slice(0,4).map(f=>f.raw)};
   if(path.startsWith('/users/me/flixie-lists/')){if(path.endsWith('/join'))demoProgress.joined=true;return demoProgress}

   if(path===libraryPath||path.startsWith(libraryPath+'/'))return fixtureList(path,method,body);
   if(path==='/groups/user/'+me.id)return [{id:'fictional-club',name:'Friday film club',members:[me,...people].map(user=>({inviteStatus:'ACCEPTED',user}))}];
   if(path==='/users/'+me.id+'/milestones')return {visibility:'owner',items:empty?[]:[
    {id:'films',family:'films',group:'Watching',title:'50 films',description:'Watch 50 different films.',target:50,progress:50,earned:true,earnedAt:dates(-3)},
    {id:'films2',family:'films',group:'Watching',title:'100 films',description:'Watch 100 different films.',target:100,progress:67},
    {id:'friends',family:'plans',group:'Together',title:'Film mates',description:'Watch films with friends.',target:5,progress:3}]};
   if(path==='/users/'+me.id+'/movies/watched')return empty?[]:movies.map((f,i)=>({movie:f.raw,userId:me.id,watchedAt:dates(-i*34)}));
   if(path==='/users/'+me.id+'/movies/ratings')return empty?[]:movies.slice(0,8).map((f,i)=>({movie:f.raw,userId:me.id,createdAt:dates(-i),rating:10-i%4}));
   if(path.startsWith('/users/'+me.id+'/movie/wrapped/')){
     const year=Number(path.split('/').at(-1)),thisYear=new Date().getUTCFullYear()===year;
     const bars=empty?Array(12).fill(0):[4,6,2,7,2,10,3,8,5,6,4,thisYear?8:5], total=bars.reduce((a,b)=>a+b,0);
     return {year,totalMoviesWatched:empty?0:total-6,totalWatchCount:total,totalEstimatedWatchHours:total*1.8,
     monthlyWatchCounts:bars.map((watchCount,i)=>({month:i+1,watchCount})),
     highestRatedMovies:empty?[]:movies.slice(0,4).map((f,i)=>({...f.raw,movieId:f.id,rating:i===0?10:9})),
     mostRewatchedMovies:empty?[]:[{...movies[3].raw,movieId:movies[3].id,watchCount:3}],
     topDirectors:empty?[]:[{name:'Christopher Nolan',id:525,watchCount:4}],
     topGenres:empty?[]:[{name:'Drama',watchCount:12},{name:'Sci-Fi',watchCount:9}],
     insights:empty?{}:{firstWatches:total-6,rewatches:6,episodes:51,shows:6,monthMovies:8,monthEpisodes:12,confirmedPlans:9,
     decades:[{name:'1990s',count:12}],languages:[{name:'en',count:22}],distribution:[0,0,0,0,0,0,2,2,2,2],highestRatedGenres:[{name:'Drama',count:4,average:9}]}};
   }
   if(path.startsWith('/friends/activity-reactions/')){
     if(!body)return sampleReactions;
     const key=body.activityType.replaceAll('_','-')+':'+body.activityId;
     return sampleReactions[key]={mine:body.reaction,counts:body.reaction?{[body.reaction]:1}:{}};
   }
   const pairs='/users/me/close-friends/saved-for-us';
   if(path===pairs)return {friends:[{user:people[0],incoming:samplePair.pending.length,outgoing:0}]};
   const base=pairs+'/'+people[0].id;
   if(path===base)return samplePair;
   if(path===base+'/sharing'){samplePair.sharing=samplePair.matches=body.enabled;return body}
   if(path===base+'/requests'){
     samplePair.pending.push({...sharedTitle(title(body.titleId,body.type)),mine:true,...body});return {id:body.id};
   }
   if(path.startsWith(base+'/requests/')){
     const id=path.split('/').at(-1), index=samplePair.pending.findIndex(r=>r.id===id);
     if(index<0)throw Error('Request no longer available.');
     const [entry]=samplePair.pending.splice(index,1);
     if(body.decision==='accept')samplePair.items.push(entry);
     return {id,status:body.decision==='accept'?'accepted':body.decision==='cancel'?'cancelled':'declined'};
   }
   throw Error('Unknown fictional request');
 },
 priority:(id,enabled)=>{sampleSoon=sampleSoon.filter(item=>item.id!==id);if(enabled)sampleSoon.push(title(id))},
 terms:()=>({accepted:true}),watchlist:()=>empty?[]:params.has('priority')?fixtureSaved.map(item=>({...item,releaseDate:''})):fixtureSaved,
 watchlistDetails:()=>{if(params.has('dateError')&&detailReads++===0)throw Error('Fictional release metadata unavailable');return empty?[]:fixtureSaved;},
 watchSoon:()=>empty?[]:phoneDemo?sampleSoon:params.has('priority')?[homeTitles[7],homeTitles[2]]:movies.slice(0,2),
 trendingMovies:()=>params.has('noTrends')?[]:movies.slice(0,12),
 save:(_,item,enabled)=>{fixtureSaved=enabled?[...fixtureSaved.filter(saved=>saved.kind!==item.kind||saved.id!==item.id),item]:fixtureSaved.filter(saved=>saved.kind!==item.kind||saved.id!==item.id);window.responsiveFixture.mutations++;},
 diary:(owner,latest,signal,filters,cursor)=>{
   if(owner!==me.id||guest)throw Error('Unknown fixture diary');
   if(latest)return diaryRows().slice(0,1);
   if(!filters||params.has('legacyDiary'))return diaryRows();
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
 diaryEpisodes:()=>relationship&&!empty&&shows.length?[{id:'episode:fictional',movie:shows[0],episode:'S1 E1',rating:8,watchedAt:dates(-2),notes:'',review:null}]:[],
 editMemory:(_,owner,id,patch)=>{
   const entry=[...diary,...stackedDiary].find(row=>row.id===id);
   if(!entry||owner!==me.id)throw Error('Unknown fictional diary watch');
   Object.assign(entry,patch);
   window.responsiveFixture.mutations++;
   return entry;
 },
 profileLists:(owner,role)=>localLists.filter(r=>role==='self'||(r.visibility==='PUBLIC'&&r.ownerId===me.id)).map(r=>({...r,canEdit:role==='self',isOwner:role==='self'&&r.ownerId===me.id,participants:r.participants||[],updatedAt:'',groupName:r.groupId?'Friday film club':'',count:r.films.length,posters:[]})),
 profileListItems:(owner,role,id)=>localLists.find(r=>r.id===id).films.map((f,i)=>({...f,addedBy:i%2?me:people[0],addedAt:dates(-i)})),
 profileOverlap:()=>({favourites:movies.slice(0,3),ratings:[{film:movies[0],mine:8,theirs:9}],watchlist:relationship==='close'?[]:movies.slice(2,6)}),
 following:(_,id,value)=>value??false,
 closeMembership:()=>({mine:relationship==='close',mutual:relationship==='close',canSend:relationship==='close'}),
 pairCollection:()=>({sharing:true,matches:true,agreed:movies.slice(0,5),both:movies.slice(5,7),together:[],pending:[]}),
 privateItems:()=>[],
 userProfile:(id)=>profile(id),profileSection:()=>({items:movies.slice(0,3).map(f=>({id:'fictional-post-'+f.id,type:'movie_review',film:f,createdAt:dates(-1),rating:8,title:'A thoughtful film night',body:'A fictional review about the story, characters and why it is worth discussing with friends.',containsSpoilers:false})),nextCursor:null}),
 favouriteRanking:(_,__,kind)=> (kind==='show'?shows:favouriteFilms).map((film,index)=>({id:'fictional-favourite-'+index,rank:index+1,film})),
 favouritePeople:()=>{if(params.has('favouriteError'))throw Error('Your favourite people could not be loaded. Please try again.');return favouritePeople;},setPersonFavourite:(_,__,id,enabled)=>{favouritePeople=enabled?[...favouritePeople,{id}]:favouritePeople.filter(p=>p.id!==id);window.responsiveFixture.mutations++;return favouritePeople;},avatars:()=>Array.from({length:9},(_,i)=>({id:i+1,displayName:'Fictional avatar '+(i+1)})),
 title:(id,kind)=>{const f=title(id,kind);return params.has('tools')&&kind==='movie'?{...f,raw:{...f.raw,collection:{id:8,name:'Space collection'}}}:f},titleReviewCount:()=>people.length,titleReviews:()=>people.map((person,index)=>({id:'fictional-public-review-'+index,person,title:'An excellent film to discuss',body:'A fictional public review with enough detail to check the layout at narrow widths and larger text.',containsSpoilers:index===1,rating:8,createdAt:dates(-1)})),
 credits:()=>({cast:catalogPeople.map(({person:p},i)=>({id:p.id,name:p.name,portrait:p.portrait,character:'Example character',order:i})),directors:catalogPeople.slice(0,1).map(p=>({id:p.person.id,name:p.person.name}))}),
 titleFriends:id=>empty?{friends:[],average:null,watchedCount:0,recommendedCount:0,ratedCount:0}:params.has('noRatings')?{friends:people.map(person=>({person,rating:null,watched:true,recommends:false})),average:null,watchedCount:2,recommendedCount:0,ratedCount:0}:{friends:people.map((person,index)=>({person,rating:index?null:9,watched:!!index,recommends:!index,
   onWatchlist:params.has('spotlight')&&id===movies[0].id,favourite:params.has('spotlight')&&id===movies[1].id&&!index})),average:9,watchedCount:1,recommendedCount:1,ratedCount:1},
 images:()=>movies.slice(0,4).map(f=>({id:String(f.id),path:f.posterPath,kind:'poster',width:1000,height:1500})),
 options:(film,country)=>{if(params.has('optionError'))throw Error('Viewing options could not be loaded. Please try again.');const link=provider=>({...provider,watchUrl:'https://www.themoviedb.org/'+(film.kind==='show'?'tv':'movie')+'/'+film.id+'/watch?locale='+country});return empty?{stream:[],rent:[],buy:[]}:{stream:providers.map(link),rent:paidProviders.map(link),buy:paidProviders.map(link)};},cinemaStatus:()=>null,movieRating:()=>8,showRating:()=>({rating:8,recommendation:'recommend'}),
 seasons:id=>season(id).map(s=>({...s,episodes:s.episodes.map(e=>({...e,watched:demoWatched.has(e.id)}))})),person:id=>catalogPeople.find(p=>p.person.id===id)?.person??catalogPeople[0].person,personCredits:id=>catalogPeople.find(p=>p.person.id===id)?.credits??catalogPeople[0].credits,
 search:()=>titles,searchCatalogue:(term,scope)=>{
   const people=catalogPeople.map(({person:p})=>({...p,kind:'person',knownFor:[]}));
   const items=[...titles,...seriesFilms,...people].filter(item=>(scope==='all'||scope===(item.kind==='show'?'tv':item.kind))&&
     (item.kind==='person'?item.name:item.title).toLowerCase().replaceAll('-',' ').includes(term.toLowerCase().replaceAll('-',' ')));
   return {items,page:1,totalPages:1};
 },
 detectedCountry:()=>'GB',discovery:kind=>kind==='show'?shows:movies,cinemaDiscovery:()=>desktopDemo?movies.slice(0,10):phoneDemo?fixtureSaved.slice(0,5):movies.slice(0,4),
 pickForUs:()=>({choices:movies.slice(0,3).map(film=>({film,reasons:['Fits your saved film taste','Available on a service in this fictional fixture'],offers:['Netflix · GB · Subscription']})),message:'',outcome:'complete',incomplete:false}),
};
window.responsiveFixture={missing:[],calls:[],mutations:0};
const api=new Proxy({}, {get:(_,key)=>async(...args)=>{window.responsiveFixture.calls.push(String(key));if(apiData[key])return apiData[key](...args);window.responsiveFixture.missing.push(String(key));throw Error('Missing local fixture method: '+String(key));}});
window.responsiveSession={offerImport:params.has('joined'),dismissImport:()=>{window.responsiveSession.offerImport=false},api,user:guest?null:me,identity:guest?null:{uid:me.externalId},loading:false,error:'',local:false,signIn:async()=>{},join:async()=>{},provider:async()=>{},signOut:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};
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
 plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'js',resolveDir:process.cwd(),contents:`import React,{createContext,useContext} from 'react';export const SessionContext=createContext(null);export const useSession=()=>useContext(SessionContext)??window.responsiveSession;export const AuthProvider=({children})=>React.createElement(SessionContext.Provider,{value:window.responsiveSession},children);export const authMessage=error=>error.message;`}));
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
