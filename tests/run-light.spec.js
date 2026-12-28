const {test,expect}=require('@playwright/test');

// All levels of a run share one sun light and the picture of its shadow. A level that threw that picture away when it was
// entered had its surfaces built without any light: whoever walked in from the level before, on medium or high quality,
// stood in the dark. A level opened by itself never showed it, so this walks the run from its first level on.
test.setTimeout(420000);
const LEVELS=[   // the least mean brightness (0..255): the dark ones had 10, 46 and 7, as they should be they have 45 to 58, 110 and 91
  {name:'the night town',view:{x:0,z:178,yaw:0},least:30},{name:'Blood Eclipse',least:80},{name:'The Hollow Heart',least:55}
];
for(const [name,query] of [['WebGPU',''],['WebGL2','&renderer=webgl']])test('every level of a run has its light when one walks in from the level before: '+name,async({page})=>{
  const broken=[];page.on('console',m=>{if(m.type()==='error'&&/THREE\.TSL/.test(m.text()))broken.push(m.text().slice(0,200));});
  await page.addInitScript(()=>{
    localStorage.setItem('hollow.playerName','Light QA');
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'medium',motion:false,sensitivity:1,volume:0,effects:true}));
    // The canvas can be read right after the game has drawn on it, in the same task (a screenshot shows no WebGPU canvas on
    // a machine that cannot present one).
    const frame=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=next=>frame(time=>{next(time);const f=window.__drawn;if(f&&HollowGame.snapshot().performance.frames>=f.at){window.__drawn=null;f.done(HollowRenderer.domElement.toDataURL('image/png'));}});
  });
  await page.setViewportSize({width:480,height:270});
  await page.goto('/?qa=1&bloodmoon=off&follower=0'+query);
  await page.waitForFunction(()=>!!window.HollowTest&&!!window.HollowGame);
  await page.locator('#startDarkBtn').click();
  // Behind the curtain a level is not there yet; six frames after it the sun's shadow has been drawn.
  const arrived=async index=>{
    await expect.poll(()=>page.evaluate(i=>{const s=HollowGame.snapshot();return s.state==='play'&&s.floor===i&&!document.getElementById('curtain').classList.contains('down');},index),{timeout:150000}).toBe(true);
    await page.evaluate(()=>{HollowTest.silence();HollowTest.weather?.force('calm');HollowTest.weather?.freeze(true);});
    const from=await page.evaluate(()=>HollowGame.snapshot().performance.frames);
    await expect.poll(()=>page.evaluate(()=>HollowGame.snapshot().performance.frames),{timeout:60000}).toBeGreaterThan(from+6);
  };
  const route=await page.evaluate(()=>HollowTest.route().route);
  await arrived(route[0]);
  for(const [i,level] of LEVELS.entries()){
    await page.evaluate(to=>HollowTest.floor(to,7),route[i+1]);
    await arrived(route[i+1]);
    const light=await page.evaluate(async view=>{
      HollowTest.silence();if(view)HollowTest.pose({...view,y:0,pitch:0});
      const image=new Image();image.src=await new Promise(done=>{window.__drawn={at:HollowGame.snapshot().performance.frames+4,done};});await image.decode();
      const c=Object.assign(document.createElement('canvas'),{width:64,height:36}),x=c.getContext('2d');x.drawImage(image,0,0,64,36);
      const d=x.getImageData(0,0,64,36).data;let sum=0;for(let i=0;i<d.length;i+=4)sum+=d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722;return sum/2304;
    },level.view||null);
    console.log(name,level.name,light.toFixed(1));
    expect.soft(light,level.name).toBeGreaterThan(level.least);
  }
  expect(broken,'surfaces that could not be built').toEqual([]);
});
