// Run against scripts/preview-responsive-fixture.mjs using playwright-cli run-code --filename.
// Fictional member data only. Intentional horizontal carousels remain scrollable.
async page => {
 const origin=new URL(page.url()).origin;
 const scanPages=async page => {
 const context=page.context(),results=[];
 const routes=[['member-home','/app'],['explore','/app/explore'],['watchlist','/app/watchlist'],['diary','/app/diary'],['friends','/app/friends'],['plans','/app/plans'],['profile','/app/profile'],['friend-profile','/app/profiles/fictional-maya'],['inbox','/app/notifications'],['search','/app/search?q=all'],['movie','/movies/348?member=1'],['show','/shows/15621?member=1'],['person','/people/525?member=1'],['public-home','/'],['welcome','/welcome'],['catalogue','/films'],['features','/features'],['about','/about'],['faq','/faqs'],['contact','/contact'],['privacy','/privacy'],['terms','/terms'],['download','/download'],['not-found','/404'],['picks','/picks'],['article','/picks/december-2026-uk-cinema-picks'],['rewatch-article','/picks/films-that-hit-differently-the-second-time'],['sign-in','/app/sign-in'],['signup','/app/join']];
 const sizes=[['wide',2560,1100,16],['desktop',1440,1000,16],['laptop',1100,750,16],['tablet',820,1180,16],['phone',390,844,16],['small',320,700,16],['landscape',900,450,16],['large-laptop',1100,750,32],['large-phone',320,700,32]];
 let next=0;
 async function worker(){const tab=await context.newPage();const errors=[];tab.on('pageerror',e=>errors.push(e.message));
  while(next<routes.length){const [name,path]=routes[next++];errors.length=0;
   try{await tab.setViewportSize({width:1440,height:1000});await tab.goto(origin+path,{waitUntil:'domcontentloaded'});await tab.waitForFunction(()=>window.responsiveFixture?.ready);await tab.locator('h1').first().waitFor({timeout:10000});await tab.evaluate(()=>document.fonts.ready);
    for(const [size,width,height,font] of sizes){await tab.setViewportSize({width,height});await tab.evaluate(font=>{document.documentElement.style.fontSize=font+'px';window.scrollTo({top:0,behavior:'instant'})},font);await tab.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const data=await tab.evaluate(()=>{
      const viewport=innerWidth,hiddenAncestor=el=>{for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement){const css=getComputedStyle(p);if(['auto','scroll'].includes(css.overflowX)&&p.scrollWidth>p.clientWidth+2)return true;}return false;};
      const bad=[],clipped=[];
      for(const el of document.querySelectorAll('header button,header input,aside button,aside a,main h1,main h2,main h3,main p,main button,main input,main select,main textarea,main label,main summary,main strong,main a,footer h2,footer a')){
       const rect=el.getBoundingClientRect(),css=getComputedStyle(el);if(!rect.width||!rect.height||hiddenAncestor(el))continue;
       if(rect.right>viewport+2||rect.left< -2)bad.push({tag:el.tagName,cls:typeof el.className==='string'?el.className:'',text:el.textContent?.trim().slice(0,75),left:Math.round(rect.left),right:Math.round(rect.right),top:Math.round(rect.top)});
       if(el.tagName==='BUTTON'&&el.scrollWidth>el.clientWidth+2)clipped.push({cls:el.className,text:el.textContent?.trim().slice(0,75),client:el.clientWidth,scroll:el.scrollWidth});
      }
      return {width:viewport,documentWidth:document.documentElement.scrollWidth,mainWidth:document.querySelector('main')?.getBoundingClientRect().width,bad:bad.slice(0,12),clipped:clipped.slice(0,8),missing:[...new Set(window.responsiveFixture?.missing??[])],alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent?.slice(0,100))};
     });
     results.push({name,path,size,...data,errors:[...errors]});
     if((data.bad.length||data.clipped.length||data.documentWidth>width+2)&&['tablet','small','large-phone','large-laptop'].includes(size))await tab.screenshot({path:'/private/tmp/flixie-responsive-'+name+'-'+size+'.png'});
    }
   }catch(error){results.push({name,path,error:error.message});}
  }await tab.close();
 }
 await Promise.all([worker(),worker(),worker()]);
 const failing=results.filter(r=>r.error||r.bad?.length||r.clipped?.length||r.documentWidth>r.width+2||r.missing?.length||r.errors?.length);
 await page.evaluate(value=>window.responsiveResults=value,results);
 return {cases:results.length,routes:routes.length,failing};
};
 const scanDialogs=async page => {
 const tasks=[
  ['feature-diary','/film-diary'],['feature-watchlist','/movie-watchlist'],['feature-tv','/tv-show-tracker'],['feature-planner','/movie-night-planner'],['feature-picks','/movie-recommendations'],['feature-reviews','/movie-ratings-reviews'],['feature-providers','/where-to-watch'],['feature-friends','/social-movie-app'],['feature-community','/film-tv-communities'],
  ['watchlist-filters','/app/watchlist','Filters'],['diary-calendar','/app/diary','Calendar'],['friend-search','/app/friends','Add friends'],
  ['profile-activity','/app/profile?long=1','Activity'],['profile-reviews','/app/profile?long=1','Reviews'],
  ['edit-profile','/app/profile?long=1','Edit profile'],['avatar-choices','/app/profile','Change avatar'],['avatar-border','/app/profile','Avatar border'],['ranking','/app/profile','Rank favourite films'],['add-favourites','/app/profile','Add films'],
  ['favourite-error','/people/525?member=1&favouriteError=1'],['favourited','/people/525?member=1','@favourite'],['picker','/app','Pick for us tonight'],['watch-plan','/app/plans?long=1','View plan'],['rating','/movies/348?member=1','@rating'],['provider-options','/movies/348?member=1','All options'],['show-rating','/shows/15621?member=1','@rating'],['remove-friend','/app/friends','Remove @maya_cinema as a friend']
 ];
 const sizes=[['desktop',1440,1000,16],['laptop',1100,750,16],['tablet',820,1180,16],['phone',390,844,16],['small',320,700,16],['landscape',900,450,16],['large-laptop',1100,750,32],['large-phone',320,700,32]];
 const results=[];let next=0;
 async function worker(){const tab=await page.context().newPage();const errors=[];tab.on('pageerror',e=>errors.push(e.message));while(next<tasks.length){const [name,path,button]=tasks[next++];errors.length=0;
  try{await tab.setViewportSize({width:1440,height:1000});await tab.goto(origin+path,{waitUntil:'domcontentloaded'});await tab.waitForFunction(()=>window.responsiveFixture?.ready);await tab.locator('h1').first().waitFor();
   if(button){const control=button==='@rating'?tab.locator('.fx-title-rate'):button==='@favourite'?tab.locator('.fx-person-favourite-button'):tab.getByRole('button',{name:button,exact:true});await control.first().click({timeout:5000});await tab.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
   for(const [size,width,height,font] of sizes){await tab.setViewportSize({width,height});await tab.evaluate(font=>{document.documentElement.style.fontSize=font+'px';window.scrollTo({top:0,behavior:'instant'})},font);await tab.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const data=await tab.evaluate(()=>{
     const dialog=document.querySelector('dialog[open]'),root=dialog??document.querySelector('main'),bounds=dialog?.getBoundingClientRect();
     const bad=[],clipped=[];function scrolled(el){for(let p=el.parentElement;p&&p!==root;p=p.parentElement){const c=getComputedStyle(p);if(['auto','scroll'].includes(c.overflowX)&&p.scrollWidth>p.clientWidth+2)return true}return false}
     for(const el of root.querySelectorAll('h1,h2,h3,p,button,input,select,textarea,label,summary,strong,a')){const r=el.getBoundingClientRect();if(!r.width||!r.height||scrolled(el))continue;if(r.right>innerWidth+2||r.left< -2)bad.push({cls:el.className,text:el.textContent?.trim().slice(0,75),left:Math.round(r.left),right:Math.round(r.right),top:Math.round(r.top)});if(el.tagName==='BUTTON'&&el.scrollWidth>el.clientWidth+2)clipped.push({cls:el.className,text:el.textContent?.trim().slice(0,70),client:el.clientWidth,scroll:el.scrollWidth});}
     return {width:innerWidth,documentWidth:document.documentElement.scrollWidth,dialog:bounds?{left:Math.round(bounds.left),right:Math.round(bounds.right),top:Math.round(bounds.top),bottom:Math.round(bounds.bottom),height:innerHeight}:null,dialogScroll:dialog?{client:dialog.clientWidth,scroll:dialog.scrollWidth}:null,bad:bad.slice(0,12),clipped:clipped.slice(0,8),missing:[...new Set(window.responsiveFixture.missing)]};
    });results.push({name,path,size,...data,errors:[...errors]});
    const failing=data.bad.length||data.clipped.length||data.documentWidth>width+2||data.dialog&&(data.dialog.top< -2||data.dialog.bottom>height+2)||data.dialogScroll&&data.dialogScroll.scroll>data.dialogScroll.client+2;
    if(failing&&['tablet','small','large-phone','large-laptop','landscape'].includes(size))await tab.screenshot({path:'/private/tmp/flixie-responsive-'+name+'-'+size+'.png'});
    if(['member-home','edit-profile','diary-calendar','watch-plan','ranking','picker'].includes(name)&&size==='tablet')await tab.screenshot({path:'/private/tmp/flixie-responsive-'+name+'-'+size+'.png'});
   }
  }catch(error){results.push({name,path,error:error.message});}
 }await tab.close();}
 await Promise.all([worker(),worker(),worker()]);
 const failures=results.filter(r=>r.error||r.bad?.length||r.clipped?.length||r.documentWidth>r.width+2||r.missing?.length||r.errors?.length||r.dialog&&(r.dialog.top< -2||r.dialog.bottom>r.dialog.height+2)||r.dialogScroll&&r.dialogScroll.scroll>r.dialogScroll.client+2);
 await page.evaluate(results=>window.responsiveDetailResults=results,results);
 return {cases:results.length,scenarios:tasks.length,failures};
};
 const pages=await scanPages(page),dialogs=await scanDialogs(page);
 if(pages.failing.length||dialogs.failures.length)throw Error(JSON.stringify({pages,dialogs}));
 return {pages,dialogs};
}
