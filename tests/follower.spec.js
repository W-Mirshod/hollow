'use strict';
// The Follower in the running game (nemesis.js + game.js): it waits, shows itself, strikes after a loud wind-up,
// is driven off by the torch and by gunfire, learns from it, and comes on with the survivor to the next level.
const {test,expect}=require('@playwright/test');

test.setTimeout(240000);
test.use({screenshot:'off',trace:'off'});
let runtimeErrors=[];
test.beforeEach(({page})=>{runtimeErrors=[];page.on('pageerror',error=>runtimeErrors.push(error.message));});
test.afterEach(()=>expect(runtimeErrors,'No uncaught errors').toEqual([]));

async function ready(page){
  await page.addInitScript(()=>{
    localStorage.setItem('hollow.playerName','Blackwater QA');
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0,effects:true}));
  });
  await page.goto('/?qa=1&b1=1');
  await page.waitForFunction(()=>!!window.HollowTest&&!!window.HollowGame);
  await page.locator('#startDarkBtn').click();
  await expect.poll(async()=>(await page.evaluate(()=>HollowGame.snapshot())).state).toBe('play');
}
// A straight run of open cells along z: nine behind the survivor's back (-z) and two ahead of it.
const corridor=page=>page.evaluate(()=>{
  const g=HollowTest.maze(),W=g.length,S=3,open=(x,z)=>x>=0&&z>=0&&x<W&&z<W&&g[z][x]===0;
  for(let z=10;z<W-3;z++)for(let x=1;x<W-1;x++){let ok=true;for(let k=-9;k<=2;k++)if(!open(x,z+k))ok=false;if(ok)return {x:x*S+S/2,z:z*S+S/2};}
  return null;
});
const follower=(page,cmd,arg)=>page.evaluate(([c,a])=>HollowTest.follower(c,a),[cmd,arg]);
const advance=(page,s)=>page.evaluate(s=>{for(let i=0;i<s;i+=.5)HollowTest.advance(Math.min(.5,s-i));},s);

test('it waits on arrival, then shows itself at a distance in plain view',async({page})=>{
  await ready(page);
  let f=await follower(page);
  expect(f.level).toBe('b1');
  expect(f.phase).toBe('dormant');
  expect(f.timer).toBeGreaterThan(40);
  expect(f.visible).toBe(false);
  await page.evaluate(()=>HollowTest.silence());
  const c=await corridor(page);expect(c).not.toBeNull();
  // Facing down the corridor (-z): where it shows itself, the survivor can see it.
  await page.evaluate(c=>{HollowTest.torch(true);HollowTest.pose({x:c.x,z:c.z,yaw:0});},c);
  f=await follower(page,'summon');
  if(f.visible){expect(f.phase).toBe('shadow');expect(Math.hypot(f.x-c.x,f.z-c.z)).toBeGreaterThan(12);}
  else expect(f.phase).toBe('gone'); // nowhere in view to stand: it tries again shortly
});

test('a stalk ends in a loud wind-up and a strike that takes about a third of your health, then it goes away',async({page})=>{
  await ready(page);await page.evaluate(()=>HollowTest.silence());
  const c=await corridor(page);
  await page.evaluate(c=>{HollowTest.torch(false);HollowTest.pose({x:c.x,z:c.z,yaw:0});HollowTest.health(100);},c);
  // Behind the survivor's back (+z is behind when facing -z): within reach.
  // grace:0 ends the arrival grace that silence() stretched out.
  await follower(page,'place',{x:c.x,z:c.z+5,yaw:Math.PI,phase:'stalk',timer:40,grace:0});
  let saw=null;
  for(let i=0;i<20&&!saw;i++){await advance(page,.25);const f=await follower(page);if(f.phase==='windup')saw=f;}
  expect(saw,'it winds up before striking').not.toBeNull();
  expect((await page.evaluate(()=>HollowGame.snapshot())).health).toBe(100);
  // (A health pack under foot could heal the blow straight back: the lowest health seen is what the strike took.)
  const low=await page.evaluate(()=>{let low=100;for(let i=0;i<20;i++){HollowTest.advance(.1);low=Math.min(low,HollowGame.snapshot().health);}return low;});
  expect(low).toBeLessThan(100);
  expect(low).toBeGreaterThan(55);
  const f=await follower(page);
  expect(f.strikes).toBe(1);
  expect(['flee','gone']).toContain(f.phase);
});

