// The room outlives its host: when the host leaves, the next guest takes the room over, the round goes on for
// everyone still in it, and the one who left (or anyone else with the code) can come back in.
const {test,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
let diagnosticPages=[];
test.beforeEach(()=>{diagnosticPages=[];});
test.afterEach(()=>{expect(diagnosticPages.flatMap(page=>page.hollowErrors||[]),'No uncaught game or shader errors').toEqual([]);});
// HOLLOW_SHOTS=dir saves screenshots of each step there (for review); off by default.
const SHOTS=process.env.HOLLOW_SHOTS||'';
async function shot(page,name){if(!SHOTS)return;fs.mkdirSync(SHOTS,{recursive:true});await page.waitForTimeout(600);await page.screenshot({path:path.join(SHOTS,name+'.png')});}

async function ready(page,name,query){
  page.hollowErrors=[];diagnosticPages.push(page);
  page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(name=>{
    localStorage.setItem('hollow.playerName',name);
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));
  },name);
  await page.goto('/?qa=1'+(query??'&b1=1'));await page.waitForFunction(()=>!!window.HollowTest);
}
const state=page=>page.evaluate(()=>HollowGame.snapshot());
const net=page=>page.evaluate(()=>HollowGame.snapshot().network);
async function join(page,code){await page.locator('#coopBtn').click();await page.locator('#coopCodeIn').fill(code);await page.locator('#coopJoinForm button').click();}

// Each survivor in a browser of their own: a page behind another in the same browser gets no animation frames.
async function browsers(browser,n,scale){
  const extra=await Promise.all(Array.from({length:n-1},()=>browser.browserType().launch(test.info().project.use.launchOptions)));
  const all=[browser,...extra];
  const contexts=await Promise.all(all.map(b=>b.newContext({viewport:{width:960,height:600},deviceScaleFactor:scale||1})));
  return {all,extra,contexts};
}

test('the host leaves mid-round: the next guest hosts, the round goes on, and the old host joins back in',async({browser})=>{
  test.setTimeout(900000);
  const {extra,contexts}=await browsers(browser,3,SHOTS?2:1);
  const [host,mara,jon]=await Promise.all(contexts.map(c=>c.newPage()));
  let back=null;
  try{
    await ready(host,'Host');await ready(mara,'Mara');await ready(jon,'Jon');
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await join(mara,code);await expect(host.locator('#coopPlayers')).toContainText('Mara');
    await join(jon,code);await expect(host.locator('#coopPlayers')).toContainText('Jon');
    await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
    for(const page of [host,mara,jon])await expect.poll(async()=>(await state(page)).state,{timeout:90000}).toBe('play');
    for(const page of [host,mara,jon])await page.evaluate(()=>HollowTest.guard());
    for(const page of [host,mara,jon])await expect.poll(async()=>(await net(page)).avatars,{timeout:60000}).toBe(2);
    const seed=(await state(host)).seed,gen=(await net(host)).generation,live=(await state(host)).enemies.filter(e=>!e.dead).length;
    expect(live).toBeGreaterThan(0);
    for(const page of [mara,jon])await expect.poll(async()=>(await state(page)).enemies.filter(e=>!e.dead).length,{timeout:60000}).toBe(live);
    expect((await net(mara)).role).toBe('guest');expect((await net(jon)).role).toBe('guest');
    await shot(mara,'01-mara-before-host-leaves');

    // The host closes the game.
    await contexts[0].close();
    // Mara, the first guest the host let in, takes the room over; Jon stays a guest under her. Nobody is sent out.
    await expect.poll(async()=>(await net(mara)).role,{timeout:60000}).toBe('host');
    await expect.poll(async()=>(await net(jon)).host,{timeout:60000}).toBe('Mara');
    for(const page of [mara,jon]){const s=await state(page);expect(s.state).toBe('play');expect(s.seed).toBe(seed);expect(s.network.generation).toBe(gen);expect(s.network.inGame).toBe(true);}
    expect((await net(mara)).hostTerm).toBe(2);
    await shot(mara,'02-mara-now-hosts');
    await shot(jon,'03-jon-still-playing');
    // Mara's machine runs the creatures now: they move on her side, and Jon sees them where she has them.
    const first=(await state(mara)).enemies.filter(e=>!e.dead).map(e=>[e.x,e.z]);
    await expect.poll(async()=>{const now=(await state(mara)).enemies.filter(e=>!e.dead);return now.some((e,i)=>first[i]&&Math.hypot(e.x-first[i][0],e.z-first[i][1])>.5);},{timeout:120000}).toBe(true);
    await expect.poll(async()=>{const a=(await state(mara)).enemies,b=(await state(jon)).enemies;return a.filter(e=>!e.dead).length===b.filter(e=>!e.dead).length;},{timeout:60000}).toBe(true);
    // Jon's door goes through the new host and Mara sees it.
    const d=(await state(jon)).doors[0],was=(await state(mara)).doors[0].open;
    await jon.evaluate(d=>HollowTest.pose({x:d.x,z:d.z-2,yaw:Math.PI}),d);await jon.evaluate(()=>HollowTest.action('interact',true));
    await expect.poll(async()=>(await state(mara)).doors[0].open,{timeout:60000}).toBe(!was);

    // The old host comes back with the code (on its own device: it remembers the room) and joins the round as a guest.
    back=await (await extra[0].newContext({viewport:{width:960,height:600},deviceScaleFactor:SHOTS?2:1})).newPage();
    contexts.push(back.context());
    await ready(back,'Host');await join(back,code);
    await expect.poll(async()=>(await state(back)).state,{timeout:120000}).toBe('play');
    await back.evaluate(()=>HollowTest.guard());
    const b=await net(back);expect(b.role).toBe('guest');expect(b.host).toBe('Mara');expect(b.generation).toBe(gen);expect((await state(back)).seed).toBe(seed);
    for(const page of [mara,jon,back])await expect.poll(async()=>(await net(page)).avatars,{timeout:90000}).toBe(2);
    await shot(back,'04-old-host-back-in-as-guest');
    await shot(mara,'05-mara-sees-old-host-back');
    expect((await net(mara)).partners.map(p=>p.name).sort()).toEqual(['Host','Jon']);
  }finally{await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await Promise.all(extra.map(b=>b.close().catch(()=>{})));}
});

