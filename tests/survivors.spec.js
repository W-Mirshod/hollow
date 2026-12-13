// Partner bodies (public/survivors.js) in the running game: a QA stand-in dressed in the rigged operator and driven
// through each move, the procedural fallback, and a real co-op partner seen going down and carried.
const {test,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');

test.use({screenshot:'off',trace:'off'});
// HOLLOW_SHOTS=dir saves a screenshot of each step there (for review); off by default.
const SHOTS=process.env.HOLLOW_SHOTS||'';
async function shot(page,name){if(!SHOTS)return;fs.mkdirSync(SHOTS,{recursive:true});await page.screenshot({path:path.join(SHOTS,name+'.png'),timeout:240000});}

function watch(page){
  page.hollowErrors=[];
  page.on('pageerror',error=>page.hollowErrors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')page.hollowErrors.push(message.text());});
}
async function start(page,query=''){
  watch(page);
  await page.addInitScript(()=>{
    localStorage.setItem('hollow.playerName','Survivor QA');
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:true,sensitivity:1,volume:0,effects:true}));
  });
  await page.goto('/?qa=1&b1=1'+query);
  await page.waitForFunction(()=>!!window.HollowTest&&!!window.HollowGame);
  await page.locator('#startDarkBtn').click();
  await expect.poll(()=>page.evaluate(()=>HollowGame.snapshot().state)).toBe('play');
  await page.evaluate(()=>{HollowTest.drama('skip');HollowTest.silence();HollowTest.torch(true);});
}
// The stand-in 2.6 m in front of the survivor's eyes, facing them; input merges into what it already has.
const stand=(page,input)=>page.evaluate(input=>{const s=HollowTest.me(),f=[-Math.sin(s.yaw),-Math.cos(s.yaw)];
  return HollowTest.survivor({rig:0,x:s.x+f[0]*2.6,z:s.z+f[1]*2.6,yaw:s.yaw+Math.PI,...input});},input);
const body=page=>page.evaluate(()=>HollowTest.survivor({rig:0}));
// Head height over the stand-in's feet.
const headY=b=>b.head[1];