test('a torch held on it drives it off, and twice teaches it to stand the light longer',async({page})=>{
  await ready(page);await page.evaluate(()=>HollowTest.silence());
  await follower(page,'reset');
  const c=await corridor(page);
  for(let round=0;round<2;round++){
    await page.evaluate(c=>{HollowTest.torch(true);HollowTest.pose({x:c.x,z:c.z,yaw:0});HollowTest.health(100);HollowTest.advance(.1);},c);
    await follower(page,'place',{x:c.x,z:c.z-9,yaw:0,phase:'stalk',timer:40});
    await advance(page,2);
    expect((await follower(page)).phase).toBe('flee');
  }
  const f=await follower(page);
  expect(f.tactics.light).toBe(2);
  expect(f.adaptations).toContain('shade');
});

test('gunfire drives it off, and it can be shot from the survivor\'s gun',async({page})=>{
  await ready(page);await page.evaluate(()=>HollowTest.silence());
  await follower(page,'reset');
  const c=await corridor(page);
  await page.evaluate(c=>{HollowTest.arm(['rifle','pistol'],'rifle');HollowTest.torch(false);HollowTest.pose({x:c.x,z:c.z,yaw:0,pitch:0});},c);
  await follower(page,'place',{x:c.x,z:c.z-8,yaw:0,phase:'shadow',timer:60});
  const before=(await follower(page)).hp;
  // Aim straight down the corridor at it (eye height to its chest), and fire one round at a time.
  let f=null;
  for(let i=0;i<30;i++){
    f=await page.evaluate(c=>{const T=HollowTest,n=T.follower();T.pose({x:c.x,z:c.z,yaw:Math.atan2(-(n.x-c.x),-(n.z-c.z)),pitch:0});T.action('fire',true);T.advance(.05);T.action('fire',false);T.advance(.3);return T.follower();},c);
    if(f.phase==='flee')break;
  }
  expect(f.hp).toBeLessThan(before);
  expect(f.phase).toBe('flee');
  expect(f.tactics.gun).toBe(1);
});

test('what it learns is kept on the device and goes on with the survivor to the next level',async({page})=>{
  await ready(page);await page.evaluate(()=>HollowTest.silence());
  await follower(page,'reset');
  const c=await corridor(page);
  // Twenty seconds crouched still in the dark in one place: a hiding place it will remember.
  await page.evaluate(c=>{HollowTest.torch(false);HollowTest.pose({x:c.x,z:c.z,yaw:0});},c);
  await page.evaluate(()=>HollowTest.action('crouch',true));
  await advance(page,20);
  await page.evaluate(()=>HollowTest.action('crouch',false));
  let f=await follower(page);
  expect(f.spots.length).toBeGreaterThan(0);
  expect(Math.hypot(f.spots[0].x-c.x,f.spots[0].z-c.z)).toBeLessThan(2);
  await follower(page,'teach','hide');await follower(page,'teach','hide');
  await page.evaluate(()=>HollowTest.onward());
  f=await follower(page);
  expect(f.level).not.toBe('b1');
  expect(f.phase).toBe('dormant');
  expect(f.adaptations).toContain('sniff');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('hollow.follower.v1')));
  expect(saved.levels.b1.spots.length).toBeGreaterThan(0);
  expect(saved.tactics.hide).toBe(2);
});

