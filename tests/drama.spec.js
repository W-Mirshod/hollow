// Drama (public/drama.js) in the running game: the establishing shot, skipping it, reduced motion, and each moment
// (going down, near death, adrenaline, a near miss, a first sighting, dread, a boss falling) through game.js's hooks.
const {test,expect}=require('@playwright/test');
const {CELL}=require('../public/systems');

test.setTimeout(240000);
test.use({screenshot:'off',trace:'off'});

let errors=[];
test.beforeEach(({page})=>{
  errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
});
test.afterEach(()=>expect(errors,'No console errors').toEqual([]));

async function start(page,query='',settings={}){
  await page.addInitScript(settings=>{
    localStorage.setItem('hollow.playerName','Drama QA');
    localStorage.setItem('hollow.settings',JSON.stringify(settings));
  },{quality:'low',motion:true,sensitivity:1,volume:0,effects:true,...settings});
  await page.goto('/?qa=1&b1=1'+query);
  await page.waitForFunction(()=>!!window.HollowTest&&!!window.HollowGame);
  await page.locator('#startDarkBtn').click();
  await expect.poll(()=>page.evaluate(()=>HollowGame.snapshot().state)).toBe('play');
}
const drama=page=>page.evaluate(()=>HollowGame.snapshot().drama);
const gap=d=>Math.hypot(d.camera.x-d.eye.x,d.camera.y-d.eye.y,d.camera.z-d.eye.z);
const cues=(page,cue)=>page.evaluate(cue=>HollowGame.snapshot().audioLog.filter(e=>e.src==='player'&&e.cue===cue).length,cue);
const page2d=page=>page.evaluate(()=>({bars:Number(getComputedStyle(document.getElementById('cineBars')).getPropertyValue('--bars')),
  cinematic:document.body.classList.contains('cinematic'),title:document.getElementById('dramaTitle').classList.contains('on'),
  name:document.getElementById('dramaName').textContent,sub:document.getElementById('dramaSub').textContent}));
// Lets the intro run out (or skips it) so a test starts from the survivor's own view.
async function settled(page){
  await page.evaluate(()=>HollowTest.drama('skip'));
  await expect.poll(async()=>(await drama(page)).intro.on,{timeout:60000}).toBe(false);
}

test('a QA session stays quiet: no establishing shot and nothing fires by itself',async({page})=>{
  await start(page);
  await page.waitForTimeout(1500);
  const d=await drama(page);
  expect(d).toMatchObject({auto:false,bars:0,locked:false,title:false,timeScale:1});
  expect(d.intro.count).toBe(0);
  expect(d.counts).toEqual({miss:0,reveal:0,climax:0,adrenaline:0});
  expect(gap(d)).toBeLessThan(.35);
  expect(await page2d(page)).toMatchObject({bars:0,cinematic:false,title:false});
});

test('the first level opens on an establishing shot under bars and a title, input held; a key rushes it into the eyes',async({page})=>{
  await start(page,'&drama=1');
  await page.evaluate(()=>HollowTest.silence());
  // Early in the shot: the camera is well behind and above the eyes, the gun is away, the HUD is under the bars.
  await expect.poll(async()=>{const d=await drama(page);return d.intro.on&&d.intro.progress>.12&&d.intro.progress<.5;},{timeout:60000}).toBe(true);
  const mid=await drama(page),flat=await page2d(page);
  expect(mid.intro).toMatchObject({on:true,code:'B1',name:'BLACKWATER WARD',count:1,skipped:false});
  expect(mid.locked).toBe(true);
  expect(mid.cine.weight).toBeGreaterThan(.9);
  expect(gap(mid),'the camera starts away from the eyes').toBeGreaterThan(.8);
  expect(mid.camera.y-mid.eye.y,'and above them').toBeGreaterThan(.2);
  expect(mid.rigVisible).toBe(false);
  expect(flat.bars).toBeGreaterThan(.9);
  expect(flat).toMatchObject({cinematic:true,title:true,name:'BLACKWATER WARD',sub:'Recover three fuses.'});
  const before=await page.evaluate(()=>HollowGame.snapshot().position);
  // Any key: the shot rushes on and the press is swallowed (Space would otherwise jump).
  await page.keyboard.press('Space');
  await expect.poll(async()=>(await drama(page)).intro.on,{timeout:30000}).toBe(false);
  const after=await drama(page);
  expect(after.intro.skipped).toBe(true);
  expect(after).toMatchObject({locked:false,bars:0,title:false});
  expect(after.rigVisible).toBe(true);
  expect(gap(after),'it ends in the eyes').toBeLessThan(.35);
  expect(await page2d(page)).toMatchObject({bars:0,cinematic:false,title:false});
  const still=await page.evaluate(()=>HollowGame.snapshot().position);
  expect(Math.hypot(still.x-before.x,still.z-before.z),'held in place while the shot had the camera').toBeLessThan(.05);
  // The survivor walks once it is over (a second of game time with W held).
  await page.keyboard.down('w');await page.evaluate(()=>HollowTest.advance(1));await page.keyboard.up('w');
  const walked=await page.evaluate(()=>HollowGame.snapshot().position);
  expect(Math.hypot(walked.x-still.x,walked.y-still.y,walked.z-still.z)).toBeGreaterThan(.3);
  // The same level again this run (a retry, a Continue) has no shot; a level new to this run has one.
  await page.evaluate(()=>{HollowTest.floor(0);HollowTest.silence();});
  await page.waitForTimeout(600);
  expect((await drama(page)).intro).toMatchObject({on:false,count:1});
  await page.evaluate(()=>{HollowTest.floor(1);HollowTest.silence();});
  await expect.poll(async()=>(await drama(page)).intro.count,{timeout:60000}).toBe(2);
});

