const {test,expect}=require('@playwright/test');

// A browser may drop all that a page has on the graphics card and give it back (Safari on a Mac does, a driver that starts
// again, a computer that wakes up). The night town must come back as it was: its ground's pictures leave memory once they lie
// on the card, its masks and lamp light are kept up to date there alone, and on WebGL2 its shapes are drawn through a call
// every renderer has to be told of. Without all three the streets were black and a third of the light was gone; on WebGPU
// nothing was drawn at all.
test.setTimeout(240000);
const VIEWS=[{x:0,z:178,yaw:0},{x:6,z:38,yaw:.25}];

async function town(page,query){
  await page.addInitScript(()=>{
    localStorage.setItem('hollow.playerName','Loss QA');
    localStorage.setItem('hollow.settings',JSON.stringify({quality:'low',motion:false,sensitivity:1,volume:0,effects:true}));
    // The canvas can be read right after the game has drawn on it, in the same task (a screenshot shows no WebGPU canvas on
    // a machine that cannot present one).
    const frame=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=next=>frame(time=>{next(time);const f=window.__drawn,n=f&&HollowGame.snapshot().performance.frames;if(f&&n>=f.at){window.__drawn=null;f.done(HollowRenderer.domElement.toDataURL('image/png'));}});
  });
  await page.setViewportSize({width:480,height:270});
  await page.goto('/?qa=1&bloodmoon=off&follower=0'+query);
  await page.waitForFunction(()=>!!window.HollowTest&&!!window.HollowGame);
  await page.locator('#startDarkBtn').click();
  await expect.poll(()=>state(page)).toBe('play');
  await page.evaluate(()=>{HollowTest.silence();HollowTest.floor(HollowTest.cityIndex(),7);});
  await expect.poll(()=>page.evaluate(()=>HollowTest.city()?.loaded===true&&!document.getElementById('curtain').classList.contains('down')),{timeout:150000}).toBe(true);
  await page.evaluate(()=>{HollowTest.weather?.force('calm');HollowTest.weather?.freeze(true);HollowTest.city().cheat?.('calm');});
}
const state=page=>page.evaluate(()=>HollowGame.snapshot().state);
// The mean brightness (0..255) of the picture in each view.
async function light(page){
  const out=[];
  for(const view of VIEWS){
    out.push(await page.evaluate(async v=>{
      HollowTest.silence();HollowTest.pose({...v,y:0,pitch:0});
      const image=new Image();image.src=await new Promise(done=>{window.__drawn={at:HollowGame.snapshot().performance.frames+4,done};});await image.decode();
      const c=Object.assign(document.createElement('canvas'),{width:64,height:36}),x=c.getContext('2d');x.drawImage(image,0,0,64,36);
      const d=x.getImageData(0,0,64,36).data;let sum=0;for(let i=0;i<d.length;i+=4)sum+=d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722;return sum/2304;
    },view));
  }
  return out;
}
async function lose(page,how){
  await page.evaluate(how=>{
    const r=window.__first=HollowRenderer,gl=r.backend.gl;
    if(gl){const x=gl.getExtension('WEBGL_lose_context');x.loseContext();setTimeout(()=>x.restoreContext(),300);return;}
    // (Safari: no adapter any more for this page, once its graphics process has ended)
    if(how==='for good')GPU.prototype.requestAdapter=async()=>null;
    r.backend.device.destroy();r.onDeviceLost({api:'WebGPU',message:'QA device loss',reason:'unknown'});
  },how);
  await expect.poll(()=>state(page)).toBe('pause');
  await expect.poll(()=>page.evaluate(()=>HollowRenderer!==window.__first&&!document.getElementById('curtain').classList.contains('down')),{timeout:120000}).toBe(true);
  await page.locator('#resumeBtn').click();
  await expect.poll(()=>state(page)).toBe('play');
}
for(const [name,query,how,after] of [
  ['WebGL2','&renderer=webgl','for a moment',{backend:'webgl2',canvases:0}],
  ['WebGPU','','for a moment',{backend:'webgpu',canvases:0}],
  ['WebGPU for good, WebGL2 in its place','','for good',{backend:'webgl2',canvases:1}]
])test('the night town is as bright after a loss of the graphics card as before it: '+name,async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await town(page,query);
  const was=await light(page);await lose(page,how);const now=await light(page);
  console.log(name,'before',was.map(v=>v.toFixed(1)),'after',now.map(v=>v.toFixed(1)));
  was.forEach((v,i)=>{expect(v).toBeGreaterThan(20);expect(Math.abs(now[i]-v)/v,'view '+i).toBeLessThan(.05);});
  expect(await page.evaluate(()=>({backend:HollowBackend,canvases:document.querySelectorAll('canvas.view').length}))).toEqual(after);
  // the old canvas keeps the pointer, whichever is drawn on
  expect(await page.evaluate(()=>document.elementFromPoint(innerWidth/2,20).id)).toBe('game');
  expect(errors).toEqual([]);
});