test('a partner wears the rigged operator: walks, backpedals, is thrown down, gets up, is carried, sits, drives and dies',async({page})=>{
  test.setTimeout(600000);
  await start(page);
  const first=await stand(page,{});
  expect(first.files.lite,'the low tier loads the lite bodies').toBe(true);
  await expect.poll(async()=>(await body(page)).ready,{timeout:180000}).toBe(true);
  let b=await body(page);
  expect(b.files).toMatchObject({loaded:true,failed:false});
  expect(b.files.clips).toEqual(expect.arrayContaining(['idle','walk','jog','sprint','knockback','downed','getUp','death','dead','sit','drive','kneel']));
  expect(headY(b),'standing: head at a grown-up\'s height').toBeGreaterThan(1.45);
  await expect.poll(async()=>(await body(page)).grip,{timeout:60000,message:'the rifle in both hands'}).toBeGreaterThan(.9);
  await shot(page,'1-standing');

  // Walking: the stride phase runs forward; backing off, it runs backwards.
  await stand(page,{vz:1.4});
  const p0=(await body(page)).phase;
  await expect.poll(async()=>{const d=await body(page);return d.dir===1&&Math.abs(d.phase-p0)>.05;},{timeout:60000}).toBe(true);
  await page.evaluate(()=>{const s=HollowTest.me();HollowTest.survivor({rig:0,vx:-Math.sin(s.yaw)*1.4,vz:-Math.cos(s.yaw)*1.4});});
  await expect.poll(async()=>(await body(page)).dir,{timeout:60000}).toBe(-1);
  await stand(page,{vx:0,vz:0});

  // Out of sight (behind the camera, no shadows on low), the body steps a few times a second, not every frame.
  const rate=()=>page.evaluate(async()=>{const f0=HollowGame.snapshot().performance.frames,b0=HollowTest.survivor({rig:0}).frames;
    await new Promise(r=>{const tick=()=>HollowGame.snapshot().performance.frames-f0>=12?r():setTimeout(tick,50);tick();});
    return (HollowTest.survivor({rig:0}).frames-b0)/(HollowGame.snapshot().performance.frames-f0);});
  expect(await rate(),'in view: a step every frame').toBeGreaterThan(.8);
  await page.evaluate(()=>{const s=HollowTest.me();HollowTest.pose({x:s.x,z:s.z,yaw:s.yaw+Math.PI});});
  expect(await rate(),'unseen: a step every few frames').toBeLessThan(.5);
  await page.evaluate(()=>{const s=HollowTest.me();HollowTest.pose({x:s.x,z:s.z,yaw:s.yaw+Math.PI});});
  expect(await rate(),'back in view').toBeGreaterThan(.8);

  // Down: thrown off the feet, then lying.
  await stand(page,{down:true});
  await expect.poll(async()=>(await body(page)).move,{timeout:60000}).toBe('fall');
  await expect.poll(async()=>{const d=await body(page);return d.pose==='down'&&!d.move&&headY(d)<.45;},{timeout:120000}).toBe(true);
  b=await body(page);
  expect(b.grip,'the rifle is put away').toBeLessThan(.1);
  await shot(page,'2-down');
  // Revived: gets up into the ground clips.
  await stand(page,{down:false});
  await expect.poll(async()=>(await body(page)).move,{timeout:60000}).toBe('rise');
  await expect.poll(async()=>{const d=await body(page);return !d.move&&d.pose===''&&headY(d)>1.45;},{timeout:120000}).toBe(true);

  // Carried face down across a carrier's shoulders: the body's middle at the shoulder point (the avatar's spot).
  await page.evaluate(()=>{const s=HollowTest.me(),f=[-Math.sin(s.yaw),-Math.cos(s.yaw)];HollowTest.survivor({rig:0,x:s.x+f[0]*2.6,y:1.32,z:s.z+f[1]*2.6,down:true,carried:true});});
  await expect.poll(async()=>{const d=await body(page);return d.pose==='carried'&&(d.weights.carried||0)>.95;},{timeout:120000}).toBe(true);
  b=await body(page);
  expect(b.hips[1],'hips just over the shoulder point').toBeGreaterThan(1.32);
  expect(b.hips[1]).toBeLessThan(1.7);
  expect(b.head[1],'the head hangs down the far side').toBeLessThan(b.hips[1]);
  await shot(page,'3-carried');

  // Seated: hips on the seat mark (seat at 0.78 m: the body's root sits SEAT_DROP below it), the rifle kept; driving puts it away.
  await stand(page,{y:.36,down:false,carried:false,seat:'sit'});
  await expect.poll(async()=>{const d=await body(page);return d.pose==='sit'&&(d.weights.sit||0)>.95;},{timeout:120000}).toBe(true);
  b=await body(page);
  expect(Math.abs(b.hips[1]-.9),'hips on the seat').toBeLessThan(.08);
  expect(b.grip).toBeGreaterThan(.5);
  await stand(page,{seat:'drive'});
  await expect.poll(async()=>{const d=await body(page);return d.pose==='drive'&&d.grip<.1;},{timeout:120000}).toBe(true);
  await stand(page,{y:0,seat:''});
  await expect.poll(async()=>(await body(page)).pose,{timeout:60000}).toBe('');

  // Death: a fall that ends lying.
  await stand(page,{dead:true});
  await expect.poll(async()=>(await body(page)).move,{timeout:60000}).toBe('die');
  await expect.poll(async()=>headY(await body(page))<.5,{timeout:180000}).toBe(true);
  await shot(page,'4-dead');

  // One body's animation costs little main-thread time (logged for the record; software rendering, a slow machine).
  const bench=(await page.evaluate(()=>HollowTest.survivor({rig:0,dead:false,bench:200}))).bench;
  console.log(`survivor body: ${bench.toFixed(3)} ms per animation step`);
  expect(bench).toBeLessThan(8);
  expect(page.hollowErrors,'No console errors').toEqual([]);
});

