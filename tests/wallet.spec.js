// What a player owns stays with their name (public/wallet.js, players.js): the next game, another level, a retry, other rooms, a
// second device by the name's code; and nobody else gets it by typing the name. HOLLOW_SHOTS=<dir> saves screenshots.
const {test,expect}=require('@playwright/test');
const path=require('node:path');
const STORE=require('../public/store');
let opened=[];
test.beforeEach(()=>{opened=[];});
test.afterEach(()=>{expect(opened.flatMap(page=>page.hollowErrors),'No uncaught game or shader errors').toEqual([]);});
const SHOTS=process.env.HOLLOW_SHOTS,shot=(page,name)=>SHOTS?page.screenshot({path:path.join(SHOTS,name+'.png')}):null;
const run=Date.now().toString(36).slice(-4),named=name=>`${name} ${run}`;
async function open(page){
  page.hollowErrors=[];opened.push(page);page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(()=>{localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));});
  await load(page);
}
async function load(page){await page.goto('/?qa=1&wallet=1&bloodmoon=off&follower=0&renderer=webgl');await page.waitForFunction(()=>!!window.HollowTest);}
async function call(page,name,code){await page.fill('#playerName',name);if(code)await page.fill('#nameCode',code);await page.click('#nameSave');}
const playing=page=>page.waitForFunction(()=>HollowGame.snapshot().state==='play'&&!document.getElementById('curtain').classList.contains('down'),null,{timeout:150000});
const safe=page=>page.evaluate(()=>{HollowTest.silence();HollowTest.guard();});
const own=page=>page.evaluate(()=>{const s=HollowTest.store(),g=HollowGame.snapshot();return {money:s.purse,score:s.score,guns:g.owned,frags:HollowTest.grenades().counts?.frag??HollowTest.grenades().frag,armor:Math.round(s.armor),lasers:g.lasers};});
const saved=page=>expect.poll(()=>page.evaluate(()=>HollowTest.store().wallet.saved),{timeout:30000}).toBe(true);
const group=n=>String(n).replace(/\B(?=(\d{3})+$)/g,',');
const buy=(page,ids)=>page.evaluate(ids=>{for(const id of ids)if(!HollowTest.store('buy',id).sold)throw new Error('not sold: '+id);},ids);
const RICH=100000;

test('the next game, another level and a retry start with what the name owns; a second device needs its code',async({page,browser})=>{
  test.setTimeout(600000);const me=named('Boss');
  await open(page);await expect(page.locator('#name')).toBeVisible();await call(page,me);await expect(page.locator('#menu')).toBeVisible();await expect(page.locator('#whoMoney')).toHaveText('0');
  await page.click('#startDarkBtn');await playing(page);await safe(page);expect(await own(page)).toMatchObject({money:0,score:0,guns:['pistol']});await expect(page.locator('.hfx-score-cap')).toHaveText('Money');
  await page.evaluate(n=>{HollowTest.store('points',n);},RICH);await buy(page,['smg','shotgun','frag','frag','armor','laser']);
  const had=await own(page);expect(had).toMatchObject({score:RICH,frags:2,armor:100,lasers:1});expect(had.money).toBe(RICH-['smg','shotgun','frag','frag','armor','laser'].reduce((n,id)=>n+STORE.ITEMS[id].price,0));expect([...had.guns].sort()).toEqual(['pistol','shotgun','smg']);
  await saved(page);
  // The page is closed and opened again: the menu says it, and a new game on another level has it all, with a score from nothing.
  await load(page);await expect(page.locator('#menu')).toBeVisible();await expect(page.locator('#whoMoney')).toHaveText(group(had.money));await shot(page,'wallet-1-menu');
  await page.locator('#startFloor').selectOption({index:1},{force:true});await page.click('#startDarkBtn');await playing(page);await safe(page);expect(await own(page)).toEqual({...had,score:0});await shot(page,'wallet-2-another-level');
  // Money made in a try that fails is kept, and what was used in it stays used.
  await page.evaluate(()=>{HollowTest.store('points',700);HollowTest.store('buy','frag');HollowTest.pause();});const then=await own(page);expect(then.frags).toBe(3);await page.click('#pauseMenuBtn');await expect(page.locator('#whoMoney')).toHaveText(group(then.money));
  await expect(page.locator('#continueBtn')).toBeVisible();await page.click('#continueBtn');await playing(page);await safe(page);expect(await own(page)).toEqual({...then,score:0});await saved(page);
  // Someone else types the name; then its owner does, with the code from the menu.
  await load(page);await expect(page.locator('#whoCode')).toBeVisible();await page.click('#whoCode');await expect(page.locator('#codeCard')).toBeVisible();const code=await page.locator('#codeText').textContent();await shot(page,'wallet-3-code');
  const other=await browser.newContext(),phone=await other.newPage();
  try{
    await open(phone);await call(phone,me.toUpperCase());await expect(phone.locator('#nameErr')).toContainText('taken');await expect(phone.locator('#menu')).toBeHidden();await shot(phone,'wallet-4-taken');
    await call(phone,me,'aaaa bbbb');await expect(phone.locator('#nameErr')).toContainText('not its code');await expect(phone.locator('#menu')).toBeHidden();
    await call(phone,me,code);await expect(phone.locator('#menu')).toBeVisible();await expect(phone.locator('#whoMoney')).toHaveText(group(then.money));
  }finally{await other.close();}
});

