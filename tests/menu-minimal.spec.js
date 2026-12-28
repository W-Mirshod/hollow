const {test,expect}=require('@playwright/test');

let errors=[];
test.beforeEach(({page})=>{
  errors=[];page.on('pageerror',error=>errors.push(error.message));
});
test.afterEach(()=>expect(errors,'No opening-screen runtime errors').toEqual([]));

const viewports=[{width:1280,height:800},{width:390,height:844},{width:320,height:568},{width:844,height:390}];

async function ready(page,name,scores,settings){
  await page.addInitScript(({name,scores,settings})=>{
    if(name)localStorage.setItem('hollow.playerName',name);
    if(scores)localStorage.setItem('hollow.scores',JSON.stringify(scores));
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,effects:false,volume:0,sensitivity:1,...settings}));
  },{name,scores,settings});
  await page.goto('/');await page.waitForFunction(()=>!!window.HollowGame);
}

async function expectMenuLayout(page,viewport){
  await page.setViewportSize(viewport);
  const menu=page.locator('#menu');
  await menu.evaluate(node=>node.scrollTop=0);
  // The wordmark, the actions and the player's name; no scoreboard on the main screen.
  await expect(menu.locator('#menuTitle')).toHaveCount(0);
  await expect(menu.locator('aside.scores-detail')).toBeHidden();
  await expect(menu.locator('.menu-foot .who #changeName #whoName')).toBeVisible();
  await expect(menu.locator('.menu-foot .who #changeName')).toHaveAccessibleName('Change player name');
  await expect(menu.locator('.menu-list button')).toHaveText(['Play','Multiplay']);
  await expect(menu.getByRole('button',{name:'Story',exact:true})).toHaveCount(0);
  for(const [id,name] of [['startDarkBtn','Play'],['coopBtn','Multiplay']]){
    const action=menu.getByRole('button',{name,exact:true});
    await expect(action).toHaveAttribute('id',id);
    await expect(action).toBeInViewport({ratio:1});
  }
  await expect.poll(()=>menu.evaluate(node=>node.scrollWidth<=node.clientWidth+1),
    {message:'No horizontal menu overflow at '+viewport.width+'x'+viewport.height}).toBe(true);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),
    {message:'No horizontal page overflow at '+viewport.width+'x'+viewport.height}).toBe(true);
  if(viewport.width===1280){
    await expect(menu.locator('.menu-foot')).toBeInViewport({ratio:1});
    await expect.poll(async()=>{
      const foot=await menu.locator('.menu-foot').boundingBox(),actions=await menu.locator('.menu-list').boundingBox();
      return !!foot&&!!actions&&foot.y>=actions.y+actions.height;
    },{message:'Player line sits below the desktop actions'}).toBe(true);
  }
}

test('menu keeps actions in view, the scoreboard off the main screen across viewports',async({page})=>{
  await page.route('**/api/scores',route=>route.fulfill({json:[]}));
  await ready(page,'Menu QA');
  const board=page.locator('#menu .scores-detail .board');
  await expect(board.locator('.boardScope')).toHaveText('All players');
  await expect(board.locator('h2')).toHaveText('Scoreboard');
  await expect(board.locator('.empty')).toContainText('No scores yet');
  // The level picker has no label text: its options are the floor codes alone.
  // B1 is off the route, so the picker starts at The Eclipse: four levels, then the town as a night of its own.
  await expect(page.locator('#startFloor')).toHaveAccessibleName('Level');
  await expect(page.locator('#startFloor option').first()).toHaveText('Level 1');
  expect(await page.locator('#startFloor option').allTextContents()).toEqual(['Level 1','Level 2','Level 3','Level 4','Who is alive?']);
  expect(await page.locator('#startFloor option').evaluateAll(o=>o.map(x=>x.title))).toEqual(['The Eclipse','Who is alive?','Blood Eclipse','The Hollow Heart','Who is alive?']);
  await expect(page.locator('#aliveBtn')).toHaveCount(0);
  for(const viewport of viewports){
    await expectMenuLayout(page,viewport);
    await expect(page.locator('#howToBtn, #howTo')).toHaveCount(0);
    if(viewport.width===1280)await page.screenshot({path:'artifacts/opening-menu-desktop.png'});
    if(viewport.width===390)await page.screenshot({path:'artifacts/opening-menu-phone.png'});
  }
  await page.setViewportSize({width:1280,height:800});
  await expect(board).toBeHidden();
});

const scene=page=>page.evaluate(()=>HollowMenuScene.snapshot());

