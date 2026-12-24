import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FlixieApi, SessionChanged } from '../src/web/api';
import { peopleSearch, friendRequests, connectionState, inboxPage } from '../src/web/social';
import { pickRequest, type PickPreferences } from '../src/web/pickForUs';
import { emptyDeck, fillDeck, passPick, undoPick } from '../src/web/pickDeck';
import { film, type Pick } from '../src/web/models';
import { parseRoute } from '../src/web/routing';
const identity={uid:'alex-uid',token:async()=>'fixture-token'};
const person=(id:string)=>({id,username:`dev_${id}`,firstName:'PRIVATE',email:'PRIVATE',avatar:{id:1,iconStoragePath:'avatar-icons/dinosaur.webp'},profileBadges:['OG_USER','FRAME:OG_USER']});
const request=(status='PENDING',from='maya',to='alex')=>({id:'request',type:'FRIEND_REQUEST',status,requester:person(from),recipient:person(to),requesterId:from,recipientId:to,message:'PRIVATE'});
const notice=(extra:object={})=>({id:'notification',userId:'alex',type:'FRIEND_REQUEST',read:false,closed:false,link:{request:request()},...extra});
const preferences:PickPreferences={viewer:{type:'solo'},mood:'any',maxMinutes:null,venue:'streaming',watching:'together',openToRent:false,request:'',allowRewatches:false,avoid:[]};
const response=(data:unknown)=>Response.json(data);
test('inbox loads server-generated namespaced notification ids and preserves safe owned read actions',async()=>{
 const ids=['private-invite:fictional-invitation','space:fictional-event:alex','community:list-invite:'+ 'list-'.repeat(25)+':alex:1797192000000'];
 const calls:{url:string;init?:RequestInit}[]=[];
 const api=new FlixieApi('https://example.invalid',()=>identity,async(url,init)=>{
   calls.push({url:String(url),init});
   if(init?.method==='POST'){const body=JSON.parse(String(init.body));return response({id:body.id,read:body.read});}
   return response({items:ids.map(id=>notice({id})),unreadCount:ids.length,nextCursor:null});
 });
 const page=await api.inbox(identity.uid,'alex');
 assert.deepEqual(page.items.map(item=>item.id),ids);
 assert(page.items.every(item=>item.sender?.profileBadges.includes('OG_USER')));
 await api.setNotificationRead(identity.uid,ids[0],true);
 assert.deepEqual(JSON.parse(String(calls[1].init?.body)),{id:ids[0],read:true});
 assert.throws(()=>inboxPage({items:[notice({id:ids[0],userId:'other'})],unreadCount:1},'alex'));
 for(const id of ['',null,'a'.repeat(513),'bad\u0000id'])assert.throws(()=>inboxPage({items:[notice({id})],unreadCount:1},'alex'));
});
test('picker native filters preserve any length, genres, original languages and 60 exclusions',()=>{
 const result=pickRequest({...preferences,genreIds:[28,35,28],genreMatch:'all',originalLanguages:['en','fr','en'],excludeMovieIds:[348,348]});
 assert.equal(result.maxMinutes,null);assert.deepEqual(result.genreIds,[28,35]);assert.equal(result.genreMatch,'all');assert.deepEqual(result.originalLanguages,['en','fr']);assert.deepEqual(result.excludeMovieIds,[348]);assert.equal(result.includeUnknownContent,false);
 for(const invalid of [{genreIds:[28,35,18,27]},{genreIds:[999]},{originalLanguages:['english']},{excludeMovieIds:Array.from({length:61},(_,i)=>i+1)},{excludeMovieIds:[-1]}])assert.throws(()=>pickRequest({...preferences,...invalid}));
});
test('single pick deck passes, undoes and refills without repeats or losing a failed-refill result',()=>{
 const pick=(id:number):Pick=>({film:film({id,title:`Film ${id}`}),reasons:[],offers:[]});
 const first=fillDeck(emptyDeck(),[pick(348),pick(348),pick(2),pick(3)]);assert.equal(first.current?.film.id,348);assert.deepEqual(first.queue.map(p=>p.film.id),[2,3]);
 const passed=passPick(first);assert.equal(passed.current?.film.id,2);assert.equal(undoPick(passed).current?.film.id,348);assert.deepEqual(undoPick(passed).shown,[348,2,3]);
 assert.equal(fillDeck(passed,[],true),passed);assert.equal(fillDeck(passed,[pick(348)],true),passed);
 const next=fillDeck(passed,[pick(3),pick(4),pick(5)],true);assert.equal(next.current?.film.id,4);assert.equal(undoPick(next).current?.film.id,2);
 const capped=fillDeck({...first,shown:Array.from({length:59},(_,i)=>i+1)},[pick(100),pick(101)],true);assert.equal(capped.shown.length,60);
});
test('friend projections retain own borders, strip private facts and reject unrelated requests',()=>{
 const people=peopleSearch([person('alex'),person('maya'),person('maya')],'alex');assert.equal(people.length,1);assert.equal(people[0].firstName,'');assert.deepEqual(people[0].profileBadges,['OG_USER','FRAME:OG_USER']);assert(!JSON.stringify(people).includes('PRIVATE'));
 const requests=friendRequests([request()],'alex');assert.equal(connectionState('maya','alex',[],requests),'incoming');assert.equal(connectionState('maya','alex',[],friendRequests([request('PENDING','alex','maya')],'alex')),'sent');assert.equal(connectionState('maya','alex',people,requests),'friends');assert(!JSON.stringify(requests).includes('PRIVATE'));
 assert.throws(()=>friendRequests([request('PENDING','other','maya')],'alex'));assert.throws(()=>friendRequests([request('UNKNOWN')],'alex'));
});
test('an interrupted request is never replayed automatically, an explicit retry returns the same pending invitation',async()=>{
 let calls=0;
 const api=new FlixieApi('https://example.invalid',()=>identity,async(url,init)=>{
   assert.equal(String(url),'https://example.invalid/profiles/me/friend-requests');
   assert.equal(init?.method,'POST');
   assert.deepEqual(JSON.parse(String(init.body)),{ownerId:'alex',recipientId:'maya',username:'dev_maya'});
   assert.equal(new Headers(init.headers).get('Authorization'),'Bearer fixture-token');
   if(++calls===1)throw Error('connection interrupted');
   return response({...request('PENDING','alex','maya'),createdAt:'2026-10-05T12:30:00Z'});
 });
 const send=()=>api.sendFriendRequest(identity.uid,'alex',{id:'maya',username:'dev_maya'});
 await assert.rejects(send());assert.equal(calls,1);
 assert.equal((await send()).id,'request');assert.equal(calls,2);
});
test('only confirmed incoming replies can update the client, with one call per action',async()=>{
 let row=request('ACCEPTED'),calls=0;
 const api=new FlixieApi('https://example.invalid',()=>identity,async(url,init)=>{
   calls++;assert.equal(init?.method,'PUT');assert(String(url).endsWith('/friend-requests/request'));
   assert.deepEqual(JSON.parse(String(init.body)),{ownerId:'alex',status:'ACCEPTED'});return response(row);
 });
 const accept=()=>api.replyToFriend(identity.uid,'alex','request','ACCEPTED');
 await accept();await accept();assert.equal(calls,2);
 for(row of [request('PENDING'),request('ACCEPTED','alex','maya'),request('DECLINED')])await assert.rejects(accept(),/confirmed/);
 assert.equal(calls,5);
});
test('cancellation and removal verify idempotent scoped deletion receipts without reads',async()=>{
 let calls=0,owner='alex';
 const api=new FlixieApi('https://example.invalid',()=>identity,async(url,init)=>{
   calls++;assert.equal(init?.method,'DELETE');assert.deepEqual(JSON.parse(String(init.body)),{ownerId:'alex'});
   if(String(url).endsWith('/friend-requests/request'))return response({userId:owner,id:'request',cancelled:true});
   assert(String(url).endsWith('/friends/maya'));return response({userId:owner,friendId:'maya',friends:false});
 });
 const cancel=()=>api.cancelFriendRequest(identity.uid,'alex','request'),remove=()=>api.removeFriend(identity.uid,'alex','maya');
 await cancel();await cancel();await remove();await remove();assert.equal(calls,4);
 owner='other';await assert.rejects(cancel(),/confirmed/);await assert.rejects(remove(),/confirmed/);assert.equal(calls,6);
});
test('inbox rejects another owner, drops closed/private payloads and ignores untrusted destinations',()=>{
 const page=inboxPage({items:[notice({data:{route:'https://evil.invalid',secret:'PRIVATE'}}),notice({id:'closed',closed:true})],unreadCount:1,nextCursor:'opaque+/='},'alex');assert.equal(page.items.length,1);assert.equal(page.nextCursor,'opaque+/=');assert.equal(page.items[0].sender?.firstName,'');assert(!JSON.stringify(page).includes('PRIVATE'));assert.equal(page.items[0].destination.href,'/app/friends');
 assert.throws(()=>inboxPage({items:[notice({userId:'other'})],unreadCount:1},'alex'));
 const plan=inboxPage({items:[notice({data:{simplePlanId:'plan-123'}})],unreadCount:1},'alex').items[0];assert.equal(plan.destination.href,'/app/plans?plan=plan-123');assert.deepEqual(parseRoute('/app/plans','?plan=plan-123'),{page:'plans',query:'',planId:'plan-123'});assert(!('planId'in parseRoute('/app/plans','?plan=//evil')));
 const native=inboxPage({items:[notice({type:'CHAT',data:{route:'https://evil.invalid'},link:null})],unreadCount:1},'alex').items[0];assert.equal(native.destination.native,true);assert.equal(native.destination.href,'/download');
});
test('the bell requests an owner-scoped count, validates it and accepts a full page from an older API',async()=>{
 const signal=new AbortController().signal;
 const calls:string[]=[];
 let data:unknown={userId:'alex',unreadCount:7};
 const api=new FlixieApi('https://example.invalid',()=>identity,async(url,init)=>{
   calls.push(String(url));assert.equal(init?.signal,signal);return response(data);
 });
 const count=()=>api.inbox(identity.uid,'alex',null,signal,'count');
 assert.deepEqual(await count(),{unreadCount:7});
 assert.deepEqual(calls,['https://example.invalid/notifications/user/alex?page=true&countOnly=true']);
 await assert.rejects(api.inbox('wrong','alex',null,signal,'count'),SessionChanged);
 assert.equal(calls.length,1);
 for(data of [{userId:'maya',unreadCount:1},{unreadCount:0},{userId:'alex',unreadCount:-1},{userId:'alex',unreadCount:1.5},{userId:'alex',unreadCount:'1'},{unreadCount:1,items:[notice({userId:'maya'})]}])
   await assert.rejects(count());
 data={items:[notice()],nextCursor:'next',unreadCount:1};
 assert.deepEqual(await count(),inboxPage(data,'alex'));
 data={userId:'alex',unreadCount:0};
 await assert.rejects(api.inbox(identity.uid,'alex'));
});
test('inbox transport encodes cursor and read changes send only owned mutable fields',async()=>{
 const calls:any[]=[];const api=new FlixieApi('https://example.invalid',()=>identity,async(url,init)=>{calls.push({url:String(url),init});return response(init?.method==='POST'?String(url).endsWith('read-all')?{success:true}:{id:'notification',read:true}:{items:[notice()],unreadCount:1,nextCursor:null});});
 await api.inbox(identity.uid,'alex','opaque+/=');assert(calls[0].url.endsWith('?page=true&cursor=opaque%2B%2F%3D'));
 await api.setNotificationRead(identity.uid,'notification',true);assert.deepEqual(JSON.parse(calls[1].init.body),{id:'notification',read:true});await api.readAllNotifications(identity.uid);assert.deepEqual(JSON.parse(calls[2].init.body),{});
 await assert.rejects(api.inbox('other','alex'),SessionChanged);assert.equal(calls.length,3);
});
test('streaming service saves deduplicate ids and verify saved membership before continuing',async()=>{
 let writes=0;
 const api=new FlixieApi('https://example.invalid',()=>identity,async(_url,init)=>{
   writes++;assert.equal(init?.method,'PUT');
   const saved:number[]=JSON.parse(String(init.body)).watchProviderIds;
   assert.deepEqual(saved,[8,337]);
   return response({watchProviders:saved.map(id=>({userId:'alex',watchProvider:{id,providerName:`Provider ${id}`}}))});
 });
 assert.deepEqual((await api.saveProviders(identity.uid,'alex',[8,8,337])).map(p=>p.id),[8,337]);assert.equal(writes,1);await assert.rejects(api.saveProviders('other','alex',[8]),SessionChanged);assert.equal(writes,1);
 for(const watchProviders of [[],[{userId:'other',watchProvider:{id:8,providerName:'Fake'}}]]){
   const invalid=new FlixieApi('https://example.invalid',()=>identity,async()=>response({watchProviders}));
   await assert.rejects(invalid.saveProviders(identity.uid,'alex',[8]),/confirmed/);
 }
});

