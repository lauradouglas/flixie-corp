// Real connected website UI with fictional accounts and no production I/O.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const directory = resolve('.impeccable/review/plans-preview');
await mkdir(directory, { recursive: true });
const entry = `
import {createRoot} from 'react-dom/client';
import {FlixieApi} from './src/web/api';
import {useState} from 'react';
import {ConnectedApp} from './src/web/WebApp';
import {SessionContext} from './src/web/auth';
import {plan} from './src/web/models';
import './src/theme.css';
import './src/components/site-footer.css';
const params=new URLSearchParams(location.search),scenario=params.get('fixture')??'mixed';
const person=(id,name,badges,response='joined',extra={})=>({user:{id,username:name.toLowerCase(),firstName:name,avatar:{},profileBadges:badges},response,...extra});
const alex=person('fictional-alex','Alex',['OG_USER','FRAME:OG_USER']),maya=person('fictional-maya','Maya',['VERIFIED','FRAME:VERIFIED']);
const now=new Date();const day=offset=>{const at=new Date(now);at.setDate(at.getDate()+offset);at.setHours(19,30,0,0);return at.toISOString()};
const movie=(id,title,poster,year)=>({id,title,posterPath:location.origin+poster,releaseDate:year+'-01-01',runtime:117});
const films=[movie(329865,'Arrival','/picks/posters/arrival.jpg',2016),movie(965150,'Aftersun','/picks/posters/aftersun.jpg',2022),movie(77,'Memento','/picks/posters/memento.jpg',2016)];
const make=(id,index,extra={})=>plan({id,status:'active',confirmed:true,selectedMovieId:films[index].id,films:[films[index]],people:[alex,maya],schedule:{at:day(index+1),dateOnly:false},where:{kind:'cinema',venue:'Fictional Picturehouse'},...extra});
let plans=[make('fictional-next-alien',0),make('fictional-arrival',1,{confirmed:false,schedule:null,where:{kind:'home',hostId:'fictional-maya'}}),make('fictional-choosing',2,{confirmed:false,selectedMovieId:null,films:films.slice(0,2),schedule:null,where:{kind:'undecided'},people:[alex,{...maya,response:'pending'}]}),make('fictional-past',1,{people:[{...alex,logged:true},maya],schedule:{at:day(-10)}}),make('fictional-cancelled',0,{status:'cancelled',schedule:null})];
if(scenario==='only-cancelled')plans=plans.filter(p=>p.status==='cancelled');
if(scenario==='empty')plans=[];
if(scenario==='long')plans=plans.map(p=>({...p,location:'The independent cinema with a very long venue name, followed by dinner on the other side of town',films:p.films.map(f=>({...f,title:'The Assassination of Jesse James by the Coward Robert Ford'})),people:[...p.people,person('fictional-robin','Robin',['OG_USER']).user]}));
let reads=0;window.plansFixture={get reads(){return reads}};
const localFetch=window.fetch.bind(window);
window.fetch=async()=>{throw Error('Production network I/O is disabled in this fictional fixture.')};
const api={terms:async()=>({accepted:true}),watchlist:async()=>[],inbox:async()=>({items:[],unreadCount:0,nextCursor:null}),plans:async()=>{reads++;if(scenario==='loading')await new Promise(()=>{});if(scenario==='error')throw Error('Plans could not be loaded. Please try again.');return structuredClone(plans)},watchPlan:async(_,id)=>plans.find(p=>p.id===id),profileFriends:async()=>[],pickerGroups:async()=>[],savedProviders:async()=>[],detectedCountry:async()=>'GB'};
if (scenario==='reply') {
  const fixtureToken='7ea11114-2026-4000-a000-000000000099.'+'x'.repeat(43);
  api.previewPlanInvite=async token=>{
    if(token!==fixtureToken)throw Error('Invitation unavailable');
    return {inviter:'Maya',revision:1,date:day(2),dateOnly:false,place:'Cinema',confirmed:false,selectedMovieId:null,films:plans.slice(0,2).map(p=>p.films[0])};
  };
  api.respondToPlanInvite=async (uid,reply)=>{
    if(uid!=='fictional-alex-uid'||reply.expectedActor!=='fictional-alex'||reply.token!==fixtureToken)throw Error('Account mismatch');
    window.plansFixture.reply={response:reply.response,votes:reply.movieIds};
    return plans[0].id;
  };
}
const user={...alex.user,externalId:'fictional-alex-uid',country:'GB',completedSetup:true};
const session={user,identity:{uid:user.externalId},api,loading:false,error:'',local:false,signOut:async()=>{},signIn:async()=>{},join:async()=>{},provider:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};
function LocalJourney(){
  const fixture=window.planTestAccount;
  const [signedIn,setSignedIn]=useState(!!sessionStorage.getItem('fixtureSignedIn'));
  const actor=signedIn?fixture:null;
  const auth=actor?{uid:actor.externalId,token:async()=>'local-fixture'}:null;
  const client=new FlixieApi('/__plan_api',()=>auth,(url,init)=>localFetch(url,init));
  const signIn=async()=>{sessionStorage.setItem('fixtureSignedIn','1');setSignedIn(true);};
  const data={...session,user:actor,identity:auth,signIn,join:signIn,provider:signIn,api:Object.assign(client,{
    terms:api.terms,watchlist:api.watchlist,inbox:api.inbox,pickerGroups:api.pickerGroups,
    profileFriends:async()=>window.planTestFriends??[],search:async(query)=>(window.planTestFilms??[]).filter(item=>item.title.toLowerCase().includes(query.toLowerCase())),
    title:async(id)=>{const item=window.planTestFilms?.find(f=>f.id===id); if(!item)throw Error('Film unavailable'); return {...item,raw:item,genres:[],overview:item.overview??''}}
  })};
  return <SessionContext.Provider value={data}><div className="flixie-web"><ConnectedApp/></div></SessionContext.Provider>;
}
createRoot(document.getElementById('root')).render(window.planTestAccount?<LocalJourney/>:<SessionContext.Provider value={session}><div className="flixie-web"><ConnectedApp/></div></SessionContext.Provider>);
`;
await build({ stdin: { contents: entry, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, external: ['/web/*'], format: 'esm', platform: 'browser', outfile: resolve(directory, 'fixture.js'), jsx: 'automatic', define: { 'import.meta.env': '{}' }, plugins: [{ name: 'fictional-boundaries', setup(plugin) {
  plugin.onResolve({filter: /(^|\/)auth$/}, args => args.path.includes('Signup') ? undefined : ({path:'session',namespace:'fixture'}));
  plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'js',resolveDir:process.cwd(),contents:`import {createContext,useContext} from 'react';export const SessionContext=createContext(null);export const useSession=()=>useContext(SessionContext);export const AuthProvider=({children})=>children;export const authMessage=error=>error.message;`}));
  plugin.onResolve({filter:/^posthog-js$/},()=>({path:'analytics',namespace:'no-analytics'}));
  plugin.onLoad({filter:/.*/,namespace:'no-analytics'},()=>({loader:'js',contents:`export default {init(){},opt_in_capturing(){},opt_out_capturing(){},capture(){}};`}));
} }] });
await writeFile(resolve(directory, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>Flixie fictional Watch Plans review</title><link rel="stylesheet" href="/__plans_fixture/fixture.css"></head><body style="margin:0"><div id="root"></div><script type="module" src="/__plans_fixture/fixture.js"></script></body></html>');
if (process.argv.includes('--build-only')) process.exit(0);
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
createServer(async (request, response) => {
  try {
    const path = new URL(request.url, 'http://127.0.0.1').pathname;
    const file = path.startsWith('/__plans_fixture/') ? resolve(directory, path.slice('/__plans_fixture/'.length)) : path.startsWith('/web/') || path.startsWith('/picks/posters/') ? resolve('public', '.' + path) : resolve(directory, 'index.html');
    if (![directory, resolve('public')].some(base => file.startsWith(base + sep))) throw Error('Invalid path');
    response.writeHead(200, {'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Robots-Tag':'noindex'});response.end(await readFile(file));
  } catch { response.writeHead(404);response.end('Not found'); }
}).listen(4202, '127.0.0.1', () => console.log('Fictional Watch Plans preview: http://127.0.0.1:4202/app/plans — no production I/O.'));
