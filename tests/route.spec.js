// The way through a run for real, without the QA jumps between levels: The Eclipse's gate, the town's helicopter, Continue
// after a reload, a walk back, and the same way down for two in co-op. (What each level holds is its own spec's business.)
const {test,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
let pages=[];
test.beforeEach(()=>{pages=[];});
test.afterEach(()=>{expect(pages.flatMap(page=>page.hollowErrors),'No uncaught game or shader errors').toEqual([]);});
// HOLLOW_SHOTS=dir saves screenshots of each step there (for review); off by default.
const SHOTS=process.env.HOLLOW_SHOTS||'';
async function shot(page,name){if(!SHOTS)return;fs.mkdirSync(SHOTS,{recursive:true});await page.screenshot({path:path.join(SHOTS,name+'.png')});}
async function ready(page,name){
  page.hollowErrors=[];pages.push(page);page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(name=>{
    localStorage.setItem('hollow.playerName',name);
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));
  },name);
  await page.goto('/?qa=1&bloodmoon=off&follower=0');await page.waitForFunction(()=>!!window.HollowTest);
}
const state=page=>page.evaluate(()=>HollowGame.snapshot());
const slow={timeout:180000};
// On the level `code`, in play, its curtain up.
async function on(page,code){
  await expect.poll(async()=>{const s=await state(page);return s.state==='play'?s.floorCode:s.state;},slow).toBe(code);
  await expect(page.locator('#curtain')).toBeHidden(slow);await page.evaluate(()=>HollowTest.guard());
}
// The Eclipse survived (settled, as on coming back to it), and through its north gate.
const throughGate=page=>page.evaluate(()=>{HollowTest.eclipse().settle();const g=HollowEclipse.GATE;HollowTest.pose({x:g.x,z:g.z-8});});
const night=(page,what)=>page.evaluate(what=>HollowTest.city().cheat(what),what);
const toPad=page=>page.evaluate(()=>{const p=HollowTest.city().layout().pad;HollowTest.pose({x:p.x,z:p.z});});
const card=page=>page.locator('#descend');

test('alone: The Eclipse, the night town, Blood Eclipse; Continue after a reload, and back to where the helicopter waits',async({page})=>{
  test.setTimeout(900000);
  await ready(page,'Route');
  await page.locator('#startDarkBtn').click();await on(page,'L1');
  await throughGate(page);
  await expect(card(page)).toContainText('L2',slow);await expect(card(page)).toContainText('Who is alive?');await expect(card(page)).toContainText('a town that somebody folded shut');
  await shot(page,'1-card-to-the-town');
  await on(page,'L2');await shot(page,'2-town-as-level-2');
  const arrived=await state(page);
  // A checkpoint: Continue on the menu comes back to the town of this run, not to the night of its own.
  await page.reload();await page.waitForFunction(()=>!!window.HollowTest);
  await expect(page.locator('#continueBtn')).toHaveText('Continue L2');await shot(page,'3-continue');
  await page.locator('#continueBtn').click();await on(page,'L2');
  expect((await state(page)).floor).toBe(arrived.floor);
  // The night, hurried to its end: aboard, up through the hole, and on.
  await night(page,'evac');await night(page,'land');await night(page,'calm');await toPad(page);
  await expect(card(page)).toContainText('L3',slow);await expect(card(page)).toContainText('Blood Eclipse');await expect(card(page)).toContainText('The helicopter carries you out');
  await shot(page,'4-card-to-blood-eclipse');
  await on(page,'L3');await shot(page,'5-blood-eclipse-as-level-3');
  // Back through the arch: the market, and the helicopter still on its pad, for as long as it takes.
  await page.evaluate(()=>{const s=HollowBloodEclipse.START;HollowTest.pose({x:s.x,z:s.z});for(let z=s.z;z<s.z+60;z+=.5)if(HollowTest.ossuary().leaving({x:s.x,z})==='back'){HollowTest.pose({x:s.x,z});break;}});
  await expect(card(page)).toContainText('where the helicopter waits',slow);
  await on(page,'L2');
  expect(await page.evaluate(()=>HollowTest.city().status())).toMatchObject({settled:true,landed:true,stage:'evac'});
  await page.evaluate(()=>{const S=HollowTest.city().layout();HollowTest.pose({x:S.back.x,z:S.back.z,yaw:Math.atan2(S.back.x-S.pad.x,S.back.z-S.pad.z)});});
  await expect(page.locator('#objectiveText')).toHaveText(/GET ON THE HELICOPTER(?!.*\ds)/);await shot(page,'6-back-in-town-it-waits');
  // Behind the bus: back to The Eclipse, in daylight with its gate open; and forward again to the town as it was left.
  await page.evaluate(()=>{const s=HollowTest.city().layout().stern;HollowTest.pose({x:s.x,z:s.z,yaw:Math.PI});});
  await expect(page.locator('#interactionPrompt')).toContainText('WALK BACK',slow);await shot(page,'7-the-road-behind-the-bus');
  await page.evaluate(()=>HollowTest.action('interact',true));await on(page,'L1');
  await throughGate(page);await on(page,'L2');
  expect(await page.evaluate(()=>HollowTest.city().status())).toMatchObject({settled:true,landed:true});
});

