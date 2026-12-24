// The Eclipse's huge plain between two real browsers: survivors kilometres apart each have the ground, the stones and
// the monsters where they are, and the same ones as their partner when they meet (public/plain/, public/eclipse.js).
const {test,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
let diagnosticPages=[];
test.beforeEach(()=>{diagnosticPages=[];});
test.afterEach(()=>{expect(diagnosticPages.flatMap(page=>page.hollowErrors||[]),'No uncaught game or shader errors').toEqual([]);});
// HOLLOW_SHOTS=dir saves screenshots of each step there (for review); off by default.
const SHOTS=process.env.HOLLOW_SHOTS||'';
async function shot(page,name){if(!SHOTS)return;fs.mkdirSync(SHOTS,{recursive:true});await page.waitForTimeout(600);await page.screenshot({path:path.join(SHOTS,name+'.png')});}

async function ready(page,name){
  page.hollowErrors=[];diagnosticPages.push(page);
  page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(name=>{
    localStorage.setItem('hollow.playerName',name);
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));
  },name);
  await page.goto('/?qa=1&bloodmoon=off&follower=0');await page.waitForFunction(()=>!!window.HollowTest);
}
const state=page=>page.evaluate(()=>HollowGame.snapshot());
const mate=page=>page.evaluate(()=>HollowGame.snapshot().network.partners[0]||null);
const pose=(page,p)=>page.evaluate(p=>{HollowTest.guard();HollowTest.pose(p);},p);
// The living dead within `r` metres of a place, by id, as this browser has them.
const about=(page,p,r=70)=>page.evaluate(([p,r])=>[...HollowTest.eclipse().enemies()].filter(e=>!e.dead&&Math.hypot(e.pos.x-p.x,e.pos.z-p.z)<r).map(e=>({id:e.id,x:e.pos.x,z:e.pos.z})).sort((a,b)=>a.id-b.id),[p,r]);
// What stands round a place, from this browser's own copy of the world: it must not matter who asks.
const ground=(page,p)=>page.evaluate(p=>{const w=HollowTest.eclipse().world,out=[];for(let i=0;i<600;i++){const a=i*2.4,r=2+i*.16,q={x:p.x+Math.cos(a)*r,z:p.z+Math.sin(a)*r};out.push(+w.clear(q.x,q.z,.4));}return out.join('');},p);

test('two survivors four kilometres apart: each has their own ground and dead, and they meet in one world',async({browser})=>{
  test.setTimeout(900000);
  // Each in a browser of their own: a page behind another in the same browser gets no animation frames.
  const other=await browser.browserType().launch(test.info().project.use.launchOptions);
  const contexts=await Promise.all([browser,other].map(b=>b.newContext({viewport:{width:960,height:540},deviceScaleFactor:1})));
  const [host,guest]=await Promise.all(contexts.map(c=>c.newPage()));
  try{
    await ready(host,'Host');await ready(guest,'Mara');
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await guest.locator('#coopBtn').click();await guest.locator('#coopCodeIn').fill(code);await guest.locator('#coopJoinForm button').click();
    await expect(host.locator('#coopPlayers')).toContainText('Mara');
    await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
    for(const page of [host,guest])await expect.poll(async()=>(await state(page)).state,{timeout:240000}).toBe('play');
    for(const page of [host,guest])await expect.poll(async()=>(await state(page)).network.avatars,{timeout:120000}).toBe(1);

    // Mara goes far out, past the edge of anything the host has loaded.
    const near={x:0,z:120,yaw:0},far={x:2600,z:3180,yaw:.4};
    await pose(host,near);await pose(guest,far);
    await expect.poll(async()=>{const m=await mate(host);return Math.round(Math.hypot(m.rawX-far.x,m.rawZ-far.z));},{timeout:60000}).toBeLessThan(3);
    await expect.poll(async()=>{const m=await mate(host);return Math.round(Math.hypot(m.x-far.x,m.z-far.z));},{timeout:60000}).toBeLessThan(3);
    await expect.poll(async()=>{const m=await mate(guest);return Math.round(Math.hypot(m.x-near.x,m.z-near.z));},{timeout:60000}).toBeLessThan(3);
    // She stands on the ground there, and stays where she was put.
    await guest.waitForTimeout(4000);
    const her=(await state(guest)).position;expect(Math.hypot(her.x-far.x,her.z-far.z)).toBeLessThan(6);
    await shot(guest,'far-1-mara-alone');

    // The host runs the dead round both of them: hers rise beside her, four kilometres from the machine that moves them.
    await host.evaluate(p=>{const E=HollowTest.eclipse();for(let i=0;i<3;i++)E.debug.riser('zombie',p,7,12);},far);
    await host.evaluate(p=>{const E=HollowTest.eclipse();for(let i=0;i<2;i++)E.debug.riser('zombie',p,9,14);},near);
    await expect.poll(async()=>(await about(guest,far)).length,{timeout:90000}).toBeGreaterThanOrEqual(3);
    await expect.poll(async()=>(await about(guest,near)).length,{timeout:90000}).toBeGreaterThanOrEqual(2);
    // They come for her (she is out of reach of the host's own eyes), and she sees them come.
    const gap=async()=>{const p=(await state(guest)).position;return Math.min(...(await about(guest,far)).map(e=>Math.hypot(e.x-p.x,e.z-p.z)));};
    await expect.poll(gap,{timeout:120000}).toBeLessThan(4);
    await guest.evaluate(()=>{const p=HollowGame.snapshot().position,e=[...HollowTest.eclipse().enemies()].filter(e=>!e.dead).sort((a,b)=>Math.hypot(a.pos.x-p.x,a.pos.z-p.z)-Math.hypot(b.pos.x-p.x,b.pos.z-p.z))[0];HollowTest.guard();HollowTest.pose({x:p.x,z:p.z,yaw:Math.atan2(-(e.pos.x-p.x),-(e.pos.z-p.z)),pitch:0});});
    await shot(guest,'far-2-mara-and-her-dead');

    // The host comes to her: the same stones stand there for both, and each sees the other.
    const meet={x:far.x+3.2,z:far.z+4.6};
    await pose(host,{...meet,yaw:Math.atan2(-(far.x-meet.x),-(far.z-meet.z))});
    await expect.poll(async()=>{const m=await mate(guest);return Math.round(Math.hypot(m.x-meet.x,m.z-meet.z));},{timeout:60000}).toBeLessThan(3);
    for(const page of [host,guest])await expect.poll(async()=>(await mate(page)).avatar,{timeout:60000}).toBe(true);
    const stands=await ground(host,far);expect(stands).toContain('0');expect(stands).toContain('1');expect(await ground(guest,far)).toBe(stands);
    await shot(host,'far-3-host-finds-mara');
    for(const page of [host,guest])expect((await state(page)).state).toBe('play');
  }finally{await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await other.close().catch(()=>{});}
});
