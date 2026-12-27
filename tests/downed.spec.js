// Co-op downed state, revive and carry, between two real browser peers (public/downed.js).
const {test,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
let diagnosticPages=[];
test.beforeEach(()=>{diagnosticPages=[];});
test.afterEach(()=>{expect(diagnosticPages.flatMap(page=>page.hollowErrors||[]),'No uncaught game or shader errors').toEqual([]);});
// HOLLOW_SHOTS=dir saves screenshots of each step there (for review); off by default.
const SHOTS=process.env.HOLLOW_SHOTS||'';
async function shot(page,name){if(!SHOTS)return;fs.mkdirSync(SHOTS,{recursive:true});await page.waitForTimeout(400);await page.screenshot({path:path.join(SHOTS,name+'.png')});}

async function ready(page,name){
  page.hollowErrors=[];diagnosticPages.push(page);
  page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(name=>{
    localStorage.setItem('hollow.playerName',name);
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));
  },name);
  await page.goto('/?qa=1&store=0&b1=1');await page.waitForFunction(()=>!!window.HollowTest);
}
const state=page=>page.evaluate(()=>HollowGame.snapshot());
const downed=page=>page.evaluate(()=>HollowGame.snapshot().downed);
const mate=page=>page.evaluate(()=>HollowGame.snapshot().network.partners[0]||null);
const pose=(page,p)=>page.evaluate(p=>HollowTest.pose(p),p);
const tap=page=>page.evaluate(()=>{HollowTest.action('interact',true);HollowTest.action('interact',false);});
const prompt=page=>page.evaluate(()=>document.getElementById('interactionPrompt').textContent);
// Tap E once the prompt offers `what` (the partner drawn close enough, the carry confirmed).
async function tapFor(page,what){await expect.poll(()=>prompt(page),{timeout:20000}).toContain(what);await tap(page);}

// Software-rendered test browsers draw a few frames a second and game time runs slower than the clock (each frame
// steps at most 50 ms): the waits on revive and steadying are long for that.
// Each survivor in a browser of their own: a page behind another in the same browser gets no animation frames, and
// both machines must run (the carrier's and the carried survivor's) for a carry to work.
async function pair(browser,scale){
  const other=await browser.browserType().launch(test.info().project.use.launchOptions);
  const contexts=await Promise.all([browser,other].map(b=>b.newContext({viewport:{width:960,height:600},deviceScaleFactor:scale||1})));
  const [host,guest]=await Promise.all(contexts.map(c=>c.newPage()));
  contexts.push({close:()=>other.close()});
  await ready(host,'Host');await ready(guest,'Mara');
  await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
  const code=await host.locator('#coopCode').textContent();
  await guest.locator('#coopBtn').click();await guest.locator('#coopCodeIn').fill(code);await guest.locator('#coopJoinForm button').click();
  await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
  for(const page of [host,guest])await expect.poll(async()=>(await state(page)).state,{timeout:60000}).toBe('play');
  await host.evaluate(()=>{HollowTest.silence();HollowTest.freezeAI(true);});
  for(const page of [host,guest])await expect.poll(async()=>(await state(page)).network.avatars,{timeout:30000}).toBe(1);
  return {contexts,host,guest};
}

