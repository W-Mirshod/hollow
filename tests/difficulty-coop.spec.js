// The difficulty of a level for a whole group (docs/DIFFICULTY.md), between real browsers: the same tier for everybody on every
// level of the run, the same boxes and charges at the same places, a partner's blows and tins by the tier too; and it stays so
// after a retry, on the next level, and when the host leaves. Without browsers: tests/difficulty-coop.test.js.
const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
let pages=[];
test.beforeEach(()=>{pages=[];});
test.afterEach(()=>{expect(pages.flatMap(page=>page.hollowErrors||[]),'No uncaught game or shader errors').toEqual([]);});
// HOLLOW_SHOTS=dir saves screenshots there (for review); off by default.
const SHOTS=process.env.HOLLOW_SHOTS||'';
async function shot(page,name){if(!SHOTS)return;fs.mkdirSync(SHOTS,{recursive:true});await page.screenshot({path:path.join(SHOTS,name+'.png')});}
async function ready(page,name){
  page.hollowErrors=[];pages.push(page);page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(name=>{localStorage.setItem('hollow.playerName',name);localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));},name);
  await page.goto('/?qa=1&store=0&bloodmoon=off');await page.waitForFunction(()=>!!window.HollowTest);
}
// A room of n, each in a browser of their own (a page behind another in the same browser gets no animation frames).
async function room(browser,n){
  const others=await Promise.all(Array.from({length:n-1},()=>browser.browserType().launch(test.info().project.use.launchOptions)));
  const contexts=await Promise.all([browser,...others].map(b=>b.newContext({viewport:SHOTS?{width:960,height:540}:{width:480,height:270},deviceScaleFactor:SHOTS?2:1})));
  const all=await Promise.all(contexts.map(c=>c.newPage())),names=['Host','Mara','Jon','Ines'].slice(0,n),[host,...guests]=all;
  const close=async()=>{await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await Promise.all(others.map(b=>b.close().catch(()=>{})));};
  try{
    for(let i=0;i<n;i++)await ready(all[i],names[i]);
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    for(let i=1;i<n;i++){await all[i].locator('#coopBtn').click();await all[i].locator('#coopCodeIn').fill(code);await all[i].locator('#coopJoinForm button').click();await expect(host.locator('#coopPlayers')).toContainText(names[i]);}
  }catch(e){await close();throw e;}
  return {all,host,guests,contexts,close};
}
// What this browser makes of the level it is on.
const level=page=>page.evaluate(()=>{const s=HollowGame.snapshot();return {state:s.state,floor:s.floor,seed:s.seed,role:s.network.role,tier:HollowTest.tier(),boxes:s.ammoPickups.map(b=>[+b.x.toFixed(2),+b.z.toFixed(2),b.taken]),charges:s.laserPickups.map(l=>[+l.x.toFixed(2),+l.z.toFixed(2),l.taken])};});
const route=page=>page.evaluate(()=>HollowTest.route().route);
async function pick(host,floor){await host.locator('#coopFloor').selectOption(String(floor));await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();}
// Everybody plays on `floor`, its creatures' models there, and nobody can be hurt.
async function arrive(all,floor){
  for(const page of all)await expect.poll(async()=>{const s=await level(page);return s.state+' '+s.floor;},{timeout:300000}).toBe('play '+floor);
  for(const page of all)await page.evaluate(()=>HollowTest.guard());
  for(const page of all)await expect.poll(async()=>(await page.evaluate(()=>HollowGame.snapshot().network.partners.filter(p=>p.inRound).length)),{timeout:120000}).toBe(all.length-1);
}
// Its first pictures are drawn (until then the game lets nobody be hurt).
async function drawn(page){
  const from=await page.evaluate(()=>HollowGame.snapshot().performance.frames);
  await expect.poll(()=>page.evaluate(()=>HollowGame.snapshot().performance.frames),{timeout:480000}).toBeGreaterThan(from+12);
}
// The same level for everybody: the tier of its place in the run (0: off the run), the same boxes and charges.
async function same(all,place){
  const mine=await level(all[0]);expect(mine.tier.place).toBe(place);expect(mine.boxes.length).toBeGreaterThan(0);
  for(const page of all.slice(1)){const s=await level(page);expect(s.seed).toBe(mine.seed);expect(s.tier).toEqual(mine.tier);expect(s.boxes).toEqual(mine.boxes);expect(s.charges).toEqual(mine.charges);}
  return mine;
}
const pose=(page,p)=>page.evaluate(p=>HollowTest.pose(p),p);
// One takes box i: that one has its rounds, as many as the tier gives, and it is gone for everybody.
async function takeBox(all,taker,i){
  const [x,z]=(await level(taker)).boxes[i],rounds=page=>page.evaluate(()=>{const s=HollowGame.snapshot();return s.reserve;}),was=await Promise.all(all.map(rounds));
  const gives=await taker.evaluate(()=>{const s=HollowGame.snapshot();return Math.max(1,Math.round((HollowSystems.AMMO_DROPS.ammo[s.weapon]||0)*HollowTest.tier().rounds));});
  await pose(taker,{x,z});
  for(const page of all)await expect.poll(async()=>(await level(page)).boxes[i][2],{timeout:90000}).toBe(true);
  await expect.poll(()=>rounds(taker),{timeout:60000}).toBe(was[all.indexOf(taker)]+gives);
  for(const page of all)if(page!==taker)expect(await rounds(page)).toBe(was[all.indexOf(page)]);
}
// A tin of medicine near p: { x, z } where it lies, found by trying where the tier puts them.
async function takeTin(page,near,heal){
  const list=near?[near]:await page.evaluate(()=>{
    const D=HollowDifficulty,s=HollowGame.snapshot(),me=HollowTest.me(),eclipse=!!HollowTest.eclipse()&&s.floorCode==='L1',out=[],gx=Math.floor(me.x/D.GRID),gz=Math.floor(me.z/D.GRID);
    for(let ix=gx-14;ix<=gx+14;ix++)for(let iz=gz-14;iz<=gz+14;iz++){const mx=(ix+.5)*D.GRID,mz=(iz+.5)*D.GRID-60,p=D.pack(ix,iz,s.seed,{hash:HollowPlain.hash,some:eclipse?mx*mx+mz*mz>28900?.34:1:.5,tier:HollowTest.tier()});if(p)out.push({x:p.x,z:p.z});}
    return out.sort((a,b)=>Math.hypot(a.x-me.x,a.z-me.z)-Math.hypot(b.x-me.x,b.z-me.z)).slice(0,24);});
  for(const p of list){
    await page.evaluate(p=>{HollowTest.health(30);HollowTest.pose(p);},p);
    const got=await page.waitForFunction(()=>{const h=HollowGame.snapshot().health;return h>30?h:0;},null,{timeout:near?60000:9000,polling:100}).then(h=>h.jsonValue(),()=>0);
    if(got){expect(got).toBe(30+heal);await page.evaluate(()=>HollowTest.health(100));return p;}
  }
  return null;
}
// A creature of the host's strikes the guest: it takes what that creature deals, times the tier's.
// (at: open ground with no tin of medicine under foot)
async function strike(host,guest,at){
  await drawn(guest);await pose(guest,at);
  await pose(host,{x:at.x,z:at.z+45});
  await guest.evaluate(()=>{HollowTest.health(100);HollowTest.follower('place',{x:900,z:900,grace:0});window.__blow=0;clearInterval(window.__watch);window.__watch=setInterval(()=>{const h=HollowGame.snapshot().health;if(!window.__blow&&h<100)window.__blow=100-h;},20);});
  const deals=await host.evaluate(at=>{
    const code=HollowGame.snapshot().floorCode,E=HollowTest.eclipse(),O=HollowTest.ossuary(),H=HollowTest.heart(),C=HollowTest.city(),spots=[[2.2,0],[0,2.2],[-2.2,0],[0,-2.2]];let e=null;
    for(const [dx,dz] of spots){const x=at.x+dx,z=at.z+dz;e=code==='L1'?E.debug.riser('zombie',{x:at.x,y:0,z:at.z},2,4):(code==='WA'||code==='L2')?C.qaSpawn('grinner',x,z,'hunt'):O&&HollowTest.route().ossuary===HollowGame.snapshot().floor?O.qaSpawn('shade',x,z,'hunt'):H.qaSpawn('ashen',x,z,'hunt');if(e)break;}
    return e?e.stats.damage:0;},at);
  expect(deals,'nothing came up').toBeGreaterThan(0);
  await expect.poll(()=>guest.evaluate(()=>window.__blow),{timeout:180000}).toBeGreaterThan(0);
  const took=await guest.evaluate(()=>{clearInterval(window.__watch);HollowTest.guard();HollowTest.health(100);return window.__blow;}),hurt=(await level(guest)).tier.blow;
  return {deals,took,hurt};
}