test('an emptied room: the first one back opens it again, a mistyped code still says there is no game',async({browser})=>{
  test.setTimeout(300000);
  const {extra,contexts}=await browsers(browser,2);
  const [host,guest]=await Promise.all(contexts.map(c=>c.newPage()));
  try{
    await ready(host,'Host');await ready(guest,'Mara');
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await join(guest,code);await expect(host.locator('#coopPlayers')).toContainText('Mara');
    // The host leaves the lobby: Mara hosts it, and can start it.
    await host.locator('#coopBack').click();
    await expect.poll(async()=>(await net(guest)).role,{timeout:30000}).toBe('host');
    await expect(guest.locator('#coopStartRow')).toBeVisible();
    // Mara leaves too: the room is empty. The old host comes back with Rejoin and opens it again as its host.
    await guest.locator('#coopBack').click();
    await host.locator('#coopBtn').click();
    await expect(host.locator('#coopRejoin')).toBeVisible();await host.locator('#coopRejoin').click();
    await expect.poll(async()=>(await net(host)).role,{timeout:30000}).toBe('host');
    await expect(host.locator('#coopCode')).toHaveText(code);
    // Mara joins back by code, as a guest.
    await join(guest,code);
    await expect(host.locator('#coopPlayers')).toContainText('Mara');
    expect((await net(guest)).role).toBe('guest');
    // A stranger's mistyped code opens nothing.
    await guest.locator('#coopBack').click();await join(guest,'zz9q');
    await expect(guest.locator('#coopErr')).toContainText('No game found',{timeout:20000});
    expect((await net(guest)).role).toBe('guest');
  }finally{await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await Promise.all(extra.map(b=>b.close().catch(()=>{})));}
});

