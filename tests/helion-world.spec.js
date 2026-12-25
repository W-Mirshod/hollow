// Helion, the city of Blood Eclipse, between two real browsers: the same stones for both wherever they stand, a mirror that
// one of them turns is home for the other too, and the sun they free is free for both (public/helion/, public/bloodeclipse.js).
const {test,expect}=require('@playwright/test');
let pages=[];
test.beforeEach(()=>{pages=[];});
test.afterEach(()=>{expect(pages.flatMap(page=>page.hollowErrors||[]),'No uncaught game or shader errors').toEqual([]);});
async function ready(page,name){
  page.hollowErrors=[];pages.push(page);page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(name=>{localStorage.setItem('hollow.playerName',name);localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));},name);
  // (stutter(page) makes this browser's connection go silent for a while: what it sends to the server then is lost)
  await page.addInitScript(()=>{const send=WebSocket.prototype.send;window.__silentUntil=0;WebSocket.prototype.send=function(data){if(performance.now()<window.__silentUntil&&/"t":"(emit|presence)"/.test(data))return;return send.call(this,data);};});
  await page.goto('/?qa=1&bloodmoon=off&follower=0');await page.waitForFunction(()=>!!window.HollowTest);
}
const state=page=>page.evaluate(()=>HollowGame.snapshot()),relics=page=>page.evaluate(()=>[...HollowTest.ossuary().relics].map(Boolean));
const pose=(page,p)=>page.evaluate(p=>{HollowTest.guard();HollowTest.pose(p);},p);
// What stands round a place, from this browser's own copy of the city: it must not matter who asks.
const ground=(page,p)=>page.evaluate(p=>{const w=HollowTest.ossuary().world,out=[];for(let i=0;i<600;i++){const a=i*2.4,r=2+i*.16;out.push(+w.clear(p.x+Math.cos(a)*r,p.z+Math.sin(a)*r,.4));}return out.join('');},p);
const stutter=(page,ms)=>page.evaluate(ms=>{window.__silentUntil=performance.now()+ms;},ms);
// Before a crank, with the hand on it until it is home (both keep their game running meanwhile). lost: for so many
// milliseconds from the press on, nothing this browser sends arrives; the press has to count all the same.
async function turn(page,id,lost=0){
  await pose(page,await page.evaluate(id=>{const m=HollowBloodEclipse.RELICS[id].crank;return {x:m.x+Math.sin(m.yaw)*1.5,z:m.z+Math.cos(m.yaw)*1.5,yaw:m.yaw};},id));
  await expect.poll(()=>page.evaluate(()=>HollowTest.ossuary().relicAt(HollowTest.me())),{timeout:60000}).toBe(id);
  if(lost)await stutter(page,lost);
  await page.keyboard.press('e');
}

test('two survivors in Helion: the same city for both, each turns a mirror, and the sun is free for both',async({browser})=>{
  test.setTimeout(900000);
  const other=await browser.browserType().launch(test.info().project.use.launchOptions);      // (a page behind another in the same browser gets no animation frames)
  const contexts=await Promise.all([browser,other].map(b=>b.newContext({viewport:{width:480,height:270},deviceScaleFactor:1}))),[host,guest]=await Promise.all(contexts.map(c=>c.newPage()));
  try{
    await ready(host,'Host');await ready(guest,'Mara');
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await guest.locator('#coopBtn').click();await guest.locator('#coopCodeIn').fill(code);await guest.locator('#coopJoinForm button').click();
    await expect(host.locator('#coopPlayers')).toContainText('Mara');
    // The host picks the level, and the partner comes along.
    const floor=await host.evaluate(()=>HollowTest.route().ossuary);await host.locator('#coopFloor').selectOption(String(floor));await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
    for(const page of [host,guest])await expect.poll(async()=>{const s=await state(page);return s.state==='play'&&s.floor===floor;},{timeout:240000}).toBe(true);
    for(const page of [host,guest])await expect.poll(()=>page.evaluate(()=>HollowTest.ossuary().loaded),{timeout:240000}).toBe(true);
    expect((await state(guest)).seed).toBe((await state(host)).seed);
    await host.evaluate(()=>HollowTest.silence());

    for(const p of [{x:-150,z:240},{x:216,z:60},{x:2600,z:3180}]){const mine=await ground(host,p);expect(mine).toContain('1');expect(mine).toContain('0');expect(await ground(guest,p),`the city round ${p.x}, ${p.z}`).toBe(mine);}

    // Each at a crank of their own, half a kilometre apart.
    await turn(host,0);await turn(guest,1,3000);
    for(const page of [host,guest])await expect.poll(()=>relics(page),{timeout:180000}).toEqual([true,true,false]);

    // The last one, the burning, and the day: told to the partner by the host.
    await host.evaluate(()=>HollowTest.ossuary().qa({mirrors:[1,1,1],dawn:.5}));
    for(const page of [host,guest])await expect.poll(async()=>(await page.evaluate(()=>HollowTest.ossuary().status(HollowTest.me()))).relics,{timeout:90000}).toBe(3);
    for(const page of [host,guest])await expect.poll(()=>page.evaluate(()=>HollowTest.ossuary().gateOpen),{timeout:180000}).toBeTruthy();
    for(const page of [host,guest])expect((await state(page)).state).toBe('play');
  }finally{await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await other.close().catch(()=>{});}
});
