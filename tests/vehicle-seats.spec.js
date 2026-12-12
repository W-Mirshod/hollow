const {test,expect}=require('@playwright/test');
const path=require('node:path');
// Four real browser peers in one co-op round on The Eclipse: each takes a seat in the pickup truck (the host at the
// wheel), everyone sees the same crew, teammates are drawn sitting in their seats, a passenger moves seat, and the
// truck carries all four when the driver pulls away. HOLLOW_SHOTS=<dir> also saves screenshots of the ride.
let diagnosticPages=[];
test.beforeEach(()=>{diagnosticPages=[];});
test.afterEach(()=>{expect(diagnosticPages.flatMap(page=>page.hollowErrors||[]),'No uncaught game or shader errors').toEqual([]);});
async function ready(page,name){
  page.hollowErrors=[];diagnosticPages.push(page);
  page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(name=>{
    localStorage.setItem('hollow.playerName',name);
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));
  },name);
  await page.goto('/?qa=1');await page.waitForFunction(()=>!!window.HollowTest);
}
const state=page=>page.evaluate(()=>HollowGame.snapshot());
const shots=process.env.HOLLOW_SHOTS;
async function shot(page,name){if(shots)await page.screenshot({path:path.join(shots,name+'.png')});}

test('four teammates ride one pickup truck: one at the wheel, three along, each seen in their seat',async({browser})=>{
  test.setTimeout(600000);
  const contexts=await Promise.all([0,1,2,3].map(()=>browser.newContext({viewport:{width:960,height:600}})));
  const pages=await Promise.all(contexts.map(c=>c.newPage()));
  const [host,...guests]=pages;
  try{
    await ready(host,'Host');for(const [i,g] of guests.entries())await ready(g,'Mate '+(i+1));
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    // The round starts on The Eclipse, where the vehicles are parked.
    const eclipse=await host.evaluate(()=>[...document.querySelectorAll('#coopFloor option')].find(o=>/eclipse/i.test(o.textContent)||o.textContent.trim()==='B2')?.value);
    expect(eclipse).toBeTruthy();await host.locator('#coopFloor').selectOption(eclipse);
    const code=await host.locator('#coopCode').textContent();
    for(const g of guests){await g.locator('#coopBtn').click();await g.locator('#coopCodeIn').fill(code);await g.locator('#coopJoinForm button').click();}
    await expect(host.locator('#coopStart')).toBeEnabled({timeout:60000});await host.locator('#coopStart').click();
    for(const p of pages)await expect.poll(async()=>(await state(p)).state,{timeout:90000}).toBe('play');
    for(const p of pages)await expect.poll(()=>p.evaluate(()=>HollowTest.vehicles().length),{timeout:60000}).toBeGreaterThan(0);
    await host.evaluate(()=>HollowTest.silence&&HollowTest.silence());
    const truck=(await host.evaluate(()=>HollowTest.vehicles())).find(v=>v.kind==='pickup');
    // Everyone walks up beside it; the host takes the wheel, then the three others climb in one by one.
    for(const [i,p] of pages.entries()){await p.evaluate(([x,z])=>HollowTest.pose({x,z}),[truck.x+3+i*.3,truck.z+2]);}
    expect(await host.evaluate(id=>HollowTest.ride(id),truck.id)).toMatchObject({id:truck.id,seat:0});
    for(const [i,g] of guests.entries()){
      await expect.poll(()=>g.evaluate(id=>HollowTest.crew(id).filter(Boolean).length,truck.id),{timeout:20000}).toBe(i+1);
      expect(await g.evaluate(id=>HollowTest.ride(id),truck.id)).toMatchObject({id:truck.id,seat:i+1});
    }
    // All four agree on who sits where.
    const crew=['Host','Mate 1','Mate 2','Mate 3'];
    for(const [i,p] of pages.entries())await expect.poll(()=>p.evaluate(id=>HollowTest.crew(id),truck.id),{timeout:20000}).toEqual(crew.map((n,k)=>k===i?'me':n));
    // A fifth would find it full: a passenger cannot take a held seat.
    expect(await guests[0].evaluate(()=>HollowTest.seat(2))).toMatchObject({seat:1});
    // Teammates are drawn in their seats: within half a metre of the seat, sitting.
    for(const p of pages)await expect.poll(async()=>{const seated=await p.evaluate(id=>HollowTest.seatedAvatars(id),truck.id);
      return seated.length===3&&seated.every(s=>s.gap<.5&&s.sitting)?'seated':JSON.stringify({seated,me:await p.evaluate(()=>[HollowGame.snapshot().state,HollowTest.riding()])});},{timeout:30000}).toBe('seated');
    await shot(host,'1-driver-chase-cam-three-teammates-aboard');
    await shot(guests[2],'2-passenger-view-back-of-pickup');
    // The driver pulls away: everyone aboard goes with it.
    await host.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'})));
    await expect.poll(async()=>{const v=(await host.evaluate(()=>HollowTest.vehicles())).find(v=>v.id===truck.id);return Math.hypot(v.x-truck.x,v.z-truck.z);},{timeout:60000}).toBeGreaterThan(3);
    await host.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'})));
    await host.waitForTimeout(1500);
    const moved=(await host.evaluate(()=>HollowTest.vehicles())).find(v=>v.id===truck.id);
    for(const g of guests){
      await expect.poll(async()=>{const v=(await g.evaluate(()=>HollowTest.vehicles())).find(v=>v.id===truck.id);return Math.hypot(v.x-moved.x,v.z-moved.z);},{timeout:15000}).toBeLessThan(3);
      const me=await g.evaluate(()=>HollowTest.me());const v=(await g.evaluate(()=>HollowTest.vehicles())).find(v=>v.id===truck.id);
      expect(Math.hypot(me.x-v.x,me.z-v.z)).toBeLessThan(3.5);
    }
    await shot(host,'3-driver-moving-with-crew');
    // A passenger moves up to a free seat once the driver gets out, and takes the wheel.
    await host.evaluate(()=>HollowTest.unride());
    await expect.poll(()=>guests[0].evaluate(id=>HollowTest.crew(id)[0],truck.id),{timeout:20000}).toBe(null);
    expect(await guests[0].evaluate(()=>HollowTest.seat(0))).toMatchObject({seat:0});
    await expect.poll(()=>host.evaluate(id=>HollowTest.crew(id)[0],truck.id),{timeout:20000}).toBe('Mate 1');
    // The host, now on foot, looks at the truck from the roadside: three teammates aboard, one at the wheel.
    const now=(await host.evaluate(()=>HollowTest.vehicles())).find(v=>v.id===truck.id);
    const sx=now.x+Math.cos(now.yaw)*5.5-Math.sin(now.yaw)*1.5,sz=now.z-Math.sin(now.yaw)*5.5-Math.cos(now.yaw)*1.5;
    await host.evaluate(([x,z,yaw])=>HollowTest.pose({x,z,yaw,pitch:-.12}),[sx,sz,Math.atan2(sx-now.x,sz-now.z)]);
    await expect.poll(async()=>(await host.evaluate(id=>HollowTest.seatedAvatars(id),truck.id)).length,{timeout:20000}).toBe(3);
    await expect.poll(()=>host.evaluate(()=>document.getElementById('rideTxt').hidden),{timeout:20000}).toBe(true);
    await host.waitForTimeout(3000);
    await shot(host,'4-roadside-view-crew-of-three');
  }finally{await Promise.all(contexts.map(c=>c.close()));}
});

test('two helicopters each carry a squad: the gunship takes four, a fifth finds it full',async({browser})=>{
  test.setTimeout(300000);
  const context=await browser.newContext({viewport:{width:960,height:600}});const page=await context.newPage();
  try{
    await ready(page,'Solo');
    const seats=await page.evaluate(()=>({scout:HollowVehicles.seatCount('scout'),gunship:HollowVehicles.seatCount('gunship'),full:HollowVehicles.pickSeat('gunship',[0,1,2,3])}));
    expect(seats).toEqual({scout:4,gunship:4,full:-1});
  }finally{await context.close();}
});
