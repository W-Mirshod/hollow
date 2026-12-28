// The score store in the running game (public/store.js, game.js): what a run starts with, what the dead and a boss pay, B and a
// tap on the score, what was bought going along to the next level, and a car one survivor buys standing there for the other.
// HOLLOW_SHOTS=<dir> saves screenshots.
const {test,expect}=require('@playwright/test');
const path=require('node:path');
const STORE=require('../public/store');
let opened=[];
test.beforeEach(()=>{opened=[];});
test.afterEach(()=>{expect(opened.flatMap(page=>page.hollowErrors),'No uncaught game or shader errors').toEqual([]);});
const SHOTS=process.env.HOLLOW_SHOTS;
const shot=(page,name)=>SHOTS?page.screenshot({path:path.join(SHOTS,name+'.png')}):null;
async function ready(page,name,query=''){
  page.hollowErrors=[];opened.push(page);page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(name=>{
    localStorage.setItem('hollow.playerName',name);
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));
  },name);
  await page.goto('/?qa=1&bloodmoon=off&follower=0'+query);await page.waitForFunction(()=>!!window.HollowTest);
}
const playing=page=>page.waitForFunction(()=>HollowGame.snapshot().state==='play'&&!document.getElementById('curtain').classList.contains('down'),null,{timeout:150000});
const start=async page=>{await page.locator('#startDarkBtn').click();await playing(page);await page.evaluate(()=>{HollowTest.silence();HollowTest.guard();});};
const now=page=>page.evaluate(()=>{const s=HollowTest.store(),g=HollowGame.snapshot();return {open:s.open,score:s.score,purse:s.purse,column:s.column,health:Math.round(s.health),armor:Math.round(s.armor),
  gun:g.weapon,mag:g.mag,floor:g.floorCode,state:g.state,frags:HollowTest.grenades().counts?.frag??HollowTest.grenades().frag,cars:HollowTest.vehicles().map(v=>v.kind)};});
const points=(page,n)=>page.evaluate(n=>{HollowTest.store('points',n);},n);
const tile=id=>`#store .store-tile[data-id="${id}"]`;
// What the line above the columns lies on (nothing, whatever it says): a column's head, a thing, Close, the words of the level. And
// how many places the columns have while it speaks of one thing after the other: one, or they would move under the pointer.
const line=page=>page.evaluate(()=>{
  const $=s=>document.querySelector(s),[,name,text]=$('.store-say').children,was=[name.textContent,text.textContent],goal=$('#objectiveText'),said=goal.textContent,on=new Set(),tops=new Set();
  const words=e=>{const out=[],walk=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);while(getComputedStyle(e).visibility!=='hidden'&&walk.nextNode()){const r=document.createRange();r.selectNode(walk.currentNode);out.push(...r.getClientRects());}return out.filter(b=>b.width>1);};
  goal.textContent='1/10 · Take the map from the bus · 10 m';
  for(const [a,b] of [['Free health','when a boss is on its way'],...Object.values(HollowStore.ITEMS).flatMap(i=>[[i.name,i.say],[i.name,'80,000 more needed']])]){
    name.textContent=a;text.textContent=b;const mine=words($('.store-say'));tops.add($('.store-side').getBoundingClientRect().top);
    for(const e of [...document.querySelectorAll('.store-column h3, .store-tile'),$('.store-shut'),goal,$('#floorText')])
      if((e.matches('.store-tile')?[e.getBoundingClientRect()]:words(e)).some(r=>mine.some(m=>Math.min(m.right,r.right)-Math.max(m.left,r.left)>1&&Math.min(m.bottom,r.bottom)-Math.max(m.top,r.top)>1)))on.add(e.dataset.id||e.textContent);
  }
  [name.textContent,text.textContent]=was;goal.textContent=said;return {on:[...on],tops:tops.size};
});

