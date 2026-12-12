'use strict';
// The creepier creatures in the running game: the "behind you" scare (placed out of sight, gone in a flicker of the
// torch when you look), a stalker that stops when you stop, and one that backs out of a torch beam.
const {test,expect}=require('@playwright/test');

test.setTimeout(240000);
test.use({screenshot:'off',trace:'off'});
let runtimeErrors=[];
test.beforeEach(({page})=>{runtimeErrors=[];page.on('pageerror',error=>runtimeErrors.push(error.message));});
test.afterEach(()=>expect(runtimeErrors,'No uncaught errors').toEqual([]));

async function ready(page){
  await page.addInitScript(()=>{
    localStorage.setItem('hollow.playerName','Blackwater QA');
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0,effects:true}));
  });
  await page.goto('/?qa=1&b1=1');
  await page.waitForFunction(()=>!!window.HollowTest&&!!window.HollowGame);
  await page.locator('#startDarkBtn').click();
  await expect.poll(async()=>(await page.evaluate(()=>HollowGame.snapshot())).state).toBe('play');
  await page.evaluate(()=>HollowTest.silence());
}
// A straight run of open cells along z: three ahead of the survivor (-z) and four behind (+z).
const corridor=page=>page.evaluate(()=>{
  const g=HollowTest.maze(),W=g.length,S=3,open=(x,z)=>x>=0&&z>=0&&x<W&&z<W&&g[z][x]===0;
  for(let z=4;z<W-5;z++)for(let x=1;x<W-1;x++){let ok=true;for(let k=-3;k<=4;k++)if(!open(x,z+k))ok=false;if(ok)return {x:x*S+S/2,z:z*S+S/2};}
  return null;
});
const enemy=(page,i)=>page.evaluate(i=>HollowGame.snapshot().enemies[i],i);

test('behind you: a creature is put behind the survivor, out of sight, and vanishes in a torch flicker when seen',async({page})=>{
  await ready(page);const c=await corridor(page);expect(c).not.toBeNull();
  const placed=await page.evaluate(c=>{HollowTest.torch(true);HollowTest.enemy(1,{x:1.5,z:1.5,state:'wander'});HollowTest.pose({x:c.x,z:c.z,yaw:0});return HollowTest.scare();},c);
  expect(placed).toBe(true);
  let m=await enemy(page,1);
  expect(m.state).toBe('lurk');
  // Behind (+z), a few metres off.
  expect(m.z-c.z).toBeGreaterThan(4.5);expect(Math.hypot(m.x-c.x,m.z-c.z)).toBeLessThan(9.6);
  // Unseen, it stands still for a while.
  await page.evaluate(()=>HollowTest.advance(2));
  const still=await enemy(page,1);expect(still.state).toBe('lurk');expect(Math.hypot(still.x-m.x,still.z-m.z)).toBeLessThan(.01);
  // Turn round with the torch on: within a second it is gone, far away.
  await page.evaluate(c=>{HollowTest.pose({x:c.x,z:c.z,yaw:Math.PI});HollowTest.advance(1.2);},c);
  m=await enemy(page,1);
  expect(m.state).not.toBe('lurk');
  expect(Math.hypot(m.x-c.x,m.z-c.z)).toBeGreaterThan(15);
});

test('behind you: ignored, it starts to follow; walked into, it attacks',async({page})=>{
  await ready(page);const c=await corridor(page);
  await page.evaluate(c=>{HollowTest.torch(true);HollowTest.enemy(1,{x:1.5,z:1.5,state:'wander'});HollowTest.pose({x:c.x,z:c.z,yaw:0});HollowTest.scare();HollowTest.advance(7.5);},c);
  expect((await enemy(page,1)).state).toBe('stalk');
  await page.evaluate(c=>{HollowTest.silence();HollowTest.enemy(1,{x:1.5,z:1.5,state:'wander'});HollowTest.pose({x:c.x,z:c.z,yaw:0});HollowTest.scare();},c);
  const m=await enemy(page,1);
  await page.evaluate(({c,m})=>{HollowTest.pose({x:c.x,z:m.z-3.5,yaw:0});HollowTest.advance(.2);},{c,m});
  expect((await enemy(page,1)).state).toBe('chase');
});

test('no scares by themselves in a QA session',async({page})=>{
  await ready(page);const c=await corridor(page);
  const s=await page.evaluate(c=>{HollowTest.torch(true);HollowTest.enemy(1,{x:1.5,z:1.5,state:'wander'});HollowTest.pose({x:c.x,z:c.z,yaw:0});
    for(let i=0;i<20;i++)HollowTest.advance(10);return HollowGame.snapshot().enemies[1].state;},c);
  expect(s).not.toBe('lurk');
});
