// Keeps one game open on The Eclipse (QA server: npm run qa, or QA_URL) and runs what is POSTed to port 3199 in the page.
// The route patch adds HollowTest.raw(): the scene, camera and renderer inside game.js. See README.md.
const {chromium}=require('playwright'),http=require('http');
(async()=>{const [W,H]=(process.env.SIZE||'1600x900').split('x').map(Number);
const b=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:1});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>m.type()==='error'&&console.log('C',m.text().slice(0,200)));
await p.addInitScript(()=>{localStorage.setItem('hollow.playerName','Lab');localStorage.setItem('hollow.settings',JSON.stringify({quality:'high',volume:0,motion:false}));});
await p.route('**/game.js*',async r=>{const q=await r.fetch();const t=await q.text();const f=t.replace('eclipse:()=>eclipseWorld,','eclipse:()=>eclipseWorld,raw:()=>({scene,camera,renderer,fpRig,fpScene,P,THREE,fx,sky,loop}),');if(f===t)console.log('patch missed');await r.fulfill({response:q,body:f});});
await p.goto((process.env.QA_URL||'http://127.0.0.1:3099')+'/?qa=1&renderer=webgl&bloodmoon=off&follower=0');await p.waitForFunction(()=>!!window.HollowGame,null,{timeout:120000});
await p.evaluate(()=>document.getElementById('startDarkBtn').click());
await p.waitForFunction(()=>!document.getElementById('curtain').classList.contains('down')&&!document.getElementById('hud').hidden,null,{timeout:240000});console.log('ready');
http.createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',async()=>{try{
 if(q.url.startsWith('/shot')){await p.screenshot({path:decodeURIComponent(q.url.slice(6)),timeout:90000});s.end('ok');}
 else{const r=await p.evaluate(new Function('return (async()=>{'+d+'})()'));s.end(JSON.stringify(r)??'undefined');}}catch(e){s.end('ERR '+e.message.slice(0,600));}});}).listen(3199);
})().catch(e=>{console.error(e);process.exit(1)});