test('a run starts with an endless pistol and nothing lying about; every kill pays by its kind, a boss heals and pays, the store heals for money; what was bought goes along',async({page})=>{
  test.setTimeout(420000);
  await ready(page,'Buyer');await start(page);
  const at=await now(page);expect(at).toMatchObject({score:0,purse:0,health:100,armor:0,gun:'pistol',floor:'L1',cars:[]});
  await expect(page.locator('#resTxt')).toContainText('∞');
  expect(await page.evaluate(()=>{const s=HollowGame.snapshot();return [s.ammoPickups.length,s.laserPickups.length];}),'nothing to pick up').toEqual([0,0]);
  // One of each kind close by, caught in a laser burst from the store: the easy one pays least, the big one most.
  for(const kind of ['zombie','burnt','maw']){
    const [dead,pays]=await page.evaluate(kind=>{
      const T=HollowTest,E=T.eclipse();T.pose({x:0,z:6.5,yaw:0});T.store('points',HollowStore.ITEMS.laser.price);T.store('buy','laser');
      const e=E.debug.riser(kind,{x:0,z:6.5,yaw:0},3,5);T.advance(6);e.pos.x=0;e.pos.z=3;if(e.pos.y>2)e.pos.y=1;
      const was=T.store().score;T.action('laser',true);T.advance(1);return [!!e.dead,T.store().score-was];},kind);
    expect(dead,kind+' falls').toBe(true);expect(pays,kind+' pays').toBe(STORE.bounty(kind));
  }
  expect(STORE.bounty('zombie')).toBeLessThan(STORE.bounty('burnt'));expect(STORE.bounty('burnt')).toBeLessThan(STORE.bounty('maw'));expect(STORE.bounty('maw')).toBeLessThan(STORE.bounty('colossus'));
  // Health is bought when some is missing, for the price on its tile; for nothing it comes with the boss and at no other time.
  expect(await page.evaluate(()=>{const T=HollowTest;T.store('points',HollowStore.ITEMS.health.price+5-T.store().purse);T.health(100);const whole=T.store('buy','health').sold;T.health(35);const sold=T.store('buy','health').sold,s=T.store();T.health(35);const poor=T.store('buy','health').sold;
    return [whole.sold,whole.does,sold.sold,s.health,s.purse,poor.sold,poor.does,poor.need];})).toEqual([false,'full',true,100,5,false,'buy',STORE.ITEMS.health.price-5]);
  await page.evaluate(()=>{HollowTest.pose({x:0,z:2.6,yaw:0});HollowTest.eclipse().activate();HollowTest.health(35);});
  let boss=false;
  for(let i=0;i<90&&!boss;i++){
    const r=await page.evaluate(()=>{const T=HollowTest,E=T.eclipse();T.guard();const before=T.store().health;for(const e of [...E.enemies()])if(!e.dead&&e.type!=='colossus')E.hit(e,999,null);T.advance(5);
      return {boss:[...E.enemies()].some(e=>!e.dead&&e.type==='colossus'),before,health:T.store().health};});
    expect(r.before,'nothing heals before it').toBe(35);boss=r.boss;if(boss)expect(r.health).toBe(100);
  }
  expect(boss,'The Congregation comes').toBe(true);await shot(page,'store-1-boss');
  expect(await page.evaluate(()=>{const T=HollowTest,E=T.eclipse(),was=T.store().score;E.hit([...E.enemies()].find(e=>!e.dead&&e.type==='colossus'),9999,null);T.advance(1);return T.store().score-was;})).toBe(STORE.bounty('colossus'));
  // On to the next level: the gun, the armour and what is left of the points go along, and it starts with full health.
  await points(page,STORE.ITEMS.smg.price+STORE.ITEMS.armor.price+STORE.ITEMS.frag.price+700);const had=await page.evaluate(()=>{const T=HollowTest;for(const id of ['smg','armor','frag'])if(!T.store('buy',id).sold)throw new Error('not sold: '+id);T.health(20);return T.store().purse;});
  await page.evaluate(()=>{const g=HollowEclipse.GATE;HollowTest.eclipse().settle();HollowTest.pose({x:g.x,z:g.z-8});});
  await page.waitForFunction(()=>HollowGame.snapshot().floorCode==='L2',null,{timeout:150000});await playing(page);
  const there={floor:'L2',gun:'smg',armor:100,health:100,purse:had,frags:1};expect(await now(page)).toMatchObject(there);
  // They are still there after a reload and Continue.
  await page.reload();await page.waitForFunction(()=>!!window.HollowTest);await expect(page.locator('#continueBtn')).toHaveText('Continue L2');await page.locator('#continueBtn').click();await playing(page);
  expect(await now(page)).toMatchObject(there);
});

