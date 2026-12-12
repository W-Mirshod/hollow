const {test,expect}=require('@playwright/test');
// The Eclipse's cars and helicopters and the sidearm wear their real models (models/vehicles/, models/guns/) once
// those load, with their moving parts working; ?vehmodels=0&gunmodels=0 keeps the built stand-ins.
let pages=[];
test.beforeEach(()=>{pages=[];});
test.afterEach(()=>expect(pages.flatMap(page=>page.hollowErrors),'No uncaught game or shader errors').toEqual([]));
async function start(page,query=''){
  page.hollowErrors=[];pages.push(page);
  page.on('pageerror',error=>page.hollowErrors.push(error.message));
  await page.addInitScript(()=>{
    localStorage.setItem('hollow.playerName','Models QA');
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0}));
  });
  await page.goto('/?qa=1'+query);
  await page.waitForFunction(()=>!!window.HollowGame&&typeof window.HollowTest?.advance==='function');
  await page.locator('#startDarkBtn').click();
  await expect.poll(()=>page.evaluate(()=>HollowGame.snapshot().state)).toBe('play');
  await page.evaluate(()=>HollowTest.silence());
}
const KINDS=['ambulance','cruiser','gunship','hearse','jeep','pickup','scout'];

test('every vehicle on The Eclipse and the sidearm wear their models, wheels and rotors still turn',async({page})=>{
  await start(page);
  await expect.poll(()=>page.evaluate(()=>[...new Set(HollowTest.vehicleModels())].sort()),{timeout:90000}).toEqual(KINDS);
  const parts=await page.evaluate(()=>HollowTest.vehicleParts());
  for(const v of parts){
    expect(v.model,`${v.kind} model shown`).toBe(true);
    if(v.type==='car')expect(v.wheels,`${v.kind} has its four model wheels`).toBe(4);
    else{expect(v.rotor,`${v.kind} rotor from the model`).toBe(true);expect(v.tail,`${v.kind} tail rotor from the model`).toBe(true);}
  }
  // The pistol is the gun in hand at the start: its model replaces the shapes, the slide rides the bolt joint.
  await expect.poll(()=>page.evaluate(()=>HollowTest.gunModel()),{timeout:60000}).toEqual({kind:'pistol',wearing:true,slide:true,magazine:true});
});

test('?vehmodels=0&gunmodels=0 keeps the built stand-ins and downloads no model',async({page})=>{
  const asked=[];page.on('request',r=>{if(/models\/(vehicles|guns)\//.test(r.url()))asked.push(r.url());});
  await start(page,'&vehmodels=0&gunmodels=0');
  await expect.poll(()=>page.evaluate(()=>HollowTest.vehicles().length)).toBeGreaterThan(0);
  await page.evaluate(()=>HollowTest.advance(1));
  expect(await page.evaluate(()=>HollowTest.vehicleModels())).toEqual([]);
  expect(await page.evaluate(()=>HollowTest.gunModel().wearing)).toBe(false);
  expect(asked).toEqual([]);
});