test('the town as a night of its own still ends with the helicopter',async({page})=>{
  test.setTimeout(600000);
  await ready(page,'Alone');
  await page.locator('#startFloor').selectOption({label:'Who is alive?'});await page.locator('#startDarkBtn').click();await on(page,'WA');
  await night(page,'evac');await night(page,'land');await night(page,'calm');await toPad(page);
  await expect(page.locator('#win')).toBeVisible(slow);await expect(page.locator('#winText')).toContainText('The helicopter lifted you out of the dead town');await shot(page,'8-night-of-its-own-ends');
});

test('co-op: two go from The Eclipse to the night town and fly on to Blood Eclipse together',async({browser})=>{
  test.setTimeout(900000);
  // (in a browser of its own: a page behind another gets no animation frames)
  const other=await browser.browserType().launch(test.info().project.use.launchOptions);
  const contexts=await Promise.all([browser,other].map(b=>b.newContext({viewport:{width:720,height:450}})));
  const both=await Promise.all(contexts.map(c=>c.newPage())),[host,mara]=both,each=f=>Promise.all(both.map(f));
  try{
    await ready(host,'Host');await ready(mara,'Mara');
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await mara.locator('#coopBtn').click();await mara.locator('#coopCodeIn').fill(code);await mara.locator('#coopJoinForm button').click();
    await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
    await each(p=>on(p,'L1'));
    await throughGate(host);await throughGate(mara);
    await each(p=>on(p,'L2'));
    const seeds=await each(async p=>(await state(p)).seed);expect(seeds[0]).toBe(seeds[1]);
    await night(host,'evac');await night(host,'land');await night(host,'calm');
    await expect.poll(()=>mara.evaluate(()=>HollowTest.city().status().landed),slow).toBe(true);
    await shot(mara,'9-coop-partner-in-the-town');
    await each(toPad);
    // Both aboard: it leaves by itself. (The ride is thirteen seconds of game time, minutes on a software renderer.)
    await expect.poll(()=>host.evaluate(()=>HollowTest.city().status().aboard.length),slow).toBe(2);
    await expect.poll(()=>mara.evaluate(()=>HollowTest.city().status().away),slow).toBe(true);
    // Nobody is left standing on the pad: the partner is in the helicopter, on both screens.
    await each(p=>expect.poll(async()=>(await state(p)).network.avatars,slow).toBe(0));
    await host.evaluate(()=>HollowTest.city().skip());
    await each(p=>on(p,'L3'));
    const down=await each(state);expect(down[0].seed).toBe(down[1].seed);expect(down[0].network.inGame&&down[1].network.inGame).toBe(true);
    await expect.poll(async()=>(await state(mara)).network.avatars,slow).toBe(1);await shot(mara,'10-coop-both-on-level-3');
  }finally{await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await other.close().catch(()=>{});}
});