test('co-op: each brings their own into any room, and takes along what they made in it',async({page,browser})=>{
  test.setTimeout(900000);
  const other=await browser.browserType().launch(test.info().project.use.launchOptions),mate=await other.newPage({viewport:{width:640,height:400}});await page.setViewportSize({width:640,height:400});
  const room=async(host,guest)=>{
    await host.click('#coopBtn');await host.click('#coopCreate');await host.waitForSelector('#coopLobby',{state:'visible'});const code=await host.locator('#coopCode').textContent();
    const level=await host.evaluate(()=>[...document.querySelectorAll('#coopFloor option')].find(o=>o.dataset.code==='L1')?.value);await host.locator('#coopFloor').selectOption(level,{force:true});
    await guest.click('#coopBtn');await guest.fill('#coopCodeIn',code);await guest.click('#coopJoinForm button');await expect(host.locator('#coopStart')).toBeEnabled({timeout:30000});await host.click('#coopStart');
    for(const p of [host,guest]){await playing(p);await safe(p);}return code;
  };
  const out=async p=>{await p.evaluate(()=>HollowTest.pause());await p.click('#pauseMenuBtn');await expect(p.locator('#menu')).toBeVisible();};
  try{
    await open(page);await call(page,named('Host'));await open(mate);await call(mate,named('Mate'));for(const p of [page,mate])await expect(p.locator('#menu')).toBeVisible();
    const first=await room(page,mate);await mate.evaluate(n=>{HollowTest.store('points',n);},RICH);await buy(mate,['smg','frag']);await page.evaluate(()=>{HollowTest.store('points',5000);});
    const theirs=await own(mate);expect(await own(page)).toMatchObject({money:5000,guns:['pistol']});await shot(mate,'wallet-5-room');for(const p of [mate,page])await out(p);
    // Another room, and this time the other one opens it.
    const second=await room(mate,page);expect(second).not.toBe(first);expect(await own(mate)).toEqual({...theirs,score:0});expect(await own(page)).toMatchObject({money:5000,score:0,guns:['pistol']});await shot(mate,'wallet-6-other-room');
    // A page loaded again comes back into the room by itself, with everything.
    await saved(mate);await mate.reload();await mate.waitForFunction(()=>!!window.HollowTest);await playing(mate);await safe(mate);expect(await own(mate)).toMatchObject({money:theirs.money,guns:theirs.guns,frags:1});
  }finally{await other.close().catch(()=>{});}
});