test('B opens the store over the running game: the pointer and two digits buy, the survivor can walk, B and Pause close it',async({page})=>{
  test.setTimeout(240000);
  await ready(page,'Buyer');await start(page);const money=STORE.ITEMS.shotgun.price+STORE.ITEMS.frag.price+700,comma=n=>String(n).replace(/\B(?=(\d{3})+$)/g,',');await points(page,money);
  await expect(page.locator('#store')).toBeHidden();
  await page.mouse.click(500,300);await page.waitForFunction(()=>document.pointerLockElement===document.getElementById('game'),null,{timeout:20000});
  await page.keyboard.press('b');await expect(page.locator('#store')).toHaveClass(/on/);
  // Nothing of the world behind it is blurred or stopped, and what it costs shows on every tile.
  expect(await page.evaluate(()=>[getComputedStyle(document.getElementById('store')).backdropFilter,HollowGame.snapshot().state])).toEqual(['none','play']);
  await expect(page.locator(tile('shotgun')+' .store-price')).toHaveText(comma(STORE.ITEMS.shotgun.price));await expect(page.locator(tile('minigun'))).toHaveClass(/is-dear/);
  const from=await page.evaluate(()=>HollowGame.snapshot().simulationTime??HollowGame.snapshot().time);
  const box=await page.locator(tile('shotgun')).boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:6});
  await expect.poll(()=>page.evaluate(()=>HollowTest.store().hot),{timeout:20000}).toBe('shotgun');await page.mouse.down();await page.mouse.up();
  await expect.poll(async()=>(await now(page)).gun,{timeout:20000}).toBe('shotgun');expect((await now(page)).purse).toBe(money-STORE.ITEMS.shotgun.price);
  // 5: the grenades; 3 there: a frag. Now it sells rounds for the shotgun, and the minigun says how much is missing.
  await page.keyboard.press('5');await page.keyboard.press('3');await expect.poll(async()=>(await now(page)).purse,{timeout:20000}).toBe(700);expect((await now(page)).frags).toBe(1);
  await expect(page.locator(tile('shotgun')+' .store-note')).toContainText('rounds');await shot(page,'store-2-open');
  // In windows of every kind, a phone's and a tablet's too, the line at the top lies on none of what stands below it.
  const window0=page.viewportSize();
  for(const [width,height,touch] of [[800,450],[960,540],[1000,620],[1280,600],[1920,1080],[568,320,true],[667,375,true],[844,390,true],[1024,600,true],[360,640,true],[390,844,true]]){
    await page.setViewportSize({width,height});await page.evaluate(touch=>document.body.classList.toggle('touch-mode',!!touch),touch);
    expect(await line(page),`${width} by ${height}${touch?', under a finger':''}`).toEqual({on:[],tops:1});
  }
  await page.evaluate(()=>document.body.classList.remove('touch-mode'));await page.setViewportSize(window0);
  const was=await page.evaluate(()=>HollowTest.me());await page.keyboard.down('w');
  await expect.poll(async()=>{const m=await page.evaluate(()=>HollowTest.me());return Math.hypot(m.x-was.x,m.z-was.z);},{timeout:20000}).toBeGreaterThan(.5);await page.keyboard.up('w');
  expect((await now(page)).open,'still open after a walk').toBe(true);if(from!==undefined)expect(await page.evaluate(()=>HollowGame.snapshot().simulationTime??HollowGame.snapshot().time)).toBeGreaterThan(from);
  await page.keyboard.press('b');await expect(page.locator('#store')).toBeHidden();
  await page.keyboard.press('b');await expect(page.locator('#store')).toHaveClass(/on/);await page.evaluate(()=>HollowTest.pause());await expect(page.locator('#store')).toBeHidden();
  // A car is set down where there is room, out in front of whoever pays.
  await page.locator('#resumeBtn').click();await playing(page);await points(page,STORE.ITEMS.pickup.price);
  expect(await page.evaluate(()=>{HollowTest.pose({x:2,z:110,yaw:0});return HollowTest.store('buy','pickup').sold.sold;})).toBe(true);expect((await now(page)).cars).toEqual(['pickup']);
});