test('two survivors through every level: one tier for both, the same boxes, a box for one, tins and blows by the tier',async({browser})=>{
  test.setTimeout(1800000);
  const {all,host,guests:[guest],close}=await room(browser,2);
  try{
    const run=await route(host);expect(await route(guest)).toEqual(run);
    for(let i=0;i<run.length;i++){
      if(i)await host.evaluate(f=>HollowTest.coopFloor(f),run[i]);else await pick(host,run[0]);
      await arrive(all,run[i]);const mine=await same(all,i+1),start=await guest.evaluate(()=>HollowTest.me());
      await takeBox(all,guest,0);await takeBox(all,host,1);
      if(mine.charges.length){await pose(guest,{x:mine.charges[0][0],z:mine.charges[0][1]});await guest.evaluate(()=>HollowTest.lasers(0));for(const page of all)await expect.poll(async()=>(await level(page)).charges[0][2],{timeout:90000}).toBe(true);}
      // The same tin for both: each finds their own.
      const tin=await takeTin(guest,null,mine.tier.heal);expect(tin,'no tin near').toBeTruthy();expect(await takeTin(host,tin,mine.tier.heal)).toEqual(tin);
      const blow=await strike(host,guest,start);await shot(guest,`level-${i+1}-guest`);// (the Follower may be quicker)
      expect([blow.deals,34].map(d=>+(d*blow.hurt).toFixed(1))).toContain(+blow.took.toFixed(1));
      console.log(`level ${i+1}: ${mine.boxes.length} boxes, ${mine.charges.length} charges, a tin gives ${mine.tier.heal}, a blow of ${blow.deals} took ${blow.took.toFixed(1)}`);
    }
  }finally{await close();}
});

