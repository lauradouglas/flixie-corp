// Real episode UI with fictional, local-only catalogue/progress I/O.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const directory = resolve('.impeccable/review/show-episodes/preview');
await mkdir(directory, { recursive: true });
const entry = `
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import ShowSeasons from './src/web/ShowEpisodesSection';
import {SessionContext} from './src/web/auth';
import {Wordmark} from './src/web/components';
import './src/theme.css';
import './src/web/styles.css';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const long = new URLSearchParams(location.search).has('long');
const finale = new URLSearchParams(location.search).has('finale');
const names = ['The return','An unexpected visitor','The journey home','A new beginning','The discovery','One last chance'];
const data = Array.from({length: finale ? 1 : long ? 23 : 2}, (_,i) => {
  const season = i + 1;
  return {id:season, number:season, name:'Season '+season, supportsCatchUp:true,
    episodes:Array.from({length:finale ? 10 : long ? 22 : 6},(_,index)=>({
      id:season*100+index+1,season,number:index+1,name:names[index%names.length],
      overview:['The crew reunites after an unexpected journey.','An old friend arrives with a difficult decision.','The crew begins a journey with an unexpected destination.'][index%3],
      date:'2025-01-'+String(index+1).padStart(2,'0'),runtime:45+index,
      still:location.origin+'/__episode_fixture/still.jpg',watched:season===1&&index<(finale ? 9 : 2),
    }))};
});
let reads=0,writes=0,failNext=false;
window.episodeFixture={get reads(){return reads},get writes(){return writes},failNextSave(){failNext=true}};
window.fetch=async()=>{throw Error('Network I/O is disabled in this fictional fixture.')};
async function save(ids, watched, undo) {
  writes++;
  await pause(700);
  if(failNext){failNext=false;throw Error('This fictional save failed. Please try again.')}
  const revision = new Date().toISOString(), episodeIds = [];
  for (const episode of data.flatMap(s=>s.episodes)) {
    if (!ids.includes(episode.id) || (undo && episode.revision !== undo)) continue;
    Object.assign(episode, {watched, revision});
    episodeIds.push(episode.id);
  }
  return {episodeIds,revision};
}
const api={
  seasons:async()=>{reads++;if(reads>1)await pause(1800);return structuredClone(data)},
  setEpisodeProgress:async(uid,owner,show,id,watched)=>save([id], watched),
  changeSeasonProgress:async(uid,owner,show,change)=>save(change.episodes.map(e=>e.id), !change.revision, change.revision),
};
const session={user:{id:'fictional-alex',externalId:'fictional-alex-uid'},api};
function Preview(){const [revision,setRevision]=useState(0);return <SessionContext.Provider value={session}><div className="flixie-web"><div className="fx-guest-layout"><main className="fx-main"><div className="fx-title-view"><Wordmark/><p className="fx-small fx-muted">Fictional local episode preview · delayed saves and refreshes</p></div><div className="fx-cinematic-content"><div className="fx-cinematic-main"><ShowSeasons id={76331} revision={revision} previewCount={2} onChange={()=>setRevision(n=>n+1)} onSignIn={()=>{}}/></div></div></main></div></div></SessionContext.Provider>}
createRoot(document.getElementById('root')).render(<Preview/>);
`;
await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,external:['/web/*'],format:'esm',platform:'browser',outfile:resolve(directory,'fixture.js'),jsx:'automatic',define:{'import.meta.env':'{}'},plugins:[{name:'fictional-session',setup(plugin){plugin.onResolve({filter:/^(\.\/auth|\.\/src\/web\/auth)$/},()=>({path:'session',namespace:'fixture'}));plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'js',resolveDir:process.cwd(),contents:`import {createContext,useContext} from 'react';export const SessionContext=createContext(null);export const useSession=()=>useContext(SessionContext);`}));}}]});
await writeFile(resolve(directory,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Flixie fictional episode preview</title><link rel="stylesheet" href="/__episode_fixture/fixture.css"><style>body{margin:0;background:var(--fx-bg)}.fx-main{max-width:1520px!important;margin:auto}</style></head><body><div id="root"></div><script type="module" src="/__episode_fixture/fixture.js"></script></body></html>');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
if (process.argv.includes('--build-only')) process.exit(0);
createServer(async(request,response)=>{
 try{
  const path=new URL(request.url,'http://127.0.0.1').pathname;
  const file=path==='/__episode_fixture/still.jpg'?resolve('src/assets/images/cinema-glow-small.jpg'):path.startsWith('/__episode_fixture/')?resolve(directory,path.slice('/__episode_fixture/'.length)):path.startsWith('/web/')?resolve('public','.'+path):resolve(directory,'index.html');
  if(![directory,resolve('public'),resolve('src/assets/images')].some(base=>file.startsWith(base+sep)))throw Error('Invalid path');
  response.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Robots-Tag':'noindex'});response.end(await readFile(file));
 }catch{response.writeHead(404);response.end('Not found')}
}).listen(4199,'127.0.0.1',()=>console.log('Fictional episode preview: http://127.0.0.1:4199 — no production I/O.'));