test('a fallen partner goes down, is carried, put down, lifted, and bleeds out on the last chance',async({browser})=>{
  test.setTimeout(540000);
  const {contexts,host,guest}=await pair(browser,SHOTS?2:1);
  try{
    // Away from the start (which is safe ground): the room farthest from the pedestal.
    const rooms=(await state(host)).rooms;
    const far=rooms.map(r=>({x:(r.x+Math.floor(r.w/2)+.5)*3,z:(r.z+Math.floor(r.d/2)+.5)*3})).sort((a,b)=>Math.hypot(b.x-16.5,b.z-52)-Math.hypot(a.x-16.5,a.z-52))[0];
    await pose(host,{x:far.x,z:far.z,yaw:0});await pose(guest,{x:far.x,z:far.z+.9,yaw:0});
    await host.evaluate(()=>HollowTest.torch(true));await guest.evaluate(()=>HollowTest.torch(true));

    // A fatal blow with a partner standing: down, not dead.
    expect(await host.evaluate(()=>HollowTest.down('stalker'))).toBe('down');
    let d=await downed(host);
    expect(d.down).toBe(true);expect(d.downs).toBe(1);expect(d.bleed).toBeGreaterThan(40);
    expect((await state(host)).state).toBe('play');
    await expect(host.locator('#downHud')).toBeVisible();await expect(host.locator('#downTitle')).toHaveText('DOWN');
    await expect.poll(async()=>(await mate(guest))?.down,{timeout:15000}).toBe(true);
    await expect.poll(async()=>(await mate(guest))?.alive).toBe(true);
    await shot(host,'1-host-down');
    await pose(guest,{x:far.x,z:far.z+1.6,yaw:0,pitch:-.45});
    await shot(guest,'2-partner-sees-downed');
    await pose(guest,{x:far.x,z:far.z+.9,yaw:0});

    // Down, the hands hold only the sidearm and nothing can be picked up.
    expect((await state(host)).weapon).toBe('pistol');

    // A tap of E throws them over the shoulder; the downed survivor rides with the carrier.
    const guestPeer=(await downed(guest)).me,hostPeer=(await downed(host)).me;
    await tapFor(guest,'TAP CARRY');
    await expect.poll(async()=>(await downed(host)).carrier,{timeout:15000}).toBe(guestPeer);
    await expect.poll(async()=>(await downed(guest)).carrying).toBe(hostPeer);
    await expect(guest.locator('#downTitle')).toHaveText('CARRYING');
    // Carrying: no shooting.
    expect(await guest.evaluate(()=>{HollowTest.action('fire',true);const m=HollowGame.snapshot().input.mouseDown;HollowTest.action('fire',false);return m;})).toBe(false);
    await shot(guest,'3-carrying');
    // The carrier walks off; the carried body follows.
    const to={x:far.x+.6,z:far.z+.9};
    await pose(guest,{x:to.x,z:to.z,yaw:Math.PI/2});
    await expect.poll(async()=>{const s=await state(host);return Math.hypot(s.position.x-to.x,s.position.z-to.z);},{timeout:15000}).toBeLessThan(1);
    await shot(host,'4-carried-view');

    // E again puts them down.
    await tapFor(guest,'PUT DOWN');
    await expect.poll(async()=>(await downed(host)).carrier,{timeout:15000}).toBe(null);
    await expect.poll(async()=>(await downed(guest)).carrying).toBe(null);

    // Holding E beside them lifts them, with a little health.
    await expect.poll(()=>prompt(guest),{timeout:20000}).toContain('HOLD');
    await guest.evaluate(()=>HollowTest.action('interact',true));
    await expect.poll(async()=>(await downed(host)).down,{timeout:150000}).toBe(false);
    await guest.evaluate(()=>HollowTest.action('interact',false));
    expect((await state(host)).health).toBe(30);
    await expect(host.locator('#downHud')).toBeHidden();
    await expect.poll(async()=>(await mate(guest))?.down).toBe(false);

    // The second fall is the last chance; the clock run out, they are dead and spectate.
    expect(await host.evaluate(()=>HollowTest.down('stalker'))).toBe('down');
    await expect(host.locator('#downTitle')).toHaveText('LAST CHANCE');
    await shot(host,'5-last-chance');
    await host.evaluate(()=>HollowTest.bleed(.3));
    await expect.poll(async()=>(await state(host)).state,{timeout:15000}).toBe('spect');
    await expect.poll(async()=>(await mate(guest))?.alive,{timeout:15000}).toBe(false);
  }finally{for(const c of contexts)await c.close();}
});