test('Level 3 from the lobby: a retry after everybody fell, the next level, and a host who leaves keep the difficulty',async({browser})=>{
  test.setTimeout(1500000);
  const {all,host,guests:[guest],contexts,close}=await room(browser,2);
  try{
    const run=await route(host),floor=run[2]??run[run.length-1],place=run.indexOf(floor)+1;
    await pick(host,floor);await arrive(all,floor);await same(all,place);await takeBox(all,guest,0);
    // Everybody falls, away from the safe ground at the start: the host goes down, then the last one standing.
    const [fx,fz]=(await level(guest)).boxes[3];await pose(host,{x:fx+1.6,z:fz});await pose(guest,{x:fx,z:fz+1.6});await drawn(host);
    expect(await host.evaluate(()=>HollowTest.down('stalker'))).toBe('down');
    await expect.poll(()=>guest.evaluate(()=>HollowGame.snapshot().network.partners[0].down),{timeout:60000}).toBe(true);
    await guest.evaluate(()=>HollowTest.down('stalker'));await host.evaluate(()=>HollowTest.bleed(.2));
    for(const page of all)await expect.poll(async()=>(await level(page)).state,{timeout:120000}).toBe('coopEnd');
    await expect(host.locator('#ceAgain')).toContainText('Retry');await host.locator('#ceAgain').click();
    await arrive(all,floor);const again=await same(all,place);expect(again.boxes.every(b=>!b[2]),'a box taken before the retry is there again').toBe(true);
    // On to the next level, if there is one, or on this one: the host leaves, and the partner's machine runs it.
    const next=run[place]??floor;if(next!==floor){await host.evaluate(f=>HollowTest.coopFloor(f),next);await arrive(all,next);}
    const before=await same(all,run.indexOf(next)+1);await takeBox(all,host,0);
    await contexts[0].close();
    await expect.poll(async()=>(await level(guest)).role,{timeout:90000}).toBe('host');
    const after=await level(guest);expect(after.state).toBe('play');expect(after.floor).toBe(next);expect(after.tier).toEqual(before.tier);expect(after.boxes[0][2]).toBe(true);expect(after.boxes.length).toBe(before.boxes.length);
    await shot(guest,'host-left');
  }finally{await close();}
});

test('the night in the town by itself has no tier, for nobody',async({browser})=>{
  test.setTimeout(900000);
  const {all,host,close}=await room(browser,2);
  try{
    const run=await route(host),night=await host.evaluate(run=>[...document.querySelectorAll('#coopFloor option')].map(o=>+o.value).filter(v=>!run.includes(v)),run);expect(night.length).toBe(1);
    await pick(host,night[0]);await arrive(all,night[0]);const mine=await same(all,0);expect(mine.tier.hurt).toBe(1);expect(mine.tier.most).toBe(0);
  }finally{await close();}
});

test('four survivors on the hardest level: one tier, the same boxes, and the partners see every creature',async({browser})=>{
  test.setTimeout(1800000);
  const {all,host,guests,close}=await room(browser,4);
  try{
    const run=await route(host),last=run[run.length-1];await pick(host,last);await arrive(all,last);await same(all,run.length);await takeBox(all,guests[2],0);
    // As many as there may be at once for four, and one more: the boss.
    const at=await host.evaluate(()=>HollowTest.me()),many=await host.evaluate(()=>HollowDifficulty.crowd(HollowTest.tier(),8,false,4));
    const came=await host.evaluate(({at,many})=>{const H=HollowTest.heart(),ids=[];for(let i=0;i<many;i++){const a=i*2.4,e=H.qaSpawn('ashen',at.x+Math.cos(a)*(8+i*.6),at.z-14-i*1.2,'roam');if(e)ids.push(e.id);}const boss=H.qaSpawn('mother',at.x,at.z-34,'roam');return {ids,boss:boss?boss.id:0};},{at,many});
    expect(came.ids.length).toBe(many);expect(came.boss).toBeGreaterThan(0);
    for(const page of guests)await expect.poll(()=>page.evaluate(({ids,boss})=>{const seen=new Set([...HollowTest.heart().enemies()].map(e=>e.id));return [ids.filter(id=>!seen.has(id)).length,seen.has(boss)];},came),{timeout:120000}).toEqual([0,true]);
    await shot(guests[0],'four-hardest');
  }finally{await close();}
});
