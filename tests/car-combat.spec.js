// Cars against the dead (public/vehicles.js ram, game.js runOver): the driver runs ordinary monsters over, bosses are
// hurt and throw the car back, the car's health shows while someone is in it, and the driver shoots one-handed guns.
// HOLLOW_SHOTS=<dir> saves screenshots.
const {test,expect}=require('@playwright/test');
const path=require('node:path');
let opened=[];
test.beforeEach(()=>{opened=[];});
test.afterEach(()=>{expect(opened.flatMap(page=>page.hollowErrors),'No uncaught game or shader errors').toEqual([]);});
const SHOTS=process.env.HOLLOW_SHOTS;
const shot=(page,name)=>SHOTS?page.screenshot({path:path.join(SHOTS,name+'.png')}):null;
async function ready(page,name){
  page.hollowErrors=[];opened.push(page);page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(name=>{
    localStorage.setItem('hollow.playerName',name);
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));
  },name);
  await page.goto('/?qa=1&store=0&bloodmoon=off&follower=0');await page.waitForFunction(()=>!!window.HollowTest);
}
const playing=page=>page.waitForFunction(()=>HollowGame.snapshot().state==='play'&&HollowTest.vehicles().length>0,null,{timeout:90000});
const key=(page,code,down)=>page.evaluate(([code,down])=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code})),[code,down]);
const car=page=>page.evaluate(()=>HollowTest.vehicles().find(v=>v.id===1));
const weapon=page=>page.evaluate(()=>HollowGame.snapshot().weapon);
// Monsters of these kinds in a row ahead of car 1, the first `first` m from its middle; their ids.
const row=(page,types,first)=>page.evaluate(([types,first])=>{
  const E=HollowTest.eclipse(),v=HollowTest.vehicles().find(v=>v.id===1);
  return types.map((type,i)=>{const known=new Set(E.enemies());E.debug.riser(type,v,7,30);const e=[...E.enemies()].find(e=>!known.has(e)),d=first+i*3;
    e.pos.x=v.x-Math.sin(v.yaw)*d;e.pos.z=v.z-Math.cos(v.yaw)*d;e.state='walk';e.t=0;return e.id;});},[types,first]);
// Those of `ids` still up, with their health (one that is gone from the level is dead too).
const up=(page,ids)=>page.evaluate(ids=>[...HollowTest.eclipse().enemies()].filter(e=>ids.includes(e.id)&&!e.dead).map(e=>e.hp),ids);

test('a car runs monsters over and drives on, a boss is hurt and throws it back, and its health shows',async({page})=>{
  test.setTimeout(200000);
  await ready(page,'Driver');await page.locator('#startDarkBtn').click();await playing(page);
  await page.evaluate(()=>HollowTest.silence());
  expect(await page.locator('#noiseRow, #noiseBar').count(),'the noise level is gone').toBe(0);
  await expect(page.locator('#carRow')).toHaveClass(/idle/);
  await page.evaluate(()=>HollowTest.ride(1));
  await expect(page.locator('#carRow')).not.toHaveClass(/idle/);await expect(page.locator('#carText')).toHaveText('100%');
  const dead=await row(page,['zombie','ghoul','burnt','crawler','zombie'],8);
  await page.evaluate(()=>HollowTest.vehicle(1,{speed:7}));await key(page,'KeyW',true);
  await expect.poll(()=>up(page,dead),{timeout:60000}).toEqual([]);
  const after=await car(page);expect(after.speed,'it drives on').toBeGreaterThan(5);expect(after.hp).toBeLessThan(280);expect(after.hp).toBeGreaterThan(240);
  expect(await page.evaluate(()=>HollowGame.snapshot().dopamine.kills),'every one of them counts').toBe(dead.length);
  await shot(page,'1-run-over');
  // The Congregation: 60 health on level 1.
  await page.evaluate(()=>HollowTest.vehicle(1,{x:-8.5,z:106,yaw:0,speed:18}));const boss=await row(page,['colossus'],14);expect(await up(page,boss)).toEqual([60]);
  await expect.poll(async()=>(await up(page,boss))[0],{timeout:40000}).toBeLessThan(55);
  const [left]=await up(page,boss);expect(left).toBeGreaterThan(20);
  expect((await car(page)).hp).toBeLessThan(after.hp-30);await expect(page.locator('#carText')).not.toHaveText('100%');
  await shot(page,'2-boss');
  await key(page,'KeyW',false);await page.evaluate(()=>HollowTest.unride());await expect(page.locator('#carRow')).toHaveClass(/idle/);
});

