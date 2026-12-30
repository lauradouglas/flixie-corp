// Local-only sample accounts. No Firebase client or production transport.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const directory = resolve('.impeccable/review/web-parity');
await mkdir(directory, { recursive: true });
const entry = `
import {createRoot} from 'react-dom/client';
import './src/components/site-footer.css';
import {ConnectedApp} from './src/web/WebApp';
import {SessionContext} from './src/web/auth';
import {account,film,plan,diaryEntry,person} from './src/web/models';
import './src/theme.css';
import './src/web/styles.css';
const alex=account({id:'fictional-alex',username:'alex_cinema',firstName:'Alex',externalId:'fixture',completedSetup:true,country:{abbreviation:'GB'}},'fixture');
const maya=person({id:'maya',username:'maya_cinema',profileBadges:['OG_USER','FRAME:OG_USER']});
const robin=person({id:'robin',username:'robin_loves_spider_man'});
const alien={id:348,title:'Alien',watched:false,onWatchlist:false};
const visit=diaryEntry({id:'rewatch',userId:alex.id,movie:alien,rating:9,watchedAt:'2026-12-25T18:30:00Z',watchedAtCinema:true,recommended:true,reviews:[{id:'review',userId:alex.id,watchEntryId:'rewatch',body:'The final scene is still so tense.',containsSpoilers:true}]});
let accepted=false,joined=true,voted=false;
const nothing=async()=>[], api={
 assertIdentity(){},terms:async()=>({accepted:true}),watchlist:nothing,watchlistDetails:nothing,watchSoon:nothing,diary:async()=>[visit],diaryEpisodes:nothing,continued:nothing,friends:nothing,friendRequests:nothing,profileFriends:async()=>[maya,robin],trendingMovies:nothing,cinemaDiscovery:nothing,plans:nothing,inbox:async()=>({items:[],unreadCount:0,nextCursor:null}),
 closeDirectory:async()=>({friends:accepted?[maya,robin]:[maya],requests:accepted?[]:[{id:'invite',user:robin,incoming:true}]}),
 respondClose:async(_,id,d)=>accepted=d==='accept',watchCompanionChoices:async()=>[maya,robin],searchCatalogue:async()=>({items:[],totalPages:1}),
 request:async(path,options={})=>{
 if(path.includes('friendship-films'))return {years:[2026],nights:[{id:'visit',date:'2026-12-25',status:'accepted',movie:alien},{id:'next',date:'2026-12-27',status:'accepted',movie:{id:2,title:'The Odyssey'}}],recap:{status:'draft',template:{year:2026,count:2,nights:2,genre:'Adventure'}}};
 if(path.startsWith('/community/genres?'))return {items:[{id:27,name:'Horror',joined},{id:18,name:'Drama',joined:true},{id:28,name:'Action'},{id:12,name:'Adventure'},{id:35,name:'Comedy'},{id:99,name:'Documentary'},{id:14,name:'Fantasy'},{id:878,name:'Science Fiction'}]};
 if(path==='/community/private')return {items:[]};
 if(path.includes('/community/spaces/')){
 if(path.endsWith('/discussions'))return {items:[{id:'poll',user:maya,title:'What should we watch on Friday?',spoiler:'none',poll:{},replyCount:1},{id:'ending',user:robin,spoiler:'full',replyCount:3}]};
 if(path.includes('/replies'))return {items:[{id:'one',user:robin,body:'I’m always up for Alien.'}]};
 if(path.endsWith('/vote')){voted=true;return {}}
 if(path.includes('/discussions/'))return {user:maya,spoiler:'none',title:'What should we watch on Friday?',body:'Pick a film for our next movie night.',poll:{totalVotes:voted?4:3,selectedOptionId:voted?'alien':null,options:[{id:'alien',title:'Alien',votes:voted?3:2},{id:'obsession',title:'Obsession',votes:1}]}};
 return {name:'Horror',joined,canCreatePoll:true}
 }
 if(path.startsWith('/groups/user/'))return [{id:'club',name:'Friday film club',ownerId:alex.id,description:'A different person picks a film each week.',members:[alex,maya].map(user=>({user,inviteStatus:'ACCEPTED',role:user===alex?'OWNER':'MEMBER'}))}];
 if(path.includes('/requests?'))return [{id:'night',groupId:'club',movie:alien,requester:maya,status:'PENDING'}];
 if(path==='/conversations/group')return {id:'chat',pgGroupId:'club',type:'group',memberIds:[alex.id,maya.id]};
 if(path.includes('/messages'))return {messages:[{id:'msg',type:'text',senderId:'maya',text:'Alien on the big screen this Friday?'}]};
 if(path.includes('/search/collection'))return {results:[{id:17,name:'Alien Collection'}]};
 return []
 }
};
const value={user:alex,identity:{uid:'fixture'},api,loading:false,local:false,signOut:async()=>{},reloadProfile:async()=>{}};
createRoot(document.getElementById('root')).render(<SessionContext.Provider value={value}><div className="flixie-web"><ConnectedApp/></div></SessionContext.Provider>);
`;
await build({
  stdin: { contents: entry, resolveDir: process.cwd(), loader: 'tsx' },
  bundle: true,
  external: ['/web/*'],
  format: 'esm',
  platform: 'browser',
  jsx: 'automatic',
  outfile: resolve(directory, 'fixture.js'),
  define: { 'import.meta.env': '{"PROD":true}' },
});
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
const html =
  '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><link rel="stylesheet" href="/__parity_fixture/fixture.css"><title>Fictional web parity preview</title></head><body style="margin:0;background:var(--fx-bg)"><div id="root"></div><script type="module" src="/__parity_fixture/fixture.js"></script></body></html>';
createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    if (path === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (path === '/' || path.startsWith('/app/')) {
      res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
      res.end(html);
      return;
    }
    const file = path.startsWith('/__parity_fixture/')
      ? resolve(directory, path.slice('/__parity_fixture/'.length))
      : resolve('public', '.' + path);
    if (![directory, resolve('public')].some((base) => file.startsWith(base + sep)))
      throw Error('Invalid path');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(4379, '127.0.0.1', () => console.log('Fictional web parity preview: http://127.0.0.1:4379/'));