test('service choices use the same ranked country collection as signup and reject a mismatched market',async()=>{
 const paths:string[]=[];
 const api=new FlixieApi('https://example.invalid',()=>identity,async url=>{
   const path=new URL(String(url)).pathname;
   paths.push(path);
   if(path==='/utils/countries')return Response.json([{id:2,abbreviation:'CA',name:'Canada'},{id:1,abbreviation:'US',name:'United States'}]);
   return Response.json({countryId:2,region:'CA',watchProviders:[{id:8,providerName:'Netflix'},{id:230,providerName:'Crave'},{id:8,providerName:'Netflix'}]});
 });
 const {signal}=new AbortController();
 assert.deepEqual(await api.providerChoices('CA',signal),[{id:8,name:'Netflix'},{id:230,name:'Crave'}]);
 assert.deepEqual(paths,['/utils/countries','/utils/streaming-providers/2']);
 await assert.rejects(api.providerChoices('US',signal),/verified/);
 await assert.rejects(api.providerChoices('NZ',signal),/verified/);
 assert(!paths.includes('/utils/watch-providers'));
});

test('service replacement checks the unique selection before writing and supports clearing it', async () => {
  const writes: number[][] = [];
  const api = new FlixieApi('https://fixture.invalid', () => identity, async (_, init) => {
    const ids: number[] = JSON.parse(String(init?.body)).watchProviderIds;
    writes.push(ids);
    return response({watchProviders: ids.map(id => ({userId: 'alex', watchProvider: {id, providerName: 'Service ' + id}}))});
  });
  const fifty = Array.from({length: 50}, (_, i) => i + 1);
  await assert.rejects(api.saveProviders(identity.uid, 'alex', [...fifty, 51]), /50 services/);
  assert.deepEqual(writes, []);
  await api.saveProviders(identity.uid, 'alex', [...fifty, 1]);
  await api.saveProviders(identity.uid, 'alex', []);
  assert.deepEqual(writes, [fifty, []]);
});