test('with ?survivors=0 partners keep the procedural body and nothing is downloaded',async({page})=>{
  test.setTimeout(240000);
  const glb=[];page.on('request',r=>{if(r.url().includes('/models/survivors/'))glb.push(r.url());});
  await start(page,'&survivors=0');
  await stand(page,{vz:1.2});
  await page.waitForTimeout(3000);
  const b=await body(page);
  expect(b.ready).toBe(false);
  expect(b.files).toBe(null);
  expect((await page.evaluate(()=>HollowGame.snapshot().survivors))).toBe(null);
  expect(glb).toEqual([]);
  expect(page.hollowErrors,'No console errors').toEqual([]);
});

test('a co-op partner is seen in the rigged body, going down and carried across the shoulders',async({browser})=>{
  test.setTimeout(600000);
  // Each survivor in a browser of their own (a page behind another gets no animation frames).
  const other=await browser.browserType().launch(test.info().project.use.launchOptions);
  const contexts=await Promise.all([browser,other].map(b=>b.newContext({viewport:{width:960,height:600}})));
  const [host,guest]=await Promise.all(contexts.map(c=>c.newPage()));
  try{
    for(const [page,name] of [[host,'Host'],[guest,'Mara']]){
      watch(page);
      await page.addInitScript(name=>{localStorage.setItem('hollow.playerName',name);
        localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));},name);
      await page.goto('/?qa=1&b1=1');await page.waitForFunction(()=>!!window.HollowTest);
    }
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await guest.locator('#coopBtn').click();await guest.locator('#coopCodeIn').fill(code);await guest.locator('#coopJoinForm button').click();
    await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
    for(const page of [host,guest])await expect.poll(()=>page.evaluate(()=>HollowGame.snapshot().state),{timeout:60000}).toBe('play');
    await host.evaluate(()=>{HollowTest.silence();HollowTest.freezeAI(true);});
    const partner=page=>page.evaluate(()=>(HollowGame.snapshot().survivors?.partners||[])[0]||null);
    // Each sees the other dressed once the files are in and compiled.
    for(const page of [host,guest])await expect.poll(async()=>(await partner(page))?.ready,{timeout:240000}).toBe(true);
    // Away from the start (safe ground) so a blow downs instead of steadying.
    const rooms=(await host.evaluate(()=>HollowGame.snapshot().rooms));
    const far=rooms.map(r=>({x:(r.x+Math.floor(r.w/2)+.5)*3,z:(r.z+Math.floor(r.d/2)+.5)*3})).sort((a,b)=>Math.hypot(b.x-16.5,b.z-52)-Math.hypot(a.x-16.5,a.z-52))[0];
    await host.evaluate(p=>HollowTest.pose(p),{x:far.x,z:far.z,yaw:0});await guest.evaluate(p=>HollowTest.pose(p),{x:far.x,z:far.z+.9,yaw:0});
    expect(await host.evaluate(()=>HollowTest.down('stalker'))).toBe('down');
    // The guest sees the host thrown down and lying.
    await expect.poll(async()=>(await partner(guest))?.pose,{timeout:60000}).toBe('down');
    await expect.poll(async()=>{const d=await partner(guest);return !!d&&!d.move&&d.head[1]<.45;},{timeout:180000}).toBe(true);
    await guest.evaluate(p=>HollowTest.pose(p),{x:far.x,z:far.z+2.2,yaw:0,pitch:-.45});
    await shot(guest,'5-coop-partner-down');
    // The guest lifts them: across the guest's shoulders as both machines draw it.
    await guest.evaluate(p=>HollowTest.pose(p),{x:far.x,z:far.z+.9,yaw:0});
    await expect.poll(()=>guest.evaluate(()=>document.getElementById('interactionPrompt').textContent),{timeout:20000}).toContain('TAP CARRY');
    await guest.evaluate(()=>{HollowTest.action('interact',true);HollowTest.action('interact',false);});
    await expect.poll(async()=>(await partner(guest))?.pose,{timeout:60000}).toBe('carried');
    const d=await partner(guest);
    expect(d.hips[1],'over the carrier\'s shoulders').toBeGreaterThan(1.2);
    for(const page of [host,guest])expect(page.hollowErrors,'No console errors').toEqual([]);
  }finally{await Promise.all(contexts.map(c=>c.close()));await other.close();}
});