test('reduced motion: the title alone, the camera never leaves the eyes and nothing is held',async({page})=>{
  await start(page,'&drama=1',{motion:false});
  await page.evaluate(()=>HollowTest.silence());
  let titled=false;
  for(let i=0;i<10;i++){
    const d=await drama(page),flat=await page2d(page);
    expect(gap(d)).toBeLessThan(.35);
    expect(d.locked).toBe(false);expect(d.bars).toBe(0);expect(flat.bars).toBe(0);
    if(d.intro.on)expect(d.intro.reduced).toBe(true);
    titled=titled||flat.title;
    await page.waitForTimeout(250);
  }
  expect(titled,'the title is shown').toBe(true);
});

test('going down, near death, adrenaline, a near miss, a first sighting, dread and a boss falling',async({page})=>{
  await start(page,'&drama=1&eclipse=0&heart=0');
  await page.evaluate(()=>HollowTest.silence());
  await settled(page);
  // Going down: the view tips to the floor, lands once, the colour drains and the world goes dull.
  await page.evaluate(()=>HollowTest.drama('knockdown',1));
  await expect.poll(async()=>(await drama(page)).knock.impact,{timeout:30000}).toBe(true);
  await expect.poll(async()=>(await drama(page)).knock.weight,{timeout:30000}).toBeGreaterThan(.95);
  let d=await drama(page);
  expect(Math.abs(d.view.roll)).toBeGreaterThan(.05);
  expect(d.post.saturation).toBeLessThan(.6);
  expect(d.post.vignette).toBeGreaterThan(.3);
  expect(d.view.fov).toBeLessThan(-2);
  await expect.poll(async()=>(await drama(page)).muffleHz,{timeout:30000}).toBeLessThan(4000);
  expect(await cues(page,'down')).toBe(1);
  await page.evaluate(()=>HollowTest.drama('getup'));
  await expect.poll(async()=>(await drama(page)).knock.weight,{timeout:30000}).toBe(0);
  d=await drama(page);
  expect(d.view.roll).toBe(0);expect(d.post.saturation).toBe(1);
  await expect.poll(async()=>(await drama(page)).muffleHz,{timeout:30000}).toBeGreaterThan(15000);
  // Near death: drained and darkened at the edge, the ears dulled.
  await page.evaluate(()=>HollowTest.health(15));
  await expect.poll(async()=>(await drama(page)).post.saturation,{timeout:30000}).toBeLessThan(.8);
  d=await drama(page);
  expect(d.post.vignette).toBeGreaterThan(.2);
  await expect.poll(async()=>(await drama(page)).muffleHz,{timeout:30000}).toBeLessThan(8000);
  await page.evaluate(()=>HollowTest.health(100));
  await expect.poll(async()=>(await drama(page)).post.saturation,{timeout:30000}).toBeGreaterThan(.99);
  // Adrenaline through the real path: a blow (takeDamage) that leaves a solo survivor on 10.
  const blow=await page.evaluate(cell=>{
    const T=HollowTest,G=HollowGame,s=G.snapshot(),room=s.rooms.filter(r=>!r.shelter).sort((a,b)=>b.w*b.d-a.w*a.d)[0];
    const x=(room.x+room.w/2)*cell,z=(room.z+room.d/2)*cell,damage=HollowSystems.MONSTERS[s.enemies[1].kind].damage;
    T.pose({x,z,yaw:0});T.health(damage+10);T.follower('place',{x:x+80,z:z+80,grace:0});
    return {x,z,damage};
  },CELL);
  expect(blow.damage).toBeGreaterThan(15);
  await page.waitForTimeout(400);
  const struck=await page.evaluate(async({x,z})=>{
    const T=HollowTest;T.enemy(1,{x,z:z-.9,state:'chase',yaw:0});T.advance(.6);T.silence();
    const health=HollowGame.snapshot().health;let low=1;
    for(let i=0;i<25;i++){low=Math.min(low,HollowGame.snapshot().drama.timeScale);await new Promise(r=>setTimeout(r,40));}
    return {health,low,count:HollowGame.snapshot().drama.counts.adrenaline};
  },blow);
  expect(struck.health).toBe(10);
  expect(struck.count).toBe(1);
  expect(struck.low,'time slows for the blow').toBeLessThan(.9);
  expect(await cues(page,'adrenaline')).toBe(1);
  await page.evaluate(()=>HollowTest.health(100));
  await expect.poll(async()=>(await drama(page)).timeScale,{timeout:30000}).toBe(1);
  // A near miss: the flinch, the air torn past, a moment of slow motion; a second straight after is quiet.
  // (Not within a moment of a blow: drama's clock is game time, which runs slow under a software renderer.)
  await expect.poll(async()=>(await page.evaluate(()=>HollowTest.drama('nearMiss',-.6))).counts.miss,{timeout:60000}).toBe(1);
  const missed=await page.evaluate(async()=>{let low=1;for(let i=0;i<25;i++){low=Math.min(low,HollowGame.snapshot().drama.timeScale);await new Promise(r=>setTimeout(r,40));}
    return {low,last:HollowGame.snapshot().drama.last.miss};});
  expect(missed.last.x).toBe(-.6);expect(missed.low).toBeLessThan(.9);
  await expect.poll(()=>cues(page,'nearmiss'),{timeout:30000}).toBe(1);
  await page.evaluate(()=>HollowTest.drama('nearMiss',.4));
  expect((await drama(page)).counts.miss).toBe(1);
  // Dread (the real scan): a chaser behind the survivor, unseen, closing in; the drone rises under it.
  await page.evaluate(({x,z})=>{const T=HollowTest;T.silence();T.freezeAI(true);T.pose({x,z,yaw:0});T.enemy(2,{x,z:z+9,state:'chase',yaw:Math.PI});},blow);
  await expect.poll(async()=>(await drama(page)).dread.target,{timeout:30000}).toBeGreaterThan(.4);
  await expect.poll(async()=>(await drama(page)).dread.level,{timeout:90000}).toBeGreaterThan(.2);
  await expect.poll(()=>page.evaluate(()=>HollowGame.snapshot().playerAudio.dread.level),{timeout:30000}).toBeGreaterThan(.01);
  // A first sighting (the real scan): a hunter close in front of the eyes. It cuts the dread.
  await page.evaluate(({x,z})=>{const T=HollowTest;T.pose({x,z,yaw:0});T.enemy(1,{x,z:z-7,state:'wander',yaw:0});},blow);
  await expect.poll(async()=>(await drama(page)).counts.reveal,{timeout:30000}).toBe(1);
  expect((await drama(page)).dread.cut).toBeGreaterThan(0);
  await expect.poll(()=>cues(page,'reveal'),{timeout:30000}).toBe(1);
  await page.evaluate(()=>{HollowTest.silence();HollowTest.freezeAI(false);});
  await expect.poll(async()=>(await drama(page)).dread.target,{timeout:30000}).toBe(0);
  // The Gravekeeper falls (bossDown): deep slow motion under bars, the boom.
  await page.evaluate(()=>{HollowTest.drama('auto',false);HollowTest.floor(3);HollowTest.silence();HollowTest.drama('auto',true);HollowTest.boss('wake',true);HollowTest.health(100);HollowTest.boss('hit',1000);});
  await expect.poll(async()=>(await drama(page)).climax.kind,{timeout:30000}).toBe('boss');
  let bars=0,scale=1;
  for(let i=0;i<30&&(bars<.5||scale>.5);i++){const s=await drama(page);bars=Math.max(bars,s.bars);scale=Math.min(scale,s.timeScale);await page.waitForTimeout(60);}
  expect(bars).toBeGreaterThan(.5);expect(scale).toBeLessThan(.5);
  expect(await cues(page,'climax')).toBe(1);
  await expect.poll(async()=>(await drama(page)).bars,{timeout:60000}).toBe(0);
  expect((await drama(page)).timeScale).toBe(1);
});
