const {test,expect}=require('@playwright/test');

// Blood Moon in the real game: the omen and the peak change the frame (red, thicker fog), the banner says so, the
// creatures run faster under it, and nothing errors or rebuilds a shader on the way.
test.setTimeout(240000);
const SEED=4242;

function watch(page){
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  return errors;
}
async function start(page){
  await page.addInitScript(()=>{
    localStorage.setItem('hollow.playerName','Blood Moon QA');
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'medium',motion:false,sensitivity:1,volume:0,effects:true}));
  });
  await page.goto('/?qa=1');
  await page.waitForFunction(()=>!!window.HollowTest&&!!window.HollowGame);
  await page.locator('#startDarkBtn').click();
  await expect.poll(async()=>(await page.evaluate(()=>HollowGame.snapshot().state))).toBe('play');
  // The longest straight corridor of the seeded B1, the survivor at one end looking down it.
  return page.evaluate(seed=>{
    HollowTest.build(seed);HollowTest.silence();HollowTest.torch(true);HollowTest.bloodMoon(false);
    const g=HollowTest.maze(),S=3,n=g.length,open=(x,z)=>g[z]&&g[z][x]===0;let best=null;
    for(let z=1;z<n-1;z++)for(let x=7;x<n-1;x++)for(const [dx,dz,yaw] of [[1,0,-Math.PI/2],[0,1,Math.PI],[-1,0,Math.PI/2],[0,-1,0]]){
      let len=0;while(open(x+dx*len,z+dz*len))len++;
      if(len>=5&&(!best||len>best.len))best={x,z,dx,dz,yaw,len};
    }
    const p={x:(best.x+.5)*S-best.dx*.6,z:(best.z+.5)*S-best.dz*.6,yaw:best.yaw,dx:best.dx,dz:best.dz,len:best.len};
    HollowTest.pose({x:p.x,z:p.z,yaw:p.yaw,pitch:-.05});return p;
  },SEED);
}
async function frames(page,count=3){
  const from=await page.evaluate(()=>HollowGame.snapshot().performance.frames);
  await expect.poll(async()=>(await page.evaluate(()=>HollowGame.snapshot().performance.frames))-from,{intervals:[100,250]}).toBeGreaterThanOrEqual(count);
}
// Mean red against green and blue over the canvas alone (HUD hidden).
async function redness(page){
  const hide=await page.addStyleTag({content:'body > :not(#game){visibility:hidden !important}'});
  const png=await page.locator('#game').screenshot();
  await hide.evaluate(tag=>tag.remove());
  return page.evaluate(async source=>{
    const image=new Image();image.src=source;await image.decode();
    const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const x=c.getContext('2d');x.drawImage(image,0,0);
    const d=x.getImageData(0,0,c.width,c.height).data;let r=0,gb=0;
    for(let i=0;i<d.length;i+=16){r+=d[i];gb+=(d[i+1]+d[i+2])/2;}
    return r/Math.max(1,gb);
  },'data:image/png;base64,'+png.toString('base64'));
}

test('a Blood Moon turns the frame red, says so, and sets back to the level as it was', async({page})=>{
  const errors=watch(page);
  await start(page);
  await frames(page);
  const calm=await redness(page);
  const before=await page.evaluate(()=>HollowGame.snapshot().bloodMoon);
  expect(before.k).toBe(0);expect(before.pace).toBe(1);

  await page.evaluate(()=>{HollowTest.bloodMoon(true);HollowTest.bloodMoon('peak');});
  await expect.poll(()=>page.evaluate(()=>[...document.querySelectorAll('.hfx-banner-text')].map(n=>n.textContent).join('|'))).toContain('BLOOD MOON');
  await frames(page);
  const peak=await page.evaluate(()=>HollowGame.snapshot().bloodMoon);
  expect(peak.phase).toBe('peak');expect(peak.k).toBeGreaterThan(.9);
  expect(peak.pace).toBeGreaterThan(1.25);expect(peak.hearing).toBeGreaterThan(1.4);
  const red=await redness(page);
  console.log(`redness calm ${calm.toFixed(3)} peak ${red.toFixed(3)}`);
  expect(red).toBeGreaterThan(calm*1.15);

  // The next moon's omen: a warning only, the creatures as they were.
  await page.evaluate(()=>HollowTest.bloodMoon('omen'));
  const omen=await page.evaluate(()=>HollowGame.snapshot().bloodMoon);
  expect(omen.phase).toBe('omen');expect(omen.k).toBe(0);expect(omen.pace).toBe(1);
  // Switched off: the frame is the level's own again.
  await page.evaluate(()=>HollowTest.bloodMoon(false));
  await frames(page);
  const after=await redness(page);
  expect(Math.abs(after-calm)/calm).toBeLessThan(.06);
  expect(errors).toEqual([]);
});

test('creatures chase faster under a Blood Moon', async({page})=>{
  const errors=watch(page);
  const p=await start(page);
  // One creature at the far end of the corridor, already hunting; how far it gets in two seconds of game time.
  const run=moon=>page.evaluate(({p,moon})=>{
    HollowTest.bloodMoon(moon);if(moon)HollowTest.bloodMoon('peak');
    HollowTest.pose({x:p.x,z:p.z,yaw:p.yaw,pitch:0});
    const far={x:p.x+p.dx*3*(p.len-1),z:p.z+p.dz*3*(p.len-1)};
    HollowTest.enemy(0,{x:far.x,z:far.z,state:'chase'});
    const from=HollowGame.snapshot().enemies[0];
    HollowTest.advance(2);
    const to=HollowGame.snapshot().enemies[0];
    return Math.hypot(to.x-from.x,to.z-from.z);
  },{p,moon});
  const calm=await run(false),blood=await run(true);
  expect(calm).toBeGreaterThan(1);
  console.log(`chase distance in 2 s: calm ${calm.toFixed(2)} m, blood moon ${blood.toFixed(2)} m (x${(blood/calm).toFixed(2)})`);
  expect(blood/calm).toBeGreaterThan(1.15);
  expect(errors).toEqual([]);
});