test('co-op: the host runs it, a guest sees it, is struck by it on their own machine and can shoot it',async({browser})=>{
  test.setTimeout(600000);
  const contexts=await Promise.all([0,1].map(()=>browser.newContext({viewport:{width:800,height:520}})));
  const [host,guest]=await Promise.all(contexts.map(context=>context.newPage()));
  const errors=[];
  try{
    for(const [page,name] of [[host,'Host'],[guest,'Guest']]){
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(name=>{localStorage.setItem('hollow.playerName',name);localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));},name);
      await page.goto('/?qa=1&b1=1');await page.waitForFunction(()=>!!window.HollowTest);
    }
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await guest.locator('#coopBtn').click();await guest.locator('#coopCodeIn').fill(code);await guest.locator('#coopJoinForm button').click();
    await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
    for(const page of [host,guest])await expect.poll(async()=>(await page.evaluate(()=>HollowGame.snapshot())).state,{timeout:60000}).toBe('play');
    await host.evaluate(()=>HollowTest.silence());
    const c=await corridor(host);
    // The host stands out of the way; the guest stands in the corridor, the Follower behind them.
    await host.evaluate(c=>HollowTest.pose({x:c.x,z:c.z-24,yaw:Math.PI}),c);
    await guest.evaluate(c=>{HollowTest.torch(false);HollowTest.pose({x:c.x,z:c.z,yaw:0});HollowTest.health(100);},c);
    await expect.poll(async()=>(await host.evaluate(()=>HollowGame.snapshot())).network.partners[0]?.alive,{timeout:30000}).toBe(true);
    // The guest's arrival grace (ten seconds of their own game time) has to run out first.
    await expect.poll(async()=>(await guest.evaluate(()=>HollowTest.follower())).grace,{timeout:180000}).toBe(0);
    // (Placed again until the host has the guest's new position: it then goes for the guest, the nearer one.)
    await expect.poll(async()=>(await host.evaluate(c=>HollowTest.follower('place',{x:c.x,z:c.z+4,yaw:Math.PI,phase:'stalk',timer:120}),c)).victim,{timeout:30000}).not.toBe('local');
    // The guest draws it from the host's frames.
    await expect.poll(async()=>(await guest.evaluate(()=>HollowTest.follower()))?.net?.visible,{timeout:30000}).toBe(true);
    // And takes the strike on their own machine (the lowest health seen: a pack under foot may heal it back).
    let low=100;
    await expect.poll(async()=>{const h=await guest.evaluate(()=>HollowGame.snapshot().health);low=Math.min(low,h);
      await guest.evaluate(c=>{HollowTest.pose({x:c.x,z:c.z,yaw:0});},c);return low;},{timeout:240000,intervals:[250]}).toBeLessThan(100);
    expect(low).toBeGreaterThan(55);
    expect((await host.evaluate(()=>HollowTest.follower())).strikes).toBeGreaterThan(0);
    // A guest's rounds hurt it on the host.
    // (Held still where it stands: clawing at a hiding place, for as long as the test needs.)
    await host.evaluate(c=>HollowTest.follower('place',{x:c.x,z:c.z-6,yaw:0,phase:'scratch',timer:300}),c);
    await expect.poll(async()=>(await guest.evaluate(()=>HollowTest.follower()))?.net?.phase,{timeout:30000}).toBe('scratch');
    await guest.waitForTimeout(1500);
    await guest.evaluate(c=>{const T=HollowTest;T.arm(['rifle','pistol'],'rifle');const n=T.follower().net;T.pose({x:c.x,z:c.z,yaw:Math.atan2(-(n.x-c.x),-(n.z-c.z)),pitch:0});T.action('fire',true);},c);
    await guest.waitForTimeout(1200);
    await guest.evaluate(()=>HollowTest.action('fire',false));
    await expect.poll(async()=>(await host.evaluate(()=>HollowTest.follower())).hp,{timeout:30000}).toBeLessThan(60);
  }finally{await Promise.all(contexts.map(context=>context.close()));}
  expect(errors).toEqual([]);
});