test.describe('on a phone',()=>{
  test.use({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  test('a tap on the score opens it, a tap on a gun buys it, a tap beside it closes it',async({page})=>{
    test.setTimeout(240000);
    await ready(page,'Tapper');await start(page);const {smg,health}=STORE.ITEMS,money=smg.price+smg.ammo+health.price+50;await points(page,money);
    const tap=async selector=>{const r=await page.locator(selector).boundingBox();await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);};
    await tap('.touch-store');await expect(page.locator('#store')).toHaveClass(/on/);await expect(page.locator('#touchControls')).toBeHidden();
    await tap(tile('smg'));await expect.poll(async()=>(await now(page)).gun,{timeout:20000}).toBe('smg');expect((await now(page)).purse).toBe(money-smg.price);
    await tap(tile('smg'));await expect.poll(async()=>(await now(page)).purse,{timeout:20000}).toBe(money-smg.price-smg.ammo);
    // Hurt, a tap on Health makes one whole; a second one costs nothing.
    await page.evaluate(()=>HollowTest.health(28));await expect(page.locator(tile('health')+' .store-price')).toHaveText('1,500');await shot(page,'store-3-phone-hurt');
    await tap(tile('health'));await expect.poll(async()=>(await now(page)).health,{timeout:20000}).toBe(100);expect((await now(page)).purse).toBe(50);
    await expect(page.locator(tile('health')+' .store-price')).toHaveText('Full');await tap(tile('health'));expect((await now(page)).purse).toBe(50);
    await tap(tile('minigun'));await expect(page.locator('.store-say')).toContainText('more needed');expect((await now(page)).gun).toBe('smg');await shot(page,'store-3-phone');
    await page.touchscreen.tap(422,260);await expect(page.locator('#store')).toBeHidden();await expect(page.locator('#touchControls')).toBeVisible();
  });
});

test('co-op: each has points of their own, a car one buys stands there for both, the boss heals and pays both',async({page,browser})=>{
  test.setTimeout(600000);
  // (the partner in a browser of its own: a page behind another in the same one gets no animation frames)
  const other=await browser.browserType().launch(test.info().project.use.launchOptions),mate=await other.newPage({viewport:{width:640,height:400}});await page.setViewportSize({width:640,height:400});
  try{
    await ready(page,'Host','&renderer=webgl');await ready(mate,'Mate','&renderer=webgl');   // (two of them on one machine without a graphics card: the lighter way to draw)
    await page.click('#coopBtn');await page.click('#coopCreate');await page.waitForSelector('#coopLobby',{state:'visible'});
    const level=await page.evaluate(()=>[...document.querySelectorAll('#coopFloor option')].find(o=>o.dataset.code==='L1')?.value);await page.locator('#coopFloor').selectOption(level,{force:true});
    const code=await page.locator('#coopCode').textContent();await mate.click('#coopBtn');await mate.fill('#coopCodeIn',code);await mate.click('#coopJoinForm button');
    await expect(page.locator('#coopStart')).toBeEnabled({timeout:30000});await page.click('#coopStart');
    for(const p of [page,mate]){await playing(p);await p.evaluate(()=>{HollowTest.silence();HollowTest.guard();});}
    await page.evaluate(()=>HollowTest.pose({x:2,z:110,yaw:0}));await mate.evaluate(()=>HollowTest.pose({x:-6,z:110,yaw:0}));
    await points(mate,STORE.ITEMS.pickup.price);expect((await now(page)).purse,'the host has none of them').toBe(0);
    expect(await mate.evaluate(()=>HollowTest.store('buy','pickup').sold.sold)).toBe(true);
    await page.waitForFunction(()=>HollowTest.vehicles().length===1,null,{timeout:30000});
    const [mine,theirs]=await Promise.all([page,mate].map(p=>p.evaluate(()=>{const v=HollowTest.vehicles()[0];return [v.id,v.kind,Math.round(v.x),Math.round(v.z)];})));expect(theirs).toEqual(mine);
    // The night, moved on to its last wave: the boss comes for both, who are hurt, and pays both as it falls.
    for(const p of [page,mate])await p.evaluate(()=>HollowTest.pose({x:0,z:3,yaw:0}));await page.waitForTimeout(800);expect(await page.evaluate(()=>HollowTest.eclipse().activate())).toBe(true);
    await expect.poll(()=>page.evaluate(()=>{const E=HollowTest.eclipse();if(E.phase==='ritual')E.skip(2);return E.phase;}),{timeout:60000}).toBe('night');
    for(const p of [page,mate])await p.evaluate(()=>HollowTest.health(30));const before=[(await now(page)).score,(await now(mate)).score];
    await page.evaluate(()=>HollowTest.eclipse().skip(HollowEclipse.WAVES[2]+1));
    // (It waits up to fifteen seconds of the game for the others to fall, and two games on one slow machine run at a fifth of the time.)
    for(const p of [page,mate])await p.waitForFunction(()=>HollowTest.store().health===100,null,{timeout:180000});
    await page.evaluate(()=>{const E=HollowTest.eclipse();E.hit([...E.enemies()].find(e=>!e.dead&&e.type==='colossus'),9999,null);});
    for(const [i,p] of [page,mate].entries())await expect.poll(async()=>(await now(p)).score-before[i],{timeout:120000}).toBeGreaterThanOrEqual(STORE.bounty('colossus'));
  }finally{await other.close().catch(()=>{});}
});

test('?store=0 keeps the rules from before it: boxes and cars lie about, no store',async({page})=>{
  test.setTimeout(200000);
  await ready(page,'Finder','&store=0');await page.locator('#startDarkBtn').click();await playing(page);
  expect(await page.evaluate(()=>[HollowTest.store(),HollowGame.snapshot().ammoPickups.length>0,HollowTest.vehicles().length>0])).toEqual([null,true,true]);
  await page.keyboard.press('b');await expect(page.locator('#store')).toBeHidden();
});