test('the start is safe ground: a downed survivor carried there steadies and gets up',async({browser})=>{
  test.setTimeout(480000);
  const {contexts,host,guest}=await pair(browser);
  try{
    const start=(await state(host)).position;
    const rooms=(await state(host)).rooms;
    const away=rooms.map(r=>({x:(r.x+Math.floor(r.w/2)+.5)*3,z:(r.z+Math.floor(r.d/2)+.5)*3})).find(p=>Math.hypot(p.x-start.x,p.z-start.z)>12);
    await pose(host,{x:away.x,z:away.z,yaw:0});
    await pose(guest,{x:away.x,z:away.z+.9,yaw:0});
    expect(await host.evaluate(()=>HollowTest.down('stalker'))).toBe('down');
    await expect.poll(async()=>(await mate(guest))?.down,{timeout:15000}).toBe(true);
    await tapFor(guest,'TAP CARRY');
    await expect.poll(async()=>(await downed(host)).carrier,{timeout:15000}).toBeTruthy();
    await pose(guest,{x:start.x,z:start.z,yaw:0});
    await expect.poll(async()=>(await downed(host)).safe,{timeout:15000}).toBeGreaterThan(0);
    await expect(host.locator('#downTitle')).toHaveText('STEADYING');
    await expect.poll(async()=>(await downed(host)).down,{timeout:180000}).toBe(false);
    expect((await state(host)).health).toBe(45);
  }finally{for(const c of contexts)await c.close();}
});

test('on The Eclipse a carrier lays a downed partner in the bed of a pickup, where they steady and ride on',async({browser})=>{
  test.setTimeout(540000);
  const {contexts,host,guest}=await pair(browser,SHOTS?2:1);
  try{
    const eclipse=await host.evaluate(()=>HollowTest.route().route.find(i=>i>0));
    await host.evaluate(i=>HollowTest.coopFloor(i),eclipse);
    for(const page of [host,guest])await expect.poll(async()=>(await state(page)).floor,{timeout:90000}).toBe(eclipse);
    await expect.poll(async()=>(await host.evaluate(()=>HollowTest.vehicles().length)),{timeout:90000}).toBeGreaterThan(0);
    await expect.poll(async()=>(await guest.evaluate(()=>HollowTest.vehicles().length)),{timeout:90000}).toBeGreaterThan(0);
    for(const page of [host,guest])await expect.poll(async()=>(await state(page)).state,{timeout:60000}).toBe('play');
    await host.evaluate(()=>HollowTest.freezeAI(true));await guest.evaluate(()=>HollowTest.freezeAI(true));
    const amb=(await guest.evaluate(()=>HollowTest.vehicles())).find(v=>v.kind==='pickup');
    // Down beside the pickup, out of the start's safe ground.
    await pose(host,{x:amb.x+1,z:amb.z+3,yaw:0});await pose(guest,{x:amb.x+1,z:amb.z+3.8,yaw:0});
    await expect.poll(async()=>(await mate(guest))?.alive,{timeout:15000}).toBe(true);
    expect(await host.evaluate(()=>HollowTest.down('stalker'))).toBe('down');
    await expect.poll(async()=>(await mate(guest))?.down,{timeout:15000}).toBe(true);
    await tapFor(guest,'TAP CARRY');
    await expect.poll(async()=>(await downed(host)).carrier,{timeout:15000}).toBeTruthy();
    // Beside the pickup, E lays them in its open bed.
    await tapFor(guest,'LOAD PICKUP TRUCK');
    await expect.poll(async()=>(await downed(host)).vehicle,{timeout:15000}).toBe(amb.id);
    await expect.poll(async()=>(await downed(guest)).carrying,{timeout:15000}).toBe(null);
    await expect.poll(async()=>(await mate(guest))?.inVehicle,{timeout:15000}).toBe(amb.id);
    if(SHOTS){await guest.evaluate(()=>HollowTest.torch(true));await pose(guest,{x:amb.x-1.2,z:amb.z+4.2,yaw:-.35,pitch:-.28});await guest.waitForTimeout(6000);await shot(guest,'6-loaded-in-pickup');}
    // The pickup's bed is safe ground: they steady, get up and ride on as a passenger. (The Eclipse in two software
    // renderers runs a few frames a second: the steadying is wound on to its last half second.)
    await expect.poll(async()=>(await downed(host)).safe,{timeout:30000}).toBeGreaterThan(0);
    await host.evaluate(()=>HollowTest.steady(6.5));
    await expect.poll(async()=>(await downed(host)).down,{timeout:180000}).toBe(false);
    const ride=await host.evaluate(()=>HollowTest.riding());
    expect(ride&&ride.id).toBe(amb.id);expect(ride.seat).toBeGreaterThan(0);
  }finally{for(const c of contexts)await c.close();}
});