test('the driver shoots one-handed guns only, and gets the big gun back on getting out',async({page})=>{
  test.setTimeout(200000);
  await ready(page,'Driver');await page.locator('#startDarkBtn').click();await playing(page);
  await page.evaluate(()=>{HollowTest.silence();HollowTest.arm(['rifle','pistol','shotgun','magnum','smg'],'rifle');HollowTest.ride(1);});
  expect(await weapon(page)).toBe('smg');
  const seen=new Set();for(let i=0;i<6;i++){await page.evaluate(()=>HollowTest.action('weapon',true));seen.add(await weapon(page));}
  expect([...seen].sort()).toEqual(['magnum','pistol','smg']);
  // Straight ahead, over the bonnet, from the camera behind the car.
  const [id]=await row(page,['zombie'],16);
  const before=await page.evaluate(()=>{const s=HollowGame.snapshot();return s.mag;});
  await page.evaluate(id=>{window.aim=setInterval(()=>{const e=[...HollowTest.eclipse().enemies()].find(e=>e.id===id),v=HollowTest.vehicles()[0],m=HollowTest.me();if(!e||e.dead)return;
    let yaw=0,pitch=-.1;for(let i=0;i<8;i++){const d=5.3*.95+3,cp=Math.cos(pitch),dx=e.pos.x-v.x-Math.sin(yaw)*cp*d,dz=e.pos.z-v.z-Math.cos(yaw)*cp*d;yaw=Math.atan2(-dx,-dz);pitch=Math.atan2(1.2-2.4+Math.sin(pitch)*d,Math.hypot(dx,dz));}
    HollowTest.pose({x:m.x,y:m.y,z:m.z,yaw,pitch});HollowTest.action('fire',true);},40);},id);
  await expect.poll(()=>up(page,[id]),{timeout:60000}).toEqual([]);
  await shot(page,'3-driver-shoots');
  await page.evaluate(()=>{clearInterval(aim);HollowTest.action('fire',false);});
  expect(await page.evaluate(()=>HollowGame.snapshot().mag)).not.toBe(before);
  await page.evaluate(()=>HollowTest.seat(1));expect(await weapon(page),'a passenger has both hands').toBe('rifle');
  await page.evaluate(()=>HollowTest.seat(0));expect(await weapon(page)).not.toBe('rifle');
  await page.evaluate(()=>HollowTest.unride());expect(await weapon(page)).toBe('rifle');
});

test('co-op: a guest at the wheel runs monsters over for everyone, and passenger and driver see one health',async({browser})=>{
  test.setTimeout(300000);
  const other=await browser.browserType().launch(test.info().project.use.launchOptions);
  const [host,guest]=await Promise.all([browser,other].map(b=>b.newPage({viewport:{width:800,height:500}})));
  try{
    await Promise.all([ready(host,'Host'),ready(guest,'Mara')]);
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    await guest.locator('#coopBtn').click();await guest.locator('#coopCodeIn').fill(await host.locator('#coopCode').textContent());await guest.locator('#coopJoinForm button').click();
    await expect(host.locator('#coopStart')).toBeEnabled({timeout:60000});await host.locator('#coopStart').click();
    await Promise.all([host,guest].map(playing));
    await Promise.all([host,guest].map(p=>p.evaluate(()=>{HollowTest.silence();const v=HollowTest.vehicles()[0];HollowTest.pose({x:v.x+3,z:v.z});})));
    expect(await guest.evaluate(()=>HollowTest.ride(1))).toMatchObject({seat:0});
    await expect.poll(()=>host.evaluate(()=>HollowTest.crew(1)[0]),{timeout:30000}).toBe('Mara');
    expect(await host.evaluate(()=>HollowTest.ride(1))).toMatchObject({seat:1});
    const ids=await row(host,['zombie','ghoul','zombie'],14);
    await expect.poll(async()=>(await up(guest,ids)).length,{timeout:30000}).toBe(3);
    await key(guest,'KeyW',true);
    for(const p of [guest,host])await expect.poll(()=>up(p,ids),{timeout:90000}).toEqual([]);
    await key(guest,'KeyW',false);await key(guest,'Space',true);
    // A blow that reaches only the passenger counts on the car the driver keeps.
    const was=(await car(guest)).hp;
    await host.evaluate(()=>HollowTest.hullBlow(40));
    await expect.poll(async()=>(await car(guest)).hp,{timeout:20000}).toBeLessThanOrEqual(was-20);
    await expect.poll(async()=>Math.abs((await car(guest)).hp-(await car(host)).hp),{timeout:20000}).toBeLessThan(1.5);
    // The driver's shots are seen and heard: the count reaches the passenger.
    await guest.evaluate(()=>{HollowTest.action('fire',true);HollowTest.action('fire',false);});
    await expect.poll(()=>guest.evaluate(()=>HollowGame.snapshot().mag),{timeout:20000}).toBeLessThan(12);
    await expect.poll(()=>host.evaluate(()=>HollowTest.partnerShots()),{timeout:20000}).toBeGreaterThan(0);
    await shot(host,'4-passenger');
  }finally{await host.close();await guest.close();await other.close();}
});
