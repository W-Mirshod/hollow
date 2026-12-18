// The background score (public/score.js) in the running game: a quiet bed while playing, a swell on a scare that
// climbs in pitch and settles back, the stinger hook, and ?music=0.
const {test,expect}=require('@playwright/test');

test.setTimeout(180000);
test.use({screenshot:'off',trace:'off'});

let errors=[];
test.beforeEach(({page})=>{
  errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
});
test.afterEach(()=>expect(errors,'No console errors').toEqual([]));

async function start(page,query=''){
  await page.addInitScript(()=>{
    localStorage.setItem('hollow.playerName','Score QA');
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:true,sensitivity:1,volume:.7,effects:true}));
  });
  await page.goto('/?qa=1'+query);
  await page.waitForFunction(()=>!!window.HollowTest&&!!window.HollowGame);
  await page.locator('#startDarkBtn').click();
  await expect.poll(()=>page.evaluate(()=>HollowGame.snapshot().state)).toBe('play');
}
const score=page=>page.evaluate(()=>HollowGame.snapshot().score);

test('a quiet bed plays, a scare swells it and bends it up, then it settles back',async({page})=>{
  await start(page);
  await expect.poll(async()=>(await score(page))?.built,{timeout:20000}).toBe(true);
  await expect.poll(async()=>(await score(page)).level,{timeout:20000}).toBeGreaterThan(.15);
  const bed=await score(page);
  expect(bed.level).toBeLessThanOrEqual(.25);
  await page.evaluate(()=>HollowTest.music('swell','scare'));
  await expect.poll(async()=>(await score(page)).level,{timeout:5000}).toBeGreaterThan(.4);
  const peak=await score(page);
  expect(peak.swell.kind).toBe('scare');
  await expect.poll(async()=>(await score(page)).bend,{timeout:5000}).toBeGreaterThan(100);
  expect(await page.evaluate(()=>HollowGame.snapshot().audioLog.some(e=>e.src==='score'&&e.cue==='scare'))).toBe(true);
  await expect.poll(async()=>(await score(page)).swell,{timeout:15000}).toBe(null);
  await expect.poll(async()=>(await score(page)).level,{timeout:15000}).toBeLessThan(.25);
});

test('every stinger swells the score (a first sighting through drama)',async({page})=>{
  await start(page);
  await page.evaluate(()=>{HollowTest.drama('skip');HollowTest.drama('reveal','stalker');});
  await expect.poll(()=>page.evaluate(()=>HollowGame.snapshot().audioLog.some(e=>e.src==='score'&&e.cue==='reveal')),{timeout:5000}).toBe(true);
});

test('?music=0 keeps the score silent',async({page})=>{
  await start(page,'&music=0');
  await page.waitForTimeout(3000);
  await page.evaluate(()=>HollowTest.music('swell','scare'));
  const s=await score(page);
  expect(s.built).toBe(false);
  expect(s.enabled).toBe(false);
});