test('the scene behind the menus lives while they are open and gives everything back when they close',async({page})=>{
  await page.route('**/api/scores',route=>route.fulfill({json:[]}));
  await page.setViewportSize({width:960,height:600});
  await page.addInitScript(()=>{localStorage.setItem('hollow.playerName','Scene QA');localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:true,effects:true,volume:0,sensitivity:1}));});
  // The test machine draws in software, where the scene would be a still picture: menufx=1 asks for the live one.
  await page.goto('/?menufx=1');await page.waitForFunction(()=>!!window.HollowGame);
  await expect.poll(async()=>(await scene(page)).ready).toBe(true);
  expect(await scene(page)).toMatchObject({mode:'live',view:'wide',near:false});
  const before=(await scene(page)).frames;
  await expect.poll(async()=>(await scene(page)).frames).toBeGreaterThan(before);
  // The light falters, and they are nearer when it is back.
  await page.waitForTimeout(4500);await page.evaluate(()=>HollowMenuScene.falter());
  await expect.poll(async()=>(await scene(page)).near,{timeout:15000}).toBe(true);
  await page.setViewportSize({width:390,height:844});
  await expect.poll(async()=>(await scene(page)).view).toBe('tall');
  await page.locator('#coopBtn').click();await expect(page.locator('#menuScene')).toBeVisible();expect((await scene(page)).running).toBe(true);
  await page.locator('#coopBack').click();await page.locator('#startDarkBtn').click();
  await expect(page.locator('#menuScene')).toBeHidden();
  await expect.poll(async()=>(await scene(page)).mode).toBe('none');
  await expect(page.locator('#menuScene canvas')).toHaveCount(0);
});

test('with disturbing effects off the scene is a still picture',async({page})=>{
  await page.route('**/api/scores',route=>route.fulfill({json:[]}));
  await page.addInitScript(()=>{localStorage.setItem('hollow.playerName','Calm QA');localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,effects:false,volume:0,sensitivity:1}));});
  await page.goto('/?menufx=1');await page.waitForFunction(()=>!!window.HollowGame);
  await expect.poll(async()=>(await scene(page)).ready).toBe(true);
  expect(await scene(page)).toMatchObject({mode:'still',running:false});
});

test('level pictures pick the level, and the two pickers and their pictures stay the same',async({page})=>{
  await page.route('**/api/scores',route=>route.fulfill({json:[]}));
  await ready(page,'Level QA');
  const cards=page.locator('#menu .level');
  await expect(cards).toHaveCount(5);
  await expect(cards.locator('small')).toHaveText(['Level 1','Level 2','Level 3','Level 4','One night']);
  await expect(cards.locator('b')).toHaveText(['The Eclipse','Who is alive?','Blood Eclipse','The Hollow Heart','Who is alive?']);
  await expect(page.locator('#menu .level.on b')).toHaveText('The Eclipse');
  await cards.nth(2).click();
  await expect(page.locator('#startFloor option:checked')).toHaveText('Level 3');
  await expect(page.locator('#coopFloor option:checked')).toHaveText('Level 3');
  await expect(page.locator('#menu .level.on b')).toHaveText('Blood Eclipse');
  await page.locator('#startFloor').focus();await page.keyboard.press('ArrowDown');
  await expect(page.locator('#menu .level.on b')).toHaveText('The Hollow Heart');
  for(const picture of await cards.locator('i').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).backgroundImage.slice(5,-2)))){
    expect((await page.request.get(picture)).headers()['content-type'],picture).toBe('image/webp');
  }
});

for(const source of ['shared','local fallback']){
  test('populated '+source+' leaderboard and long player name stay responsive',async({page})=>{
    // A name of its own for each: a name belongs to the browser that took it, and every test is a new browser on one server.
    const name='WWWWWWWWWWWWWWWWW'+(source==='shared'?'W':'M'),uid='menu_qa_player';
    const scores=Array.from({length:12},(_,i)=>({
      name:i===11?name:'Runner '+(i+1),time:60+i*10,kills:i%13,at:1700000000000+i,
      uid:i===11?uid:'menu_runner_'+i
    }));
    await page.addInitScript(uid=>localStorage.setItem('hollow.uid',uid),uid);
    await page.route('**/api/scores',route=>source==='shared'
      ?route.fulfill({json:scores.slice().reverse()})
      :route.fulfill({status:503,json:{error:'Scoreboard unavailable'}}));
    await ready(page,name,source==='local fallback'?scores.slice().reverse():[]);
    const board=page.locator('#menu .scores-detail .board'),rows=board.locator('.boardList li:not(.gap)');
    await expect(board.locator('.boardScope')).toHaveText(source==='shared'?'All players':'This browser');
    await expect(page.locator('#whoName')).toHaveText(name);
    await expect(rows).toHaveCount(11);
    await expect(rows.locator('.rk')).toHaveText(['1','2','3','4','5','6','7','8','9','10','12']);
    await expect(rows.first().locator('.nm')).toHaveText('Runner 1');
    await expect(rows.first().locator('.tm')).toHaveText('1:00.0');
    await expect(board.locator('.boardList .gap')).toHaveCount(1);
    await expect(board.locator('.boardList .me .nm')).toHaveText(name);
    await expect(board.locator('.boardList .me .tm')).toHaveText('2:50.0');
    await expect(board.locator('.boardMine')).toHaveText('Your best: #12 of 12 · escaped in 2:50.0');
    if(source==='local fallback'){
      await expect(board.locator('.boardFoot')).toHaveText('Scores are saved on this browser.');
      await expect(page.locator('#menuShare')).toHaveJSProperty('hidden',false);
      await expect(page.locator('#menuCode')).toHaveText(/^HOLLOW-/);
    }
    for(const viewport of viewports)await expectMenuLayout(page,viewport);
  });
}