test('on The Eclipse: the new host runs the level, its creatures carry over, and the one still a guest sees the new ones',async({browser})=>{
  test.setTimeout(900000);
  const {extra,contexts}=await browsers(browser,3,SHOTS?2:1);
  const [host,mara,jon]=await Promise.all(contexts.map(c=>c.newPage()));
  const ids=page=>page.evaluate(()=>[...HollowTest.eclipse().enemies()].filter(e=>!e.dead).map(e=>e.id).sort((a,b)=>a-b));
  try{
    await ready(host,'Host','');await ready(mara,'Mara','');await ready(jon,'Jon','');
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await join(mara,code);await expect(host.locator('#coopPlayers')).toContainText('Mara');
    await join(jon,code);await expect(host.locator('#coopPlayers')).toContainText('Jon');
    await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
    for(const page of [host,mara,jon])await expect.poll(async()=>(await state(page)).state,{timeout:180000}).toBe('play');
    for(const page of [host,mara,jon])await page.evaluate(()=>HollowTest.guard());
    for(const page of [host,mara,jon])await expect.poll(async()=>(await net(page)).avatars,{timeout:120000}).toBe(2);
    // Three of the dead rise on the host's side, in front of the group, and every guest has them.
    const at=await host.evaluate(()=>{const p=HollowGame.snapshot().position;return {x:p.x,z:p.z};});
    await host.evaluate(at=>{const E=HollowTest.eclipse();for(let i=0;i<3;i++){const e=E.debug.riser('zombie',{x:at.x,z:at.z-14},6,9);}},at);
    const before=await ids(host);expect(before.length).toBeGreaterThanOrEqual(3);
    for(const page of [mara,jon])await expect.poll(()=>ids(page),{timeout:90000}).toEqual(before);
    // For the screenshots: Jon looks past Mara at the risen dead, Mara looks back at Jon.
    const dead=await host.evaluate(()=>[...HollowTest.eclipse().enemies()].filter(e=>!e.dead).map(e=>({x:e.pos.x,z:e.pos.z})));
    const cx=dead.reduce((a,e)=>a+e.x,0)/dead.length,cz=dead.reduce((a,e)=>a+e.z,0)/dead.length;
    const look=(x,z,tx,tz)=>Math.atan2(-(tx-x),-(tz-z));
    const dx=cx-at.x,dz=cz-at.z,d=Math.hypot(dx,dz)||1,ux=dx/d,uz=dz/d;
    const jonAt={x:cx-ux*13,z:cz-uz*13},maraAt={x:cx-ux*8+uz*1.5,z:cz-uz*8-ux*1.5};
    await jon.evaluate(p=>HollowTest.pose(p),{...jonAt,yaw:look(jonAt.x,jonAt.z,cx,cz),pitch:-.02});
    await mara.evaluate(p=>HollowTest.pose(p),{...maraAt,yaw:look(maraAt.x,maraAt.z,jonAt.x,jonAt.z),pitch:-.02});
    await shot(jon,'eclipse-01-jon-before');
    await contexts[0].close();
    await mara.waitForFunction(()=>HollowGame.snapshot().network.role==='host',null,{timeout:60000,polling:100});
    if(SHOTS){fs.mkdirSync(SHOTS,{recursive:true});await mara.screenshot({path:path.join(SHOTS,'eclipse-02-mara-hosts.png')});}
    expect(await mara.evaluate(()=>[...document.querySelectorAll('.hfx-banner-text')].map(n=>n.textContent))).toContain('YOU HOST');
    await expect.poll(async()=>(await net(jon)).host,{timeout:60000}).toBe('Mara');
    await shot(jon,'eclipse-02b-jon-sees-mara-host');
    // The creatures the old host had are still there, now Mara's to run; Jon keeps them.
    expect(await ids(mara)).toEqual(before);
    await expect.poll(()=>ids(jon),{timeout:60000}).toEqual(before);
    // A new one rises on Mara's side: a fresh id, and Jon sees it come.
    await mara.evaluate(at=>HollowTest.eclipse().debug.riser('zombie',{x:at.x,z:at.z-14},6,9),at);
    const after=await ids(mara);expect(after.length).toBe(before.length+1);expect(Math.max(...after)).toBeGreaterThan(Math.max(...before));
    await expect.poll(()=>ids(jon),{timeout:90000}).toEqual(after);
    for(const page of [mara,jon])expect((await state(page)).state).toBe('play');
    await shot(jon,'eclipse-03-jon-after');
  }finally{await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await Promise.all(extra.map(b=>b.close().catch(()=>{})));}
});

test('in the Who is alive? town: the new host takes the town over and its creatures carry on for everyone',async({browser})=>{
  test.setTimeout(900000);
  const {extra,contexts}=await browsers(browser,3,SHOTS?2:1);
  const [host,mara,jon]=await Promise.all(contexts.map(c=>c.newPage()));
  const ids=page=>page.evaluate(()=>HollowTest.city().enemies().map(e=>e.id).sort((a,b)=>a-b));
  try{
    await ready(host,'Host','');await ready(mara,'Mara','');await ready(jon,'Jon','');
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await join(mara,code);await expect(host.locator('#coopPlayers')).toContainText('Mara');
    await join(jon,code);await expect(host.locator('#coopPlayers')).toContainText('Jon');
    await host.locator('#coopFloor').selectOption(String(await host.evaluate(()=>HollowTest.cityIndex())));
    await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
    for(const page of [host,mara,jon])await expect.poll(async()=>(await state(page)).state,{timeout:180000}).toBe('play');
    for(const page of [host,mara,jon])expect((await state(page)).floorCode).toBe('WA');
    for(const page of [host,mara,jon])await page.evaluate(()=>HollowTest.guard());
    const at=await host.evaluate(()=>HollowGame.snapshot().position);
    await host.evaluate(at=>{const C=HollowTest.city();C.qaSpawn('grinner',at.x+3,at.z-5);C.qaSpawn('hound',at.x-3,at.z-6);},at);
    const before=await ids(host);expect(before.length).toBeGreaterThanOrEqual(2);
    for(const page of [mara,jon])await expect.poll(()=>ids(page),{timeout:90000}).toEqual(before);
    await contexts[0].close();
    await expect.poll(async()=>(await net(mara)).role,{timeout:60000}).toBe('host');
    await expect.poll(async()=>(await net(jon)).host,{timeout:60000}).toBe('Mara');
    // Mara's machine runs the town now: the old creatures stay, a new one gets a fresh id and reaches Jon.
    expect(await ids(mara)).toEqual(before);
    await mara.evaluate(at=>HollowTest.city().qaSpawn('grinner',at.x,at.z-7),at);
    const after=await ids(mara);expect(after.length).toBe(before.length+1);expect(Math.max(...after)).toBeGreaterThan(Math.max(...before));
    await expect.poll(()=>ids(jon),{timeout:90000}).toEqual(after);
    for(const page of [mara,jon]){const s=await state(page);expect(s.state).toBe('play');expect(s.floorCode).toBe('WA');}
    await shot(jon,'town-jon-after-handoff');
  }finally{await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await Promise.all(extra.map(b=>b.close().catch(()=>{})));}
});
