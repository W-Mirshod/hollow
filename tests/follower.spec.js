'use strict';
// The Follower in the running game (nemesis.js + game.js): it waits, shows itself, strikes after a loud wind-up,
// is driven off by the torch and by gunfire, learns from it, comes on with the survivor to the next level, and dies of
// ten shots to the head on any of them.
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

test('aiming at it (the old torch beam) drives it off, and twice teaches it to stand the light longer',async({page})=>{
  await ready(page);await page.evaluate(()=>HollowTest.silence());
  await follower(page,'reset');
  const c=await corridor(page);
  for(let round=0;round<2;round++){
    await page.evaluate(c=>{HollowTest.action('aim',true);HollowTest.pose({x:c.x,z:c.z,yaw:0});HollowTest.health(100);HollowTest.advance(.1);},c);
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

// One round from `me` at its head where it is this moment ('body': at its belly). Returns its state after.
const shoot=(page,me,where='head')=>page.evaluate(([me,where])=>{
  const T=HollowTest,f=T.follower(),at=where==='head'?f.head:{x:f.x,y:1.1,z:f.z},dx=at.x-me.x,dz=at.z-me.z;
  T.arm(['marksman'],'marksman');T.pose({x:me.x,z:me.z,yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(at.y-1.6,Math.hypot(dx,dz))});
  T.action('fire',true);T.advance(.05);T.action('fire',false);T.advance(.55);return T.follower();
},[me,where]);

for(const nth of [1,2,3,4,5])test(`ten shots to the head kill it, map ${nth} of 5; its body stays there, and it is gone for the rest of the run`,async({page})=>{
  test.setTimeout(600000);
  await ready(page);
  const floors=await page.evaluate(()=>[...HollowTest.route().route,HollowTest.cityIndex()].filter((f,i,all)=>f>=0&&all.indexOf(f)===i));
  expect(floors).toHaveLength(5);
  const floor=floors[nth-1];
  await page.evaluate(floor=>{HollowTest.follower('reset');HollowTest.floor(floor);},floor);
  await page.waitForFunction(()=>{const T=HollowTest,id=T.follower().level,w=id==='b1'?{loaded:true}:T.route().ossuary===HollowGame.snapshot().floor?T.ossuary():T.cityIndex()===HollowGame.snapshot().floor?T.city():/heart/.test(id)?T.heart():T.eclipse();
    return HollowGame.snapshot().state==='play'&&w&&w.loaded!==false&&T.follower().head;},null,{timeout:300000});
  const level=(await follower(page)).level;
  await page.evaluate(()=>{HollowTest.silence();HollowTest.torch(false);HollowTest.advance(3);});
  const me=await page.evaluate(()=>HollowTest.me());
  // Somewhere in the open near where one starts: the first way round in which a round meets its head.
  let f=null,at=null;
  for(let k=0;k<16&&!at;k++){
    const a=k*Math.PI/8,p={x:me.x-Math.sin(a)*6,z:me.z-Math.cos(a)*6};
    await follower(page,'place',{...p,yaw:a,phase:'scratch',timer:600});await advance(page,.4);
    f=await shoot(page,me);if(f.heads===1)at=p;
  }
  expect(at,`${level}: somewhere to shoot it in the head`).not.toBeNull();
  // It takes any number of rounds in the body, and at most runs from them.
  for(let i=0;i<3;i++){await follower(page,'place',{...at,phase:'scratch',timer:600});await advance(page,.4);f=await shoot(page,me,'body');}
  expect(f.heads,level).toBe(1);expect(f.dead,level).toBe(false);
  for(let n=2;n<=9;n++){
    await follower(page,'place',{...at,phase:'scratch',timer:600});await advance(page,.4);f=await shoot(page,me);
    expect(f.heads,`${level}: shot ${n}`).toBe(n);expect(f.dead,level).toBe(false);
    if(n===5)expect(await page.locator('#msg').textContent()).toBe('HEAD 5/10');
  }
  const kills=await page.evaluate(()=>HollowGame.snapshot().dopamine?.kills??0);
  f=await shoot(page,me);
  expect(f.heads,level).toBe(10);expect(f.dead,level).toBe(true);expect(f.phase,level).toBe('dead');
  expect(await page.evaluate(()=>HollowGame.snapshot().dopamine?.kills??1),`${level}: it counts as a kill`).toBeGreaterThan(kills);
  await advance(page,3);
  // Minutes later it still lies there; nothing brings it back, here or on the next level.
  await advance(page,120);
  f=await follower(page,'summon');
  expect(f.phase,level).toBe('dead');expect(f.drawn,level).toBe(true);
  expect((await page.evaluate(()=>HollowGame.snapshot())).health,level).toBe(100);
  await page.evaluate(()=>HollowTest.floor(0));await advance(page,60);
  f=await follower(page);
  expect(f.phase).toBe('dead');expect(f.visible).toBe(false);expect(f.drawn).toBe(false);
});

test('the head count is kept on a retry and a reload, and a new run starts from none',async({page})=>{
  await ready(page);await page.evaluate(()=>HollowTest.silence());await follower(page,'reset');
  await page.waitForFunction(()=>HollowTest.follower().head,null,{timeout:120000});
  const c=await corridor(page);
  await page.evaluate(()=>HollowTest.torch(false));
  for(let n=1;n<=3;n++){await follower(page,'place',{x:c.x,z:c.z-6,yaw:0,phase:'scratch',timer:600});await advance(page,.3);expect((await shoot(page,c)).heads).toBe(n);}
  expect(await page.evaluate(()=>localStorage.getItem('hollow.follower.heads'))).toBe('3');
  // On to the next level, and in again after a reload: Continue keeps the count, a new run does not.
  await page.evaluate(()=>HollowTest.onward());expect((await follower(page)).heads).toBe(3);
  await page.reload();await page.waitForFunction(()=>!!window.HollowTest);
  await page.locator('#continueBtn').click();
  await expect.poll(async()=>(await page.evaluate(()=>HollowGame.snapshot())).state,{timeout:120000}).toBe('play');
  expect((await follower(page)).heads).toBe(3);
  await page.reload();await page.waitForFunction(()=>!!window.HollowTest);
  await page.locator('#startDarkBtn').click();
  await expect.poll(async()=>(await page.evaluate(()=>HollowGame.snapshot())).state).toBe('play');
  expect((await follower(page)).heads).toBe(0);
  expect(await page.evaluate(()=>localStorage.getItem('hollow.follower.heads'))).toBe('0');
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

// Two survivors in one room, each in a browser of their own (a page behind another gets no animation frames).
async function pair(browser,run){
  const other=await browser.browserType().launch(test.info().project.use.launchOptions);
  const contexts=await Promise.all([browser,other].map(b=>b.newContext({viewport:{width:480,height:300}}))),[host,guest]=await Promise.all(contexts.map(c=>c.newPage())),errors=[];
  try{
    for(const [page,name] of [[host,'Host'],[guest,'Guest']]){
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(name=>{localStorage.setItem('hollow.playerName',name);localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));},name);
      // (window.__silentUntil: until then nothing this browser sends arrives, as when the connection stutters)
      await page.addInitScript(()=>{const send=WebSocket.prototype.send;window.__silentUntil=0;WebSocket.prototype.send=function(data){if(performance.now()<window.__silentUntil&&/"t":"(emit|presence)"/.test(data))return;return send.call(this,data);};});
      await page.goto('/?qa=1&b1=1');await page.waitForFunction(()=>!!window.HollowTest);
    }
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await guest.locator('#coopBtn').click();await guest.locator('#coopCodeIn').fill(code);await guest.locator('#coopJoinForm button').click();
    await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
    for(const page of [host,guest])await expect.poll(async()=>(await page.evaluate(()=>HollowGame.snapshot())).state,{timeout:60000}).toBe('play');
    await run(host,guest);
  }finally{await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await other.close().catch(()=>{});}
  expect(errors).toEqual([]);
}

test('co-op: the host runs it, a guest sees it, is struck by it on their own machine and can shoot it',async({browser})=>{
  test.setTimeout(600000);
  await pair(browser,async(host,guest)=>{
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
      // (On a slow machine its blow can fall short on the guest's screen, and then it runs: it is put back for another.)
      await host.evaluate(c=>{if(/flee|gone/.test(HollowTest.follower().phase))HollowTest.follower('place',{x:c.x,z:c.z+4,yaw:Math.PI,phase:'stalk',timer:120});},c);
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
  });
});

test('co-op: head shots of both count together, and it falls for both',async({browser})=>{
  test.setTimeout(400000);
  await pair(browser,async(host,guest)=>{
    for(const page of [host,guest])await page.evaluate(()=>{HollowTest.silence();HollowTest.torch(false);});
    const c=await corridor(host);
    await host.evaluate(c=>HollowTest.pose({x:c.x,z:c.z+3,yaw:0}),c);
    // Nine on the host's side of the count; the tenth is the guest's own round.
    await host.evaluate(c=>{HollowTest.follower('place',{x:c.x,z:c.z-6,yaw:0,phase:'scratch',timer:300});for(let i=0;i<9;i++)HollowTest.follower('head');},c);
    await guest.waitForFunction(()=>HollowTest.follower()?.net?.heads===9&&HollowTest.follower().head,null,{timeout:60000});
    await expect.poll(async()=>{
      await host.evaluate(c=>{if(!HollowTest.follower().dead)HollowTest.follower('place',{x:c.x,z:c.z-6,yaw:0,phase:'scratch',timer:300});},c);
      await guest.evaluate(c=>{const T=HollowTest,h=T.follower().head,dx=h.x-c.x,dz=h.z-c.z;T.arm(['marksman'],'marksman');T.pose({x:c.x,z:c.z,yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(h.y-1.6,Math.hypot(dx,dz))});T.action('fire',true);},c);
      await guest.waitForTimeout(700);await guest.evaluate(()=>HollowTest.action('fire',false));
      return (await host.evaluate(()=>HollowTest.follower())).dead;
    },{timeout:120000}).toBe(true);
    for(const page of [host,guest])await expect.poll(async()=>{const f=await page.evaluate(()=>HollowTest.follower());return f.dead&&f.drawn;},{timeout:30000}).toBe(true);
    expect(await guest.evaluate(()=>HollowGame.snapshot().dopamine.kills),'the kill is the guest\'s, who fired the last one').toBe(1);
    expect(await host.evaluate(()=>HollowGame.snapshot().dopamine.kills)).toBe(0);
  });
});

// The Follower on the guest's screen, `heads` shots to the head behind it.
async function shotBefore(host,guest,heads){
  for(const page of [host,guest])await page.evaluate(()=>{HollowTest.silence();HollowTest.torch(false);});
  const c=await corridor(host);
  await host.evaluate(({c,heads})=>{HollowTest.pose({x:c.x,z:c.z+3,yaw:0});HollowTest.follower('place',{x:c.x,z:c.z-6,yaw:0,phase:'scratch',timer:600});for(let i=0;i<heads;i++)HollowTest.follower('head');},{c,heads});
  await guest.evaluate(c=>HollowTest.pose({x:c.x,z:c.z,yaw:0}),c);
  await guest.waitForFunction(n=>HollowTest.follower()?.net?.heads===n&&HollowTest.follower().drawn,heads,{timeout:60000});
}
// The guest's own round meets its head, and nothing the guest sends in the next `ms` arrives.
const shotUnheard=(guest,ms)=>guest.evaluate(ms=>{window.__silentUntil=performance.now()+ms;HollowTest.follower('shot');},ms);

test('co-op: a head shot fired while the connection stutters still counts, and so does its kill',async({browser})=>{
  test.setTimeout(400000);
  await pair(browser,async(host,guest)=>{
    await shotBefore(host,guest,9);
    await shotUnheard(guest,3000);
    // By the time the host hears of it, the Follower has got out of sight there.
    await host.evaluate(()=>HollowTest.follower('banish'));
    await guest.waitForTimeout(1000);expect((await host.evaluate(()=>HollowTest.follower())).heads).toBe(9);
    for(const page of [host,guest])await expect.poll(async()=>(await page.evaluate(()=>HollowTest.follower())).dead,{timeout:20000}).toBe(true);
    expect(await guest.evaluate(()=>HollowGame.snapshot().dopamine.kills)).toBe(1);
    expect(await host.evaluate(()=>HollowGame.snapshot().dopamine.kills)).toBe(0);
  });
});

test('co-op: when the host leaves, the count goes on, with the shot it never heard of',async({browser})=>{
  test.setTimeout(400000);
  await pair(browser,async(host,guest)=>{
    await shotBefore(host,guest,3);
    await guest.evaluate(()=>HollowTest.follower('shot'));
    await expect.poll(async()=>(await guest.evaluate(()=>HollowTest.follower())).net?.heads,{timeout:20000}).toBe(4);
    await shotUnheard(guest,3000);
    await host.close();
    await expect.poll(async()=>(await guest.evaluate(()=>HollowGame.snapshot())).network.role,{timeout:40000}).toBe('host');
    await guest.waitForTimeout(1000);
    expect((await guest.evaluate(()=>HollowTest.follower())).heads).toBe(5);
  });
});