test('co-op and fallen runs are listed on the menu scoreboard with scores, and both of the player\u2019s bests stay listed',async({page})=>{
  const name='Board QA',uid='menu_board_qa';
  const run=(i,fields)=>({uid:'menu_other_'+i,name:'Player '+i,mode:'solo',partner:'',escaped:false,time:300,kills:0,score:900-(i-3)*50,at:i,...fields});
  const served=[
    run(1,{name:'Alice',mode:'coop',partner:'Bob',escaped:true,time:252.3,kills:6,score:1250}),
    run(2,{name:'Bob',mode:'coop',partner:'Alice',escaped:true,time:252.3,kills:4,score:900}),
    ...Array.from({length:9},(_,i)=>run(3+i,{})),
    {uid,name,mode:'coop',partner:'Alice',escaped:false,time:61.5,kills:1,score:120,at:20},
    {uid,name,mode:'solo',partner:'',escaped:false,time:45,kills:0,score:40,at:21},
    // Another player on this browser is not this player.
    {uid,name:'Sibling',mode:'solo',partner:'',escaped:false,time:20,kills:0,score:10,at:22}
  ];
  await page.addInitScript(uid=>localStorage.setItem('hollow.uid',uid),uid);
  await page.route('**/api/scores',route=>route.fulfill({json:served.slice().reverse()}));
  await ready(page,name);
  const board=page.locator('#menu .scores-detail .board'),rows=board.locator('.boardList li:not(.gap)');
  await expect(board.locator('.boardScope')).toHaveText('All players');
  await expect(rows.locator('.rk')).toHaveText(['1','2','3','4','5','6','7','8','9','10','12','13']);
  await expect(rows.locator('.nm')).toHaveText(['Alice','Bob',...Array.from({length:8},(_,i)=>'Player '+(3+i)),name,name]);
  await expect(rows.locator('.tg')).toHaveText(['co-op','co-op',...Array(8).fill('fell'),'co-op · fell','fell']);
  await expect(rows.locator('.sc')).toHaveText(['1,250','900','900','850','800','750','700','650','600','550','120','40']);
  await expect(rows.first().locator('.tm')).toHaveText('4:12.3');
  await expect(rows.first()).toHaveAttribute('title','Alice: escaped in 4:12.3 · 1,250 pts · co-op with Bob');
  await expect(board.locator('.boardList .gap')).toHaveCount(1);
  await expect(board.locator('.boardList .me .nm')).toHaveText([name,name]);
  await expect(board.locator('.boardMine')).toHaveText('Your best: #12 of 14 · lasted 1:01.5 · 120 pts · co-op with Alice');
  await expect(board.locator('.boardFoot')).toContainText('best solo and a best co-op run');
  for(const viewport of viewports)await expectMenuLayout(page,viewport);
});

test('short name entry, name changes, co-op and immediate entry preserve navigation',async({page})=>{
  await page.setViewportSize({width:390,height:844});await ready(page,null);
  await expect(page.locator('#name')).toBeVisible();await expect(page.locator('#name .board')).toHaveCount(0);
  await expect(page.locator('#nameSave')).toBeInViewport();
  await page.locator('#nameSave').click();await expect(page.locator('#nameErr')).toContainText('at least 2');
  await expect(page.locator('#nameSave')).toHaveText('OK');await expect(page.locator('#playerName')).toHaveAttribute('placeholder','Name');
  await page.getByRole('textbox',{name:'Name',exact:true}).fill('New guest');await page.locator('#nameSave').click();
  await expect(page.locator('#menu')).toBeVisible();await expect(page.locator('#whoName')).toHaveText('New guest');
  await page.getByRole('button',{name:'Change player name'}).click();await expect(page.locator('#playerName')).toHaveValue('New guest');
  await page.locator('#nameSave').click();await page.locator('#coopBtn').click();await expect(page.locator('#coop')).toBeVisible();
  await expect(page.locator('#coopCreate')).toBeInViewport({ratio:1});await expect(page.locator('#coopCodeIn')).toBeInViewport({ratio:1});
  await page.locator('#coopBack').click();await expect(page.locator('#menu')).toBeVisible();
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>HollowGame.snapshot().state)).toBe('play');await expect(page.locator('#hud')).toBeVisible();
});
