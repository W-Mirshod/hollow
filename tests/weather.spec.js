const {test,expect}=require('@playwright/test');

// Weather in the real game: a storm over B2 The Eclipse with rain, cloud and a bolt that thins the fog for a moment, B1
// hearing it through the roof (no rain indoors), none of it over the dry sea of L3 Blood Eclipse, and a co-op host's storm
// and strikes reaching the guest.
// Screenshots go to artifacts/weather-*.png.
let pages=[];
test.beforeEach(()=>{pages=[];});
test.afterEach(()=>expect(pages.flatMap(page=>page.hollowErrors),'No uncaught game or shader errors').toEqual([]));

async function ready(page,name,quality='low',query=''){
  page.hollowErrors=[];pages.push(page);
  page.on('pageerror',error=>page.hollowErrors.push(error.message));
  page.on('console',message=>{const text=message.text();if((message.type()==='error'&&/WebGL|WebGPU|WGSL|shader|GL_INVALID|Startup failed/i.test(text))||/ - While (?:calling|validating|encoding|finishing|creating)|\[Invalid [A-Z]|weather disabled/.test(text))page.hollowErrors.push(text);});
  await page.addInitScript(([name,quality])=>{
    localStorage.setItem('hollow.playerName',name);
    localStorage.setItem('hollow.settings',JSON.stringify({quality,motion:false,effects:true,sensitivity:1,volume:0}));
  },[name,quality]);
  await page.goto('/?qa=1'+query);
  await page.waitForFunction(()=>!!window.HollowGame&&typeof window.HollowTest?.advance==='function');
}
const snapshot=page=>page.evaluate(()=>HollowGame.snapshot());
const weather=page=>page.evaluate(()=>HollowTest.weather.snapshot());

test('a storm over The Eclipse: rain, cloud, a bolt that throws the fog back; B1 hears it through the roof; L3 stays dry',async({page})=>{
  test.setTimeout(420000);
  await ready(page,'Weather QA','medium','&b1=1'); // runs start on the Eclipse now; B1 is off the route without ?b1=1
  await page.locator('#startDarkBtn').click();
  await expect.poll(async()=>(await snapshot(page)).state,{timeout:120000}).toBe('play');

  // B1 first: indoors, the storm is heard and lightly seen, never rained on
  await page.evaluate(()=>{HollowTest.silence();HollowTest.weather.freeze(true);HollowTest.weather.force('storm');});
  await expect.poll(async()=>(await weather(page)).phase).toBe('storm');
  let w=await weather(page);
  expect(w.level).toBe('b1');expect(w.drops).toBe(0);expect(w.clouds).toBe(false);

  // B2 The Eclipse, under the open sky
  await page.evaluate(()=>{HollowTest.floor(1,4242);HollowTest.silence();});
  await expect.poll(async()=>(await weather(page)).level,{timeout:60000}).toBe('hollow');
  await page.evaluate(()=>{HollowTest.weather.freeze(true);HollowTest.weather.force('storm');});
  await expect.poll(async()=>(await weather(page)).drops,{timeout:60000}).toBeGreaterThan(500);
  w=await weather(page);
  expect(w.clouds).toBe(true);expect(w.splashes).toBeGreaterThan(0);expect(w.fog).toBeGreaterThan(1.2);
  const fogBefore=(await snapshot(page)).weather.look.fog;
  await page.waitForTimeout(2500);
  await page.screenshot({path:'artifacts/weather-b2-storm.png'});

  // a strike 150 m ahead, held at its first stroke: the bolt shows, the fog thins, the sky and moon light up
  await page.evaluate(()=>{HollowTest.weather.strike({dist:150,turn:.25});HollowTest.weather.hold(.02);});
  await expect.poll(async()=>(await weather(page)).bolt).toBe(true);
  w=await weather(page);
  expect(w.flash).toBeGreaterThan(.8);expect(w.strikes).toBeGreaterThan(0);
  expect(w.look.fog).toBeLessThan(fogBefore*.6);expect(w.look.moonAdd).toBeGreaterThan(0);expect(w.look.exposure).toBeGreaterThan(1);
  await page.waitForTimeout(2500);
  await page.screenshot({path:'artifacts/weather-b2-lightning.png'});
  await page.evaluate(()=>HollowTest.weather.hold(null));
  await expect.poll(async()=>(await weather(page)).flash,{timeout:30000}).toBe(0);
  expect((await weather(page)).bolt).toBe(false);

  // calm again: the rain eases off on its own
  await page.evaluate(()=>HollowTest.weather.force('calm'));
  await expect.poll(async()=>(await weather(page)).drops,{timeout:90000}).toBe(0);

  // L3 Blood Eclipse: no rain falls on the floor of a sea that stood up
  await page.evaluate(()=>{HollowTest.floor(HollowTest.route().ossuary,4242);HollowTest.silence();});
  await expect.poll(async()=>(await weather(page)).level,{timeout:60000}).toBe('bloodeclipse');
  await page.evaluate(()=>HollowTest.weather.force('storm'));
  await expect.poll(async()=>(await weather(page)).phase).toBe('storm');
  await page.waitForTimeout(1500);w=await weather(page);
  expect(w.drops).toBe(0);expect(w.splashes).toBe(0);
});

test('co-op: the host\'s storm and its lightning reach the guest',async({browser})=>{
  test.setTimeout(600000);
  const contexts=await Promise.all([0,1].map(()=>browser.newContext({viewport:{width:480,height:300}})));
  const [host,guest]=await Promise.all(contexts.map(context=>context.newPage()));
  try{
    await ready(host,'Host');await ready(guest,'Guest');
    await host.locator('#coopBtn').click();await host.locator('#coopCreate').click();await expect(host.locator('#coopLobby')).toBeVisible();
    const code=await host.locator('#coopCode').textContent();
    await guest.locator('#coopBtn').click();await guest.locator('#coopCodeIn').fill(code);await guest.locator('#coopJoinForm button').click();
    await expect(host.locator('#coopStart')).toBeEnabled();await host.locator('#coopStart').click();
    for(const page of [host,guest])await expect.poll(async()=>(await snapshot(page)).state,{timeout:60000}).toBe('play');
    await host.evaluate(()=>{HollowTest.silence();HollowTest.freezeAI(true);HollowTest.weather.freeze(true);HollowTest.weather.force('storm');});
    // a guest's own schedule never runs: its phase comes from the host
    await expect.poll(async()=>(await weather(guest)).phase,{timeout:60000}).toBe('storm');
    const before=(await weather(guest)).strikes;
    await host.evaluate(()=>HollowTest.weather.strike({dist:200}));
    await expect.poll(async()=>(await weather(guest)).strikes,{timeout:60000}).toBeGreaterThan(before);
    expect((await weather(guest)).strikes).toBe((await weather(host)).strikes);
    await host.evaluate(()=>HollowTest.weather.force('calm'));
    await expect.poll(async()=>(await weather(guest)).phase,{timeout:60000}).toBe('calm');
  }finally{await Promise.all(contexts.map(context=>context.close()));}
});
