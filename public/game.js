(function(){
'use strict';
try {
if(!window.THREE||!window.TSL||!window.HollowRenderer||!window.HollowSystems||!window.HollowNet||!window.HollowLocomotion||!window.HollowCameraFX||!window.HollowMonsterAnim||!window.HollowCreatureAI||!window.HollowVisuals||!window.HollowNavigation||!window.HollowHorror||!window.HollowAudio||!window.HollowChaos||!window.HollowHUDFX)throw new Error('A local game asset could not be loaded.');
const $=id=>document.getElementById(id);
const clamp01=v=>v<0?0:v>1?1:v;
const lerp=(a,b,k)=>a+(b-a)*k;
const ease=(a,b,t)=>{const k=clamp01((t-a)/(b-a));return k*k*(3-2*k);};
const rnd=(a,b)=>a+Math.random()*(b-a);

/* ---------- constants ---------- */
const RULES=window.HollowSystems;
// Creature bodies and hunting (creature-ai.js): momentum, turning, corner braking, hearing, searches and pack moves.
const CAI=window.HollowCreatureAI;
const S=RULES.CELL, H=3.2, W=RULES.SIZE, N=(W-1)/2, HF=H+2.4;
const ENT_Z=2, DZ0=ENT_Z*S, DZ1=DZ0+S, DZC=DZ0+S/2;      // door spans z 6..9
const PED={x:16.5,z:DZC}, CHAN={x:10.5,z:DZC};
const LOCO=window.HollowLocomotion.create(RULES.PLAYER),PL=LOCO.constants;
const EYE=1.6, PR=0.32, MR=0.38;
const IS_TOUCH=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1;
let preferences={quality:'auto',sensitivity:1,volume:.7,aimAssist:true,vibration:true,fullscreen:true,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,effects:!matchMedia('(prefers-reduced-motion: reduce)').matches};
try{preferences=Object.assign(preferences,JSON.parse(localStorage.getItem('hollow.settings')||'{}'));}catch(e){}
const finiteNumber=(value,fallback,min=-1e6,max=1e6)=>{const n=Number(value);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;};
preferences.quality=['auto','low','medium','high'].includes(preferences.quality)?preferences.quality:'auto';
preferences.sensitivity=finiteNumber(preferences.sensitivity,1,.4,2.5);preferences.volume=finiteNumber(preferences.volume,.7,0,1);preferences.motion=preferences.motion!==false;preferences.effects=preferences.effects!==false;
preferences.aimAssist=preferences.aimAssist!==false;preferences.vibration=preferences.vibration!==false;preferences.fullscreen=preferences.fullscreen!==false;
const qualityProfiles={low:{ratio:.8,shadows:false,shadowSize:512},medium:{ratio:1,shadows:true,shadowSize:1024},high:{ratio:1.25,shadows:true,shadowSize:2048}};
// Auto's starting tier. Desktop Safari on a Retina screen drops frames badly at high, so it starts at medium and
// climbs only if frames come quickly.
const IS_SAFARI=/^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
const AUTO_TOP=IS_TOUCH?'low':IS_SAFARI?'medium':'high';
let qualityLevel=preferences.quality==='auto'?AUTO_TOP:preferences.quality;
if(!qualityProfiles[qualityLevel])qualityLevel='medium';
let renderScale=qualityProfiles[qualityLevel].ratio,frameAverage=16.7,renderCalls=0,renderedFrames=0,renderRequested=true,lastRenderedState='';
// Auto quality walks these rungs (tier, render scale), best first. Each tier's default ratio is one of them.
const AUTO_RUNGS=[['high',1.25],['high',1],['medium',1],['medium',.85],['medium',.75],['low',.8],['low',.7],['low',.6],['low',.55]];
let autoBest=0,autoMs=0,autoFrames=0,autoSettle=3,autoPending=-1;
// Auto starts one rung better than where it last settled on this device, so a slow machine skips most of the climb down.
const autoStart=(()=>{if(preferences.quality!=='auto')return null;const top=AUTO_RUNGS.findIndex(r=>r[0]===qualityLevel);
  let saved=NaN;try{saved=parseInt(localStorage.getItem('hollow.autoRung'),10);}catch(e){}
  if(!(Number.isFinite(saved)&&saved>top+1))return null;const at=Math.min(AUTO_RUNGS.length-1,saved);
  // One rung better, but never across a tier: a tier change rebuilds every material, so it would come mid-play.
  return AUTO_RUNGS[AUTO_RUNGS[at-1][0]===AUTO_RUNGS[at][0]?at-1:at];})();
if(autoStart){qualityLevel=autoStart[0];renderScale=autoStart[1];}

/* ---------- renderer ---------- */
const canvas=$('game');
let view=canvas;   // the canvas the picture is on: another one after some losses of the graphics card (anotherView)
// boot.mjs creates and initialises the WebGPURenderer (WebGPU, or its WebGL2 backend) before this script runs.
let renderer=window.HollowRenderer;
function configureRenderer(){
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,renderScale));
  renderer.setSize(innerWidth,innerHeight);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.12;
  // The Eclipse is ten kilometres wide: each model's place is worked out from the camera's in 64 bits, so nothing trembles
  // far from the middle of the world (the engine's own shaders would subtract two large 32-bit numbers).
  renderer.highPrecision=true;
  renderer.shadowMap.enabled=qualityProfiles[qualityLevel].shadows;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.info.autoReset=false;
}
configureRenderer();
const {uniform,texture,property,positionWorld,positionLocal,vec2,vec3,vec4,float,mix,step,smoothstep,select,If,Fn}=TSL;
// r187 lighting is physical. Game code keeps the r128 light levels: physical() reads authored colours as linear
// (as r128 did) and converts levels with a per-light factor (hemisphere/directional x pi, point/spot candela).
const lin=hex=>new THREE.Color().setHex(hex,THREE.LinearSRGBColorSpace);
// r128 drew the sky and mixed fog after tone mapping: untone() is the linear colour that ACES + sRGB output shows as hex
const ACES_IN=new THREE.Matrix3().set(0.59719,0.35458,0.04823,0.076,0.90834,0.01566,0.0284,0.13383,0.83777).invert();
const ACES_OUT=new THREE.Matrix3().set(1.60475,-0.53108,-0.07367,-0.10208,1.10813,-0.00605,-0.00327,-0.07276,1.07602).invert();
function untone(hex){
  const c=new THREE.Color(hex),v=new THREE.Vector3(c.r,c.g,c.b).applyMatrix3(ACES_OUT);
  const fit=y=>{y=Math.min(y,1);const a=0.983729*y-1,b=0.432951*y-0.0245786,k=0.238081*y+0.000090537;return(-b-Math.sqrt(b*b-4*a*k))/(2*a);};
  v.set(fit(v.x),fit(v.y),fit(v.z)).applyMatrix3(ACES_IN).multiplyScalar(0.6/renderer.toneMappingExposure);
  return hex?c.setRGB(Math.max(v.x,0),Math.max(v.y,0),Math.max(v.z,0),THREE.LinearSRGBColorSpace):c;
}
// A light made outside physical() (a level's own lanterns) has no scale: it takes its level as the raw intensity (a
// missing scale used to give NaN, and one NaN light turns every lit surface near it black on WebGPU).
function setLight(light,level){light.userData.level=level;light.intensity=level*(light.userData.scale??1);}
function physical(light,scale,decay){
  light.color.setHex(light.color.getHex(),THREE.LinearSRGBColorSpace);
  if(light.groundColor)light.groundColor.setHex(light.groundColor.getHex(),THREE.LinearSRGBColorSpace);
  if(decay!==undefined)light.decay=decay;
  light.userData.scale=scale;setLight(light,light.intensity);return light;
}

const scene=new THREE.Scene();
scene.matrixAutoUpdate=false;
scene.fog=new THREE.FogExp2(untone(0xcfe2ee),0.0045);
const camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,0.04,700);
camera.rotation.order='YXZ';
scene.add(camera);

const hemi=physical(new THREE.HemisphereLight(0xbfe3ff,0x5a7a3a,0.75),Math.PI);scene.add(hemi);
// The hand torch is gone (clarity.js): the levels are lit to read in every direction, and the dark comes as blackouts.
// `?torch=1` brings the old torch back. torchOn stays as the creatures' "a beam is on you" flag (off for everyone in
// play; HollowTest.torch still sets it, so the AI's beam reactions stay testable).
const CLARITY=window.HollowClarity||null;
const TORCH=!CLARITY||new URLSearchParams(location.search).get('torch')==='1';
document.body.classList.toggle('no-torch',!TORCH);

// torch: a gentle decay keeps the old long, even beam (lit corridor ~10-20 m) instead of a blown-out hotspot
const spot=physical(new THREE.SpotLight(0xfff1d6,0,24,0.42,0.55),5,0.5);
spot.position.set(-0.22,-0.18,0.05);
spot.castShadow=true;spot.shadow.autoUpdate=false;spot.shadow.mapSize.set(qualityProfiles[qualityLevel].shadowSize,qualityProfiles[qualityLevel].shadowSize);
spot.shadow.camera.near=0.2;spot.shadow.camera.far=26;spot.shadow.bias=-0.0006;spot.shadow.radius=2;
camera.add(spot);
const spotTarget=new THREE.Object3D();spotTarget.position.set(0,-0.25,-6);camera.add(spotTarget);spot.target=spotTarget;
const bounce=physical(new THREE.PointLight(0xffe7c4,0,4.5),2,1);camera.add(bounce);
// Without the hand torch its two lamps are never lit: hidden, no material has to work them out (nor the torch's shadow).
spot.visible=bounce.visible=TORCH;
const muzzleLight=physical(new THREE.PointLight(0xffb060,0,12),5,1);const MUZZLE_AT=new THREE.Vector3(0.18,-0.1,-1.0);muzzleLight.position.copy(MUZZLE_AT);camera.add(muzzleLight);
// Atmosphere (light shafts, dust, torch beam, beacons, tracers, blood, sparks): optional, the game runs without it.
const _atmDir=new THREE.Vector3(),_atmMz=new THREE.Vector3(),_atmNd=new THREE.Vector3(),_atmIn={cameraPosition:camera.position,cameraDirection:_atmDir,torchOn:false,danger:0,flicker:1};
let atm=null,atmBeam=null,atmBeacons=[];
try{atm=window.HollowAtmosphere?.create({THREE,TSL:window.TSL,scene,camera,quality:qualityLevel,effects:preferences.effects})||null;if(atm)atmBeam=atm.torchBeam(camera);}
catch(e){console.warn('[The Hollow] atmosphere disabled:',e);atm=null;}
// Realism (realism.mjs): the torch's projected beam pattern, ground mist with torch-lit haze, shadow tuning. Optional too.
let realism=null;
try{realism=window.HollowRealism?.create({THREE,TSL:window.TSL,scene,camera,spot,quality:qualityLevel,effects:preferences.effects})||null;}
catch(e){console.warn('[The Hollow] realism layer disabled:',e);realism=null;}
// Landscape kit (landscape.mjs): photo-scanned surfaces, photographed sky, image lighting and grass for the levels.
// Optional: a level that finds none keeps its procedural look. Levels reach it as HollowLandscape.kit.
let landscape=null;
try{landscape=window.HollowLandscape?.create({THREE,TSL:window.TSL,renderer,quality:qualityLevel})||null;if(landscape)window.HollowLandscape.kit=landscape;}
catch(e){console.warn('[The Hollow] landscape kit disabled:',e);landscape=null;}
// The flare pistol's flares, the crossbow's bolts and the gun-butt bash (arsenal.js). Optional like the atmosphere.
const AR=window.HollowArsenal||null;let arsenal=null;
try{arsenal=AR?AR.create({THREE,scene,quality:qualityLevel,effects:preferences.effects}):null;}
catch(e){console.warn('[The Hollow] flares and bolts disabled:',e);arsenal=null;}
const _flFrom=new THREE.Vector3(),burning=[];let meleeT=0,meleeCD=0;
// Grenades, launcher shells, rockets and the flamethrower (ordnance.js); The Eclipse's cars and helicopters (vehicles.js).
const ORD=window.HollowOrdnance||null,VEH=window.HollowVehicles||null;let ordnance=null,vehicles=null;
// Co-op downed state, revive and carry (downed.js): the local survivor's record and whom they carry.
const DWN=window.HollowDowned||null,downRec=DWN?DWN.create():null;let carryPeer=null,carryVeh=0,carryT=0,downWeapon=-1,useDownAt=0;
try{ordnance=ORD?ORD.create({THREE,scene,quality:qualityLevel,effects:preferences.effects}):null;}
catch(e){console.warn('[The Hollow] grenades disabled:',e);ordnance=null;}
// ?vehmodels=0 keeps the simple-shape stand-ins (no model downloads), for comparison and for weak links.
try{vehicles=VEH?VEH.create({THREE,scene,quality:qualityLevel,models:new URLSearchParams(location.search).get('vehmodels')!=='0'}):null;}
catch(e){console.warn('[The Hollow] vehicles disabled:',e);vehicles=null;}
// Hidden things (creatures waiting their turn, cars out of sight, spent grenades) keep their places in the scene, but the
// engine walks through every one of them each frame to work out where it stands. These skip the hidden ones; a thing shown
// again works its place out in the same frame, before it is drawn.
function skipHidden(root){
  if(root)root.updateMatrixWorld=function(force){
    if(this.matrixAutoUpdate)this.updateMatrix();
    if(this.matrixWorldNeedsUpdate||force){if(this.parent)this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix);else this.matrixWorld.copy(this.matrix);this.matrixWorldNeedsUpdate=false;force=true;}
    for(const c of this.children)if(c.visible||force)c.updateMatrixWorld(force);
  };
}
skipHidden(scene);for(const name of ['vehicles','ordnance','arsenal'])skipHidden(scene.children.find(c=>c.name===name));
// The score store (store.js): creatures pay for their deaths, B opens it over the running game, and nothing useful lies about
// on any map. ?store=0 keeps the old rules: guns, ammunition, medicine and cars lying about, and no store.
const STORE=window.HollowStore&&new URLSearchParams(location.search).get('store')!=='0'?window.HollowStore:null;
const QA_PAGE=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('qa')==='1';
let shop=null;document.body.classList.toggle('has-store',!!STORE);
if(STORE)window.HollowPlain?.bare?.();
// How often each boss has fallen on this level, when health last came back because one was on its way, when it last did at all
// (that or the store: the bar shows it), and whether somebody
// who was down at that moment is still to get theirs (bossComes, bossFalls).
const bossFallen=new Map();let bossHealAt=-99,healedAt=-99,bossWhole=false;
let bought=[];   // the cars and helicopters this survivor bought on this level: [{id, kind (its place in VEH.ORDER), x, z, yaw}]
const GKINDS=ORD?ORD.ORDER:['frag','fire','flash','sticky','smoke','holy'];
const freshGrenades=()=>({frag:STORE?0:2,fire:0,flash:0,sticky:0,smoke:0,holy:0});
const SEAT_DROP=.42;   // how far a seated teammate's body sinks below the seat mark (a crouched body reads as sitting)
let grenades=freshGrenades(),grenadeKind='frag',grenadeCD=0,grenadeHeld=-1,jumpHeld=false,ride=null,stowedGun=-1,rideNet=0,spinT=0,gunshipT=0,gunshipHeat=0,rocketT=0,flameNet=0,engine=null;
const foeBurn=[],runHits=new WeakMap(),thrown=[];

/* ---------- environments ---------- */
const ENV={
  hell:{sky:lin(0x889796),gnd:lin(0x24221f),hi:0.23,fog:untone(0x0b100f),fd:0.024},
  // B1 as the dark manor (manor.js): low amber light, warm black beyond it.
  manor:{sky:lin(0x9a7c66),gnd:lin(0x1c110b),hi:0.17,fog:untone(0x0a0504),fd:0.027},
  // The underground Hollow (level 2 with ?eclipse=0) bleeds red, a little darker in thicker fog.
  hollow:{sky:lin(0xa07a70),gnd:lin(0x2b1915),hi:0.19,fog:untone(0x150706),fd:0.03},
  // Above ground: S1 under a low moon in a thin blue mist, S2 in a colder, heavier churchyard fog. moon: moonlight level.
  garden:{sky:lin(0x7f97c4),gnd:lin(0x1b2618),hi:0.38,fog:untone(0x0b1320),fd:0.021,moon:.5},
  graveyard:{sky:lin(0x86a0ae),gnd:lin(0x1a1d1b),hi:0.27,fog:untone(0x0c1314),fd:0.025,moon:.42},
  // L3 the white city: for the first frame only; its sky says how its light stands (helion/sky.js).
  bloodeclipse:{sky:lin(0xb8aeb0),gnd:lin(0x9a8e84),hi:1.1,fog:untone(0x6a4a48),fd:0.0012},
  // The Heart, under the hill: for the first frame only; the vault says how its light stands (abyss/vault.js).
  heart:{sky:lin(0x4a7f86),gnd:lin(0x14201f),hi:0.9,fog:untone(0x0d2a30),fd:0.004},
  // "Who is alive?": a blue night over the town, sodium lamps doing the rest (city.js).
  city:{sky:lin(0x3c4c7a),gnd:lin(0x120f0d),hi:0.75,fog:untone(0x0a111d),fd:0.03}
};
function applyEnv(e){
  hemi.color.copy(e.sky);hemi.groundColor.copy(e.gnd);setLight(hemi,e.hi);
  scene.fog.color.copy(e.fog);scene.fog.density=e.fd;
}
/* ---------- environment modifiers ---------- */
// Looks layered over each level's own (Blood Moon, weather). Levels keep writing their base sky, fog and light as they
// always did; each frame, just before drawing, every modifier in ENV_MODS bends them in turn (in push order), and the
// next frame starts again from the base (envModsRestore). Only uniform and light values change: no material, no
// shader rebuild. A modifier is {apply(look,dt)} and optionally {post(uniforms,tuning)} for the film pipeline.
// look: fog (the scene's FogExp2), hemi, moon (the moonlight DirectionalLight; set levels with look.setLight), sky (the
// sky dome uniforms: top, hor, bot, moon = the moon disc's colour), exposure (a multiplier, 1 = none), state.
const ENV_MODS=[];
// First modifier: the art direction's fog tint for the level (looks.js), so weather and Blood Moon bend the graded fog.
ENV_MODS.push({apply(look){if(!window.HollowLooks)return;const L=filmLook();look.exposure*=L.exposure;if(look.fog){const f=L.fog;look.fog.color.r*=f[0];look.fog.color.g*=f[1];look.fog.color.b*=f[2];}}});
// Last of all (envModsApply runs it after the others): clarity (clarity.js). Every level lifted to an even, readable light in all directions: the ambient light
// raised to a floor and its dark ground colour pulled up, thick or black fog thinned and greyed so far ends fade to
// grey, and a flat exposure lift. Blood Moon and weather bend the look first; clarity then only
// enforces the floors, so a red moon stays red and a storm's flash still flashes, but nothing sinks into black.
const _clFog=new THREE.Color(),_clGrey=new THREE.Color(),_clWarm=new THREE.Color(1,.94,.86);
const CLARITY_MOD=CLARITY&&!TORCH?({
  apply(look){
    if(openLevel())return;   // its sky sets its own light (plain/sky.js), its lamps theirs (plain/light.js)
    const f=look.fog,L=CLARITY.lift({hemi:look.hemi.userData.level,fog:f&&'density' in f?f.density:0});
    // The sky light's colour at full strength (a dim night blue or a blood red counts as much as daylight), half way
    // to a warm white, so walls read in their own colours; the ground colour pulled up to it.
    const hc=look.hemi.color,hm=Math.max(hc.r,hc.g,hc.b,.02);if(hm<1)hc.multiplyScalar(1/hm);hc.lerp(_clWarm,L.neutral);
    look.hemi.groundColor.lerp(hc,L.ground);look.setLight(look.hemi,L.hemi);
    if(f){if('density' in f)f.density=L.fogDensity;
      const lum=f.color.r*.2126+f.color.g*.7152+f.color.b*.0722,fl=CLARITY.LIFT.fogFloor;
      if(lum<fl){_clFog.copy(f.color).multiplyScalar(fl/Math.max(.004,lum));_clGrey.setRGB(fl,fl,fl*1.04);_clFog.lerp(_clGrey,.5);f.color.lerp(_clFog,L.fogLift);}}
    look.exposure*=L.exposure;
  },
  post(u,t){if(openLevel())return;u.vignette.value*=CLARITY.LIFT.vignette;if(t&&t.toe)t.toe.value*=CLARITY.LIFT.toe;if(t)t.contrast.value*=CLARITY.LIFT.contrast;}
}):null;
const envSaved={on:false,fog:new THREE.Color(),fd:0,sky:new THREE.Color(),gnd:new THREE.Color(),hl:0,moonC:new THREE.Color(),ml:0,top:new THREE.Color(),hor:new THREE.Color(),disc:new THREE.Color()};
const envLook={fog:null,hemi:null,moon:null,sky:null,setLight,exposure:1,state:''};
function envModsRestore(){
  const v=envSaved;if(!v.on)return;v.on=false;
  const f=scene.fog;if(f){f.color.copy(v.fog);if('density' in f)f.density=v.fd;}
  hemi.color.copy(v.sky);hemi.groundColor.copy(v.gnd);setLight(hemi,v.hl);
  moon.color.copy(v.moonC);setLight(moon,v.ml);
  skyU.top.value.copy(v.top);skyU.hor.value.copy(v.hor);skyU.moon.value.copy(v.disc);
}
function envModsApply(dt){
  envLook.exposure=1;if(!ENV_MODS.length&&!CLARITY_MOD)return;
  const v=envSaved,f=scene.fog;v.on=true;
  if(f){v.fog.copy(f.color);v.fd='density' in f?f.density:0;}
  v.sky.copy(hemi.color);v.gnd.copy(hemi.groundColor);v.hl=hemi.userData.level;
  v.moonC.copy(moon.color);v.ml=moon.userData.level;
  v.top.copy(skyU.top.value);v.hor.copy(skyU.hor.value);v.disc.copy(skyU.moon.value);
  envLook.fog=f;envLook.hemi=hemi;envLook.moon=moon;envLook.sky=skyU;envLook.state=state;
  for(const mod of ENV_MODS){try{mod.apply(envLook,dt);}catch(e){console.warn('[The Hollow] look modifier dropped:',e);ENV_MODS.splice(ENV_MODS.indexOf(mod),1);break;}}
  if(CLARITY_MOD)CLARITY_MOD.apply(envLook,dt);
}
// After updatePostFX: the film pipeline's per-frame values (it resets them every frame, so nothing to restore).
function envModsPost(){
  if(!fx)return;fx.uniforms.exposure.value=envLook.exposure;
  for(const mod of ENV_MODS)if(mod.post)mod.post(fx.uniforms,fx.tuning||null);
  if(CLARITY_MOD)CLARITY_MOD.post(fx.uniforms,fx.tuning||null);
}
// Weather (weather.mjs): drizzle, rain and storms on a seeded schedule; lightning that lights the clouds, throws the fog
// back for a moment and thunders as late as its distance. Optional like the atmosphere. Its look goes through ENV_MODS.
let weather=null,weatherSentAt=0;
let _wxRoof=0,_wxUnder=0;const _wxDry=Array.from({length:4},()=>({x0:0,z0:0,x1:0,z1:0,roof:0,d:0}));   // the roofs that keep its rain out
const _wxTorch={on:false,position:new THREE.Vector3(),direction:new THREE.Vector3()},_wxIn={anchor:{x:0,z:0},authoritative:true,shelter:0,cover:1,wind:{x:0,z:0},torch:_wxTorch,ambient:.05};
try{weather=window.HollowWeather?.create({THREE,TSL:window.TSL,scene,camera,quality:qualityLevel,effects:preferences.effects,onStrike:weatherStrike})||null;}
catch(e){console.warn('[The Hollow] weather disabled:',e);weather=null;}

/* ---------- textures ---------- */
function noiseFill(ctx,w,h,amt){
  const img=ctx.getImageData(0,0,w,h),d=img.data;
  for(let i=0;i<d.length;i+=4){const n=(Math.random()-.5)*amt;d[i]+=n;d[i+1]+=n;d[i+2]+=n;}
  ctx.putImageData(img,0,0);
}
// noiseFill and deriveMaps read these canvases back: keep them in CPU memory instead of stalling on GPU readbacks.
function cv(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d',{willReadFrequently:true})];}
function blot(x,cx,cy,r,col){const g=x.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(cx-r,cy-r,r*2,r*2);}
function tex(c,rep,srgb){
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;
  if(rep)t.repeat.set(rep[0],rep[1]);
  if(srgb!==false)t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=qualityLevel==='low'?1:Math.min(4,renderer.getMaxAnisotropy());
  return t;
}
// The Blackwater ward is a set of coherent procedural PBR surfaces from visuals.js (albedo + height-derived normal +
// roughness: grout, cracks, peeling paint and puddles light correctly under the torch). Sizes follow the boot quality.
HollowVisuals.configure({quality:qualityLevel});
// The shell's maps are the largest: prepaint.js's workers may still be painting them, so these can be blank placeholders
// that fill in place (wardMat refreshes its textures then). Nothing draws them before settleSurfaces() (see loop).
const wardWallS=HollowVisuals.surface('ward-wall',{pending:true}),wardFloorS=HollowVisuals.surface('ward-floor',{pending:true}),wardCeilS=HollowVisuals.surface('ward-ceiling',{pending:true});
function hellPedC(){const [c,x]=cv(256,256);x.fillStyle='#22150f';x.fillRect(0,0,256,256);for(let i=0;i<24;i++)blot(x,rnd(0,256),rnd(0,256),rnd(10,70),'rgba(0,0,0,.55)');noiseFill(x,256,256,26);return c;}
function hellRunnerC(){const [c,x]=cv(256,128);x.fillStyle='#2a0a08';x.fillRect(0,0,256,128);for(let i=0;i<16;i++)blot(x,rnd(0,256),rnd(0,128),rnd(10,40),Math.random()<.5?'rgba(0,0,0,.7)':'rgba(90,10,6,.6)');noiseFill(x,256,128,30);return c;}
function hellDoorC(){
  const [c,x]=cv(256,512);x.fillStyle='#3a2a22';x.fillRect(0,0,256,512);
  for(let i=0;i<30;i++)blot(x,rnd(0,256),rnd(0,512),rnd(10,70),Math.random()<.5?'rgba(110,50,25,.45)':'rgba(10,6,4,.5)');
  x.strokeStyle='rgba(10,6,4,.8)';x.lineWidth=6;x.strokeRect(14,14,228,484);
  for(let y=80;y<512;y+=140){x.fillStyle='rgba(15,10,8,.7)';x.fillRect(14,y,228,8);}
  x.strokeStyle='rgba(200,180,160,.35)';x.lineWidth=1.5;
  for(let s=0;s<3;s++){const bx=rnd(60,150),by=rnd(180,300);for(let k=0;k<4;k++){x.beginPath();x.moveTo(bx+k*9,by);x.lineTo(bx+k*9+rnd(-12,12),by+rnd(70,130));x.stroke();}}
  noiseFill(x,256,512,30);return c;
}
function writingC(text){
  const [c,x]=cv(512,256);x.font='64px "Special Elite","Courier New",monospace';x.textAlign='center';x.textBaseline='middle';
  const words=text.split(' ');let lines=[],line='';
  for(const w of words){const t=line?line+' '+w:w;if(x.measureText(t).width>460&&line){lines.push(line);line=w;}else line=t;}lines.push(line);
  const lh=70,y0=128-(lines.length-1)*lh/2;
  lines.forEach((l,i)=>{x.save();x.translate(256,y0+i*lh);x.rotate(rnd(-.06,.06));x.fillStyle='rgba(110,8,8,.92)';x.fillText(l,0,0);
    const w=x.measureText(l).width;for(let k=0;k<6;k++){x.fillStyle='rgba(95,6,6,.7)';x.fillRect(rnd(-w/2,w/2),18,rnd(2,4),rnd(10,60));}x.restore();});
  return c;
}
function plaqueC(){
  const [c,x]=cv(256,112);
  x.fillStyle='#2a1810';x.fillRect(0,0,256,112);noiseFill(x,256,112,40);x.fillStyle='#8a0a0a';x.textAlign='center';x.font='32px "Special Elite",monospace';x.fillText('YOU WERE',128,48);x.fillText('WARNED',128,86);
  return c;
}
function paintingC(){
  const [c,x]=cv(256,192);
  const g=x.createLinearGradient(0,0,0,192);g.addColorStop(0,'#0c0202');g.addColorStop(.55,'#5a0808');g.addColorStop(1,'#120404');
  x.fillStyle=g;x.fillRect(0,0,256,192);
  x.fillStyle='#070202';x.beginPath();x.moveTo(0,150);for(let i=0;i<=256;i+=16)x.lineTo(i,130+Math.sin(i*.05)*14);x.lineTo(256,192);x.lineTo(0,192);x.fill();
  x.fillStyle='#000';x.beginPath();x.ellipse(128,92,10,14,0,0,7);x.fill();x.fillRect(122,104,12,44);x.fillRect(112,108,4,46);x.fillRect(140,108,4,46);
  x.strokeStyle='rgba(200,180,160,.4)';for(let k=0;k<6;k++){x.beginPath();x.moveTo(rnd(0,256),rnd(0,192));x.lineTo(rnd(0,256),rnd(0,192));x.stroke();}
  noiseFill(x,256,192,20);return c;
}

/* ---------- ward surface material ---------- */
// The colour graph writes the tangent-space normal (surfN) and the roughness (surfR) into properties that the normal
// and roughness graphs of the same fragment read.
const surfN=property('vec3','surfN'),surfR=property('float','surfR');
const {uv:uvAttr,dFdx,dFdy,dot,fract,normalMap,normalWorldGeometry}=TSL;
// Medium/high: a world-space layer of standing water, grime and gloss, so wear never repeats with the 3 m maps.
const macroTex=qualityLevel==='low'?null:tex(HollowVisuals.surface('ward-macro').map,null,false);
const hash12=Fn(([p])=>{const q=fract(p.xyx.mul(.1031)).toVar();q.addAssign(dot(q,q.yzx.add(33.33)));return fract(q.x.add(q.y).mul(q.z));});
// Ward maps vary per cell with a mirror and a tile-aligned shift (grout stays on the grid, the floor keeps its checker
// parity), so corridors never repeat in lockstep. Gradients come from the continuous UV: no mip seams at cell edges.
function cellUV(kind){
  if(kind==='wall'){
    // One box face per cell; a mirror keeps the bracket rust runs (0.18 / 0.82) under their brackets.
    const p=uvAttr(),nw=normalWorldGeometry.xz,cell=positionWorld.xz.sub(nw.mul(.5)).div(S).floor().add(nw.mul(3.7));
    const mx=step(.5,hash12(cell)),s=vec2(mx.mul(-2).add(1),1);
    return {uv:vec2(mix(p.x,p.x.oneMinus(),mx),p.y),gx:dFdx(p).mul(s),gy:dFdy(p).mul(s),s};
  }
  const p=uvAttr().mul(W),cell=p.floor(),f=p.sub(cell),tiles=kind==='floor'?8:5;
  const h=vec2(hash12(cell),hash12(cell.add(vec2(7.31,3.17))));
  const mir=vec2(step(.5,fract(h.x.mul(8.13))),step(.5,fract(h.y.mul(8.13)))),s=mir.mul(-2).add(1);
  const shift=kind==='floor'?h.mul(4).floor().mul(2).add(mir):h.mul(tiles).floor();
  return {uv:mix(f,f.oneMinus(),mir).add(shift.div(tiles)),gx:dFdx(p).mul(s),gy:dFdy(p).mul(s),s};
}
// Specular anti-aliasing (Toksvig): mips of a busy normal map shorten the averaged normal; widen the lobe to match.
// Low (the test tier) stays nearly as cheap as flat albedo: roughness maps only, no relief, per-cell variation or this.
const wardLow=qualityLevel==='low';
// Runtime ward detail for materials built at medium/high, so auto quality can cheapen them without a rebuild:
// 2 = per-cell variation (high), 1 = macro wear and grid contact shadows (medium), 0 = plain maps (low).
const wardDetail=uniform(qualityLevel==='high'?2:qualityLevel==='medium'?1:0);
function specAA(r,n){if(wardLow)return r;const len=n.mul(2).sub(1).length().max(.25),v=len.oneMinus().sub(.012).max(0).div(len).mul(2);return r.mul(r).mul(r.mul(r)).add(v).sqrt().sqrt().min(1);}
// World-space wear on the ward (medium/high): broad puddles that mirror the torch, grime and gloss drift.
function wardMacro(kind,color){
  const p=positionWorld;
  if(kind==='floor'){
    const mc=texture(macroTex,p.xz.div(9)),wet=smoothstep(.6,.68,mc.r),damp=smoothstep(.5,.6,mc.r).mul(wet.oneMinus());
    color.assign(vec4(color.rgb.mul(mc.g.mul(.3).add(.85)).mul(wet.mul(-.45).sub(damp.mul(.15)).add(1)),color.a));
    surfR.assign(mix(surfR.mul(damp.mul(-.35).add(1)).mul(mc.b.mul(.25).add(.9)),.045,wet));
    surfN.assign(mix(surfN,vec3(.5,.5,1),wet.mul(.85)));
  }else if(kind==='wall'){
    const mc=texture(macroTex,vec2(p.x.add(p.z),p.y.mul(1.4)).div(11));
    color.assign(vec4(color.rgb.mul(mc.g.mul(.3).add(.84)),color.a));surfR.assign(surfR.mul(mc.b.mul(.3).add(.85)).min(1));
  }else{
    const mc=texture(macroTex,p.xz.div(13));color.assign(vec4(color.rgb.mul(mc.g.mul(.42).add(.72)),color.a));
  }
}
// Medium/high: contact shadow from the maze grid itself (one texel per cell, re-uploaded when a new maze replaces `grid`).
// Floors and ceilings darken toward walls and into corners; walls darken toward the floor, the ceiling and inner corners.
const aoTex=qualityLevel==='low'?null:new THREE.DataTexture(new Uint8Array(W*W*4),W,W);
let aoGrid=null;
if(aoTex){aoTex.magFilter=aoTex.minFilter=THREE.NearestFilter;aoTex.generateMipmaps=false;aoTex.wrapS=aoTex.wrapT=THREE.ClampToEdgeWrapping;aoTex.needsUpdate=true;}
const aoSync=uniform(0).onFrameUpdate(()=>{
  if(!aoTex||aoGrid===grid||grid.length!==W)return;
  aoGrid=grid;const d=aoTex.image.data;
  for(let z=0;z<W;z++)for(let x=0;x<W;x++){const v=grid[z][x]===1?255:0,i=(z*W+x)*4;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;}
  aoTex.needsUpdate=true;
});
const aoFall=d=>d.div(.7).clamp(0,1).oneMinus().pow(2);
// open: no ceiling (the floors above ground), so walls do not darken toward the top.
function gridAO(kind,open){
  const p=positionWorld,solid=c=>texture(aoTex,c.add(.5).div(W)).level(0).r;
  if(kind==='wall'){
    // The open cell in front of the face, the face tangent, and the inner corners at either end of it.
    const n=normalWorldGeometry.xz,o=p.xz.add(n.mul(S*.5)).div(S).floor(),t=vec2(n.y.negate(),n.x);
    const u=dot(p.xz.div(S).sub(o).sub(.5),t);
    const side=solid(o.add(t)).mul(aoFall(u.oneMinus().sub(.5).mul(S))).max(solid(o.sub(t)).mul(aoFall(u.add(.5).mul(S))));
    if(open)return side.max(aoFall(p.y)).mul(.45).add(aoSync).oneMinus();
    return side.max(aoFall(p.y)).max(aoFall(float(H).sub(p.y)).mul(.7)).mul(.45).add(aoSync).oneMinus();
  }
  const c=p.xz.div(S),cell=c.floor(),f=c.sub(cell),dE=f.x.oneMinus().mul(S),dW=f.x.mul(S),dN=f.y.mul(S),dS=f.y.oneMinus().mul(S);
  const at=(x,z)=>solid(cell.add(vec2(x,z)));
  const occ=at(1,0).mul(aoFall(dE)).max(at(-1,0).mul(aoFall(dW))).max(at(0,-1).mul(aoFall(dN))).max(at(0,1).mul(aoFall(dS)))
    .max(at(1,-1).mul(aoFall(vec2(dE,dN).length()))).max(at(-1,-1).mul(aoFall(vec2(dW,dN).length())))
    .max(at(1,1).mul(aoFall(vec2(dE,dS).length()))).max(at(-1,1).mul(aoFall(vec2(dW,dS).length())));
  return occ.mul(kind==='floor'?.5:.4).add(aoSync).oneMinus();
}
// set: {albedo,normal,roughness} canvases; opts.cells/macro ('wall'|'floor'|'ceiling') add per-cell variation and wear.
// opts.ao: the grid contact shadows alone (without the per-cell maps); opts.open: no ceiling above them.
// Every material carries real roughness maps, and on medium/high normal maps.
function wardMat(set,rep,params,opts){
  const o=opts||{},b=tex(set.albedo,rep),hn=tex(set.normal,rep,false),hr=tex(set.roughness,rep,false),ao=o.ao||o.cells;
  HollowVisuals.whenPainted(set,()=>{b.needsUpdate=true;hn.needsUpdate=true;hr.needsUpdate=true;});
  const m=new THREE.MeshStandardNodeMaterial(Object.assign({map:b,normalMap:wardLow?null:hn,roughnessMap:hr,roughness:1,metalness:0},params||{}));
  m.userData.hollowSurface='ward';
  const flat=vec3(.5,.5,1);
  const plain=()=>{const n=wardLow?flat:texture(hn).xyz;return {c:texture(b),n,r:specAA(texture(hr).g,n)};};
  const surface=()=>{
    if(!o.cells||wardLow)return plain();
    const c=vec4(0).toVar(),n=vec3(0).toVar(),r=float(0).toVar();
    If(wardDetail.greaterThan(1.5),()=>{
      const v=cellUV(o.cells),cn=texture(hn,v.uv).grad(v.gx,v.gy).xyz;
      c.assign(texture(b,v.uv).grad(v.gx,v.gy));n.assign(vec3(cn.xy.sub(.5).mul(v.s).add(.5),cn.z));r.assign(specAA(texture(hr,v.uv).grad(v.gx,v.gy).g,cn));
    }).Else(()=>{const p=plain();c.assign(p.c);n.assign(p.n);r.assign(p.r);});
    return {c,n,r};
  };
  m.colorNode=Fn(()=>{
    const color=vec4(0).toVar(),h=surface();color.assign(h.c);surfN.assign(h.n);surfR.assign(h.r);
    if((macroTex&&o.macro)||(aoTex&&ao))If(wardDetail.greaterThan(.5),()=>{
      if(macroTex&&o.macro)wardMacro(o.macro,color);
      if(aoTex&&ao)color.assign(vec4(color.rgb.mul(gridAO(ao,o.open)),color.a));
    });
    return color;
  })();
  m.roughnessNode=surfR;
  if(!wardLow)m.normalNode=normalMap(surfN);
  return m;
}
// Painted canvases get relief from luminance and roughness from their paint.
function painted(c,rough,depth){return Object.assign({albedo:c},HollowVisuals.deriveMaps(c,{roughness:rough,depth}));}
const hellRunner=painted(hellRunnerC(),()=>.9,2),hellDoor=painted(hellDoorC(),(r,g,b,l)=>.82-l*.3,3),hellPed=painted(hellPedC(),()=>.8,2);
const wallMat=wardMat(wardWallS,null,{},{cells:'wall',macro:'wall'});
const floorMat=wardMat(wardFloorS,[W,W],{},{cells:'floor',macro:'floor'});
const ceilMat=wardMat(wardCeilS,[W,W],{},{cells:'ceiling',macro:'ceiling'});
const runnerMat=wardMat(hellRunner,[7,1]);
const doorMat=wardMat(hellDoor,null,{metalness:0.1});
const pedMat=wardMat(hellPed);
// B1's manor surfaces (manor.js), painted the first time that floor is built.
let manorMaps=null;
function manorMats(){
  if(manorMaps||!window.HollowManor)return manorMaps;
  const s=HollowManor.surfaces(wardLow?256:512),set=k=>painted(s[k].canvas,s[k].rough,s[k].depth);
  return manorMaps={wall:wardMat(set('wall'),null,{},{ao:'wall',macro:'wall'}),floor:wardMat(set('floor'),[W,W],{},{ao:'floor',macro:'floor'}),
    ceil:wardMat(set('ceiling'),[W,W],{},{macro:'ceiling'})};
}
if(window.HollowVisuals){
  scene.environment=HollowVisuals.createEnvironment(THREE,renderer);
}

/* ---------- maze ---------- */
let grid=[],specialRooms=[],roomDoors=[],roomProps=[],roomLoot=[],fuses=0,decoys=3,decoyEvents=[],exitPowered=false,mazeNavigator=null;
let interaction=null,interactionT=0,hideTime=0,hitMarkerT=0,damageT=0,noticeT=0,worldSeed=0;
let horror=HollowHorror.create(0),caseNotes=[],readNotes=new Set(),captionText='',captionT=0,exitRelease=0,exitOpen=false,alarmT=0,simulationTime=0;
// The campaign: floor indexes FLOOR_LIST (RULES.FLOORS). owned[i]: the survivor carries weaponDefs[i]. checkpoint: the kit, time and
// banked score carried onto this floor (retry and Continue start from it). scoreBase: kills and points from floors
// already cleared (the streak restarts on every floor).
let floor=0,checkpoint=null,scoreBase={points:0,kills:0},owned=[],sleepHint=false,wakeBannerT=-99,wakeStingT=-99,howlAt=-99;
// The Eclipse (eclipse.js), where a run starts: an open graveyard with its own world, creatures and way out. ?eclipse=0 keeps
// the underground Hollow instead. Per-level tables below are keyed by the level's id (RULES.FLOORS), never by its
// place in the campaign, so a level can be added or moved by editing RULES.FLOORS and adding its entries here.
const ECLIPSE_ON=!!window.HollowEclipse&&new URLSearchParams(location.search).get('eclipse')!=='0';
// Blood Eclipse, the third level (bloodeclipse.js, public/helion): the white city on the floor of a sea that stands, under a sun
// the moon is swallowing. It plays in the slot The Ossuary had and through the same hooks, so the names below
// (ossuaryLevel, isOssuary...) stay: they mean "Blood Eclipse's own world". ?blood=0 leaves it out. It is appended to
// the level list, so every other level keeps its index (saves, co-op, QA), and played where ORDER has it.
const HollowOssuary=window.HollowBloodEclipse;
const OSSUARY_ON=!!HollowOssuary&&new URLSearchParams(location.search).get('blood')!=='0';
// "Who is alive?" (city.js, public/town), the folded night town, is the second level of a run. ?town=0 takes it out again: three
// levels, as they were before it joined them, under their old codes.
const TOWN_ON=!!window.HollowCity&&new URLSearchParams(location.search).get('town')!=='0';
// The last level is The Hollow Heart (heart.js, public/abyss): the dark country under the hill. It takes S2's place
// (and index) in the level list, so saves and co-op keep their numbering. ?heart=0 brings back S2 Blackwater.
const HEART_ON=!!window.HollowHeart&&new URLSearchParams(location.search).get('heart')!=='0';
const HEART_FLOOR=Object.freeze({id:'heart',code:TOWN_ON?'L4':'L5',name:'The Hollow Heart',item:'bell',items:'bells',exit:'last stair',active:0,sleepers:0,ammo:17,lasers:5,release:25,heart:true,weapons:Object.freeze({})});
const CITY_FLOOR=Object.freeze({id:'city',code:'WA',name:'Who is alive?',item:'fuse',items:'fuses',exit:'helicopter',active:0,sleepers:0,ammo:10,lasers:2,release:0,city:true,weapons:Object.freeze({})});
const FLOOR_LIST=RULES.FLOORS.map(f=>f.id==='hollow'&&ECLIPSE_ON?Object.freeze({...f,code:TOWN_ON?'L1':f.code,name:'The Eclipse',exit:'north gate',outdoor:true,eclipse:true,ammo:0,lasers:3}):f.id==='graveyard'&&HEART_ON?HEART_FLOOR:f)
  .concat(OSSUARY_ON?[Object.freeze({id:'bloodeclipse',code:'L3',name:'Blood Eclipse',item:'mirror',items:'mirrors',exit:'Sun Gate',active:0,sleepers:0,ammo:0,lasers:0,release:0,ossuary:true,weapons:Object.freeze({})})]:[])
  // The night town is in the list twice, the same world both times. CITY_INDEX is a night of its own, off the route: the level
  // picker's "Who is alive?", over when the helicopter leaves. TOWN_INDEX is the town as a level of the run.
  .concat(window.HollowCity?[CITY_FLOOR]:[]).concat(TOWN_ON?[Object.freeze({...CITY_FLOOR,code:'L2',run:true})]:[]);
const CITY_INDEX=FLOOR_LIST.findIndex(f=>f.city&&!f.run),TOWN_INDEX=FLOOR_LIST.findIndex(f=>f.run);
const OSSUARY_INDEX=FLOOR_LIST.findIndex(f=>f.ossuary);
// The way through the run, by the levels' ids: to swap two maps, swap them here (and their codes, L1 to L4, in FLOOR_LIST).
// Each boss is stronger than the last, and the light turns with every level. The Eclipse hands out the guns and the armor, so it
// has to come first. The night town: errands on foot, lit houses to hide in, the Butcher. Blood Eclipse: against the clock, the
// Eclipsed, who gets up again. The Hollow Heart: the Hollow Mother, then the vault comes down, and the run is over.
// Where two stand together the first that is switched on is played: S1 and S2 are Blood Eclipse's and the Heart's stand-ins
// (?blood=0, ?heart=0). B1 · Blackwater Ward is off the route; its index, world and code stay (saves, co-op, QA), and ?b1=1
// puts it back at the head. Without The Eclipse (?eclipse=0) the underground B2 is the start.
const B1_ON=new URLSearchParams(location.search).get('b1')==='1';
const ORDER=[B1_ON?['b1']:[],['hollow'],TOWN_ON?['city']:[],['bloodeclipse','garden'],['heart','graveyard']];
// The same as FLOOR_LIST indexes, in play order. Levels are linked both ways along it (levels.js): nextFloor is where a level's
// way on leads, prevFloor where its way in leads back to.
const ROUTE=Object.freeze(ORDER.map(ids=>ids.map(id=>id==='city'?TOWN_INDEX:FLOOR_LIST.findIndex(f=>f.id===id)).find(i=>i>=0)).filter(i=>i>=0));
// Where a new run starts: the first level on the route.
const START_FLOOR=ROUTE[0];
const nextFloor=i=>LEVELS.nextOf(i);
const prevFloor=i=>LEVELS.backOf(i);
const lastFloor=i=>nextFloor(i)<0;
const FLOOR=()=>FLOOR_LIST[floor]||FLOOR_LIST[0];
// Levels are linked both ways (levels.js): each one is remembered as it is left, and going back rebuilds it from the
// same seed with what was taken still gone and its way on still open. LEVELS lives for one run (a new run clears it).
const LEVELS=HollowLevels.create(FLOOR_LIST.length,ROUTE);
// How hard this level is (difficulty.js): by its place in the run, whichever map that is. A level off the route (the town as
// a night of its own, the old floors) is as it always was. ?tier=1..4 plays any level as that one (QA).
const DIFF=window.HollowDifficulty,TIER_QA=Number(new URLSearchParams(location.search).get('tier'))||0;
const tierOf=i=>TIER_QA?DIFF.at(TIER_QA):LEVELS.place(i)>=0?DIFF.at(LEVELS.place(i)+1):DIFF.PLAIN;
const tier=()=>tierOf(floor);
// How hard blows land now: by the level's place in the run, and harder for each partner (difficulty.js).
const blowNow=()=>DIFF.hurt(tier(),NET.inGame?1+partners().length:1);
// A checkpoint worth keeping: any floor below B1, or B1 itself once the run has gone deeper and come back.
const resumable=c=>!!c&&(c.floor>0||c.arrive==='back');
const isEclipse=()=>!!FLOOR().eclipse;
const isOssuary=()=>!!FLOOR().ossuary;
// The floor with a world of its own (eclipse.js, bloodeclipse.js or heart.js) that guns and lasers answer to, if this is one.
const levelWorld=()=>isEclipse()?eclipseWorld:isOssuary()?ossuaryWorld:isHeart()?heartWorld:isCity()?cityWorld:null;
// The same when the level is an open world, kilometres of it drawn as one walks (public/plain, docs/REALMS.md): its world
// names its realm in `open`. The wide map, the world's limits, its own light, the curtain it opens behind and the supplies
// that lie about all follow from that; cars and helicopters run where it says `drives`.
const openLevel=()=>{const w=levelWorld();return w&&w.open?w:null;};
const drives=()=>!!(vehicles&&openLevel()?.drives);
// The level's own camera has the survivors: nobody moves, shoots or is struck.
const cinematic=()=>!!levelWorld()?.cinematic;
// Metres the ground a survivor sees underfoot lies above or below the flat one they walk on (a stair in an open world).
const lift=(x,z)=>openLevel()?.floorAt?.(x,z)||0;
const isHeart=()=>!!FLOOR().heart;
const isCity=()=>!!FLOOR().city;
// A level that is a world of its own: no ward rooms, fuses or chaos.
const ownWorld=()=>isEclipse()||isOssuary()||isHeart()||isCity();
// Each floor's objective wording. B1's lines are the ward's original ones.
const FLOOR_TEXT={
  b1:{tag:'FUSE',tags:'FUSES',one:'fuse',many:'fuses',need:n=>`Exit needs ${n} more power ${n===1?'fuse':'fuses'}`,label:'POWER FUSE',sign:'POWER OFFLINE / 3 FUSES',take:'Recover power fuse',start:'Start emergency release',locked:'Power is offline.',
    all:'All fuses secured. Reach the exit to restore power.',allKick:'All fuses · reach the exit',kick:'Power fuse',
    power:'POWER RESTORED',powerKick:'Shutter releasing',powered:'Power restored. The shutter is releasing. Keep moving — they can hear it.',
    open:'SHUTTER OPEN · RUN',opened:'SHUTTER OPEN. Leave the ward.',releasing:'RELEASING SHUTTER',released:'RELEASE COMPLETE · RUN',
    go:'EVACUATE · east loading exit',ready:'3 / 3 FUSES · power the east loading shutter',
    areas:['BLACKWATER / ADMISSIONS','BLACKWATER / SERVICE WING','BLACKWATER / LOWER TREATMENT'],wing:'BW / LOWER WING',
    guide:'BLACKWATER / ISOLATION ROOMS →',
    intro:'B1 · BLACKWATER WARD · Recover three fuses. The east loading shutter leads deeper. Some bodies here are only sleeping.'},
  hollow:{tag:'KEY',tags:'KEYS',one:'key',many:'keys',need:n=>`The floodgate needs ${n} more ${n===1?'key':'keys'}`,label:'FLOODGATE KEY',sign:'FLOODGATE SEALED / 3 KEYS',take:'Take floodgate key',start:'Open the surface floodgate',locked:'The floodgate is sealed.',
    all:'All keys found. Open the floodgate.',allKick:'All keys · reach the floodgate',kick:'Floodgate key',
    power:'FLOODGATE UNSEALED',powerKick:'The gate is grinding open',powered:'Keys turned. The floodgate is grinding open and the whole Hollow heard it.',
    open:'FLOODGATE OPEN · RUN',opened:'FLOODGATE OPEN. Get out.',releasing:'FLOODGATE OPENING',released:'FLOODGATE OPEN · RUN',
    go:'GET OUT · surface floodgate',ready:'3 / 3 KEYS · open the surface floodgate',
    areas:['B2 / PUMP GALLERY','B2 / THE WELL','B2 / CISTERNS'],wing:'BW / CISTERN LEVEL',
    guide:'B2 / BULKHEADS LOCK FROM INSIDE',
    intro:'B2 · THE HOLLOW · Three floodgate keys. The surface floodgate is the only way out.'},
  garden:{tag:'KEY',tags:'KEYS',one:'gate key',many:'gate keys',need:n=>`The garden gate needs ${n} more ${n===1?'key':'keys'}`,label:'GATE KEY',sign:'GARDEN GATE / 3 KEYS',take:'Take gate key',start:'Wind the garden gate open',locked:'The garden gate is chained shut.',
    all:'All gate keys found. Open the garden gate.',allKick:'All keys · reach the garden gate',kick:'Gate key',
    power:'THE GATE IS WINDING',powerKick:'The chain is rattling loose',powered:'The keys turn. The garden gate winds open on a rattling chain, and the whole garden heard it.',
    open:'GARDEN GATE OPEN · RUN',opened:'THE GARDEN GATE IS OPEN. Run.',releasing:'GATE WINDING OPEN',released:'GATE OPEN · RUN',
    go:'RUN · the garden gate',ready:'3 / 3 KEYS · open the garden gate',
    areas:['S1 / THE TERRACE','S1 / THE WALLED GARDEN','S1 / THE WILD BORDERS'],wing:'BW / THE OLD GARDEN',
    guide:'S1 / GARDEN SHEDS BOLT FROM INSIDE',
    intro:'S1 · THE OVERGROWN GARDEN · Out of the Hollow, under the moon. Three gate keys. Things are sleeping in the borders.'},
  graveyard:{tag:'KEY',tags:'KEYS',one:'crypt key',many:'crypt keys',need:n=>`The cemetery gate needs ${n} more ${n===1?'crypt key':'crypt keys'}`,label:'CRYPT KEY',sign:'CEMETERY GATE / 3 KEYS',take:'Take crypt key',start:'Unchain the cemetery gate',locked:'The cemetery gate is chained to the old bell.',
    all:'All crypt keys found. Unchain the cemetery gate.',allKick:'All keys · reach the cemetery gate',kick:'Crypt key',
    power:'THE BELL TOLLS',powerKick:'Something answers it',powered:'The chain runs up to the bell, and the bell begins to toll. The ground in front of the gate is moving.',
    open:'CEMETERY GATE OPEN · RUN',opened:'THE CEMETERY GATE IS OPEN. Run.',releasing:'GATE UNCHAINING',released:'GATE OPEN · RUN',
    go:'RUN · the cemetery gate',ready:'3 / 3 KEYS · unchain the cemetery gate',
    areas:['S2 / THE NORTH WALKS','S2 / THE OLD GRAVES','S2 / THE GATE PLOT'],wing:'BW / BLACKWATER CEMETERY',
    guide:'S2 / CRYPTS BOLT FROM INSIDE',
    intro:'S2 · BLACKWATER GRAVEYARD · Three crypt keys unchain the cemetery gate. The gate is chained to the old bell.'}
};
// In co-op there is no Gravekeeper: S2's gate unchains on its keys and release like the floors before it.
const COOP_GATE_TEXT=Object.freeze({...FLOOR_TEXT.graveyard,locked:'The cemetery gate is chained shut.',power:'THE GATE IS UNCHAINING',powerKick:'The bell is ringing',
  powered:'The chain runs up to the bell, and the bell begins to toll. The gate is unchaining. Hold out until it opens.',
  intro:'S2 · BLACKWATER GRAVEYARD · Three crypt keys unchain the cemetery gate, the last way out.'});
const ECLIPSE_TEXT=Object.freeze({...FLOOR_TEXT.hollow,wing:'BW / THE GREAT CEMETERY',
  intro:'L1 · THE ECLIPSE · Open sky, and graves to the horizon. Arm yourself, then walk into the light to the north.'});
const OSSUARY_TEXT=Object.freeze({...FLOOR_TEXT.hollow,tag:'MIRROR',tags:'MIRRORS',one:'mirror',many:'mirrors',wing:'L3 / BLOOD ECLIPSE',
  areas:['THE SUN ALTAR','THE AVENUE OF KINGS','THE SHADOW MARKET'],
  intro:'L3 · BLOOD ECLIPSE · A white city on the floor of a sea that stood up and never fell. Turn the three sun mirrors, then burn the lens over the altar before totality. Shades fear light. The way out is the Sun Gate, in the north.'});
const HEART_TEXT=Object.freeze({...FLOOR_TEXT.hollow,tag:'BELL',tags:'BELLS',one:'bell',many:'bells',wing:'L4 / THE HOLLOW HEART',
  areas:['THE NARTHEX','THE PROCESSIONAL','THE HEART'],
  intro:'L4 · THE HOLLOW HEART · Under the hill lies the inside of something that never quite died. Open the bronze door, ring the four bells, light the four altars. Then run north.'});
const CITY_TEXT=Object.freeze({...FLOOR_TEXT.hollow,tag:'FUSE',tags:'FUSES',one:'fuse',many:'fuses',wing:'WHO IS ALIVE?',
  areas:['THE STREETS','THE HOUSES','THE TUNNELS'],
  intro:'L2 · WHO IS ALIVE? · Somebody folded this town shut, and the only way out is by air. Find four fuses in the houses and the tunnels, power the radio mast, and get on the helicopter. When the siren sounds, get inside a lit house.'});
const TEXT=()=>isCity()?CITY_TEXT:isHeart()?HEART_TEXT:isOssuary()?OSSUARY_TEXT:isEclipse()?ECLIPSE_TEXT:FLOOR().boss&&NET.inGame?COOP_GATE_TEXT:FLOOR_TEXT[FLOOR().id]||FLOOR_TEXT.b1;
const more=n=>`${n} more ${n===1?TEXT().one:TEXT().many}`;
const dynamicWorld=new THREE.Group();scene.add(dynamicWorld);
dynamicWorld.matrixAutoUpdate=false;
const roomLights=[];
// Lamp colour per level: B1's manor burns amber, the Hollow's lamps red, S1's lanterns warm amber, S2's a pale
// grave-light. Shelter lamps keep their green.
const FLOOR_LAMPS={b1:window.HollowManor?{tint:lin(0xffa45a),mix:.55}:null,hollow:{tint:lin(0xd2503a),mix:.6},garden:{tint:lin(0xe0a060),mix:.45},graveyard:{tint:lin(0xa9c2b0),mix:.5}},lampMix=new THREE.Color();
function floorLamp(hex,shelter){const f=FLOOR_LAMPS[FLOOR().id];if(!f||shelter)return hex;
  return lampMix.setHex(hex,THREE.LinearSRGBColorSpace).lerp(f.tint,f.mix).getHex(THREE.LinearSRGBColorSpace);}
function genMaze(){
  const layout=RULES.generateFloor(floor,Math.random);specialRooms=layout.rooms;return layout.grid;
}
function cellWall(cx,cz){if(cx<0||cz<0||cx>=W||cz>=W)return false;return grid[cz][cx]===1;}
function wallAt(x,z){return cellWall(Math.floor(x/S),Math.floor(z/S));}
function openCell(cx,cz){return cx>=0&&cz>=0&&cx<W&&cz<W&&grid[cz][cx]===0&&!(cx===0&&cz===ENT_Z);}
function doorAtCell(cx,cz){return roomDoors.find(d=>d.room.door.x===cx&&d.room.door.z===cz&&!d.open);}
function center(cx,cz){return [cx*S+S/2,cz*S+S/2];}
const obstacles=[];   // {x,z,r}
function resolve(p,r){
  if(isEclipse()){eclipseLevel().resolve(p,r);return;}
  if(isOssuary()){ossuaryLevel().resolve(p,r);return;}
  if(isHeart()){heartLevel().resolve(p,r);return;}
  if(isCity()){cityLevel().resolve(p,r);return;}
  const circ=o=>{const dx=p.x-o.x,dz=p.z-o.z,d=Math.hypot(dx,dz),limit=o.r+r;if(d<limit&&d>1e-6){p.x=o.x+dx/d*limit;p.z=o.z+dz/d*limit;}};
  // Recheck world solids after furniture/door corrections. Living actors are
  // handled as movement constraints, never as forces on the player's position.
  for(let it=0;it<3;it++){
    for(const o of obstacles)circ(o);
    for(const o of roomProps)if((p.y||0)<o.h-.05)RULES.circleBox(p,r,o);
    for(const d of roomDoors)if(!d.open)RULES.circleBox(p,r,d.box);
    const gx=Math.floor(p.x/S),gz=Math.floor(p.z/S);
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
      const cx=gx+dx,cz=gz+dz;if(!cellWall(cx,cz))continue;
      RULES.circleBox(p,r,{x:(cx+.5)*S,z:(cz+.5)*S,w:S,d:S});
    }
    if(p.z>DZ0-.3&&p.z<DZ1+.3){if(p.x>-.06&&p.x<.14+r)p.x=.14+r;else if(p.x<=-.06&&p.x>-.14-r)p.x=-.14-r;}
    if(localInDanger()&&!exitOpen&&p.x>(W-1)*S-.3&&p.z>(W-3)*S)p.x=(W-1)*S-.3;
  }
  p.x=Math.max(-110,Math.min(W*S+60,p.x));p.z=Math.max(-70,Math.min(W*S+70,p.z));
}
function movePlayer(dx,dz){
  // A door may have closed around us since the last movement step. Keep the
  // rollback point world-valid even when a creature blocks that correction.
  resolve(P.pos,PR);
  const from={x:P.pos.x,z:P.pos.z};
  const blocked=()=>state==='play'&&(isEclipse()?eclipseLevel().bodyBlocks(from,P.pos,PR):isOssuary()?ossuaryLevel().bodyBlocks(from,P.pos,PR):isHeart()?heartLevel().bodyBlocks(from,P.pos,PR):isCity()?cityLevel().bodyBlocks(from,P.pos,PR):monsters.some(m=>!m.dead&&!m.dormant&&!m.hang&&P.pos.y<m.stats.height&&
    RULES.blocksCircleMove(from,P.pos,PR,{x:m.pos.x,z:m.pos.z,r:m.stats.radius})));
  P.pos.x=from.x+dx;P.pos.z=from.z+dz;resolve(P.pos,PR);
  if(!blocked())return;
  // Try sliding along either axis instead of depenetrating through a wall.
  P.pos.x=from.x+dx;P.pos.z=from.z;resolve(P.pos,PR);
  if(!blocked())return;
  P.pos.x=from.x;P.pos.z=from.z+dz;resolve(P.pos,PR);
  if(!blocked())return;
  P.pos.x=from.x;P.pos.z=from.z;
}
// Above ground there is sky over the hedges and walls (they stand a little over H): a shot or a glance can pass over.
let outdoorNow=false;
function blocksRay(x,y,z,props=roomProps){
  if(isEclipse())return eclipseLevel().blocks(x,y,z);
  if(isOssuary())return ossuaryLevel().blocks(x,y,z);
  if(isHeart())return heartLevel().blocks(x,y,z);
  if(isCity())return cityLevel().blocks(x,y,z);
  if(outdoorNow){if(y<0||y<H+.4&&wallAt(x,z))return true;}
  else if(y<0||y>H||wallAt(x,z))return true;
    if(!exitOpen&&Math.abs(x-((W-1)*S-.02))<.12&&Math.abs(z-((W-2)*S+S/2))<S/2)return true;
  for(const d of roomDoors)if(!d.open&&Math.abs(x-d.box.x)<d.box.w/2&&Math.abs(z-d.box.z)<d.box.d/2)return true;
  for(const p of props)if(y<p.h&&Math.abs(x-p.x)<p.w/2&&Math.abs(z-p.z)<p.d/2)return true;
  return false;
}
function los(ax,az,bx,bz){const dx=bx-ax,dz=bz-az,d=Math.hypot(dx,dz),steps=Math.ceil(d/.32);for(let i=1;i<steps;i++)if(blocksRay(ax+dx*i/steps,1.2,az+dz*i/steps))return false;return true;}
function sightLine(ax,ay,az,bx,by,bz){const steps=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/.3));for(let i=1;i<steps;i++){const k=i/steps;if(blocksRay(lerp(ax,bx,k),lerp(ay,by,k),lerp(az,bz,k)))return false;}return true;}
function movementClear(ax,az,bx,bz,r){return !!mazeNavigator&&mazeNavigator.clear(ax,az,bx,bz,r);}
function distField(sx,sz){
  const d=new Int32Array(W*W).fill(-1),q=[sz*W+sx];d[q[0]]=0;let h=0;
  while(h<q.length){const c=q[h++];const cx=c%W,cz=(c/W)|0;
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=cx+dx,nz=cz+dz;if(!openCell(nx,nz))continue;const ni=nz*W+nx;if(d[ni]>=0)continue;d[ni]=d[c]+1;q.push(ni);}}
  return d;
}

/* ---------- static world: hall shell + props ---------- */
const skyU={top:uniform(untone(0x050203)),hor:uniform(untone(0x1a0505)),bot:uniform(new THREE.Color(0)),moon:uniform(new THREE.Color(.93,.95,1))};
const skyMat=new THREE.MeshBasicNodeMaterial({side:THREE.BackSide,depthWrite:false,fog:false});
{const h=positionLocal.normalize().y;skyMat.colorNode=select(h.greaterThan(0),mix(skyU.hor,skyU.top,h.max(0).pow(.55)),mix(skyU.hor,skyU.bot,h.negate().mul(5).clamp(0,1)));}
// Above ground the sky is skyNightMat (setOutdoor): the same gradient with a moon, its halo and a field of stars.
// MOON_DIR is where the moonlight comes from.
const MOON_DIR=new THREE.Vector3(.6,.45,.65).normalize(),skyNightMat=new THREE.MeshBasicNodeMaterial({side:THREE.BackSide,depthWrite:false,fog:false});
{const d=positionLocal.normalize(),h=d.y,base=select(h.greaterThan(0),mix(skyU.hor,skyU.top,h.max(0).pow(.55)),mix(skyU.hor,skyU.bot,h.negate().mul(5).clamp(0,1)));
  const md=dot(d,vec3(MOON_DIR.x,MOON_DIR.y,MOON_DIR.z)),disc=smoothstep(.99955,.9997,md),halo=smoothstep(.96,1,md).pow(10).mul(.22).add(smoothstep(.6,1,md).pow(4).mul(.04));
  const cell=d.mul(480).floor(),star=step(.9992,hash12(cell.xy.add(cell.z.mul(37.17)))).mul(hash12(cell.xz.add(11.3)).mul(.8).add(.2)).mul(smoothstep(.04,.3,h));
  skyNightMat.colorNode=base.add(skyU.moon.mul(disc.mul(2.2).add(halo))).add(vec3(.75,.8,.9).mul(star));}
const sky=new THREE.Mesh(new THREE.SphereGeometry(500,32,16),skyMat);
sky.renderOrder=-10;scene.add(sky);
// Moonlight on the floors above ground (left out of the lighting below, where it would only light the ceiling). No
// shadows: the torch keeps them.
const moon=physical(new THREE.DirectionalLight(0xb4c4f0,0),Math.PI);moon.position.copy(MOON_DIR).multiplyScalar(60);moon.visible=false;scene.add(moon);scene.add(moon.target);
function glowTex(inner,outer){const [c,x]=cv(128,128);const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,inner);g.addColorStop(.18,inner);g.addColorStop(.35,outer);g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);}

const maze=new THREE.Group();scene.add(maze);
const hall=new THREE.Group();scene.add(hall);
let doorL,doorR,chandelier,button,plaque,bulbMat;
// The ward's ceiling, carpet, fittings and red exit lamp: hidden above ground (setOutdoor), where the floor is lawn or soil.
const hallIndoor=[];let hallRed=null,hallFloor=null,hallCeil=null;
function buildStatic(){
  const L=W*S;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(L,L),floorMat);floor.rotation.x=-Math.PI/2;floor.position.set(L/2,0,L/2);floor.receiveShadow=true;hall.add(floor);
  const ceil=new THREE.Mesh(new THREE.PlaneGeometry(L,L),ceilMat);ceil.rotation.x=Math.PI/2;ceil.position.set(L/2,H,L/2);ceil.receiveShadow=true;hall.add(ceil);
  // runner carpet from door to pedestal
  const run=new THREE.Mesh(new THREE.PlaneGeometry(15.8,1.9),runnerMat);run.rotation.x=-Math.PI/2;run.position.set(8.05,0.006,DZC);run.receiveShadow=true;hall.add(run);
  // door leaves
  const leafGeo=new THREE.BoxGeometry(0.1,2.95,1.5);
  doorL=new THREE.Group();doorL.position.set(0.07,0,DZ0);const lm=new THREE.Mesh(leafGeo,doorMat);lm.position.set(0,1.475,0.75);lm.castShadow=lm.receiveShadow=true;doorL.add(lm);hall.add(doorL);
  doorR=new THREE.Group();doorR.position.set(0.07,0,DZ1);const rm=new THREE.Mesh(leafGeo,doorMat);rm.position.set(0,1.475,-0.75);rm.castShadow=rm.receiveShadow=true;doorR.add(rm);hall.add(doorR);
  // pedestal + button + plaque
  const pedestal=new THREE.Mesh(new THREE.CylinderGeometry(0.28,0.34,1.0,24),pedMat);pedestal.position.set(PED.x,0.5,PED.z);pedestal.castShadow=pedestal.receiveShadow=true;hall.add(pedestal);
  const gold=new THREE.MeshStandardMaterial({color:lin(0xc9a04e),metalness:0.85,roughness:0.3});
  const top=new THREE.Mesh(new THREE.CylinderGeometry(0.36,0.36,0.05,24),gold);top.position.set(PED.x,1.025,PED.z);top.castShadow=true;hall.add(top);
  button=new THREE.Mesh(new THREE.SphereGeometry(0.075,20,10,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:lin(0x8a0b0b),roughness:0.25}));
  button.position.set(PED.x,1.05,PED.z);hall.add(button);
  const plaqueTex=new THREE.CanvasTexture(plaqueC());plaqueTex.colorSpace=THREE.SRGBColorSpace;
  plaque=new THREE.Mesh(new THREE.PlaneGeometry(0.5,0.22),new THREE.MeshStandardMaterial({map:plaqueTex,metalness:0.5,roughness:0.4}));
  plaque.position.set(PED.x-0.345,0.8,PED.z);plaque.rotation.set(0,-Math.PI/2,0);plaque.rotateX(-0.12);hall.add(plaque);
  obstacles.push({x:PED.x,z:PED.z,r:0.42});
  // chandelier, lying where it fell
  chandelier=new THREE.Group();hall.add(chandelier);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(0.55,0.03,8,32),gold);ring.rotation.x=Math.PI/2;ring.position.y=-0.78;chandelier.add(ring);
  const hub=new THREE.Mesh(new THREE.SphereGeometry(0.12,12,10),gold);hub.position.y=-0.7;chandelier.add(hub);
  bulbMat=new THREE.MeshBasicMaterial({color:lin(0x0a0604)});
  const crystal=new THREE.MeshStandardMaterial({color:lin(0xffffff),metalness:0.1,roughness:0.05,emissive:lin(0x332211)});
  for(let k=0;k<10;k++){const a=k/10*Math.PI*2,cx=Math.cos(a)*0.55,cz=Math.sin(a)*0.55;
    const cand=new THREE.Mesh(new THREE.CylinderGeometry(0.018,0.018,0.12,6),new THREE.MeshStandardMaterial({color:lin(0xf6f0e0)}));cand.position.set(cx,-0.71,cz);chandelier.add(cand);
    const b=new THREE.Mesh(new THREE.SphereGeometry(0.03,8,6),bulbMat);b.scale.y=1.5;b.position.set(cx,-0.62,cz);chandelier.add(b);
    const cr=new THREE.Mesh(new THREE.OctahedronGeometry(0.04),crystal);cr.scale.y=2;cr.position.set(Math.cos(a+.3)*0.45,-0.95,Math.sin(a+.3)*0.45);chandelier.add(cr);}
  chandelier.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  chandelier.position.set(CHAN.x,0.9,CHAN.z);chandelier.rotation.set(0.05,0.4,0.22);
  obstacles.push({x:CHAN.x,z:CHAN.z,r:0.75,chan:true});
  // paintings on the hall's north wall
  for(const px of [6,10.5,15]){
    const frame=new THREE.Mesh(new THREE.BoxGeometry(1.5,1.12,0.06),gold);frame.position.set(px,1.9,3.03);hall.add(frame);
    const pt=new THREE.CanvasTexture(paintingC());pt.colorSpace=THREE.SRGBColorSpace;
    const pm=new THREE.Mesh(new THREE.PlaneGeometry(1.32,0.96),new THREE.MeshStandardMaterial({map:pt,roughness:0.8}));pm.position.set(px,1.9,3.065);hall.add(pm);
    hallIndoor.push(frame,pm);
  }
  // exit sign + lights
  const ex=(W-1)*S,ez=(W-2)*S+S/2;
  const [scv,sx]=cv(256,96);sx.fillStyle='#120202';sx.fillRect(0,0,256,96);sx.fillStyle='#ff2a1c';sx.font='bold 64px "IBM Plex Mono",monospace';sx.textAlign='center';sx.textBaseline='middle';sx.fillText('EXIT',128,50);
  const stex=new THREE.CanvasTexture(scv);stex.colorSpace=THREE.SRGBColorSpace;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.34),new THREE.MeshBasicMaterial({map:stex}));sign.rotation.y=-Math.PI/2;sign.position.set(ex+0.02,H-0.35,ez);hall.add(sign);
  const red=physical(new THREE.PointLight(0xff2010,1.3,9),4,1);red.position.set(ex-0.5,H-0.5,ez);hall.add(red);
  hallIndoor.push(floor,ceil,run,top,button,plaque,chandelier,sign);hallRed=red;hallFloor=floor;hallCeil=ceil;
}
const boxGeo=new THREE.BoxGeometry(0.56,0.3,0.32),lidGeo=new THREE.PlaneGeometry(0.4,0.14);
const boxMat=new THREE.MeshStandardMaterial({color:lin(0x4b5230),roughness:0.75,metalness:0.2});
const boxLabelMat=(()=>{const [c,x]=cv(256,96);x.fillStyle='#4b5230';x.fillRect(0,0,256,96);x.fillStyle='#d8c35a';x.font='bold 40px "IBM Plex Mono",monospace';x.textAlign='center';x.textBaseline='middle';x.fillText('7.62x39',128,38);x.font='22px "IBM Plex Mono",monospace';x.fillText('30 RDS',128,76);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return new THREE.MeshStandardMaterial({map:t,roughness:0.8,emissive:lin(0x111108)});})();
const MESSAGES=['IT HEARS YOU RUN','LOCK THE DOOR','LIGHTS OFF','THE WARDEN DOES NOT HURRY','THREE FUSES. ONE EXIT.','CROUCH. BREATHE. WAIT.','A SHOT IS AN INVITATION','ISOLATION SAVES LIVES'];
// B1 keeps its writing (the seeded draws depend on it). The first entry of a later level is painted in the hall.
const FLOOR_MESSAGES={b1:MESSAGES,
  hollow:['DON\'T WAKE THEM','IT CAME UP THE WELL','LIGHTS WAKE THEM','THREE KEYS. ONE GATE.','THE WATER HEARS YOU','NO ONE LEFT','THE GATE WAKES EVERYTHING','KEEP YOUR LIGHT LOW'],
  garden:['THEY SLEEP IN THE BORDERS','STAY ON THE PATHS','LIGHTS WAKE THEM','THREE KEYS. ONE GATE.','NOT FOXES','THE GATE IS LOUD','KEEP LOW','DON\'T WAKE THEM'],
  graveyard:['DO NOT RING THE BELL','HE KEEPS THE GATE','THEY ARE NOT DEAD','THREE KEYS. ONE BELL.','STAY OFF THE GRAVES','IT DIGS ITSELF OUT','KEEP YOUR LIGHT LOW','RUN WHEN IT FALLS']};
/* ---------- above ground: S1's garden and S2's graveyard ---------- */
// Made the first time a floor above ground is built: their surfaces are painted last (visuals.js LATE_SURFACES), so
// nothing here holds up the ward. The walls are one instanced mesh of clipped hedge or churchyard wall, the ground one plane.
const ABOVE={},SKY_WARD={top:skyU.top.value.clone(),hor:skyU.hor.value.clone()};
const SKY_NIGHT={garden:{top:untone(0x03060d),hor:untone(0x1a2536)},graveyard:{top:untone(0x030606),hor:untone(0x182221)}};
let aboveGroundPlane=null;
function aboveGround(kind){
  if(ABOVE[kind])return ABOVE[kind];
  const garden=kind==='garden',walls=HollowVisuals.surface(garden?'garden-hedge':'grave-wall',{pending:true}),ground=HollowVisuals.surface(garden?'garden-lawn':'grave-soil',{pending:true});
  return ABOVE[kind]={wall:wardMat(walls,null,{},{ao:'wall',open:true,macro:'wall'}),ground:wardMat(ground,null,{},{ao:'floor',macro:'ground'})};
}
// The garden's hedges, one merged mesh of clipped box hedge (S x H cells on y 0) with only the faces open to a path or
// a room: each a 4 x 4 grid pushed in (never out into the walk) by leafy lumps that fade out toward every edge, so
// neighbouring cells meet flush, under a gently domed top. They rise and fall a little from cell to cell (a smooth
// function of the cell: no random draws); where a hedge stands over a lower neighbour, a strip closes the step.
function hedgeWalls(solid){
  const pos=[],uv=[],index=[],N=4,T=2,height=(x,z)=>H*(1+.06*(1+Math.sin(x*.9+z*.4)*Math.cos(z*.7-x*.3)));
  const lump=(a,b,f)=>.5+.28*Math.sin(a*7.1+f)+.22*Math.sin(b*5.3+f*1.7)*Math.cos(a*3.7-f);
  const quads=(base,n)=>{for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=base+j*(n+1)+i,c=a+n+1;index.push(a,c,a+1,a+1,c,c+1);}};
  for(let z=0;z<W;z++)for(let x=0;x<W;x++){
    if(grid[z][x]!==1)continue;
    const cx=x*S+S/2,cz=z*S+S/2,h=height(x,z);let open=false;
    [[1,0],[-1,0],[0,1],[0,-1]].forEach(([nx,nz],face)=>{
      const ox=x+nx,oz=z+nz,base=pos.length/3,tx=-nz,tz=nx,edge=(u,y,dent)=>pos.push(cx+nx*(S/2-dent)+tx*(u-.5)*S,y,cz+nz*(S/2-dent)+tz*(u-.5)*S);
      if(solid(ox,oz)){
        const below=ox>=0&&oz>=0&&ox<W&&oz<W?height(ox,oz):h;if(below>=h-.01)return;
        edge(0,below,0);edge(1,below,0);edge(0,h,0);edge(1,h,0);uv.push(0,below/h,1,below/h,0,1,1,1);quads(base,1);return;
      }
      open=true;
      for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const u=i/N,v=j/N;edge(u,v*h,.22*Math.sin(Math.PI*u)*Math.min(1,v*3,(1-v)*3)*lump(u*3,v*3,face*1.9+x*.7+z*1.3));uv.push(u,v);}
      quads(base,N);
    });
    if(!open&&solid(x+1,z)&&solid(x-1,z)&&solid(x,z+1)&&solid(x,z-1)&&[[1,0],[-1,0],[0,1],[0,-1]].every(([nx,nz])=>{const ox=x+nx,oz=z+nz;return ox<0||oz<0||ox>=W||oz>=W||height(ox,oz)>=h-.01;}))continue;
    const top=pos.length/3;
    for(let j=0;j<=T;j++)for(let i=0;i<=T;i++){const u=i/T,w=j/T;pos.push(cx+(u-.5)*S,h+.16*Math.sin(Math.PI*u)*Math.sin(Math.PI*w),cz+(w-.5)*S);uv.push(u,w);}
    quads(top,T);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
// The walls of an outdoor floor: S1's hedges, or S2's churchyard walls (one instanced mesh; a cell walled in on all
// four sides is never seen and is left out).
function outdoorWalls(){
  const garden=!FLOOR().boss,solid=(x,z)=>x<0||z<0||x>=W||z>=W||grid[z][x]===1,mat=aboveGround(garden?'garden':'graveyard').wall;
  if(garden){const hedges=new THREE.Mesh(hedgeWalls(solid),mat);hedges.castShadow=hedges.receiveShadow=true;return hedges;}
  const cells=[];
  for(let z=0;z<W;z++)for(let x=0;x<W;x++)if(grid[z][x]===1&&!(solid(x+1,z)&&solid(x-1,z)&&solid(x,z+1)&&solid(x,z-1)))cells.push([x,z]);
  const walls=new THREE.InstancedMesh(new THREE.BoxGeometry(S,H,S).translate(0,H/2,0),mat,cells.length),m=new THREE.Matrix4();
  cells.forEach(([x,z],i)=>{m.makeScale(1,1+.02*(1+Math.sin(x*1.3-z*.8)),1).setPosition(x*S+S/2,0,z*S+S/2);walls.setMatrixAt(i,m);});
  walls.instanceMatrix.needsUpdate=true;walls.castShadow=walls.receiveShadow=true;return walls;
}
// Above ground: the night sky, the moon, the lawn or soil underfoot and none of the ward's hall fittings.
function setOutdoor(on){
  const kind=FLOOR().boss?'graveyard':'garden';
  for(const o of hallIndoor)o.visible=!on;
  if(hallRed)setLight(hallRed,on?0:1.3);
  if(on){
    if(!aboveGroundPlane){const L=W*S,size=L+240,g=new THREE.PlaneGeometry(size,size),uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*size/S,uv.getY(i)*size/S);
      aboveGroundPlane=new THREE.Mesh(g,aboveGround(kind).ground);aboveGroundPlane.rotation.x=-Math.PI/2;aboveGroundPlane.position.set(L/2,0,L/2);aboveGroundPlane.receiveShadow=true;scene.add(aboveGroundPlane);}
    aboveGroundPlane.material=aboveGround(kind).ground;
  }
  if(aboveGroundPlane)aboveGroundPlane.visible=on;
  const tone=on?SKY_NIGHT[kind]:SKY_WARD;skyU.top.value.copy(tone.top);skyU.hor.value.copy(tone.hor);sky.material=on?skyNightMat:skyMat;
  moon.color.setHex(0xb4c4f0,THREE.LinearSRGBColorSpace);moon.position.copy(MOON_DIR).multiplyScalar(60);
  setLight(moon,on?ENV[kind].moon:0);moon.visible=on;
}
function buildMaze(){
  maze.traverse(o=>{
    try{if(o.isInstancedMesh&&o.dispose)o.dispose();}catch(e){}
    try{if(o.geometry&&o.geometry!==boxGeo&&o.geometry!==lidGeo)o.geometry.dispose();}catch(e){}
    try{if(o.material&&o.userData.own){if(o.material.map)o.material.map.dispose();o.material.dispose();}}catch(e){}
  });
  scene.remove(maze);maze.clear();scene.add(maze);
  hall.visible=!ownWorld();if(AC)audioPlace();
  if(!isHeart())heartWorld?.hide();
  if(!isCity())cityWorld?.hide();
  if(isCity()){eclipseWorld?.hide();ossuaryWorld?.hide();buildCity();return;}
  if(isEclipse()){ossuaryWorld?.hide();buildEclipse();return;}
  eclipseWorld?.hide();
  if(isOssuary()){heartWorld?.hide();buildOssuary();return;}
  ossuaryWorld?.hide();
  if(isHeart()){buildHeart();return;}
  grid=genMaze();outdoorNow=!!FLOOR().outdoor;
  const manor=!outdoorNow&&FLOOR().id==='b1'?manorMats():null;
  if(hallFloor){hallFloor.material=manor?manor.floor:floorMat;hallCeil.material=manor?manor.ceil:ceilMat;}
  if(outdoorNow)maze.add(outdoorWalls());else{
  let count=0;for(let z=0;z<W;z++)for(let x=0;x<W;x++)if(grid[z][x]===1)count++;
  const walls=new THREE.InstancedMesh(new THREE.BoxGeometry(S,H,S),manor?manor.wall:wallMat,count);
  const m=new THREE.Matrix4();let i=0;
  for(let z=0;z<W;z++)for(let x=0;x<W;x++)if(grid[z][x]===1){m.makeTranslation(x*S+S/2,H/2,z*S+S/2);walls.setMatrixAt(i++,m);}
  walls.instanceMatrix.needsUpdate=true;walls.castShadow=walls.receiveShadow=true;maze.add(walls);
  if(manor)maze.add(HollowManor.portraits(THREE,{grid,cellSize:S,seed:worldSeed,count:qualityLevel==='low'?16:34}));
  }
  // The removed manor sconces drew from the seeded random stream here; the same draws keep seeded wards unchanged.
  for(let z=0;z<W;z++)for(let x=0;x<W;x++){if(!openCell(x,z)||Math.random()<.45)continue;
    const sides=(cellWall(x+1,z)?1:0)+(cellWall(x-1,z)?1:0)+(cellWall(x,z+1)?1:0)+(cellWall(x,z-1)?1:0);
    if(sides)Math.random();}
  // writings on the walls
  const used=new Set();let placed=0,tries=0;
  // S1's hedges take no writing.
  while(placed<(outdoorNow&&!FLOOR().boss?0:9)&&tries<600){tries++;
    const cx=1+Math.floor(Math.random()*(W-2)),cz=1+Math.floor(Math.random()*(W-2));
    if(!openCell(cx,cz)||used.has(cz*W+cx))continue;
    const inHall=cx<=5&&cz<=3;if(inHall&&placed>0)continue;
    const sides=[];if(cellWall(cx+1,cz))sides.push('px');if(cellWall(cx-1,cz))sides.push('nx');if(cellWall(cx,cz+1))sides.push('pz');if(cellWall(cx,cz-1)&&!inHall)sides.push('nz');
    if(!sides.length)continue;used.add(cz*W+cx);
    const side=sides[Math.floor(Math.random()*sides.length)];
    const lines=FLOOR_MESSAGES[FLOOR().id]||MESSAGES;
    const t=new THREE.CanvasTexture(writingC(placed===0&&!floor?'YOU TOUCHED IT':lines[placed%lines.length]));t.colorSpace=THREE.SRGBColorSpace;
    const mat=new THREE.MeshStandardMaterial({map:t,transparent:true,depthWrite:false,roughness:0.6,polygonOffset:true,polygonOffsetFactor:-2});
    const pl=new THREE.Mesh(new THREE.PlaneGeometry(2.2,1.1),mat);pl.userData.own=true;
    const [wx,wz]=center(cx,cz),y=rnd(1.3,1.9);
    if(side==='px'){pl.position.set((cx+1)*S-0.01,y,wz);pl.rotation.y=-Math.PI/2;}
    if(side==='nx'){pl.position.set(cx*S+0.01,y,wz);pl.rotation.y=Math.PI/2;}
    if(side==='pz'){pl.position.set(wx,y,(cz+1)*S-0.01);pl.rotation.y=Math.PI;}
    if(side==='nz'){pl.position.set(wx,y,cz*S+0.01);}
    maze.add(pl);placed++;
  }
  // ammo boxes, mostly in dead ends
  ammoBoxes=[];
  const ends=[],any=[];
  for(let z=0;z<W;z++)for(let x=0;x<W;x++){if(!openCell(x,z)||(x<=6&&z<=4)||x===W-1)continue;
    let nb=0;for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(openCell(x+dx,z+dz))nb++;
    if(specialRooms.some(r=>RULES.insideRoom(r,x*S+S/2,z*S+S/2)))continue;
    (nb===1?ends:any).push([x,z]);}
  const shuf=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
  const picks=[];
  for(const c of shuf(ends).concat(shuf(any))){if(picks.every(o=>Math.abs(o[0]-c[0])+Math.abs(o[1]-c[1])>5))picks.push(c);if(picks.length===FLOOR().ammo)break;}
  if(STORE)picks.length=0;
  for(const [cx,cz] of picks){const [wx,wz]=center(cx,cz);const g=new THREE.Group();
    const b=new THREE.Mesh(boxGeo,boxMat);b.position.y=0.15;b.castShadow=true;b.receiveShadow=true;g.add(b);
    const lid=new THREE.Mesh(lidGeo,boxLabelMat);lid.position.set(0,0.152,0.1601);g.add(lid);
    g.position.set(wx+rnd(-0.5,0.5),0,wz+rnd(-0.5,0.5));g.rotation.y=rnd(0,6.28);maze.add(g);
    ammoBoxes.push({g,x:g.position.x,z:g.position.z,taken:false});}
  buildRooms();placeLaserPickups();
  maze.updateMatrix();maze.matrixAutoUpdate=false;
  maze.traverse(o=>{if(o.isMesh){o.updateMatrix();o.matrixAutoUpdate=false;}});
}

/* ---------- L1 · The Eclipse ---------- */
// The level itself is eclipse.js. Here: what it needs from the game, and the pieces the game keeps (guns, ammunition,
// laser charges, damage and armour, score, the map and the co-op wire).
let eclipseWorld=null;
function eclipseLevel(){
  return eclipseWorld||(eclipseWorld=unseeded(()=>HollowEclipse.create(openHooks({onKit:takeEclipseKit,hurt:eclipseHurt}))));
}
// What every open world's module gets from the game (public/plain, docs/REALMS.md), with what is its own.
function openHooks(own){
  const from=new THREE.Vector3();
  return Object.assign({
    get renderer(){return renderer;},   // (another one after a lost device)
    THREE,TSL:window.TSL,scene,camera,sky,lights:{hemi,sun:moon},lin,untone,physical,setLight,label:worldLabel,
    quality:()=>qualityLevel,tier,store:!!STORE,
    audio:()=>AC?{ac:AC,out:worldBus,noise:noiseBuf}:null,
    voice:(kind,cue,x,y,z,volume,species)=>sVoice(kind,cue,x,y,z,volume,species),
    local:()=>({x:P.pos.x,y:P.pos.y,z:P.pos.z,yaw:P.yaw}),
    banner:(title,options)=>hud.banner(title,options),
    msg:showMsg,
    shake:k=>{if(preferences.motion&&state==='play'&&k>0)camFX.addTrauma(Math.min(1,k)*.6);},
    flash:()=>{if(preferences.effects)fxFlash=Math.max(fxFlash,.9);},
    debris:(x,y,z)=>{if(atm)atm.debris(x,y,z,{dir:_atmNd.set(0,1,0),color:0x3a2a1c,sparks:0});},
    blood:(x,y,z,dir,amount)=>{if(atm)atm.blood(x,y,z,{dir:dir||from.set(0,1,0),amount});},
    lightBodies:c=>{if(SURV)SURV.light(c);if(vehicles)vehicles.light(c);},   // the level's light on partners and cars
    onKill:(e,head)=>{dopaKill(e,head,Math.hypot(e.pos.x-P.pos.x,e.pos.z-P.pos.z));},
    onBoss:(what,type)=>{if(what==='comes')bossComes();else bossFalls(type);}
  },own);
}
function buildEclipse(){
  const E=HollowEclipse,world=eclipseLevel(),land=window.HollowPlain,C=E.CENTRE;
  clearOpen();
  unseeded(()=>world.build(worldSeed));
  // This floor's guns stand on their cases in a ring round the light, to be taken while it is still day.
  if(!STORE)RULES.altarWeapons(FLOOR()).forEach((kind,i,list)=>{
    const index=weaponDefs.findIndex(w=>w.id===kind),a=(i+.5)/list.length*Math.PI*2,ring=Math.max(5.8,list.length*.62);
    if(index>=0)roomLoot.push(makeWeaponLoot(index,C.x+Math.sin(a)*ring,C.z+Math.cos(a)*ring,{id:'eclipse'}));
  });
  // Round the start: the cars and helicopters, the heavy guns on their cases and two grenade crates (vehicles.js). Out on
  // the plain a pickup stands at most of the landmarks, and there is fuel at two of them on the avenue (plain/landmarks.js).
  const ammo=[];
  for(let i=0;i<10;i++){const a=(i+.3)/10*Math.PI*2;ammo.push([C.x+Math.sin(a)*12.5,C.z+Math.cos(a)*12.5]);}
  for(const d of [28,48,70,96])ammo.push([C.x+(d%3-1),C.z+d]);
  for(const [dx,dz] of [[-30,0],[30,0],[0,-34],[-45,-43],[48,-43],[-45,47],[45,47]])ammo.push([C.x+dx,C.z+dz]);
  stockOpen({ammo,lasers:[[0,26],[-23,-2],[23,-2]].map(([dx,dz])=>[C.x+dx,C.z+dz]),
    ...(VEH?{vehicles:VEH.PARKED.concat(land.PADS.map((p,i)=>({id:11+i,kind:'pickup',x:p.x,z:p.z,yaw:p.yaw}))),armory:VEH.ARMORY,crates:VEH.CRATES,
      pumps:land.PUMPS,signs:[...VEH.PUMPS,...land.PUMPS.filter((q,i)=>i%2===0)]}:{})});
}
/* ---------- open worlds ---------- */
// The game's own floor for a level that is an open world (openLevel): no ward, no maze and no paths of its own.
// outdoor: whether it lies under the open sky (how steps sound, how far the Follower sees).
function clearOpen(outdoor=true){
  grid=Array.from({length:W},()=>new Array(W).fill(0));outdoorNow=outdoor;specialRooms=[];ammoBoxes=[];
  clearRooms();mazeNavigator=null;dynamicWorld.userData.gate=null;dynamicWorld.userData.exitSign=null;cachesTaken.clear();
}
// What lies about it when a run arrives, as the level laid it out: vehicles [{id,kind,x,z,yaw}], pumps [{x,z}] (signs: those
// with a sign over them), armory [{gun,x,z}], crates [{kinds,x,z}] of grenades, ammo and lasers [[x,z]] (set clear of
// anything solid). Call it once the world is built, from the same seed in the same order on every machine. With the score
// store open nothing lies about but the fuel pumps.
function stockOpen({vehicles:cars=[],pumps=[],signs=pumps,armory=[],crates=[],ammo=[],lasers:charges=[]}){
  if(STORE)cars=armory=crates=ammo=charges=[];
  const at=(x,z,r)=>{const p={x,z};resolve(p,r);return p;};
  ammo=DIFF.share(ammo,tier().ammo);charges=DIFF.share(charges,tier().lasers);
  if(vehicles)vehicles.spawn(cars);
  for(const a of armory){const index=weaponDefs.findIndex(w=>w.id===a.gun);if(index>=0)roomLoot.push(makeWeaponLoot(index,a.x,a.z,{id:'armory'}));}
  if(ORD)crates.forEach((c,i)=>roomLoot.push(makeGrenadeCrate(c,i)));
  if(VEH)VEH.fuelStops(pumps);
  for(const p of signs){const g=new THREE.Group(),label=worldLabel('FUEL','#f0c27a',1.9);label.scale.y=.42;label.position.y=2.6;g.position.set(p.x,0,p.z);g.add(label);dynamicWorld.add(g);}
  for(const [bx,bz] of ammo){const g=new THREE.Group(),{x,z}=at(bx,bz,.5);g.add(ammoCrate());
    g.position.set(x,0,z);g.rotation.y=rnd(0,6.28);maze.add(g);ammoBoxes.push({g,x,z,taken:false,back:0});}
  for(const l of laserPickups){laserGroup.remove(l.g);const label=l.g.userData.label;label.geometry.dispose();label.material.map.dispose();label.material.dispose();}
  laserPickups=charges.map(([lx,lz],i)=>{
    const {x,z}=at(lx,lz,.6),g=laserFX.pickup();g.position.set(x,0,z);
    const label=worldLabel('LASER BURST · WALK OVER','#ff9d8e',1.35);label.scale.y=.4;label.position.set(0,.75,0);label.visible=false;g.add(label);g.userData.label=label;
    laserGroup.add(g);return {id:i,g,x,z,taken:false,pending:false};});
  maze.updateMatrix();maze.matrixAutoUpdate=false;
  maze.traverse(o=>{if(o.isMesh){o.updateMatrix();o.matrixAutoUpdate=false;}});
}
// The kit at the heart of the graves: full health, then helmet and protective clothing as a second bar of 100 that
// takes every blow first. Once broken it is gone for the run; nothing refills it.
function takeEclipseKit(){
  const alive=state!=='dead'&&state!=='spect'&&state!=='coopEnd';if(!alive)return;
  damageT=0;grace=Math.max(grace,HollowEclipse.RITUAL+2);torchOn=TORCH;aiming=false;mouseDown=false;fireQueued=false;
  if(STORE)return;
  P.health=100;
  if(!P.armorUsed){P.armor=HollowEclipse.ARMOR;P.armorUsed=true;}
  weapons[weaponIndex]={mag,reserve};
  weaponDefs.forEach((w,i)=>{if(owned[i]){weapons[i].mag=w.capacity;weapons[i].reserve=Math.max(weapons[i].reserve,w.capacity*3);}});
  mag=weapons[weaponIndex].mag;reserve=weapons[weaponIndex].reserve;reloadT=0;
  playStinger('pickup','weapon');
}
// Every blow lands on the armour first.
function takeDamage(damage){
  if(downRec&&downRec.down){DWN.hit(downRec,damage);controls?.haptic('hurt');return;}
  if(NET.rvPeer&&DWN)NET.rvT=DWN.reviveStep(NET.rvT,0,damage);
  const [armor,through,broke]=window.HollowEclipse?HollowEclipse.absorb(P.armor,damage):[0,damage,false];
  P.armor=armor;P.health=Math.max(0,P.health-through);controls?.haptic('hurt');dramaHurt();
  if(broke){
    sMetal(0,170,.34);sMetal(.07,96,.28);camFX.addTrauma(.6);
    hud.banner('ARMOUR BROKEN',{tone:'danger',kicker:STORE?'The store has more':'It will not come back',duration:2.8});
    const el=$('armorBreak');if(el){el.classList.remove('go');void el.offsetWidth;el.classList.add('go');}
  }
}
function eclipseHurt(m,damage){
  if(!localInDanger()||damageT>0||grace>0||cinematic())return;
  damage*=blowNow();
  // Inside a car or a helicopter the blows land on the hull first.
  if(hullBlow(damage))return;
  takeDamage(damage);damageT=tier().breath;
  if(P.health>0)hurtHit(m);
  else{const dx=m.pos.x-P.pos.x,dz=m.pos.z-P.pos.z,dist=Math.max(.01,Math.hypot(dx,dz));camFX.punch((dx*Math.cos(P.yaw)-dz*Math.sin(P.yaw))/dist,.5);camFX.addTrauma(.45);}
  sThud(P.pos.x,1,P.pos.z,.16,90);dopaHurt(m);
  // The new dead have no skeleton for the other kills' grips: each takes the survivor face to face.
  if(P.health<=0){killKind='shrieker';caught(m);killKind=null;return;}
  playerAudio?.hurt(damage);
}
function eclipseStep(dt){
  const world=eclipseLevel(),mine=localInDanger();
  // One survivor's E arms everyone. Whoever could not take it at that moment (down, spectating, a missed message) gets
  // the helmet as soon as they are standing; a broken one (armorUsed) still does not come back.
  if(mine&&!STORE&&world.phase!=='day'&&!P.armorUsed){P.armor=HollowEclipse.ARMOR;P.armorUsed=true;torchOn=TORCH;showMsg('+100',2);}
  const targets=[];
  // Inside a smoke cloud the dead lose the survivor.
  if(mine&&!P.hidden&&!(ordnance&&ordnance.smokeAt(P.pos.x,P.pos.z)))targets.push({x:P.pos.x,y:P.pos.y,z:P.pos.z,yaw:P.yaw});
  if(NET.inGame)for(const R of REMOTES.values())if(liveRemote(R)&&R.seen)targets.push({x:R.pos.x,y:R.py||0,z:R.pos.z,yaw:R.yaw});
  world.update(dt,{viewer:camera.position,moving:!!(vehicles&&rolling()),targets,local:mine?{x:P.pos.x,y:P.pos.y,z:P.pos.z}:null,
    authoritative:!NET.inGame||NET.role==='host',players:NET.inGame?1+partners().length:1,pace:bloodPace*tier().speed,tier:tier()});
  const s=world.status(P.pos);nearestD=s.nearest;dramaEclipse(s);
  const target=s.alive?Math.max(0,1-s.nearest/18):0;danger+=(target-danger)*Math.min(1,dt*2);
  // Ammunition taken during the fight is dropped again a while later, so no one runs dry.
  if(s.phase==='night'&&(!NET.inGame||NET.role==='host'))for(let i=0;i<ammoBoxes.length;i++){const b=ammoBoxes[i];
    if(!b.taken)continue;b.back=(b.back||0)+dt;if(tier().refill&&b.back>tier().refill&&!NET.inGame){b.back=0;b.taken=false;b.g.visible=true;}}
}
function takeKit(){
  const world=eclipseLevel();
  if(!world.loaded){showMsg('…',2);world.load();return;}
  if(NET.inGame&&NET.role==='guest'){askHost('kit');return;}
  world.activate();
}
// Sideways limits of a survivor's position on this floor (what a partner's snapshot may say).
const spanX=()=>{const o=openLevel();return o?[o.open.MIN.x,o.open.MAX.x]:[-110,W*S+60];},spanZ=()=>{const o=openLevel();return o?[o.open.MIN.z,o.open.MAX.z]:[-70,W*S+70];};
// A vehicle turning its wheels near enough for its shadow to be seen moving.
function rolling(){for(const v of vehicles.list())if((Math.abs(v.speed)>.05||v.y>.05||v.fall>0||v.landed>0)&&Math.hypot(v.x-P.pos.x,v.z-P.pos.z)<70)return true;return false;}
// Caches lie about every open world, on the plain one for every four or five blocks (128 m squares) with a glint over
// each (plain/life.js): ammunition, medicine or a laser charge. Walk over one. Each survivor finds their own; once taken
// they stay taken. What the level laid out by hand is drawn only from near.
const cachesTaken=new Set();let cacheT=0,shownLoot=false;
// Those far off are hidden, so the engine would meet the first box, charge or gun in the middle of a walk: while a level is
// made ready behind its curtain one of each stands in the picture, wherever it lies.
function showLoot(){
  const seen=new Set(),was=[];
  for(const [kind,g] of [...ammoBoxes.slice(0,1).map(b=>['box',b.g]),...laserPickups.slice(0,1).map(l=>['charge',l.g]),...roomLoot.map(l=>[l.type+(l.weapon??l.kind??l.id),l.g]),...(vehicles?vehicles.spares().map(v=>['ride'+v.kind,v.g]):[])]){
    if(!g||seen.has(kind))continue;seen.add(kind);g.traverse(o=>{was.push([o,o.visible,o.frustumCulled]);o.visible=true;o.frustumCulled=false;});}
  shownLoot=true;return ()=>{shownLoot=false;for(const [o,visible,culled] of was){o.visible=visible;o.frustumCulled=culled;}cacheT=0;};
}
function looseSupplies(dt){
  cacheT-=dt;if(cacheT>0||shownLoot)return;cacheT=.15;
  const world=openLevel();if(!world||!world.world)return;
  // Small things on the ground are not drawn from afar.
  const near=(g,o)=>{const on=!o.taken&&(o.x-camera.position.x)**2+(o.z-camera.position.z)**2<4900;if(g.visible!==on)g.visible=on;};
  for(const b of ammoBoxes)near(b.g,b);for(const l of roomLoot)near(l.g,l);for(const l of laserPickups)near(l.g,l);
  if(STORE||state!=='play'||P.pos.y>1.2||ride&&Math.abs(vehicles.get(ride.id)?.speed||0)>6)return;
  for(const c of world.world.spots('loot',P.pos.x,P.pos.z,4)){
    if((c.x-P.pos.x)**2+(c.z-P.pos.z)**2>(ride?9:2.9))continue;const key=c.x.toFixed(1)+','+c.z.toFixed(1);if(cachesTaken.has(key))continue;
    if(c.kind==='cells'&&lasers>=LZ.max){if(laserFullT<=0){laserFullT=4;showMsg(`×${LZ.max}`,1.5);}continue;}
    if(c.kind==='med'&&P.health>=100)continue;
    cachesTaken.add(key);world.life?.collected?.(c.x,c.z);
    const type=c.kind==='med'?'medical':c.kind==='cells'?'laser':'ammo';rewardLoot(type);sPickup(type==='ammo'?undefined:type);
    if(type==='ammo'&&ORD){const k=GKINDS[Math.floor(Math.random()*GKINDS.length)];grenades[k]=Math.min(ORD.GRENADES[k].max,(grenades[k]||0)+1);}
  }
}
// The map of an open world: its roads, walls, places and border (plain/chart.js), what lies about, who is about, and the
// level's own marks (mapMarks). North is up. mapNear, mapWide: metres from the middle to its edge, small and opened wide.
const MAP_NEAR=120,MAP_WIDE=1150;
let openChart=null;
function drawOpenMap(){
  const level=openLevel(),land=level.world,c=mapCtx;if(!land)return;
  const range=mapExpanded?level.mapWide||MAP_WIDE:level.mapNear||MAP_NEAR,k=75/range,at=(x,z)=>[75+(x-P.pos.x)*k,75+(z-P.pos.z)*k];
  const dot=(x,z,r,color)=>{const [px,pz]=at(x,z);c.fillStyle=color;c.beginPath();c.arc(px,pz,r,0,7);c.fill();},inside=(x,z)=>Math.abs(x-P.pos.x)<range*1.05&&Math.abs(z-P.pos.z)<range*1.05;
  if(!openChart||openChart.land!==land)openChart={land,chart:level.open.chart(land)};
  c.clearRect(0,0,150,150);c.fillStyle='rgba(20,16,12,.55)';c.fillRect(0,0,150,150);
  c.lineCap='butt';openChart.chart.draw(c,{x:P.pos.x,z:P.pos.z,range,size:150,wide:mapExpanded});
  // The goal stays on the rim while it is out of range.
  const mark=(x,z,color,r)=>{let [px,pz]=at(x,z);const dx=px-75,dz=pz-75,d=Math.hypot(dx,dz);if(d>68){px=75+dx/d*68;pz=75+dz/d*68;}c.fillStyle=color;c.beginPath();c.moveTo(px,pz-r);c.lineTo(px+r,pz);c.lineTo(px,pz+r);c.lineTo(px-r,pz);c.fill();};
  if(!mapExpanded){
    for(const b of ammoBoxes)if(!b.taken&&inside(b.x,b.z)){const [px,pz]=at(b.x,b.z);c.fillStyle='#d8c35a';c.fillRect(px-1.5,pz-1.5,3,3);}
    for(const s of healthShown)dot(s.x,s.z,1.4,'#4be08c');
    for(const l of laserPickups)if(!l.taken&&inside(l.x,l.z)){const [px,pz]=at(l.x,l.z);laserGlyph(c,px,pz);}
    for(const l of roomLoot)if(!l.taken&&l.type==='weapon'&&inside(l.x,l.z))dot(l.x,l.z,2,'#e7d9a2');
    if(level.life)for(const l of level.life.loot||[])if(inside(l.x,l.z))dot(l.x,l.z,1.8,'#fff0b0');
  }
  if(drives())for(const v of vehicles.list())if(!v.wreck&&inside(v.x,v.z)&&!(ride&&ride.id===v.id)){const [px,pz]=at(v.x,v.z);c.save();c.translate(px,pz);c.rotate(-v.yaw);c.fillStyle='#c9b28a';c.fillRect(-1.4,-2.4,2.8,4.8);c.restore();}
  level.mapMarks?.({ctx:c,mark,dot,inside,at,k,range,wide:mapExpanded});
  const a=Math.atan2(-Math.cos(P.yaw),-Math.sin(P.yaw));
  c.fillStyle='rgba(224,64,46,.55)';c.beginPath();c.moveTo(75,75);c.arc(75,75,13,a-.45,a+.45);c.closePath();c.fill();
  c.fillStyle='#fff';c.beginPath();c.arc(75,75,3.2,0,7);c.fill();
  if(NET.inGame)for(const R of REMOTES.values())if(liveRemote(R))mark(R.pos.x,R.pos.z,R.dn?(t%1<.5?'#ff3a22':'#7a1a10'):'#7fb2ff',R.dn?5:4);
}
function eclipseHUD(){
  const s=eclipseWorld.status(P.pos),north=P.pos.z>HollowEclipse.GATE.z?'north':'south';
  put($('objectivePips'),'hidden',true);
  put($('locationText'),'text',String(s.phase==='day'||s.settled?(s.place||'The Eclipse').toUpperCase():s.phase==='dawn'?'THE LIGHT COMES BACK':'THE ECLIPSE'));
  put($('objectiveText'),'text',String(s.phase==='day'?`${Math.round(s.toKit)} m`:s.phase==='ritual'?'':
    s.phase==='dawn'?(s.gateOpen?`${s.horde?s.horde+'s · ':''}${Math.round(s.toGate)} m ${north}`:''):
    s.boss?'':s.wave===3?'3 / 3':`${s.wave} / 3 · ${s.left}s`));
  put($('escapeStatus'),'text',String(!s.loaded?'…':''));
  const bar=$('bossBar'),show=!!s.boss;if(bar.hidden===show)bar.hidden=!show;
  const name=bar.querySelector('.boss-name'),title=show?'The Congregation':'The Gravekeeper';if(name.textContent!==title)name.textContent=title;
  if(show){$('bossFill').style.width=(s.boss.hp/s.boss.max*100).toFixed(1)+'%';bar.classList.remove('enraged');}
}
// Co-op: the host sends the level's creatures ten times a second; guests send back the damage they have done.
let eclipseSentAt=0;
function eclipseNet(){
  if(!NET.g||!NET.inGame||NET.over||!isEclipse())return;
  const now=performance.now();if(now-eclipseSentAt<100)return;eclipseSentAt=now;
  if(NET.role==='host')NET.g.emit('e',[NET.gen,eclipseWorld.frame(),Math.round(now)]);
  else{const list=eclipseWorld.report();if(list)NET.g.emit('h',[NET.gen,list]);}
}
const eclipseFrom=(d,peer)=>Array.isArray(d)&&d[0]===NET.gen&&NET.inGame&&isEclipse()?REMOTES.get(peer):null;
// A frame may come twice (straight from the host and through the server while the direct link is shaky): only one newer
// by the host's clock is applied.
const levelFrameTs=(r,key,d)=>{const ts=Number(d[2]);if(!Number.isFinite(ts))return NaN;if(ts<=(r[key]||0))return null;r[key]=ts;return ts/1000;};
function onEclipseFrame(d,peer){const r=eclipseFrom(d,peer);if(!r||r.role!=='host'||NET.role!=='guest')return;const ts=levelFrameTs(r,'eTs',d);if(ts!==null)eclipseWorld.apply(d[1],ts);}
function onEclipseHits(d,peer){const r=eclipseFrom(d,peer);if(r&&NET.role==='host')eclipseWorld.applyHits(peer,d[1]);}

/* ---------- weather ---------- */
// Each level takes the weather its own way (weather.mjs PROFILES): open sky gets rain, cloud and bolts; B1 hears the storm
// on its roof and windows; the Heart only the thunder, deep under the hill.
function weatherArrive(){
  if(!weather)return;
  if(!ENV_MODS.includes(weather.modifier))ENV_MODS.push(weather.modifier);   // after Blood Moon's: a strike flashes white over it
  weather.setLevel(FLOOR().id,worldSeed,{dry:[],ground:0,profile:openLevel()?.weather});if(openLevel()?.weather?.still)weather.freeze(true);_wxRoof=0;
  weatherSentAt=0;
}
function updateWeather(dt){
  if(!weather)return;
  if(AC&&master)weather.setAudio({ac:AC,out:master,noise:noiseBuf});
  const live=state==='play'||state==='caught'||state==='spect'||state==='dead'&&NET.inGame;
  const I=_wxIn;I.anchor.x=P.pos.x;I.anchor.z=P.pos.z;I.authoritative=!NET.inGame||NET.role==='host';
  I.shelter=undefined;I.cover=1;I.wind.x=I.wind.z=0;
  // Among houses: no rain falls through the roofs nearby, and it is heard through the one overhead.
  const roofed=openLevel()?.world;
  if(roofed?.roofs){
    if((_wxRoof-=dt)<=0){_wxRoof=.25;weather.setDry(_wxDry,roofed.roofs(P.pos.x,P.pos.z,30,_wxDry));_wxUnder=roofed.under(P.pos.x,P.pos.z);}
    if(_wxUnder>0)I.shelter=Math.max(.85,weather.shelter);
  }
  _wxTorch.on=spot.userData.level>0;camera.getWorldPosition(_wxTorch.position);camera.getWorldDirection(_wxTorch.direction);
  I.ambient=Math.min(.45,.03+hemi.userData.level*.5);I.quiet=!live;
  weather.update(live?dt:0,I);
}
// A strike close enough to feel: the camera takes a jolt; one that lights a creature in the fog brings a sting.
function weatherStrike(s){
  if(state!=='play')return;
  if(s.dist<120&&preferences.motion)camFX.addTrauma(.12*(1-s.dist/120));
  if(nearestD>6&&nearestD<38&&s.dist<450&&stingerCD<=0&&Math.random()<.6){if(playStinger('scare','lightning'))stingerCD=6;}
}
function weatherNet(){
  if(!weather||!NET.g||!NET.inGame||NET.over||NET.role!=='host')return;
  const now=performance.now(),st=weather.director.lastStrike,fresh=st&&st.id!==weatherNet.id;
  if(!fresh&&now-weatherSentAt<1000)return;weatherSentAt=now;if(st)weatherNet.id=st.id;
  NET.g.emit('wx',[NET.gen,weather.frame()]);
}
function onWeatherFrame(d,peer){
  if(!weather||!Array.isArray(d)||d[0]!==NET.gen||!NET.inGame||NET.role!=='guest')return;
  const r=REMOTES.get(peer);if(!r||r.role!=='host')return;
  weather.apply(d[1]);
}

/* ---------- L3 · Blood Eclipse ---------- */
// The level itself is bloodeclipse.js (the story, its creatures) and public/helion (the white city and ten kilometres of dry
// sea round it, as an open world: docs/REALMS.md, docs/HELION.md). Here: what it needs from the game, and the pieces the
// game keeps (guns, ammunition, lasers, damage, score, co-op).
// worldArrive, for the levels that are built as they were left (this one and the town): 'start' (from the floor before it) or
// 'back' (back from the floor after it, just inside its opened way on).
let ossuaryWorld=null,worldArrive='start';
function ossuaryLevel(){
  return ossuaryWorld||(ossuaryWorld=unseeded(()=>HollowOssuary.create(openHooks({...dreadHooks(),hurt:ossuaryHurt}))));
}
function buildOssuary(){
  const world=ossuaryLevel(),L=HollowOssuary;
  clearOpen();
  // A guest's creatures arrive with the host's first frame.
  world.guest(NET.inGame&&NET.role==='guest');
  unseeded(()=>world.build(worldSeed,worldArrive));
  stockOpen({ammo:L.SUPPLIES.ammo,lasers:L.SUPPLIES.lasers,vehicles:VEH?L.PADS.map((p,i)=>({id:41+i,kind:'pickup',x:p.x,z:p.z,yaw:p.yaw})):[]});
}
// The dead have no skeleton for the other kills' grips: each takes the survivor face to face. Inside a car a blow lands on
// the hull first.
function ossuaryHurt(m,damage){
  if(!localInDanger()||damageT>0||grace>0)return;
  damage*=blowNow();
  if(hullBlow(damage))return;
  takeDamage(damage);damageT=tier().breath;
  if(P.health>0)hurtHit(m);
  else{const dx=m.pos.x-P.pos.x,dz=m.pos.z-P.pos.z,dist=Math.max(.01,Math.hypot(dx,dz));camFX.punch((dx*Math.cos(P.yaw)-dz*Math.sin(P.yaw))/dist,.5);camFX.addTrauma(.45);}
  sThud(P.pos.x,1,P.pos.z,.16,90);dopaHurt(m);
  if(P.health<=0){killKind='shrieker';caught(m);killKind=null;return;}
  playerAudio?.hurt(damage);
}
function ossuaryStep(dt){
  const world=ossuaryLevel(),mine=localInDanger(),list=targets();
  // Each survivor's shot tally, so a gunshot anywhere is heard.
  // (targets() lists the survivor first, then the live partners in REMOTES order.)
  const remotes=NET.inGame&&NET.role==='host'?[...REMOTES.values()].filter(liveRemote):[];
  for(const o of list)if(o.local){o.id='me';o.shots=NET.shots;}else{const R=remotes.shift();if(R){o.id=R.peer;o.shots=R.sh||0;}}
  world.update(dt,{viewer:camera.position,targets:list,local:mine?{x:P.pos.x,y:P.pos.y,z:P.pos.z,yaw:P.yaw,torch:torchOn}:null,moving:!!(vehicles&&rolling()),
    authoritative:!NET.inGame||NET.role==='host',players:NET.inGame?1+partners().length:1,pace:bloodPace*tier().speed,tier:tier()});
  let near=99;for(const e of world.enemies()){const d=Math.hypot(e.pos.x-P.pos.x,e.pos.z-P.pos.z);if(d<near)near=d;}
  nearestD=near;danger+=(Math.max(0,1-near/16)-danger)*Math.min(1,dt*2);
}
// E at a mirror's crank, or at the altar with all three turned. A guest asks the host, who checks where they stand.
function takeRelic(i){
  if(NET.inGame&&NET.role==='guest'){askHost('mirror',i);return;}
  ossuaryWorld.take(i);
}
function startBoneGate(){
  if(NET.inGame&&NET.role==='guest'){askHost('altar');return;}
  ossuaryWorld.start();
}
function ossuaryHUD(){
  const s=ossuaryWorld.status(P.pos);
  put($('locationText'),'text',String(HollowOssuary.areaAt(P.pos.x,P.pos.z)));
  const pips=$('objectivePips').children;for(let i=0;i<pips.length;i++)pips[i].classList.toggle('on',i<s.relics);
  put($('objectivePips'),'hidden',!!(s.gate>0));if($('legendObj').textContent!=='mirror')$('legendObj').textContent='mirror';
  put($('objectiveText'),'text',String(s.gate===2?`${s.run} m north`:s.gate===1?`BURN ${Math.floor(s.burn*100)}%`:`${s.relics} / 3`));
  // The eclipse clock: how much of the sun the moon has covered.
  put($('escapeStatus'),'text',String(s.gate===2?'THE SUN IS FREE':s.stage===3?'TOTALITY':`ECLIPSE ${s.eclipse}%`));
  const bar=$('bossBar'),show=s.eclipsed!=='none'&&s.eclipsed!=='gone';if(bar.hidden===show)bar.hidden=!show;
  if(show){const name=bar.querySelector('.boss-name');if(name.textContent!=='The Eclipsed')name.textContent='The Eclipsed';
    $('bossFill').style.width=(Math.max(0,s.bossHp)*100).toFixed(1)+'%';bar.classList.toggle('enraged',s.eclipsed==='hunt'&&s.bossHp<.5);}
}
let ossuarySentAt=0;
function ossuaryNet(){
  if(!NET.g||!NET.inGame||NET.over||!isOssuary()||!ossuaryWorld)return;
  const now=performance.now();if(now-ossuarySentAt<100)return;ossuarySentAt=now;
  if(NET.role==='host')NET.g.emit('o',[NET.gen,ossuaryWorld.frame(),Math.round(now)]);
  else{const list=ossuaryWorld.report();if(list)NET.g.emit('oh',[NET.gen,list]);}
}
const ossuaryPeer=(d,peer)=>Array.isArray(d)&&d[0]===NET.gen&&NET.inGame&&isOssuary()&&ossuaryWorld?REMOTES.get(peer):null;
function onOssuaryFrame(d,peer){const r=ossuaryPeer(d,peer);if(!r||r.role!=='host'||NET.role!=='guest')return;const ts=levelFrameTs(r,'oTs',d);if(ts!==null)ossuaryWorld.apply(d[1],ts);}
function onOssuaryHits(d,peer){const r=ossuaryPeer(d,peer);if(r&&NET.role==='host')ossuaryWorld.applyHits(peer,d[1]);}
/* ---------- L4 · The Hollow Heart ---------- */
// The level itself is heart.js (the story, its creatures) and public/abyss (ten kilometres of country round the Heart, as an
// open world: docs/REALMS.md, docs/ABYSS.md). Here: what it needs from the game, and the pieces the game keeps (guns,
// ammunition, lasers, damage, score, co-op). It is the last level: its way on is the top of the last stair, out into the air.
// The creepier creatures' hooks for the levels that keep their own (Blood Eclipse, the Heart): whether disturbing motion is on, a line
// of the captions, the torch's own stutter (the stop of a heart), and whether the scare director may act on its own.
function dreadHooks(){return{
  creepy:()=>preferences.effects===true,
  caption:text=>{if(captionT<=0){captionText=text;captionT=4;}},
  glitch:()=>{if(torchOn&&torchGlitch<=0){torchGlitch=.5;sClick();}else if(!TORCH&&torchGlitch<=0&&blackoutScare())torchGlitch=.3;},
  torchOut:()=>torchGlitch>0,
  scareAuto:()=>scareAuto
};}
let heartWorld=null,heartCause='';
function heartLevel(){
  return heartWorld||(heartWorld=unseeded(()=>HollowHeart.create(openHooks({...dreadHooks(),hurt:heartHurt,harm:heartHarm}))));
}
function buildHeart(){
  const world=heartLevel(),L=HollowHeart;
  clearOpen(false);heartCause='';
  world.guest(NET.inGame&&NET.role==='guest');
  unseeded(()=>world.build(worldSeed));
  stockOpen({ammo:L.SUPPLIES.ammo.slice(0,FLOOR().ammo),lasers:L.SUPPLIES.lasers.slice(0,FLOOR().lasers),
    vehicles:VEH?L.PADS.map((p,i)=>({id:11+i,kind:'pickup',x:p.x,z:p.z,yaw:p.yaw})):[]});
}
// A creature's blow: as in the Ossuary, face to face when it is the last one.
function heartHurt(m,damage){
  if(!localInDanger()||damageT>0||grace>0)return;
  damage*=blowNow();
  if(hullBlow(damage))return;
  takeDamage(damage);damageT=tier().breath;
  if(P.health>0)hurtHit(m);
  else{const dx=m.pos.x-P.pos.x,dz=m.pos.z-P.pos.z,dist=Math.max(.01,Math.hypot(dx,dz));camFX.punch((dx*Math.cos(P.yaw)-dz*Math.sin(P.yaw))/dist,.5);camFX.addTrauma(.45);}
  sThud(P.pos.x,1,P.pos.z,.16,90);dopaHurt(m);
  if(P.health<=0){killKind=m.type==='drowned'?'crawler':m.type==='mother'?'warden':m.type==='ashen'?'shrieker':'stalker';caught(m);killKind=null;return;}
  playerAudio?.hurt(damage);
}
// The level's own dangers (fire from the vents, stone from the vault, the last of the collapse): no creature to take the
// survivor, so no kill camera; fire and stone hurt like a blow, the collapse ends it.
const HEART_DEATHS={fire:'The vents of the Belfry of Ash burned you where you stood.',rock:'A piece of the vault came down on you.',
  buried:'The vault came down on the Heart, and on you.'};
function heartHarm(damage,cause,x,z){
  if(!localInDanger()||state!=='play')return;
  const fatal=cause==='buried';
  damage*=blowNow();
  if(!fatal){if(damageT>0||grace>0||hullBlow(damage))return;takeDamage(damage);damageT=.8;camFX.addTrauma(.5);sThud(P.pos.x,1,P.pos.z,.2,70);
    const dx=x-P.pos.x,dz=z-P.pos.z,dist=Math.max(.01,Math.hypot(dx,dz));camFX.punch((dx*Math.cos(P.yaw)-dz*Math.sin(P.yaw))/dist,.4);
    if(P.health>0){playerAudio?.hurt(damage);return;}}
  P.health=0;heartCause=cause;heartDeath(cause);
}
function heartDeath(cause){
  mouseDown=false;stopAudio();
  if(NET.inGame){coopLocalDone('dead');return;}
  ownNote(true);state='dead';hideMonsters();heartWorld?.clearEnemies();setLight(spot,0);$('flash').style.opacity=0;gun.visible=false;
  const lasted=Math.round(elapsed*10)/10,m=Math.floor(lasted/60),s=Math.floor(lasted%60),own=runScore();
  $('deadText').textContent=`${HEART_DEATHS[cause]||HEART_DEATHS.buried} You lasted ${m}:${String(s).padStart(2,'0')} in the dark, down to ${FLOOR().code} · ${FLOOR().name}.`;
  $('retryDark').textContent=resumable(checkpoint)?`Retry ${FLOOR().code}`:'Retry';
  showScreen('dead');recordRun({mode:'solo',escaped:false,time:elapsed,kills:own.kills,score:own.points},'deadRank');try{document.exitPointerLock();}catch(e){}
}
// Up the last of the stair and out: the end of the run.
function heartWin(){
  state='win';
  const own=runScore();clearCampaign();
  $('winText').textContent=`The Hollow Heart has stopped. The hill has closed over it, and you came up the last stair into cold air in ${fmtTime(elapsed)}.`;
  $('winRank').textContent='';
  showScreen('win');recordRun({mode:'solo',escaped:true,time:elapsed,kills:own.kills,score:own.points},'winRank');try{document.exitPointerLock();}catch(e){}
  stopAudio();heartWorld?.stopSound();if(droneGain)fadeTo(droneGain,0,2);mouseDown=false;
}
function heartStep(dt){
  const world=heartLevel(),mine=localInDanger(),list=targets();
  const remotes=NET.inGame&&NET.role==='host'?[...REMOTES.values()].filter(liveRemote):[];
  for(const o of list)if(o.local){o.id='me';o.shots=NET.shots;}else{const R=remotes.shift();if(R){o.id=R.peer;o.shots=R.sh||0;}}
  world.update(dt,{viewer:camera.position,targets:list,local:mine?{x:P.pos.x,z:P.pos.z,yaw:P.yaw,torch:torchOn}:null,
    authoritative:!NET.inGame||NET.role==='host',players:NET.inGame?1+partners().length:1,pace:bloodPace*tier().speed,tier:tier()});
  let near=99;for(const e of world.enemies()){const d=Math.hypot(e.pos.x-P.pos.x,e.pos.z-P.pos.z);if(d<near)near=d;}
  nearestD=near;danger+=(Math.max(0,1-near/16)-danger)*Math.min(1,dt*2);
}
// E at a bell, a winch, the sluice or a chime. A guest asks the host, who checks where they stand.
const HEART_LOCKED={chains:'The bell hangs high on its chains. Wind the three winches to lower it.',water:'The bell lies under the lake. Open the sluice on the dam.'};
function heartUse(id){
  if(NET.inGame&&NET.role==='guest'){askHost('heart',id);return;}
  heartWorld.use(id);
}
function heartHUD(){
  const s=heartWorld.status(P.pos),pips=$('objectivePips').children;
  put($('locationText'),'text',String(s.place||'THE HOLLOW HEART'));
  for(let i=0;i<pips.length;i++)pips[i].classList.toggle('on',i<s.pips);
  put($('objectivePips'),'hidden',s.pips<0);
  const legend=s.stage==='ritual'?'altar':'bell';if($('legendObj').textContent!==legend)$('legendObj').textContent=legend;
  put($('objectiveText'),'text',String(s.line));put($('escapeStatus'),'text',String(s.loaded?'':'…'));
  const bar=$('bossBar'),show=s.mother!=='none';if(bar.hidden===show)bar.hidden=!show;
  if(show){const name=bar.querySelector('.boss-name');if(name.textContent!=='The Hollow Mother')name.textContent='The Hollow Mother';
    $('bossFill').style.width=(Math.max(0,s.motherHp)*100).toFixed(1)+'%';bar.classList.toggle('enraged',s.mother==='hunt');}
}
let heartSentAt=0;
function heartNet(){
  if(!NET.g||!NET.inGame||NET.over||!isHeart()||!heartWorld)return;
  const now=performance.now();if(now-heartSentAt<100)return;heartSentAt=now;
  if(NET.role==='host')NET.g.emit('hf',[NET.gen,heartWorld.frame(),Math.round(now)]);
  else{const list=heartWorld.report();if(list)NET.g.emit('hx',[NET.gen,list]);}
}
const heartPeer=(d,peer)=>Array.isArray(d)&&d[0]===NET.gen&&NET.inGame&&isHeart()&&heartWorld?REMOTES.get(peer):null;
function onHeartFrame(d,peer){const r=heartPeer(d,peer);if(!r||r.role!=='host'||NET.role!=='guest')return;const ts=levelFrameTs(r,'hTs',d);if(ts!==null)heartWorld.apply(d[1],ts);}
function onHeartHits(d,peer){const r=heartPeer(d,peer);if(r&&NET.role==='host')heartWorld.applyHits(peer,d[1]);}

/* ---------- L2 · Who is alive?, the night town ---------- */
// The level itself is city.js on the town of public/town: the houses, the tunnels, the fuses, the mast, the roll call, the
// Mimic and the creatures. Here: what it needs from the game (damage, the partner bodies the Mimic wears) and the pieces the
// game keeps (guns, cars, HUD, co-op).
let cityWorld=null;
const mimicRigs=new Set();
function cityLevel(){
  return cityWorld||(cityWorld=unseeded(()=>HollowCity.create(openHooks({...dreadHooks(),
    myId:()=>!NET.inGame||NET.role==='host'?'me':NET.myPeer,
    // The Mimic wears one of you: a partner's name, or alone, your own.
    names:()=>{const list=NET.inGame?partners().map(r=>r.nm).filter(Boolean):[];list.push(playerName||'Guest');return list;},
    mimicBody:name=>{
      const o=RIGS.find(r=>!r.owner)||makeRig();o.owner='mimic';mimicRigs.add(o);dressRig(o);setAvatarName(o,name||'Guest');setAvatarWeapon(o,0);
      return {rig:o,pose(q,dt){o.avatar.visible=!!q.visible;if(!q.visible)return;o.avatar.position.set(q.x,q.y||0,q.z);o.avatar.rotation.set(0,q.yaw,0);o.avatar.userData.animate({vx:q.vx,vz:q.vz,yaw:q.yaw,aim:false},dt);}};
    },
    releaseMimic:b=>{const o=b&&b.rig;if(!o)return;o.owner=null;o.avatar.visible=false;mimicRigs.delete(o);},
    hurt:cityHurt}))));
}
function buildCity(){
  const world=cityLevel();
  clearOpen();cityLid=null;
  world.guest(NET.inGame&&NET.role==='guest');
  unseeded(()=>world.build(worldSeed,worldArrive));
  // The cars in the drives, ammunition in some of the houses and tunnels, laser charges by the mast (its layout says where).
  const L=world.layout();
  stockOpen({...(VEH?{vehicles:L.cars}:{}),ammo:L.ammo.slice(0,FLOOR().ammo),lasers:L.lasers.slice(0,FLOOR().lasers)});
}
function cityHurt(m,damage){
  if(!localInDanger()||damageT>0||grace>0||!damage||cityLid||cinematic())return;
  damage*=blowNow();
  // In a car the blows land on the body of it first.
  if(hullBlow(damage))return;
  takeDamage(damage);damageT=tier().breath;
  if(P.health>0)hurtHit(m);
  else{const dx=m.pos.x-P.pos.x,dz=m.pos.z-P.pos.z,dist=Math.max(.01,Math.hypot(dx,dz));camFX.punch((dx*Math.cos(P.yaw)-dz*Math.sin(P.yaw))/dist,.5);camFX.addTrauma(.45);}
  sThud(P.pos.x,1,P.pos.z,.16,90);dopaHurt(m);
  if(P.health<=0){killKind=m.kind||'stalker';caught(m);killKind=null;return;}
  playerAudio?.hurt(damage);
}
function cityWin(){
  state='win';
  const own=runScore();clearCampaign();
  $('winText').textContent=`The helicopter lifted you out of the dead town in ${fmtTime(elapsed)}. From above you saw how it is folded, and that nothing in it was still alight.`;
  $('winRank').textContent='';
  showScreen('win');recordRun({mode:'solo',escaped:true,time:elapsed,kills:own.kills,score:own.points},'winRank');try{document.exitPointerLock();}catch(e){}
  stopAudio();if(droneGain)fadeTo(droneGain,0,2);mouseDown=false;
}
const _cityLocal={x:0,z:0,yaw:0,riding:false};
function cityStep(dt){
  const world=cityLevel(),mine=localInDanger(),list=targets(),host=!NET.inGame||NET.role==='host';
  const remotes=NET.inGame&&NET.role==='host'?[...REMOTES.values()].filter(liveRemote):[];
  // Inside a smoke cloud, and while the hatch closes over them, the dead lose the survivor.
  for(const o of list){if(o.local){o.id='me';o.shots=NET.shots;if(cityLid)o.hidden=true;}else{const R=remotes.shift();if(R){o.id=R.peer;o.shots=R.sh||0;}}
    if(!o.hidden&&ordnance&&ordnance.smokeAt(o.x,o.z))o.hidden=true;}
  const l=_cityLocal;l.x=P.pos.x;l.z=P.pos.z;l.yaw=P.yaw;l.riding=!!ride;
  world.update(dt,{viewer:camera.position,targets:list,local:mine?l:null,authoritative:host,players:NET.inGame?1+partners().length:1,pace:bloodPace*tier().speed,tier:tier()});
  if(cityLid)cityLidStep(dt);
  let near=99;const under=world.open.isUnder(P.pos.z);for(const e of world.bodies()){if(e.dead||e.type==='mimic'||world.open.isUnder(e.pos.z)!==under)continue;const d=Math.hypot(e.pos.x-P.pos.x,e.pos.z-P.pos.z);if(d<near)near=d;}
  nearestD=near;danger+=(Math.max(0,1-near/16)-danger)*Math.min(1,dt*2);
}
// E: a door, a fuse, the mast, or a hatch. Hatches move only you; the rest a guest asks the host for.
function cityUse(id){
  const kind=String(id).split(':')[0];
  if(kind==='down'||kind==='up'){
    if(cityLid)return;const to=cityWorld.use(id);if(!to)return;
    cityLid={to,k:0,ready:false,there:false,wait:0};to.ready.then(()=>{if(cityLid?.to===to)cityLid.ready=true;});sMetal(0,120,.3);return;}
  if(NET.inGame&&NET.role==='guest'){askHost('town',id);return;}
  cityWorld.use(id);
}
// Through a hatch: the lid falls to over the eyes, the tunnel (or the street) is there, and they open again.
let cityLid=null;
function cityLidStep(dt){
  const L=cityLid;L.wait+=dt;L.k=L.there?L.k-dt*4:Math.min(1,L.k+dt*5);
  if(!L.there&&L.k>=1&&(L.ready||L.wait>6)){
    L.there=true;P.pos.set(L.to.x,0,L.to.z);P.yaw=L.to.yaw||0;P.pitch=0;P.vel.set(0,0,0);resolve(P.pos,PR);grace=Math.max(grace,1);L.to.done();camFX.addTrauma(.2);sThud(P.pos.x,.4,P.pos.z,.3,L.to.down?70:110);}
  if(blackoutEl)blackoutEl.style.opacity=Math.max(0,L.k).toFixed(3);
  if(L.there&&L.k<=0)cityLid=null;
}
function cityHUD(){
  const s=cityWorld.status(),at=s.area,lit=at.lit;
  put($('locationText'),'text',at.under?'THE TUNNELS':at.house?lit?'A HOUSE · LIT':'A HOUSE · DARK':(at.name||'The streets').toUpperCase());
  put($('objectivePips'),'hidden',true);
  if($('legendObj').textContent!=='fuse')$('legendObj').textContent='fuse';
  // The night's errands, one at a time: what to do now, and how far along the night is.
  const o=s.objective,what=s.stage==='call'?`HOLD OUT · ${Math.max(0,Math.ceil(s.holdFor-s.hold))}s`:s.stage==='evac'&&!s.settled?`${o.text.toUpperCase()} · ${s.evacLeft}s`:s.stage==='gone'&&!s.away?'IT LEFT':o.text.toUpperCase();
  const line=$('objectiveText');if(line.style.textWrap!=='balance')line.style.textWrap='balance';   // (too long for one line, it breaks in the middle, not before its last word)
  put(line,'text',String(`${o.n}/${o.of} · ${what}${s.to>9?`\u00a0· ${s.to}\u00a0m`:''}`));
  put($('escapeStatus'),'text',String(s.roll>0?`WHO IS ALIVE? ${s.roll}s · ${lit?'YOU ARE IN THE LIGHT':'GET TO A LIT HOUSE'}`:s.marked.includes(NET.inGame&&NET.role==='guest'?NET.myPeer:'me')?'THEY KNOW WHERE YOU ARE':''));
  const bar=$('bossBar');if(!bar.hidden)bar.hidden=true;
}
let citySentAt=0;
function cityNet(){
  if(!NET.g||!NET.inGame||NET.over||!isCity()||!cityWorld)return;
  const now=performance.now();if(now-citySentAt<100)return;citySentAt=now;
  if(NET.role==='host')NET.g.emit('cf',[NET.gen,cityWorld.frame(),Math.round(now)]);
  else{const list=cityWorld.report();if(list)NET.g.emit('cx',[NET.gen,list]);}
}
const cityPeer=(d,peer)=>Array.isArray(d)&&d[0]===NET.gen&&NET.inGame&&isCity()&&cityWorld?REMOTES.get(peer):null;
function onCityFrame(d,peer){const r=cityPeer(d,peer);if(!r||r.role!=='host'||NET.role!=='guest')return;const ts=levelFrameTs(r,'cTs',d);if(ts!==null)cityWorld.apply(d[1],ts);}
function onCityHits(d,peer){const r=cityPeer(d,peer);if(r&&NET.role==='host')cityWorld.applyHits(peer,d[1]);}

/* ---------- rooms, supplies, powered exit and real lockable doors ---------- */
function worldLabel(text,color,width){
  const [c,x]=cv(512,128);x.fillStyle='#111b21';x.fillRect(0,0,512,128);
  x.strokeStyle=color||'#87b7ae';x.lineWidth=3;x.strokeRect(6,6,500,116);
  x.fillStyle=color||'#a4d6c9';x.font='bold 30px monospace';x.textAlign='center';x.textBaseline='middle';x.fillText(text,256,65,476);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width||2,.5),new THREE.MeshBasicMaterial({map:texture}));mesh.userData.own=true;return mesh;
}
// One painted panel and its relief/roughness maps per session; buildRooms disposes each door's own albedo texture.
let isolationDoorMaps=null;
function isolationDoorMaterial(){
  if(!isolationDoorMaps){
    const [surface,c]=cv(512,512);c.fillStyle='#496267';c.fillRect(0,0,512,512);
    for(let i=0;i<30;i++)blot(c,rnd(0,512),rnd(0,512),rnd(12,95),i%3?'rgba(10,18,18,.16)':'rgba(133,88,45,.2)');
    c.strokeStyle='#1a292d';c.lineWidth=5;c.strokeRect(18,18,476,476);c.lineWidth=2;c.strokeRect(32,32,448,448);
    c.fillStyle='#1a252b';c.fillRect(62,100,388,95);c.strokeStyle='#617277';c.lineWidth=3;
    for(let y=112;y<190;y+=15){c.beginPath();c.moveTo(75,y);c.lineTo(437,y);c.stroke();}
    for(const x of [27,485])for(const y of [28,120,390,484]){c.fillStyle='#9ca6a0';c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.fill();c.strokeStyle='#283330';c.lineWidth=1;c.beginPath();c.moveTo(x-3,y+1);c.lineTo(x+3,y-1);c.stroke();}
    c.save();c.beginPath();c.rect(36,450,440,28);c.clip();c.fillStyle='#242a29';c.fillRect(36,450,440,28);c.fillStyle='#b1a05c';for(let x=0;x<560;x+=52){c.beginPath();c.moveTo(x,445);c.lineTo(x+25,445);c.lineTo(x-9,485);c.lineTo(x-34,485);c.fill();}c.restore();
    noiseFill(c,512,512,12);
    const maps=HollowVisuals.deriveMaps(surface,{depth:2.6,roughness:(r,g,b,l)=>r>g*1.12&&r>b*1.35&&l<.4?.82:l>.5?.34:l<.15?.72:.52});
    isolationDoorMaps={surface,normal:tex(maps.normal,null,false),roughness:tex(maps.roughness,null,false)};
  }
  return new THREE.MeshStandardMaterial({map:tex(isolationDoorMaps.surface),normalMap:isolationDoorMaps.normal,roughnessMap:isolationDoorMaps.roughness,metalness:.2,roughness:1});
}
// Everything a floor's rooms held goes, and its counters start over.
function clearRooms(){
  const oldDecorations=[];dynamicWorld.traverse(o=>{if(o.userData.decoration)oldDecorations.push(o);});
  if(window.HollowVisuals)oldDecorations.forEach(o=>HollowVisuals.disposeGroup(o));
  dynamicWorld.traverse(o=>{if(o.userData.own){if(o.geometry)o.geometry.dispose();if(o.material){if(o.material.map)o.material.map.dispose();o.material.dispose();}}});
  if(vehicles)vehicles.clear();if(ride){ride=null;stopEngine();}
  dynamicWorld.clear();roomDoors=[];roomProps=[];roomLoot=[];roomLights.length=0;fuses=0;exitPowered=false;exitRelease=0;exitOpen=false;alarmT=0;decoys=STORE?0:3;decoyEvents=[];hideTime=0;bossFallen.clear();bossHealAt=healedAt=-99;bossWhole=false;bought=[];
    horror=HollowHorror.create(worldSeed);caseNotes=[];readNotes=new Set();captionText='';captionT=0;simulationTime=0;wakeBannerT=wakeStingT=-99;
}
function buildRooms(){
  clearRooms();
    const ward=outdoorNow?HollowVisuals.decorateGrounds(THREE,groundsOptions()):HollowVisuals.decorateWard(THREE,{grid,cellSize:S,height:H,rooms:specialRooms,seed:worldSeed});
    dynamicWorld.add(ward);roomLights.push(...ward.userData.practicals.map(p=>({...p,color:floorLamp(p.color)})));
    chaosWorldBuilt(ward);
    if(outdoorNow)buildGrounds(ward);
  const own=o=>{o.userData.own=true;return o;};
  for(const r of specialRooms){
    const cx=(r.x+r.w/2)*S,cz=(r.z+r.d/2)*S;
    const group=new THREE.Group();group.position.set(cx,0,cz);dynamicWorld.add(group);r.group=group;
    if(window.HollowVisuals){
      const decoration=r.look?HollowVisuals.decorateOutdoorRoom(THREE,{width:r.w*S,depth:r.d*S,look:r.look}):HollowVisuals.decorateRoom(THREE,{width:r.w*S,depth:r.d*S,type:r.type});decoration.userData.decoration=true;group.add(decoration);
      for(const p of decoration.userData.colliders||[])roomProps.push({...p,x:p.x+cx,z:p.z+cz,room:r.id});
      decoration.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false;});
    }
    const sign=worldLabel(r.name.toUpperCase(),r.shelter?'#8cdcc8':r.fuse?'#e7b878':'#a5bdca',2.9);
    sign.position.set(cx,2.7,r.z*S+(outdoorNow?.1:.025));dynamicWorld.add(sign);
    const strip=own(new THREE.Mesh(new THREE.BoxGeometry(2.4,.035,.12),new THREE.MeshBasicMaterial({color:lin(r.shelter?0x83d4c2:r.fuse?0xffc282:0xa6c4dd)})));
    strip.position.set(cx,H-.07,cz);group.add(strip);strip.position.x=0;strip.position.z=0;strip.visible=!outdoorNow;
    // Only the three nearest practical lights are active. Emissive fixtures stay visible.
    roomLights.push({x:cx,z:cz,color:floorLamp(r.shelter?0xbac3a7:r.fuse?0xcdb48b:0x9caeaa,r.shelter),shelter:!!r.shelter,box:{minX:r.x*S,maxX:(r.x+r.w)*S,minZ:r.z*S,maxZ:(r.z+r.d)*S}});
        const record=HollowHorror.RECORDS[r.id]||HollowHorror.FLOOR_RECORDS?.[r.id];
        if(record){
          const [paper,ink]=cv(512,512);ink.fillStyle='#b6ae95';ink.fillRect(0,0,512,512);
          ink.fillStyle='#393a31';ink.font='bold 24px monospace';ink.fillText('BLACKWATER / INTERNAL',28,52);
          ink.fillStyle='#723f30';ink.font='bold 18px monospace';ink.fillText(record.title,28,94,450);
          ink.fillStyle='#45443a';ink.font='19px monospace';let line='',y=150;
          for(const word of record.text.split(' ')){if(ink.measureText(line+word).width>445){ink.fillText(line,28,y);y+=29;line='';}line+=word+' ';}ink.fillText(line,28,y);
          ink.fillStyle='#6b6758';ink.fillRect(204,0,104,18);noiseFill(ink,512,512,9);
          const note=own(new THREE.Mesh(new THREE.PlaneGeometry(.62,.62),new THREE.MeshStandardMaterial({map:tex(paper),roughness:1})));
          const noteZ=r.z*S+(outdoorNow?.11:.055);note.position.set(cx,1.45,noteZ);dynamicWorld.add(note);
          caseNotes.push({id:r.id,x:cx,z:noteZ,...record});
        }
    if(r.shelter){
      const [dx,dz]=center(r.door.x,r.door.z),hinge=new THREE.Group();hinge.position.set(dx-S/2,0,dz);dynamicWorld.add(hinge);
      const panel=own(new THREE.Mesh(new THREE.BoxGeometry(S-.08,H-.15,.16),outdoorNow?new THREE.MeshStandardMaterial({color:lin(0x3a2b1e),roughness:.86}):isolationDoorMaterial()));
      panel.position.set(S/2,(H-.15)/2,0);panel.castShadow=panel.receiveShadow=true;hinge.add(panel);
      const sign=worldLabel(outdoorNow?'BOLT FROM INSIDE':'ISOLATION / MANUAL LOCK','#94d4bd',2.4);sign.position.set(S/2,2,.095);hinge.add(sign);
      const insideSign=worldLabel(outdoorNow?'DRAW THE BOLT':'MANUAL OVERRIDE','#94d4bd',1.3);insideSign.position.set(S/2,1.45,-.095);insideSign.rotation.y=Math.PI;hinge.add(insideSign);
      const handle=own(new THREE.Mesh(new THREE.BoxGeometry(.4,.075,.16),new THREE.MeshStandardMaterial({color:lin(0xb5b7a3),metalness:.8,roughness:.25})));
      handle.position.set(S-.5,1.1,.16);hinge.add(handle);
      const insideHandle=new THREE.Mesh(handle.geometry,handle.material);insideHandle.position.set(S-.5,1.1,-.16);hinge.add(insideHandle);
      roomDoors.push({id:r.id,room:r,hinge,open:true,locked:false,health:100,angle:-Math.PI/2,box:{x:dx,z:dz,w:S,d:.25,h:H},revision:0});hinge.rotation.y=-Math.PI/2;
      if(!STORE)roomLoot.push(makeLoot('medical',cx-1,cz-1.2,r));
    }
    if(r.fuse)roomLoot.push(makeLoot('fuse',cx,cz,r));
    if(!STORE&&r.type==='infirmary')roomLoot.push(makeLoot('medical',cx,cz,r));
    if(!STORE&&(r.type==='armory'||r.type==='lounge'))roomLoot.push(makeLoot('supplies',cx,cz,r));
    group.updateMatrix();group.matrixAutoUpdate=false;
  }
  // A nearby refuge is deliberately introduced with signage rather than a surprise mechanic.
  const guide=worldLabel(TEXT().guide,'#b8bea3',3.3);guide.position.set(7.5,2.3,3.06);dynamicWorld.add(guide);
  const exitSign=worldLabel(TEXT().sign,'#e7b878',2.3);exitSign.position.set((W-1)*S-.04,1.9,(W-2)*S+S/2);exitSign.rotation.y=-Math.PI/2;dynamicWorld.add(exitSign);
  const gate=outdoorNow?ironGate():own(new THREE.Mesh(new THREE.BoxGeometry(.14,H,S),isolationDoorMaterial()));
  gate.position.set((W-1)*S-.02,H/2,(W-2)*S+S/2);gate.castShadow=true;dynamicWorld.add(gate);dynamicWorld.userData.gate=gate;dynamicWorld.userData.exitSign=exitSign;
  mazeNavigator=HollowNavigation.create({grid,cellSize:S,props:roomProps,circles:obstacles,doors:()=>roomDoors.map(d=>({...d.box,open:d.open}))});
  if(outdoorNow)settleGrounds();
  placeWeapons();
  if(atm)addAtmosphereFixtures();
}
// The options decorateGrounds gets (tests/helpers/visuals-fixture.js mirrors them): the lobby pedestal and the fallen
// chandelier as landmarks, the gate approach and, on the boss floor, its graves kept clear.
function groundsOptions(){
  const f=FLOOR(),avoid=[{x:(W-2+.5)*S,z:(W-2+.5)*S,r:4}];
  if(f.boss)avoid.push({x:(f.boss.grave[0]+.5)*S,z:(f.boss.grave[1]+.5)*S,r:2.6},...f.boss.summons.map(([x,z])=>({x:(x+.5)*S,z:(z+.5)*S,r:2})));
  return {grid,cellSize:S,height:H,rooms:specialRooms,seed:worldSeed,kind:f.boss?'graveyard':'garden',avoid,
    centre:f.fountain?[(f.fountain[0]+.5)*S,(f.fountain[1]+.5)*S]:null,boss:f.boss||null,gate:[W-1,W-2],landmarks:{ped:{x:PED.x,z:PED.z},chan:{x:CHAN.x,z:CHAN.z}}};
}
// The grounds' furniture blocks like a room's; the tree line beyond the walls is scenery.
function buildGrounds(ward){
  for(const c of ward.userData.colliders)roomProps.push({...c,room:'grounds'});
  bossBell=ward.userData.bell||null;bellSwing=0;
  dynamicWorld.add(HollowVisuals.decorateHorizon(THREE,{kind:FLOOR().boss?'graveyard':'garden',seed:worldSeed,size:W*S}));
  // The ruined city round the grounds and the house beyond the gate.
  if(window.HollowManor)dynamicWorld.add(HollowManor.skyline(THREE,{size:W*S,seed:worldSeed,gate:[W*S,(W-2)*S+S/2]}));
}
// The nearest spot to (x, z) within `reach` m where a body of radius r stands clear of walls and furniture, or null.
function clearSpotNear(x,z,r,reach,avoid=[]){
  let best=null,bd=Infinity;
  for(let i=-reach;i<=reach+1e-6;i+=.25)for(let j=-reach;j<=reach+1e-6;j+=.25){const px=x+i,pz=z+j,d=Math.hypot(i,j);
    if(d<bd&&d<=reach&&!wallAt(px,pz)&&movementClear(px,pz,px,pz,r)&&avoid.every(o=>Math.hypot(o.x-px,o.z-pz)>1.6)){best={x:px,z:pz};bd=d;}}
  return best;
}
// Once the grounds stand: an ammunition box that landed in their furniture moves to a clear spot nearby, and the boss
// floor lays out supplies and dressings around the edges of its arena.
function settleGrounds(){
  for(const b of ammoBoxes){if(movementClear(b.x,b.z,b.x,b.z,.45))continue;const p=clearSpotNear(b.x,b.z,.45,1.5);if(p){b.x=p.x;b.z=p.z;b.g.position.x=p.x;b.g.position.z=p.z;}}
  const f=FLOOR().boss;if(!f||STORE)return;
  const [x0,z0,x1,z1]=f.arena,mx=(x0+x1)>>1,mz=(z0+z1)>>1;
  for(const [cx,cz,type,id] of [[mx,z0,'supplies','n'],[x0,mz,'medical','w'],[mx,z1,'supplies','s'],[x1,mz-2,'medical','e']]){
    const p=clearSpotNear((cx+.5)*S,(cz+.5)*S,.5,2.5,roomLoot);
    if(p)roomLoot.push(makeLoot(type,p.x,p.z,{id:'arena-'+id,name:'The gate plot'}));
  }
}
// The gate out of a floor above ground: wrought-iron bars (one instanced mesh) that lift away like the shutter below.
function ironGate(){
  const group=new THREE.Group(),bars=17,mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:lin(0x1c1e1f),metalness:.8,roughness:.45}),bars+3),m=new THREE.Matrix4();
  mesh.userData.own=true;mesh.castShadow=true;
  for(let i=0;i<bars;i++){m.makeScale(.045,H+.3,.045).setPosition(0,.15,-S/2+.1+i*(S-.2)/(bars-1));mesh.setMatrixAt(i,m);}
  [-H/2+.3,H/2-.3,0].forEach((y,k)=>{m.makeScale(.08,.08,S-.06).setPosition(0,y,0);mesh.setMatrixAt(bars+k,m);});
  mesh.instanceMatrix.needsUpdate=true;group.add(mesh);return group;
}
// Beacon mount beside open cell (cx,cz): on the first wall found (W, E, N, S), 0.2 m off it.
function beaconMount(cx,cz){for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]])if(grid[cz+dz]?.[cx+dx]===1)return{x:cx*S+S/2+dx*(S/2-.2),z:cz*S+S/2+dz*(S/2-.2)};return{x:cx*S+S/2,z:cz*S+S/2};}
// xz box of the straight open run through (cx,cz), at most 2 cells each way: beacon blades stop at the walls.
function runBox(cx,cz){const open=(x,z)=>grid[z]?.[x]===0;let a=0,b=0;
  if(open(cx-1,cz)||open(cx+1,cz)){while(a<2&&open(cx-a-1,cz))a++;while(b<2&&open(cx+b+1,cz))b++;return{minX:(cx-a)*S,maxX:(cx+b+1)*S,minZ:cz*S,maxZ:(cz+1)*S};}
  while(a<2&&open(cx,cz-a-1))a++;while(b<2&&open(cx,cz+b+1))b++;return{minX:cx*S,maxX:(cx+1)*S,minZ:(cz-a)*S,maxZ:(cz+b+1)*S};}
// One light cone per fixture (all at 0; the lit ones follow their PointLight every frame) and the beacons.
function addAtmosphereFixtures(){
  atm.clear({fixtures:true});
  for(const l of roomLights){const ward=!l.box;
    l.cone=atm.addLightCone({x:l.x,z:l.z,y:ward?H-.23:H-.09,radius:ward?1.35:1.4,color:l.color,intensity:0,
      bounds:ward?{minX:l.x-S/2,maxX:l.x+S/2,minZ:l.z-S/2,maxZ:l.z+S/2}:l.box});}
  const cells=[[W-2,W-2],...specialRooms.filter(r=>r.fuse).map(r=>[r.door.x,r.door.z])];
  atmBeacons=cells.map(([cx,cz],i)=>{const p=beaconMount(cx,cz),box=runBox(cx,cz);if(i===0)box.maxX=Math.min(box.maxX,(W-1)*S);
    return atm.addBeacon({x:p.x,y:2.6,z:p.z,bounds:box});});
  atm.prewarm();
}
// Closed isolation doors and the exit gate are metal (blocksRay's boxes plus 10 cm: a hit can sit just in front).
function metalAt(x,z){
  if(!exitOpen&&Math.abs(x-((W-1)*S-.02))<.22&&Math.abs(z-((W-2)*S+S/2))<S/2)return true;
  for(const d of roomDoors)if(!d.open&&Math.abs(x-d.box.x)<d.box.w/2+.1&&Math.abs(z-d.box.z)<d.box.d/2+.1)return true;
  return false;
}
const LOOT_SHAPE={b1:[.24,.55,.26,.3,.15],hollow:[.54,.09,.13,.06,.45],garden:[.54,.09,.13,.06,.45],graveyard:[.62,.11,.17,.07,.5]};
function makeLoot(type,x,z,room){
  // The objective item keeps the loot type 'fuse' on every level: a fuse on B1, a key on the Hollow, S1 and S2 (S2's
  // crypt keys heavier).
  const shape=type!=='fuse'?[.5,.26,.26,.15,.15]:LOOT_SHAPE[FLOOR().id]||LOOT_SHAPE.b1;
  const group=new THREE.Group();group.position.set(x,shape[3],z);dynamicWorld.add(group);
  const color=type==='fuse'?0xe9bd79:type==='medical'?0x81cbb3:0x879dae;
  const box=new THREE.Mesh(new THREE.BoxGeometry(shape[0],shape[1],shape[2]),new THREE.MeshStandardMaterial({color:lin(color),metalness:.45,roughness:.35,emissive:lin(color),emissiveIntensity:shape[4]}));box.userData.own=true;group.add(box);
  const label=worldLabel(type==='fuse'?TEXT().label:type==='medical'?'FIELD DRESSING':'AMMO / WALK OVER','#b5dad0',.9);label.scale.y=.4;label.position.set(0,.6,0);group.add(label);group.userData.label=label;
  return {id:room.id+':'+type,type,x,z,g:group,taken:false,room};
}
// The open crates the finds lie in: old boards, nail heads, a stencil half worn off, a bed of straw. One board and one
// straw are painted (the first time a crate is made); a crate of one size with the same things in it is one shape.
let crateSkin=null;const crateModels=new Map(),shellMats=new Map();
function crateSkins(){
  if(crateSkin)return crateSkin;
  const skin=(c,o)=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return new THREE.MeshStandardMaterial({map:t,metalness:0,...o});};
  let q=7;const r=()=>(q=(q*16807)%2147483647)/2147483647;
  const [b,x]=cv(256,64);x.fillStyle='#6b5a40';x.fillRect(0,0,256,64);
  for(let i=0;i<170;i++){const y=r()*64,l=40+r()*216,o=r()*256-40;x.strokeStyle=r()<.55?`rgba(38,28,18,${.1+r()*.26})`:`rgba(178,156,116,${.06+r()*.16})`;x.lineWidth=.6+r()*1.5;x.beginPath();x.moveTo(o,y);x.bezierCurveTo(o+l*.3,y+r()*5-2.5,o+l*.6,y+r()*5-2.5,o+l,y+r()*3-1.5);x.stroke();}
  x.fillStyle='rgba(196,170,92,.62)';x.font='bold 30px "IBM Plex Mono",monospace';x.textAlign='center';x.textBaseline='middle';x.fillText('KEEP DRY',128,34);
  for(let i=0;i<150;i++){x.fillStyle=`rgba(${r()<.5?'58,46,30':'98,84,60'},${.25+r()*.5})`;x.fillRect(40+r()*176,16+r()*34,1+r()*7,1+r()*2);}   // (the paint has flaked)
  const dirt=x.createLinearGradient(0,0,0,64);dirt.addColorStop(0,'rgba(20,14,8,.42)');dirt.addColorStop(.12,'rgba(20,14,8,0)');dirt.addColorStop(.86,'rgba(20,14,8,0)');dirt.addColorStop(1,'rgba(20,14,8,.5)');x.fillStyle=dirt;x.fillRect(0,0,256,64);
  for(const u of [9,247])for(const v of [17,47]){x.fillStyle='rgba(74,38,18,.55)';x.fillRect(u-2,v,4,12);x.fillStyle='#1b1612';x.beginPath();x.arc(u,v,3,0,6.3);x.fill();}
  const [s,y]=cv(128,128);y.fillStyle='#2e2412';y.fillRect(0,0,128,128);
  for(let i=0;i<620;i++){const a=r()*6.283,u=r()*128,v=r()*128,l=9+r()*22,k=.35+i/620*.65;y.strokeStyle=`rgb(${(168+r()*46)*k|0},${(138+r()*36)*k|0},${(74+r()*28)*k|0})`;y.lineWidth=1+r()*1.1;y.beginPath();y.moveTo(u,v);y.lineTo(u+Math.cos(a)*l,v+Math.sin(a)*l);y.stroke();}
  return crateSkin={wood:skin(b,{roughness:.88}),straw:skin(s,{roughness:1})};
}
// w, h, d in metres; fill(group, y) lays things on the straw. A copy to put down.
function crateModel(key,w,h,d,fill){
  if(!crateModels.has(key)){
    const g=new THREE.Group(),{wood,straw}=crateSkins(),put=(m,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(m===straw?new THREE.PlaneGeometry(1,1,6,6):new THREE.BoxGeometry(1,1,1),m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,rz);o.castShadow=o.receiveShadow=true;g.add(o);return o;};
    const rows=h>.25?2:1,b=h/rows,T=.022;
    for(let i=0;i<rows;i++)for(const e of [-1,1]){const j=(i*2+e)*.004,y=b*(i+.5);
      put(wood,j,y,e*(d-T)/2,w+(rows>1?.03:0),b-.012,T,0,e<0?Math.PI:0,j*.9);put(wood,e*(w-T)/2,y,j,d-T*2,b-.012,T,0,e*Math.PI/2,0);}
    if(rows>1)for(const u of [-1,1])for(const e of [-1,1])put(wood,u*(w/2-.07),h/2+.012,e*(d/2+.008),.055,h+.024,.02,0,e<0?Math.PI:0,0);
    const bed=put(straw,0,h*.8,0,w-T,d-T,1,-Math.PI/2),P=bed.geometry.attributes.position;for(let i=0;i<P.count;i++)P.setZ(i,h*.12*Math.cos(P.getX(i)*2.6)*Math.cos(P.getY(i)*2.6)+.012*Math.sin(i*2.4));bed.geometry.computeVertexNormals();
    if(fill)fill(g,h*.9);
    HollowVisuals.fuse(THREE,g);for(const m of g.children)m.castShadow=m.material===wood;   // (what lies in it lies in its shadow)
    crateModels.set(key,g);
  }
  return crateModels.get(key).clone();
}
// Ammunition: loose rounds on the straw, and a tin of them.
const ammoCrate=()=>crateModel('ammo',.56,.26,.36,(g,y)=>{
  const brass=shellMat(0xb98a3a,.38,.4),copper=shellMat(0x8a4526,.45,.4),tin=shellMat(0x4b5230,.7,.15),put=(geo,m,x,h,z,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,h,z);o.rotation.set(rx,ry,rz);o.castShadow=o.receiveShadow=true;g.add(o);};
  put(new THREE.BoxGeometry(.2,.11,.12),tin,.13,y+.035,-.05,0,.24);put(new THREE.BoxGeometry(.206,.02,.126),tin,.13,y+.075,-.05,0,.24);
  for(let i=0;i<13;i++){const x=-.2+(i%7)*.036+(i>6?.02:0),z=i>6?.04:-.075,t=.1*Math.sin(i*2.3);put(new THREE.CylinderGeometry(.0125,.0135,.085,8),brass,x,y+.014,z,Math.PI/2,0,t);put(new THREE.ConeGeometry(.0118,.036,8),copper,x-t*.06,y+.014,z+.06,Math.PI/2,0,t);}
  for(let i=0;i<4;i++){const u=.05+i*.055;put(new THREE.CylinderGeometry(.0125,.0135,.085,8),brass,u,y+.012,.1,1.57,.0,1.1+i*.5);}
});
// What a grenade looks like in its crate: the frag an iron egg, the rest a banded can, each with its fuse head and lever.
function shellMat(color,rough=.55,metal=.35){const k=color+rough;if(!shellMats.has(k))shellMats.set(k,new THREE.MeshStandardMaterial({color:lin(color),roughness:rough,metalness:metal}));return shellMats.get(k);}
function layGrenade(g,kind,x,y,z,tilt,turn){
  const o=new THREE.Group(),steel=shellMat(0x3a3a36,.5,.5),skin=shellMat(ORD.GRENADES[kind].color),add=(geo,m,py,px=0)=>{const q=new THREE.Mesh(geo,m);q.position.set(px,py,0);q.castShadow=q.receiveShadow=true;o.add(q);return q;};
  if(kind==='frag'){add(new THREE.SphereGeometry(.05,12,9),skin,0).scale.set(1,1.28,1);for(const v of [-.026,.004,.034])add(new THREE.TorusGeometry(.0495-Math.abs(v)*.2,.0045,5,14),steel,v).rotation.x=Math.PI/2;}
  else{add(new THREE.CylinderGeometry(.042,.042,.135,14),skin,0);for(const v of [-.05,.05])add(new THREE.CylinderGeometry(.0445,.0445,.012,14),steel,v);add(new THREE.CylinderGeometry(.0428,.0428,.02,14),shellMat(0xb8a040,.7,.1),.018);}
  const top=kind==='frag'?.066:.072;add(new THREE.CylinderGeometry(.017,.021,.034,9),steel,top+.012);add(new THREE.BoxGeometry(.016,.1,.006),steel,top-.03,.052).rotation.z=.16;add(new THREE.TorusGeometry(.014,.003,5,10),steel,top+.014,-.03);
  o.rotation.set(tilt,turn,0,'YXZ');o.position.set(x,y,z);g.add(o);
}
// A gun lying on its case where someone dropped it, taken with E. weapon: its index in weaponDefs.
// How each gun lies on its case: [shift along the case, height, case length].
const WEAPON_LIE={pistol:[.05,.2,1.05],smg:[.03,.2,1.05],magnum:[.07,.185,1.05],marksman:[.24,.19,1.35],lmg:[.19,.215,1.3],crossbow:[.1,.24,1.05],coach:[.18,.2,1.2],flare:[.05,.19,1.05],nailgun:[.04,.21,1.05],
  auto:[.1,.21,1.2],minigun:[.2,.26,1.35],barrett:[.3,.2,1.6],launcher:[.12,.24,1.2],rpg:[.3,.2,1.5],flamer:[.15,.24,1.3]};
// A gun on the ground is one mesh per material (a dozen parts otherwise), shared by every copy of it.
const lootModels=new Map();
function lootModel(id){
  if(!lootModels.has(id)){const m=HollowVisuals.makeWeapon(THREE,id,{world:true});m.userData={};lootModels.set(id,HollowVisuals.fuse(THREE,m));}
  return lootModels.get(id).clone();
}
function makeWeaponLoot(index,x,z,room){
  const w=weaponDefs[index],group=new THREE.Group();group.position.set(x,0,z);dynamicWorld.add(group);
  const [shift,lift,length]=WEAPON_LIE[w.id]||[.22,.2,1.05];
  const crate=crateModel('gun:'+length,length,.16,.42);crate.rotation.y=Math.PI/2;group.add(crate);
  const model=lootModel(w.id);model.userData.decoration=true;
  model.rotation.set(0,0,Math.PI/2);model.position.set(-.04,lift,shift);group.add(model);
  const label=worldLabel(w.name.toUpperCase()+' · [E]','#e7d9a2',1.2);label.scale.y=.4;label.position.set(0,.75,0);group.add(label);group.userData.label=label;
  return {id:room.id+':'+w.id,type:'weapon',weapon:index,x,z,g:group,taken:false,room};
}
// Each floor's guns lie in their rooms, on a clear spot reachable from the door and away from the other pickups.
function placeWeapons(){
  if(STORE)return;
  for(const [kind,id] of Object.entries(RULES.floorWeapons(FLOOR()))){
    const index=weaponDefs.findIndex(w=>w.id===kind),r=specialRooms.find(v=>v.id===id);if(index<0||!r)continue;
    const cx=(r.x+r.w/2)*S,cz=(r.z+r.d/2)*S,[ex,ez]=center(r.door.x,r.door.z),cand=[];let spot=null;
    // Prefer a spot beside the room's centre, toward the back wall; scan the whole floor of the room if furniture is there.
    for(let x=r.x*S+1;x<=(r.x+r.w)*S-1;x+=.5)for(let z=r.z*S+1;z<=(r.z+r.d)*S-1;z+=.5)cand.push([x,z,Math.hypot(x-cx-1.5,z-cz+1)]);
    cand.sort((a,b)=>a[2]-b[2]);
    for(const [x,z] of cand){
      if(!movementClear(x,z,x,z,.6)||roomLoot.some(l=>Math.hypot(l.x-x,l.z-z)<1.4))continue;
      if(mazeNavigator.path(ex,ez,x,z,PR).length){spot={x,z};break;}
    }
    if(spot)roomLoot.push(makeWeaponLoot(index,spot.x,spot.z,r));
  }
}
// Linear decay follows r128's (1-d/13)^2 pools within ~15% from 2 to 10 m without blowing out the ceiling.
const practicalLights=Array.from({length:3},()=>{const l=physical(new THREE.PointLight(0xb4cadd,0,13),4.7,1);dynamicWorld.add(l);scene.add(l);return l;});
if(realism)realism.setPracticals(practicalLights,maze);
// The ward's ceiling lamps: one on low; none in an open world, which brings its own.
const practicalOn=i=>!openLevel()&&(qualityLevel!=='low'||i===0);
const exitTint=lin(0xd09b62);
function refreshRoomLights(){
  const viewer=state==='spect'||state==='pause'&&prevState==='spect'?watched().pos:P.pos;
    const nearest=roomLights.map(l=>({...l,d:Math.hypot(l.x-viewer.x,l.z-viewer.z)})).sort((a,b)=>a.d-b.d);
  for(const f of roomLights)if(f.cone)f.cone.setIntensity(0);
  practicalLights.forEach((l,i)=>{l.userData.cone=null;l.visible=practicalOn(i);const info=nearest[i];if(!info||info.d>24||state==='menu'){setLight(l,0);return;}l.color.setHex(info.color,THREE.LinearSRGBColorSpace);l.position.set(info.x,2.85,info.z);setLight(l,(info.shelter?1.45:1.75)*(info.shelter?1:horror.snapshot().lighting));l.userData.cone=info.cone||null;
      if(exitPowered&&!exitOpen&&!info.shelter)l.color.lerp(exitTint,.35);});
  chaosLightsRefreshed(nearest);
}
function currentShelter(){return specialRooms.find(r=>r.shelter&&RULES.insideRoom(r,P.pos.x,P.pos.z));}
function doorAction(d,action){
  if(d.health<=0){showMsg('Broken',2);return;}
  const inside=RULES.insideRoom(d.room,P.pos.x,P.pos.z);
  if(action==='open'){d.open=true;d.locked=false;}
  else if(action==='close'){d.open=false;d.locked=false;}
  else if(action==='lock'){d.open=false;d.locked=true;}
  else if(d.open){d.open=false;d.locked=false;}
  else if(inside&&!d.locked){d.locked=true;}
  else if(d.locked&&inside){d.locked=false;d.open=true;}
  else if(!d.locked){d.open=true;}
  else return;
  d.revision++;sMetal(0,d.locked?290:420,.16);
  for(const m of monsters)m.repath=0;
}
function findInteraction(){
  if(downRec&&downRec.down)return null;
  if(carryPeer&&!carryVeh){const v=drives()?vehicles.nearest(P.pos,VEH.ENTER):null;return {type:'carry',item:v&&!v.wreck&&DWN.stretcherSeat(VEH.KINDS[v.kind].seats)>0?v:null};}
  if(ride)return {type:'leave'};
  let found=null,best=3.1;
  for(const d of roomDoors){const distance=Math.hypot(P.pos.x-d.box.x,P.pos.z-d.box.z);if(distance<best&&d.health>0){best=distance;found={type:'door',item:d};}}
  for(const l of roomLoot){const distance=Math.hypot(P.pos.x-l.x,P.pos.z-l.z);if(!l.taken&&!automaticLoot(l.type)&&distance<2.2&&distance<best&&los(P.pos.x,P.pos.z,l.x,l.z)){best=distance;found={type:'loot',item:l};}}
  for(const note of caseNotes){const distance=Math.hypot(P.pos.x-note.x,P.pos.z-note.z);if(distance<2.1&&distance<best&&los(P.pos.x,P.pos.z,note.x,note.z)){best=distance;found={type:'record',item:note};}}
    if(isEclipse()){if(eclipseWorld.canTake(P.pos))found={type:'kit'};}
    else if(isCity()){const id=cityWorld.usable(P.pos);if(id)found={type:'cityuse',item:id};}
    else if(isHeart()){const w=heartWorld,id=w.usable(P.pos);if(id)found={type:'heartuse',item:id};else{const why=w.locked(P.pos);if(why)found={type:'heartlocked',item:why};}}
    else if(isOssuary()){const w=ossuaryWorld,i=w.relicAt(P.pos);if(i>=0)found={type:'relic',item:i};else if(w.atGate(P.pos)&&!w.gateOpen&&w.status().gate===0)found={type:'bonegate'};}
    else if(Math.hypot(P.pos.x-(W-1)*S,P.pos.z-((W-2)*S+S/2))<3&&!exitPowered)found={type:'exit'};
  if(!found&&drives()){const v=vehicles.nearest(P.pos,VEH.ENTER);if(v)found={type:'vehicle',item:v};}
  // The way back: the double doors the survivor came in by, the stair-head behind The Eclipse's start, or the road behind the bus.
  if(!found&&prevFloor(floor)>=0&&!isOssuary()&&!isHeart()&&(isEclipse()?eclipseLevel().atBack(P.pos):isCity()?cityLevel().atBack(P.pos):P.pos.x<2.6&&P.pos.z>DZ0+.2&&P.pos.z<DZ1-.2))found={type:'back'};
  const fallen=graveNear();if(fallen)found={type:'revive',item:fallen};
  return found;
}
function automaticLoot(type){return type==='ammo'||type==='supplies';}
function pickupReach(item,player,radius=1.15){
  // The open levels have no maze to navigate: only something solid in between can stop a hand there.
  return (player.y||0)<.65&&Math.hypot(player.x-item.x,player.z-item.z)<radius&&
    (ownWorld()?los(player.x,player.z,item.x,item.z):movementClear(player.x,player.z,item.x,item.z,.01));
}
function requestLoot(l){
  if(l.taken||l.pending)return;
  // Guns are each survivor's own find: co-op partners each pick up their own copy, without asking the host.
  if(l.type==='weapon'||l.type==='grenades'){collectLoot(l);return;}
  if(NET.inGame&&NET.role==='guest'){if(queueAction({type:'loot',id:l.id}))l.pending=NET.actionSeq;}
  else collectLoot(l);
}
function collectLoot(l){
  if(l.taken)return;
  if(l.type==='fuse'&&(!NET.inGame||NET.role==='host'))alertMonsters(24,l.x,l.z,5);
  if(l.type==='medical'&&P.health>=100){showMsg('100%',1.5);return;}
  if(l.type==='weapon'){l.taken=true;l.g.visible=false;takeWeapon(l.weapon,l.ammo);return;}
  if(l.type==='grenades'){l.taken=true;l.g.visible=false;takeGrenades(l.kinds);return;}
  l.taken=true;l.g.visible=false;sPickup(l.type);
  rewardLoot(l.type);
}
function rewardLoot(type){
  if(type==='fuse'){fuses=roomLoot.filter(v=>v.type==='fuse'&&v.taken).length;showMsg(`${fuses} / 3`,2);}
  else if(type==='medical'){const heal=tier().heal;P.health=Math.min(100,P.health+heal);if(downRec)DWN.heal(downRec);showMsg(`+${heal}%`,2);}
  else if(type==='laser'){lasers=Math.min(LZ.max,lasers+1);showMsg(`×${lasers}`,2);}
  else if(type==='ammo'){const drop=Object.fromEntries(Object.entries(RULES.AMMO_DROPS.ammo).map(([k,n])=>[k,Math.max(1,Math.round(n*tier().rounds))]));weaponDefs.forEach((w,i)=>weapons[i].reserve+=drop[w.id]||0);reserve=weapons[weaponIndex].reserve;showMsg(ammoText(drop),2);}
  else {const drop=RULES.AMMO_DROPS.supplies;weaponDefs.forEach((w,i)=>weapons[i].reserve+=drop[w.id]||0);reserve=weapons[weaponIndex].reserve;decoys=Math.min(5,decoys+1);battery=1;if(ORD)grenades.frag=Math.min(ORD.GRENADES.frag.max,grenades.frag+1);showMsg('+',1.5);}
  if(automaticLoot(type)&&mag===0&&reserve>0)startReload();
}
// Rounds for a gun not found yet are kept for it: they are in its reserve when it turns up. amounts: by gun id.
function ammoText(amounts){
  const n=amounts[weaponDefs[weaponIndex].id];
  return n?'+'+n:'+';
}
function queueAction(action){
  if(NET.actions.length>=32){showMsg('…',2);return false;}
  NET.actions.push({...action,n:++NET.actionSeq});return true;
}
// A guest's E at something of the level's own: a crank, an altar, a bell, a door in the town. Only the host decides what
// comes of it, so it goes the way of the doors and the loot: said again until the host has answered, and a hiccup of the
// connection costs no press. It says where the guest stood, who may have walked on before it arrives. Pressing again
// while the host has not answered yet is the same press.
function askHost(use,id=0){
  if(!NET.actions.some(a=>a.type==='use'&&a.use===use&&a.id===id))queueAction({type:'use',use,id,x:r2(P.pos.x),z:r2(P.pos.z)});
}
// The host's side: whether they stood near enough, by the level's own rules.
function hostUse({use,id,x,z}){
  const at={x,z};if(!Number.isFinite(x)||!Number.isFinite(z))return;
  if(use==='kit'){if(isEclipse()&&eclipseWorld.canTake(at,8))eclipseWorld.activate();}
  else if(use==='mirror'){if(isOssuary()&&ossuaryWorld&&[0,1,2].includes(id)&&HollowOssuary.canTake(HollowOssuary.RELICS[id],at,3))ossuaryWorld.take(id);}
  else if(use==='altar'){if(isOssuary()&&ossuaryWorld?.canStart(at,3))ossuaryWorld.start();}
  else if(typeof id!=='string'||id.length>47)return;
  else if(use==='heart'){if(isHeart()&&heartWorld?.usable(at,3)===id)heartWorld.use(id);}
  else if(use==='town'){if(isCity()&&cityWorld?.reaches(id,at))cityWorld.use(id);}
}
function interact(){
  if(state!=='play')return;interaction=findInteraction();if(!interaction||interaction.type==='revive')return;
  if(interaction.type==='carry'){carryUse(interaction.item);return;}
  if(interaction.type==='leave'){leaveVehicle();return;}
  if(interaction.type==='vehicle'){enterVehicle(interaction.item);return;}
  if(interaction.type==='kit'){takeKit();return;}
  if(interaction.type==='back'){goBack();return;}
  if(interaction.type==='relic'){takeRelic(interaction.item);return;}
  if(interaction.type==='heartuse'){heartUse(interaction.item);return;}
  if(interaction.type==='cityuse'){cityUse(interaction.item);return;}
  if(interaction.type==='heartlocked'){showMsg(HEART_LOCKED[interaction.item]||'');return;}
  if(interaction.type==='bonegate'){if(ossuaryWorld.canStart(P.pos))startBoneGate();return;}
  if(interaction.type==='door'){
    const d=interaction.item;
    if(NET.inGame&&NET.role==='guest'){
      const inside=RULES.insideRoom(d.room,P.pos.x,P.pos.z),action=d.open?'close':inside&&!d.locked?'lock':'open';
      // The door answers at once, by the host's own rules; the host's word replaces this guess once it has dealt with the request.
      if(queueAction({type:'door',id:d.id,action})&&d.health>0&&!(action==='open'&&d.locked&&!inside)){d.open=action==='open';d.locked=action==='lock';d.guess=NET.actionSeq;sMetal(0,d.locked?290:420,.16);}
      return;}
    doorAction(d);
  }else if(interaction.type==='loot'){
    const l=interaction.item;
    if(l.type==='medical'&&P.health>=100){showMsg('100%',1.5);return;}
    requestLoot(l);
  }else if(interaction.type==='record'){
      const note=interaction.item;readNotes.add(note.id);captionText=note.title+' — '+note.text;captionT=18;sMetal(0,680,.035);
    }else if(fuses<3)showMsg(`${fuses} / 3`,2);
  else if(NET.inGame&&NET.role==='guest')queueAction({type:'exit'});
  else powerExit();
}
function powerExit(){
  if(fuses<3||exitPowered)return;
  exitPowered=true;exitRelease=FLOOR().release;alarmT=0;sMetal(0,90,.22);
  // The cemetery gate is chained to the bell: it calls the Gravekeeper, not the floor.
  if(FLOOR().boss&&!NET.inGame){bossAwaken();return;}
  // The lift and the floodgate below are loud enough to wake most of a floor.
  if(!NET.inGame||NET.role==='host')alertMonsters(100,(W-2)*S+S/2,(W-2)*S+S/2,floor?45:18);
}
function throwDecoy(){
  if(state!=='play'||!decoys)return;decoys--;
  const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);let dist=1;
  for(let d=1;d<11;d+=.25){if(blocksRay(P.pos.x+fx*d,1,P.pos.z+fz*d))break;dist=d;}
  const x=P.pos.x+fx*dist,z=P.pos.z+fz*dist;decoyEvents.push({x,z,remaining:5,pulse:0});
  if(NET.inGame&&NET.role==='guest')queueAction({type:'decoy',x:r2(x),z:r2(z)});
  showMsg(`×${decoys}`,1.5);
}
/* ---------- the laser burst ---------- */
// The charges lie along the way: FLOOR().lasers of them in corridor cells spread from near the start to the far side (a
// stream of their own off the floor's seed, so co-op partners agree and nothing else on the floor moves), never in a
// room, the lobby, by the exit, on a grave, in furniture or within reach of another pickup.
function placeLaserPickups(){
  for(const l of laserPickups){laserGroup.remove(l.g);const label=l.g.userData.label;label.geometry.dispose();label.material.map.dispose();label.material.dispose();}
  laserPickups=[];
  const f=FLOOR(),count=STORE?0:f.lasers||0;if(!count||!mazeNavigator)return;
  const dist=distField(Math.floor((PED.x-.85)/S),Math.floor(PED.z/S)),graves=f.boss?[f.boss.grave,...f.boss.summons]:[];
  const skip=(cx,cz)=>{const [x,z]=center(cx,cz);
    return cx<=6&&cz<=4||cx>=W-3&&Math.abs(cz-(W-2))<=2||specialRooms.some(r=>RULES.insideRoom(r,x,z))||graves.some(([gx,gz])=>Math.abs(gx-cx)+Math.abs(gz-cz)<=1)||
      ammoBoxes.some(b=>Math.hypot(b.x-x,b.z-z)<2.4)||roomLoot.some(l=>Math.hypot(l.x-x,l.z-z)<2.4)||!movementClear(x,z,x,z,.45);};
  HL.place({size:W,dist,count,rand:seeded((worldSeed^0x6c617a72)>>>0),near:6,spacing:7,skip}).forEach(({cx,cz},i)=>{
    const [x,z]=center(cx,cz),g=laserFX.pickup();g.position.set(x,0,z);
    const label=worldLabel('LASER BURST · WALK OVER','#ff9d8e',1.35);label.scale.y=.4;label.position.set(0,.75,0);label.visible=false;g.add(label);g.userData.label=label;
    laserGroup.add(g);laserPickups.push({id:i,g,x,z,taken:false,pending:false});
  });
}
function fireLaser(){
  if(state!=='play'||laserCD>0)return;
  if(lasers<=0){showMsg('×0',1.5);sClick();return;}
  lasers--;laserCD=LZ.cooldown;laserFlashT=.3;
  laserBlast(P.pos.x,P.pos.y,P.pos.z,null);
  if(NET.inGame){NET.lb=[NET.lb[0]+1,r2(P.pos.x),r2(P.pos.z),r2(P.pos.y)];sendNet(true);}
}
// A burst at (x, y, z) (y: under the feet), the survivor's own (owner null) or partner R's: everyone sees the beams,
// hears it and feels it; solo and the host decide what it cuts (laserStep).
function laserBlast(x,y,z,owner){
  const span=LZ.range+.6,near=roomProps.filter(p=>Math.abs(p.x-x)<span+p.w/2&&Math.abs(p.z-z)<span+p.d/2);
  const blocks=(bx,by,bz)=>blocksRay(bx,by,bz,near),view=HL.scan({x,y,z,range:LZ.range,heights:LZ.heights,blocks});
  laserFX.fire({scan:view,angle:Math.random()*Math.PI*2,spin:Math.random()<.5?-1:1,flare:!!owner});
  laserLast={x:r2(x),z:r2(z),mine:!owner,kills:0,hit:[],boss:0};
  laserBlasts.push({x,y,z,t:0,mine:!owner,blocks,view,hit:new Set(),kills:0,cuts:0,boss:0,report:laserLast});
  sLaser(x,y+1.15,z,!owner);
  if(ownWorld()&&(!owner||!NET.inGame||NET.role==='host'))for(const e of levelWorld().laser(x,z,LZ.range))if(!owner)dopaKill(e,false,Math.hypot(e.pos.x-x,e.pos.z-z));
  // The Follower is not cut down (only shots to the head kill it), but a burst that reaches it drives it off (the host decides, for anyone's burst).
  if(nem&&nem.g.visible&&(!NET.inGame||NET.role==='host')&&Math.hypot(nem.pos.x-x,nem.pos.z-z)<LZ.range&&los(x,z,nem.pos.x,nem.pos.z)){nemBrain.hit(NEMESIS.TUNE.hp,nemWorld);for(const e of nemBrain.state.events)nemesisEvent(e);}
  const k=owner?Math.max(0,1-Math.hypot(P.pos.x-x,P.pos.z-z)/24):1;
  if(state==='play'&&k>0){camFX.addTrauma(.55*k);if(preferences.effects)fxFlash=Math.max(fxFlash,.5*k);}
  if(!NET.inGame||NET.role==='host')alertMonsters(LZ.noise,x,z,LZ.wake);
  // Where the beams first meet the walls, they burn.
  if(atm)for(let h=0;h<view.heights.length;h++)for(let i=h*2;i<view.bins;i+=6){const r=view.table[h*view.bins+i];if(r>=LZ.range-.05)continue;
    const a=i/view.bins*Math.PI*2;_atmNd.set(-Math.cos(a),.3,-Math.sin(a));atm.sparks(x+Math.cos(a)*r,y+view.heights[h],z+Math.sin(a)*r,{dir:_atmNd,count:4,color:0xff5a30,speed:2.5});}
}
// The bursts still cutting: as the beams' front reaches a creature with nothing in between, it is cut down. Solo and
// the host decide; a co-op guest marks what its own burst went through, so the host's verdict counts as its kill and
// the body comes apart the laser's way.
function laserStep(dt){
  laserCD=Math.max(0,laserCD-dt);laserFullT=Math.max(0,laserFullT-dt);
  if(!laserBlasts.length)return;
  const decide=!NET.inGame||NET.role==='host';let shot=false;
  for(const b of laserBlasts){
    b.t+=dt;if(b.t>HL.SWEEP)continue;
    const bodies=monsters.map(m=>b.hit.has(m)?null:laserBody(m,b));
    for(const h of HL.targets({x:b.x,y:b.y,z:b.z,range:LZ.range,front:HL.front(b.t,LZ.range),heights:LZ.heights,blocks:b.blocks,bodies})){
      const m=monsters[h.index];b.hit.add(m);
      if(decide){if(b.mine&&!shot){dopaShotBegin();shot=true;}laserCut(m,b,h);}
      else if(b.mine){m.dopaHitT=m.laserT=simulationTime;m.dopaHead=false;m.dopaDist=h.distance;m.laserDir=laserDir(m,b);b.kills++;b.report.kills++;b.report.hit.push(h.index);}
    }
    // The beams burn along the walls as they sweep.
    if(atm&&preferences.effects&&b.t>.12)for(let n=0;n<2;n++){const v=b.view,hh=Math.floor(Math.random()*v.heights.length),i=Math.floor(Math.random()*v.bins),r=v.table[hh*v.bins+i];
      if(r<LZ.range-.05){const a=i/v.bins*Math.PI*2;_atmNd.set(-Math.cos(a),.25,-Math.sin(a));atm.sparks(b.x+Math.cos(a)*r,b.y+v.heights[hh],b.z+Math.sin(a)*r,{dir:_atmNd,count:3,color:0xff5a30,speed:2});}}
  }
  if(shot)dopaShotEnd();
  for(const b of laserBlasts)if(b.t>HL.SWEEP&&b.mine){
    showMsg(`×${lasers}`,1.5);
  }
  laserBlasts=laserBlasts.filter(b=>b.t<=HL.SWEEP);
}
// What the beams can cut of creature m: standing, an upright cylinder from the floor to its height (the Gravekeeper
// only what is out of its grave); lying, the nearest of its three body points, low. Dead or not out yet: nothing.
function laserBody(m,b){
  if(m.dead||!m.spawned&&!m.dormant)return null;
  if(m.dormant){const l=m.lay;let k=0;for(let i=2;i<6;i+=2)if(Math.hypot(l[i]-b.x,l[i+1]-b.z)<Math.hypot(l[k]-b.x,l[k+1]-b.z))k=i;return {x:l[k],z:l[k+1],r:m.layR,bottom:0,top:.62};}
  return {x:m.pos.x,z:m.pos.z,r:m.stats.radius,bottom:0,top:m.stats.height+(m.boss?Math.min(0,m.sink):0)};
}
function laserDir(m,b){const dx=m.pos.x-b.x,dz=m.pos.z-b.z,l=Math.hypot(dx,dz)||1;return {x:dx/l,y:0,z:dz/l};}
// One body the beams went through: a creature dies where it stands with its head cut off (and, for the first two of a
// burst, an arm), the cuts burning; the Gravekeeper loses LZ.boss of its health, and its head too if that kills it.
function laserCut(m,b,h){
  const dir=laserDir(m,b),dmg=m.boss?LZ.boss:m.hp+1,kills=m.hp-dmg<=0,y=b.y+LZ.heights[h.layer];
  if(b.mine)dopaShotHit(m,false,h.distance);
  hitMonster(m,dmg,{x:b.x,z:b.z},false,2,{region:'neck',side:b.cuts%2?1:-1,dirX:dir.x,dirZ:dir.z,stagger:.7,knockX:0,knockZ:0,kneel:false,deathForce:1.8,gib:kills});
  if(atm){_atmNd.set(-dir.x,.5,-dir.z);atm.sparks(m.pos.x-dir.x*m.stats.radius,Math.min(y,m.stats.height*.9),m.pos.z-dir.z*m.stats.radius,{dir:_atmNd,count:22,color:0xff6a3a,speed:3.2});}
  if(m.boss){b.boss+=dmg;b.report.boss+=dmg;}
  if(m.dead){laserGore(m,dir,y,b.cuts++<2);b.kills++;b.report.kills++;}
  b.report.hit.push(monsters.indexOf(m));
}
function laserGore(m,dir,y,arm){
  const u=m.g.userData,prof=HZ.profile(m.kind,m.stats),cy=Math.max(.2,Math.min(y,m.stats.height*.85));
  m.gored=true;m.g.updateMatrixWorld(true);
  if(u.head)gore.decapitate(m,m.g,u.head,{dir,force:2.2,chunks:12});
  if(arm){const side=(m.cutSide=(m.cutSide||0)+1)%2?'armL':'armR';if(u[side])gore.sever(m,m.g,u[side],{dir,force:1.7});}
  gore.chunks(m.pos.x,cy,m.pos.z,dir.x,.35,dir.z,{count:9,speed:2.8,bone:.25});
  gore.spray(m.pos.x,cy,m.pos.z,dir.x,.2,dir.z,{amount:3.2,reach:2,cone:.55});
  gore.bleed(m,m.g,1.6);
  gore.pool(m,m.g,{local:{x:0,y:prof.quad?prof.hip*.8:prof.hip,z:0},size:Math.min(1.5,.6+prof.radius*1.2),delay:.6,grow:7});
}
// The discharge: a falling saw through a resonant band, a high hiss, a buzzing hum while the beams sweep, a thump.
function sLaser(x,y,z,own){
  logCue('world','laser',own?'own':'partner');
  if(!AC)return;const n=AC.currentTime,p=makePanner(own?3:5,own?.8:1);setPos(p,x,y,z);
  const o=AC.createOscillator(),f=AC.createBiquadFilter(),g=AC.createGain();o.type='sawtooth';o.frequency.setValueAtTime(2600,n);o.frequency.exponentialRampToValueAtTime(70,n+.6);
  f.type='bandpass';f.Q.value=3.5;f.frequency.setValueAtTime(3400,n);f.frequency.exponentialRampToValueAtTime(260,n+.6);o.connect(f);f.connect(g);g.connect(p);env(g,n,.003,.55,.75);o.start(n);o.stop(n+.85);
  const hum=AC.createOscillator(),hg=AC.createGain();hum.type='square';hum.frequency.setValueAtTime(110,n);hum.frequency.linearRampToValueAtTime(155,n+.75);hum.connect(hg);hg.connect(p);
  hg.gain.setValueAtTime(.0001,n);hg.gain.exponentialRampToValueAtTime(.09,n+.05);hg.gain.setValueAtTime(.09,n+.7);hg.gain.exponentialRampToValueAtTime(.0001,n+1.05);hum.start(n);hum.stop(n+1.1);
  const s=noiseSrc(),hf=AC.createBiquadFilter(),ng=AC.createGain();hf.type='highpass';hf.frequency.value=3200;s.connect(hf);hf.connect(ng);ng.connect(p);env(ng,n,.002,.4,.45);s.start(n,Math.random());s.stop(n+.55);
  sThud(x,.3,z,.9,140);
}
// The floor plan's mark for a laser charge still lying there: a red ring with a hot middle (no rays: a star that small is a cross).
function laserGlyph(c,x,z){
  for(const [r,color] of [[3.6,'rgba(0,0,0,.7)'],[2.9,'#ff4a36'],[1.9,'#3a0f0a'],[1.1,'#ffd8cf']]){c.fillStyle=color;c.beginPath();c.arc(x,z,r,0,7);c.fill();}
}
function updateRooms(dt){
  damageT=Math.max(0,damageT-dt);hitMarkerT=Math.max(0,hitMarkerT-dt);noticeT=Math.max(0,noticeT-dt);
  for(const d of roomDoors){d.angle=lerp(d.angle,d.open?-Math.PI/2:0,1-Math.exp(-dt*10));d.hinge.rotation.y=d.angle;}
  if(exitPowered&&!exitOpen&&!bossHolds()){
    if(!NET.inGame||NET.role==='host'){exitRelease=Math.max(0,exitRelease-dt);if(exitRelease===0){exitOpen=true;showMsg('RUN',3);}}
    else exitRelease=Math.max(0,exitRelease-dt);   // a guest counts down between the host's updates; the host opens the gate
    alarmT-=dt;if(alarmT<=0){alarmT=3.2;sWardSound('alarm',(W-2)*S+S/2,(W-2)*S+S/2);if(!NET.inGame||NET.role==='host')alertMonsters(100,(W-2)*S+S/2,(W-2)*S+S/2);}
  }
  const gate=dynamicWorld.userData.gate;if(gate)gate.position.y=lerp(gate.position.y,exitOpen?H*1.5:exitPowered?H/2+.16:H/2,Math.min(1,dt*2));
  if(dynamicWorld.userData.exitSign)dynamicWorld.userData.exitSign.visible=!exitOpen;
  const shelter=currentShelter(),door=shelter&&roomDoors.find(d=>d.room===shelter);
  const concealed=door&&!door.open&&door.locked&&P.crouching&&!torchOn&&!P.running&&!mouseDown;
  hideTime=concealed?hideTime+dt:0;P.hidden=hideTime>1.25;
  for(const l of roomLoot)if(!l.taken){l.g.userData.label.visible=Math.hypot(P.pos.x-l.x,P.pos.z-l.z)<3.2;l.g.userData.label.rotation.y=P.yaw;}
  for(const l of laserPickups)if(!l.taken){l.g.userData.label.visible=Math.hypot(P.pos.x-l.x,P.pos.z-l.z)<3.6;l.g.userData.label.rotation.y=P.yaw;l.g.userData.spin.rotation.y+=dt*1.3;}
  laserFX.pulse(simulationTime);
  for(const d of decoyEvents){d.remaining-=dt;d.pulse-=dt;if(d.pulse<=0){d.pulse=1.2;sThud(d.x,.1,d.z,.6,680);if(!NET.inGame||NET.role==='host'){alertMonsters(23,d.x,d.z,6);if(isOssuary()&&ossuaryWorld)ossuaryWorld.noise(d.x,d.z,30);if(isHeart()&&heartWorld)heartWorld.noise(d.x,d.z,30);}}}
  decoyEvents=decoyEvents.filter(d=>d.remaining>0);
  interactionT-=dt;if(interactionT<=0){interactionT=.1;interaction=findInteraction();refreshRoomLights();}
}

/* ---------- first-person layer: torch, rifle ---------- */
const fpScene=new THREE.Scene();
fpScene.matrixAutoUpdate=false;
const fpRig=new THREE.Group();fpScene.add(fpRig);
const fpHemi=physical(new THREE.HemisphereLight(0xffffff,0x000000,0.5),Math.PI);fpScene.add(fpHemi);
const fpKey=physical(new THREE.DirectionalLight(0xbad1dc,.5),Math.PI);fpKey.position.set(-1,2,1);fpRig.add(fpKey);fpRig.add(fpKey.target);
const fpTorchLight=physical(new THREE.PointLight(0xffe7c4,0,2.5),1,1);fpTorchLight.position.set(-0.1,0.15,0.1);fpRig.add(fpTorchLight);
const fpFlash=physical(new THREE.PointLight(0xffa850,0,2.5),1,1);fpFlash.position.set(0.18,-0.12,-0.75);fpRig.add(fpFlash);
const torch=HollowVisuals.makeFlashlight(THREE);
const lensMat=torch.userData.lensMaterial;
torch.position.set(-0.25,-0.27,-0.44);torch.rotation.set(0.06,-0.07,0);torch.visible=false;fpRig.add(torch);

// Seven distinct, fully modeled weapons share the same first-person rig.
const weaponDefs=RULES.WEAPONS;
// HUD slot labels, the action shown over the rounds, and what an ammunition pickup calls each gun's rounds.
const weaponModels=weaponDefs.map(w=>HollowVisuals.makeWeapon(THREE,w.id));
let weaponIndex=0,weapons=weaponDefs.map(w=>({mag:w.capacity,reserve:w.reserve}));
let gun=weaponModels[0],gunMag=gun.userData.magazine,muzzleFlash=gun.userData.muzzleFlash;
const GUN_BASE=new THREE.Vector3(.22,-.24,-.38);
weaponModels.forEach(model=>{model.position.copy(GUN_BASE);model.visible=false;fpRig.add(model);});
fpScene.environment=scene.environment;
// Real first-person rigs (gunrig.js): gloved arms and a detailed gun, animated (draw, fire, reload, bash), loaded when a
// gun is first carried. The built gun above stands in while one downloads, with ?gunmodels=0, or if one fails.
const RIG=window.HollowGunRig||null,_rigMz=new THREE.Vector3();
const gunRig=RIG&&!/[?&]gunmodels=0\b/.test(location.search)?RIG.create({THREE,parent:fpRig,renderer,camera,scene:fpScene,quality:qualityLevel,envMap:HollowVisuals.viewEnvironment?HollowVisuals.viewEnvironment(THREE):null,
  compile:o=>compileForRender(o,camera,fpScene,true),
  onLoad:kind=>{if(weaponDefs[weaponIndex]?.id===kind)gunRig.select(kind,DRAW_TIME);}}):null;
let rigOn=false,rigCheckT=0;
// What a shot leaves (gunfx.js): the flash on the rig's barrel, brass from its port, bullet holes, gun smoke, the scope view;
// and the feel of sustained fire: the n-th round of a burst, the climb owed back once it stops, the spread bloom.
const GFX=window.HollowGunFX||null,_bhA=new THREE.Vector3(),_bhB=new THREE.Vector3();
const gunFx=GFX?GFX.create({THREE,scene,fpParent:fpRig,quality:qualityLevel,envMap:HollowVisuals.viewEnvironment?HollowVisuals.viewEnvironment(THREE):null,
  muzzle:(out,dir)=>rigOn&&gunRig?gunRig.muzzle(out,dir):null,port:(out,dir)=>rigOn&&gunRig?gunRig.ejectPort(out,dir):null,
  smoke:(x,y,z,dir,amount)=>{if(atm&&atm.smoke&&preferences.effects)atm.smoke(x,y,z,{dir,amount});}}):null;
let burstN=0,burstQuiet=9,recoilOwed=0,spreadBloom=0,qaFlashHold=false;
// Post-processing (bloom, filmic grade, damage/danger): optional; low quality is the direct render.
let fx=null,fxKill=0,fxFlash=0;
function compileForRender(obj,cam,targetScene,isFp){
  if(!obj||graphicsDown||typeof renderer.compileAsync!=='function')return null;
  if(fx&&fx.enabled&&typeof fx.compileObject==='function')return fx.compileObject(obj,cam||camera,targetScene||null,!!isFp);
  return renderer.compileAsync(obj,cam||camera,targetScene||null);
}
function createPostFX(){
  try{fx=window.HollowPostFX?.create({THREE,TSL:window.TSL,renderer,scene,fpScene,camera,quality:qualityLevel,effects:preferences.effects,motion:preferences.motion})||null;}
  catch(e){console.warn('[The Hollow] post-processing disabled:',e);fx=null;}
}
createPostFX();
// Seconds a drawn gun takes to come up, and until it can fire: quick, since a switch is most often made on the run.
const DRAW_TIME=.3,DRAW_FIRE=.15;
// step (Q): walk that way to the next gun carried. Without it the index is taken as given and must be carried.
// The gun picker (gunpicker.js) over the rounds. It rolls after weaponIndex however that changes; a swipe on a phone
// (controls.js) turns it by hand and asks for the gun it stops on. While it turns, the name and rounds are those of the
// gun passing the middle. A car's driver sees only the one-handed guns (canHold).
const gunList=()=>weaponDefs.map((w,i)=>i).filter(i=>canHold(i));
const gunPicker=window.HollowGunPicker?HollowGunPicker.create({el:$('gunDial'),ticks:$('gunTicks'),keys:weaponDefs.map((w,i)=>'1234567890-'[i]||'='),
  onPick:i=>{if(state==='play'&&canHold(i))selectWeapon(i);updateHUD();},
  onPass:byHand=>{sDialTick();if(byHand)controls?.haptic('tick');}}):null;
// The guns carried, the one in hand, and which are out of rounds altogether.
function syncPicker(){gunPicker?.sync(gunList(),weaponIndex,weapons.map((r,i)=>i===weaponIndex?!mag&&!reserve&&!infiniteAmmo():!r.mag&&!r.reserve&&weaponDefs[i].id!=='pistol'));}
function gunReadout(){
  const i=gunPicker&&owned[gunPicker.reading]?gunPicker.reading:weaponIndex,w=weaponDefs[i],held=i===weaponIndex,m=held?mag:weapons[i].mag,r=held?reserve:weapons[i].reserve,endless=w.id==='pistol';
  put($('weaponName'),'text',w.name);put($('magTxt'),'text',String(m));put($('resTxt'),'text','/ '+(endless?'∞':r));put($('magTxt'),'color',m===0?'var(--hp-bad)':!endless&&m<=Math.ceil(w.capacity*.25)?'var(--hp-warn)':'');
}
function selectWeapon(index,step,force){
  if(!force&&(downRec&&downRec.down||carryPeer&&!carryVeh))return;
  const n=weaponDefs.length;index=(index+n)%n;
  if(step)for(let k=0;k<n&&!canHold(index);k++)index=(index+step+n)%n;
  if(!canHold(index)||index===weaponIndex)return;
  weapons[weaponIndex].mag=mag;weapons[weaponIndex].reserve=reserve;
  gun.visible=false;weaponIndex=index;gun=weaponModels[index];gunMag=gun.userData.magazine;muzzleFlash=gun.userData.muzzleFlash;
  mag=weapons[index].mag;reserve=weapons[index].reserve;reloadT=0;fireT=DRAW_FIRE;gunKick=0;flashT=0;semiFired=false;shotT=9;weaponAudio?.equip(weaponDefs[index].id);
}

/* ---------- touch aim help (aimassist.js) ---------- */
// On touch only, and only with Aim assist on: a drag over a creature turns more slowly, and firing or aiming eases
// the view onto the nearest creature in a small cone that the survivor can see. Never on a mouse, never through walls.
const AIM=window.HollowAimAssist||null,aimTargets=[],aimPool=[];let aimSel=null,aimScanT=0;
function aimHelpOn(){return !!AIM&&preferences.aimAssist&&state==='play'&&!!(controls?controls.touch:IS_TOUCH)&&!P.hidden&&!cinematic();}
function aimClear(x0,y0,z0,x1,y1,z1){
  const dx=x1-x0,dy=y1-y0,dz=z1-z0,d=Math.hypot(dx,dy,dz);
  for(let s=.35;s<d-.45;s+=.35){const k=s/d;if(blocksRay(x0+dx*k,y0+dy*k,z0+dz*k))return false;}
  return true;
}
function aimAdd(pos,stats,fly){
  if(aimTargets.length>=48)return;
  const t=aimPool[aimTargets.length]||(aimPool[aimTargets.length]={x:0,y:0,z:0,r:0});
  t.x=pos.x;t.z=pos.z;t.y=(pos.y||0)+(fly?0:stats.height*.6);t.r=stats.radius;aimTargets.push(t);
}
function aimScan(){
  aimTargets.length=0;
  if(isEclipse()){for(const e of eclipseWorld.enemies())if(!e.dead&&e.state!=='rise'&&e.stats)aimAdd(e.pos,e.stats,!!(e.K&&e.K.fly));}
  else if(isOssuary()){for(const e of ossuaryLevel().enemies())if(e.hp!==undefined&&e.stats&&e.state!=='down')aimAdd(e.pos,e.stats,false);}
  else if(isHeart()){for(const e of heartLevel().enemies())if(e.hp!==undefined&&e.stats)aimAdd(e.pos,e.stats,false);}
  else if(isCity()){for(const e of cityLevel().enemies())if(e.hp!==undefined&&e.stats&&e.state!=='down')aimAdd(e.pos,e.stats,false);}
  for(const m of monsters)if(!m.dead&&!m.dormant&&m.hang<=.3&&m.g&&m.g.visible&&m.stats)aimAdd(m.pos,m.stats,false);
  // The Follower: its head, the only part worth aiming at.
  if(nem&&nem.g.visible&&!nem.dead&&nem.skin?.body.headBone){nem.skin.body.headBone.getWorldPosition(_nemAim);aimAdd(_nemAim,nem.stats,true);}
}
const _nemAim=new THREE.Vector3();
// The creature under the help this frame, or null. The scan runs ten times a second; sight lines only for the pick.
function aimPick(){
  const c=atWheel()?camera.position:null,ex=c?c.x:P.pos.x,ey=c?c.y:P.pos.y+P.eye,ez=c?c.z:P.pos.z,view={x:ex,y:ey,z:ez,yaw:P.yaw,pitch:P.pitch};
  if(simulationTime-aimScanT>.1||simulationTime<aimScanT){aimScanT=simulationTime;aimScan();}
  for(let tries=0;tries<3;tries++){
    const sel=AIM.pick(view,aimTargets,aiming);if(!sel)return null;
    const t=aimTargets[sel.index];if(aimClear(ex,ey,ez,t.x,t.y,t.z))return sel;
    aimTargets.splice(sel.index,1);
  }
  return null;
}
function touchFriction(){return aimSel?AIM.friction(aimSel):1;}
function touchAim(dt){
  if(!aimHelpOn()){aimSel=null;return;}
  aimSel=aimPick();
  if(!aimSel||!(mouseDown||aiming))return;
  const s=AIM.pull(aimSel,dt);P.yaw+=s.yaw;P.pitch=Math.max(-1.35,Math.min(1.35,P.pitch+s.pitch));
}

/* ---------- impacts ---------- */
const sparkTex=glowTex('rgba(255,240,200,1)','rgba(255,150,40,.6)');
const bloodTex=(()=>{const [c,x]=cv(64,64);for(let i=0;i<14;i++)blot(x,rnd(16,48),rnd(16,48),rnd(6,16),'rgba(90,0,0,.9)');return new THREE.CanvasTexture(c);})();
const puffs=[];
for(let i=0;i<20;i++){const blood=i%2===1;const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:blood?bloodTex:sparkTex,transparent:true,depthWrite:false,blending:blood?THREE.NormalBlending:THREE.AdditiveBlending}));
  sp.visible=false;sp.userData={blood,life:0};scene.add(sp);puffs.push(sp);}
function puff(p,blood){const sp=puffs.find(s=>!s.visible&&s.userData.blood===blood);if(!sp)return;sp.position.copy(p);sp.visible=true;sp.userData.life=blood?0.4:0.09;sp.userData.max=sp.userData.life;sp.scale.setScalar(blood?0.25:0.18);sp.material.opacity=1;}
// dt: real frame time; sdt: hitstop-scaled simulation time (blood hangs in the air with everything else).
function updatePuffs(dt,sdt=dt){for(const sp of puffs){if(!sp.visible)continue;sp.userData.life-=dt;if(sp.userData.life<=0){sp.visible=false;continue;}const k=sp.userData.life/sp.userData.max;sp.material.opacity=k;if(sp.userData.blood){sp.scale.setScalar(0.25+(1-k)*0.35);sp.position.y-=dt*0.3;}}
  gore.setQuality(qualityLevel);gore.setEffects(preferences.effects);
  // Wounds ride their joints: wounded creatures get this frame's pose before the gore follows it.
  for(const m of monsters)if(m.gored&&m.g.visible)m.g.updateMatrixWorld(true);
  gore.update(sdt);
  laserFX.setQuality(qualityLevel);laserFX.setEffects(preferences.effects);laserFX.update(sdt);laserFlashT=Math.max(0,laserFlashT-dt);
  if(arsenal){arsenal.setQuality(qualityLevel);arsenal.setEffects(preferences.effects);flareEvents(arsenal.update(sdt,camera.position));}
  if(ordnance){ordnance.setQuality(qualityLevel);ordnance.setEffects(preferences.effects);applyOrdnance(ordnance.update(sdt,ORDNANCE_CTX));}
  updateFoeBurn(sdt);
  if(vehicles){vehicles.setQuality(qualityLevel);if(thrown.length)throwBodies(sdt);if(drives())vehicles.update(sdt,{driven:ride&&ride.seat===0?ride.id:null,world:RIDE_WORLD,night:openLevel().darkness>.3,aimPitch:P.pitch,eye:camera.position,land:rideLands});}
  shopStep(dt);
  if(ride)updateEngine(vehicles&&vehicles.get(ride.id));
  updateBurning(sdt);
  hurtFX.update(dt);
}

/* ---------- hits: regions, gore, getting hurt ---------- */
// Where a round lands (hitzones.js), what it leaves on the creature and the floor (gore.js: wounds ride the joint group
// they were shot into, everything else lives in world space), and what a creature's blow does to the survivor
// (hurtfx.js: the camera, the legs, the ears and the blood on the screen). Every number comes from the gun's stats.
const HZ=window.HollowHitZones;
const gore=window.HollowGore.create({THREE,scene,quality:qualityLevel,effects:preferences.effects,blocks:blocksRay,floorY:0,ceiling:H});
const hurtFX=window.HollowHurtFX.create({root:$('hud'),document,effects:preferences.effects,motion:preferences.motion});
// The laser burst (laser.js): G sends beams out of the survivor on every side that cut down every creature within LZ.range
// m (systems.js) the walls do not shield. A run starts with LZ.start charges; more lie along each floor's corridors
// (laserPickups, walk over). laserBlasts: bursts still cutting, the survivor's own or a co-op partner's.
const LZ=RULES.LASER,HL=window.HollowLaser,laserFX=HL.create({THREE,scene,quality:qualityLevel,effects:preferences.effects}),laserGroup=new THREE.Group();
scene.add(laserGroup);
let lasers=LZ.start,laserPickups=[],laserBlasts=[],laserCD=0,laserFullT=0,laserFlashT=0,laserLast=null;
const _hitRay=new THREE.Raycaster(),_hitList=[],_hitV=new THREE.Vector3(),_hitBack=new THREE.Vector3();
const _meshHit={object:null,point:new THREE.Vector3(),normal:new THREE.Vector3(),distance:0},_hzc={};
let shotStamp=0,lastShot=null,hurtSlowT=0,hurtSlowDur=1,hurtSlowF=1,hurtPulse=1,hurtSeed=0,hurtLast=null;
function shownIn(o,top){for(let p=o;p;p=p.parent){if(!p.visible)return false;if(p===top)return true;}return true;}
// The first visible mesh of creature m along the ray (o, d) within `far`: object, point and outward face normal.
function meshHit(m,o,d,far,out){
  _hitRay.set(o,d);_hitRay.near=0;_hitRay.far=far;_hitRay.camera=camera;_hitList.length=0;
  _hitRay.intersectObject(m.g,true,_hitList);
  for(const h of _hitList){
    if(!h.object.isMesh||h.object.userData.hollowLoose||!shownIn(h.object,m.g))continue;
    out.object=h.object;out.point.copy(h.point);out.distance=h.distance;
    if(h.face)out.normal.copy(h.face.normal).transformDirection(h.object.matrixWorld);else out.normal.copy(d).negate();
    if(out.normal.dot(d)>0)out.normal.negate();
    _hitList.length=0;return true;
  }
  _hitList.length=0;return false;
}
// The region of a mesh hit: the nearest named joint above it, else the torso split by height in the model's frame.
function meshRegion(m,object,point){
  for(let p=object;p&&p!==m.g;p=p.parent){const r=HZ.jointRegion(p.name);if(r)return r;}
  _hitV.copy(point);m.g.worldToLocal(_hitV);
  return HZ.torsoRegion(m.kind,m.stats,_hitV.y,_hitV.z);
}
// Phase 1 of fire() for one pellet on creature m (cylinder entry `distance`): region, damage, entry and exit points, and
// the creature's running tally for this shot (its simulated health lets later pellets pass through a body this shot
// already killed).
function tracePellet(m,best,distance,wallDistance,w){
  if(m.hitStamp!==shotStamp){
    m.hitStamp=shotStamp;m.g.updateMatrixWorld(true);
    m.shot={hp:m.hp,damage:0,force:0,strength:0,knockX:0,knockZ:0,stagger:0,maxPellet:0,head:false,heavyHead:false,distance,
      tally:{head:0,neck:0,chest:0,gut:0,armL:0,armR:0,legL:0,legR:0},side:0,kill:null,top:null,pellets:0};
  }
  const s=m.shot,rec={m,dir:_d.clone(),origin:_o.clone(),point:_o.clone().addScaledVector(_d,Math.max(0,distance-.04)),normal:_d.clone().negate(),object:null,
    region:'chest',headshot:false,distance,wallDistance,damage:0,exit:null,imp:null,y:best.y};
  if(meshHit(m,_o,_d,wallDistance,_meshHit)){
    rec.object=_meshHit.object;rec.point.copy(_meshHit.point);rec.normal.copy(_meshHit.normal);rec.distance=_meshHit.distance;
    rec.region=meshRegion(m,_meshHit.object,_meshHit.point);
  }else if(m.dormant)rec.region=HZ.layRegion(m.kind,best.lay,(_d.x*Math.cos(m.yaw)-_d.z*Math.sin(m.yaw))<0?-1:1);
  else{
    const g=m.g;
    rec.region=HZ.classify({kind:m.kind,stats:m.stats,x:m.pos.x,z:m.pos.z,yaw:m.yaw,ox:_o.x,oy:_o.y,oz:_o.z,dx:_d.x,dy:_d.y,dz:_d.z,
      pose:{x:g.position.x,y:g.position.y,z:g.position.z,pitch:g.rotation.x,yaw:g.rotation.y,roll:g.rotation.z}},_hzc);
  }
  // A body on the floor is never a headshot (the old rule for sleepers).
  if(m.dormant&&(rec.region==='head'||rec.region==='neck'))rec.region='chest';
  rec.headshot=rec.region==='head';
  rec.damage=HZ.damage(w,rec.region,distance,m.kind,m.stats);
  rec.imp=HZ.impact(w,{region:rec.region,dealt:rec.damage,distance,kind:m.kind,stats:m.stats},{});
  // Exit wound: back along the shot from beyond the body, the last surface the round leaves through.
  if(rec.imp.exit>0&&rec.object){
    const span=m.stats.radius*2+1.4;_hitV.copy(rec.point).addScaledVector(_d,span);_hitBack.copy(_d).negate();
    if(meshHit(m,_hitV,_hitBack,span,_meshHit)&&span-_meshHit.distance>.03)rec.exit={point:_meshHit.point.clone(),normal:_meshHit.normal.clone(),object:_meshHit.object};
  }
  s.hp-=rec.damage;s.damage+=rec.damage;s.tally[rec.region]+=rec.damage;s.force+=rec.imp.force;s.strength+=rec.imp.strength;s.pellets++;
  const h=Math.hypot(_d.x,_d.z)||1;s.knockX+=_d.x/h*rec.imp.knock;s.knockZ+=_d.z/h*rec.imp.knock;
  s.stagger=Math.max(s.stagger,rec.imp.stagger);s.maxPellet=Math.max(s.maxPellet,rec.damage);s.distance=Math.min(s.distance,distance);
  if(rec.headshot){s.head=true;if(rec.damage>=1.5)s.heavyHead=true;}
  s.side+=(rec.region==='armL'||rec.region==='legL'?-1:rec.region==='armR'||rec.region==='legR'?1:0);
  if(!s.top||rec.damage>s.top.damage)s.top=rec;
  if(s.hp<=0&&!s.kill)s.kill=rec;
  return rec;
}
// Phase 2 for one pellet: the wound, its exit and spray, back-spatter, the bleed it adds, the flesh sound.
// k: the pellet's place in the shot (a blast's pellets share their mist).
function playPellet(rec,w,k){
  const m=rec.m,imp=rec.imp,d=rec.dir,p=rec.point,spread=w.pellets>1;
  if(!atm)puff(p,true);else if(!spread||k%2===0)atm.blood(p.x,p.y,p.z,{dir:d,amount:spread?.45:Math.min(1.5,.6+.35*imp.blood)});
  if(rec.object){gore.wound(m,{root:m.g,object:rec.object,point:p,normal:rec.normal,size:imp.wound});m.gored=true;}
  // Back-spatter toward the shooter (a blast's pellets share it).
  if(!spread||k%3===0)gore.spray(p.x,p.y,p.z,-d.x,.25-d.y*.3,-d.z,{amount:.1+.1*imp.blood,reach:.45+.15*imp.force,cone:.55});
  if(imp.exit>0){
    const e=rec.exit,q=e?e.point:p;
    if(e){gore.wound(m,{root:m.g,object:e.object,point:q,normal:e.normal,kind:'exit',size:imp.exit});m.gored=true;}
    gore.spray(q.x,q.y,q.z,d.x,d.y+.05,d.z,{amount:Math.min(4,.6+imp.blood*1.2),reach:imp.reach,cone:.2});
    // Where the round's path meets the wall within the spray's reach: the blowout stain, bigger and darker close up.
    const gap=rec.wallDistance-rec.distance;
    if(rec.wallDistance<48&&gap<imp.reach+.4){
      const at=rec.wallDistance-.03,x=rec.origin.x+d.x*at,y=rec.origin.y+d.y*at,z=rec.origin.z+d.z*at;
      if(y>.08&&y<H-.08){
        const alongX=blocksRay(x+Math.sign(d.x)*.1,y,z),alongZ=blocksRay(x,y,z+Math.sign(d.z)*.1);
        const nx=alongX&&(!alongZ||Math.abs(d.x)>=Math.abs(d.z))?-Math.sign(d.x):0,nz=nx?0:-Math.sign(d.z)||1;
        const size=(.3+.14*Math.min(3,imp.blood))*Math.max(.5,Math.min(1.25,1.25-.6*gap/imp.reach));
        gore.wallSplat(x+nx*.025,y,z+nz*.025,nx,nz,size);
      }
    }
  }
  gore.bleed(m,m.g,Math.min(.7,.08+imp.blood*.14));
  dopaShotHit(m,rec.headshot,rec.distance);
  audioBullet(rec.point,rec,rec.distance,rec.wallDistance,imp);
}
// What a shot did to one creature as a whole: hitMonster with the region detail, then the kill's gore.
function strikeMonster(m,w,guest){
  const s=m.shot,lead=s.kill||s.top,d=lead.dir,killed=s.hp<=0;
  // Anything animated as another kind (a boss on a Warden's rig) resists flinching by its own mass.
  const resist=m.anim.kind===m.kind?1:Math.min(1,HZ.mass(m.kind,m.stats)/HZ.mass(m.anim.kind));
  const tally={...s.tally,force:s.force,distance:s.distance,killed,kind:m.kind,stats:m.stats,maxPellet:s.maxPellet,side:s.side};
  let v=HZ.verdict(w,tally,{});
  // The body reacts where the shot did the most harm (a blast to the legs buckles them even if one pellet strays higher);
  // the direction is the killing or heaviest pellet's. The Gravekeeper flinches (its rig's own heavy tuning) but is never
  // shoved or dropped to a knee: its attacks own where it stands.
  const legs=s.tally.legL+s.tally.legR,kneel=v.kneel&&!m.dormant&&!m.boss,region=v.region,shove=m.boss?0:1;
  const info={region,side:s.side<0?-1:1,dirX:d.x,dirZ:d.z,stagger:s.stagger,knockX:s.knockX*shove,knockZ:s.knockZ*shove,
    kneel,kneelSide:v.kneelSide,kneelTime:Math.min(2.4,1+.4*legs),deathForce:v.deathForce,gib:v.gib};
  const strength=Math.min(2,s.strength)*resist;
  m.hitRegion=region;m.lastHit={damage:s.damage,region,pellets:s.pellets,strength};
  if(guest){
    const k=monsters.indexOf(m);NET.dm[k]=(NET.dm[k]||0)+s.damage;m.stagger=Math.max(.2,s.stagger);
    m.anim.hit({dirX:d.x,dirZ:d.z,yaw:m.yaw,headshot:s.head,region,strength,side:info.side,kneel,kneelSide:v.kneelSide,kneelTime:info.kneelTime});
    return {v,killed:false};
  }
  hitMonster(m,s.damage,null,s.head,strength,info);
  if(m.dead!==killed){tally.killed=m.dead;v=HZ.verdict(w,tally,{});}
  if(m.dead)goreKill(m,v,lead);
  return {v,killed:m.dead};
}
function goreKill(m,v,lead){
  const u=m.g.userData,d=lead.dir,p=lead.point,f=v.deathForce,prof=HZ.profile(m.kind,m.stats);
  m.gored=true;
  if(v.gib&&u.head)gore.decapitate(m,m.g,u.head,{dir:d,force:1+f*.6,chunks:Math.max(6,v.chunks)});
  else if(v.jaw&&u.jaw){
    // Under a sculpted face the old jaw's meshes are hidden: show them on the piece that is torn away.
    const piece=gore.sever(m,m.g,u.jaw,{dir:d,force:.5+f*.4});
    if(piece&&m.face?.attached)piece.traverse(o=>{o.visible=true;});
  }
  if(v.sever&&u[v.sever])gore.sever(m,m.g,u[v.sever],{dir:d,force:1+f});
  if(v.chunks>0&&!v.gib)gore.chunks(p.x,p.y,p.z,d.x,d.y+.25,d.z,{count:v.chunks,speed:1.6+f,bone:.15});
  gore.bleed(m,m.g,1.2);
  gore.pool(m,m.g,{local:{x:0,y:prof.quad?prof.hip*.8:prof.hip,z:0},size:Math.min(1.4,.55+prof.radius*1.1),delay:m.dormant?.2:1.1,grow:6+3*Math.min(1,f)});
}
// Knockback and kneeling between frames (host and solo: guests take positions from the host).
function hitsStep(dt){
  if(NET.inGame&&NET.role!=='host')return;
  for(const m of monsters){
    if(m.dead||m.dormant){m.knockVX=m.knockVZ=0;m.kneelT=0;continue;}
    m.hitHeat=Math.max(0,(m.hitHeat||0)-dt*1.5);
    if(m.kneelT>0){
      // Down on one knee: it stays where it dropped, cannot strike or lunge until it is up.
      m.kneelT=Math.max(0,m.kneelT-dt);m.pos.x=m.kneelX;m.pos.z=m.kneelZ;m.g.userData.speed=0;
      m.lungeBoost=0;m.attackT=Math.max(m.attackT,.15);m.stagger=Math.max(m.stagger,.1);
    }
    const vx=m.knockVX||0,vz=m.knockVZ||0;
    if(vx*vx+vz*vz<1e-4){m.knockVX=m.knockVZ=0;continue;}
    m.pos.x+=vx*dt;m.pos.z+=vz*dt;resolve(m.pos,m.stats.radius);
    if(m.kneelT>0){m.kneelX=m.pos.x;m.kneelZ=m.pos.z;}
    const k=Math.exp(-dt*5);m.knockVX=vx*k;m.knockVZ=vz*k;
  }
}
function clearHits(m){gore.clear(m);m.gored=false;m.knockVX=m.knockVZ=0;m.kneelT=0;m.hitHeat=0;m.hitRegion=null;m.lastHit=null;}
// A new run, floor or co-op round: every creature's gore and the floors' blood go, and the survivor's hurt wears off.
function hitsReset(){gore.clear();for(const m of monsters)clearHits(m);hurtFX.clear();hurtSlowT=0;hurtPulse=1;hurtLast=null;lastShot=null;}
function hitsSummary(m){const a=m.anim.snapshot();return {region:m.hitRegion||null,heat:m.hitHeat||0,kneeling:(m.kneelT||0)>0,knock:Math.hypot(m.knockVX||0,m.knockVZ||0),
  last:m.lastHit||null,wounds:gore.woundsOf(m),gibbed:gore.headless(m),severed:gore.severed(m),
  anim:{heat:a.heat,kneeling:a.kneeling,kneel:a.kneel,limpL:a.limpL,limpR:a.limpR,fold:a.fold,deathForce:a.deathForce,gib:a.gib,region:a.region}};}
// QA: turns the survivor (where they stand) toward a visible point of creature m's `part` (a hitzones.js region, or
// 'torso' / 'leg' / 'arm' for either), one the shot's own tests would score as that part. Returns the point or null.
function aimAtPart(m,part){
  const u=m.g.userData,zone=r=>part==='torso'?r==='chest'||r==='gut':part==='leg'?r==='legL'||r==='legR':part==='arm'?r==='armL'||r==='armR':r===part;
  m.g.updateMatrixWorld(true);
  const eye=new THREE.Vector3(P.pos.x,P.pos.y+P.eye,P.pos.z),pts=[],dir=new THREE.Vector3(),v=new THREE.Vector3();
  const joints=part==='head'?[u.head]:part==='neck'?[u.neck]:part==='leg'?[u.legL,u.legR]:part==='arm'?[u.armL,u.armR]:u[part]&&part!=='torso'?[u[part]]:[m.g];
  for(const j of joints)if(j)j.traverse(o=>{if(!o.isMesh||o.userData.hollowLoose||!shownIn(o,m.g)||!o.geometry.attributes.position)return;const pos=o.geometry.attributes.position,step=Math.max(1,Math.floor(pos.count/60));
    for(let i=0;i<pos.count;i+=step){v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);pts.push(v.clone());}});
  if(!pts.length)return null;
  const c=pts.reduce((a,b)=>a.add(b),new THREE.Vector3()).multiplyScalar(1/pts.length);
  // Central points first, nudged toward the middle of the part so the round lands inside it rather than grazing it, and
  // preferably one whose ring of rays .012 rad out (an aimed automatic's spread) stays on the part too.
  pts.sort((a,b)=>a.distanceToSquared(c)-b.distanceToSquared(c));
  const side=new THREE.Vector3(),up=new THREE.Vector3(),ray=new THREE.Vector3();
  const steady=()=>{
    side.set(-dir.z,0,dir.x).normalize();up.crossVectors(side,dir);
    for(let k=0;k<8;k++){const a=k*Math.PI/4;ray.copy(dir).addScaledVector(side,.012*Math.cos(a)).addScaledVector(up,.012*Math.sin(a)).normalize();
      if(!meshHit(m,eye,ray,60,_meshHit)||!zone(meshRegion(m,_meshHit.object,_meshHit.point)))return false;}
    return true;
  };
  let first=null;
  for(const q of pts){
    const target=q.clone().lerp(c,.35);dir.copy(target).sub(eye).normalize();
    const ox=eye.x-m.pos.x,oz=eye.z-m.pos.z,a=dir.x*dir.x+dir.z*dir.z,b=2*(ox*dir.x+oz*dir.z),cc=ox*ox+oz*oz-m.stats.radius*m.stats.radius,disc=b*b-4*a*cc;
    if(a<1e-5||disc<0)continue;
    const at=(-b-Math.sqrt(disc))/(2*a),y=eye.y+dir.y*at;
    if(at<0||y<.06||y>m.stats.height)continue;
    if(!meshHit(m,eye,dir,60,_meshHit))continue;
    const region=meshRegion(m,_meshHit.object,_meshHit.point);
    if(!zone(region))continue;
    const hit={x:_meshHit.point.x,y:_meshHit.point.y,z:_meshHit.point.z,region,dir:dir.clone()};
    if(!first)first=hit;
    if(steady()){first=hit;break;}
  }
  if(!first)return null;
  P.yaw=Math.atan2(-first.dir.x,-first.dir.z);P.pitch=Math.asin(Math.max(-1,Math.min(1,first.dir.y)));
  delete first.dir;return first;
}

// A creature's blow that leaves the survivor standing: the view punched away from it and dropping as the legs buckle,
// the legs dragging, the ears ringing and dulled, blood thrown across the screen.
function hurtHit(m){
  const bearing=HollowHUDFX.bearing(P.pos.x,P.pos.z,P.yaw,m.pos.x,m.pos.z);
  const p=HollowHurtFX.plan({damage:m.stats.damage,health:P.health,max:100,bearing,kind:m.kind,effects:preferences.effects,motion:preferences.motion,seed:++hurtSeed});
  camFX.punch(p.jolt.x,p.jolt.y);camFX.addTrauma(p.jolt.trauma);camFX.land(p.jolt.stagger);
  hurtSlowT=hurtSlowDur=p.slow.time;hurtSlowF=p.slow.factor;hurtPulse=.7+.45*p.severity;
  hurtFX.setOptions({effects:preferences.effects,motion:preferences.motion});hurtFX.hit(p);
  audioHurt(p);
  hurtLast={kind:m.kind,style:p.style,severity:p.severity,heavy:p.heavy,jolt:p.jolt,slow:p.slow,ring:p.ring,muffle:p.muffle,splats:p.blood.splats.length,at:simulationTime};
}
// The survivor's speed multiplier while a blow still drags at the legs (held at its worst, then easing back).
function hurtSlow(dt){
  if(hurtSlowT<=0)return 1;
  hurtSlowT=Math.max(0,hurtSlowT-dt);
  return 1-(1-hurtSlowF)*Math.min(1,hurtSlowT/hurtSlowDur*1.5);
}

/* ---------- monster ---------- */
function makeMonster(kind){return HollowVisuals.makeMonster(THREE,kind);}
// Slots [0, active) of a floor hunt from the start; the next `sleepers` slots lie on the floor until disturbed.
const MAX_MON=20;let monCount=8;
const MONSTER_ORDER=['warden','stalker','crawler','shrieker','stalker','crawler','warden','shrieker','crawler','stalker','warden','shrieker',
  'crawler','stalker','crawler','stalker','shrieker','crawler','stalker','crawler'];
const monsters=[];
for(let i=0;i<MAX_MON;i++){const kind=MONSTER_ORDER[i],g=makeMonster(kind);g.visible=false;scene.add(g);
  monsters.push({g,kind,stats:RULES.MONSTERS[kind],pos:new THREE.Vector3(),yaw:0,state:'wander',path:[],repath:0,lastSeen:new THREE.Vector3(),lost:0,searchT:0,stepT:rnd(0,0.6),spotCD:0,hp:RULES.MONSTERS[kind].hp,dead:true,deadT:0,stagger:0,voiceT:rnd(2,6),stalkT:0,watchT:0,flank:i%2?1:-1,lungeT:0,lungeCD:0,lungeBoost:0,attackT:0,screamT:0,senseT:0,seenTarget:null,anim:HollowMonsterAnim.create(kind,{seed:i}),animYaw:0,watched:false,
    motor:CAI.createMotor(kind,RULES.MONSTERS[kind]),tgV:[0,0],plan:null,planI:0,listenT:0,dodgeT:0,
    dormant:false,sleep:0,rate:0,rouser:null,wakeIn:-1,riseT:0,stirred:false,lay:[0,0,0,0,0,0],layR:.36,roost:false,hang:0,crawlT:0,calm:0,
    recoilT:0,recoils:0,stillT:0,lurkT:0,lurkSeen:0,lurkFor:true,lurkBreath:0,vanishT:-1,stutAcc:0,stutHold:0,stutHeld:false,stutPos:new THREE.Vector3(),stutQ:new THREE.Quaternion(),glint:undefined});}
// Sculpted faces (heads.js) go on once their models arrive; a failure leaves the procedural heads.
const ASSET_QUERY=((document.currentScript&&document.currentScript.src)||'').match(/\?.*$/)?.[0]||'';
function faceFor(m,seed){if(window.HollowHeads){m.face=HollowHeads.create(THREE,m.g,m.kind,seed);m.face.attach();}return m;}
monsters.forEach(faceFor);
window.HollowHeads?.load(THREE).then(()=>{for(const m of monsters)m.face?.attach();});

/* ---------- state ---------- */
const keys={};
const P={pos:new THREE.Vector3(),vel:new THREE.Vector3(),velY:0,onGround:true,yaw:-Math.PI/2,pitch:0,stamina:1,exhausted:false,running:false,sprint:0,strafe:0,moving:false,health:100,armor:0,armorUsed:false,crouching:false,eye:EYE,hidden:false,noise:0,groundY:0,jumpBuffer:0,coyote:0,slide:0};
let aiming=false,semiFired=false,fireQueued=false,crouchHeld=false,sprintHeld=false,slideT=0,mapExpanded=false;
// CoD-style camera rig: pose is visual only (never moves P.pos). camIn is reused every frame.
const camFX=window.HollowCameraFX.create({seed:1337});
const camIn={speed:0,walkSpeed:PL.walk,runSpeed:PL.run,running:false,crouching:false,aiming:false,onGround:true,sliding:false,strafe:0,lookDX:0,lookDY:0,stamina:1,exhausted:false,danger:0,health:100,motion:true};
let camPrevYaw=0,camPrevPitch=0;
const touchMove={x:0,y:0};
let useHeld=false;// E (or USE) held down: reviving a partner at their grave
let state='menu',prevState='menu',torchOn=false,battery=1,elapsed=0,t=0,grace=0,danger=0,caughtT=0,ambientT=12,msgTimer=0;
let aiFrozen=false;   // QA only (HollowTest.freezeAI): monsters hold still for deterministic fixtures
const MAG=30;let mag=MAG,reserve=weaponDefs[0].reserve,fireT=0,reloadT=0,mouseDown=false,gunKick=0,flashT=0,gunOut=false,nearestD=99,caughtBy=null,stingerCD=0,mapT=0;
let visited=new Uint8Array(W*W),ammoBoxes=[];

// An open world left behind gives its memory back (it is made again behind the curtain if a run returns to it), and so does
// the engine (engine.mjs).
let lastWorld=null;
function leaveWorlds(){
  const here=levelWorld();for(const w of [eclipseWorld,ossuaryWorld,heartWorld,cityWorld])if(w&&w!==here&&w.free)w.free();
  if(lastWorld!==here&&!graphicsDown)renderer.forget?.(scene);lastWorld=here;
}
// The level after this one, while this one is played: an open world's files are only fetched (two of them do not fit on a
// phone at once), any other level is made ready.
function readyNext(){const next=FLOOR_LIST[nextFloor(floor)],w=!next?null:next.eclipse?eclipseLevel():next.ossuary?ossuaryLevel():next.heart?heartLevel():next.city?cityLevel():null;
  if(w)(w.ahead||w.load)();}
// The ward's look: the dark hemisphere/fog, the torch on and the rifle out.
function setHell(){
  dynamicWorld.visible=true;
  applyEnv(FLOOR().id==='b1'?window.HollowManor?ENV.manor:ENV.hell:ENV[FLOOR().id]||ENV.hell);document.body.dataset.floor=FLOOR().code;document.body.dataset.level=FLOOR().id;setOutdoor(!!FLOOR().outdoor&&!openLevel());
  document.body.classList.toggle('open-floor',!!openLevel());
  if(isEclipse()){eclipseLevel().show();eclipseWorld.keepSky();}else eclipseWorld?.hide();
  if(isOssuary()){ossuaryLevel().show();ossuaryWorld.keepSky();}else ossuaryWorld?.hide();
  if(isHeart()){heartLevel().show();heartWorld.keepSky();}else heartWorld?.hide();
  if(isCity())cityLevel().show();else cityWorld?.hide();
  leaveWorlds();weatherArrive();
  if(ownWorld()){levelWarmUntil=0;curtain=!!openLevel();setTimeout(warmLevel,0);}else curtain=false;
  view.style.filter='none';$('grain').style.opacity=preferences.effects?.027:0;$('vignette').style.opacity=.6;
  if(blackout)blackout.reset();
  torchOn=TORCH&&!openLevel();torch.visible=false;gunOut=true;gun.visible=true;
}
// count: creatures awake on arrival (slots [0,count)); sleepers: bodies on the floor in the slots after them.
// from: the cell creatures keep their distance from (the lobby, or just inside the exit for a survivor coming back).
function spawnMonsters(count,sleepers=0,from=[3,2]){
  count=Math.min(MAX_MON,count||8);
  const df=distField(from[0],from[1]),[ax,az]=center(from[0],from[1]),away=from[0]===3&&from[1]===2?PED:{x:ax,z:az};let max=0;for(const v of df)if(v>max)max=v;
  const cand=[];for(let z=0;z<W;z++)for(let x=0;x<W;x++){const v=df[z*W+x];if(v>Math.min(22,max*.3)&&x<W-1&&!specialRooms.some(r=>r.shelter&&RULES.insideRoom(r,x*S+S/2,z*S+S/2)))cand.push([x,z]);}
  for(let i=cand.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[cand[i],cand[j]]=[cand[j],cand[i]];}
  const chosen=[];
  for(const c of cand){if(chosen.every(o=>Math.abs(o[0]-c[0])+Math.abs(o[1]-c[1])>7))chosen.push(c);if(chosen.length===count)break;}
  while(chosen.length<count)chosen.push(cand[Math.floor(Math.random()*cand.length)]);
  monsters.forEach((m,i)=>{if(i>=count){m.dead=true;m.spawned=false;m.dormant=false;m.g.visible=false;return;}const [wx,wz]=center(chosen[i][0],chosen[i][1]);resetMonster(m,wx,wz,Math.random()*Math.PI*2);if(canRoost(m)){perch(m);m.hang=1;}});
  monCount=count+layBodies(count,Math.min(MAX_MON-count,sleepers),df,away);
}
function resetMonster(m,x,z,yaw){
  m.spawned=true;m.pos.set(x,0,z);m.yaw=yaw;m.state='wander';m.path=[];m.repath=0;m.lost=0;m.spotCD=0;m.hp=m.stats.hp;m.dead=false;m.deadT=0;m.stagger=0;m.attackT=0;m.screamT=0;m.senseT=0;m.seenTarget=null;m.heardTarget=null;
  m.voiceT=rnd(2,6);m.stepT=rnd(.2,.8);m.stalkT=0;m.watchT=0;m.lungeT=0;m.lungeCD=0;m.lungeBoost=0;m.watched=false;m.anim.reset();m.animYaw=m.yaw;
  m.dormant=false;m.sleep=0;m.rate=0;m.rouser=null;m.wakeIn=-1;m.riseT=0;m.shotDmg=0;clearHits(m);
  m.roost=false;m.hang=0;m.crawlT=0;m.calm=0;m.motor?.reset();m.plan=null;m.planI=0;m.listenT=0;m.dodgeT=0;if(m.tgV){m.tgV[0]=m.tgV[1]=0;}
  m.recoilT=0;m.recoils=0;m.stillT=0;m.lurkT=0;m.lurkSeen=0;m.vanishT=-1;m.stutAcc=0;m.stutHeld=false;
  m.g.position.copy(m.pos);m.g.rotation.set(0,m.yaw,0);m.g.visible=true;m.g.userData.speed=0;m.g.userData.eyeMat.color.setHex(m.g.userData.eyeColor||0xff2a14);
}
// Sleepers lie along corridor walls and between the furniture, mostly well away from the lobby, never in a refuge and
// never on top of a pickup; morgue rooms take a few more. Returns how many bodies found a place, in slots from `first`.
function layBodies(first,n,df,away=PED){
  if(n<=0)return 0;
  const cells=[];
  for(let z=1;z<W-1;z++)for(let x=1;x<W-2;x++){
    if(!openCell(x,z)||df[z*W+x]<=7)continue;
    const [wx,wz]=center(x,z);if(Math.hypot(wx-away.x,wz-away.z)<18)continue;
    const room=specialRooms.find(r=>RULES.insideRoom(r,wx,wz))||null;if(room&&room.shelter)continue;
    cells.push({x,z,wx,wz,room,rank:room&&room.type==='morgue'?0:1,r:Math.random()});
  }
  cells.sort((a,b)=>a.rank-b.rank||a.r-b.r);
  const used=[],near=(x,z)=>roomLoot.some(l=>Math.hypot(l.x-x,l.z-z)<3)||ammoBoxes.some(b=>Math.hypot(b.x-x,b.z-z)<2.4)||laserPickups.some(l=>Math.hypot(l.x-x,l.z-z)<2.4);
  let ci=0,placed=0;
  for(let i=first;i<first+n;i++){
    const m=monsters[i];let ok=false;
    while(!ok&&ci<cells.length){
      const c=cells[ci++];
      if(used.some(o=>Math.abs(o.x-c.x)+Math.abs(o.z-c.z)<(c.room&&o.room===c.room?2:3)))continue;
      if(c.room&&used.filter(o=>o.room===c.room).length>=(c.room.type==='morgue'?4:2))continue;
      const walls=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dz])=>cellWall(c.x+dx,c.z+dz));
      let x=c.wx+rnd(-.6,.6),z=c.wz+rnd(-.6,.6),yaw=Math.random()*Math.PI*2;
      if(walls.length){const [dx,dz]=walls[Math.floor(Math.random()*walls.length)];x=c.wx+dx*.8;z=c.wz+dz*.8;yaw=(dx?0:Math.PI/2)+rnd(-.2,.2);}
      if(near(x,z)||!movementClear(x,z,x,z,m.stats.radius))continue;
      for(const turn of [0,Math.PI]){
        resetMonster(m,x,z,yaw+turn);layDown(m,i);
        if([0,2,4].every(k=>movementClear(m.lay[k],m.lay[k+1],m.lay[k],m.lay[k+1],.18))){ok=true;break;}
      }
    }
    if(!ok){m.dead=true;m.spawned=false;m.dormant=false;m.g.visible=false;break;}
    used.push(cells[ci-1]);placed++;
  }
  for(let i=first+placed;i<MAX_MON;i++){const m=monsters[i];m.dead=true;m.spawned=false;m.dormant=false;m.g.visible=false;}
  return placed;
}
const LAY_IN={speed:0,state:'wander',lunge:0,stagger:0,turn:0,watched:false,effects:false,dead:true};
// Puts a creature on the floor as if it had died there (falling forward or back by slot, so co-op peers agree), eyes
// dark. lay: three points along the body, for shots, contact and the torch.
function layDown(m,slot){
  m.dormant=true;m.state='sleep';m.sleep=0;m.rate=0;m.rouser=null;m.wakeIn=-1;m.riseT=0;m.stirred=false;m.senseT=Math.random()*.1;m.voiceT=rnd(3,10);
  m.g.userData.eyeMat.color.set(0x120000);m.g.userData.speed=0;
  const f=slot%2?1:-1;
  m.anim.reset();m.anim.die({dirX:Math.sin(m.yaw)*f,dirZ:Math.cos(m.yaw)*f,yaw:m.yaw});
  for(let k=0;k<45;k++)m.anim.update(.1,LAY_IN);
  HollowMonsterAnim.apply(m.g,m.anim.pose,m.pos.x,m.pos.z,m.yaw);
  const g=m.g,sx=Math.sin(g.rotation.y),sz=Math.cos(g.rotation.y),quad=m.kind==='crawler';
  const dir=quad?1:Math.sin(g.rotation.x)<0?-1:1,h=m.stats.height;
  m.lay=(quad?[-.4,0,.4]:[.18*h,.45*h,.72*h]).flatMap(a=>[g.position.x+sx*a*dir,g.position.z+sz*a*dir]);
  m.layR=quad?.45:.36;
}
function layDistance(m,x,z){const l=m.lay;return Math.min(Math.hypot(l[0]-x,l[1]-z),Math.hypot(l[2]-x,l[3]-z),Math.hypot(l[4]-x,l[5]-z));}
function hideMonsters(){if(nem){nem.g.visible=false;nemBrain?.banish(30);nemNet=null;}monsters.forEach(m=>{m.g.visible=false;m.spawned=false;m.dead=true;m.dormant=false;m.roost=false;m.hang=0;m.riseT=0;m.wakeIn=-1;});stopAudio(state==='dead');}
// A kit is everything the survivor carries between floors: health, the guns found so far and their rounds, decoys, laser
// charges and the torch battery. A new run gets the starting kit: full health and the sidearm alone.
// The M9 sidearm never runs dry: reloads always refill it and its reserve is never spent.
const infiniteAmmo=()=>weaponDefs[weaponIndex].id==='pistol';
// Things carried from one level to the next (the kit's items): short ids such as 'eclipse-shard'. No level hands one
// out at the moment; the kit keeps the slot so saves and co-op carry whatever a level gives.
let carried=[];
// The run's score less the money there is: what the store took, and (below zero) what the player brought along from earlier
// games (wallet.js). The score itself never falls; money is score minus spent (purse).
let spent=0;
const cleanSpent=v=>Math.floor(finiteNumber(v,0,-1.1e9,1.1e9)),purse=()=>runScore().points-spent;
function showScore(){if(STORE)hud.score(Math.max(0,purse()));else if(scoreBase.points>0||streak.snapshot().points>0)hud.score(runScore().points);}
const cleanItems=v=>Array.isArray(v)?[...new Set(v.filter(i=>typeof i==='string'&&/^[a-z0-9-]{1,32}$/.test(i)))].slice(0,8):[];
const carries=id=>carried.includes(id);
function carry(id){if(typeof id!=='string'||carries(id)||!/^[a-z0-9-]{1,32}$/.test(id))return false;carried=cleanItems([...carried,id]);return true;}
window.HollowCarry=Object.freeze({has:carries,add:carry,list:()=>carried.slice()});
function freshKit(){
  const has=weaponDefs.map(w=>RULES.STARTING_WEAPONS.includes(w.id));
  return {health:100,armor:0,armorUsed:false,owned:has,weapons:weaponDefs.map((w,i)=>has[i]?{mag:w.capacity,reserve:w.reserve}:{mag:0,reserve:0}),weapon:Math.max(0,has.indexOf(true)),decoys:STORE?0:3,lasers:STORE?0:LZ.start,battery:1,items:[],grenades:freshGrenades(),spent:0};
}
function currentKit(){
  weapons[weaponIndex]={mag,reserve};
  return {health:Math.max(1,P.health),armor:P.armor,armorUsed:P.armorUsed,owned:owned.slice(),weapons:weapons.map(w=>({mag:w.mag,reserve:w.reserve})),weapon:stowedGun>=0?stowedGun:weaponIndex,decoys,lasers,battery,items:carried.slice(),grenades:{...grenades},spent};
}
function resetSurvivor(kit){
  // The score so far is in scoreBase: this level's own starts from nothing.
  kit=kit||freshKit();streak.reset();downReset();healthTaken.clear();
  stopAudio();
  P.health=kit.health;P.armor=finiteNumber(kit.armor,0,0,100);P.armorUsed=!!kit.armorUsed;P.crouching=false;P.eye=EYE;P.hidden=false;P.noise=0;P.groundY=0;P.jumpBuffer=0;P.coyote=0;slideT=0;LOCO.reset();P.sprint=0;P.strafe=0;if(atm)atm.clear();if(gunFx)gunFx.clear();burstN=0;recoilOwed=0;spreadBloom=0;fxKill=fxFlash=0;damageT=0;stingerCD=0;aiming=false;semiFired=false;crouchHeld=false;sprintHeld=false;touchMove.x=touchMove.y=0;
  for(const k in keys)keys[k]=false;
  weaponModels.forEach(g=>g.visible=false);owned=kit.owned.slice();weapons=kit.weapons.map(w=>({mag:w.mag,reserve:w.reserve}));weaponIndex=owned[kit.weapon]?kit.weapon:Math.max(0,owned.indexOf(true));
  gun=weaponModels[weaponIndex];gunMag=gun.userData.magazine;muzzleFlash=gun.userData.muzzleFlash;decoys=kit.decoys;battery=kit.battery;carried=cleanItems(kit.items);spent=cleanSpent(kit.spent);
  lasers=Math.floor(finiteNumber(kit.lasers,LZ.start,0,LZ.max));laserBlasts=[];laserCD=laserFlashT=0;laserFX.clear();
  if(arsenal)arsenal.clear();burning.length=0;meleeT=meleeCD=0;
  if(ordnance)ordnance.clear();foeBurn.length=0;grenades=cleanGrenades(kit.grenades);if(!(grenades[grenadeKind]>0))grenadeKind=GKINDS.find(k=>grenades[k]>0)||grenadeKind;grenadeCD=0;grenadeHeld=-1;jumpHeld=false;spinT=0;gunshipT=gunshipHeat=0;
  if(ride){ride=null;stopEngine();}
  stowedGun=-1;thrown.length=0;
  mag=weapons[weaponIndex].mag;reserve=weapons[weaponIndex].reserve;reloadT=0;fireT=.3;gunKick=0;mouseDown=false;fireQueued=false;flashT=0;hitMarkerT=0;setLight(muzzleLight,0);setLight(fpFlash,0);
  stowOwnedWeapons();
}
// A gun the survivor already carries is not lying on this floor (one not found yet stays until it is).
function stowOwnedWeapons(){for(const l of roomLoot)if(l.type==='weapon'){const has=!!owned[l.weapon];l.taken=has;l.g.visible=!has;}}
function takeWeapon(index,ammo){
  const w=weaponDefs[index];if(!w)return;
  weapons[weaponIndex]={mag,reserve};owned[index]=true;
  // A gun someone dropped holds just the rounds it was dropped with; a fresh find comes loaded with its spare.
  weapons[index]=ammo?{mag:ammo.mag,reserve:weapons[index].reserve+ammo.reserve}:{mag:w.capacity,reserve:weapons[index].reserve+w.reserve};
  if(index!==weaponIndex)selectWeapon(index);else{mag=weapons[index].mag;reserve=weapons[index].reserve;}
  playStinger('pickup','weapon');
  hud.banner('NEW WEAPON',{tone:'objective',kicker:w.name,duration:2.6});
}
// H: throw the gun in hand down in front of you, with its rounds, to pick up again with E. The sidearm stays.
let dropCount=0;
function dropWeapon(){
  if(STORE||state!=='play'||ride||downRec&&downRec.down)return;
  const index=weaponIndex,w=weaponDefs[index];
  if(!w||RULES.STARTING_WEAPONS.includes(w.id)||!owned[index])return;
  const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw),p={x:P.pos.x+fx*1.1,z:P.pos.z+fz*1.1};resolve(p,.35);
  if(!los(P.pos.x,P.pos.z,p.x,p.z)){p.x=P.pos.x;p.z=P.pos.z;}
  const loot=makeWeaponLoot(index,p.x,p.z,{id:'dropped'+(++dropCount)});
  loot.g.rotation.y=P.yaw;loot.ammo={mag,reserve};roomLoot.push(loot);
  owned[index]=false;weapons[index]={mag:0,reserve:0};mag=0;reserve=0;
  selectWeapon(index+1,1,true);
  sMetal(0,180,.12);showMsg(w.name.split(' · ')[0]+' dropped',1.6);
}
function newGame(){
  ownPause();if(NET.g)leaveRoom();NET.inGame=false;rigLights(false);runToken++;
  // A dark run started from the title starts on the route's first level, reusing the world the menu prebuilt and
  // warmed (warmPlayPipelines) when there is one.
  floor=START_FLOOR;scoreBase={points:0,kills:0};elapsed=0;LEVELS.clear();dramaSeen.clear();nemesisNewRun();
  if(!prebuiltSeed){worldSeed=1+Math.floor(Math.random()*2e9);buildMazeSeeded(worldSeed);}
  prebuiltSeed=0;startFloor(freshKit());
  if(droneGain)droneGain.gain.value=0.07;
}
// A run started on a later floor (the level picker): the starting kit plus every gun the floors before it hold. With the store
// it is what the player owns (wearOwned) and nothing more: money given for a start could be fetched again and again.
function startKit(index){
  const kit=freshKit();
  if(STORE)return kit;
  const before=ROUTE.includes(index)?ROUTE.slice(0,ROUTE.indexOf(index)):ROUTE.filter(i=>i<index);
  for(const i of before)for(const id of Object.keys(FLOOR_LIST[i].weapons||{})){
    const w=weaponDefs.findIndex(d=>d.id===id);
    if(w>=0&&!kit.owned[w]){kit.owned[w]=true;kit.weapons[w]={mag:weaponDefs[w].capacity,reserve:weaponDefs[w].reserve};}
  }
  return kit;
}
const startCarry=index=>index?{kit:startKit(index),score:{points:0,kills:0},elapsed:0,fresh:true}:null;
function pickedFloor(id){return Math.floor(finiteNumber(Number($(id)?.value),0,0,FLOOR_LIST.length-1));}
function fillFloorPickers(){
  for(const id of ['startFloor','coopFloor']){const sel=$(id);if(!sel||sel.options.length)continue;
    // Level 1, Level 2 ..: the run's own order, then the town as a night of its own (Who is alive?).
    [...ROUTE,...(CITY_INDEX>=0?[CITY_INDEX]:[])].forEach((i,n)=>{const f=FLOOR_LIST[i],o=document.createElement('option');o.value=String(i);o.textContent=TOWN_ON&&i===CITY_INDEX?f.name:`Level ${n+1}`;o.title=f.name;o.dataset.code=f.code;sel.appendChild(o);});
    sel.addEventListener('change',()=>{for(const other of ['startFloor','coopFloor'])if($(other)&&other!==id)$(other).value=sel.value;if(state==='menu'&&!$('coop').hidden)renderLobby();});}
}
fillFloorPickers();
// Play: the first level, or straight onto the picked floor with the guns found above it.
function newGameAt(index){
  if(index===START_FLOOR||!ROUTE.includes(index)&&index!==CITY_INDEX){newGame();return;}
  ownPause();if(NET.g)leaveRoom();NET.inGame=false;rigLights(false);runToken++;prebuiltSeed=0;
  scoreBase={points:0,kills:0};elapsed=0;LEVELS.clear();dramaSeen.clear();nemesisNewRun();
  enterFloor(index,startKit(index));
  if(droneGain)droneGain.gain.value=0.07;
}
// Everything after a floor's world is built: the kit, the survivor at the lobby pedestal, the creatures, a checkpoint.
// arrive: 'start' (at the entrance, as ever) or 'back' (come back up from the level after, just inside the way on).
function startFloor(kit,arrive='start'){
  settleQuality();resetSurvivor(wearOwned(kit,scoreBase.points));ownBegin();
  P.vel.set(0,0,0);P.velY=0;P.onGround=true;P.stamina=1;P.exhausted=false;camFX.reset();hitsReset();
  danger=0;ambientT=14;$('flash').style.opacity=0;sleepHint=false;wakeBannerT=wakeStingT=howlAt=-99;
  visited=new Uint8Array(W*W);
  setHell();P.pos.set(PED.x-.85,0,PED.z);P.yaw=Math.PI/2;P.pitch=0;
  const known=knownLevel(),back=arrive==='back',counts=known?HollowLevels.returnCounts(FLOOR()):{active:FLOOR().active,sleepers:FLOOR().sleepers};
  if(isEclipse()){const at=back?arrivalPoint():HollowEclipse.START;P.pos.set(at.x,0,at.z);P.yaw=at.yaw;hideMonsters();monCount=0;}
  else if(isOssuary()){const at=back?arrivalPoint():HollowOssuary.START;P.pos.set(at.x,0,at.z);P.yaw=at.yaw;hideMonsters();monCount=0;}
  else if(isHeart()){const at=HollowHeart.START;P.pos.set(at.x,0,at.z);P.yaw=at.yaw;hideMonsters();monCount=0;}
  else if(isCity()){const at=back?arrivalPoint():cityWorld.layout().START;P.pos.set(at.x,0,at.z);P.yaw=at.yaw;hideMonsters();monCount=0;}
  else{if(back){const at=arrivalPoint();P.pos.set(at.x,0,at.z);P.yaw=at.yaw;}spawnMonsters(counts.active,counts.sleepers,back?arrivalCell():[3,2]);}
  worldArrive='start';
  // The graveyard's and the catacomb's models are fetched while the level before them is played.
  readyNext();
  grace=tier().grace;state='play';
  setupBoss();checkpointBanner=!!FLOOR().outdoor;showBackMark();
  restoreLevel(known,back);
  checkpoint={floor,kit:copyKit(kit),elapsed,score:{...scoreBase},arrive,levels:LEVELS.save()};
  if(resumable(checkpoint))saveCampaign();
  showScore();
  nemesisEnter(arrive);dramaIntro(arrive);
}
// Builds floor `index` with a new layout and carries `kit` onto it (descending, a retry, Continue, QA).
// A level already visited this run is built again from its own seed.
function enterFloor(index,kit,seed,arrive='start'){
  floor=Math.max(0,Math.min(FLOOR_LIST.length-1,index|0));
  worldSeed=seed||LEVELS.seed(floor)||1+Math.floor(Math.random()*2e9);worldArrive=arriveMode(arrive);buildMazeSeeded(worldSeed);
  startFloor(kit,arrive);
}
/* ---------- connected levels ---------- */
// How Blood Eclipse or the town is built for this arrival (floor and worldSeed already set): 'back', its way on open (the sun
// free and the gate open; the helicopter waiting on its pad), coming back from the level after it, or coming in again once
// that was so; otherwise from the start.
function arriveMode(arrive){const r=LEVELS.get(floor);return (FLOOR().ossuary||FLOOR().city)&&(arrive==='back'||r&&r.seed===worldSeed&&r.open)?'back':'start';}
// This level as it is left: its seed, what was taken and read, and how far its way on got.
function snapshotLevel(){
  const ec=isEclipse()&&eclipseWorld,os=isOssuary()&&ossuaryWorld,open=os?ossuaryWorld.gateOpen:isCity()&&cityWorld?cityWorld.flown:exitOpen||!!(ec&&eclipseWorld.gateOpen);
  return {seed:worldSeed,fuses,powered:exitPowered,open,bossDead:!!FLOOR().boss&&exitOpen,eclipseDone:!!(ec&&eclipseWorld.gateOpen),
    loot:roomLoot.filter(l=>l.taken&&l.type!=='weapon').map(l=>l.id),boxes:ammoBoxes.map((b,i)=>b.taken?i:-1).filter(i=>i>=0),
    lasers:laserPickups.filter(l=>l.taken).map(l=>l.id),notes:[...readNotes]};
}
// The record of the level just built, if it is one this run has been on (built again from the same seed).
function knownLevel(){const r=LEVELS.get(floor);return r&&r.seed===worldSeed?r:null;}
// Where a survivor coming back stands: just inside the way on, looking back into the level.
function arrivalCell(){const z=W-2;return openCell(W-2,z)?[W-2,z]:[W-1,z];}
function arrivalPoint(slot=0){
  const side=[0,.8,-.8,1.6][Math.min(3,slot)];
  if(isEclipse()){const g=HollowEclipse.GATE;return {x:g.x+side*1.4,z:g.z+14+Math.abs(side),yaw:Math.PI};}
  if(isOssuary()){const b=HollowOssuary.BACK_ENTRY;return {x:b.x+side*1.2,z:b.z+Math.abs(side)*.6,yaw:b.yaw};}
  if(isCity()){const b=cityWorld.layout().back;return {x:b.x+side*1.2,z:b.z+Math.abs(side)*.6,yaw:b.yaw};}
  const [x,z]=center(...arrivalCell());return {x:x-Math.abs(side)*.6,z:z+side,yaw:Math.PI/2};
}
// Puts a remembered level back as it was left. Coming back through its way on, that way is open whatever was recorded.
// Returns whether anything was restored.
function restoreLevel(rec,back){
  if(!rec&&!back)return false;
  // The Eclipse comes back settled once it was survived (or the group came back through its gate); otherwise it starts again.
  if(isEclipse()){if(!back&&!(rec&&rec.eclipseDone))return false;eclipseLevel().settle();return true;}
  if(rec){
    const loot=new Set(rec.loot),lasers=new Set(rec.lasers);
    for(const l of roomLoot)if(l.type!=='weapon'&&loot.has(l.id)){l.taken=true;l.g.visible=false;}
    for(const i of rec.boxes){const b=ammoBoxes[i];if(b&&!b.taken){b.taken=true;b.g.visible=false;if(NET.inGame)NET.tk.push(i);}}
    for(const l of laserPickups)if(lasers.has(l.id)&&!l.taken){l.taken=true;l.g.visible=false;if(NET.inGame)NET.lk.push(l.id);}
    for(const id of rec.notes)readNotes.add(id);
  }
  // Blood Eclipse keeps its ammunition and laser charges taken; its gate was built open already if it had been opened
  // (arriveMode), and its mirrors and creatures are its own.
  if(isOssuary()||isHeart()||isCity())return true;
  const ex=rec?HollowLevels.exitOnReturn(rec,FLOOR()):{open:false};
  if(back||ex.open){
    for(const l of roomLoot)if(l.type==='fuse'){l.taken=true;l.g.visible=false;}
    exitPowered=true;exitRelease=0;exitOpen=true;{const gate=dynamicWorld.userData.gate;if(gate)gate.position.y=H*1.5;}
    if(FLOOR().boss&&boss){boss.act='gone';boss.g.visible=false;boss.dead=true;boss.spawned=false;}
  }
  fuses=roomLoot.filter(l=>l.type==='fuse'&&l.taken).length;
  return true;
}
// On The Eclipse the way back is a stone stair-head a few steps behind the start, going down to B1: two weathered
// posts, a lintel, an opening into the dark and a small lamp so it can be found at night. Built once, shown there only.
let backMark=null;
function showBackMark(){
  const on=isEclipse()&&prevFloor(floor)>=0;
  if(!backMark&&on){
    const stone=new THREE.MeshStandardMaterial({color:0x5d5a55,roughness:.95,metalness:0}),dark=new THREE.MeshBasicMaterial({color:0x050505});
    const lamp=new THREE.MeshBasicMaterial({color:0xffb45a});
    backMark=new THREE.Group();
    const post=new THREE.BoxGeometry(.38,2.5,.38);
    for(const x of [-1.15,1.15]){const m=new THREE.Mesh(post,stone);m.position.set(x,1.25,0);m.castShadow=m.receiveShadow=true;backMark.add(m);}
    const lintel=new THREE.Mesh(new THREE.BoxGeometry(2.8,.36,.5),stone);lintel.position.set(0,2.6,0);lintel.castShadow=true;backMark.add(lintel);
    const pit=new THREE.Mesh(new THREE.PlaneGeometry(1.9,2),dark);pit.rotation.x=-Math.PI/2;pit.position.set(0,.015,1.2);backMark.add(pit);
    const lip=new THREE.Mesh(new THREE.BoxGeometry(1.9,.1,.4),stone);lip.position.set(0,.05,.05);lip.receiveShadow=true;backMark.add(lip);
    const kerb=new THREE.BoxGeometry(.25,.3,2.2);for(const x of [-1.05,1.05]){const k=new THREE.Mesh(kerb,stone);k.position.set(x,.15,1.1);backMark.add(k);}
    const bulb=new THREE.Mesh(new THREE.SphereGeometry(.09,10,8),lamp);bulb.position.set(0,2.35,-.32);backMark.add(bulb);
    const B=HollowEclipse.BACK;backMark.position.set(B.x,0,B.z);
    scene.add(backMark);
  }
  if(backMark)backMark.visible=on;
}
// Back through the way in, to the level before: arriving just inside its way on, with everything carried.
function goBack(){
  const to=prevFloor(floor);
  if(state!=='play'||to<0)return;
  if(NET.inGame){coopLocalDone('back');return;}
  LEVELS.remember(floor,snapshotLevel());ownPause();
  scoreBase=runScore();const kit=currentKit(),prev=FLOOR_LIST[to];
  sThud(P.pos.x,1,P.pos.z,.7,50);
  transition(prev.code,prev.name,`${backText(prev)} Everything you carry comes with you.`,()=>enterFloor(to,kit,0,'back'),'Going back');
}
function copyKit(k){return {health:k.health,armor:k.armor||0,armorUsed:!!k.armorUsed,owned:k.owned.slice(),weapons:k.weapons.map(w=>({mag:w.mag,reserve:w.reserve})),weapon:k.weapon,decoys:k.decoys,lasers:k.lasers,battery:k.battery,items:cleanItems(k.items),grenades:cleanGrenades(k.grenades),spent:cleanSpent(k.spent)};}
// The score of the whole run: floors already cleared plus this floor's streak.
function runScore(){const own=streak.snapshot();return {kills:scoreBase.kills+own.kills,points:scoreBase.points+own.points};}
// Between floors: a black title card. It paints before the build holds the main thread, then stays up long enough to
// read (CARD_MS in all, and CARD_AFTER_MS past the build, while the new floor's first frames render behind it).
const CARD_MS=1600,CARD_AFTER_MS=700;
function transition(code,name,note,build,way){
  state='descend';releaseInput();stopAudio();
  $('descendCode').textContent=code;$('descendName').textContent=name;$('descendNote').textContent=note;
  $('descendWay').textContent=way||wayLabel(FLOOR_LIST.find(f=>f.code===code));
  showScreen('descend');const shown=performance.now();
  const run=()=>{
    if(state!=='descend')return;
    // A menu warm-up still compiling the old world (Continue right after loading) stops at its next step: wait for it.
    if(warming){setTimeout(run,50);return;}
    try{build();}catch(e){console.error('[The Hollow] Floor build failed:',e);openMenu();return;}
    state='descend';
    setTimeout(()=>{if(state!=='descend')return;state='play';if(document.hidden){pause();return;}showScreen(null);if(document.pointerLockElement!==canvas)lock();},
      Math.max(CARD_AFTER_MS,CARD_MS-(performance.now()-shown)));
  };
  setTimeout(run,90);
}
// How the way on, or back, reads on the card between floors.
const wayLabel=next=>next?.city?'Into the night':next?.outdoor?'Above ground':'Going down';
const backText=to=>to.city?'Back up the stair, to where the helicopter waits.':`Back the way you came, out by the ${to.exit}.`;
function wayText(next){
  const from=FLOOR().exit;
  if(next.city)return `Through the ${from}, and down the road into a town that somebody folded shut.`;
  if(isCity())return `The ${from} carries you out through the hole in the sky${next.ossuary?', and sets you down where a stair goes down to the floor of a sea that never fell':''}.`;
  if(next.ossuary)return `Through the ${from}, and down the pilgrims' stair to the floor of a sea that never fell.`;
  if(next.heart)return isOssuary()?`Through the ${from}, up the stair between the waters, and down into the cathedral under the hill.`:`Down the stair into the cathedral under the hill.`;
  if(isOssuary())return `Through the ${from}, and on into the night.`;
  return isEclipse()?`Through the ${from}, into the old garden.`:!next.outdoor?`Down through the ${from}.`:FLOOR().outdoor?`Through the ${from}, into the churchyard.`:`Up through the ${from}, into the open air.`;
}
function descend(){
  const to=nextFloor(floor);
  if(state!=='play'||NET.inGame||to<0)return;
  LEVELS.remember(floor,snapshotLevel());ownPause();
  scoreBase=runScore();const kit=currentKit(),next=FLOOR_LIST[to],from=FLOOR().exit;
  if(STORE)kit.health=100;
  sThud(P.pos.x,1,P.pos.z,.7,50);
  transition(next.code,next.name,`${wayText(next)} Everything you carry comes with you.`,()=>enterFloor(to,kit));
}
// Death below B1 goes back to the start of the floor with what the survivor carried down; money and things bought are the player's
// own and stay as they are.
function retryFloor(c){
  ownPause();if(NET.g)leaveRoom();NET.inGame=false;rigLights(false);runToken++;
  floor=c.floor;scoreBase={...c.score};elapsed=c.elapsed;const f=FLOOR();LEVELS.load(c.levels);nemesisResume();
  const back=c.arrive==='back';
  transition(f.code,f.name,back?'Back to where you came up onto this level, with what you carried.':'Back to the start of the floor, with what you carried down.',()=>enterFloor(c.floor,copyKit(c.kit),0,back?'back':'start'));
}
const LS_CAMPAIGN='hollow.campaign';
function saveCampaign(){
  if(!resumable(checkpoint))return;
  // v2: the level order of B1, The Eclipse, S1, S2, with the levels remembered so far (a v1 save counted other floors).
  try{localStorage.setItem(LS_CAMPAIGN,JSON.stringify({v:2,floor:checkpoint.floor,arrive:checkpoint.arrive==='back'?'back':'start',levels:checkpoint.levels||null,kit:checkpoint.kit,elapsed:checkpoint.elapsed,score:checkpoint.score,at:Date.now()}));}catch(e){}
}
function clearCampaign(){try{localStorage.removeItem(LS_CAMPAIGN);}catch(e){}checkpoint=null;}
// The saved checkpoint, checked field by field: it comes back from storage.
function savedCampaign(){
  let s=null;try{s=JSON.parse(localStorage.getItem(LS_CAMPAIGN)||'null');}catch(e){return null;}
  return s&&s.v===2?checkpointFrom(s):null;
}
function checkpointFrom(s){
  if(!s||typeof s!=='object'||!s.kit||typeof s.kit!=='object')return null;
  const fl=Math.floor(finiteNumber(s.floor,0,0,FLOOR_LIST.length-1)),arrive=s.arrive==='back'?'back':'start';if(!resumable({floor:fl,arrive}))return null;
  const levels=HollowLevels.create(FLOOR_LIST.length,ROUTE);levels.load(s.levels);
  const k=s.kit,has=weaponDefs.map((w,i)=>!!(Array.isArray(k.owned)&&k.owned[i])||RULES.STARTING_WEAPONS.includes(w.id));
  const kit={health:finiteNumber(k.health,100,1,100),armor:finiteNumber(k.armor,0,0,100),armorUsed:!!k.armorUsed,owned:has,
    weapons:weaponDefs.map((w,i)=>{const v=Array.isArray(k.weapons)&&k.weapons[i]||{};return {mag:Math.floor(finiteNumber(v.mag,0,0,w.capacity)),reserve:Math.floor(finiteNumber(v.reserve,0,0,999))};}),
    weapon:Math.floor(finiteNumber(k.weapon,1,0,weaponDefs.length-1)),decoys:Math.floor(finiteNumber(k.decoys,3,0,5)),lasers:Math.floor(finiteNumber(k.lasers,LZ.start,0,LZ.max)),battery:finiteNumber(k.battery,1,0,1),items:cleanItems(k.items),grenades:cleanGrenades(k.grenades),spent:cleanSpent(k.spent)};
  const score=s.score&&typeof s.score==='object'?s.score:{};
  return {floor:fl,arrive,levels:levels.save(),kit,elapsed:finiteNumber(s.elapsed,0,0,7200),score:{points:Math.floor(finiteNumber(score.points,0,0,1e6)),kills:Math.floor(finiteNumber(score.kills,0,0,999))}};
}
function updateContinue(){
  const b=$('continueBtn'),s=savedCampaign();if(!b)return;
  b.hidden=!s;if(s)b.textContent=`Continue ${FLOOR_LIST[s.floor].code}`;
}

/* ---------- audio ---------- */
let AC=null,playGate=null,gateOpen=false,master,worldBus=null,samples=null,hurtLP=null,hurtOut=null,noiseBuf,creatureAudio=null,playerAudio=null,weaponAudio=null,score=null,droneFilter,droneGain=null;
function initAudio(){
  if(AC){if(AC.state==='suspended')AC.resume();return;}
  try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){AC=null;return;}
  master=AC.createGain();master.gain.value=preferences.volume;hurtOut=playGate=AC.createGain();playGate.gain.value=0;playGate.connect(masterOut());hurtLP=AC.createBiquadFilter();hurtLP.type='lowpass';hurtLP.frequency.value=22000;hurtLP.Q.value=.5;master.connect(hurtLP);hurtLP.connect(hurtOut);
  noiseBuf=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  // horror drone
  droneFilter=AC.createBiquadFilter();droneFilter.type='lowpass';droneFilter.frequency.value=110;
  droneGain=AC.createGain();droneGain.gain.value=0;droneFilter.connect(droneGain);droneGain.connect(master);
  [36.7,37.1,55.2].forEach(f=>{const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=f;o.connect(droneFilter);o.start();});
  const air=noiseSrc(true),af=AC.createBiquadFilter();af.type='bandpass';af.frequency.value=260;af.Q.value=0.7;
  const ag=AC.createGain();ag.gain.value=0.25;air.connect(af);af.connect(ag);ag.connect(droneGain);air.start();
  worldBus=AC.createGain();worldBus.connect(master);samplesInit();
  creatureAudio=HollowAudio.create({context:AC,output:master,noiseBuffer:noiseBuf,samples,ears:qualityLevel==='low'?3:8});
  playerAudio=HollowPlayerAudio.create({context:AC,output:bodyOut(),noiseBuffer:noiseBuf,samples});
  weaponAudio=HollowWeaponAudio.create({context:AC,output:master,noiseBuffer:noiseBuf,samples});
  scoreInit();audioPlace();
}
function noiseSrc(loop){const s=AC.createBufferSource();s.buffer=noiseBuf;s.loop=!!loop;return s;}
function makePanner(ref,roll){const p=AC.createPanner();p.panningModel='HRTF';p.distanceModel='exponential';p.refDistance=ref||2;p.rolloffFactor=roll||1.3;p.maxDistance=60;p.connect(master);return p;}
function setPos(p,x,y,z){if(p.positionX){p.positionX.value=x;p.positionY.value=y;p.positionZ.value=z;}else p.setPosition(x,y,z);}
const _fw=new THREE.Vector3();
function updateListener(){
  if(!AC)return;const L=AC.listener;camera.getWorldDirection(_fw);const c=camera.position;
  if(L.positionX){L.positionX.value=c.x;L.positionY.value=c.y;L.positionZ.value=c.z;L.forwardX.value=_fw.x;L.forwardY.value=_fw.y;L.forwardZ.value=_fw.z;L.upX.value=0;L.upY.value=1;L.upZ.value=0;}
  else{L.setPosition(c.x,c.y,c.z);L.setOrientation(_fw.x,_fw.y,_fw.z,0,1,0);}
}
function env(g,now,a,peak,dec){g.gain.setValueAtTime(0.0001,now);g.gain.exponentialRampToValueAtTime(peak,now+a);g.gain.exponentialRampToValueAtTime(0.0001,now+a+dec);}
function fadeTo(g,v,time){if(!AC)return;const n=AC.currentTime;g.gain.cancelScheduledValues(n);g.gain.setValueAtTime(g.gain.value,n);g.gain.linearRampToValueAtTime(v,n+time);}
function sStep(vol,kind){
  if(!AC||recordedStep(vol,kind))return;const n=AC.currentTime,s=noiseSrc(),f=AC.createBiquadFilter(),g=AC.createGain();
  f.type='lowpass';f.frequency.value=kind==='carpet'||kind==='grass'?rnd(250,380):rnd(380,700);
  s.connect(f);f.connect(g);g.connect(master);env(g,n,0.006,vol,0.13);s.start(n,Math.random());s.stop(n+0.2);
  if(kind==='metal'&&Math.random()<0.5){const o=AC.createOscillator(),og=AC.createGain();o.type='triangle';o.frequency.value=rnd(380,520);o.connect(og);og.connect(master);env(og,n,0.002,vol*0.08,0.25);o.start(n);o.stop(n+0.3);}
}
function sThud(x,y,z,vol,freq){
  if(!AC)return;const n=AC.currentTime,p=makePanner(2.2,1.2);setPos(p,x,y,z);
  const s=noiseSrc(),f=AC.createBiquadFilter(),g=AC.createGain();f.type='lowpass';f.frequency.value=freq||200;s.connect(f);f.connect(g);g.connect(p);env(g,n,0.01,vol,0.28);s.start(n,Math.random());s.stop(n+0.4);
  const o=AC.createOscillator(),og=AC.createGain();o.frequency.setValueAtTime(70,n);o.frequency.exponentialRampToValueAtTime(35,n+0.25);o.connect(og);og.connect(p);env(og,n,0.01,vol*0.8,0.3);o.start(n);o.stop(n+0.4);
}
function sCreature(m,cue,volume=1){
  const kind=m.voiceKind||m.kind,id=sVoice(kind,cue,m.pos.x,cue==='step'?.15:m.stats.head,m.pos.z,cue==='step'?volume*(STEP_LEVEL[kind]||1):volume,m.nemesis?'follower':m.type);
  if(id!=null){vox(m).said[cue]=t;if(cue!=='step')m.voiceId=id;}
  return id;
}
function updateMonsterAudio(m,dt,moved){
  m.voiceT-=dt;
  if(m.voiceId!=null&&creatureAudio)creatureAudio.move(m.voiceId,m.pos.x,m.stats.head,m.pos.z);
  monsterVoice(m,dt);
}
// Creature footsteps, driven by the monster animation's foot plants (pose.footstep / pose.stepIntensity).
// sCreature applies I2's per-kind step weighting (STEP_LEVEL). I2: may refine the step volumes here.
function onMonsterFootstep(m,intensity){
  sCreature(m,'step',(m.state==='stalk'?.3:1)*(.45+.55*intensity));
  if((m.kind==='warden'||m.boss)&&state==='play'){const d=Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z),r=m.boss?16:9;if(d<r)camFX.addTrauma((m.boss?.2:.12)*(1-d/r));}
}
// One gun going by on the picker: a dry little click.
function sDialTick(){if(!AC||!noiseBuf)return;const n=AC.currentTime,s=noiseSrc(),f=AC.createBiquadFilter(),g=AC.createGain();f.type='bandpass';f.frequency.value=2900;f.Q.value=3.5;s.connect(f);f.connect(g);g.connect(master);env(g,n,.001,.09,.02);s.start(n,Math.random());s.stop(n+.04);}
function sClick(){if(!AC)return;const n=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.type='square';o.frequency.value=2400;o.connect(g);g.connect(master);env(g,n,0.002,0.06,0.03);o.start(n);o.stop(n+0.05);}
function sMetal(at,f,v){if(!AC)return;const n=AC.currentTime+at,o=AC.createOscillator(),g=AC.createGain();o.type='triangle';o.frequency.value=f;o.connect(g);g.connect(master);env(g,n,0.002,v,0.09);o.start(n);o.stop(n+0.15);
  const s=noiseSrc(),hf=AC.createBiquadFilter(),hg=AC.createGain();hf.type='highpass';hf.frequency.value=2500;s.connect(hf);hf.connect(hg);hg.connect(master);env(hg,n,0.001,v*0.8,0.04);s.start(n,Math.random());s.stop(n+0.08);}

function sWardSound(kind,x,z){
  if(!AC||preferences.volume===0)return;
  const now=AC.currentTime,p=makePanner(kind==='alarm'?5:3,.85);setPos(p,x,kind==='breath'?2.8:.8,z);
  const sources=[],nodes=[p],muffled=!los(P.pos.x,P.pos.z,x,z);
  const voice=(offset,frequency,duration,volume,noise)=>{
    const source=noise?noiseSrc(true):AC.createOscillator(),filter=AC.createBiquadFilter(),gain=AC.createGain();
    filter.type=noise?'bandpass':'lowpass';filter.frequency.value=muffled?Math.min(650,frequency):frequency;filter.Q.value=noise?1.7:.7;
    if(!noise){source.type='sine';source.frequency.setValueAtTime(frequency,now+offset);source.frequency.exponentialRampToValueAtTime(Math.max(30,frequency*.68),now+offset+duration);}
    source.connect(filter);filter.connect(gain);gain.connect(p);env(gain,now+offset,kind==='breath'?.45:.015,volume,duration);
    source.start(now+offset);source.stop(now+offset+duration+.5);sources.push(source);nodes.push(source,filter,gain);
  };
  if(kind==='steps'){for(let i=0;i<4;i++)voice(i*.68,130-i*9,.21,.26,true);}
  else if(kind==='pipe'||kind==='relay'){for(let i=0;i<(kind==='relay'?1:3);i++)voice(i*.41,kind==='relay'?180:410+i*39,.55,.16,false);}
  else if(kind==='alarm'){voice(0,510,.48,.19,false);voice(.65,390,.55,.16,false);}
  else if(kind==='scrape'){voice(0,1200,1.8,.14,true);voice(.18,172,1.3,.04,false);}
  else voice(0,830,2.2,preferences.effects?.13:.04,true);
  // Disconnect the whole transient graph when its final scheduled source ends.
  sources[sources.length-1].onended=()=>nodes.forEach(node=>node.disconnect());
}
// The ward's unseen noises, as they carry above ground (S1, S2).
const OUTDOOR_CAPTIONS=[
  {steps:'[Footsteps on the gravel, beyond the hedge.]',scrape:'[Something drags itself through the borders.]',pipe:'[A gate creaks somewhere in the dark.]',breath:'[Breathing, on the other side of the hedge.]',relay:'[A key turns. Something in the borders stirs.]'},
  {steps:'[Footsteps between the graves.]',scrape:'[Stone scrapes on stone, somewhere behind the wall.]',pipe:'[The bell rope creaks.]',breath:'[Breathing, under the ground.]',relay:'[A key turns. Something under the graves stirs.]'}];
function updateHorror(dt){
  captionT=Math.max(0,captionT-dt);if(captionT===0)captionText='';
  if(ownWorld())return;
  const events=horror.update(dt,{active:state==='play',threat:danger,sheltered:!!currentShelter(),fuses,powered:exitPowered,effects:preferences.effects});
  for(const event of events){
    const x=P.pos.x+Math.cos(event.bearing||P.yaw)*(event.distance||3),z=P.pos.z+Math.sin(event.bearing||P.yaw)*(event.distance||3);
    sWardSound(event.kind,x,z);
    if(captionT<=0){captionText=outdoorNow&&OUTDOOR_CAPTIONS[FLOOR().boss?1:0][event.kind]||event.caption;captionT=5;}
  }
}
function sAmbient(){
  if(!AC)return;const n=AC.currentTime,a=Math.random()*Math.PI*2,r=rnd(8,18);
  const x=P.pos.x+Math.cos(a)*r,z=P.pos.z+Math.sin(a)*r,kind=Math.random();
  if(kind<0.35){for(let k=0;k<3;k++)setTimeout(()=>sThud(x,1.5,z,0.35,500),k*rnd(260,420));}
  else if(kind<0.7){const p=makePanner(3,1);setPos(p,x,2,z);const o=AC.createOscillator(),f=AC.createBiquadFilter(),g=AC.createGain();
    o.type='sawtooth';o.frequency.setValueAtTime(rnd(90,140),n);o.frequency.linearRampToValueAtTime(rnd(60,110),n+2.5);f.type='bandpass';f.frequency.value=700;f.Q.value=6;
    o.connect(f);f.connect(g);g.connect(p);g.gain.setValueAtTime(0.0001,n);g.gain.exponentialRampToValueAtTime(0.25,n+0.8);g.gain.exponentialRampToValueAtTime(0.0001,n+2.6);o.start(n);o.stop(n+2.7);}
  else{const p=makePanner(1.5,1.2);setPos(p,x,1.6,z);const s=noiseSrc(),f=AC.createBiquadFilter(),g=AC.createGain();f.type='bandpass';f.frequency.value=2800;f.Q.value=5;
    s.connect(f);f.connect(g);g.connect(p);g.gain.setValueAtTime(0.0001,n);for(let k=0;k<10;k++)g.gain.linearRampToValueAtTime(rnd(0.02,0.14),n+0.12+k*0.14);g.gain.linearRampToValueAtTime(0.0001,n+1.7);s.start(n);s.stop(n+1.8);}
}

/* ---------- input ---------- */
// Keys physically down, by their own releases: a busy browser can mark a new press as a repeat, and it must not be lost.
const keysDown=new Set();
addEventListener('keydown',e=>{
  const fresh=!e.repeat||!keysDown.has(e.code);keysDown.add(e.code);
  if(e.target&&['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
  // A button still focused from the menu (Play, Resume) would take Space as a click: in play it gives the key up.
  if(e.target&&e.target.tagName==='BUTTON'){if(state!=='play')return;e.target.blur();}
  if(state==='play'&&['AltLeft','AltRight','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  keys[e.code]=true;
  if(fresh){
    const actions={KeyF:STORE&&!TORCH?'melee':'torch',KeyN:'melee',KeyR:'reload',KeyE:'interact',KeyQ:'weapon',KeyV:'decoy',KeyG:'laser',KeyB:STORE?'store':'melee',KeyM:'map',KeyX:'grenade',KeyZ:'gkind',KeyH:'drop',Space:'jump',Escape:'pause'};
    if(actions[e.code])inputAction(actions[e.code],true);
    const slotKey=/^Digit[1-9]$/.test(e.code)?Number(e.code.slice(-1)):e.code==='Digit0'?10:e.code==='Minus'?11:e.code==='Equal'?12:0;
    // In the store two numbers buy: the column, then the thing in it. In a vehicle, 1 to 4 pick the seat; on foot they pick the gun.
    if(shopOpen()&&slotKey>=1&&slotKey<=9){if(!e.ctrlKey&&!e.metaKey)e.preventDefault();shop.digit(slotKey);}
    else if(state==='play'&&ride&&slotKey>=1&&slotKey<=4)switchSeat(slotKey-1);
    else if(state==='play'&&slotKey){
      // Alt is crouch, and Alt with a number changes the browser's tab: in play the key is the game's.
      if(!e.ctrlKey&&!e.metaKey)e.preventDefault();
      // The guns from the twelfth on share the = key: each press draws the next of them carried.
      let i=slotKey-1;if(slotKey===12){const late=weaponDefs.map((w,k)=>k).filter(k=>k>=11&&canHold(k));i=late.find(k=>k>weaponIndex)??late[0]??11;}
      if(canHold(i))selectWeapon(i);
    }
    if(['KeyC','AltLeft','AltRight'].includes(e.code))inputAction('crouch',true);
    if(state==='spect'&&(e.code==='Space'||e.code==='Tab')){e.preventDefault();cycleSpect();}
    if(NET.g&&e.code==='KeyT')voiceChat?.toggleMic();
    if(NET.g&&e.code==='KeyY')voiceChat?.toggleSpeaker();
  }
},{passive:false});
addEventListener('keyup',e=>{keysDown.delete(e.code);if(e.code==='AltLeft'||e.code==='AltRight')e.preventDefault();keys[e.code]=false;if(e.code==='KeyE')inputAction('interact',false);if(e.code==='KeyX')inputAction('grenade',false);if(e.code==='Space')inputAction('jump',false);if(['KeyC','AltLeft','AltRight'].includes(e.code))inputAction('crouch',false);},{passive:false});
function look(dx,dy){if(state!=='play')return;const touch=controls?controls.touch:IS_TOUCH;const sensitivity=(touch?3.4/Math.max(320,innerWidth)*touchFriction():.0022)*preferences.sensitivity*(aiming?(GFX?GFX.aimSensitivity(camera.fov,.62):.62):1);P.yaw-=dx*sensitivity;P.pitch=Math.max(-1.35,Math.min(1.35,P.pitch-dy*sensitivity));}
addEventListener('mousemove',e=>{
  if(state!=='play'||document.pointerLockElement!==canvas)return;
  if(shopOpen())shop.move(e.movementX,e.movementY);else look(e.movementX,e.movementY);
});
addEventListener('mousedown',e=>{if(state==='play'&&document.pointerLockElement===canvas){if(e.button===0)inputAction('fire',true);if(e.button===2)inputAction('aim',true);}});
addEventListener('mouseup',e=>{if(e.button===0)inputAction('fire',false);if(e.button===2)inputAction('aim',false);});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
// Mouse wheel (gunwheel.js): down for the next gun carried, up for the one before; one notch, one gun, sprinting or not.
const gunWheel=window.HollowGunWheel.create();
addEventListener('wheel',e=>{
  if(state!=='play')return;e.preventDefault();
  const step=gunWheel(e,performance.now());if(step)selectWeapon(weaponIndex+step,step);
},{passive:false});
function inputAction(action,pressed){
  if(action==='pause'&&pressed){if(state==='pause')resume();else if(['play','spect'].includes(state)){pause();try{document.exitPointerLock();}catch(e){}}return;}
  if(pressed&&dramaSkip())return;
  if(action==='interact'){if(pressed&&!useHeld)useDownAt=performance.now();else if(!pressed&&useHeld&&state==='play')carryTap((performance.now()-useDownAt)/1000);}
  if(action==='interact')useHeld=!!pressed&&state==='play'&&!(downRec&&downRec.down);
  if(state!=='play'&&pressed)return;
  if(pressed&&handsBusy(action))return;
  // While the store is open the mouse is its own: a click buys, the other button closes it.
  if(shopOpen()&&(action==='fire'||action==='aim')){if(pressed){if(action==='fire')shop.press();else shopToggle(false);}return;}
  if(action==='fire'){mouseDown=pressed;if(pressed){semiFired=false;fireQueued=true;}}
  if(action==='aim')aiming=pressed;
  if(action==='sprint')sprintHeld=pressed;
  if(action==='jump')jumpHeld=!!pressed;
  // X: a tap throws the grenade in hand; held, it picks the next kind carried. Z picks the next kind too.
  if(action==='grenade'){if(pressed)grenadeHeld=0;else{if(grenadeHeld>=0&&grenadeHeld<.45)throwGrenade();grenadeHeld=-1;}return;}
  if(action==='gkind'){if(pressed)cycleGrenade();return;}
  if(action==='crouch'){if(pressed&&P.onGround&&LOCO.slide()){slideT=LOCO.state.slideT;P.crouching=true;P.stamina=LOCO.state.stamina;}crouchHeld=pressed;}
  if(!pressed)return;
  if(action==='jump')P.jumpBuffer=.16;
  if(action==='torch'&&state==='play'&&TORCH){if(battery>.01){torchOn=!torchOn;sClick();}else showMsg('0%',1.5);}
  if(action==='reload'&&state==='play')startReload();
  if(action==='weapon'&&state==='play')selectWeapon(weaponIndex+1,1);
  if(action==='interact')interact();
  if(action==='decoy')throwDecoy();
  if(action==='laser')fireLaser();
  if(action==='melee')meleeBash();
  if(action==='drop')dropWeapon();
  if(action==='seat')switchSeat();
  if(action==='store')shopToggle();
  if(action==='map'){mapExpanded=!mapExpanded;$('map').classList.toggle('expanded',mapExpanded);mapT=0;}
}
const controls=window.HollowControls?HollowControls.create({canvas,onAction:inputAction,onLook:look,onMove:(x,y)=>{touchMove.x=x;touchMove.y=y;},
  onGuns:(phase,x,t,side)=>gunPicker?.hand(phase,x,t,side),haptics:preferences.vibration,fullscreen:preferences.fullscreen}):null;
// On a phone, the tap that starts or resumes play also asks for the full screen (and, on Android, landscape).
function lock(){if(controls?controls.touch:IS_TOUCH){controls?.immersive();return;}try{const r=canvas.requestPointerLock();if(r&&r.catch)r.catch(()=>{});}catch(e){}}
function showScreen(id){renderRequested=true;if(id!==null&&shopOpen())shopToggle(false);['name','menu','pause','dead','win','coop','coopEnd','descend'].forEach(s=>$(s).hidden=s!==id);$('hud').hidden=!(id===null&&state==='play');
  // A button that closed its own screen keeps focus until the browser's next focus fix-up (a whole frame on slow GPUs),
  // and the key handler ignores buttons: release it now so the next key reaches the game.
  const f=document.activeElement;if(f&&f!==document.body&&f.closest('[hidden]')&&f.blur)f.blur();}
function resume(){initAudio();state=prevState;gateSound();showScreen(null);lock();resumeAudio();}

$('startDarkBtn')?.addEventListener('click',()=>{initAudio();newGameAt(pickedFloor('startFloor'));showScreen(null);lock();});
$('changeName').addEventListener('click',()=>openNameScreen());
$('winCopy').addEventListener('click',()=>copyCode($('winCode'),$('winCopy')));
$('menuCopy').addEventListener('click',()=>copyCode($('menuCode'),$('menuCopy')));
$('importForm').addEventListener('submit',async e=>{e.preventDefault();
  const msg=$('importMsg'),r=decodeResult($('importCode').value);
  if(!r){msg.textContent='That code isn’t valid. Ask the player to copy it again, all of it.';return;}
  const id='n_'+fnv(r.name.toLowerCase())+(r.mode==='coop'?'_coop':'');
  const cur=sharedRows&&sharedRows.find(x=>isRunOf(x,id)&&x.mode===r.mode);
  if(cur&&compareRuns(cur,r)<=0){msg.textContent=`${r.name} already has a better run on the board (${runSummary(cur)}).`;return;}
  try{await scoresCol.doc(id).set({name:r.name,time:r.time,kills:r.kills,score:r.score,mode:r.mode,partner:r.partner,escaped:r.escaped,at:r.at,uid:id,imported:true});
    msg.textContent=`Added ${r.name} — ${runSummary(r)}.`;$('importCode').value='';}
  catch(err){msg.textContent='The board didn’t accept it. Try again in a moment.';}});
$('nameForm').addEventListener('submit',async e=>{e.preventDefault();if($('nameSave').disabled)return;
  const v=$('playerName').value.replace(/\s+/g,' ').trim();
  if(v.length<2){$('nameErr').textContent='Use at least 2 characters.';$('playerName').focus();return;}
  let name=v.slice(0,18);
  if(WALLET){
    const typed=$('nameCodeRow').hidden||HollowWallet.keyOf(name)!==HollowWallet.keyOf(WALLET.name)?'':$('nameCode').value.trim();
    $('nameSave').disabled=true;const r=await ownEnter(name,typed);$('nameSave').disabled=false;
    if(!r.ok){
      if(r.taken)askCode();else $('nameErr').textContent=r.wrong?'That is not its code.':r.slow?'Too many tries. Wait a while.':'That name can\u2019t be used. Try another.';
      $(r.taken||r.wrong?'nameCode':'playerName').focus();return;
    }
    name=WALLET.name;
  }
  setName(name);$('nameErr').textContent='';openMenu();});
$('resumeBtn')?.addEventListener('click',resume);
$('pauseMenuBtn')?.addEventListener('click',async()=>{if(NET.g)await leaveRoom();hideMonsters();gunOut=false;weaponModels.forEach(g=>g.visible=false);torch.visible=false;openMenu();});
$('retryDark').addEventListener('click',e=>{e.stopPropagation();initAudio();if(resumable(checkpoint)){retryFloor(checkpoint);lock();return;}newGame();showScreen(null);lock();});
$('continueBtn').addEventListener('click',()=>{
  const s=savedCampaign();if(!s){updateContinue();return;}
  initAudio();retryFloor(s);lock();
});
$('deadMenuBtn').addEventListener('click',async e=>{e.stopPropagation();if(NET.g)await leaveRoom();hideMonsters();gunOut=false;weaponModels.forEach(g=>g.visible=false);torch.visible=false;openMenu();});
$('againBtn').addEventListener('click',()=>{initAudio();newGame();showScreen(null);lock();});
$('menuBtn').addEventListener('click',()=>openMenu());
canvas.addEventListener('click',()=>{if(state==='play'&&document.pointerLockElement!==canvas)lock();});
document.addEventListener('pointerlockchange',()=>{if(!(controls?controls.touch:IS_TOUCH)&&document.pointerLockElement!==canvas&&state==='play')pause();});
function releaseInput(){useHeld=false;for(const k in keys)keys[k]=false;mouseDown=false;fireQueued=false;aiming=false;crouchHeld=false;sprintHeld=false;touchMove.x=touchMove.y=0;P.jumpBuffer=0;P.running=false;}
addEventListener('blur',()=>{if(state==='play')pause();releaseInput();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(state==='play')pause();releaseInput();}});
// The pause menu's left side: which level this is and how the run stands.
function pauseReadout(){
  const f=FLOOR(),n=ROUTE.indexOf(floor)+1,score=runScore();
  $('pauseName').textContent=f.name;$('pauseCode').textContent=n?`Level ${n}`:'Paused';
  $('pauseRun').textContent=[fmtTime(elapsed).replace(/\.\d$/,''),`${score.kills} ${score.kills===1?'kill':'kills'}`,`${fmtScore(score.points)} points`].join('   ');
}
function pause(){if(state==='pause')return;if(!NET.inGame)settleQuality();audioPause();prevState=state;state='pause';gateSound();releaseInput();$('pauseLede').textContent=NET.inGame?(partners().length>1?'Your partners’ game continues. Shelter before pausing.':'Your partner’s game continues. Shelter before pausing.'):'Take a breath. The world is paused.';$('pauseRoom').hidden=!NET.g;$('pauseRoomCode').textContent=NET.g?NET.code:'';{const n=partners().length,d=NET.g&&NET.g.direct?NET.g.direct():0,rl=NET.g&&NET.g.relayed?NET.g.relayed():0,el=$('pauseLink');el.textContent=!NET.g||!n?'':d>=n?(rl?'Relay link (UDP)':'Direct link'):'Through the server';el.classList.toggle('slow',!!n&&d<n);}pauseReadout();showScreen('pause');if(document.pointerLockElement)try{document.exitPointerLock();}catch(e){}}
addEventListener('resize',()=>{renderRequested=true;renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();});
// A browser may drop all that a page has on the graphics card: its driver starts again, the computer wakes up, or, in
// Safari on a Mac, the browser's own graphics process is late or ends. Play pauses, an open world goes behind its curtain
// and another renderer takes over, because WebGPURenderer cannot restore a lost backend itself. What is in memory goes to
// the card again by itself; what lay there alone is had again by whoever let it go (HollowPlain.renew). Nothing is drawn
// until all of it is back, so the picture is the one from before.
let graphicsDown=false,graphicsBack=null,lossTimer=0;
function graphicsLost(){
  if(graphicsDown)return;graphicsDown=true;if(['play','spect'].includes(state))pause();showMsg('…',6);
  if(ownWorld()&&state!=='menu')curtain=!!openLevel();
  // (a WebGL context that the browser does not give back by itself: a new canvas gets a new one)
  if(!renderer.backend.isWebGPUBackend)lossTimer=setTimeout(()=>restoreGraphics(true),8000);
}
// Replaces three's default handler (a console error, then no more renders): the game pauses and recovers instead.
function watchDevice(r){r.onDeviceLost=info=>{r._isDeviceLost=true;if(r!==renderer)return;console.warn('[The Hollow] Graphics device lost:',info&&info.message);graphicsLost();if(info&&info.api==='WebGPU')restoreGraphics();};}
// Another canvas to draw on, right behind the first, which keeps the pointer and the clicks: a canvas stays with the kind
// of graphics it began with.
function anotherView(){
  const c=document.createElement('canvas');c.setAttribute('aria-hidden','true');c.className='view';canvas.before(c);
  if(view===canvas)canvas.style.opacity=0;else view.remove();watchContext(c);return view=c;
}
function watchContext(c){
  c.addEventListener('webglcontextlost',event=>{event.preventDefault();if(c===view)graphicsLost();});
  c.addEventListener('webglcontextrestored',()=>{if(c===view)restoreGraphics();});
}
const pauseFor=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// Safari gives a page no WebGPU any more once its graphics process has ended, only WebGL. (A browser that is just starting
// that process again needs a moment.)
async function anyWebGPU(){for(let i=0;i<4;i++){if(i)await pauseFor(500);try{if(await navigator.gpu.requestAdapter({powerPreference:'high-performance'}))return true;}catch(e){}}return false;}
function restoreGraphics(fresh=false){
  if(!graphicsDown||typeof window.HollowCreateRenderer!=='function')return null;
  return graphicsBack=graphicsBack||bringBack(fresh).catch(error=>{
    console.warn('[The Hollow] Graphics could not be restored:',error);showMsg('↻',8);
    if(!fresh)lossTimer=setTimeout(()=>restoreGraphics(true),3000);
  }).finally(()=>{graphicsBack=null;});
}
async function bringBack(fresh){
  clearTimeout(lossTimer);
  const old=renderer,webgpu=!!old.backend.isWebGPUBackend&&await anyWebGPU();
  if(fresh||webgpu!==!!old.backend.isWebGPUBackend)anotherView();
  const next=await window.HollowCreateRenderer({forceWebGL:!webgpu,canvas:view});
  // A restored WebGL context is shared with the new renderer and the old objects died with it: only a lost
  // WebGPU device is released explicitly.
  old.setAnimationLoop(null);if(old.backend.isWebGPUBackend)await Promise.race([old.dispose().catch(()=>{}),pauseFor(1000)]);
  // The worlds were handed the old one when they were made: what they still ask it, the new one answers.
  for(const k of ['getDrawingBufferSize','getMaxAnisotropy','copyTextureToTexture','compileAsync','initTexture'])old[k]=(...a)=>next[k](...a);
  Object.defineProperty(old,'domElement',{configurable:true,get:()=>next.domElement});
  renderer=window.HollowRenderer=next;window.HollowBackend=next.backend.isWebGPUBackend?'webgpu':'webgl2';
  configureRenderer();watchDevice(next);levelWarmToken++;warmEnd?.();curtainBusy=false;
  await window.HollowPlain?.renew?.(next);
  if(fx){try{fx.dispose();}catch(e){}}createPostFX();
  scene.traverse(o=>{if(o.isLight&&o.castShadow&&o.shadow)o.shadow.needsUpdate=true;});
  graphicsDown=false;renderRequested=true;if(state==='menu')warmed=false;
  // (as on the way into the level: all that may be drawn is made ready behind the curtain, which opens then)
  if(state!=='menu'&&ownWorld())await warmLevel();else if(atm)atm.prewarm();
}
watchDevice(renderer);watchContext(canvas);
// scale: an auto-quality render scale; without it (a settings change, or startup) auto starts again from the top rung.
function applyQuality(level,scale){
  if(!Object.prototype.hasOwnProperty.call(qualityProfiles,level))return;renderRequested=true;const profile=qualityProfiles[level];renderScale=scale||profile.ratio;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,renderScale));
  if(!scale)autoBest=0;autoMs=autoFrames=0;autoSettle=1.5;
  if(scale&&level===qualityLevel)return;
  const prevAniso=qualityLevel==='low'?1:4,nextAniso=level==='low'?1:4;
  qualityLevel=level;wardDetail.value=level==='high'?2:level==='medium'?1:0;
  // Shadow settings are part of the renderer's pipeline cache key: materials need no manual rebuild.
  renderer.shadowMap.enabled=profile.shadows;
  if(atm)atm.setQuality(level);if(realism)realism.setQuality(level);if(weather)weather.setQuality(level);if(gunRig)gunRig.setQuality(level);if(gunFx)gunFx.setQuality(level);if(landscape)landscape.setQuality(level);
  if(fx){fx.setQuality(level);if(!fx.enabled){$('grain').style.opacity=preferences.effects?.027:0;$('vignette').style.opacity=.6;}}
  muzzleLight.visible=level!=='low';practicalLights.forEach((light,i)=>light.visible=practicalOn(i));
  spot.shadow.mapSize.set(profile.shadowSize,profile.shadowSize);
  if(nextAniso!==prevAniso)for(const world of [scene,fpScene])world.traverse(o=>{if(o.isMesh){const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>{for(const map of [m.map,m.normalMap,m.roughnessMap,m.userData?.transitionMap])if(map&&map.anisotropy!==nextAniso){map.anisotropy=nextAniso;map.needsUpdate=true;}});}});
}
// Auto quality: average the real frame time over ~2 s of play (hitches capped at 100 ms; the start of play and each
// change are skipped while pipelines compile). Over 21 ms (under ~48 FPS) step down a rung, two when under 25 FPS,
// skipping rungs that look the same on this display; under 12 ms step back up, never onto a rung that was too slow.
function autoQuality(rawDt){
  if(preferences.quality!=='auto'||state!=='play'||document.hidden||!(rawDt>0)){autoMs=autoFrames=0;autoSettle=3;return;}
  if(autoSettle>0){autoSettle-=Math.min(rawDt,.1);return;}
  autoMs+=Math.min(rawDt*1000,100);autoFrames++;
  if(autoMs<2000||autoFrames<10)return;
  const avg=autoMs/autoFrames;autoMs=autoFrames=0;
  const at=AUTO_RUNGS.findIndex(r=>r[0]===qualityLevel&&r[1]===renderScale);if(at<0)return;
  const dpr=devicePixelRatio||1,looks=i=>AUTO_RUNGS[i][0]+Math.min(dpr,AUTO_RUNGS[i][1]);
  const next=(i,d)=>{let j=i+d;while(j>=0&&j<AUTO_RUNGS.length&&looks(j)===looks(i))j+=d;return j>=0&&j<AUTO_RUNGS.length?j:i;};
  let to=at;
  if(avg>21){autoBest=Math.max(autoBest,next(at,1));to=next(at,1);if(avg>40)to=next(to,1);}
  else if(avg<12){const up=next(at,-1);if(up>=autoBest)to=up;}
  if(to===at)return;
  // Within a tier only the render scale moves (cheap). A new tier changes shadows, fog and lights, which rebuilds every
  // material in one frame: seconds on a big level, for everyone in a co-op game when this is the host. It waits for a
  // moment when nobody is playing through it (settleQuality): the next floor, and a pause or death alone.
  if(AUTO_RUNGS[to][0]!==qualityLevel){autoPending=to;return;}
  autoPending=-1;applyQuality(AUTO_RUNGS[to][0],AUTO_RUNGS[to][1]);try{localStorage.setItem('hollow.autoRung',String(to));}catch(e){}
}
function settleQuality(){
  if(autoPending<0||preferences.quality!=='auto')return;const to=autoPending;autoPending=-1;
  applyQuality(AUTO_RUNGS[to][0],AUTO_RUNGS[to][1]);try{localStorage.setItem('hollow.autoRung',String(to));}catch(e){}
}
for(const [id,key] of [['settingsQuality','quality'],['settingsSensitivity','sensitivity'],['settingsVolume','volume'],['settingsMotion','motion'],['settingsEffects','effects'],['settingsAimAssist','aimAssist'],['settingsVibration','vibration'],['settingsFullscreen','fullscreen']]){
  const el=$(id);if(!el)continue;if(el.type==='checkbox')el.checked=preferences[key];else el.value=preferences[key];
  el.addEventListener('input',()=>{preferences[key]=el.type==='checkbox'?el.checked:key==='quality'?el.value:Number(el.value);try{localStorage.setItem('hollow.settings',JSON.stringify(preferences));}catch(e){}
    if(key==='quality'){try{localStorage.removeItem('hollow.autoRung');}catch(e){}applyQuality(preferences.quality==='auto'?AUTO_TOP:preferences.quality);}
    if(key==='volume'&&master)master.gain.value=preferences.volume;
    if((key==='vibration'||key==='fullscreen')&&controls)controls.setOptions({haptics:preferences.vibration,fullscreen:preferences.fullscreen});
    if((key==='effects'||key==='motion')&&fx)fx.setOptions({effects:preferences.effects,motion:preferences.motion});
    if(key==='effects'&&atm)atm.setPreferences({effects:preferences.effects});
    if(key==='effects'&&weather)weather.setEffects(preferences.effects);
        if(key==='effects'){renderRequested=true;$('grain').style.opacity=preferences.effects?.027:0;if(!preferences.effects){if(creatureAudio)creatureAudio.stop();$('flash').style.opacity=0;setLight(spot,torchOn&&TORCH?3.6:0);weaponModels.forEach(g=>g.userData.muzzleFlash.visible=false);setLight(muzzleLight,0);setLight(fpFlash,0);RIGS.forEach(o=>setLight(o.flash,0));}refreshRoomLights();}
  });
}
function showMsg(text,dur){const m=$('msg');m.textContent=text;m.style.opacity=1;msgTimer=dur||3.2;}
function flashDanger(){danger=Math.max(danger,.6);}

/* ---------- player ---------- */
function groundHeight(x,z,y){
  let ground=0;
  for(const p of roomProps)if(Math.abs(x-p.x)<p.w/2+PR*.45&&Math.abs(z-p.z)<p.d/2+PR*.45&&y>=p.h-.2)ground=Math.max(ground,p.h);
  return ground;
}
function updatePlayer(dt){
  touchAim(dt);
  if(keys.ArrowLeft)P.yaw+=1.9*dt;if(keys.ArrowRight)P.yaw-=1.9*dt;
  if(keys.ArrowUp)P.pitch=Math.min(1.35,P.pitch+1.2*dt);if(keys.ArrowDown)P.pitch=Math.max(-1.35,P.pitch-1.2*dt);
  let ix=(keys.KeyD?1:0)-(keys.KeyA?1:0)+touchMove.x,iz=(keys.KeyW?1:0)-(keys.KeyS?1:0)+touchMove.y;
  if(cinematic()||dramaLocked()){ix=0;iz=0;}
  if(downRec&&downRec.down){downedMove(dt,ix,iz);return;}
  if(ride){rideStep(dt,Math.max(-1,Math.min(1,ix)),Math.max(-1,Math.min(1,iz)));return;}
  const inputLength=Math.hypot(ix,iz);if(inputLength>1){ix/=inputLength;iz/=inputLength;}
  const laden=!!(carryPeer&&!carryVeh);if(laden)P.jumpBuffer=0;
  const mv=LOCO.update(dt,{forward:iz,strafe:ix,sprint:!laden&&(sprintHeld||keys.ShiftLeft||keys.ShiftRight),crouch:!laden&&crouchHeld,aiming,onGround:P.onGround});
  slideT=mv.slideT;P.crouching=mv.crouching;P.running=mv.running;P.stamina=mv.stamina;P.exhausted=mv.exhausted;P.sprint=mv.sprint;P.strafe=ix;
  P.eye=lerp(P.eye,P.crouching?1.0:EYE,1-Math.exp(-dt*12));
  P.moving=Math.hypot(ix,iz)>.08||slideT>0;
  P.jumpBuffer=Math.max(0,P.jumpBuffer-dt);
  P.coyote=P.onGround?.1:Math.max(0,P.coyote-dt);
  if(P.jumpBuffer>0&&P.coyote>0&&LOCO.jump()){
    // A small vault assist clears waist-high furniture without raising every jump.
        const vault=roomProps.some(p=>p.h>.8&&p.h<=1.1&&Math.abs(P.pos.x-p.x)<p.w/2+PR+.18&&Math.abs(P.pos.z-p.z)<p.d/2+PR+.18);
        P.velY=vault?5.65:5.15;P.onGround=false;P.coyote=0;P.jumpBuffer=0;P.stamina=mv.stamina;sStep(.1,stepKind());
  }
  const speed=mv.speed*(laden?DWN.RULES.carrySpeed:weaponDefs[weaponIndex].move||1)*hurtSlow(dt)*(isOssuary()&&ossuaryWorld?ossuaryWorld.wade(P.pos):1)*(isHeart()&&heartWorld?heartWorld.wade(P.pos):1)*(isCity()&&cityWorld?cityWorld.wade(P.pos):1);
  const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw),rx=Math.cos(P.yaw),rz=-Math.sin(P.yaw);
  if(slideT>0&&inputLength<.1)iz=1;
  const tx=(fx*iz+rx*ix)*speed,tz=(fz*iz+rz*ix)*speed;
  const k=1-Math.exp(-(P.onGround?(P.moving?13:18):2.5)*dt);
  P.vel.x=lerp(P.vel.x,tx,k);P.vel.z=lerp(P.vel.z,tz,k);
  const substeps=Math.max(1,Math.ceil(dt/.012)),h=dt/substeps;
  for(let i=0;i<substeps;i++){
    const oldY=P.pos.y;P.velY-=14*h;P.pos.y+=P.velY*h;
    movePlayer(P.vel.x*h,P.vel.z*h);
    const ground=groundHeight(P.pos.x,P.pos.z,Math.max(P.pos.y,oldY));
    if(P.pos.y<=ground&&!P.onGround&&P.velY<-6)playerAudio?.land(Math.min(1,(-P.velY-5)/6));
    if(P.pos.y<=ground){
      if(!P.onGround&&P.velY<-1){camFX.land(-P.velY);sStep(Math.min(.4,-P.velY*.035),stepKind());}
      P.pos.y=ground;P.groundY=ground;P.velY=0;P.onGround=true;
    }else P.onGround=false;
    if(!openLevel()&&P.pos.x>0&&P.pos.x<W*S&&P.pos.z>0&&P.pos.z<W*S&&P.pos.y+P.eye+.16>H){
      P.pos.y=H-P.eye-.16;P.velY=Math.min(0,P.velY);
    }
  }
  P.noise=mouseDown&&mag>0?1:mv.noise;
}
function stepKind(){const o=openLevel();if(o&&o.footing)return o.footing(P.pos.x,P.pos.z);if(outdoorNow)return specialRooms.some(r=>HollowVisuals.OUTDOOR_LOOKS?.[r.look]?.clad&&RULES.insideRoom(r,P.pos.x,P.pos.z))?'wood':'grass';return specialRooms.some(r=>r.type==='lounge'&&RULES.insideRoom(r,P.pos.x,P.pos.z))?'carpet':'metal';}
// One camera-rig step per frame (loop and HollowTest.advance). Footsteps follow the rig's plant events.
function updateCameraRig(dt){
  let dy=P.yaw-camPrevYaw;dy-=Math.round(dy/(2*Math.PI))*2*Math.PI;
  const dp=P.pitch-camPrevPitch;camPrevYaw=P.yaw;camPrevPitch=P.pitch;
  const live=state==='play';
  camIn.speed=Math.hypot(P.vel.x,P.vel.z);camIn.running=live&&P.running;camIn.crouching=P.crouching;
  camIn.aiming=aiming&&!reloadT;camIn.onGround=P.onGround;camIn.sliding=live&&slideT>0;camIn.strafe=live?P.strafe:0;
  camIn.lookDX=dy;camIn.lookDY=dp;camIn.stamina=P.stamina;camIn.exhausted=P.exhausted;
  camIn.danger=state==='play'?danger:0;camIn.health=state==='play'||state==='caught'?P.health:100;camIn.motion=preferences.motion;
  const pose=camFX.update(dt,camIn);
  if(pose.footstep&&live)sStep(.01+.29*pose.stepIntensity,stepKind());
  return pose;
}

function angLerp(a,b,k){if(!Number.isFinite(a))a=0;if(!Number.isFinite(b))return a;const tau=Math.PI*2,d=((b-a+Math.PI)%tau+tau)%tau-Math.PI;return a+d*k;}

/* ---------- monster AI (several of them) ---------- */
function monsterSees(m,tg){
  if(grace>0||tg.hidden)return false;
  const dx=tg.x-m.pos.x,dz=tg.z-m.pos.z,d=Math.hypot(dx,dz);
  if(d>27)return false;
  if(d>1.9&&ordnance&&ordnance.smokeBetween(m.pos.x,m.pos.z,tg.x,tg.z))return false;
  if(!sightLine(m.pos.x,m.stats.height*.82,m.pos.z,tg.x,(tg.y||0)+(tg.crouching?1:EYE),tg.z))return false;
  if(d<(tg.crouching?1.15:1.9))return true;
  const front=(Math.sin(m.yaw)*dx+Math.cos(m.yaw)*dz)/d;
  const range=tg.torch?24:m.stats.vision*(tg.crouching?.48:1);
  if(front>Math.cos(m.kind==='shrieker'?1.35:1.05)&&d<range)return true;
  if(tg.torch&&d<19){const cfx=-Math.sin(tg.yaw),cfz=-Math.cos(tg.yaw);if((cfx*-dx+cfz*-dz)/d>Math.cos(.42))return true;}
  return false;
}
function localInDanger(){return state==='play'||(NET.inGame&&state==='pause'&&prevState==='play');}
function targets(){
  const out=[];
  if(localInDanger())out.push({x:P.pos.x,z:P.pos.z,y:P.pos.y,yaw:P.yaw,pitch:P.pitch,torch:torchOn,running:P.running,crouching:P.crouching,moving:P.moving,hidden:P.hidden,local:true,vx:P.vel.x,vz:P.vel.z});
  if(NET.inGame&&NET.role==='host')for(const R of REMOTES.values())if(liveRemote(R))out.push({x:R.raw.x,z:R.raw.z,y:R.raw.y||0,yaw:R.raw.yaw,pitch:R.raw.pitch,torch:R.raw.torch,running:R.raw.run,crouching:R.raw.crouch,moving:Math.hypot(R.vx,R.vz)>.5,hidden:R.raw.hidden,local:false,vx:R.vx||0,vz:R.vz||0});
  return out;
}
function setPathTo(m,x,z){m.path=mazeNavigator?mazeNavigator.path(m.pos.x,m.pos.z,Math.max(S+.65,Math.min((W-1)*S-.65,x)),Math.max(S+.65,Math.min((W-1)*S-.65,z)),m.stats.radius):[];}
// Bodies move through their motor (creature-ai.js): they gather speed, turn at a limited rate, slow to take corners and
// brake to a stop at the end of a walk. o (optional, reused): {burst, arrive, corner}.
const _motorBody={x:0,z:0,yaw:0},_motorOpts={burst:false,arrive:false,corner:null,face:false},_corner=[0,0];
function moveToward(m,x,z,sp,dt,o){
  sp*=bloodPace; // faster under a Blood Moon (1 otherwise)
  const dx=x-m.pos.x,dz=z-m.pos.z,d=Math.hypot(dx,dz);if(d<.001)return d;
  const ox=m.pos.x,oz=m.pos.z;
  if(m.motor){const b=_motorBody;b.x=ox;b.z=oz;b.yaw=m.yaw;m.motor.step(b,x,z,sp,dt,o||null);m.pos.x=b.x;m.pos.z=b.z;m.yaw=b.yaw;}
  else{const step=Math.min(d,sp*dt);m.pos.x+=dx/d*step;m.pos.z+=dz/d*step;}
  // A fast step must not tunnel through a closed door (0.25 m thick): stop on the side it came from.
  const r=m.stats.radius;
  for(const door of roomDoors){if(door.open)continue;const b=door.box,half=b.d/2+r;
    if(Math.abs(m.pos.x-b.x)>b.w/2+r&&Math.abs(ox-b.x)>b.w/2+r)continue;
    const before=oz-b.z,after=m.pos.z-b.z;
    if(Math.sign(before)!==Math.sign(after)||Math.abs(after)<half){const side=Math.sign(before)||1;if(Math.abs(before)>=half-.02||Math.sign(before)!==Math.sign(after))m.pos.z=b.z+side*half;}}
  if(!m.motor)m.yaw=angLerp(m.yaw,Math.atan2(dx,dz),Math.min(1,dt*(m.kind==='warden'?2.5:7)));return d;
}
// arrive: brake to a stop at the path's end (a walk, a search), rather than at full speed into it.
function followPath(m,sp,dt,arrive){
  if(!m.path.length)return true;
  // Cut corners the grid path does not need: skip a waypoint when the one after it is in clear reach (a few times a second).
  if(m.path.length>1&&(m.pullT=(m.pullT||0)-dt)<=0){m.pullT=.2;
    for(let k=0;k<3&&m.path.length>1&&movementClear(m.pos.x,m.pos.z,m.path[1][0],m.path[1][1],m.stats.radius);k++)m.path.shift();}
  const [wx,wz]=m.path[0];
  if(!movementClear(m.pos.x,m.pos.z,wx,wz,m.stats.radius)){m.path=[];m.repath=0;return true;}
  const o=_motorOpts;o.burst=false;o.face=false;o.arrive=!!arrive&&m.path.length===1;o.corner=CAI.cornerAhead(m.pos.x,m.pos.z,m.path,_corner);
  moveToward(m,wx,wz,sp,dt,o);if(Math.hypot(m.pos.x-wx,m.pos.z-wz)<.035)m.path.shift();return m.path.length===0;
}
// After losing someone: work out from where they vanished, along the way they were heading, pausing to listen.
function beginSearch(m,heading){
  m.state='search';m.path=[];m.seenTarget=null;m.heardTarget=null;m.listenT=0;
  const v=heading===false?null:m.tgV;
  m.plan=CAI.searchPlan({x:m.pos.x,z:m.pos.z,lx:m.lastSeen.x,lz:m.lastSeen.z,dirX:v?v[0]:0,dirZ:v?v[1]:0,seed:(Math.random()*1e9)|0,kind:m.kind});
  m.planI=0;m.searchT=CAI.SEARCH.min+Math.random()*(CAI.SEARCH.max-CAI.SEARCH.min);
}
function searchStep(m,speed,dt){
  m.searchT-=dt;
  if(m.searchT<=0||!m.plan){m.state='wander';m.path=[];m.plan=null;m.listenT=0;return;}
  // Standing still to listen: the head does the looking (monster-anim listen), the body turns slowly toward the next spot.
  if(m.listenT>0){m.listenT=Math.max(0,m.listenT-dt);const nx=m.plan[m.planI];
    if(nx)m.yaw=angLerp(m.yaw,Math.atan2(nx.x-m.pos.x,nx.z-m.pos.z),Math.min(1,dt*.8));return;}
  if(!m.path.length){
    // Next reachable stop of the plan; unreachable ones are skipped, a finished plan falls back to a random look.
    while(m.planI<m.plan.length){const q=m.plan[m.planI];
      if(openCell(Math.floor(q.x/S),Math.floor(q.z/S))){setPathTo(m,q.x,q.z);if(m.path.length)break;}m.planI++;}
    if(!m.path.length){pickWander(m);if(!m.path.length)return;}
  }
  if(followPath(m,speed,dt,true)&&m.planI<m.plan.length){m.listenT=m.plan[m.planI].listen;m.planI++;}
}
function pickWander(m){
  for(let tries=0;tries<30;tries++){
    let cx=1+Math.floor(Math.random()*(W-2)),cz=1+Math.floor(Math.random()*(W-2));
    if(Math.random()<.4){cx=Math.floor(m.pos.x/S)+Math.floor(rnd(-6,7));cz=Math.floor(m.pos.z/S)+Math.floor(rnd(-6,7));}
    if(openCell(cx,cz)&&!specialRooms.some(r=>r.shelter&&RULES.insideRoom(r,cx*S+S/2,cz*S+S/2))){
      const [wx,wz]=center(cx,cz);setPathTo(m,wx,wz);if(m.path.length)return;
    }
  }
}
// sleepers: the radius within which a noise also wakes sleeping bodies (each within a second, nearest first).
function alertMonsters(radius,x,z,sleepers=Math.min(radius,18)){
  if(radius<100)radius*=bloodHear; // a Blood Moon carries every noise further (the whole-floor alarms stay as they are)
  if(x==null){x=P.pos.x;z=P.pos.z;}
  for(const m of monsters){if(m.dead)continue;const d=Math.hypot(x-m.pos.x,z-m.pos.z);
    if(m.dormant){if(d<sleepers)rouse(m,.15+.8*d/sleepers,x,z);continue;}
    if(m.state==='roost'&&radius<100&&d>=ROOST.alert)continue;
    if(d<radius){m.state='chase';m.lastSeen.set(x,0,z);m.lost=0;m.repath=0;}}
}
// A gunshot wakes the sleepers in earshot: the nearest at once, the furthest about a second later.
function rouseByShot(x,z,noise){
  openLevel()?.startle?.(x,z,noise*2);
  for(const m of monsters)if(m.dormant&&!m.dead){const delay=RULES.shotWakeDelay(layDistance(m,x,z),noise);if(delay>=0)rouse(m,delay,x,z);}
}
// Schedules a sleeper to wake in `delay` seconds (an earlier schedule wins), heading for (x, z) once up.
function rouse(m,delay,x,z){
  if(!m.dormant||m.dead||m.wakeIn>=0&&m.wakeIn<=delay)return;
  m.wakeIn=Math.max(0,delay);m.rouser={x,z};
}
// A sleeper's disturbance, every frame (host and solo only): torch beams, footsteps, sprints and contact from every
// survivor add up toward SLEEP.wake; left alone it settles back down.
function updateSleeper(m,dt){
  if(m.wakeIn>=0){m.wakeIn-=dt;if(m.wakeIn<0)wakeMonster(m,m.rouser);return;}
  m.senseT-=dt;
  if(m.senseT<=0){
    m.senseT=.1;m.rate=0;let top=0;
    for(const c of targets()){
      if(c.hidden)continue;
      const d=layDistance(m,c.x,c.z);if(d>RULES.SLEEP.torch&&d>RULES.SLEEP.run)continue;
      const r=RULES.sleepDisturbance(d,{torch:c.torch&&d<RULES.SLEEP.torch&&beamOnBody(m,c),moving:c.moving,running:c.running,crouching:c.crouching});
      m.rate+=r;if(r>top){top=r;m.rouser={x:c.x,z:c.z};}
    }
  }
  if(m.rate===Infinity){wakeMonster(m,m.rouser);return;}
  m.sleep=m.rate>0?m.sleep+m.rate*dt:Math.max(0,m.sleep-RULES.SLEEP.decay*dt);
  if(m.sleep>=RULES.SLEEP.wake){wakeMonster(m,m.rouser);return;}
  sleeperVoice(m,dt);
}
// The torch beam lies on the body: one of its points sits within SLEEP.cone of the beam's axis, in plain sight.
function beamOnBody(m,c){
  const eye=(c.y||0)+(c.crouching?1:EYE),cp=Math.cos(c.pitch||0),fx=-Math.sin(c.yaw)*cp,fy=Math.sin(c.pitch||0),fz=-Math.cos(c.yaw)*cp,l=m.lay;
  for(let k=0;k<6;k+=2){
    const dx=l[k]-c.x,dy=.3-eye,dz=l[k+1]-c.z,d=Math.hypot(dx,dy,dz);
    if(d>.01&&(dx*fx+dy*fy+dz*fz)/d>Math.cos(RULES.SLEEP.cone)&&sightLine(c.x,eye,c.z,l[k],.35,l[k+1]))return true;
  }
  return false;
}
// A sleeper gets up roaring and hunts toward whatever woke it; the roar rouses the others nearby a moment later.
function wakeMonster(m,from){
  if(!m.dormant||m.dead)return;
  const x=from?from.x:P.pos.x,z=from?from.z:P.pos.z;
  m.state='chase';m.lastSeen.set(x,0,z);m.lost=0;m.repath=0;m.path=[];m.senseT=0;m.dormant=false;
  for(const o of monsters)if(o!==m&&o.dormant&&!o.dead&&Math.hypot(o.pos.x-m.pos.x,o.pos.z-m.pos.z)<RULES.SLEEP.chain)rouse(o,rnd(.4,1.6),x,z);
  wakeEffects(m);
}
// What everyone sees and hears when a body wakes (the co-op guest runs only this part).
function wakeEffects(m){
  m.dormant=false;m.wakeIn=-1;m.sleep=0;m.rate=0;m.stirred=false;m.riseT=RULES.SLEEP.rise;m.spotCD=6;
  m.anim.rise(RULES.SLEEP.rise);m.anim.scream(1.5);
  m.g.userData.eyeMat.color.setHex(m.g.userData.eyeColor||0xff2a14);
  const v=vox(m);v.state='chase';v.chargeT=5;m.voiceT=rnd(2.2,3.2);
  const call=WEEPERS.has(m.kind)?'cry':'wake';
  if(sVoice(m.kind,call,m.pos.x,.6,m.pos.z)!=null){v.said[call]=t;if(call==='cry'){v.cryT=rnd(4.5,7);cryAt=t;}}
  if(!localInDanger())return;
  const d=Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z);
  if(d<16&&simulationTime-wakeStingT>2.5){wakeStingT=simulationTime;playStinger('scare','wake');flashDanger();camFX.addTrauma(.15+.3*(1-d/16));}
  if(d<40&&simulationTime-wakeBannerT>5){wakeBannerT=simulationTime;
    hud.banner(monsters.filter(o=>o.riseT>0||o.wakeIn>=0).length>1?'THEY\'RE WAKING UP':'IT\'S AWAKE',{tone:'danger',duration:1.9});}
  sleepHint=true;
}
// Sleepers breathe and murmur; one that is close to waking chatters its teeth, a warning to back off.
function sleeperVoice(m,dt){
  if(!m.stirred&&m.sleep>.45){m.stirred=true;sleepSound(m,'chatter',.75);return;}
  if(m.stirred&&m.sleep<.15)m.stirred=false;
  m.voiceT-=dt;if(m.voiceT>0)return;
  m.voiceT=rnd(6,12);
  if(Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z)<12)sleepSound(m,Math.random()<.25?'moan':'breath',.35);
}
function sleepSound(m,cue,volume){if(sVoice(m.kind,cue,m.pos.x,.35,m.pos.z,volume)!=null)vox(m).said[cue]=t;}
function damagePlayer(m){
  if(!localInDanger()||damageT>0||grace>0||P.hidden)return;
  takeDamage(m.stats.damage);damageT=1.05;m.lungeT=.3;m.anim.attack();
  if(P.health>0)hurtHit(m);
  else{const dx=m.pos.x-P.pos.x,dz=m.pos.z-P.pos.z,dist=Math.max(.01,Math.hypot(dx,dz));camFX.punch((dx*Math.cos(P.yaw)-dz*Math.sin(P.yaw))/dist,.5);camFX.addTrauma(.45);}
  sCreature(m,'attack');sThud(P.pos.x,1,P.pos.z,.16,90);
  dopaHurt(m);
  if(P.health<=0){caught(m);return;}
  playerAudio?.hurt(m.stats.damage);
}
function watchingMonster(m,tg){
  const dx=m.pos.x-tg.x,dz=m.pos.z-tg.z,d=Math.hypot(dx,dz);
  return d<(tg.torch?21:7)&&(-Math.sin(tg.yaw)*dx-Math.cos(tg.yaw)*dz)/Math.max(.01,d)>.68;
}
function stalkRoute(m,tg){
  if(!tg){setPathTo(m,m.lastSeen.x,m.lastSeen.z);return;}
  const backX=Math.sin(tg.yaw),backZ=Math.cos(tg.yaw),sideX=Math.cos(tg.yaw)*m.flank,sideZ=-Math.sin(tg.yaw)*m.flank;
  const reach=m.kind==='crawler'?2:2.5;
  for(const [back,side] of [[reach,1.2],[0,3.5],[reach,-1.2]]){
    const x=tg.x+backX*back+sideX*side,z=tg.z+backZ*back+sideZ*side;
    if(specialRooms.some(r=>r.shelter&&RULES.insideRoom(r,x,z))||!movementClear(x,z,x,z,m.stats.radius))continue;
    setPathTo(m,x,z);if(m.path.length)return;
  }
  setPathTo(m,m.lastSeen.x,m.lastSeen.z);
}
function chargeCue(m,local){
  if(m.spotCD>0)return;
  m.spotCD=10;sCreature(m,'notice');m.anim.scream(.9);
  if(local&&stingerCD<=0&&Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z)<9){stingerCD=8;flashDanger();}
}
// Indoors the Stalkers sleep clinging to the ceiling. Seen close, lit by a torch, heard running, shot or alarmed,
// one wakes, crawls along the ceiling toward whoever it was, lets go when near and hunts on the floor; left with
// nobody around it climbs back up. Out of doors there is no ceiling and they walk. `roost`: it belongs up there;
// `hang`: how far up it is drawn and shot at (1 on the ceiling), easing between the two.
const ROOST=Object.freeze({sight:9,torch:13,alert:12,crawl:2.8,drop:3.2,wait:6,ease:.45,calm:7,y:.2});
const canRoost=m=>m.kind==='stalker'&&!FLOOR().outdoor;
function perch(m){m.roost=true;m.state='roost';m.path=[];m.repath=0;m.seenTarget=null;m.heardTarget=null;m.crawlT=0;m.calm=0;}
function letGo(m){
  if(!m.roost)return;m.roost=false;m.lost=0;m.repath=0;m.path=[];m.calm=0;if(m.state==='roost')m.state='chase';sThud(m.pos.x,.2,m.pos.z,.5,90);
}
function easeHang(m,dt){m.hang=Math.max(0,Math.min(1,m.hang+(m.roost?dt:-dt)/ROOST.ease));}
function updateRoost(m,dt){
  if(m.state==='roost'){
    m.g.userData.speed=0;m.senseT-=dt;
    if(m.senseT<=0){
      m.senseT=.15;
      for(const c of targets()){
        if(c.hidden||grace>0)continue;
        const d=Math.hypot(c.x-m.pos.x,c.z-m.pos.z),reach=c.torch&&watchingMonster(m,c)?ROOST.torch:c.crouching?ROOST.sight*.5:ROOST.sight;
        if(c.running&&d<m.stats.hearing||d<reach&&sightLine(m.pos.x,H-ROOST.y,m.pos.z,c.x,(c.y||0)+(c.crouching?1:EYE),c.z)){
          m.state='chase';m.lastSeen.set(c.x,0,c.z);m.crawlT=0;m.repath=0;chargeCue(m,c.local);break;
        }
      }
    }
    updateMonsterAudio(m,dt,0);return;
  }
  m.state='chase';m.crawlT+=dt;m.spotCD=Math.max(0,m.spotCD-dt);
  let near=null,best=1e9;
  for(const c of targets()){if(c.hidden)continue;const d=Math.hypot(c.x-m.pos.x,c.z-m.pos.z);if(d<best){best=d;near=c;}}
  if(near)m.lastSeen.set(near.x,0,near.z);
  const oldX=m.pos.x,oldZ=m.pos.z,clear=!!near&&movementClear(m.pos.x,m.pos.z,near.x,near.z,m.stats.radius);
  if(clear)moveToward(m,near.x,near.z,ROOST.crawl,dt);
  else{m.repath-=dt;if(m.repath<=0){setPathTo(m,m.lastSeen.x,m.lastSeen.z);m.repath=.6;}followPath(m,ROOST.crawl,dt);}
  m.pos.y=0;resolve(m.pos,m.stats.radius);m.g.position.copy(m.pos);m.g.rotation.y=m.yaw;
  const moved=Math.hypot(m.pos.x-oldX,m.pos.z-oldZ);m.g.userData.speed=moved/Math.max(dt,.001);m.g.userData.chasing=true;
  if(clear&&best<ROOST.drop||m.crawlT>ROOST.wait)letGo(m);
  updateMonsterAudio(m,dt,moved);
}
// Belly to the ceiling, head leading: the body is turned over and lifted, blended by how far up it is.
const _hangQ=new THREE.Quaternion(),_hangP=new THREE.Quaternion(),_hangR=new THREE.Quaternion(),_axisX=new THREE.Vector3(1,0,0),_axisY=new THREE.Vector3(0,1,0);
function hangPose(m){
  const g=m.g,k=m.hang*m.hang*(3-2*m.hang),half=m.stats.height*.5;
  _hangQ.setFromAxisAngle(_axisY,m.yaw).multiply(_hangP.setFromAxisAngle(_axisX,Math.PI/2)).multiply(_hangR.setFromAxisAngle(_axisY,Math.PI));
  g.quaternion.slerp(_hangQ,k);
  g.position.x+=(m.pos.x-Math.sin(m.yaw)*half-g.position.x)*k;g.position.y+=(H-ROOST.y-g.position.y)*k;g.position.z+=(m.pos.z-Math.cos(m.yaw)*half-g.position.z)*k;
}
// Backing out of the torch beam: it slides away from its prey still facing them, its legs still walking forward.
function recoilStep(m,prey,dt){
  m.recoilT=Math.max(0,m.recoilT-dt);
  if(prey){
    const ax=m.pos.x-prey.x,az=m.pos.z-prey.z,d=Math.hypot(ax,az)||1,step=4.2*dt,nx=m.pos.x+ax/d*step,nz=m.pos.z+az/d*step;
    if(movementClear(m.pos.x,m.pos.z,nx,nz,m.stats.radius)){m.pos.x=nx;m.pos.z=nz;}
    else{const sx=m.pos.x-az/d*step*m.flank,sz=m.pos.z+ax/d*step*m.flank;if(movementClear(m.pos.x,m.pos.z,sx,sz,m.stats.radius)){m.pos.x=sx;m.pos.z=sz;}else m.recoilT=0;}
    m.yaw=angLerp(m.yaw,Math.atan2(prey.x-m.pos.x,prey.z-m.pos.z),Math.min(1,dt*6));
  }
  if(m.recoilT<=0){m.path=[];m.repath=0;}
}

/* ---------- the scare director: "behind you" ----------
   Every minute or two of quiet, one creature that is far off and unseen is put a few metres behind a survivor, out
   of everyone's sight, facing them, perfectly still. It breathes once. Turn round and it is standing there: held in
   the torch it is gone in a flicker of the bulb (or, in the dark, it backs away into it); come too close and it
   attacks; ignore it and it starts to follow you. Host / solo only: guests see what the host's creatures do. Off in
   QA sessions unless a test calls HollowTest.scare(). */
let scareCD=0,scareFloor=-1,scareAuto=true,torchGlitch=0;
const LURKERS=['stalker','shrieker','warden','crawler'];
function scareDirector(dt){
  if(scareFloor!==floor){scareFloor=floor;scareCD=rnd(...CAI.SCARE.first);}
  if(!scareAuto||state!=='play'||ownWorld())return;
  if((scareCD-=dt)>0)return;
  scareCD=tryLurk(false)?rnd(...CAI.SCARE.gap):CAI.SCARE.retry;
}
function seenByAnyone(x,z,tgs){return tgs.some(c=>!CAI.outOfView(c.x,c.z,c.yaw,x,z)&&los(c.x,c.z,x,z));}
function tryLurk(force){
  if(state!=='play'||ownWorld())return false;
  if(!force&&(danger>.22||grace>0||P.hidden||currentShelter()))return false;
  let busy=false;for(const o of monsters)if(!o.dead&&!o.dormant&&(o.state==='lurk'||!force&&o.state==='chase')){busy=true;break;}
  if(busy)return false;
  const tgs=targets().filter(c=>!c.hidden);if(!tgs.length)return false;
  const tg=tgs[Math.floor(Math.random()*tgs.length)];
  let pick=null,rank=9;
  for(const m of monsters){
    if(m.dead||!m.spawned||m.dormant||m.roost||m.boss||m.hang>.05||m.riseT>0||!LURKERS.includes(m.kind))continue;
    if(m.state!=='wander'&&m.state!=='search'&&!(force&&m.state==='stalk'))continue;
    if(!force&&tgs.some(c=>Math.hypot(c.x-m.pos.x,c.z-m.pos.z)<CAI.SCARE.far))continue;
    if(seenByAnyone(m.pos.x,m.pos.z,tgs))continue;
    const r=LURKERS.indexOf(m.kind);if(r<rank){rank=r;pick=m;}
  }
  if(!pick)return false;
  for(const [x,z] of CAI.behindSpots(tg.x,tg.z,tg.yaw,(Math.random()*1e9)|0)){
    if(!openCell(Math.floor(x/S),Math.floor(z/S))||!movementClear(x,z,x,z,pick.stats.radius+.1))continue;
    if(specialRooms.some(r=>r.shelter&&RULES.insideRoom(r,x,z)))continue;
    if(!los(tg.x,tg.z,x,z)||!movementClear(tg.x,tg.z,x,z,.2))continue;
    if(seenByAnyone(x,z,tgs)||tgs.some(c=>Math.hypot(c.x-x,c.z-z)<4.5))continue;
    placeLurk(pick,x,z,tg);return true;
  }
  return false;
}
function placeLurk(m,x,z,tg){
  m.pos.set(x,0,z);m.yaw=Math.atan2(tg.x-x,tg.z-z);m.animYaw=m.yaw;
  m.state='lurk';m.lurkT=0;m.lurkSeen=0;m.lurkFor=tg.local;m.lurkBreath=rnd(...CAI.SCARE.breath);m.vanishT=-1;
  m.path=[];m.plan=null;m.listenT=0;m.recoilT=0;m.recoils=0;m.stillT=0;m.seenTarget=null;m.heardTarget=null;m.lost=0;
  m.motor?.reset();m.g.position.copy(m.pos);m.g.rotation.set(0,m.yaw,0);m.g.userData.speed=0;m.stutHeld=false;
}
// Gone: somewhere far from everyone and out of their sight, back to wandering.
function relocateFar(m){
  const tgs=targets();
  for(let tries=0;tries<60;tries++){
    const cx=1+Math.floor(Math.random()*(W-2)),cz=1+Math.floor(Math.random()*(W-2));if(!openCell(cx,cz))continue;
    const [x,z]=center(cx,cz);
    if(tgs.some(c=>Math.hypot(c.x-x,c.z-z)<18)||seenByAnyone(x,z,tgs)||specialRooms.some(r=>r.shelter&&RULES.insideRoom(r,x,z)))continue;
    m.pos.set(x,0,z);m.g.position.copy(m.pos);m.stutHeld=false;break;
  }
  m.state='wander';m.path=[];m.repath=0;m.motor?.reset();m.vanishT=-1;
}
function updateLurk(m,dt){
  m.lurkT+=dt;m.g.userData.speed=0;m.g.userData.chasing=false;m.watched=false;
  const tgs=targets(),tg=tgs.find(c=>c.local===m.lurkFor&&!c.hidden)||tgs.find(c=>!c.hidden);
  if(!tg){m.state='wander';m.path=[];updateMonsterAudio(m,dt,0);return;}
  const d=Math.hypot(tg.x-m.pos.x,tg.z-m.pos.z);
  if(m.vanishT>=0){if((m.vanishT-=dt)<0)relocateFar(m);updateMonsterAudio(m,dt,0);return;}
  m.yaw=angLerp(m.yaw,Math.atan2(tg.x-m.pos.x,tg.z-m.pos.z),Math.min(1,dt*1.5));
  const seen=watchingMonster(m,tg)&&los(tg.x,tg.z,m.pos.x,m.pos.z);
  if(seen){m.watched=true;m.lurkSeen+=dt;}
  if(m.lurkBreath>0&&(m.lurkBreath-=dt)<=0&&!seen){
    sCreature(m,'breath',.75);
    if(tg.local&&captionT<=0){captionText='[Breathing, close behind you.]';captionT=4;}
  }
  if(d<CAI.SCARE.close){m.state='chase';m.lastSeen.set(tg.x,0,tg.z);m.lost=0;m.repath=0;chargeCue(m,tg.local);}
  else if(m.lurkSeen>=CAI.SCARE.hold){
    if(tg.local&&torchOn){torchGlitch=.5;sClick();m.vanishT=.2;}
    else if(tg.local&&!TORCH&&blackoutScare()){torchGlitch=.3;m.vanishT=.12;}
    else{m.state='stalk';m.stalkT=0;m.watchT=0;m.recoils=1;m.recoilT=rnd(1,1.4);m.path=[];m.stillT=0;}
  }else if(m.lurkT>CAI.SCARE.wait){m.state='stalk';m.stalkT=0;m.watchT=0;m.recoils=0;m.recoilT=0;m.path=[];m.repath=0;m.stillT=0;m.lastSeen.set(tg.x,0,tg.z);}
  m.g.position.copy(m.pos);m.g.rotation.y=m.yaw;
  updateMonsterAudio(m,dt,0);
}
function updateMonster(m,dt){
  if(m.boss){updateBoss(m,dt);return;}
  if(m.motor){if(!m.motor.state.used)m.motor.stop();m.motor.state.used=false;}
  easeHang(m,dt);
  if(m.dead){if(m.g.visible){m.deadT+=dt;if(m.deadT>18)m.g.visible=false;}return;}
  if(m.dormant){updateSleeper(m,dt);return;}
  if(m.roost){updateRoost(m,dt);return;}
  // Still dropping off the ceiling: it cannot move or strike until it lands.
  if(m.hang>.05){m.g.userData.speed=0;updateMonsterAudio(m,dt,0);return;}
  // Getting up off the floor: it cannot move or strike until it stands.
  if(m.riseT>0){m.riseT=Math.max(0,m.riseT-dt);m.g.userData.speed=0;m.lungeT=Math.max(0,m.lungeT-dt);updateMonsterAudio(m,dt,0);return;}
  if(m.state==='lurk'){updateLurk(m,dt);return;}
  resolve(m.pos,m.stats.radius);
  const previousState=m.state,sneaky=m.kind==='stalker'||m.kind==='crawler';
  m.spotCD=Math.max(0,m.spotCD-dt);m.stagger=Math.max(0,m.stagger-dt);m.attackT=Math.max(0,m.attackT-dt);m.screamT=Math.max(0,m.screamT-dt);m.lungeT=Math.max(0,m.lungeT-dt);
  m.lungeCD=Math.max(0,m.lungeCD-dt);m.lungeBoost=Math.max(0,m.lungeBoost-dt);m.watched=false;
  const tgs=targets();m.senseT-=dt;
  if(m.senseT<=0){
    m.senseT=.12+Math.random()*.06;let nearest=1e9;m.seenTarget=null;m.heardTarget=null;
    for(const c of tgs){const d=Math.hypot(c.x-m.pos.x,c.z-m.pos.z);
      if(d<nearest&&monsterSees(m,c)){m.seenTarget=c;nearest=d;m.canWalkStraight=movementClear(m.pos.x,m.pos.z,c.x,c.z,m.stats.radius);}
      if(!c.hidden&&grace<=0&&d<CAI.hearRange(m.stats,c,m.listenT>0)&&(!m.heardTarget||c.running))m.heardTarget=c;
    }
  }
  const tg=m.seenTarget&&tgs.find(c=>c.local===m.seenTarget.local&&!c.hidden);
  const heard=m.heardTarget&&tgs.find(c=>c.local===m.heardTarget.local&&!c.hidden),sees=!!tg;
  if(sees){
    const distance=Math.hypot(tg.x-m.pos.x,tg.z-m.pos.z);
    if(sneaky&&m.state!=='chase'&&distance>(m.kind==='crawler'?2.6:3.1)){
      if(m.state!=='stalk'){m.stalkT=0;m.watchT=0;m.repath=0;m.path=[];m.recoils=0;m.recoilT=0;m.stillT=0;}
      m.state='stalk';
    }else m.state='chase';
    m.lost=0;m.lastSeen.set(tg.x,0,tg.z);
  }else if(heard&&m.state!=='chase'&&!heard.running&&m.state!=='stalk'){
    // Only a footstep, not a sprint: it stops what it was doing and comes to look where the sound came from.
    if(m.state!=='search'||Math.hypot(heard.x-m.lastSeen.x,heard.z-m.lastSeen.z)>3){const fresh=m.state!=='search';m.lastSeen.set(heard.x,0,heard.z);beginSearch(m,false);if(fresh)m.listenT=.35;}
  }else if(heard&&m.state!=='chase'){
    if(m.state!=='stalk'){m.stalkT=0;m.watchT=0;m.repath=0;m.recoils=0;m.recoilT=0;m.stillT=0;}
    m.state=sneaky?'stalk':'chase';m.lastSeen.set(heard.x,0,heard.z);m.lost=0;
  }
  if(sees){m.tgV[0]=tg.vx||0;m.tgV[1]=tg.vz||0;m.listenT=0;}
  const oldX=m.pos.x,oldZ=m.pos.z;let speed=m.stats.walk;
  if(m.state==='stalk'){
    const watched=sees&&watchingMonster(m,tg);m.watched=watched;
    const prey=tg||heard,ld=prey?Math.hypot(prey.x-m.pos.x,prey.z-m.pos.z):1e9;
    // It keeps pace with its prey: the clock that ends the stalk only runs while they move or look at it.
    if(!prey||prey.moving||watched)m.stalkT+=dt;if(!sees&&!heard)m.lost+=dt;
    m.watchT=watched?m.watchT+dt:Math.max(0,m.watchT-dt*2);
    if(m.recoilT>0)recoilStep(m,prey,dt);
    // A Stalker caught in a torch beam from further off does not come on into it: it backs away out of the light,
    // still facing you, and comes round another way. Twice; the third time it runs at the light.
    else if(watched&&m.kind==='stalker'&&tg.torch&&ld>6.5&&m.recoils<2&&m.watchT>.3){m.recoils++;m.recoilT=rnd(.75,1.15);m.watchT=0;m.path=[];
      if(tg.local)sCreature(m,'chatter',.55);}
    // A brief, crooked stare is a warning, not an indefinitely frozen enemy.
    else if(m.watchT>1.35||m.stalkT>(m.kind==='crawler'?8:12)){m.state='chase';m.repath=0;}
    else if(m.lost>4)beginSearch(m);
    else if(watched&&m.kind==='stalker'){
      // Looked at, it does not move at all, not even to turn: only its head follows you.
    }else{
      // "One stopped every time I stopped": unseen, it walks when they walk and stops a beat after they stop, its
      // last step landing just after theirs; behind their back it closes the gap faster than it walks.
      const mir=CAI.mirrorStep(m.stillT,prey?prey.moving:true,dt,watched&&m.kind==='stalker');m.stillT=mir.still;
      if(mir.lateStep&&prey&&prey.local&&ld<16)sCreature(m,'step',.55);
      if(mir.move){
        speed=m.kind==='crawler'?.9:1.7;
        if(prey&&ld>CAI.MIRROR.rushFrom&&CAI.behindBack(prey.x,prey.z,prey.yaw,m.pos.x,m.pos.z))speed=m.kind==='crawler'?2.2:CAI.MIRROR.rush;
        m.repath-=dt;
        if(m.repath<=0){stalkRoute(m,sees?tg:null);m.repath=1.1;}
        followPath(m,speed,dt);
      }
    }
  }
  if(m.state==='chase'){
    if(previousState!=='chase')chargeCue(m,!!tg?.local);
    if(sees&&m.kind==='shrieker'&&m.screamT<=0){
      m.screamT=16;if(previousState==='chase')sCreature(m,'scream');m.anim.scream(1.6);
      alertMonsters(28,m.pos.x,m.pos.z);m.lastSeen.set(tg.x,0,tg.z);
    }
    speed=m.stats.chase*(m.stagger>0?(m.kind==='warden'?.85:.35):1);
    if(m.kind==='crawler')speed*=Math.sin(t*8+m.g.userData.phase*.2)>.15?1.12:.62;
    // Lunge: a short committed burst at close range in a clear straight line (never through doors, never from stalk).
    const st=m.stats,ld=tg?Math.hypot(tg.x-m.pos.x,tg.z-m.pos.z):1e9;
    if(sees&&m.canWalkStraight&&m.stagger<=0&&m.lungeCD<=0&&ld<=st.lungeRange&&ld>st.radius+PR+.35){
      m.lungeBoost=st.lungeTime;m.lungeCD=st.lungeTime+st.lungeCooldown;m.lungeT=.3;
      if(tg.local&&ld<4)camFX.addTrauma(.3);
    }
    if(m.lungeBoost>0)speed=st.chase*st.lungeSpeed*(m.stagger>0?.35:1);
    const mo=_motorOpts;mo.burst=m.lungeBoost>0&&m.stagger<=0;mo.arrive=false;mo.corner=null;mo.face=false;
    const locked=roomDoors.find(d=>!d.open&&RULES.insideRoom(d.room,m.lastSeen.x,m.lastSeen.z));
    if(!sees)m.lost+=dt;
    if(locked){
      const d=Math.hypot(m.pos.x-locked.box.x,m.pos.z-locked.box.z);
      if(d<2.4){
        m.yaw=angLerp(m.yaw,Math.atan2(locked.box.x-m.pos.x,locked.box.z-m.pos.z),Math.min(1,dt*4));
        if(tgs.some(c=>c.torch&&RULES.insideRoom(locked.room,c.x,c.z)))m.lost=0;
        locked.health-=dt*(locked.locked?(m.kind==='warden'?6:2):(m.kind==='warden'?10:6));
        if(m.attackT<=0){m.attackT=1.3;m.lungeT=.3;m.anim.attack();sThud(locked.box.x,1,locked.box.z,.35,m.kind==='warden'?75:150);}
        if(locked.health<=0){locked.open=true;locked.locked=false;locked.revision++;m.repath=0;showMsg('Broken',2);}
      }else{m.repath-=dt;if(m.repath<=0){setPathTo(m,locked.box.x,locked.box.z+S);m.repath=.8;}followPath(m,speed,dt);}
    }else if(sees&&m.canWalkStraight){
      // In the open the pack spreads: the closest runs straight in, the others cut across or come round the side; a
      // Crawler with a torch in its face skitters from side to side as it comes.
      let ax=tg.x,az=tg.z;
      if(m.lungeBoost<=0){
        let rank=0;for(const o of monsters)if(o!==m&&!o.dead&&!o.dormant&&o.state==='chase'&&o.seenTarget&&o.seenTarget.local===tg.local&&Math.hypot(o.pos.x-tg.x,o.pos.z-tg.z)<ld)rank++;
        const fp=CAI.flankPoint(rank,m.pos.x,m.pos.z,tg.x,tg.z,tg.vx,tg.vz,m.flank);
        if(fp&&movementClear(m.pos.x,m.pos.z,fp[0],fp[1],m.stats.radius)){ax=fp[0];az=fp[1];}
        else if(m.kind==='crawler'&&tg.torch&&watchingMonster(m,tg)){
          const off=CAI.dodge(t,monsters.indexOf(m),ld),ux=(tg.x-m.pos.x)/ld,uz=(tg.z-m.pos.z)/ld,qx=tg.x-uz*off,qz=tg.z+ux*off;
          if(off&&movementClear(m.pos.x,m.pos.z,qx,qz,m.stats.radius)){ax=qx;az=qz;}
        }
      }
      moveToward(m,ax,az,speed,dt,mo);m.path=[];}
    else if(sees){m.repath-=dt;if(m.repath<=0){setPathTo(m,tg.x,tg.z);m.repath=.5;}followPath(m,speed,dt);}
    else {m.repath-=dt;if(m.repath<=0){setPathTo(m,m.lastSeen.x,m.lastSeen.z);m.repath=.75;}followPath(m,speed,dt);}
    if(!sees&&m.lost>(locked?5.2:8))beginSearch(m);
  }else if(m.state==='search'){
    speed=m.stats.search;searchStep(m,speed,dt);
  }else if(m.state==='wander'){if(!m.path.length)pickWander(m);followPath(m,speed,dt,true);}
  if(m.state!=='search')m.listenT=0;
  if(canRoost(m)){m.calm=m.state==='wander'&&!tgs.some(c=>Math.hypot(c.x-m.pos.x,c.z-m.pos.z)<ROOST.sight+3)?m.calm+dt:0;if(m.calm>ROOST.calm)perch(m);}
  m.pos.y=0;resolve(m.pos,m.stats.radius);
  for(const other of monsters){if(other===m||other.dead||other.dormant||other.roost)continue;const dx=m.pos.x-other.pos.x,dz=m.pos.z-other.pos.z,d=Math.hypot(dx,dz),gap=m.stats.radius+other.stats.radius;
    if(d<gap&&d>.0001){m.pos.x+=dx/d*(gap-d)*.35;m.pos.z+=dz/d*(gap-d)*.35;}
  }
  resolve(m.pos,m.stats.radius);
  if(tgs.some(c=>(c.y||0)<m.stats.height&&RULES.blocksCircleMove({x:oldX,z:oldZ},m.pos,m.stats.radius,{x:c.x,z:c.z,r:PR}))){m.pos.x=oldX;m.pos.z=oldZ;}
  m.g.position.copy(m.pos);m.g.rotation.y=m.yaw;
  const moved=Math.hypot(m.pos.x-oldX,m.pos.z-oldZ);m.g.userData.speed=moved/Math.max(dt,.001);m.g.userData.chasing=m.state==='chase';
  updateMonsterAudio(m,dt,moved);
  const d=Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z);dramaWatch(m,d,m.lungeBoost>0);
  if(localInDanger()&&m.attackT<=0&&d<m.stats.radius+PR+.35&&P.pos.y<(m.kind==='crawler'?.6:1.3)&&los(m.pos.x,m.pos.z,P.pos.x,P.pos.z)){
    m.attackT=m.kind==='warden'?1.7:1.1;damagePlayer(m);
  }
}
function updateThreats(dt){
  grace=Math.max(0,grace-dt);stingerCD=Math.max(0,stingerCD-dt);
  looseSupplies(dt);
  if(isEclipse()){eclipseStep(dt);return;}
  if(isOssuary()){ossuaryStep(dt);return;}
  if(isHeart()){heartStep(dt);return;}
  if(isCity()){cityStep(dt);return;}
  if(!NET.inGame||NET.role==='host')updateMonsters(dt);else guestMonsters(dt);
}
function updateMonsters(dt){
  let target=0;nearestD=99;
  const st0=state;
  if(!aiFrozen)scareDirector(dt);
  for(const m of monsters){
    if(!aiFrozen){
      // Sub-step fast movers (lunging crawlers reach ~10 m/s) so no step skips collision or attack checks.
      const top=m.dead||m.state!=='chase'?m.stats.search:m.stats.chase*(m.lungeBoost>0?m.stats.lungeSpeed:1.12);
      const n=Math.max(1,Math.ceil(top*dt/.25));
      for(let k=0;k<n&&state===st0;k++)updateMonster(m,dt/n);
      if(state!==st0)return;
    }
    if(m.dead||m.dormant||m.state==='roost')continue;const d=Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z);nearestD=Math.min(nearestD,d);
    if(m.state==='lurk')continue;target=Math.max(target,m.state==='chase'?Math.max(0,1-d/32):m.state==='stalk'?Math.max(0,1-d/6)*.18:Math.max(0,1-d/14)*.35);
  }
  danger+=(target-danger)*Math.min(1,dt*2);
}
// Procedural run/stalk/lunge/hit/death animation (HollowMonsterAnim). One input object is reused (zero allocation).
const animIn={speed:0,state:'wander',lunge:0,stagger:0,turn:0,watched:false,time:0,effects:true,dead:false,listen:false};
function animateMonster(m,dt){
  const u=m.g.userData;if(m.dead)u.glow.intensity=0;if(!m.g.visible)return;
  const close=state==='caught'&&m===caughtBy,sly=m.state==='stalk'||m.state==='lurk';
  // Stop-motion while it stalks or lurks: the frame is held, then the body jumps on to where it has got to.
  const stut=sly&&preferences.effects===true&&!close&&!m.dead&&!m.dormant&&m.hang<=0&&state!=='caught';
  if(stut){
    m.stutAcc+=dt;
    // (A held frame never trails the real body by much more than a metre: then it jumps.)
    if(m.stutHeld&&m.stutAcc<m.stutHold&&m.g.position.distanceToSquared(m.stutPos)<1.44){m.g.position.copy(m.stutPos);m.g.quaternion.copy(m.stutQ);eyeshine(m);return;}
    dt=m.stutAcc;m.stutAcc=0;m.stutHold=CAI.stutterHold(Math.random(),Math.random());
  }else{m.stutAcc=0;m.stutHeld=false;}
  const sp=u.speed||0;
  u.phase+=dt*sp*4.8; // the crawler speed burst in updateMonster still reads it
  let dy=m.yaw-m.animYaw;dy-=Math.round(dy/(2*Math.PI))*2*Math.PI;m.animYaw=m.yaw;
  animIn.speed=state==='caught'?0:sp;animIn.state=close?'chase':m.state==='lurk'?'stalk':m.state;
  animIn.lunge=m.lungeBoost>0?1:(m.lungeT||0);animIn.stagger=m.stagger||0;animIn.turn=dt>0?dy/dt:0;
  animIn.watched=m.watched===true;animIn.listen=m.listenT>0;animIn.time=t;animIn.effects=preferences.effects===true;animIn.dead=m.dead===true||m.dormant===true;
  const pose=m.anim.update(dt,animIn);
  if(close&&kill.on)killJoints(pose);
  HollowMonsterAnim.apply(m.g,pose,m.pos.x,m.pos.z,m.yaw,close);
  if(m.boss)bossPose(m,dt,close);
  if(m.hang>0&&!close)hangPose(m);
  if(m.face)animateFace(m,dt,pose,close&&kill.on);
  if(close&&kill.on)killPlace(m);
  if(pose.footstep&&!m.dead)onMonsterFootstep(m,pose.stepIntensity);
  if(stut){m.stutPos.copy(m.g.position);m.stutQ.copy(m.g.quaternion);m.stutHeld=true;}
  eyeshine(m);
}
// Eyeshine: in the dark the eyes are dull, but a torch beam full on them turns up two pale points, like an animal's
// at the roadside. Two additive sprites on the head joint, made the first time they are needed.
const GLINT_AT={warden:[.072,.108,.24],stalker:[.053,.106,.18],crawler:[.055,.06,.2],shrieker:[.046,.19,.22]};
let glintTex=null;
function glintFor(m){
  if(m.glint!==undefined)return m.glint;
  const at=GLINT_AT[m.kind],head=m.g.userData.head;if(!at||!head)return m.glint=null;
  if(!glintTex){const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d'),gr=x.createRadialGradient(16,16,0,16,16,16);
    gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.25,'rgba(230,255,220,.75)');gr.addColorStop(1,'rgba(200,255,190,0)');x.fillStyle=gr;x.fillRect(0,0,32,32);
    glintTex=new THREE.CanvasTexture(c);glintTex.colorSpace=THREE.SRGBColorSpace;}
  const mat=new THREE.SpriteMaterial({map:glintTex,color:0xe2f5d2,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,toneMapped:false});
  const grp=new THREE.Group();grp.name='eyeshine';grp.visible=false;
  for(const side of [-1,1]){const sp=new THREE.Sprite(mat);sp.position.set(side*at[0],at[1],at[2]);sp.scale.setScalar(m.kind==='warden'?.075:.06);sp.raycast=()=>{};sp.castShadow=false;grp.add(sp);}
  head.add(grp);return m.glint={grp,mat};
}
function eyeshine(m){
  if(m.glint===null)return;
  let k=0;
  if(!m.dead&&!m.dormant&&state==='play'&&m.hang<=.05)k=CAI.eyeshine(P.pos.x,P.pos.z,P.yaw,torchOn&&torchGlitch<=0,m.pos.x,m.pos.z,m.yaw);
  if(k>0&&!los(P.pos.x,P.pos.z,m.pos.x,m.pos.z))k=0;
  if(k<=0&&!m.glint)return;
  const g=glintFor(m);if(!g)return;
  // A stalking or lurking body's eyes catch the light harder: they are fixed on you.
  g.mat.opacity=Math.min(1,k*(m.state==='stalk'||m.state==='lurk'?1:.6));g.grp.visible=g.mat.opacity>.01;
}

// The face over the body: lip movement with its voice, the silent scream while stared at, the head that snaps round to
// you, and the convulsions (heads.js). A convulsion close by cracks like breaking joints.
const faceIn={voice:null,mouth:0,lunge:0,chasing:false,stalking:false,watched:false,dead:false,dormant:false,kill:false,still:false,effects:true,lookX:null,lookY:0,lookZ:0};
let crackAt=-99;
function animateFace(m,dt,pose,killing){
  const f=faceIn,d=Math.hypot(camera.position.x-m.pos.x,camera.position.z-m.pos.z),alive=!m.dead&&!m.dormant;
  f.voice=m.voiceId!=null&&creatureAudio?creatureAudio.level(m.voiceId):null;
  f.mouth=pose.mouth;f.lunge=animIn.lunge;f.chasing=m.state==='chase';f.stalking=m.state==='stalk'||m.state==='lurk';
  f.watched=alive&&state==='play'&&m.state!=='chase'&&d<10&&playerSees(m);
  f.dead=m.dead===true;f.dormant=m.dormant===true;f.kill=killing;f.still=aiFrozen&&!killing;f.effects=preferences.effects===true;
  // It looks at whoever is watching this screen once it has noticed anything, or when they come close.
  const aware=alive&&state==='play'&&(m.state!=='wander'&&m.state!=='sleep'||d<8);
  f.lookX=aware?camera.position.x:null;f.lookY=camera.position.y;f.lookZ=camera.position.z;
  if(m.face.update(dt,f)&&alive&&state==='play'&&d<14&&t-crackAt>3){crackAt=t;sCreature(m,'chatter',.75);}
}

/* ---------- rifle ---------- */
function startReload(){
  const w=weaponDefs[weaponIndex];
  if(state!=='play'||reloadT>0||mag>=w.capacity)return;
  if(reserve<=0&&!infiniteAmmo()){showMsg('0',1.5);return;}
  const inHand=!atWheel();
  if(gunRig&&inHand)gunRig.reload(w.id,w.reload,mag<=0);
  if(gunFx&&inHand&&GFX.DUMPS[w.id])gunFx.dump(w.id,{count:w.capacity-mag,delay:w.reload*GFX.DUMPS[w.id].at});
  reloadT=w.reload;aiming=false;sReload();
}
const _pierceO=new THREE.Vector3(),_o=new THREE.Vector3(),_d=new THREE.Vector3(),_shotDir=new THREE.Vector3(),_shotQuat=new THREE.Quaternion(),_shotEuler=new THREE.Euler(0,0,0,'YXZ');
// During fire(): [body, shooter position] for each sleeping body a pellet hit without killing it.
let shotWakes=null;
// Distance along the current pellet ray (_o, _d) to an upright cylinder of radius r at (x, z), or -1 when it misses.
function rayCircle(x,z,r){
  const ox=_o.x-x,oz=_o.z-z,a=_d.x*_d.x+_d.z*_d.z;if(a<.00001)return -1;
  const b=2*(ox*_d.x+oz*_d.z),c=ox*ox+oz*oz-r*r,disc=b*b-4*a*c;if(disc<0)return -1;
  const sq=Math.sqrt(disc);let at=(-b-sq)/(2*a);if(at<0)at=(-b+sq)/(2*a);return at;
}
// A round stopped by the world: the march found the wall within its last .13 m step; halve down to a few millimetres,
// then tell the face it struck by which axis crossed into it, and leave a hole there.
function bulletHole(o,d,dist,w){
  const size=GFX.GUNS[w.id]?.hole||0;if(!size)return;
  let a=Math.max(0,dist-.13),b=dist;
  for(let i=0;i<6;i++){const m=(a+b)/2;if(blocksRay(o.x+d.x*m,o.y+d.y*m,o.z+d.z*m))b=m;else a=m;}
  _bhA.copy(o).addScaledVector(d,a);_bhB.copy(o).addScaledVector(d,b);
  let nx=0,ny=0,nz=0;
  if(blocksRay(_bhB.x,_bhA.y,_bhA.z))nx=-Math.sign(d.x);else if(blocksRay(_bhA.x,_bhA.y,_bhB.z))nz=-Math.sign(d.z);
  else if(blocksRay(_bhA.x,_bhB.y,_bhA.z))ny=-Math.sign(d.y);else{nx=-d.x;ny=-d.y;nz=-d.z;}
  gunFx.hole(_bhA.x,_bhA.y,_bhA.z,nx,ny,nz,size);
}
function fire(){
  if(reloadT>0||P.hidden||cinematic())return;
  fireQueued=false;
  const w=weaponDefs[weaponIndex];
  if(mag<=0){sDry();fireT=.3;semiFired=true;if(reserve>0||infiniteAmmo())startReload();else showMsg('0',1.5);return;}
  mag--;weapons[weaponIndex].mag=mag;fireT=w.interval;gunKick=1;flashT=w.bolt?0:.045;semiFired=true;sShot();NET.shots++;controls?.haptic(w.recoil>=.05||w.pellets>1?'heavy':'fire');
  if(!NET.inGame||NET.role==='host'){alertMonsters(w.noise,P.pos.x,P.pos.z,0);rouseByShot(P.pos.x,P.pos.z,w.noise);}
  else openLevel()?.startle?.(P.pos.x,P.pos.z,w.noise*2);
  _o.set(P.pos.x,P.pos.y+P.eye,P.pos.z);
  _shotQuat.setFromEuler(_shotEuler.set(P.pitch,P.yaw,0,'YXZ'));_shotDir.set(0,0,-1).applyQuaternion(_shotQuat);
  const wheel=atWheel();if(wheel)wheelShot(_o,_shotDir);
  const spread=(w.spread*(aiming?.4:1)*(P.crouching?.65:1)+(P.moving?.008:0))*(GFX?GFX.bloomSpread(spreadBloom):1);
  burstN=burstQuiet<.3?burstN+1:0;burstQuiet=0;if(GFX)spreadBloom=GFX.bloomStep(spreadBloom,w,0,true);
  // The launcher's shell, the rocket and the flamethrower's stream are not bullets (ordnance.js).
  if(w.blast||w.flame){
    if(gunRig)gunRig.fire(w.id,w.interval,w.recoil);
    if(gunFx)gunFx.shot(w.id,{eject:-1,interval:w.interval,flash:rigOn&&preferences.effects});
    heavyShot(w,spread);
    const recoil=w.recoil*(aiming?.65:1);camFX.kick(recoil,rnd(-1,1)*w.recoil*.25);P.pitch=Math.min(1.35,P.pitch+recoil*.35);
    if(w.blast)camFX.addTrauma(w.blast==='rocket'?.32:.16);
    return;
  }
  dopaShotBegin();shotWakes=[];shotStamp++;
  let didHit=false,hitPartner=false,firstHit=null,firstBest=null,firstWall=48,nemDamage=0,nemHead=false;nemMemory?.shot();
  // Phase 1 traces every pellet (regions, damage, a running tally per creature); phase 2 plays what they did.
  const struck=[],targets=[],foes=new Map();
  const rigMuzzle=rigOn&&!!gunRig.muzzle(_atmMz);
  if(atm&&!wheel&&!rigMuzzle&&gun.userData.muzzlePosition)_atmMz.copy(gun.userData.muzzlePosition).applyEuler(gun.rotation).add(gun.position);
  const eject=gunRig&&!wheel?gunRig.fire(w.id,w.interval,w.recoil):-1;
  if(gunFx&&!wheel)gunFx.shot(w.id,{eject:rigOn?eject:0,interval:w.interval,velocity:P.vel,ground:P.groundY,flash:rigOn&&preferences.effects});
  if(w.pellets>1)fxFlash=.55;
  for(let pellet=0;pellet<w.pellets;pellet++){
    _d.copy(_shotDir);_d.x+=rnd(-spread,spread);_d.y+=rnd(-spread,spread);_d.z+=rnd(-spread,spread);_d.normalize();
    let wallDistance=48;
    for(let st=.1;st<48;st+=.13){if(blocksRay(_o.x+_d.x*st,_o.y+_d.y*st,_o.z+_d.z*st)){wallDistance=st;break;}}
    let best=null,distance=wallDistance;
    for(const m of monsters){if(m.dead||m.hitStamp===shotStamp&&m.shot.hp<=0)continue;
      // Up on the ceiling (or on its way) it is hit where its mesh is.
      if(m.hang>.3){if(rayCircle(m.pos.x,m.pos.z,1.8)>=0&&meshHit(m,_o,_d,distance,_meshHit)){distance=_meshHit.distance;best={m,y:m.stats.height*.5};}continue;}
      // A body on the floor is three low cylinders along it; a hit there is never a headshot.
      if(m.dormant){for(let k=0;k<6;k+=2){const at=rayCircle(m.lay[k],m.lay[k+1],m.layR);if(at<0||at>=distance)continue;const y=_o.y+_d.y*at;if(y<.02||y>.6)continue;distance=at;best={m,y:Math.min(y,m.stats.head-.01),lay:k/2};}continue;}
      const ox=_o.x-m.pos.x,oz=_o.z-m.pos.z,a=_d.x*_d.x+_d.z*_d.z;if(a<.00001)continue;
      const radius=m.stats.radius,b=2*(ox*_d.x+oz*_d.z),c=ox*ox+oz*oz-radius*radius,disc=b*b-4*a*c;if(disc<0)continue;
      const sq=Math.sqrt(disc);let at=(-b-sq)/(2*a);if(at<0)at=(-b+sq)/(2*a);if(at<0||at>=distance)continue;
      const y=_o.y+_d.y*at;if(y<.06||y>m.stats.height)continue;distance=at;best={m,y};
    }
    // Friendly fire: the partner is a 0.3 m upright cylinder (lower when crouched); a locker hides them.
    if(NET.inGame)for(const R of REMOTES.values()){if(!liveRemote(R)||R.raw.hidden||ride&&R.rd&&R.rd[0]===ride.id||!R.rig||!R.rig.avatar.visible)continue;
      const ox=_o.x-R.pos.x,oz=_o.z-R.pos.z,a=_d.x*_d.x+_d.z*_d.z,b=2*(ox*_d.x+oz*_d.z),c=ox*ox+oz*oz-.09,disc=b*b-4*a*c;
      if(a>.00001&&c>0&&disc>=0){const at=(-b-Math.sqrt(disc))/(2*a),y=_o.y+_d.y*at-(R.raw.y||0),top=R.raw.crouch?1.2:1.8;
        if(at>0&&at<distance&&y>.06&&y<top){distance=at;best={mate:R,y,head:y>top-.26};}}
    }
    if(levelWorld()){const foe=levelWorld().trace(_o,_d,distance);if(foe){distance=foe.distance;best={foe};}}
    {let at=nemesisHeadTrace(_o,_d,distance);if(at>=0){distance=at;best={nem:true};}
      else if((at=nemesisTrace(_o,_d,distance))>=0){distance=at;best={nem:!nem.skin&&_o.y+_d.y*at>nem.stats.head-.3};}}
    const hit=_o.clone().addScaledVector(_d,Math.max(0,distance-.04));
    if(!pellet){firstHit=hit;firstBest=best;firstWall=wallDistance;}
    // A flare and a bolt are seen in flight or where they land, not as a tracer.
    const streak=(w.pellets===1||pellet%3===0)&&!w.flare&&!w.bolt;
    if(atm&&streak)atm.tracer(_o.x,_o.y,_o.z,hit.x,hit.y,hit.z,wheel?{muzzle:null}:rigMuzzle||gun.userData.muzzlePosition?{muzzle:_atmMz}:undefined);
    if(best&&best.nem!==undefined){
      didHit=true;nemDamage+=RULES.weaponDamage(w.id,best.nem,distance,'stalker');if(best.nem){nemHead=shotHit.headshot=true;nemHeadD=distance;}if(atm)atm.blood(hit.x,hit.y,hit.z,{dir:_d,amount:best.nem?1.4:w.pellets>1?.4:1});else puff(hit,true);
      continue;
    }else if(best&&best.mate){
      didHit=true;if(atm)atm.blood(hit.x,hit.y,hit.z,{dir:_d,amount:w.pellets>1?.4:1});else puff(hit,true);
      const R=best.mate;NET.ff[R.peer]=(NET.ff[R.peer]||0)+RULES.weaponDamage(w.id,best.head,distance,'partner')*FRIENDLY_FIRE;
      R.rig.avatar.userData.flinch(_d.x*Math.cos(R.yaw)-_d.z*Math.sin(R.yaw));
      if(!hitPartner)showMsg(R.nm,1.2);hitPartner=true;
    }else if(best&&best.foe){
      didHit=true;const {e,head}=best.foe,f=foes.get(e)||{damage:0,head:false,distance,dir:_d.clone()};
      f.damage+=RULES.weaponDamage(w.id,head,distance,'stalker');f.head=f.head||head;foes.set(e,f);
      dopaShotHit(e,head,distance);
      // The anti-materiel round goes on through the body into whatever stands behind it, at three quarters.
      if(w.pierce){let at=distance+.8,n=0;
        while(n<w.pierce&&at<wallDistance){_pierceO.copy(_o).addScaledVector(_d,at);const nx=levelWorld().trace(_pierceO,_d,wallDistance-at);if(!nx)break;at+=nx.distance+.8;if(nx.e===e)continue;
          const g=foes.get(nx.e)||{damage:0,head:false,distance:at,dir:_d.clone()};g.damage+=RULES.weaponDamage(w.id,nx.head,at,'stalker')*.75;g.head=g.head||nx.head;foes.set(nx.e,g);n++;}}
      continue;
    }else if(best){
      didHit=true;
      if(best.m.hitStamp!==shotStamp)targets.push(best.m);
      struck.push(tracePellet(best.m,best,distance,wallDistance,w));
      continue;
    }else if(wallDistance<48&&atm){
      if(streak){const k=.12;_atmNd.copy(_d).negate();
        if(metalAt(hit.x,hit.z))atm.sparks(hit.x-_d.x*k,hit.y-_d.y*k,hit.z-_d.z*k,{dir:_atmNd,count:16});
        else atm.debris(hit.x-_d.x*k,hit.y-_d.y*k,hit.z-_d.z*k,{dir:_atmNd,scale:.5});}
    }else if(wallDistance<48)puff(hit,false);
    if(!best&&wallDistance<48&&gunFx)bulletHole(_o,_d,wallDistance,w);
    audioBullet(hit,best,distance,wallDistance);
  }
  // Phase 2: each pellet's wound and spray, then each creature takes the whole shot at once.
  const guest=NET.inGame&&NET.role==='guest';
  let gib=false,heavy=false,killedAny=false,heavyHead=false;
  const shotLog={weapon:w.id,pellets:w.pellets,hits:[],targets:[]};
  for(let k=0;k<struck.length;k++){const rec=struck[k];playPellet(rec,w,k);if(shotLog.hits.length<16)shotLog.hits.push({index:monsters.indexOf(rec.m),region:rec.region,damage:rec.damage,mesh:!!rec.object,exit:!!rec.exit});}
  for(const m of targets){
    const s=m.shot,r=strikeMonster(m,w,guest),v=r.v;
    gib=gib||(r.killed&&v.gib);killedAny=killedAny||r.killed;heavyHead=heavyHead||s.heavyHead;
    heavy=heavy||s.maxPellet>=2||s.damage>=3.5||(r.killed&&(v.gib||!!v.sever));
    shotLog.targets.push({index:monsters.indexOf(m),kind:m.kind,damage:s.damage,pellets:s.pellets,region:v.region,head:s.head,killed:r.killed,
      gib:r.killed&&v.gib,jaw:r.killed&&v.jaw,sever:r.killed?v.sever:'',chunks:v.chunks,kneel:!r.killed&&v.kneel&&!m.dormant&&!m.boss,deathForce:v.deathForce,
      knock:m.boss?0:Math.hypot(s.knockX,s.knockZ),strength:Math.min(2,s.strength)});
  }
  if(nemDamage>0)nemesisShot(nemDamage,nemHead,nemHeadD);
  for(const [e,f] of foes){const killed=levelWorld().hit(e,f.damage,f.dir);killedAny=killedAny||killed;heavyHead=heavyHead||killed&&f.head;}
  if(struck.length)lastShot=shotLog;
  shotHit.heavy=heavy;
  const woken=shotWakes;shotWakes=null;
  for(const [m,src] of woken)if(!m.dead&&m.dormant)wakeMonster(m,src);
  dopaShotEnd();
  // A head coming apart freezes the moment a little longer; so does a heavy round to the head that does not kill.
  if(gib&&hitstopT<.07)dopaHitstop(.07);else if(heavyHead&&!killedAny&&hitstopT<.03)dopaHitstop(.03);
  if(didHit){hitMarkerT=.16;audioHitTick();}
  if(hitPartner)sendNet(true);
  const recoil=w.recoil*(aiming?.65:1);camFX.kick(recoil,rnd(-1,1)*w.recoil*.25);
  // The climb and the sideways walk of a burst (gunfx.js recoilKick); half the climb comes back once the trigger is let go.
  if(GFX){const k=GFX.recoilKick(w,burstN,{aiming,crouching:P.crouching});P.pitch=Math.min(1.35,P.pitch+k.pitch);P.yaw-=k.yaw;recoilOwed=Math.min(.12,recoilOwed+k.pitch*.5);}
  else{P.pitch=Math.min(1.35,P.pitch+recoil*.35);P.yaw+=rnd(-.001,.001);}
  if(w.id==='shotgun'||w.id==='coach')camFX.addTrauma(w.id==='coach'?.24:.2);
  if(w.flare)launchFlare(firstHit,firstBest);
  if(w.bolt)dropBolt(firstHit,firstBest,firstWall);
}
/* ---------- flares, bolts and the bash (arsenal.js) ---------- */
// A flare flies from the muzzle to where the shot stopped. In a creature it sticks and sets it burning; on the floor
// or against a wall it lies burning for FLARE.burn s, lighting the place red and pulling awake creatures to it. Every
// survivor sees every flare ('fl'); the host (or a solo run) does the luring.
function launchFlare(hit,best){
  if(!arsenal||!hit)return;
  // The gun rides the first-person layer in the camera's frame, so its muzzle is carried into the world by the camera.
  if(atWheel())_flFrom.copy(_o);
  else if(rigOn&&gunRig.muzzle(_flFrom)){camera.updateMatrixWorld();camera.localToWorld(_flFrom);}
  else if(gun.userData.muzzlePosition){_flFrom.copy(gun.userData.muzzlePosition).applyEuler(gun.rotation).add(gun.position);camera.updateMatrixWorld();camera.localToWorld(_flFrom);}else _flFrom.copy(_o);
  let follow=null;
  if(best&&best.m){const m=best.m,y=Math.max(.3,Math.min(best.y,m.stats.height*.75));follow=()=>m.g&&m.g.visible?{x:m.pos.x,y:m.dormant?.25:y,z:m.pos.z}:null;ignite(m);}
  arsenal.flare(_flFrom,hit,{follow});
  if(NET.inGame&&NET.g)NET.g.emit('fl',[NET.gen,r2(_flFrom.x),r2(_flFrom.y),r2(_flFrom.z),r2(hit.x),r2(hit.y),r2(hit.z)]);
}
function onFlare(d,peer){
  if(!arsenal||!Array.isArray(d)||d.length!==7||d[0]!==NET.gen||!NET.inGame||!REMOTES.get(peer))return;
  const v=d.slice(1);if(!v.every(x=>Number.isFinite(x)&&Math.abs(x)<20000))return;
  arsenal.flare({x:v[0],y:v[1],z:v[2]},{x:v[3],y:v[4],z:v[5]},{remote:true});
}
function flareEvents(list){
  const lures=!NET.inGame||NET.role==='host';
  for(const e of list){
    // Awake creatures within FLARE.lure m come to look; a sleeper right beside it stirs.
    if(e.type==='lure'&&lures)alertMonsters(AR.FLARE.lure,e.x,e.z,4);
    if(e.type==='land'&&weaponAudio)weaponAudio.impact('wood',{x:e.x,y:.2,z:e.z});
  }
}
// A creature hit by a flare burns: FLARE.ignite.damage every FLARE.ignite.every s. A partner's burn is counted like
// their shots (NET.dm); the host's creature takes it directly.
function ignite(m){
  if(!AR||m.dead)return;
  const I=AR.FLARE.ignite,entry=burning.find(b=>b.m===m);
  if(entry)entry.left=I.ticks;else burning.push({m,left:I.ticks,t:I.every});
}
function updateBurning(dt){
  if(!AR||!burning.length)return;
  const I=AR.FLARE.ignite,guest=NET.inGame&&NET.role==='guest';
  for(let i=burning.length-1;i>=0;i--){
    const b=burning[i],m=b.m;
    if(m.dead||b.left<=0){burning.splice(i,1);continue;}
    b.t-=dt;if(b.t>0)continue;
    b.t+=I.every;b.left--;
    if(guest){const k=monsters.indexOf(m);if(k>=0)NET.dm[k]=(NET.dm[k]||0)+I.damage;}
    else hitMonster(m,I.damage,null,false,.3);
  }
}
// A bolt lies where it stopped: stuck in a wall, or on the floor under whatever it hit. Walking over it takes it back.
function dropBolt(hit,best,wall){
  if(!arsenal||!hit||!best&&wall>=48)return;
  if(best&&best.m){const m=best.m;arsenal.bolt({x:m.pos.x+_shotDir.x*.35,y:.02,z:m.pos.z+_shotDir.z*.35},_shotDir);}
  else if(best)arsenal.bolt({x:hit.x,y:.02,z:hit.z},_shotDir);
  else arsenal.bolt(hit,_shotDir);
}
function recoverBolts(n){
  const i=weaponDefs.findIndex(w=>w.id==='crossbow');if(i<0||!n)return;
  if(i===weaponIndex){reserve+=n;weapons[i]={mag,reserve};}else weapons[i].reserve+=n;
  showMsg(`+${n}`,1.2);sPickup();
}
/* ---------- grenades, heavy guns and vehicles (ordnance.js, vehicles.js) ---------- */
// Six kinds of grenade: X throws the one in hand, holding X (or Z) picks the next kind carried. Frag and sticky blow
// creatures apart, the incendiary leaves the ground burning, the flashbang blinds whatever looks at it, smoke hides
// the survivor from every eye, and the saint's light drives the dead back and burns them. Each survivor carries their
// own; a partner's throw flies and bursts on every screen ('gr'), and only the thrower's machine deals its damage.
const UPV=new THREE.Vector3(0,1,0),_bDir=new THREE.Vector3(),_ordEye=new THREE.Vector3(),_ordDir=new THREE.Vector3(),_aimPt=new THREE.Vector3();
const r3=v=>Math.round(v*1000)/1000;
const ORDNANCE_CTX={blocks:(x,y,z)=>blocksRay(x,y,z),body:ordnanceBody,viewer:null};
const RIDE_WORLD={resolve:(p,r)=>{levelWorld()?.resolve(p,r);return p;},blocks:(x,y,z)=>!!levelWorld()?.blocks(x,y,z)};
function cleanGrenades(g){
  const out=freshGrenades();
  if(g&&typeof g==='object')for(const k of GKINDS)out[k]=Math.floor(finiteNumber(g[k],out[k],0,ORD?ORD.GRENADES[k].max:4));
  return out;
}
function grenadeCount(){let n=0;for(const k of GKINDS)n+=grenades[k]||0;return n;}
function cycleGrenade(){
  if(!ORD||state!=='play')return;
  const start=GKINDS.indexOf(grenadeKind);
  for(let i=1;i<=GKINDS.length;i++){const k=GKINDS[(start+i)%GKINDS.length];
    if(grenades[k]>0){if(k!==grenadeKind){grenadeKind=k;sClick();}showMsg(`${ORD.GRENADES[k].name} ×${grenades[k]}`,1.4);return;}}
  showMsg('×0',1.2);
}
function takeGrenades(kinds){
  if(!ORD)return;const got=[];
  for(const k of kinds||[]){const G=ORD.GRENADES[k];if(!G)continue;const before=grenades[k]||0;grenades[k]=Math.min(G.max,before+2);if(grenades[k]>before)got.push(`${G.short} +${grenades[k]-before}`);}
  if(!(grenades[grenadeKind]>0)){const k=(kinds||[]).find(v=>grenades[v]>0);if(k)grenadeKind=k;}
  sPickup('grenades');showMsg(got.length?got.join(' · '):'+0',2.2);
}
function makeGrenadeCrate(c,i){
  const group=new THREE.Group();group.position.set(c.x,0,c.z);dynamicWorld.add(group);
  group.rotation.y=((c.x*7.3+c.z*3.1)%1-.5)*.7;
  group.add(crateModel('grenades:'+c.kinds.join(),.72,.34,.5,(g,y)=>{const n=Math.max(1,c.kinds.length);
    for(let j=0;j<6;j++){const k=c.kinds[j%n],col=j%3,row=j/3|0;layGrenade(g,k,-.21+col*.21+(row?.03:-.02),y+(j===4?.03:.012),row?.1:-.1,j===1||j===5?.25:1.35+j*.09,j*1.9);}}));
  const label=worldLabel(c.kinds.map(k=>ORD.GRENADES[k].short.toUpperCase()).join(' · ')+' · [E]','#e7d9a2',1.25);label.scale.y=.4;label.position.set(0,.85,0);group.add(label);group.userData.label=label;
  return {id:'crate:'+i,type:'grenades',kinds:c.kinds.slice(),x:c.x,z:c.z,g:group,taken:false,room:{id:'crate'}};
}
function throwGrenade(){
  if(!ordnance||state!=='play'||grenadeCD>0||P.hidden||ride&&ride.seat===0||cinematic())return;
  if(!(grenades[grenadeKind]>0)){const next=GKINDS.find(k=>grenades[k]>0);if(!next){showMsg('×0',1.2);return;}grenadeKind=next;}
  grenades[grenadeKind]--;grenadeCD=ORD.THROW.cooldown;
  _ordEye.set(P.pos.x,P.pos.y+P.eye,P.pos.z);_ordDir.set(0,0,-1).applyEuler(_shotEuler.set(P.pitch,P.yaw,0,'YXZ'));
  const id=ordnance.throwGrenade(grenadeKind,_ordEye,_ordDir,{});
  ordnanceNet(0,grenadeKind,_ordEye,_ordDir);
  camFX.kick(.01,0);sMetal(0,520,.05);controls?.haptic('fire');
  showMsg(`${ORD.GRENADES[grenadeKind].short} ×${grenades[grenadeKind]}`,1.1);
  if(grenades[grenadeKind]<=0){const next=GKINDS.find(k=>grenades[k]>0);if(next)grenadeKind=next;}
  return id;
}
// type 0 a grenade (kind: its index in ORDER), 1 a shot (0 shell, 1 rocket), 2 a puff of the flamethrower.
function ordnanceNet(type,kind,from,dir){
  if(!NET.inGame||!NET.g)return;
  const k=type===0?GKINDS.indexOf(kind):type===1?(kind==='rocket'?1:0):0;
  NET.g.emit('gr',[NET.gen,type,k,r2(from.x),r2(from.y),r2(from.z),r3(dir.x),r3(dir.y),r3(dir.z)]);
}
function onOrdnance(d,peer){
  if(!ordnance||!Array.isArray(d)||d.length!==9||d[0]!==NET.gen||!NET.inGame||!REMOTES.get(peer))return;
  const v=d.slice(1);if(!v.every(x=>Number.isFinite(x)&&Math.abs(x)<20000))return;
  const [type,k,x,y,z,dx,dy,dz]=v,from={x,y,z},dir={x:dx,y:dy,z:dz};
  if(type===0&&GKINDS[k])ordnance.throwGrenade(GKINDS[k],from,dir,{remote:true});
  else if(type===1&&(k===0||k===1))ordnance.fire(k?'rocket':'shell',from,dir,{remote:true});
  else if(type===2)ordnance.flame(from,dir,9);
}
// Where the gun's muzzle is in the world (the gun rides the first-person layer in the camera's frame).
function muzzleWorld(out){
  if(rigOn&&gunRig.muzzle(out)){camera.updateMatrixWorld();camera.localToWorld(out);}
  else if(gun.userData.muzzlePosition){out.copy(gun.userData.muzzlePosition).applyEuler(gun.rotation).add(gun.position);camera.updateMatrixWorld();camera.localToWorld(out);}
  else out.copy(_o);
  if(blocksRay(out.x,out.y,out.z))out.copy(_o);
  return out;
}
// The launcher's shell, the rocket and the flamethrower: fire() hands them here instead of tracing bullets.
function heavyShot(w,spread){
  const from=muzzleWorld(_flFrom);
  _d.copy(_shotDir);_d.x+=rnd(-spread,spread);_d.y+=rnd(-spread,spread);_d.z+=rnd(-spread,spread);_d.normalize();
  if(w.blast){
    if(ordnance){ordnance.fire(w.blast,from,_d,{});ordnanceNet(1,w.blast,from,_d);}
    if(preferences.effects)fxFlash=Math.max(fxFlash,w.blast==='rocket'?.5:.3);
    if(atm)atm.debris(from.x,from.y,from.z,{dir:UPV,color:0x8a8478,sparks:0});
    return;
  }
  if(ordnance){ordnance.flame(from,_d,w.range||9);flameNet=(flameNet+1)%3;if(!flameNet)ordnanceNet(2,'',from,_d);}
  flameStrike(w);
}
// The flamethrower's stream: everything in a narrow cone out to its range, short of a wall, burns.
function flameStrike(w){
  const range=w.range||9,guest=NET.inGame&&NET.role==='guest',world=levelWorld();
  let wall=range;for(let st=.3;st<range;st+=.25){if(blocksRay(_o.x+_shotDir.x*st,_o.y+_shotDir.y*st,_o.z+_shotDir.z*st)){wall=st;break;}}
  let any=false;
  if(world){
    const hits=new Map();
    for(let p=0;p<w.pellets;p++){
      _d.copy(_shotDir);_d.x+=rnd(-.09,.09);_d.y+=rnd(-.07,.07);_d.z+=rnd(-.09,.09);_d.normalize();
      const foe=world.trace(_o,_d,wall);if(foe)hits.set(foe.e,(hits.get(foe.e)||0)+RULES.weaponDamage(w.id,false,foe.distance,'stalker'));
    }
    for(const [e,dmg] of hits){world.hit(e,dmg,_bDir.set(_shotDir.x,0,_shotDir.z).normalize().clone());burnFoe(e);any=true;}
  }
  const flat=Math.hypot(_shotDir.x,_shotDir.z)||1;
  for(let k=0;k<monsters.length;k++){
    const m=monsters[k];if(m.dead||!m.g.visible)continue;
    const dx=m.pos.x-_o.x,dz=m.pos.z-_o.z,d=Math.hypot(dx,dz);if(d<.01||d>Math.min(wall+.6,range))continue;
    if((dx*_shotDir.x+dz*_shotDir.z)/(d*flat)<.9)continue;
    const dmg=RULES.weaponDamage(w.id,false,d,m.kind)*w.pellets;
    if(guest)NET.dm[k]=(NET.dm[k]||0)+dmg;else hitMonster(m,dmg,null,false,.4);
    ignite(m);any=true;
  }
  if(any)hitMarkerT=.16;
}
// A creature of a level's own world set burning (by the flamethrower or an incendiary) takes a little every half second.
function burnFoe(e){const b=foeBurn.find(v=>v.e===e);if(b)b.left=8;else foeBurn.push({e,left:8,t:.5});}
function updateFoeBurn(dt){
  const world=levelWorld();if(!world){foeBurn.length=0;return;}
  for(let i=foeBurn.length-1;i>=0;i--){
    const b=foeBurn[i],e=b.e;if(e.dead||b.left<=0||e.state==='dead'||e.state==='down'){foeBurn.splice(i,1);continue;}
    b.t-=dt;if(b.t>0)continue;b.t+=.5;b.left--;world.hit(e,.35,UPV);
  }
}
const foeY=e=>e.K?(e.K.fly?e.pos.y:e.K.size*.55):e.stats&&e.stats.height?e.stats.height*.55:(e.pos.y||0)+1;
const foeR=e=>e.K?e.K.r:e.stats&&e.stats.radius?e.stats.radius:.45;
// What a shell, a rocket or a sticky bomb has run into: a creature there, and how to follow it.
function ordnanceBody(x,y,z,r){
  const world=levelWorld();
  if(world&&world.enemies)for(const e of world.enemies()){
    if(e.dead)continue;const ey=foeY(e);
    if(Math.hypot(e.pos.x-x,e.pos.z-z)<foeR(e)+r&&y>ey-1.3&&y<ey+1.3)return {follow:()=>e.dead?null:{x:e.pos.x,y:foeY(e),z:e.pos.z}};
  }
  for(const m of monsters){
    if(m.dead||!m.g.visible)continue;
    if(Math.hypot(m.pos.x-x,m.pos.z-z)<m.stats.radius+r&&y<m.stats.height+.2)return {follow:()=>m.dead?null:{x:m.pos.x,y:m.stats.height*.6,z:m.pos.z}};
  }
  return null;
}
// Nothing solid between a blast and a point: a gravestone or a wall takes it.
function clearBetween(a,x,y,z){
  const dx=x-a.x,dy=y-a.y,dz=z-a.z,d=Math.hypot(dx,dy,dz);
  for(let s=.4;s<d-.5;s+=.35){const k=s/d;if(blocksRay(a.x+dx*k,Math.max(.3,a.y+dy*k),a.z+dz*k))return false;}
  return true;
}
function sBoom(x,y,z,size,kind){
  if(!AC)return;const n=AC.currentTime;
  // The recorded blast, its echo off the place, and the world holding its breath after one too close.
  if(kind!=='smoke'&&samples?.has('guns')){
    const d=Math.hypot(P.pos.x-x,P.pos.z-z);
    samples.at('guns','boom',x,y,z,{gain:Math.min(2.4,1.9*size),rate:(kind==='flash'?1.35:1)*rnd(.94,1.05),ref:9,rolloff:1,priority:4,wet:samples.wetness(d)*1.2,lowpass:d>30?Math.max(900,9000-d*110):0});
    if(d<9&&kind!=='flash')hush(.5,.25);
    if(kind!=='flash')return;size*=.45;
  }
  const p=makePanner(6,1);setPos(p,x,y,z);
  const flash=kind==='flash',s=noiseSrc(),f=AC.createBiquadFilter(),g=AC.createGain();f.type='lowpass';
  f.frequency.setValueAtTime(flash?6000:2000,n);f.frequency.exponentialRampToValueAtTime(flash?1200:140,n+.9);
  s.connect(f);f.connect(g);g.connect(p);env(g,n,.004,Math.min(1,.9*size),flash?.4:1.2);s.start(n,Math.random());s.stop(n+1.7);
  const o=AC.createOscillator(),og=AC.createGain();o.frequency.setValueAtTime(flash?160:80,n);o.frequency.exponentialRampToValueAtTime(26,n+.9);
  o.connect(og);og.connect(p);env(og,n,.005,Math.min(1,.8*size),1);o.start(n);o.stop(n+1.3);
}
// This frame's bursts and zone ticks (ordnance.update()): what they do to the creatures and to the survivor.
function applyOrdnance(list){
  if(!list||!list.length)return;
  for(const ev of list){
    if(ev.type==='boom')onBoom(ev);
    else if(ev.type==='zone')onZone(ev);
  }
}
function onBoom(ev){
  const near=Math.hypot(P.pos.x-ev.x,P.pos.y+1-ev.y,P.pos.z-ev.z),quiet=ev.kind==='smoke';
  if(!quiet){
    sBoom(ev.x,ev.y,ev.z,ev.kind==='rocket'?1.2:ev.kind==='holy'?.6:1,ev.kind);
    if(near<ev.radius*4)camFX.addTrauma(Math.min(.75,(1-near/(ev.radius*4))*(ev.kind==='rocket'||ev.id==='wreck'?.95:.6)));
    if(atm&&ev.kind!=='flash'&&ev.kind!=='holy')atm.debris(ev.x,Math.max(.2,ev.y),ev.z,{dir:UPV,color:0x3a2a1c,sparks:ev.kind==='fire'?0:12});
    if(ev.mine&&(!NET.inGame||NET.role==='host'))alertMonsters(ev.kind==='flash'?18:28,ev.x,ev.z,ev.kind==='holy'?0:10);
  }
  // A flashbang that goes off where the survivor can see it whites out the screen.
  if(ev.kind==='flash'&&near<ev.radius*1.4&&los(P.pos.x,P.pos.z,ev.x,ev.z)&&preferences.effects){
    const look=(-Math.sin(P.yaw)*(ev.x-P.pos.x)-Math.cos(P.yaw)*(ev.z-P.pos.z))/Math.max(.5,Math.hypot(ev.x-P.pos.x,ev.z-P.pos.z));
    fxFlash=Math.max(fxFlash,look>.2?1:.45);
  }
  if(ev.mine)blastDamage(ev);
  // Your own blast throws you and hurts, but never quite kills: the creatures do that.
  if(localInDanger()&&ev.damage>1&&ev.id!=='wreck'&&ORD){
    const k=ORD.falloff(near,ev.radius);
    if(k>0&&clearBetween(ev,P.pos.x,P.pos.y+1,P.pos.z)){
      if(ride&&vehicles){const v=vehicles.get(ride.id);if(v&&!v.wreck&&vehicles.damage(v.id,ev.damage*6*k))wreckVehicle(v);}
      else{const hurt=Math.min(Math.max(0,P.health+P.armor-1),ev.damage*5*k);if(hurt>0){takeDamage(hurt);damageT=Math.max(damageT,.8);playerAudio?.hurt(hurt);}
        const dx=P.pos.x-ev.x,dz=P.pos.z-ev.z,l=Math.hypot(dx,dz)||1;P.vel.x+=dx/l*7*k;P.vel.z+=dz/l*7*k;P.velY=Math.max(P.velY,3.5*k);P.onGround=false;}
    }
  }
}
function blastDamage(ev){
  const world=levelWorld(),guest=NET.inGame&&NET.role==='guest';let any=false;
  if(world&&world.enemies)for(const e of [...world.enemies()]){
    if(e.dead)continue;const ey=foeY(e),d=Math.hypot(e.pos.x-ev.x,ey-ev.y,e.pos.z-ev.z),k=ORD.falloff(d,ev.radius);
    if(k<=0||ev.kind!=='flash'&&!clearBetween(ev,e.pos.x,ey,e.pos.z))continue;
    _bDir.set(e.pos.x-ev.x,0,e.pos.z-ev.z);if(_bDir.lengthSq()<1e-4)_bDir.set(0,0,1);_bDir.normalize();
    if(ev.damage>0)world.hit(e,ev.damage*k,_bDir.clone());
    if(ev.stun>0&&!(e.K&&e.K.boss))e.stun=Math.max(e.stun||0,ev.stun*k);
    if(ev.kind==='fire')burnFoe(e);
    any=true;
  }
  for(let i=0;i<monsters.length;i++){
    const m=monsters[i];if(m.dead||!m.g.visible)continue;
    const d=Math.hypot(m.pos.x-ev.x,m.stats.height*.5-ev.y,m.pos.z-ev.z),k=ORD.falloff(d,ev.radius);
    if(k<=0||ev.kind!=='flash'&&!clearBetween(ev,m.pos.x,1,m.pos.z))continue;
    const dmg=ev.damage*k,dx=m.pos.x-ev.x,dz=m.pos.z-ev.z,l=Math.hypot(dx,dz)||1;
    if(guest){if(dmg>0)NET.dm[i]=(NET.dm[i]||0)+dmg;m.stagger=Math.max(m.stagger||0,ev.stun*k);}
    else if(dmg>0)hitMonster(m,dmg,{x:ev.x,z:ev.z},false,Math.min(2,1+k),{region:'chest',side:1,dirX:dx/l,dirZ:dz/l,stagger:Math.max(.3,ev.stun*k),
      knockX:m.boss?0:dx/l*4*k,knockZ:m.boss?0:dz/l*4*k,kneel:false,kneelSide:1,kneelTime:0,deathForce:1.6,gib:k>.8&&ev.damage>=8});
    if(ev.kind==='fire')ignite(m);
    any=true;
  }
  if(any){hitMarkerT=.16;audioHitTick();}
}
// A burning patch or a circle of holy light, every tick: fire hurts anyone standing in it (the survivor too); holy
// light burns the dead, drives them out, and steadies the living a little.
function onZone(ev){
  const inside=Math.hypot(P.pos.x-ev.x,P.pos.z-ev.z)<ev.radius&&P.pos.y<2;
  if(ev.kind==='fire'&&inside&&localInDanger()&&!ride&&grace<=0){const hurt=Math.min(Math.max(0,P.health+P.armor-1),ev.damage*4);if(hurt>0){takeDamage(hurt);playerAudio?.hurt(hurt);}}
  if(ev.kind==='holy'&&inside&&!STORE&&localInDanger())P.health=Math.min(100,P.health+1.5);
  if(!ev.mine||!(ev.damage>0))return;
  const world=levelWorld(),guest=NET.inGame&&NET.role==='guest';
  if(world&&world.enemies)for(const e of [...world.enemies()]){
    if(e.dead||Math.hypot(e.pos.x-ev.x,e.pos.z-ev.z)>ev.radius||e.K&&e.K.fly&&e.pos.y>4)continue;
    _bDir.set(e.pos.x-ev.x,0,e.pos.z-ev.z);if(_bDir.lengthSq()<1e-4)_bDir.set(0,0,1);_bDir.normalize();
    world.hit(e,ev.damage,ev.push?_bDir.clone():UPV);
    if(ev.push&&e.K&&!e.K.boss){e.pos.x+=_bDir.x*ev.push*.12;e.pos.z+=_bDir.z*ev.push*.12;}
    if(ev.kind==='fire')burnFoe(e);
  }
  for(let i=0;i<monsters.length;i++){
    const m=monsters[i];if(m.dead||!m.g.visible||Math.hypot(m.pos.x-ev.x,m.pos.z-ev.z)>ev.radius)continue;
    const dx=m.pos.x-ev.x,dz=m.pos.z-ev.z,l=Math.hypot(dx,dz)||1;
    if(guest)NET.dm[i]=(NET.dm[i]||0)+ev.damage;
    else hitMonster(m,ev.damage,{x:ev.x,z:ev.z},false,.4,ev.push?{region:'chest',side:1,dirX:dx/l,dirZ:dz/l,stagger:.4,knockX:m.boss?0:dx/l*ev.push,knockZ:m.boss?0:dz/l*ev.push,kneel:false,kneelSide:1,kneelTime:0,deathForce:1,gib:false}:undefined);
    if(ev.kind==='fire')ignite(m);
  }
}

// Cars and helicopters (The Eclipse only). E gets in beside one (behind someone else's wheel, as a passenger) and E
// gets out (a helicopter must be down first). Driving: W and S throttle, A and D steer, Space the handbrake. Flying:
// W, A, S and D move, Space climbs, C sinks, and it turns where you look; the gunship's nose gun fires with the mouse.
// The camera rides behind. A car runs the dead over; enough knocks and it is a wreck, which burns and throws you out.
// Its health stands under the survivor's own while they are in it.
// The driver tells partners where it is ten times a second ('vh'), twenty while teammates ride along.
// Seats: every car and helicopter carries two to four. Seat 1 drives (or flies); the others ride along, free to look
// round and shoot. E takes the wheel if it is free, else the first free seat. In a vehicle, 1 to 4 move to that seat
// (the Seat button on a phone moves to the next free one). Each survivor's state says which seat it holds (rd), so
// teammates see it taken, and draw that survivor sitting in it.
function seatsTaken(v){
  const taken=new Set();if(!v)return taken;
  if(NET.inGame)for(const R of REMOTES.values())if(R.present&&R.gn===NET.gen&&R.al&&!R.out&&R.rd&&R.rd[0]===v.id)taken.add(R.rd[1]);
  // A partner on an older build drives without saying where it sits: it holds the wheel.
  if(v.net&&v.driver!=null&&v.driver!=='me')taken.add(0);
  return taken;
}
function seatHolder(v,seat){
  if(!NET.inGame||!v)return null;
  for(const R of REMOTES.values())if(R.present&&R.gn===NET.gen&&R.al&&!R.out&&R.rd&&R.rd[0]===v.id&&R.rd[1]===seat)return R;
  return null;
}
const seatName=(K,i)=>i===0?(K.type==='heli'?'Pilot':'Driver'):'Seat '+(i+1);
function seatHint(K,seat){
  if(seat)return `${K.name} · ${seatName(K,seat).toUpperCase()} · ${(controls?controls.touch:IS_TOUCH)?'SEAT':'1-'+K.seats.length} TO MOVE`;
  if(controls?controls.touch:IS_TOUCH)return K.name;
  return K.name+(K.type==='heli'?' · SPACE UP · S DOWN · FIRE TO SHOOT'+(K.rockets?' · AIM FOR ROCKETS':''):' · W/S · A/D · SPACE BRAKE · FIRE TO SHOOT');
}
function enterVehicle(v){
  if(!vehicles||!v||v.wreck||state!=='play')return;
  const K=VEH.KINDS[v.kind],seat=VEH.pickSeat(v.kind,seatsTaken(v));
  if(seat<0){showMsg(K.name.toUpperCase()+' · FULL',1.4);sDry();return;}
  ride={id:v.id,seat,kind:v.kind};
  aiming=false;mouseDown=false;fireQueued=false;spinT=0;
  if(seat===0){v.driver='me';P.yaw=v.yaw;P.pitch=K.type==='heli'?-.14:-.1;takeWheel();}
  rideNet=0;startEngine();sMetal(0,240,.14);sMetal(.12,180,.1);
  showMsg(seatHint(K,seat),2.8);
  if(NET.inGame)sendNet(true);
}
// Move to seat `to` (or, with none, the next free one). The pilot moves only once the helicopter is down.
function switchSeat(to){
  if(!ride||!vehicles||state!=='play')return false;const v=vehicles.get(ride.id);if(!v||v.wreck)return false;
  const K=VEH.KINDS[v.kind],taken=seatsTaken(v);
  if(to==null)to=VEH.nextSeat(v.kind,taken,ride.seat);
  if(!(Number.isInteger(to)&&to>=0&&to<K.seats.length)||to===ride.seat)return false;
  if(taken.has(to)){showMsg(seatName(K,to).toUpperCase()+' TAKEN',1.2);return false;}
  if(ride.seat===0&&K.type==='heli'&&v.y>2.5){showMsg('LAND FIRST',1.4);return false;}
  if(ride.seat===0){v.driver=null;sendVehicle(v,true);}
  ride.seat=to;aiming=false;mouseDown=false;fireQueued=false;
  if(to===0){v.driver='me';v.net=null;rideNet=0;takeWheel();}else leaveWheel();
  sMetal(0,260,.08);showMsg(seatHint(K,to),2.2);
  if(NET.inGame)sendNet(true);
  return true;
}
function leaveVehicle(){
  if(!ride)return;const v=vehicles&&vehicles.get(ride.id);
  if(v&&ride.seat===0&&v.y>2.5&&!v.wreck){showMsg('LAND FIRST',1.4);return;}
  stepOut(v);
}
// Out by the driver's side, on clear ground.
function stepOut(v){
  const seat=ride?ride.seat:0;ride=null;stopEngine();leaveWheel();
  if(NET.inGame)sendNet(true);
  if(!v)return;
  if(seat===0){v.driver=null;sendVehicle(v,true);}
  const K=VEH.KINDS[v.kind],lx=-Math.cos(v.yaw),lz=Math.sin(v.yaw),off=K.width/2+.75;
  const p={x:v.x+lx*off,z:v.z+lz*off};RIDE_WORLD.resolve(p,.4);
  P.pos.set(p.x,Math.max(0,v.y),p.z);P.vel.set(0,0,0);P.velY=0;P.eye=EYE;P.onGround=v.y<=.05;
  P.pitch=Math.max(-.5,Math.min(.5,P.pitch));sMetal(0,200,.1);
}
function wreckVehicle(v){
  if(!v)return;
  if(ordnance)ordnance.blast('rocket',v.x,v.y+.8,v.z,{id:'wreck'});
  if(ride&&ride.id===v.id){stepOut(v);const hurt=Math.min(Math.max(0,P.health+P.armor-1),25);if(hurt>0)takeDamage(hurt);damageT=Math.max(damageT,1);
    hud.banner('WRECKED',{tone:'danger',kicker:VEH.KINDS[v.kind].name,duration:2.2});}
  else sendVehicle(v,true);
}
function rideStep(dt,ix,iz){
  const v=vehicles&&vehicles.get(ride.id);
  if(!v||!drives()){ride=null;stopEngine();leaveWheel();return;}
  if(v.wreck){wreckVehicle(v);return;}
  const K=VEH.KINDS[v.kind];
  // Two teammates took the same seat at once: the one with the lower id keeps it, the other moves (or gets out).
  const rival=seatHolder(v,ride.seat);
  if(rival&&NET.myPeer&&String(rival.peer)<String(NET.myPeer)){
    const taken=seatsTaken(v),to=VEH.pickSeat(v.kind,taken),was=ride.seat;
    if(to<0){stepOut(v);showMsg(K.name.toUpperCase()+' · FULL',1.4);return;}
    if(was===0)v.driver=null;
    ride.seat=to;if(to===0){v.driver='me';v.net=null;takeWheel();}else leaveWheel();showMsg(seatHint(K,to),2);sendNet(true);
  }
  P.vel.set(0,0,0);P.velY=0;P.onGround=true;P.moving=false;P.running=false;P.crouching=false;P.strafe=0;slideT=0;
  P.noise=Math.min(1,.45+Math.abs(v.speed)/18);
  if(ride.seat===0){
    let res;
    if(K.type==='car'){const before=v.yaw;res=vehicles.drive(v.id,{throttle:iz,steer:ix,brake:jumpHeld||!!keys.Space},dt,RIDE_WORLD);P.yaw+=v.yaw-before;}
    else res=vehicles.drive(v.id,{forward:Math.max(0,iz),strafe:ix,lift:(jumpHeld||keys.Space?1:0)-(iz<-.3||crouchHeld||keys.KeyC||keys.AltLeft||keys.AltRight?1:0),yaw:P.yaw},dt,RIDE_WORLD);
    if(res.impact>6){if(vehicles.damage(v.id,(res.impact-6)*3)){wreckVehicle(v);return;}camFX.addTrauma(Math.min(.8,res.impact/25));sThud(v.x,1,v.z,Math.min(1,res.impact/15),110);}
    if(res.landing>5){if(vehicles.damage(v.id,(res.landing-5)*14)){wreckVehicle(v);return;}camFX.addTrauma(.5);sThud(v.x,.5,v.z,.8,90);}
    if(Math.abs(v.speed)>VEH.RAM.slow&&v.y<1.6&&runOver(v))return;
    if(K.gun&&(mouseDown||fireQueued))gunshipFire(v,K.gun);
    if(K.rockets&&aiming)fireRocket(v,K.rockets);
    fuelWatch(v,K,dt);
    rideNet-=dt;if(NET.inGame&&rideNet<=0){rideNet=seatsTaken(v).size?.05:.1;sendVehicle(v,false);}
    if(!(Math.abs(v.speed)>.5)&&K.type==='car'&&v.fuel<=0&&iz)showMsg('0%',1);
  }
  const s=vehicles.seat(v.id,ride.seat);P.pos.set(s.x,s.y,s.z);P.groundY=s.y;P.eye=K.eyes?K.eyes[ride.seat]||.74:ride.seat?.74:.62;   // a passenger sits up to see out and shoot; the pickup's bed riders kneel up over the cab
}
// A moving car (or a helicopter skimming the ground) runs the walking dead over: they die and are thrown aside, and it
// drives on. A boss or one as big is hurt, stays up and throws the car back (vehicles.js ram). The Follower is none of
// the level's creatures: nothing here touches it.
function runOver(v){
  const world=levelWorld();if(!world)return false;
  const dir=Math.sign(v.speed)||1,fx=-Math.sin(v.yaw)*dir,fz=-Math.cos(v.yaw)*dir;
  for(const e of world.enemies()){
    const r=e.K?.r||e.stats?.radius||.45;
    if(e.dead||Math.abs((e.pos.y||0)-v.y)>2.2)continue;
    const side=vehicles.touches(v.id,e.pos.x,e.pos.z,r);if(!side||(runHits.get(e)??-9)>t-.8)continue;
    const hp=e.K?.hp||e.maxHp||e.max||0,speed=Math.abs(v.speed),knock=VEH.ram(v.speed,{hp,boss:!!(e.boss||e.K?.boss)});if(!knock)break;
    runHits.set(e,t);v.speed=knock.speed;
    // A kill counts like any other, but without the short freeze: a row of them would make the drive stutter.
    const freeze=hitstopT;
    if(world.hit(e,knock.damage,_bDir.set(fx,0,fz).clone()))dopaKill(e,false,Math.hypot(e.pos.x-P.pos.x,e.pos.z-P.pos.z));
    hitstopT=freeze;
    if(knock.kills){
      // Ahead with the car, and out to the side it was struck on.
      const out=side*(.2+Math.random()*.3)*speed;if(thrown.length<24)thrown.push({e,x:fx*speed*.8+Math.cos(v.yaw)*out,z:fz*speed*.8-Math.sin(v.yaw)*out,t:0});
      v.pitch-=.035;v.roll+=side*.03;
    }
    sThud(e.pos.x,1,e.pos.z,Math.min(1,.35+speed/16),knock.kills?95:60);if(!knock.kills)sMetal(0,140,.3);
    weaponAudio?.impact('flesh',{x:e.pos.x,y:1,z:e.pos.z,distance:3});
    camFX.addTrauma(knock.kills?.14:.6);hitMarkerT=.16;controls?.haptic('hurt');
    if(vehicles.damage(v.id,knock.hull)){wreckVehicle(v);return true;}
    if(!knock.kills)return false;
  }
  return false;
}
// Whoever was run over slides on from the blow while it falls (a guest waits for the host's word that it is dead).
function throwBodies(dt){
  for(let i=thrown.length-1;i>=0;i--){
    const b=thrown[i],e=b.e;b.t+=dt;
    if(b.t>1.2){thrown.splice(i,1);continue;}if(!e.dead)continue;
    const k=Math.exp(-dt*3.2);e.pos.x+=b.x*dt;e.pos.z+=b.z*dt;b.x*=k;b.z*=k;
    if(!(e.pos.y>1))levelWorld()?.resolve(e.pos,.3);
    if(e.tx!==undefined){e.tx=e.pos.x;e.tz=e.pos.z;}
  }
}
// A creature's blow on whoever sits in a vehicle lands on the vehicle. Its driver keeps its health: a passenger tells
// them ('vd'), and the next report brings the new figure back.
function hullBlow(damage){
  const v=ride&&vehicles?vehicles.get(ride.id):null;if(!v||v.wreck)return false;
  damageT=.6;const blow=damage*.6;
  if(ride.seat>0&&v.net&&v.driver!=null)NET.g?.emit('vd',[NET.gen,v.id,r2(blow)]);
  else if(vehicles.damage(v.id,blow)){wreckVehicle(v);return true;}
  else if(ride.seat>0)sendVehicle(v,true);
  sThud(v.x,1,v.z,.25,140);camFX.addTrauma(.2);
  return true;
}
function onHullBlow(d,peer){
  if(!Array.isArray(d)||d.length!==3||d[0]!==NET.gen||!NET.inGame||!d.every(Number.isFinite)||!(d[2]>0&&d[2]<=60))return;
  // (one blow may reach two seats: the driver has felt it already)
  if(!ride||ride.seat!==0||ride.id!==d[1]||damageT>0)return;
  const v=vehicles.get(ride.id),R=REMOTES.get(peer);if(!v||v.wreck||!R||!R.rd||R.rd[0]!==v.id)return;
  damageT=.6;if(vehicles.damage(v.id,d[2]))wreckVehicle(v);else{sThud(v.x,1,v.z,.25,140);camFX.addTrauma(.2);}
}

// Shooting at the wheel of a car: one hand steers, so only one-handed guns (RULES.ONE_HANDED) can be drawn. A bigger gun
// in hand is put by on taking the wheel and comes back on leaving it. A helicopter's pilot has the helicopter's guns.
const atWheel=()=>!!ride&&ride.seat===0&&VEH.KINDS[ride.kind].type==='car';
const oneHanded=i=>RULES.ONE_HANDED.includes(weaponDefs[i].id);
function canHold(i){return !!owned[i]&&(!atWheel()||oneHanded(i));}
function takeWheel(){
  if(!atWheel()||oneHanded(weaponIndex))return;
  // The best one with rounds in it; the sidearm is always carried.
  const have=RULES.ONE_HANDED.map(id=>weaponDefs.findIndex(w=>w.id===id)).filter(i=>i>=0&&owned[i]);if(!have.length)return;
  const loaded=i=>weapons[i].mag+weapons[i].reserve>0,was=weaponIndex;
  selectWeapon(have.find(i=>weaponDefs[i].id==='smg'&&loaded(i))??have.find(loaded)??have[0]);stowedGun=was;
}
function leaveWheel(){
  const i=stowedGun;stowedGun=-1;if(i>=0&&owned[i])selectWeapon(i);
}
// The gun hand is out of the window on the side aimed at. The camera hangs behind the car, so the shot goes from the
// window to whatever lies under the crosshair.
const _wheelMz=new THREE.Vector3();
function wheelShot(from,dir){
  const v=vehicles.get(ride.id),K=VEH.KINDS[v.kind],right=dir.x*Math.cos(v.yaw)-dir.z*Math.sin(v.yaw),c=camera.position;
  const m=VEH.pointAt(v,[(right>.25?1:-1)*(K.width/2+.25),1.32,-.75]);
  let far=60;const skip=Math.max(1,Math.hypot(m.x-c.x,m.z-c.z)-1);
  for(let s=skip;s<60;s+=.4)if(blocksRay(c.x+dir.x*s,c.y+dir.y*s,c.z+dir.z*s)){far=s;break;}
  // (from beside the car on: what stands between it and the camera is not the target)
  from.copy(c).addScaledVector(dir,skip);
  const foe=levelWorld()?.trace(from,dir,far-skip);if(foe)far=skip+foe.distance;
  const nemAt=nemesisTrace(from,dir,far-skip);if(nemAt>=0)far=skip+nemAt;
  from.set(m.x,m.y,m.z);dir.multiplyScalar(far).add(c).sub(from).normalize();_wheelMz.copy(from).addScaledVector(dir,.35);
}
// updateGun for a driver: the trigger, the reload and the flash at the window.
function wheelGun(dt){
  const w=weaponDefs[weaponIndex],loaded=mag;fireT-=dt;
  if((mouseDown||fireQueued)&&fireT<=0&&(w.automatic||!semiFired)&&oneHanded(weaponIndex))fire();
  shotT=mag<loaded?0:shotT+dt;reloadStep(dt,w);flashT-=dt;
  burstQuiet+=dt;if(GFX)spreadBloom=GFX.bloomStep(spreadBloom,w,dt,false);
  if(burstQuiet>.12&&recoilOwed>0){const back=recoilOwed*(1-Math.exp(-dt*9));recoilOwed-=back;P.pitch=Math.max(-1.35,P.pitch-back);}
  if(mag<loaded&&preferences.effects){puff(_wheelMz,false);atm?.smoke?.(_wheelMz.x,_wheelMz.y,_wheelMz.z,{amount:.4});}
  if(flashT>0&&preferences.effects){camera.updateMatrixWorld();camera.worldToLocal(muzzleLight.position.copy(_wheelMz));setLight(muzzleLight,3);}
  else muzzleLight.position.copy(MUZZLE_AT);
}
// The gunship's nose gun: fast and heavy, aimed where the camera looks, and it overheats.
function gunshipFire(v,G){
  fireQueued=false;
  if(gunshipHeat>=1){if(gunshipT<=0){sDry();gunshipT=.5;showMsg('HOT',.6);}return;}
  if(gunshipT>0)return;
  gunshipT=G.interval;gunshipHeat=Math.min(1,gunshipHeat+G.heat);
  const K=VEH.KINDS[v.kind],fx=-Math.sin(v.yaw),fz=-Math.cos(v.yaw);
  if(G.mount){const m=VEH.pointAt(v,G.mount);_o.set(m.x,m.y,m.z);}else _o.set(v.x+fx*K.length*.47,v.y+.62,v.z+fz*K.length*.47);
  _shotDir.set(0,0,-1).applyQuaternion(camera.quaternion);
  const world=levelWorld(),look=world.trace(camera.position,_shotDir,G.range);
  _aimPt.copy(camera.position).addScaledVector(_shotDir,look?look.distance:G.range*.5);
  _d.subVectors(_aimPt,_o).normalize();_d.x+=rnd(-G.spread,G.spread);_d.y+=rnd(-G.spread,G.spread);_d.z+=rnd(-G.spread,G.spread);_d.normalize();
  let wall=G.range;for(let st=1;st<G.range;st+=.6){const y=_o.y+_d.y*st;if(y<=0||world.blocks(_o.x+_d.x*st,y,_o.z+_d.z*st)){wall=st;break;}}
  let foe=world.trace(_o,_d,wall),end=foe?foe.distance:wall;
  const nemHead=nemesisHeadTrace(_o,_d,end),nemAt=nemHead>=0?nemHead:nemesisTrace(_o,_d,end);if(nemAt>=0){foe=null;end=nemAt;}
  if(atm)atm.tracer(_o.x,_o.y,_o.z,_o.x+_d.x*end,_o.y+_d.y*end,_o.z+_d.z*end);
  if(nemAt>=0){if(atm)atm.blood(_o.x+_d.x*end,_o.y+_d.y*end,_o.z+_d.z*end,{dir:_d,amount:nemHead>=0?1.4:1});nemesisShot(G.damage,nemHead>=0,end);hitMarkerT=.16;audioHitTick();}
  else if(foe){world.hit(foe.e,G.damage*(foe.head?1.5:1),_d.clone());hitMarkerT=.16;audioHitTick();}
  else if(wall<G.range&&atm){_bDir.copy(_d).negate();atm.debris(_o.x+_d.x*wall,Math.max(.1,_o.y+_d.y*wall),_o.z+_d.z*wall,{dir:_bDir});}
  if(weaponAudio)weaponAudio.shot(G.sound||'minigun',{ammo:100,capacity:150,indoor:0,effects:preferences.effects});
  camFX.kick(.004,rnd(-1,1)*.002);NET.shots++;
  if(!NET.inGame||NET.role==='host')rouseByShot(v.x,v.z,60);
}
// The gunship's rockets (right mouse, or Aim on a phone): one from each pod in turn, where the pilot looks.
function fireRocket(v,R){
  if(rocketT>0||!ordnance)return;
  if(!(v.rockets>0)){rocketT=.6;sDry();showMsg('ROCKETS 0 · REFUEL AT THE PUMP',1.4);return;}
  rocketT=R.interval;v.rockets--;
  const pod=VEH.pointAt(v,R.pods[v.rockets%R.pods.length]);_o.set(pod.x,pod.y,pod.z);
  _shotDir.set(0,0,-1).applyQuaternion(camera.quaternion);
  const look=levelWorld().trace(camera.position,_shotDir,160);
  _aimPt.copy(camera.position).addScaledVector(_shotDir,look?look.distance:80);
  _d.subVectors(_aimPt,_o).normalize();
  ordnance.fire('rocket',_o,_d,{});ordnanceNet(1,'rocket',_o,_d);
  if(preferences.effects)fxFlash=Math.max(fxFlash,.25);
  camFX.kick(.01,rnd(-1,1)*.004);camFX.addTrauma(.12);NET.shots++;
  if(!NET.inGame||NET.role==='host')rouseByShot(v.x,v.z,70);
}
// Fuel runs down while the engine works (vehicles.js burns it); warnings at a quarter and near empty, and a stop
// beside the pump fills the tank again (and reloads the gunship's rockets).
function fuelWatch(v,K,dt){
  const share=v.fuel/K.fuel,level=v.fuel<=0?3:share<VEH.PUMP.critical?2:share<VEH.PUMP.low?1:0;
  if(level>(ride.fuelWarn|0)){
    showMsg(level===3?'OUT OF FUEL'+(K.type==='heli'?' · GLIDING DOWN':''):level===2?'FUEL CRITICAL':'LOW FUEL · PUMPS ARE MARKED ON THE MAP',2.4);
    sDry();sMetal(.1,320,.06);controls?.haptic('warn');
  }
  if(VEH.refuel(v,dt)){
    ride.fuelWarn=v.fuel/K.fuel<VEH.PUMP.low?ride.fuelWarn:0;
    ride.fillT=(ride.fillT||0)-dt;if(ride.fillT<=0){ride.fillT=.8;showMsg(`REFUELING ${Math.round(v.fuel/K.fuel*100)}%`+(K.rockets?` · ROCKETS ${v.rockets}`:''),.9);sClick();}
    return;
  }
  ride.fuelWarn=Math.max(ride.fuelWarn|0,level);
}
function sendVehicle(v,left){
  if(!NET.inGame||!NET.g||!vehicles)return;const p=vehicles.pose(v.id);if(!p)return;
  NET.g.emit('vh',[NET.gen,v.id,r2(p.x),r2(p.y),r2(p.z),r3(p.yaw),r3(p.pitch),r3(p.roll),r2(p.speed),r2(p.rotor),r2(p.steer),Math.ceil(p.hp),Math.round(p.fuel),left?0:1]);
}
function onVehicle(d,peer){
  if(!drives()||!Array.isArray(d)||d.length!==14||d[0]!==NET.gen||!NET.inGame||!REMOTES.get(peer))return;
  if(!d.every(x=>Number.isFinite(x)&&Math.abs(x)<20000))return;
  const v=vehicles.get(d[1]);if(!v)return;
  // Two at the same wheel: the one already driving keeps it.
  if(ride&&ride.id===v.id&&ride.seat===0)return;
  const pose={x:d[2],y:d[3],z:d[4],yaw:d[5],pitch:d[6],roll:d[7],speed:d[8],rotor:d[9],steer:d[10],hp:d[11],fuel:d[12]};
  vehicles.apply(v.id,pose,d[13]?peer:null);
  if(!d[13]){Object.assign(v,{x:pose.x,y:pose.y,z:pose.z,yaw:pose.yaw,speed:0});v.net=null;v.driver=null;}
}
// The engine: a low saw for a car rising with speed, a beating thud for a rotor.
function startEngine(){
  if(!AC||engine)return;
  try{
    const o=AC.createOscillator(),o2=AC.createOscillator(),f=AC.createBiquadFilter(),g=AC.createGain(),lfo=AC.createOscillator(),lg=AC.createGain();
    o.type='sawtooth';o2.type='square';f.type='lowpass';f.frequency.value=380;g.gain.value=0;lg.gain.value=0;lfo.frequency.value=1;
    o.connect(f);o2.connect(f);f.connect(g);g.connect(master);lfo.connect(lg);lg.connect(g.gain);
    o.start();o2.start();lfo.start();engine={o,o2,f,g,lfo,lg};
  }catch(e){engine=null;}
}
function updateEngine(v){
  if(!engine||!AC)return;const n=AC.currentTime;
  if(!v||v.wreck){engine.g.gain.setTargetAtTime(0,n,.1);engine.lg.gain.setTargetAtTime(0,n,.1);return;}
  const K=VEH.KINDS[v.kind];
  if(K.type==='car'){const r=Math.min(1,Math.abs(v.speed)/K.top),on=v.fuel>0;
    engine.o.frequency.setTargetAtTime(36+r*90,n,.08);engine.o2.frequency.setTargetAtTime(18+r*45,n,.08);engine.f.frequency.setTargetAtTime(300+r*700,n,.1);
    engine.g.gain.setTargetAtTime(on?.035+r*.05:0,n,.12);engine.lg.gain.setTargetAtTime(0,n,.1);}
  else{const r=v.rotor,cough=v.fuel>0&&v.fuel<K.fuel*VEH.PUMP.critical&&Math.sin(t*17)+Math.sin(t*5.3)>1.1?.2:1;
    engine.o.frequency.setTargetAtTime(28+r*26,n,.25);engine.o2.frequency.setTargetAtTime(55+r*45,n,.25);engine.f.frequency.setTargetAtTime(260+r*500,n,.2);
    engine.g.gain.setTargetAtTime((.02+r*.05)*cough,n,.06);engine.lfo.frequency.setTargetAtTime(2+r*15,n,.2);engine.lg.gain.setTargetAtTime(r*.035,n,.2);}
}
function stopEngine(){
  if(!engine)return;const e=engine;engine=null;
  try{e.g.gain.setTargetAtTime(0,AC.currentTime,.12);setTimeout(()=>{try{e.o.stop();e.o2.stop();e.lfo.stop();e.g.disconnect();}catch(x){}},700);}catch(x){}
}
// Behind and above whatever you drive, looking where you look; it pulls in rather than sit inside a wall.
function chaseCamera(){
  const v=vehicles&&vehicles.get(ride.id);if(!v)return;const K=VEH.KINDS[v.kind];
  const dist=K.type==='heli'?K.length*1.2+3:K.length*.95+3,cp=Math.cos(P.pitch),dx=-Math.sin(P.yaw)*cp,dy=Math.sin(P.pitch),dz=-Math.cos(P.yaw)*cp;
  const px=v.x,py=v.y+K.height+.55,pz=v.z;let d=dist;
  for(let s=1;s<dist;s+=.4){const y=py-dy*s;if(y<.3||RIDE_WORLD.blocks(px-dx*s,y,pz-dz*s)){d=Math.max(1.2,s-.4);break;}}
  camera.position.set(px-dx*d,Math.max(.4,py-dy*d),pz-dz*d);
}

// B: a gun-butt bash. Quiet and close: it finishes a sleeping creature outright, and staggers and shoves an awake one.
function meleeBash(){
  if(!AR||state!=='play'||!gunOut||meleeCD>0||reloadT>0||P.hidden||cinematic())return;
  const M=AR.MELEE;meleeCD=M.cooldown;meleeT=M.swing;if(gunRig)gunRig.melee(weaponDefs[weaponIndex].id,M.swing+.2);
  camFX.kick(.012,rnd(-1,1)*.006);
  const dir={x:-Math.sin(P.yaw),z:-Math.cos(P.yaw)};
  if(openLevel()){
    _o.set(P.pos.x,P.pos.y+P.eye,P.pos.z);_d.set(dir.x*Math.cos(P.pitch),Math.sin(P.pitch),dir.z*Math.cos(P.pitch));
    const foe=levelWorld().trace(_o,_d,M.range+.3);
    if(foe){levelWorld().hit(foe.e,M.damage,_d.clone());hitMarkerT=.16;audioHitTick();}
    return;
  }
  const bodies=monsters.map(m=>{
    if(m.dormant&&m.lay)return {x:(m.lay[0]+m.lay[2]+m.lay[4])/3,z:(m.lay[1]+m.lay[3]+m.lay[5])/3,radius:.7,dead:m.dead};
    return {x:m.pos.x,z:m.pos.z,radius:m.stats.radius,dead:m.dead||m.hang>.3||!m.g.visible};
  });
  const k=AR.meleePick(P.pos,dir,bodies);
  if(k<0)return;
  const m=monsters[k],dmg=AR.meleeDamage(m),sleeping=m.dormant&&!m.boss,guest=NET.inGame&&NET.role==='guest';
  const info={region:'chest',side:1,dirX:dir.x,dirZ:dir.z,stagger:M.stagger,knockX:m.boss?0:dir.x*M.knock,knockZ:m.boss?0:dir.z*M.knock,
    kneel:false,kneelSide:1,kneelTime:0,deathForce:1,gib:false};
  if(guest){
    NET.dm[k]=(NET.dm[k]||0)+dmg;m.stagger=Math.max(m.stagger||0,M.stagger);
    m.anim.hit({dirX:dir.x,dirZ:dir.z,yaw:m.yaw,headshot:false,region:'chest',strength:1,side:1});
  }else hitMonster(m,dmg,null,false,1,info);
  hitMarkerT=.16;audioHitTick();
  if(weaponAudio)weaponAudio.impact('flesh',{x:bodies[k].x,y:1,z:bodies[k].z,distance:1});
}

// info (fire(), hitzones.js): { region, side, dirX, dirZ (the shot's direction), stagger, knockX, knockZ (m/s),
// kneel, kneelSide, kneelTime, deathForce, gib }. Without it a hit reacts as it always has.
function hitMonster(m,dmg,from,headshot,strength,info){
  if(m.dead)return;
  if(m.roost){m.state='chase';letGo(m);}
  const src=from||P.pos,shot={dirX:m.pos.x-src.x,dirZ:m.pos.z-src.z,yaw:m.yaw,headshot:!!headshot,strength:strength??1};
  if(info){
    shot.dirX=info.dirX;shot.dirZ=info.dirZ;shot.region=info.region;shot.side=info.side;
    if(info.kneel){shot.kneel=true;shot.kneelSide=info.kneelSide;shot.kneelTime=info.kneelTime;}
  }
  // A shot that does not finish a sleeper wakes it at once (a killing shot leaves it where it lies). Inside fire() the
  // wake waits for the last pellet, so a blast that kills it does not get it up roaring first.
  if(m.dormant&&m.hp-dmg>0){if(shotWakes)shotWakes.push([m,{x:src.x,z:src.z}]);else wakeMonster(m,src);}
  m.hp-=dmg;m.stagger=info?Math.max(m.stagger,info.stagger):m.kind==='warden'?.07:.25;m.state='chase';
  if(info&&m.hp>0&&!m.dormant){
    m.knockVX=(m.knockVX||0)+info.knockX;m.knockVZ=(m.knockVZ||0)+info.knockZ;m.hitHeat=Math.min(6,(m.hitHeat||0)+shot.strength);
    if(info.kneel){if(!(m.kneelT>0)){m.kneelX=m.pos.x;m.kneelZ=m.pos.z;}m.kneelT=Math.max(m.kneelT||0,info.kneelTime);}
  }
  if(info&&m.hp<=0){shot.force=info.deathForce;shot.region=info.region;shot.gib=!!info.gib;}
  if(m.hp>0)m.anim.hit(shot);
  if(from)m.lastSeen.set(from.x,0,from.z);else m.lastSeen.copy(P.pos);m.lost=0;
  if(m.boss)bossHit(m,dmg,headshot);
  if(m.hp<=0){
    m.dead=true;m.roost=false;m.dormant=false;m.wakeIn=-1;m.riseT=0;m.deadT=0;m.g.userData.eyeMat.color.set(0x120000);m.g.userData.glow.intensity=0;sCreature(m,'death');
    m.anim.die(shot);fxKill=1;
    const left=monsters.filter((o,i)=>i<monCount&&!o.dead).length;
  }
}
/* ---------- the score store (store.js) ---------- */
// Every creature pays by what it is (dopaKill) and a boss pays everybody who is there once it falls. B, or a tap on the score on a
// phone, opens the store over the running game; its screen is store.js, what a purchase does is here.
const storeLevel=()=>isEclipse()?'eclipse':isCity()?'city':isOssuary()?'ossuary':isHeart()?'heart':'ward';
const creatureName=m=>STORE.nameOf(m===nem?'follower':m.type||m.kind,storeLevel());
// A boss is on its way (its level says so, on every machine): the one time health is given for nothing. Everybody is whole again, and whoever
// is down gets up whole.
function bossComes(){
  if(!STORE||Math.abs(simulationTime-bossHealAt)<20)return;bossHealAt=simulationTime;
  if(!localInDanger())return;
  if(downRec)DWN.heal(downRec);
  healedAt=simulationTime;if(downRec&&downRec.down)bossWhole=true;else P.health=100;
  sPickup('medical');showMsg('Health restored',3);
}
// A boss has fallen: it pays in full once, and a fifth each time it had got up again.
function bossFalls(type){
  if(!STORE)return;
  const n=bossFallen.get(type)||0,pays=STORE.bounty(type,n>0);bossFallen.set(type,n+1);
  streak.add(pays);hud.kill({points:pays,label:'BOSS DOWN',kind:STORE.nameOf(type),count:1,flash:.9});showScore();
}
/* What the player owns (wallet.js): the same money, guns, rounds and things in every room and on every level, kept under their name.
   While a run is played it lives in the game's own variables and is noted here once a second and whenever something is bought;
   a run, a level or a room starts by putting it on (wearOwned). `owning`: those variables are the player's own right now. It
   is off between the moment a run's numbers are taken apart (ownPause) and the start of the next level (ownBegin). */
const WALLET=STORE&&window.HollowWallet&&(!QA_PAGE||new URLSearchParams(location.search).get('wallet')==='1')?HollowWallet.create({...HollowWallet.web(new URL('api/player',document.baseURI).href),
  storage:{getItem:k=>lsGet(k),setItem:(k,v)=>lsSet(k,v)},uid:lsGet('hollow.uid')||'',onReplace:()=>ownReplace(),onChange:()=>whoShow(),
  onElsewhere:()=>hud.banner('PLAYING ELSEWHERE',{tone:'danger',kicker:'What you earn here is not kept',duration:6}),
  onTaken:()=>{if(state==='menu')nameTaken();else hud.banner('NAME TAKEN',{tone:'danger',kicker:'What you earn here is not kept',duration:6});}}):null;
let owning=false,ownT=0;
function ownedIn(kit){
  const guns={},bag={...kit.grenades,decoy:kit.decoys,laser:kit.lasers,armor:Math.ceil(kit.armor||0)};
  weaponDefs.forEach((w,i)=>{if(kit.owned[i])guns[w.id]=[kit.weapons[i].mag,kit.weapons[i].reserve];});
  for(const id in bag)if(!(bag[id]>0))delete bag[id];
  return {guns,bag,hand:weaponDefs[kit.weapon]?.id||''};
}
function ownNote(urgent=false){if(WALLET&&owning)WALLET.set(purse(),ownedIn(currentKit()),urgent);}
function ownPause(){ownNote();owning=false;}
function ownBegin(){if(!WALLET)return;owning=true;WALLET.begin();}
function ownEnd(){ownPause();WALLET?.end();}
// Puts what the player owns on a kit, in place of what it held. points: the run's score where this kit starts.
function wearOwned(kit,points){
  if(!WALLET||WALLET.status==='none')return kit;
  const {guns,bag,hand}=WALLET.items,n=(id,most)=>Math.floor(finiteNumber(bag[id],0,0,most));
  weaponDefs.forEach((w,i)=>{
    const has=Array.isArray(guns[w.id])?guns[w.id]:null,first=RULES.STARTING_WEAPONS.includes(w.id);kit.owned[i]=!!has||first;
    kit.weapons[i]=has?{mag:Math.floor(finiteNumber(has[0],0,0,w.capacity)),reserve:Math.floor(finiteNumber(has[1],0,0,99999))}:first?{mag:w.capacity,reserve:w.reserve}:{mag:0,reserve:0};
  });
  const held=gunAt(hand);kit.weapon=held>=0&&kit.owned[held]?held:Math.max(0,kit.owned.indexOf(true));
  kit.grenades={};for(const id in ORD.GRENADES)kit.grenades[id]=n(id,ORD.GRENADES[id].max);
  kit.decoys=n('decoy',5);kit.lasers=n('laser',LZ.max);kit.armor=n('armor',100);kit.armorUsed=kit.armor>0;kit.spent=points-WALLET.money;
  return kit;
}
// The server knew better than this page: another game had gone on under the name since the page asked. Its things are put on in play.
function ownReplace(){
  if(!owning)return;
  const kit=wearOwned(currentKit(),runScore().points);
  owned=kit.owned;weapons=kit.weapons;decoys=kit.decoys;lasers=kit.lasers;grenades=cleanGrenades(kit.grenades);P.armor=kit.armor;P.armorUsed=kit.armorUsed;spent=kit.spent;
  mag=weapons[weaponIndex].mag;reserve=weapons[weaponIndex].reserve;
  if(!ride&&weaponIndex!==kit.weapon)selectWeapon(kit.weapon,1,true);
  showScore();updateHUD();if(shopOpen())shopSync();
}
const gunAt=id=>weaponDefs.findIndex(w=>w.id===id);
const storeHas={purse:0,ride:id=>rideWhy(id),owned:id=>!!owned[gunAt(id)],spare:id=>{const i=gunAt(id);return i===weaponIndex?reserve:weapons[i].reserve;},
  count:id=>id==='decoy'?decoys:id==='laser'?lasers:id==='armor'?P.armor:id==='health'?P.health:grenades[id]||0};
let shopT=0,shopLooks=true,shopKnown=false,shopHintAt=-99;
try{shopKnown=localStorage.getItem('hollow.store.known')==='1';}catch(e){}
function shopOpen(){return !!shop&&shop.open;}
// Made while a level is made ready behind its curtain, so that the first press of B has nothing to build.
function shopMake(){
  if(shop||!STORE)return;
  shop=STORE.create({root:$('store'),guns:weaponDefs.map(w=>w.id),onBuy:storeBuy,onClose:()=>shopToggle(false)});shopSync();
}
const shopHas=()=>{storeHas.purse=purse();return storeHas;};
function shopSync(){shop.sync(shopHas(),storeLevel());}
function shopToggle(on=!shopOpen()){
  if(!STORE||on===shopOpen())return;
  if(on){
    if(state!=='play'||cinematic()||downRec&&downRec.down||carryPeer&&!carryVeh)return;
    shopMake();if(mapExpanded)inputAction('map',true);
    aiming=false;mouseDown=false;fireQueued=false;useHeld=false;shopT=.12;rideForget();rideLook();shopSync();
    if(!shopKnown){shopKnown=true;try{localStorage.setItem('hollow.store.known','1');}catch(e){}if(simulationTime-shopHintAt<5)hud.banner('');}
  }
  shop.toggle(on,document.pointerLockElement===canvas);document.body.classList.toggle('shopping',on);sMetal(0,on?420:300,.05);
}
// While it is open: what may be had is looked over a few times a second, and it closes by itself when the game takes over.
function shopStep(dt){
  if(!STORE)return;
  ownT-=dt;if(ownT<=0){ownT=1;ownNote();}
  if(!shopOpen()){
    // Once, when the first gun can be paid for and nobody here has opened the store yet: which key it is.
    if(!shopKnown&&shopHintAt<0&&state==='play'&&!cinematic()&&purse()>=STORE.CHEAPEST){shopHintAt=simulationTime;
      hud.banner((controls?controls.touch:IS_TOUCH)?'TAP YOUR SCORE':'PRESS B',{tone:'objective',kicker:'Your money buys guns and health',duration:5});}
    return;
  }
  if(state!=='play'||cinematic()||downRec&&downRec.down){shopToggle(false);return;}
  shopT-=dt;if(shopLooks)shopLooks=!rideLook();if(shopT>0)return;shopT=.12;shopLooks=true;shopSync();
}
function storeBuy(id){
  if(!STORE||state!=='play'||downRec&&downRec.down)return null;
  const it=STORE.ITEMS[id];if(!it)return null;
  if(it.sort==='ride')rideWhy(id,true);
  const o=STORE.offer(id,shopHas()),sold=STORE.sells(o)&&(it.sort!=='ride'||orderRide(id));
  if(sold){
    spent+=o.price;
    if(it.sort==='gun'){const i=gunAt(id);
      if(o.does==='buy')takeWeapon(i,{mag:weaponDefs[i].capacity,reserve:it.rounds});else{if(i===weaponIndex)reserve+=it.rounds;else weapons[i].reserve+=it.rounds;sPickup();}}
    else{
      if(it.sort==='grenade'){grenades[id]=(grenades[id]||0)+1;if(!(grenades[grenadeKind]>0)||grenadeCount()===1)grenadeKind=id;}
      else if(it.sort==='decoy')decoys++;else if(it.sort==='laser')lasers=Math.min(LZ.max,lasers+1);
      else if(it.sort==='armor'){P.armor=100;P.armorUsed=true;}
      else if(it.sort==='health'){P.health=100;healedAt=simulationTime;if(downRec)DWN.heal(downRec);}
      if(it.sort!=='ride')sPickup(it.sort==='laser'?'laser':it.sort==='health'?'medical':undefined);
    }
    showScore();updateHUD();ownNote(true);
  }else sDry();
  if(shop){shop.answer(id,sold,preferences.motion!==false);if(shop.open)shopSync();}
  return {...o,sold};
}
/* Cars and helicopters are set down close by, out of the sky, on open ground in sight. What it falls on it crushes. */
const RIDES_MOST=6,RIDE_FAR={car:[7.5,10,13.5,18,24],heli:[12,16,21,27]},RIDE_WAYS=[0,.4,-.4,.8,-.8,1.3,-1.3,1.9,-1.9,2.5,-2.5,3.14];
// Where each could be set down now: a place, null when there is none, undefined when nobody has looked yet.
const rideSpots={pickup:undefined,scout:undefined,gunship:undefined},_spot={x:0,z:0};
let rideTurn=0,rideTry=0;
function rideFree(x,z,r){_spot.x=x;_spot.z=z;RIDE_WORLD.resolve(_spot,r);return Math.abs(_spot.x-x)+Math.abs(_spot.z-z)<1e-4;}
function rideSky(x,z,r){for(const y of [4,7,10])if(RIDE_WORLD.blocks(x,y,z)||RIDE_WORLD.blocks(x+r,y,z)||RIDE_WORLD.blocks(x-r,y,z)||RIDE_WORLD.blocks(x,y,z+r)||RIDE_WORLD.blocks(x,y,z-r))return false;return true;}
// The n-th place looked at: ahead first, then to the sides and behind, near before far. undefined: there are no more.
function rideTryAt(kind,n){
  const K=VEH.KINDS[kind],heli=K.type==='heli',far=RIDE_FAR[K.type],d=far[Math.floor(n/RIDE_WAYS.length)];if(d===undefined)return undefined;
  const way=P.yaw+RIDE_WAYS[n%RIDE_WAYS.length],x=P.pos.x-Math.sin(way)*d,z=P.pos.z-Math.cos(way)*d,half=K.length/2,wide=K.width/2+.35;
  if(Math.abs(lift(x,z))>.15||!rideFree(x,z,heli?K.rotor*.8:wide)||openLevel()?.world?.under?.(x,z))return null;
  for(const v of vehicles.list())if(Math.hypot(v.x-x,v.z-z)<half+VEH.KINDS[v.kind].length/2+.6)return null;
  if(NET.inGame)for(const R of REMOTES.values())if(R.seen&&Math.hypot(R.pos.x-x,R.pos.z-z)<half+1.5)return null;
  if(heli&&!rideSky(x,z,K.rotor*.7)||!los(P.pos.x,P.pos.z,x,z))return null;
  // Its whole length has to lie clear, and it needs a way off: ahead of it, or behind.
  for(let t=0;t<4;t++){
    const turn=P.yaw+(t===1?Math.PI/2:t===2?Math.PI/4:t===3?-Math.PI/4:0),fx=-Math.sin(turn),fz=-Math.cos(turn),run=heli?0:4.5;let ok=true;
    for(let s=-half+wide;ok&&s<=half-wide+.01;s+=wide)ok=rideFree(x+fx*s,z+fz*s,wide);
    if(ok&&(heli||rideFree(x+fx*(half+run),z+fz*(half+run),wide)))return {x,z,yaw:turn};
    if(ok&&rideFree(x-fx*(half+run),z-fz*(half+run),wide))return {x,z,yaw:turn+Math.PI};
  }
  return null;
}
function spotFor(kind){for(let n=0,at;(at=rideTryAt(kind,n))!==undefined;n++)if(at)return at;return null;}
// While the store is open the three are looked over again and again, a millisecond of it each frame (in the caves of the Hollow
// Heart a whole search takes twenty). True once a round is done.
function rideLook(){
  if(!drives()||ride)return true;const end=performance.now()+1;
  do{
    const kind=VEH.ORDER[rideTurn],at=rideTryAt(kind,rideTry++);
    if(at||at===undefined){rideSpots[kind]=at||null;rideTry=0;rideTurn=(rideTurn+1)%VEH.ORDER.length;if(!rideTurn)return true;}
  }while(performance.now()<end);
  return false;
}
function rideForget(){rideTurn=rideTry=0;for(const kind in rideSpots)rideSpots[kind]=undefined;}
const rideIds=()=>100+(NET.inGame&&NET.myPeer?parseInt(fnv(String(NET.myPeer)),36)%990:0)*20;   // twenty numbers of one's own; a message carries none over 20000
function rideWhy(kind,look=false){
  if(!drives())return 'Not on this map';if(ride)return 'Get out first';if(bought.length>=RIDES_MOST)return 'No more on this map';
  if(look&&(!shopOpen()||rideSpots[kind]!==null))rideSpots[kind]=spotFor(kind);
  return rideSpots[kind]===null?VEH.KINDS[kind].type==='heli'?'Needs open sky':'No room here':'';   // (not looked yet: yes, until it is known)
}
function orderRide(kind){
  const at=rideSpots[kind];if(!at)return false;let id=rideIds();while(vehicles.get(id))id++;
  const v=vehicles.deliver({id,kind,...at});if(!v)return false;
  bought.push({id,kind:VEH.ORDER.indexOf(kind),x:at.x,z:at.z,yaw:at.yaw});if(NET.inGame)sendNet(true);return true;
}
// Partners set the same one down on their machines from this list in what each survivor says of itself: [id, kind, x, z, yaw], where
// it stands now. Whoever joins later finds it standing there.
function boughtNow(){
  const list=[];
  for(const b of bought){const v=vehicles.get(b.id);if(!v||v.wreck)continue;if(v.driver==null&&!v.net){b.x=v.x;b.z=v.z;b.yaw=v.yaw;}list.push([b.id,b.kind,r2(b.x),r2(b.z),r2(b.yaw)]);}
  return list.length?list:null;
}
function ridesFrom(r,list){
  if(r.gn!==NET.gen||!NET.inGame||!drives())return;const late=r.boughtGen!==NET.gen;r.boughtGen=NET.gen;if(!Array.isArray(list))return;
  for(const b of list.slice(0,RIDES_MOST)){
    if(!Array.isArray(b)||b.length!==5||!b.every(Number.isFinite)||!(b[0]>=100&&b[0]<20000)||!VEH.ORDER[b[1]]||vehicles.get(b[0]))continue;
    vehicles.deliver({id:b[0],kind:VEH.ORDER[b[1]],x:finiteNumber(b[2],0,...spanX()),z:finiteNumber(b[3],0,...spanZ()),yaw:b[4]},!late);
  }
}
// The moment one lands (vehicles.js): a thud and dust for everybody near; whoever bought it answers for what stood under it.
function rideLands(v){
  const near=Math.hypot(v.x-P.pos.x,v.z-P.pos.z);sThud(v.x,.4,v.z,1,46);sMetal(.03,120,.22);camFX.addTrauma(Math.max(0,.6-near*.02));
  if(atm)for(let i=0;i<4;i++){const a=i*1.57+.8;atm.debris(v.x+Math.sin(a)*1.6,.1,v.z+Math.cos(a)*1.6,{dir:_atmNd.set(0,1,0),color:0x4a4036,sparks:0});}
  const world=levelWorld();if(!world||!bought.some(b=>b.id===v.id))return;
  for(const e of [...world.enemies()]){
    if(e.dead||!e.pos||(e.pos.y||0)>3||!vehicles.touches(v.id,e.pos.x,e.pos.z,e.K?.r||e.stats?.radius||.45))continue;
    const knock=VEH.ram(VEH.KINDS[v.kind].top,{hp:e.K?.hp||e.maxHp||e.max||0,boss:!!(e.boss||e.K?.boss)});if(!knock)continue;
    if(world.hit(e,knock.damage,_bDir.set(0,-1,0).clone()))dopaKill(e,false,near);
  }
}
/* ---------- the Gravekeeper (S2's boss) ---------- */
// It walks outside the 20-body pool, and so outside co-op (which never leaves B1): monsters[MAX_MON], added the first
// time a boss floor starts. In its grave it counts as dead and unspawned, like an empty slot. act: grave, toll (the
// bell), rise, then hunt and its attacks (windup > charge > recover, slamUp > recover, enrage at half health), dead.
// It paths, slides along walls and squeezes between graves at the Warden's radius; its own 0.8 m body takes the
// bullets and blocks the survivor.
const BOSS_NAV=.58,BOSS_UP=new THREE.Vector3(0,1,0);
let boss=null,bossBell=null,bellSwing=0,bellT=0,bellNext=0,checkpointBanner=false;
function bossBody(){
  if(boss)return boss;
  const kind='gravekeeper',stats=RULES.MONSTERS[kind],voiceKind=kind,g=HollowVisuals.makeMonster(THREE,kind),anim=HollowMonsterAnim.create(kind,{seed:MAX_MON});
  g.visible=false;scene.add(g);
  boss={g,kind,stats,boss:true,voiceKind,pos:new THREE.Vector3(),yaw:0,state:'wander',path:[],repath:0,lastSeen:new THREE.Vector3(),lost:0,searchT:0,stepT:0,spotCD:0,hp:stats.hp,dead:true,deadT:0,stagger:0,voiceT:3,stalkT:0,watchT:0,flank:1,
    lungeT:0,lungeCD:0,lungeBoost:0,attackT:0,screamT:0,senseT:0,seenTarget:null,heardTarget:null,anim,animYaw:0,watched:false,spawned:false,dormant:false,sleep:0,rate:0,rouser:null,wakeIn:-1,riseT:0,stirred:false,lay:[0,0,0,0,0,0],layR:.5,
    act:'gone',actT:0,phase:1,sink:0,chargeCD:0,slamCD:0,dirX:0,dirZ:0,chargeLeft:0,enrage:false,summoned:0,downT:0,bashT:0,pose:{up:0,rear:0,low:0}};
  monsters.push(faceFor(boss,MAX_MON));
  return boss;
}
// Every start of a floor: on the boss floor the Gravekeeper lies in its grave before the gate; anywhere else it is gone.
function setupBoss(){
  const f=FLOOR().boss;
  if(!f){if(boss){boss.act='gone';boss.g.visible=false;}return;}
  const b=bossBody(),[gx,gz]=f.grave;
  b.pos.set((gx+.5)*S,0,(gz+.5)*S);b.yaw=Math.PI;b.g.position.copy(b.pos);
  b.dead=true;b.spawned=false;b.dormant=false;b.g.visible=false;b.hp=b.stats.hp;b.phase=1;b.act='grave';b.actT=0;b.sink=-b.stats.height-.4;b.state='wander';b.path=[];b.repath=0;
  b.chargeCD=3;b.slamCD=2;b.attackT=0;b.stagger=0;b.enrage=false;b.summoned=0;b.deadT=0;b.downT=0;b.bashT=0;b.pose.up=b.pose.rear=b.pose.low=0;
  b.anim.reset();b.g.userData.eyeMat.color.setHex(b.g.userData.eyeColor||0xff2a14);bellSwing=0;bellT=0;bellNext=0;
}
// While it is up (from the first toll until it falls) the gate stays chained and the bell is the only alarm.
const BOSS_UP_ACTS=new Set(['toll','rise','hunt','windup','charge','slamUp','recover','enrage']);
function bossHolds(){return !!(boss&&FLOOR().boss&&exitPowered&&!exitOpen&&boss.hp>0&&BOSS_UP_ACTS.has(boss.act));}
// The cemetery gate is used: the bell tolls, and a moment later the Gravekeeper climbs out of its grave before the gate.
function bossAwaken(){
  const b=boss;if(!b||b.act!=='grave')return;
  b.act='toll';b.actT=1.5;bellSwing=1;bellT=0;bellNext=0;
}
function bossRise(m){
  const rise=2.6;
  m.act='rise';m.actT=rise;m.dead=false;m.spawned=true;m.g.visible=true;m.state='search';m.hp=m.stats.hp;m.deadT=0;
  m.yaw=Math.atan2(P.pos.x-m.pos.x,P.pos.z-m.pos.z);m.animYaw=m.yaw;m.g.position.copy(m.pos);m.g.rotation.set(0,m.yaw,0);
  m.anim.reset();m.anim.scream(rise);m.sink=-m.stats.height-.4;
  sRumble(m.pos.x,m.pos.z,rise+.4);sCreature(m,'wake');graveDirt(m.pos.x,m.pos.z,6);
  hud.banner('THE GRAVEKEEPER',{tone:'danger',kicker:'It keeps the gate',duration:3.6});
  if(localInDanger()){const d=Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z);camFX.addTrauma(.5+.35*Math.max(0,1-d/25));playStinger('scare','gravekeeper');flashDanger();}
}
function graveDirt(x,z,n){if(atm)for(let i=0;i<n;i++)atm.debris(x+rnd(-.9,.9),.12,z+rnd(-1.2,1.2),{dir:BOSS_UP,color:0x3a2c20,sparks:0});}
function bellStep(dt){
  if(!bossBell)return;
  bellT+=dt;bellSwing=Math.max(0,bellSwing-dt*.09);bossBell.rotation.z=Math.sin(bellT*3.2)*.6*bellSwing;
  if(bellSwing>.12&&bellT>=bellNext){bellNext=bellT+Math.PI*2/3.2;sBell(.35+.65*bellSwing);}
}
// (x, z) through the navigator at the Warden's radius, or straight at it when the way is clear.
function bossPath(m,x,z){m.path=mazeNavigator?mazeNavigator.path(m.pos.x,m.pos.z,Math.max(S+.65,Math.min((W-1)*S-.65,x)),Math.max(S+.65,Math.min((W-1)*S-.65,z)),BOSS_NAV):[];}
function bossMove(m,x,z,speed,dt,turn){
  speed*=bloodPace;
  const dx=x-m.pos.x,dz=z-m.pos.z,d=Math.hypot(dx,dz);if(d<.001)return d;
  const step=Math.min(d,speed*dt);m.pos.x+=dx/d*step;m.pos.z+=dz/d*step;
  m.yaw=angLerp(m.yaw,Math.atan2(dx,dz),Math.min(1,dt*(turn||3)));return d;
}
function bossFollow(m,speed,dt){
  if(!m.path.length)return;const [wx,wz]=m.path[0];
  bossMove(m,wx,wz,speed,dt,3.5);if(Math.hypot(m.pos.x-wx,m.pos.z-wz)<.08)m.path.shift();
}
function bossFace(m,dt,rate){m.yaw=angLerp(m.yaw,Math.atan2(P.pos.x-m.pos.x,P.pos.z-m.pos.z),Math.min(1,dt*rate));}
// Its blows go through damagePlayer as a copy of it carrying that blow's damage (the caught close-up shows it).
function bossStrike(m,damage,message){
  const blow=Object.create(m),before=P.health;blow.stats=Object.assign({},m.stats,{damage});
  damagePlayer(blow);
  if(caughtBy===blow)caughtBy=m;
  return P.health<before;
}
function bossSlam(m){
  const d=Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z),reach=4.5;
  sThud(m.pos.x,.2,m.pos.z,1,60);audioAfter(.12,()=>sThud(m.pos.x,.4,m.pos.z,.55,140));sRumble(m.pos.x,m.pos.z,1.3);
  if(atm)for(let k=0;k<8;k++){const a=k/8*Math.PI*2;atm.debris(m.pos.x+Math.cos(a)*1.7,.1,m.pos.z+Math.sin(a)*1.7,{dir:BOSS_UP,color:0x3b2e22,sparks:0});}
  if(!localInDanger())return;
  camFX.addTrauma(Math.max(.15,.8*(1-d/14)));
  if(d<reach&&P.pos.y<.35&&los(m.pos.x,m.pos.z,P.pos.x,P.pos.z))bossStrike(m,m.phase===2?44:36,'The ground broke under you. When it raises its arms, get clear or jump.');
}
// Half its health gone: it screams, comes on faster and calls the dead up out of the graves around the gate (pool
// slots MAX_MON - 3 and up, which S2 leaves free after its waking and sleeping bodies).
function bossEnrage(m){
  m.phase=2;m.act='enrage';m.actT=2;m.path=[];
  m.anim.scream(2);sCreature(m,'scream');audioAfter(.6,()=>{if(!m.dead)sCreature(m,'howl');});
  hud.banner('THE GRAVEKEEPER IS ENRAGED',{tone:'danger',kicker:'The dead answer it',duration:3});wakeBannerT=simulationTime;
  m.g.userData.eyeMat.color.setHex(0xff4a1c);
  if(localInDanger()){camFX.addTrauma(.5);flashDanger();}
}
function bossSummon(m){
  const list=FLOOR().boss.summons;m.summoned=0;
  list.forEach(([cx,cz],k)=>{
    const slot=MAX_MON-list.length+k,o=monsters[slot];if(!o||!o.dead)return;
    const x=(cx+.5)*S,z=(cz+.5)*S;
    resetMonster(o,x,z,Math.atan2(P.pos.x-x,P.pos.z-z));layDown(o,slot);wakeMonster(o,{x:P.pos.x,z:P.pos.z});
    monCount=Math.max(monCount,slot+1);graveDirt(x,z,4);sRumble(x,z,1.1);m.summoned++;
  });
}
function bossHit(m,dmg,headshot){
  m.stagger=0;
  if(m.phase===1&&m.hp>0&&m.hp<=m.stats.hp*.5)m.enrage=true;
}
function bossDown(m){
  m.act='dead';m.deadT=0;m.downT=0;m.spawned=true;m.path=[];
  exitRelease=Math.min(exitRelease,3.5);alarmT=3.2;
  if(STORE)bossFalls('gravekeeper');else{scoreBase.points+=2500;hud.score(runScore().points);}
  hud.banner('THE GRAVEKEEPER FALLS',{tone:'objective',kicker:'The gate is unchaining',duration:3.5});
  bellSwing=Math.max(bellSwing,.8);bellNext=bellT;
  audioAfter(.9,()=>{sThud(m.pos.x,.3,m.pos.z,1,55);sRumble(m.pos.x,m.pos.z,1.6);if(localInDanger())camFX.addTrauma(.45);graveDirt(m.pos.x,m.pos.z,5);});
  if(localInDanger())camFX.addTrauma(.5);
  showMsg('RUN',3);dramaClimax('boss');
}
function updateBoss(m,dt){
  if(!FLOOR().boss||m.act==='gone')return;
  bellStep(dt);
  if(m.act==='grave')return;
  if(m.act==='toll'){m.actT-=dt;if(m.actT<=0)bossRise(m);return;}
  if(m.act==='dead'){
    // The body lies a while, then the earth takes it back.
    m.deadT+=dt;m.downT+=dt;
    if(m.downT>4)m.sink=-Math.min(m.stats.height+.5,(m.downT-4)*.5);
    if(m.downT>4&&m.downT<11&&Math.random()<dt*2.5)graveDirt(m.pos.x,m.pos.z,1);
    if(m.downT>13){m.spawned=false;m.g.visible=false;}
    return;
  }
  if(m.dead){if(m.hp<=0)bossDown(m);return;}
  m.actT-=dt;m.attackT=Math.max(0,m.attackT-dt);m.chargeCD=Math.max(0,m.chargeCD-dt);m.slamCD=Math.max(0,m.slamCD-dt);
  m.lungeT=Math.max(0,m.lungeT-dt);m.stagger=0;m.g.userData.speed=0;
  if(m.act==='rise'){
    const k=clamp01(1-m.actT/2.6);m.sink=(-m.stats.height-.4)*(1-ease(0,1,k));
    if(Math.random()<dt*5)graveDirt(m.pos.x,m.pos.z,1);
    if(m.actT<=0){m.act='hunt';m.sink=0;m.state='chase';m.repath=0;m.chargeCD=Math.max(m.chargeCD,2.5);sCreature(m,'scream');}
    return;
  }
  if(!localInDanger()){updateMonsterAudio(m,dt,0);return;}
  const tx=P.pos.x,tz=P.pos.z,d=Math.hypot(tx-m.pos.x,tz-m.pos.z),fast=m.phase===2?1.25:1,oldX=m.pos.x,oldZ=m.pos.z;
  m.lastSeen.set(tx,0,tz);m.state='chase';
  if(m.act==='enrage'){bossFace(m,dt,2);if(!m.summoned&&m.actT<1.3)bossSummon(m);if(m.actT<=0){m.act='hunt';m.repath=0;}}
  else if(m.act==='windup'){
    bossFace(m,dt,5);
    if(m.actT<=0){const dx=tx-m.pos.x,dz=tz-m.pos.z,l=Math.max(.01,Math.hypot(dx,dz));m.dirX=dx/l;m.dirZ=dz/l;m.act='charge';m.chargeLeft=Math.min(22,l+5);m.lungeT=.3;sCreature(m,'scream');}
  }else if(m.act==='charge'){
    // A straight run at three times its chase: it stops at the first wall, grave or body in the way.
    let left=m.stats.chase*3*fast*dt,blocked=false;
    while(left>1e-4&&!blocked&&m.act==='charge'){
      const step=Math.min(.2,left),bx=m.pos.x,bz=m.pos.z;left-=step;
      m.pos.x+=m.dirX*step;m.pos.z+=m.dirZ*step;resolve(m.pos,BOSS_NAV);
      const went=Math.hypot(m.pos.x-bx,m.pos.z-bz);m.chargeLeft-=went;
      if(went<step*.5)blocked=true;
      if(Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z)<m.stats.radius+PR+.3&&P.pos.y<1.6){
        bossStrike(m,m.phase===2?62:54,'It ran you down. Step aside when it rears back.');m.act='recover';m.actT=1.1;
      }
    }
    m.yaw=angLerp(m.yaw,Math.atan2(m.dirX,m.dirZ),Math.min(1,dt*8));
    if(m.act==='charge'&&blocked){
      m.act='recover';m.actT=1.7;sThud(m.pos.x,1.2,m.pos.z,.9,70);graveDirt(m.pos.x+m.dirX*.8,m.pos.z+m.dirZ*.8,3);
      if(Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z)<14)camFX.addTrauma(.35);
    }else if(m.act==='charge'&&m.chargeLeft<=0){m.act='recover';m.actT=.9;}
  }else if(m.act==='slamUp'){bossFace(m,dt,2.5);if(m.actT<=0){bossSlam(m);m.act='recover';m.actT=1.05;}}
  else if(m.act==='recover'){bossFace(m,dt,1.2);if(m.actT<=0){m.act='hunt';m.repath=0;}}
  else{
    if(m.enrage){m.enrage=false;bossEnrage(m);}
    else if(m.slamCD<=0&&d<3.4){m.act='slamUp';m.actT=m.phase===2?.65:.85;m.slamCD=m.phase===2?4.5:6.5;m.anim.scream(1);sCreature(m,'growl');}
    else if(m.chargeCD<=0&&d>5&&d<17&&movementClear(m.pos.x,m.pos.z,tx,tz,BOSS_NAV)){m.act='windup';m.actT=m.phase===2?.7:.95;m.chargeCD=m.phase===2?4.5:6.5;m.anim.scream(1.1);sCreature(m,'notice');}
    else{
      const speed=m.stats.chase*fast,shelter=currentShelter(),door=shelter&&roomDoors.find(o=>o.room===shelter&&!o.open&&o.health>0);
      if(door){
        // Shut in a refuge: it beats the door down.
        const fx=door.box.x,fz=door.box.z+1.3,dd=Math.hypot(fx-m.pos.x,fz-m.pos.z);
        if(dd<.6){m.yaw=angLerp(m.yaw,Math.atan2(door.box.x-m.pos.x,door.box.z-m.pos.z),Math.min(1,dt*4));door.health-=dt*(door.locked?8:14);m.bashT-=dt;
          if(m.bashT<=0){m.bashT=1.1;m.lungeT=.3;m.anim.attack();sThud(door.box.x,1,door.box.z,.6,65);if(Math.hypot(P.pos.x-door.box.x,P.pos.z-door.box.z)<8)camFX.addTrauma(.2);}
          if(door.health<=0){door.open=true;door.locked=false;door.revision++;}}
        else{m.repath-=dt;if(m.repath<=0){bossPath(m,fx,fz);m.repath=.5;}bossFollow(m,speed,dt);}
      }else if(movementClear(m.pos.x,m.pos.z,tx,tz,BOSS_NAV)){bossMove(m,tx,tz,speed,dt,3);m.path=[];}
      else{m.repath-=dt;if(m.repath<=0){bossPath(m,tx,tz);m.repath=.45;}bossFollow(m,speed,dt);}
      if(d<m.stats.radius+PR+.55&&m.attackT<=0&&P.pos.y<1.6&&los(m.pos.x,m.pos.z,tx,tz)){m.attackT=m.phase===2?1.1:1.5;m.lungeT=.3;bossStrike(m,m.stats.damage,'The Gravekeeper hits like a falling tree. Keep your distance.');}
    }
  }
  resolve(m.pos,BOSS_NAV);
  if(m.act!=='charge'&&(P.pos.y||0)<m.stats.height&&RULES.blocksCircleMove({x:oldX,z:oldZ},m.pos,m.stats.radius,{x:P.pos.x,z:P.pos.z,r:PR})){m.pos.x=oldX;m.pos.z=oldZ;}
  m.pos.y=0;m.g.position.copy(m.pos);m.g.rotation.y=m.yaw;
  const moved=Math.hypot(m.pos.x-oldX,m.pos.z-oldZ);m.g.userData.speed=moved/Math.max(dt,.001);m.g.userData.chasing=true;
  updateMonsterAudio(m,dt,moved);
}
// After HollowMonsterAnim.apply: how deep it stands (rising, or a body sinking), and its telegraphs: arms raised before
// the slam, reared back before the charge, head down in it.
function bossPose(m,dt,close){
  if(close)return;
  const g=m.g,u=g.userData,o=m.pose,k=1-Math.exp(-dt*9);
  g.position.y+=m.sink;
  o.up+=((m.act==='slamUp'?1:0)-o.up)*k;o.rear+=((m.act==='windup'?1:0)-o.rear)*k;o.low+=((m.act==='charge'?1:0)-o.low)*k;
  if(m.dead)return;
  if(u.armL&&u.armR){const a=-2.5*o.up+.9*o.rear;u.armL.rotation.x+=a;u.armR.rotation.x+=a;u.armL.rotation.z-=.35*o.up;u.armR.rotation.z+=.35*o.up;}
  g.rotation.x+=.3*o.low-.22*o.rear-.12*o.up;
}
function aboveGroundHUD(){
  if(checkpointBanner&&simulationTime>.5){checkpointBanner=false;hud.banner('CHECKPOINT REACHED',{tone:'info',kicker:`${FLOOR().code} · ${FLOOR().name}`,duration:4.5});}
  const b=boss,show=!!(b&&FLOOR().boss&&!b.dead&&b.act!=='toll'&&BOSS_UP_ACTS.has(b.act)),bar=$('bossBar');
  if(bar.hidden===show)bar.hidden=!show;
  if(show){$('bossFill').style.width=(Math.max(0,b.hp)/b.stats.hp*100).toFixed(1)+'%';bar.classList.toggle('enraged',b.phase===2);}
}
function bossSnapshot(){
  const b=boss;if(!b||!FLOOR().boss)return null;
  return {kind:b.kind,act:b.act,hp:b.hp,maxHp:b.stats.hp,phase:b.phase,x:b.pos.x,z:b.pos.z,dead:b.dead,visible:b.g.visible,holding:bossHolds(),summoned:b.summoned,sink:b.sink,
    bell:bossBell?bossBell.rotation.z:null,hits:hitsSummary(b)};
}
function sBell(volume){
  if(!AC||!bossBell)return;const n=AC.currentTime,p=makePanner(8,.6);setPos(p,bossBell.position.x,bossBell.position.y,bossBell.position.z);
  for(const [ratio,amp,decay] of [[.5,.45,6],[1,1,5],[2.01,.55,3.6],[2.42,.42,3],[3,.3,2.4],[4.18,.2,1.6]]){
    const o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.value=196*ratio;o.connect(g);g.connect(p);
    g.gain.setValueAtTime(.0001,n);g.gain.exponentialRampToValueAtTime(Math.max(.0002,volume*amp*.22),n+.008);g.gain.exponentialRampToValueAtTime(.0001,n+decay);o.start(n);o.stop(n+decay+.1);}
  logCue('world','bell');
}
function sRumble(x,z,duration){
  if(!AC)return;const n=AC.currentTime,p=makePanner(6,.7);setPos(p,x,.2,z);
  const s=noiseSrc(true),f=AC.createBiquadFilter(),g=AC.createGain();f.type='lowpass';f.frequency.value=90;s.connect(f);f.connect(g);g.connect(p);
  g.gain.setValueAtTime(.0001,n);g.gain.exponentialRampToValueAtTime(.9,n+.25);g.gain.exponentialRampToValueAtTime(.0001,n+duration);s.start(n,Math.random());s.stop(n+duration+.1);
  const o=AC.createOscillator(),og=AC.createGain();o.frequency.setValueAtTime(48,n);o.frequency.exponentialRampToValueAtTime(28,n+duration);o.connect(og);og.connect(p);
  og.gain.setValueAtTime(.0001,n);og.gain.exponentialRampToValueAtTime(.6,n+.2);og.gain.exponentialRampToValueAtTime(.0001,n+duration);o.start(n);o.stop(n+duration+.1);
  logCue('world','rumble');
}
// Seconds since the drawn gun last fired: the bolt-action and the revolver work their bolt and cylinder by it.
let shotT=9;
function reloadStep(dt,w){
  if(reloadT>0){reloadT=Math.max(0,reloadT-dt);if(reloadT===0){const take=infiniteAmmo()?w.capacity-mag:Math.min(w.capacity-mag,reserve);mag+=take;if(!infiniteAmmo())reserve-=take;weapons[weaponIndex]={mag,reserve};}}
}
function updateGun(dt){
  meleeCD=Math.max(0,meleeCD-dt);meleeT=Math.max(0,meleeT-dt);
  grenadeCD=Math.max(0,grenadeCD-dt);gunshipT=Math.max(0,gunshipT-dt);rocketT=Math.max(0,rocketT-dt);if(!(mouseDown&&ride&&ride.seat===0))gunshipHeat=Math.max(0,gunshipHeat-dt*.32);
  // Held a moment, the grenade key picks the next kind carried instead of throwing.
  if(grenadeHeld>=0&&state==='play'){grenadeHeld+=dt;if(grenadeHeld>=.45){grenadeHeld=-2;cycleGrenade();}}
  // At the wheel or the controls no gun is held up to the eye (a driver's shots leave the car's window: wheelGun).
  const visible=gunOut&&!(ride&&ride.seat===0)&&!(carryPeer&&!carryVeh)&&!(downRec&&downRec.down&&weaponDefs[weaponIndex].id!=='pistol')&&['play','caught','pause'].includes(state);
  weaponModels.forEach((model,i)=>{model.visible=visible&&i===weaponIndex;if(!model.visible)model.userData.muzzleFlash.visible=false;});
  if(gunOut)torch.visible=false;
  if(!visible){if(gunRig)gunRig.update(dt,{visible:false});rigOn=false;if(gunFx)gunFx.update(dt,{flash:false,rig:false,ground:P.groundY,scope:false});setLight(muzzleLight,0);setLight(fpFlash,0);laserLight(0);if(atWheel()&&gunOut&&state==='play')wheelGun(dt);return;}
  if(state==='pause'){if(rigOn)gun.visible=false;if(gunFx)gunFx.update(0,{flash:false,rig:rigOn,scope:false,paused:true});return;}
  const w=weaponDefs[weaponIndex];fireT-=dt;
  // The rig in the hands follows the gun in hand; every carried gun's rig is fetched in the background, one at a time.
  if(gunRig){if(gunRig.kind!==w.id)gunRig.select(w.id,DRAW_TIME);rigCheckT-=dt;if(rigCheckT<=0){rigCheckT=1.5;const n=weaponDefs.length,far=i=>Math.min(Math.abs(i-weaponIndex),n-Math.abs(i-weaponIndex));gunRig.preload(weaponDefs.map((d,i)=>i).filter(i=>owned[i]).sort((a,b)=>far(a)-far(b)).map(i=>weaponDefs[i].id));}}
  const loaded=mag;
  // The minigun's barrels spin up while the trigger is held and fire only once they are up to speed.
  if(w.spin){spinT=state==='play'&&mouseDown&&!reloadT&&mag>0?Math.min(w.spin,spinT+dt):Math.max(0,spinT-dt*.6);gun.userData.spin=spinT/w.spin;}else spinT=0;
  gun.userData.loaded=mag>0;
  // Sprinting does not hold fire: the gun comes straight up while the trigger is down or just after a shot.
  const shooting=state==='play'&&(mouseDown||fireQueued||shotT<.35);
  if(shooting)gun.userData.run=0;
  if(state==='play'&&(mouseDown||fireQueued)&&fireT<=0&&(w.automatic||!semiFired)&&(!w.spin||spinT>=w.spin||mag<=0))fire();
  shotT=mag<loaded?0:shotT+dt;
  reloadStep(dt,w);
  gunKick*=Math.exp(-dt*15);flashT-=dt;
  const progress=reloadT>0?1-reloadT/w.reload:0,rp=reloadT>0?Math.sin(Math.PI*progress):0;
  gun.userData.run=lerp(gun.userData.run||0,P.running&&!shooting?1:0,1-Math.exp(-dt*8));
  gun.userData.aim=lerp(gun.userData.aim||0,aiming&&!P.running&&!reloadT?1:0,1-Math.exp(-dt*12));
  const rk=gun.userData.run,ak=gun.userData.aim;
  const wp=camFX.pose.weapon;
  gun.position.set(lerp(GUN_BASE.x,.025,ak)+rk*.04+wp.x,lerp(GUN_BASE.y,-.12,ak)-rp*.16-rk*.08+wp.y,GUN_BASE.z+ak*.07+wp.z);
  gun.rotation.set(rp*.45-rk*.35+wp.pitch,rk*.38+wp.yaw,rp*.6+wp.roll);
  // The bash: the gun turned on its side and driven forward stock-first, then back.
  if(meleeT>0&&AR){const s=Math.sin(Math.PI*(1-meleeT/AR.MELEE.swing));gun.position.z-=s*.17;gun.position.y+=s*.035;gun.position.x-=s*.05;gun.rotation.x-=s*.3;gun.rotation.y+=s*.3;gun.rotation.z+=s*.55;}
  if(gun.userData.view){const v=gun.userData.view;gun.position.x+=lerp(v.hip[0],v.aim[0],ak);gun.position.y+=lerp(v.hip[1],v.aim[1],ak);gun.position.z+=lerp(v.hip[2],v.aim[2],ak);}
  if(gunMag)gunMag.visible=!(reloadT>0&&progress>.3&&progress<.65);
  if(gun.userData.bolt)gun.userData.bolt.position.z=(gun.userData.bolt.userData.restZ||0)+gunKick*.025;
  // A gun with its own action (revolver, bolt-action, belt feed) poses its magazine and bolt itself.
  if(gun.userData.pose)gun.userData.pose(reloadT>0?progress:-1,gunKick,shotT);
  // The rig: hip to aimed down the sights, sprint, sway and the shot's kick; the built gun hides while it shows.
  const scoped=!!RIG&&RIG.scoped(w.id)&&ak>.93&&!reloadT;
  rigOn=!!gunRig&&gunRig.update(dt,{visible:true,aim:ak,run:rk,sway:wp,spin:w.spin?spinT/w.spin:0,worldFov:camera.fov,scopeHide:scoped,loaded:mag>0||reloadT>0&&progress>.45});
  if(rigOn){gun.visible=false;if(gunRig.muzzle(_rigMz))fpFlash.position.copy(_rigMz);}else fpFlash.position.set(.18,-.12,-.75);
  const flashing=preferences.effects&&(flashT>0||qaFlashHold);
  // A burst over: the bloom settles and the muzzle sinks back down by half its climb.
  burstQuiet+=dt;if(GFX&&state==='play'){spreadBloom=GFX.bloomStep(spreadBloom,w,dt,false);if(burstQuiet>.12&&recoilOwed>0){const back=recoilOwed*(1-Math.exp(-dt*9));recoilOwed-=back;P.pitch=Math.max(-1.35,P.pitch-back);}}
  if(gunFx)gunFx.update(dt,{flash:flashing&&rigOn,rig:rigOn,ground:P.groundY,scope:scoped&&rigOn,scopeOpts:{red:w.id==='barrett',dx:wp.yaw*60,dy:-wp.pitch*60}});
  if(muzzleFlash){muzzleFlash.visible=flashing;if(flashing)muzzleFlash.rotation.z=Math.random()*6.28;}
  setLight(muzzleLight,flashing?3:0);setLight(fpFlash,flashing?3:0);laserLight(flashing?3:0);
}
const MUZZLE_TINT=muzzleLight.color.clone(),FP_TINT=fpFlash.color.clone(),LASER_TINT=new THREE.Color().setHex(0xff2a18,THREE.LinearSRGBColorSpace);
function laserLight(level){
  const k=laserFlashT>0?Math.min(1,laserFlashT/.3):0;
  muzzleLight.color.copy(k>0?LASER_TINT:MUZZLE_TINT);fpFlash.color.copy(k>0?LASER_TINT:FP_TINT);
  if(k>0){setLight(muzzleLight,Math.max(level,7*k));setLight(fpFlash,Math.max(level,4*k));}
}

/* ---------- map ---------- */
const mapEl=$('map'),mapCtx=mapEl.getContext('2d');
function markVisited(){
  const cx=Math.floor(P.pos.x/S),cz=Math.floor(P.pos.z/S);
  if(cx>=0&&cz>=0&&cx<W&&cz<W&&!visited[cz*W+cx]){visited[cz*W+cx]=1;visitedDirty=true;}
}
// Co-op: the places each survivor has explored travel as a base64 bitmap in their presence, and every map shows them all.
let visitedDirty=true,visitedFor=null,visitedCode='';
function packVisited(){
  if(visitedFor===visited&&!visitedDirty)return visitedCode;
  const bytes=new Uint8Array(Math.ceil(W*W/8));for(let i=0;i<W*W;i++)if(visited[i])bytes[i>>3]|=1<<(i&7);
  visitedCode=btoa(String.fromCharCode(...bytes));visitedFor=visited;visitedDirty=false;return visitedCode;
}
function mergeVisited(code){
  if(typeof code!=='string'||code.length>4*Math.ceil(W*W/24)+4)return;
  let bin;try{bin=atob(code);}catch(e){return;}
  let added=false;
  for(let i=0,n=Math.min(W*W,bin.length*8);i<n;i++)if(!visited[i]&&bin.charCodeAt(i>>3)>>(i&7)&1){visited[i]=1;added=true;}
  if(added){visitedDirty=true;mapT=0;}
}
// The plan is drawn in 150 units; the canvas behind it matches its shown size at the screen's pixel density (the minimap
// and the M floor plan), measured by a ResizeObserver so drawing never forces a layout.
let mapCss=0,mapGuns=[];
if(window.ResizeObserver)new ResizeObserver(entries=>{const w=entries[0].contentRect.width;if(w>0&&w!==mapCss){mapCss=w;mapT=0;}}).observe(mapEl);
function mapBacking(){
  const css=mapCss||mapEl.clientWidth||112,dpr=Math.min(2,Math.max(1,window.devicePixelRatio||1)),size=Math.max(64,Math.round(css*dpr));
  if(mapEl.width!==size){mapEl.width=size;mapEl.height=size;}
  mapCtx.setTransform(size/150,0,0,size/150,0,0);
  return {css,size};
}
// Gun pickups on the plan: a silhouette of each gun, muzzle east, in a 14-unit-high box `w` units long. Parts: r rect,
// q rounded rect, p polygon, c circle, l line [x0,y0,x1,y1,width]; tone 1 metal, 2 furniture.
const GUN_ICONS={
  rifle:{w:32,parts:[[2,'p',0,4.2,6.5,3.8,6.5,7.6,1.2,9,0,9],[1,'r',6,3.6,2,3],[1,'r',7.5,3,9.5,4],[1,'r',9,1.6,5,1.4],[2,'r',17,3.3,7.5,3.4],
    [1,'p',23.2,1.6,24.4,1.6,24.4,3.4,23.2,3.4],[1,'r',24.5,4.4,7.5,1.1],[2,'p',9.6,7,12.2,7,11.2,11.2,8.4,11.2],[2,'p',13.2,7,16.2,7,17.6,12.4,14.8,12.9]]},
  pistol:{w:18,parts:[[2,'p',1.2,5.4,6.8,5.4,5.6,13,0,12.6],[2,'r',3.5,5.4,13.5,1.6],[2,'p',6.6,7,10,7,9,9.4,6.4,9.4],[1,'r',.5,2.2,17.5,3.4]]},
  shotgun:{w:32,parts:[[2,'p',0,6.2,8.5,4.2,8.5,7.6,2.2,10.4,0,10.4],[1,'r',8.3,3.4,6.7,4],[1,'r',15,3.6,17,1.4],[1,'r',15,5.2,13.5,1.3],
    [2,'q',17.5,4.6,7.5,3.2,.8],[1,'c',31.3,3.3,.6],[1,'p',10,7.4,13,7.4,12.6,8.8,10.2,8.8]]},
  smg:{w:24,parts:[[2,'r',0,3,1.4,5.8],[1,'r',1,3.8,4,1.1],[1,'r',1,6,4,1.1],[1,'r',4.2,3,12.3,3.8],[1,'c',6.2,2.7,1.2],[1,'r',15.6,1.6,1.6,1.6],
    [1,'r',12,2.2,6.5,1],[2,'r',12.6,4,5.8,3.6],[1,'r',18.4,4.2,3.6,1.2],[2,'r',21,3.7,3,2.2],[2,'p',6.4,6.8,9,6.8,8,11.4,5.4,11.4],[2,'p',10.2,6.8,12.6,6.8,13.4,13.8,11,13.8]]},
  magnum:{w:24,parts:[[2,'p',2.4,6.2,6,6.2,5.6,9,4.8,13.2,2.4,13.6,.4,12.6,1.4,9],[1,'p',.8,.6,2.4,1.8,3.2,3.2,1.8,3],[1,'r',2.5,1.8,8.5,1],[1,'r',2.5,2.4,3,4.4],
    [1,'p',6,6.6,8.8,6.6,8,9,5.8,9],[1,'r',10,3.1,14,2.1],[1,'r',10,5.2,12.8,1.5],[1,'p',22,1.6,23.4,1.6,23.6,3.1,21.6,3.1],[2,'q',5,2.1,5.6,6,1.3]]},
  marksman:{w:36,parts:[[2,'p',0,4.4,3,4.4,5.5,6,9.5,6.4,23.5,6.2,23.5,7.8,9.5,8.8,4.5,10.4,0,11],[2,'p',7.4,8,9.8,8,9.4,11.8,6.8,11.8],
    [1,'r',10,4.8,9,1.8],[1,'p',19,4.9,36,5.2,36,6,19,6.3],[1,'r',11.2,3.4,1.2,1.6],[1,'r',17,3.4,1.2,1.6],[1,'r',9,2.2,12,1.4],
    [1,'p',20,2.2,22,1.2,23.2,1.2,23.2,4.6,22,4.6,20,3.6],[1,'p',7,1.6,9.6,1.9,9.6,3.9,7,4.2],[1,'r',14.2,1,1.6,1.4],[1,'l',12.2,6.4,12.8,8.3,.7],[1,'c',12.8,8.4,1.1]]},
  lmg:{w:34,parts:[[2,'p',0,3.4,7,4,7,8.2,0,9.6],[1,'l',27,6,25,13.4,.9],[1,'l',28,6,30.4,13.4,.9],[1,'r',7,2.8,12,5.2],[1,'r',8.5,1.8,9,1.2],
    [1,'r',20,.6,5,1.1],[1,'r',20.5,1.5,.9,2],[1,'r',23.6,1.5,.9,2],[1,'r',19,4.2,12,1.3],[2,'r',19,4.4,6,3.2],[1,'r',31,3.8,3,2.1],[1,'r',28.4,2,.9,2.4],
    [2,'p',8,8,10.6,8,9.6,12,7,12],[2,'q',11,8,6.6,5.6,.7]]},
  // Crossbow: stock, the rail with its bolt, and the limbs swept back from the nose.
  crossbow:{w:30,parts:[[2,'p',0,5,9,4.4,9,7.4,2,9.6,0,9.6],[2,'p',8,6.8,10.8,6.8,10,11.2,7.4,11.2],[1,'r',8.5,4.6,15,1.8],[1,'r',9,3.8,19,.8],
    [1,'l',22.5,5.5,19.5,.5,1],[1,'l',22.5,5.5,19.5,10.5,1],[1,'l',19.5,.5,10,5,.4],[1,'l',19.5,10.5,10,5.5,.4],[1,'r',22.5,4.4,2.5,2.2]]},
  // Coach gun: a long wooden stock and twin barrels side by side.
  coach:{w:32,parts:[[2,'p',0,5.4,9,3.6,9,7.6,2.4,10.6,0,10.6],[1,'r',8.6,3,4.4,4.8],[1,'r',13,3,19,1.5],[1,'r',13,4.6,19,1.5],[2,'r',13.4,6.1,8.5,1.8],
    [1,'p',9.4,7.4,12,7.4,11.6,9.2,9.8,9.2]]},
  // Flare pistol: a stubby wide barrel over a plain grip.
  flare:{w:20,parts:[[2,'p',1.6,5.6,6.6,5.6,5.4,13.2,.2,12.8],[1,'r',2,2,6,3.8],[1,'r',8,1.6,11,4.6],[1,'r',18.4,1.2,1.6,5.4],[1,'p',6,7,9,7,8.4,9.4,6,9.4]]},
  // Nail gun: the body, the nail strip slanting down under the nose, and the hose fitting at the back.
  nailgun:{w:26,parts:[[1,'r',3,2,17,5.2],[2,'p',5.4,7.2,9.6,7.2,8.6,13.4,4.4,13.4],[1,'r',.4,11.4,5,1.6],[1,'r',20,2.6,4.5,3.8],[1,'l',19,7.4,13,12.6,1.6],
    [1,'r',24.4,3.4,1.6,2.2]]}
};
const gunIconCache=new Map();
function gunIconPath(part){
  const p=new Path2D(),[,type,...v]=part;
  if(type==='r')p.rect(v[0],v[1],v[2],v[3]);
  else if(type==='q'){const [x,y,w,h,r]=v;p.moveTo(x+r,y);p.arcTo(x+w,y,x+w,y+h,r);p.arcTo(x+w,y+h,x,y+h,r);p.arcTo(x,y+h,x,y,r);p.arcTo(x,y,x+w,y,r);p.closePath();}
  else if(type==='c')p.arc(v[0],v[1],v[2],0,Math.PI*2);
  else if(type==='l'){p.moveTo(v[0],v[1]);p.lineTo(v[2],v[3]);}
  else{p.moveTo(v[0],v[1]);for(let i=2;i<v.length;i+=2)p.lineTo(v[i],v[i+1]);p.closePath();}
  return p;
}
// One gun's icon at `unit` device pixels per icon unit: a soft shadow, a black outline round the whole shape, then the
// parts in two tones. Painted once per kind and size, then only drawImage'd.
function gunIcon(kind,unit){
  const key=kind+':'+unit.toFixed(3);let icon=gunIconCache.get(key);if(icon)return icon;
  if(gunIconCache.size>40)gunIconCache.clear();
  const shape=GUN_ICONS[kind]||GUN_ICONS.rifle,line=Math.max(1.4,unit*.85),pad=Math.ceil(line*2+2);
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(shape.w*unit)+pad*2;canvas.height=Math.ceil(14*unit)+pad*2;
  const x=canvas.getContext('2d');
  x.translate(pad,pad);x.scale(unit,unit);x.lineJoin=x.lineCap='round';
  const parts=shape.parts.map(part=>({part,path:gunIconPath(part),stroke:part[1]==='l'?part[6]:0}));
  for(const [color,extra] of [['rgba(0,0,0,.4)',2.4],['#080a09',0]])for(const {path,stroke} of parts){
    x.strokeStyle=color;x.lineWidth=(line*2+extra)/unit+stroke;x.stroke(path);}
  for(const {part,path,stroke} of parts){const tone=part[0]===1?'#eef0ea':'#a7b3b5';
    if(stroke){x.strokeStyle=tone;x.lineWidth=stroke;x.stroke(path);}else{x.fillStyle=tone;x.fill(path);}}
  icon={canvas,w:canvas.width,h:canvas.height,pad};gunIconCache.set(key,icon);return icon;
}
// Untaken guns on this floor, each centred on where it lies. mapGuns keeps where they were drawn (CSS px on the map).
function drawGunIcons(c,css,size){
  const scale=size/css,base=Math.max(Math.min(15,css*.17),Math.min(44,css*.078)),unit=base*scale/32;
  c.save();c.setTransform(1,0,0,1,0,0);mapGuns=[];
  for(const l of roomLoot)if(l.type==='weapon'&&!l.taken&&l.g.visible){
    const kind=weaponDefs[l.weapon].id,icon=gunIcon(kind,unit),x=l.x/(W*S)*size,z=l.z/(W*S)*size;
    c.drawImage(icon.canvas,Math.round(x-icon.w/2),Math.round(z-icon.h/2));
    mapGuns.push({id:l.id,kind,x:x/scale,z:z/scale,w:(icon.w-icon.pad*2)/scale,h:(icon.h-icon.pad*2)/scale});
  }
  c.restore();
}
function drawMap(){
  const {css,size}=mapBacking();
  if(openLevel()){drawOpenMap();return;}
  const c=mapCtx,sz=150,k=sz/W;c.clearRect(0,0,sz,sz);
  for(let z=0;z<W;z++)for(let x=0;x<W;x++){
    if(visited[z*W+x]){c.fillStyle='rgba(216,208,194,.42)';c.fillRect(x*k,z*k,k+0.5,k+0.5);continue;}
    if(grid[z][x]!==1)continue;
    let seen=false;for(let dz=-1;dz<=1&&!seen;dz++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,nz=z+dz;if(nx>=0&&nz>=0&&nx<W&&nz<W&&visited[nz*W+nx]){seen=true;break;}}
    if(seen){c.fillStyle='rgba(120,40,28,.85)';c.fillRect(x*k,z*k,k+0.5,k+0.5);}
  }
  for(const b of ammoBoxes){if(b.taken)continue;const bx=Math.floor(b.x/S),bz=Math.floor(b.z/S);if(visited[bz*W+bx]){c.fillStyle='#d8c35a';c.fillRect(b.x/S*k-2,b.z/S*k-2,4,4);}}
  for(const r of specialRooms){const x=(r.x+r.w/2)*k,z=(r.z+r.d/2)*k;
    if(r.shelter){c.strokeStyle='#89c7b7';c.lineWidth=1.5;c.strokeRect(x-3,z-3,6,6);}
    if(r.fuse&&!roomLoot.find(l=>l.room===r&&l.type==='fuse')?.taken){c.fillStyle='#e6b979';c.beginPath();c.moveTo(x,z-4.5);c.lineTo(x+4.5,z);c.lineTo(x,z+4.5);c.lineTo(x-4.5,z);c.fill();}
  }
  for(const l of laserPickups)if(!l.taken)laserGlyph(c,l.x/S*k,l.z/S*k);
  c.fillStyle='#4be08c';for(const s of healthSpots)if(healthReady(s))c.fillRect(s.x/S*k-1,s.z/S*k-1,2,2);
  // Guns not taken yet: a silhouette of each.
  drawGunIcons(c,css,size);
  {c.fillStyle=exitPowered?'#96eac5':'#df6f4d';c.fillRect((W-1)*k,(W-2)*k,k,k);
  if(visited[(W-2)*W+(W-1)]){c.fillStyle='#ff3322';c.fillRect((W-1)*k,(W-2)*k,k,k);}}
  const px=P.pos.x/S*k,pz=P.pos.z/S*k,fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);
  // You: a white dot with a red view cone.
  {const a=Math.atan2(fz,fx);c.fillStyle='rgba(224,64,46,.55)';c.beginPath();c.moveTo(px,pz);c.arc(px,pz,11,a-.45,a+.45);c.closePath();c.fill();}
  c.fillStyle='#fff';c.strokeStyle='rgba(0,0,0,.7)';c.lineWidth=1;c.beginPath();c.arc(px,pz,3.2,0,7);c.fill();c.stroke();
  if(NET.inGame)for(const R of REMOTES.values())if(liveRemote(R)){c.fillStyle=R.dn?(t%1<.5?'#ff3a22':'#7a1a10'):'#7fb2ff';c.beginPath();c.arc(R.pos.x/S*k,R.pos.z/S*k,R.dn?4:3,0,7);c.fill();}
    else if(inRound(R)&&!R.al&&!R.out){const x=R.pos.x/S*k,z=R.pos.z/S*k;c.strokeStyle='#ff4a3a';c.lineWidth=1.6;c.beginPath();c.moveTo(x,z-3);c.lineTo(x,z+3);c.moveTo(x-2,z-1.2);c.lineTo(x+2,z-1.2);c.stroke();}
}
function updatePickups(){
  if(state!=='play')return;
  updateHealthPacks();
  for(const l of roomLoot)if(!l.taken&&automaticLoot(l.type)&&pickupReach(l,P.pos))requestLoot(l);
  for(let i=0;i<ammoBoxes.length;i++){
    const b=ammoBoxes[i];if(b.taken||!pickupReach(b,P.pos))continue;
    if(NET.inGame&&NET.role==='guest'){if(!b.pending&&queueAction({type:'ammo',id:i}))b.pending=NET.actionSeq;continue;}
    b.taken=true;b.g.visible=false;rewardLoot('ammo');NET.tk.push(i);sPickup();
  }
  for(const l of laserPickups){
    if(l.taken||l.pending||!pickupReach(l,P.pos))continue;
    if(lasers>=LZ.max){if(laserFullT<=0){laserFullT=4;showMsg(`×${LZ.max}`,1.5);}continue;}
    if(NET.inGame&&NET.role==='guest'){if(queueAction({type:'lpick',id:l.id}))l.pending=NET.actionSeq;continue;}
    l.taken=true;l.g.visible=false;NET.lk.push(l.id);rewardLoot('laser');sPickup('laser');
  }
  if(arsenal)recoverBolts(arsenal.pickupBolts(P.pos.x,P.pos.z));
}

/* ---------- health packs ---------- */
// Packs lie all through the corridors, and across The Eclipse's whole field.
// Walk over one when hurt. How many there are, what one gives and whether a taken one comes back (and all of them with each
// Eclipse wave) is the level's difficulty (difficulty.js).
// They are each survivor's own (a partner taking one does not take yours), so co-op needs no messages for them.
const HEALTH_MAX=40,HEALTH_GRID=DIFF.GRID,HEALTH_RANGE=42,healthBack=()=>tier().back||Infinity;
// Art direction: a chipped enamel field tin lit by the world (no more unlit mint boxes), the red heart on its lid (the
// one beside the health bar; no crosses in this game) faintly self-lit so it still reads in the dark and stays saturated under every look (red is the one colour kept).
const healthTaken=new Map(),healthBody=new THREE.InstancedMesh(new THREE.BoxGeometry(.42,.22,.42),new THREE.MeshStandardMaterial({color:lin(0x6f6a60),roughness:.5,metalness:.35}),HEALTH_MAX),
  healthMark=new THREE.InstancedMesh((()=>{
    const s=new THREE.Shape();s.moveTo(0,-.15);s.bezierCurveTo(-.04,-.1,-.16,-.02,-.16,.06);s.bezierCurveTo(-.16,.16,-.03,.17,0,.08);s.bezierCurveTo(.03,.17,.16,.16,.16,.06);s.bezierCurveTo(.16,-.02,.04,-.1,0,-.15);
    return new THREE.ExtrudeGeometry(s,{depth:.02,bevelEnabled:false,curveSegments:5}).rotateX(-Math.PI/2);
  })(),new THREE.MeshStandardMaterial({color:lin(0xa3170f),emissive:lin(0x8a0d07),emissiveIntensity:.35,roughness:.6,metalness:0}),HEALTH_MAX);
for(const mesh of [healthBody,healthMark]){mesh.count=0;mesh.frustumCulled=false;scene.add(mesh);}
const healthDummy=new THREE.Object3D();
let healthKey='',healthSpots=[],healthShown=[],healthWave=0,healthNext=0,healthLayout=null;
// Fixed places for this floor: spread through the maze, or (Eclipse) one in every square of a grid round the survivor.
function healthPlaces(){
  if(isEclipse()){
    const E=HollowEclipse,gx=Math.floor(P.pos.x/HEALTH_GRID),gz=Math.floor(P.pos.z/HEALTH_GRID),key=`e:${worldSeed}:${gx}:${gz}`;
    if(key===healthKey)return;
    if(!healthLayout||healthLayout.seed!==worldSeed)healthLayout=E.layout(worldSeed);
    healthKey=key;healthSpots=[];
    for(let ix=gx-3;ix<=gx+3;ix++)for(let iz=gz-3;iz<=gz+3;iz++){
      // Thick on the ground where the fight is, one in three out on the plain.
      const mx=(ix+.5)*HEALTH_GRID,mz=(iz+.5)*HEALTH_GRID-60,p=DIFF.pack(ix,iz,worldSeed,{hash:E.hash,some:mx*mx+mz*mz>170*170?.34:1,tier:tier()});if(!p)continue;
      healthLayout.resolve(p,.6);
      healthSpots.push({id:ix+','+iz,x:p.x,z:p.z});
    }
    return;
  }
  // The other open levels are built by their own modules, with no maze grid: the same grid round the survivor, set clear by the level's
  // own collision (a pack shoved far from its square was inside something solid and is left out).
  if(ownWorld()){
    const E=HollowEclipse,gx=Math.floor(P.pos.x/HEALTH_GRID),gz=Math.floor(P.pos.z/HEALTH_GRID),key=`w:${floor}:${worldSeed}:${gx}:${gz}`;
    if(key===healthKey)return;
    healthKey=key;healthSpots=[];
    for(let ix=gx-3;ix<=gx+3;ix++)for(let iz=gz-3;iz<=gz+3;iz++){
      const spot=DIFF.pack(ix,iz,worldSeed,{hash:E.hash,some:openLevel()?.5:1,tier:tier()});if(!spot)continue;   // (a country, not a corridor: every other square)
      const {x,z}=spot,p={x,z};
      resolve(p,.6);
      if(Math.hypot(p.x-x,p.z-z)>HEALTH_GRID*.3||blocksRay(p.x,.3,p.z)||healthSpots.some(s=>Math.hypot(s.x-p.x,s.z-p.z)<3))continue;
      healthSpots.push({id:ix+','+iz,x:p.x,z:p.z});
    }
    // Those the level promises, however hard it is: its `tins`, [{x,z}].
    (openLevel()?.tins||[]).forEach((q,i)=>{if(Math.hypot(q.x-P.pos.x,q.z-P.pos.z)<HEALTH_GRID*4)healthSpots.push({id:'own'+i,x:q.x,z:q.z});});
    return;
  }
  const key=`m:${floor}:${worldSeed}`;
  if(key===healthKey)return;
  healthKey=key;healthSpots=[];const cells=[];
  for(let cz=1;cz<W-1;cz++)for(let cx=1;cx<W-1;cx++){
    if(!openCell(cx,cz)||cells.some(([x,z])=>Math.max(Math.abs(x-cx),Math.abs(z-cz))<3))continue;
    cells.push([cx,cz]);const [x,z]=center(cx,cz),p={x,z};resolve(p,.45);
    healthSpots.push({id:cx+','+cz,x:p.x,z:p.z});
  }
}
const healthReady=s=>{const until=healthTaken.get(s.id);return until===undefined||simulationTime>=until||until-simulationTime>healthBack();};
function updateHealthPacks(){
  if(STORE)return;
  if(isEclipse()&&eclipseWorld){const s=eclipseWorld.status(P.pos),wave=s.phase==='night'?s.wave:0;if(wave!==healthWave){healthWave=wave;if(tier().back)healthTaken.clear();}}
  healthPlaces();
  if(P.health<100)for(const s of healthSpots){
    if(!healthReady(s)||!pickupReach(s,P.pos))continue;
    healthTaken.set(s.id,simulationTime+healthBack());sPickup('medical');rewardLoot('medical');healthNext=0;
    if(P.health>=100)break;
  }
  if(simulationTime<healthNext&&healthNext-simulationTime<1)return;
  healthNext=simulationTime+.25;
  healthShown=healthSpots.filter(s=>healthReady(s)&&Math.hypot(s.x-P.pos.x,s.z-P.pos.z)<HEALTH_RANGE)
    .sort((a,b)=>Math.hypot(a.x-P.pos.x,a.z-P.pos.z)-Math.hypot(b.x-P.pos.x,b.z-P.pos.z)).slice(0,HEALTH_MAX);
  healthShown.forEach((s,i)=>{
    healthDummy.position.set(s.x,.13,s.z);healthDummy.rotation.set(0,0,0);healthDummy.updateMatrix();healthBody.setMatrixAt(i,healthDummy.matrix);
    healthDummy.position.y=.238;healthDummy.updateMatrix();healthMark.setMatrixAt(i,healthDummy.matrix);
  });
  healthBody.count=healthShown.length;healthMark.count=healthShown.length;
  healthBody.instanceMatrix.needsUpdate=healthMark.instanceMatrix.needsUpdate=true;
}

/* ---------- blackouts ---------- */
// Now and then, and on a scare director's cue, the whole view drops to black for a breath (clarity.js decides when
// and how long; the overlay sits under the HUD). Off with the screen effects setting, and while not in control.
const blackout=CLARITY&&!TORCH?CLARITY.blackouts():null,blackoutEl=$('blackout');let blackoutK=0;
function blackoutScare(){return !!(blackout&&preferences.effects!==false&&state==='play'&&blackout.scare());}
function updateBlackout(dt){
  if(!blackout||!blackoutEl)return;
  const live=state==='play'&&preferences.effects!==false&&!kill.on;
  const k=live||blackout.active?blackout.step(dt,live):0;
  if(Math.abs(k-blackoutK)>.004){blackoutK=k;blackoutEl.style.opacity=k.toFixed(3);}
}
/* ---------- torch ---------- */
function updateTorch(dt){
  if(torchOn){battery-=dt/420;if(battery<=0){battery=0;torchOn=false;sClick();showMsg('0%',1.5);}}
  else battery=Math.min(1,battery+dt/100);
  let f=1;
  if(preferences.effects&&battery<.15)f=.93+.07*Math.sin(t*1.8);
  const base=4*(.65+.35*Math.min(1,battery/.3));
  if(isOssuary()&&ossuaryWorld)f*=ossuaryWorld.torch;
  // The bulb dies for a moment (the scare director's vanish): a stutter, near-dark, a stutter back.
  if(torchGlitch>0){torchGlitch=Math.max(0,torchGlitch-dt);f*=torchGlitch>.12&&torchGlitch<.42?.02:Math.sin(torchGlitch*140)>0?1:.2;}
  const lit=torchOn&&TORCH;setLight(spot,lit?base*f:0);spot.shadow.autoUpdate=!!(spot.visible&&spot.intensity>0);setLight(bounce,lit?.32*f:0);setLight(fpTorchLight,lit?.8*f:0);
  const l=torchOn?f:0.08;lensMat.color.setRGB(l,l*0.92,l*0.8);
}

/* ---------- caught ---------- */
// The kill: HollowKillCam plays the creature's own choreography (camera, body, joints, timed blows), HollowKillFX
// paints the lens and HollowKillAudio the gore. The kill frame is fixed when it starts: the survivor's feet and the
// bearing to the creature (body frame: x right, y up, f forward).
const killCam=HollowKillCam.create(),killFX=window.HollowKillFX?HollowKillFX.create():null;
let killAudio=null,killKind=null;
const kill={on:false,hold:false,m:null,x:0,y:0,z:0,yaw:0,fx:0,fz:-1,rx:1,rz:0,face:{x:0,y:0,f:1},faceSeen:false,faceAt:new THREE.Vector3(),
  local:new THREE.Vector3(),off:new THREE.Vector3(),eye:new THREE.Vector3(),view:new THREE.Vector3(),dir:new THREE.Vector3(),voice:'stalker',shadows:[]};
const KILL_JOINTS=HollowKillCam.JOINTS;
function caught(m){
  if(!localInDanger())return;if(NET.inGame&&tryGoDown(m&&m.kind))return;if(!NET.inGame)settleQuality();
  if(state==='pause'){showScreen(null);}
  state='caught';caughtT=0;caughtBy=m;torchOn=TORCH;mouseDown=false;
  stopAudio();$('hud').hidden=true;$('msg').style.opacity=0;msgTimer=0;
  audioOnCaught(m);
  startKill(m,killKind||m.kind);
}
// Free space from the survivor along (dx, dz), at knee and chest height, up to `max` metres.
function killClear(dx,dz,max){for(let d=.1;d<max;d+=.1)if(blocksRay(P.pos.x+dx*d,.3,P.pos.z+dz*d)||blocksRay(P.pos.x+dx*d,1.1,P.pos.z+dz*d))return d;return max;}
function startKill(m,kind){
  const dx=m.pos.x-P.pos.x,dz=m.pos.z-P.pos.z,d=Math.hypot(dx,dz),yaw=d>.05?Math.atan2(-dx,-dz):P.yaw;
  kill.on=true;kill.m=m;kill.x=P.pos.x;kill.y=P.pos.y;kill.z=P.pos.z;kill.yaw=yaw;kill.faceSeen=false;
  kill.fx=-Math.sin(yaw);kill.fz=-Math.cos(yaw);kill.rx=Math.cos(yaw);kill.rz=-Math.sin(yaw);
  const f=HollowKillCam.FACE[m.kind]||HollowKillCam.FACE[kind]||HollowKillCam.FACE.stalker;kill.local.set(f[0],f[1],f[2]);
  kill.voice=HollowAudio.KIND_NAMES.includes(m.kind)?m.kind:'stalker';
  let yaw0=P.yaw-yaw;yaw0-=Math.round(yaw0/(2*Math.PI))*2*Math.PI;
  killCam.start(kind,{motion:preferences.motion,effects:preferences.effects,yaw0,pitch0:P.pitch,eye0:P.eye,dist0:d,ceiling:H,seed:monsters.indexOf(m)+1,
    back:killClear(-kill.fx,-kill.fz,4),left:killClear(-kill.rx,-kill.rz,3),right:killClear(kill.rx,kill.rz,3)});
  if(killFX)killFX.start({effects:preferences.effects,seed:(Math.random()*1e9)|0});
  if(AC&&!killAudio&&window.HollowKillAudio){try{killAudio=HollowKillAudio.create({context:AC,output:master,noiseBuffer:noiseBuf});}catch(e){killAudio=null;}}
  m.g.rotation.order='YXZ';
  // At arm's length the creature's body would shadow the whole torch beam: it stops casting for the kill.
  for(const o of kill.shadows)o.castShadow=true;kill.shadows.length=0;m.g.traverse(o=>{if(o.isMesh&&o.castShadow){o.castShadow=false;kill.shadows.push(o);}});
  killEvents(killCam.pose);
}
// World eye position and view direction of the current kill camera.
function killEye(){
  const c=killCam.pose.cam,Y=kill.yaw+c.yaw,cp=Math.cos(c.pitch);
  kill.eye.set(kill.x+kill.rx*c.x+kill.fx*c.f,kill.y+c.y,kill.z+kill.rz*c.x+kill.fz*c.f);
  kill.view.set(-Math.sin(Y)*cp,Math.sin(c.pitch),-Math.cos(Y)*cp);
}
function killEvents(p){
  if(!p.eventCount)return;
  const fxOn=preferences.effects,gore=fxOn?1:.35;killEye();
  for(let i=0;i<p.eventCount;i++){const e=p.events[i];
    if(e.type==='sfx'){if(killAudio&&killAudio.play(e.cue,{level:e.a,effects:fxOn,kind:p.track})!=null)logCue('kill',e.cue,p.track);}
    else if(e.type==='voice'){const w=kill.faceSeen?kill.faceAt:kill.eye,id=sVoice(kill.voice,e.cue,w.x,w.y,w.z,1);if(id!=null&&kill.m)kill.m.voiceId=id;}
    else if(e.type==='heart'){if(killAudio)killAudio.heart(e.a,e.b);}
    else if(e.type==='flat'||e.type==='skip'){if(killAudio){killAudio.heart(0);if(e.type==='flat')killAudio.play('flat',{effects:fxOn});}}
    else if(e.type==='blood'){if(killFX)killFX.blood(e.b,e.c,e.a*(fxOn?1:.6));}
    else if(e.type==='spray'){
      // Lens blood is the overlay's: the world spray bursts off to one side of the view (its mist would fill the
      // screen in front of the lens) and rains onto the floor.
      if(atm){const s=Math.random()<.5?-1:1,h=Math.hypot(kill.view.x,kill.view.z)||1;
        kill.dir.set(kill.eye.x+kill.view.x*.9-s*kill.view.z/h*.6,Math.max(.25,kill.eye.y+kill.view.y*.9-.25),kill.eye.z+kill.view.z*.9+s*kill.view.x/h*.6);
        _atmNd.set(-s*kill.view.z/h,.8,s*kill.view.x/h);atm.blood(kill.dir.x,kill.dir.y,kill.dir.z,{dir:_atmNd,amount:Math.min(3,e.a*1.5*gore)});}
    }else if(e.type==='crack'){if(killFX)killFX.crack(e.a,e.b,e.c);}
    else if(e.type==='dirt'){if(killFX)killFX.dirt(e.b,e.c,e.a);if(atm)atm.debris(kill.eye.x,kill.eye.y+1.4,kill.eye.z,{dir:_atmNd.set(0,-1,0),color:0x3a2a1c,sparks:0});}
  }
}
function updateCaught(dt,force){
  caughtT+=dt;
  const p=killCam.update(kill.hold&&!force?0:dt,kill.faceSeen?kill.face:null),f=p.fx;
  killEvents(p);
  if(killAudio)killAudio.update(dt);
  setLight(spot,(preferences.effects?3.2:2.6)*f.light);setLight(bounce,.55*f.light);
  if(killFX)killFX.update(dt,f);
  if(!(fx&&fx.enabled))killCss(f);
  $('flash').style.opacity=0;danger=1;
  if(!p.done)return;
  if(NET.inGame){killEnd();coopLocalDone('dead');return;}
  ownNote(true);state='dead';hideMonsters();eclipseWorld?.clearEnemies();ossuaryWorld?.clearEnemies();heartWorld?.clearEnemies();cityWorld?.clearEnemies();setLight(spot,0);$('flash').style.opacity=0;gun.visible=false;
  const lasted=Math.round(elapsed*10)/10,m=Math.floor(lasted/60),s=Math.floor(lasted%60),own=runScore();
  $('deadText').textContent=`${caughtBy?.deathLine?caughtBy.deathLine:caughtBy?.heart?`${caughtBy.stats.name} took you under the heart of the cathedral.`:caughtBy?.ossuary?`${caughtBy.stats.name} took you in the white city, under the black sun.`:caughtBy?.eclipse?`${caughtBy.stats.name} dragged you down among the graves.`:p.line} You lasted ${m}:${String(s).padStart(2,'0')} in the dark${floor?`, ${FLOOR().outdoor?'out in':'down to'} ${FLOOR().code} · ${FLOOR().name}`:''}. ${isOssuary()?'The city is quiet again.':FLOOR().outdoor?'The night is quiet again.':'The corridors are quiet again.'}`;
  $('retryDark').textContent=resumable(checkpoint)?`Retry ${FLOOR().code}`:'Retry';
  showScreen('dead');recordRun({mode:'solo',escaped:false,time:elapsed,kills:own.kills,score:own.points},'deadRank');try{document.exitPointerLock();}catch(e){}
}
// The kill pose on the creature's joints (the rest of the live pose stays: legs keep their stance).
function killJoints(pose){
  const k=killCam.pose,J=pose.joints;
  for(let i=0;i<KILL_JOINTS.length;i++){const j=J[KILL_JOINTS[i][0]];if(!j)continue;const a=KILL_JOINTS[i][1];if(k.jointSet[i])j[a]=k.joints[i];else j[a]+=k.joints[i];}
}
// Places the creature so its face lands on the track's face target (or its feet on the floor when grounded), from
// the posed rig itself, so any model (or a stand-in) is framed the same way.
function killPlace(m){
  const g=m.g,u=g.userData,mo=killCam.pose.mon,c=killCam.pose.cam;
  g.rotation.set(mo.pitch,kill.yaw+mo.yaw,mo.roll);g.position.set(0,0,0);g.visible=true;g.updateMatrixWorld(true);
  const off=u.head?u.head.localToWorld(kill.off.copy(kill.local)):kill.off.set(0,u.headHeight||2,0);
  const tx=mo.x+mo.follow*c.x,ty=mo.y+mo.follow*c.y,tf=mo.f+mo.follow*c.f;
  const wx=kill.x+kill.rx*tx+kill.fx*tf,wz=kill.z+kill.rz*tx+kill.fz*tf;
  const py=lerp(kill.y+ty-off.y,kill.y+mo.drop,clamp01(mo.ground));
  g.position.set(wx-off.x,py,wz-off.z);
  kill.face.x=tx;kill.face.f=tf;kill.face.y=py+off.y-kill.y;kill.faceSeen=true;kill.faceAt.set(wx,py+off.y,wz);
}
// The kill camera replaces the rig's view; the gun is knocked out of the hands.
function killView(cam){
  const c=killCam.pose.cam;killEye();
  camera.position.copy(kill.eye);camera.rotation.set(c.pitch,kill.yaw+c.yaw,c.roll);cam.fov=c.fov;
  const g=killCam.pose.fx.gun;
  if(g>0){gun.position.y-=g*.6;gun.position.x+=g*.14;gun.rotation.z+=g*1.5;gun.rotation.x-=g*.9;if(g>=.999)gun.visible=false;}
}
function killPost(u){
  const f=killCam.pose.fx;
  u.danger.value=1;u.damage.value=Math.max(u.damage.value,Math.min(1,f.flash*.8+f.red*.45));u.health.value=1-.9*Math.min(1,f.tunnel);
  u.saturation.value*=1-.85*Math.min(1,f.desat);u.killFlash.value=0;
  if(u.aberration)u.aberration.value=Math.min(1,f.aberr+f.flash*.3);
  if(u.slowmo)u.slowmo.value=Math.min(1,f.blur)*(preferences.motion?1:.3);
}
// Without the post pipeline the kill grades the canvas itself: drained, hardened, blurred, and warped by a scream.
function killCss(f){
  const a=preferences.effects&&preferences.motion?Math.min(1,f.aberr):0,b=Math.min(1,f.blur)*(preferences.motion?1:.3);
  view.style.filter=`saturate(${(1-.8*f.desat).toFixed(3)}) contrast(${(1+.25*f.red).toFixed(3)})${b>.02?` blur(${(b*2.5).toFixed(2)}px)`:''}`;
  view.style.transform=a>.02?`scale(${(1+.05*a).toFixed(3)}) skew(${(a*1.6*Math.sin(t*41)).toFixed(2)}deg,${(a*.9*Math.sin(t*33)).toFixed(2)}deg)`:'';
}
function killEnd(){
  if(!kill.on)return;
  kill.on=false;kill.hold=false;kill.faceSeen=false;killCam.stop();
  for(const o of kill.shadows)o.castShadow=true;kill.shadows.length=0;
  if(killFX)killFX.stop();if(killAudio)killAudio.stop(.35);
  if(!(fx&&fx.enabled))view.style.filter='none';
  view.style.transform='';
}
function killSkip(){if(state==='caught'&&kill.on&&killCam.skip())killEvents(killCam.pose);}
addEventListener('pointerdown',()=>{if(state==='caught')killSkip();});
addEventListener('keydown',e=>{if(state==='caught'&&!e.repeat&&['Space','Enter','Escape'].includes(e.code))killSkip();});
// Enter cuts the eclipse short on a replay (not in co-op, where everyone watches it together).
addEventListener('keydown',e=>{if(e.code==='Enter'&&!e.repeat&&state==='play'&&!NET.inGame&&cinematic())levelWorld().skip?.(100);});
function killSnapshot(){
  const s=killCam.snapshot(),g=caughtBy&&caughtBy.g;
  return {...s,on:kill.on,hold:kill.hold,line:killCam.pose.line,face:kill.faceSeen?{x:kill.face.x,y:kill.face.y,f:kill.face.f}:null,
    eye:kill.on?{x:kill.eye.x,y:kill.eye.y,z:kill.eye.z}:null,
    body:kill.on&&g?{x:g.position.x,y:g.position.y,z:g.position.z,pitch:g.rotation.x,yaw:g.rotation.y,roll:g.rotation.z,visible:g.visible}:null,
    overlay:killFX?killFX.snapshot():null,audio:killAudio?killAudio.snapshot():null};
}
/* ---------- grain ---------- */
const gc=$('grain').getContext('2d'),gimg=gc.createImageData(256,144);
// (it is blended over the whole picture even while nothing is drawn on it, some 3 to 5 % of a frame on low: on only while drawn)
const grainOn=on=>{const d=on?'':'none',s=$('grain').style;if(s.display!==d)s.display=d;};grainOn(false);
function drawGrain(){grainOn(true);const d=gimg.data;for(let i=0;i<d.length;i+=4){const v=Math.random()*255;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;}gc.putImageData(gimg,0,0);}

/* ---------- Blood Moon (bloodmoon.js) ---------- */
// Every few minutes on every level the moon turns red: an omen (a far bell, the dark starting to blush), a rise, about a
// minute at its peak (thick red fog, crimson light, a red moon, faster creatures that hear further), then it wanes.
// The schedule comes from the level's seed and a clock that runs while the level is played; in co-op the host's clock
// is sent every two seconds ('bm') and the guests ease onto it. Test links: ?bloodmoon=now (the first one starts in two
// seconds), ?bloodmoon=peak (start at its peak), ?bloodmoon=off.
const BM=window.HollowBloodMoon||null;
const BM_MODE=(()=>{const v=new URLSearchParams(location.search).get('bloodmoon');return v==='0'||v==='off'?'off':v==='now'||v==='peak'?v:'';})();
const bloodMoon={on:!!BM&&BM_MODE!=='off',seed:NaN,clock:0,drift:0,ph:{phase:'calm',k:0,omen:0,index:0,left:Infinity},k:0,omen:0,last:'calm',lastIndex:-1,audio:null,sentAt:0,veil:null,events:0};
let bloodPace=1,bloodHear=1;
const BM_C=BM?{fog:untone(BM.LOOK.fog),hemi:lin(BM.LOOK.hemi),moon:lin(BM.LOOK.moonLight),top:untone(BM.LOOK.skyTop),hor:untone(BM.LOOK.skyHor),
  disc:new THREE.Color(...BM.LOOK.disc),shadow:new THREE.Vector3(...BM.LOOK.shadow),high:new THREE.Vector3(...BM.LOOK.high)}:null;
const bmGrade={};
function bloodMoonSeed(){return ((worldSeed|0)*31+floor*977)|0;}
function bloodMoonTo(phase,index=0){
  if(!BM)return null;const b=bloodMoon;b.seed=bloodMoonSeed();b.clock=BM.clockAt(b.seed,index,phase)+.01;b.drift=0;return b.clock;
}
function bloodMoonStep(dt){
  const b=bloodMoon;
  if(!b.on){bloodPace=bloodHear=1;if(b.k||b.omen){b.k=b.omen=0;if(b.audio)b.audio.stop();if(b.veil)b.veil.style.opacity='0';document.body.classList.remove('blood-moon');}return;}
  const seed=bloodMoonSeed();
  if(seed!==b.seed){b.seed=seed;b.drift=0;b.clock=BM_MODE==='now'?BM.clockAt(seed,0,'omen')-2:BM_MODE==='peak'?BM.clockAt(seed,0,'peak'):0;b.last='calm';b.lastIndex=-1;if(b.audio)b.audio.stop();}
  // The moon's clock runs while the level is played (a co-op pause does not stop the round, so it does not stop it).
  const run=state==='play'||state==='caught'||state==='spect'||NET.inGame&&state==='pause'&&prevState!=='menu';
  if(run){
    b.clock+=dt;
    if(b.drift){const step=Math.abs(b.drift)>20?b.drift:b.drift*Math.min(1,dt*1.5);b.clock+=step;b.drift-=step;if(Math.abs(b.drift)<.01)b.drift=0;}
  }
  const ph=BM.phase(b.seed,b.clock,b.ph),live=run||state==='pause';
  b.k=live?ph.k:0;b.omen=live?ph.omen:0;
  bloodPace=BM.pace(b.k);bloodHear=BM.hearing(b.k);
  if(run&&(ph.phase!==b.last||ph.index!==b.lastIndex))bloodMoonTurn(ph,b.last);
  if(run){b.last=ph.phase;b.lastIndex=ph.index;}
  // Sound: on the game's own context once it exists (the first tap or key makes it).
  if(!b.audio&&AC&&master)b.audio=BM.create({ac:AC,out:master,noise:noiseBuf});
  if(b.audio){if(run)b.audio.update(dt,ph);else if(b.last!=='calm'||state==='menu')b.audio.stop();}
  // Without the film pipeline (it grades the red itself) a CSS veil carries the colour.
  const post=!!(fx&&fx.enabled);
  if(!b.veil&&b.k>0){const v=document.createElement('div');v.id='bloodMoonVeil';v.setAttribute('aria-hidden','true');$('floorTint').after(v);b.veil=v;}
  if(b.veil){const o=(post?0:.75*b.k).toFixed(3);if(b.veil.style.opacity!==o)b.veil.style.opacity=o;}
  document.body.classList.toggle('blood-moon',b.k>.5);
  bloodMoonNet();
}
// A new phase: the few words on screen, and a jolt when the moon comes full.
function bloodMoonTurn(ph,from){
  if(state!=='play'&&state!=='spect')return;
  if(ph.phase==='omen'||ph.phase==='peak'&&from!=='peak')scoreSwell(ph.phase==='omen'?'omen':'bloodmoon');
  if(ph.phase==='omen')hud.banner('THE MOON TURNS',{tone:'info',kicker:'Something is coming',duration:2.6});
  else if(ph.phase==='peak'&&from!=='peak'){bloodMoon.events++;hud.banner('BLOOD MOON',{tone:'danger',kicker:'They are faster',duration:2.6});if(preferences.motion)camFX.addTrauma(.3);}
  else if(ph.phase==='calm'&&from==='wane')hud.banner('THE MOON SETS',{tone:'info',duration:2});
}
function bloodMoonNet(){
  if(!NET.g||!NET.inGame||NET.over||NET.role!=='host')return;
  const now=performance.now();if(now-bloodMoon.sentAt<2000)return;bloodMoon.sentAt=now;
  NET.g.emit('bm',[NET.gen,bloodMoon.seed,Math.round(bloodMoon.clock*100),Math.round(now)]);
}
function onBloodMoon(d,peer){
  const r=REMOTES.get(peer);
  if(!BM||!Array.isArray(d)||d[0]!==NET.gen||!NET.inGame||NET.role!=='guest'||!r||r.role!=='host')return;
  const seed=Number(d[1]),clock=Number(d[2])/100,ts=Number(d[3]);
  if(!Number.isFinite(clock)||!Number.isFinite(ts)||ts<=(r.bmTs||0)||seed!==bloodMoon.seed)return;r.bmTs=ts;
  // A one-way trip has passed since the host read its clock (a few tens of milliseconds; nobody can see the difference).
  const want=clock+.05-bloodMoon.clock;if(Math.abs(want)>.15)bloodMoon.drift=want;
}
// The look: layered over whatever the level (and the weather) made of the sky, fog and light this frame.
if(BM)ENV_MODS.push({
  apply(look){
    const b=bloodMoon;if(b.k<.001&&b.omen<.001)return;
    const G=BM.grade(b.k,b.omen,bmGrade);
    if(look.fog){look.fog.color.lerp(BM_C.fog,G.fogMix);if('density' in look.fog)look.fog.density*=G.fogDensity;}
    look.hemi.color.lerp(BM_C.hemi,G.hemiMix);look.hemi.groundColor.lerp(BM_C.fog,G.hemiMix*.5);look.setLight(look.hemi,look.hemi.userData.level*G.hemiLevel);
    look.moon.color.lerp(BM_C.moon,G.moonMix);look.setLight(look.moon,look.moon.userData.level*G.moonLevel);
    look.sky.top.value.lerp(BM_C.top,G.skyMix);look.sky.hor.value.lerp(BM_C.hor,G.skyMix);look.sky.moon.value.lerp(BM_C.disc,G.discMix);
    look.exposure*=G.exposure;
  },
  post(u,t){
    const b=bloodMoon;if(b.k<.001)return;const G=bmGrade;
    u.saturation.value*=G.saturation;u.vignette.value+=G.vignette;
    if(t){t.contrast.value+=G.contrast;t.shadowTint.value.lerp(BM_C.shadow,G.tint);t.highlightTint.value.lerp(BM_C.high,G.tint);}
  }
});
function bloodMoonSnapshot(){const b=bloodMoon;return {on:b.on,phase:b.ph.phase,index:b.ph.index,k:b.k,omen:b.omen,clock:b.clock,left:b.ph.left,pace:bloodPace,hearing:bloodHear,events:b.events,seed:b.seed,audio:b.audio?b.audio.snapshot():null};}

/* ---------- loop ---------- */
const timer=new THREE.Timer();let frame=0,hudT=0,baseFov=72;
// Pipeline warm-up while the menu idles: compile the play-state lighting, monsters and weapons ahead of time so
// pressing Play does not stall on shader/pipeline builds. The menu frame is not redrawn while the hell state is staged.
let warming=false,warmed=false,prebuiltSeed=0;const warmCam=new THREE.PerspectiveCamera(100,1.6,.04,120);warmCam.rotation.order='YXZ';
async function warmPlayPipelines(){
  if(warming||warmed||state!=='menu'||typeof renderer.compileAsync!=='function')return;
  warming=warmed=true;
  const views=[[PED.x-.85,PED.z]],yaws=[0,Math.PI*2/3,-Math.PI*2/3];
  try{
    // Build the next dark run's first level now, unless one is already waiting (Play then skips the build), and
    // compile it in its play lighting. Play always starts there, whichever floor the last run ended on.
    HollowVisuals.settleSurfaces();
    floor=START_FLOOR;if(!prebuiltSeed){const seed=1+Math.floor(Math.random()*2e9);buildMazeSeeded(seed);prebuiltSeed=seed;}
    // Let the title breathe between the build and the rest: a Play click made meanwhile enters this ward at once.
    await new Promise(resolve=>setTimeout(resolve,0));
    if(state!=='menu')return;
    setHell();weaponModels.forEach(g=>g.visible=true);
    // Fill the navigator's per-radius clearance caches, which the first monster paths would otherwise build mid-play.
    if(mazeNavigator)for(const kind in RULES.MONSTERS)if(!RULES.MONSTERS[kind].boss)for(const [cx,cz] of [[W-2,W-2],[W-2,3],[3,W-2],[N,N]])if(openCell(cx,cz))mazeNavigator.path(PED.x+1,PED.z,cx*S+S/2,cz*S+S/2,RULES.MONSTERS[kind].radius);
    monsters.forEach((m,i)=>{m.g.visible=true;m.g.position.set(views[0][0]+3+(i%4)*.9,0,views[0][1]-1.5+Math.floor(i/4)*1.2);m.g.updateMatrixWorld(true);});
    avatar.visible=true;avatar.userData.weapons.forEach(g=>g.visible=true);avatar.position.set(views[0][0]+2,0,views[0][1]+1.5);avatar.updateMatrixWorld(true);
    dynamicWorld.updateMatrixWorld(true);
    warmCam.aspect=camera.aspect;warmCam.updateProjectionMatrix();gore.prewarm(true);laserFX.prewarm(true);if(weather)weather.prewarm(true);
    for(const [x,z] of views)for(const yaw of yaws){
      if(state!=='menu'||graphicsDown)break;
      warmCam.position.set(x,EYE,z);warmCam.rotation.set(-.15,yaw,0);warmCam.updateMatrixWorld(true);
      // The atmosphere's prewarm stand-ins are staged in front of the warm camera so its pipelines compile too.
      if(atm){atm.prewarm();_atmIn.cameraPosition=warmCam.position;warmCam.getWorldDirection(_atmDir);_atmIn.torchOn=true;atm.update(0,_atmIn);_atmIn.cameraPosition=camera.position;}
      await compileForRender(scene,warmCam,null,false);
    }
    if(state==='menu'&&!graphicsDown)await compileForRender(fpScene,camera,null,true);
  }catch(e){console.warn('[The Hollow] pipeline warm-up skipped:',e);}
  finally{
    warming=false;renderRequested=true;gore.prewarm(false);laserFX.prewarm(false);if(weather)weather.prewarm(false);
    if(state==='menu'){monsters.forEach(m=>m.g.visible=false);weaponModels.forEach(g=>g.visible=false);}
    if(!NET.inGame){avatar.visible=false;avatar.userData.weapons.forEach((g,i)=>g.visible=i===RIGS[0].weapon);}
  }
}
// On arriving at the Eclipse, Blood Eclipse, Heart or City (once its models are in): one background compile of
// everything the level may draw, under its own lights and exact postfx render target, without stalling frames while
// models download.
let levelWarmToken=0,levelWarmUntil=0,warmEnd=null;   // (warmEnd: puts away what the pass has set out, even if the pass itself never ends)
// The Eclipse opens behind a curtain (#curtain, styles.css) until its world is there and two frames of everything it may
// draw are done, so that no shape, shader or picture arrives late, in the middle of a fight.
let curtain=false,curtainDown=false,curtainFrames=0,curtainDone=null,curtainBusy=false;
function stepCurtain(){
  const down=curtain&&(state==='play'||state==='pause');
  if(down!==curtainDown){curtainDown=down;$('curtain')?.classList.toggle('down',down);}
  if(down)grace=Math.max(grace,1);
}
// Behind it only the pictures asked for here are drawn, each once the graphics chip is done with the one before: drawn
// all the time while the world loads, they pile up on a slow chip, which then shows nothing for minutes.
const behindCurtain=n=>new Promise(resolve=>{const done=()=>{clearTimeout(over);resolve();},over=setTimeout(()=>{if(curtainDone===done)curtainDone=null;resolve();},20000);curtainFrames=n;curtainDone=done;});
function curtainDrawn(){
  const queue=renderer.backend?.device?.queue;curtainFrames--;
  if(queue?.onSubmittedWorkDone){curtainBusy=true;Promise.resolve().then(()=>queue.onSubmittedWorkDone()).catch(()=>{}).then(()=>{curtainBusy=false;});}   // (asked once this picture is sent, right after this frame)
}
// Pictures reach the GPU when they are first drawn: hand them over now, a few milliseconds at a time.
async function uploadPictures(token){
  if(typeof renderer.initTexture!=='function')return;
  const seen=new Set();
  for(const root of [scene,fpScene])root.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])for(const k in m){const t=m[k];if(t&&t.isTexture&&!t.isRenderTargetTexture&&t.image)seen.add(t);}});
  let from=performance.now();
  for(const t of seen){
    try{renderer.initTexture(t);}catch(e){}
    if(performance.now()-from>8){await new Promise(resolve=>setTimeout(resolve,0));if(token!==levelWarmToken||graphicsDown)return;from=performance.now();}
  }
}
async function warmLevel(){
  const token=++levelWarmToken,world=levelWorld();
  if(!world||typeof renderer.compileAsync!=='function'||graphicsDown){levelWarmUntil=0;return;}
  try{
    // The cars and helicopters of an open world are dressed in their models before the pass, so it compiles those too.
    await Promise.all([typeof world.load==='function'?world.load():null,drives()&&vehicles.load?vehicles.load():null]);
    if(token!==levelWarmToken||world!==levelWorld())return;
    // The store, and one of each car and helicopter it can set down: nothing is left to be made when somebody buys in a fight.
    if(STORE){shopMake();if(drives())while(vehicles.stock());}
    const undo=typeof world.prewarm==='function'?world.prewarm():null,loot=openLevel()?showLoot():null;
    if(weather)weather.prewarm(true);
    const covered=curtainDown,effects=on=>{gore.prewarm(on);laserFX.prewarm(on);gunFx?.prewarm?.(on);if(on&&atm)atm.prewarm();};if(covered)effects(true);
    let out=true;const end=warmEnd=()=>{if(!out)return;out=false;if(undo)undo();if(loot)loot();if(weather)weather.prewarm(false);if(covered)effects(false);renderRequested=true;};
    try{scene.updateMatrixWorld(true);levelWarmUntil=Math.max(levelWarmUntil,performance.now()+600);if(fx&&typeof fx.compile==='function')await fx.compile();else await renderer.compileAsync(scene,camera);
      await uploadPictures(token);levelWarmUntil=0;if(token===levelWarmToken&&curtainDown){if(atm)atm.prewarm();await behindCurtain(3);}}
    finally{end();}
  }catch(e){console.warn('[The Hollow] level warm-up skipped:',e);}
  finally{if(token===levelWarmToken){levelWarmUntil=0;curtain=false;}}
}
function updateAtmosphere(dt){
  updateWeather(dt);
  if(realism)realism.update(state==='pause'?0:dt);
  if(!atm)return;
  for(const l of practicalLights){const c=l.userData.cone;if(c)c.setIntensity(l.visible?l.intensity/(1.75*l.userData.scale):0);}
  const ch=typeof chaos!=='undefined'?chaos:null;
  if(ch&&typeof ch.beacon==='function')for(let i=0;i<atmBeacons.length;i++){const s=ch.beacon(i),b=atmBeacons[i];b.setActive(s.on);b.setAngle(s.angle);b.setIntensity(s.intensity);}
  atmBeam.setIntensity(qualityLevel==='low'?0:spot.userData.level/4);
  camera.getWorldDirection(_atmDir);_atmIn.torchOn=spot.userData.level>0;_atmIn.danger=danger;
  atm.update(state==='pause'?0:dt,_atmIn);
}
// The post pipeline draws vignette/grain/danger/damage itself: the CSS layers it replaces are zeroed while it runs
// (#healthVignette stays the CSS injury frame).
function hideCssPostOverlays(){
  for(const id of ['grain','vignette','danger','flash']){const s=$(id).style;if(s.opacity!=='0')s.opacity=0;}
  if(view.style.filter!=='none')view.style.filter='none';
}
function updatePostFX(dt){
  if(!fx)return;
  const u=fx.uniforms,hell=state!=='menu';
  fxKill=Math.max(0,fxKill-dt/.35);fxFlash=Math.max(0,fxFlash-dt*6);
  u.danger.value=state==='play'||state==='caught'?Math.min(1,danger+(state==='caught'?.3:0)):0;
  u.damage.value=state==='play'||state==='caught'?Math.min(1,damageT/1.05*hurtPulse):0;
  u.health.value=1;
  // The art direction (looks.js): each level's film look, the Eclipse and Blood Eclipse sliding into their deep looks
  // as the moon covers the sun. Blood Moon and weather bend it after this (ENV_MODS post).
  const L=filmLook(),t=fx.tuning;
  u.grain.value=L.grain;u.vignette.value=L.vignette;u.saturation.value=L.saturation;
  if(t){
    t.contrast.value=L.contrast;t.bloomStrength.value=L.bloom;t.bloomThreshold.value=L.threshold;t.chromatic.value=L.chromatic;
    t.shadowTint.value.fromArray(L.shadow);t.highlightTint.value.fromArray(L.high);
    if(t.lift){t.lift.value.fromArray(L.lift);t.gamma.value.fromArray(L.gamma);t.gain.value.fromArray(L.gain);
      t.balance.value=L.balance;t.keepReds.value=L.keepReds;t.toe.value=L.toe;}
    // Motion blur only while the survivor is in control of the camera (no smear on the menu or a kill cam).
    if(t.motionBlur)t.motionBlur.value=state==='play'?1:0;
  }
  // Aiming down the sights narrows the focus (high tier: the edges soften).
  if(u.aim)u.aim.value+=((state==='play'&&aiming?1:0)-u.aim.value)*Math.min(1,dt*9);
  u.killFlash.value=fxKill;u.flash.value=fxFlash;
  if(kill.on)killPost(u);
}
// The level's film look this frame (looks.js), or the house look when the module is missing.
const LOOKS=window.HollowLooks||null,lookNow=LOOKS?LOOKS.blank():null;
function lookId(){
  if(state==='menu')return 'menu';
  if(isEclipse())return 'eclipse';if(isOssuary())return 'bloodeclipse';if(isHeart())return 'heart';if(isCity())return 'city';
  const id=FLOOR().id;return id==='b1'?(window.HollowManor?'manor':'hell'):id;
}
function lookDepth(id){
  const o=openLevel();if(o)return o.darkness||0;
  return 0;
}
function filmLook(){
  if(!LOOKS)return {grain:.35,vignette:.5,saturation:1,contrast:.22,bloom:.55,threshold:1,chromatic:.0025,shadow:[.92,.98,1.08],high:[1.08,1,.86],fog:[1,1,1]};
  if(lookAt===frame&&lookAt>=0)return lookNow;lookAt=frame;
  const id=lookId();return LOOKS.resolve(id,lookDepth(id),lookNow);
}
let lookAt=-1;
function updateHealthVignette(){
  const active=state==='play'||state==='caught'||state==='pause'&&prevState==='play';
  const injury=active?RULES.injuryLevel(P.health):0;
  $('healthVignette').style.opacity=(injury*.98).toFixed(3);
  $('healthVignette').style.setProperty('--injury-clear',(65-injury*33).toFixed(1)+'%');
}
// HUD writes go through put(): a value reaches the DOM only when it differs from what is there (text, hidden and
// title compare with the live node, as the level HUDs write some of the same nodes; styles keep the last value
// written), so the 12 Hz HUD tick causes no mutations or style recalculation while nothing changes.
// vital(): bars that are full / quiet step aside (fade out and fold away).
function put(el,prop,value){if(!el)return;
  if(prop==='text'){if(el.textContent!==value)el.textContent=value;return;}
  if(prop==='hidden'||prop==='title'){if(el[prop]!==value)el[prop]=value;return;}
  const k='_hud_'+prop;if(el[k]===value)return;el[k]=value;el.style.setProperty(prop,value);}
function vital(el,idle){if(el&&el._hudIdle!==idle){el._hudIdle=idle;el.classList.toggle('idle',idle);}}
function updateHUD(){
  const active=state==='play',w=weaponDefs[weaponIndex],touch=controls?controls.touch:IS_TOUCH;
  put($('hud'),'hidden',!active);put($('ammo'),'hidden',!(active||state==='spect'));put($('cross'),'hidden',!active);
  put($('hud').querySelector('.vitals-panel'),'hidden',!active);
    const room=active&&specialRooms.find(r=>RULES.insideRoom(r,P.pos.x,P.pos.z));
    const T=TEXT();
    if(!(active&&(isEclipse()||isOssuary()||isHeart()||isCity())))put($('locationText'),'text',String(active?(room?room.name:T.areas[P.pos.z<36?0:P.pos.z<72?1:2]):''));
    put($('horrorCaption'),'text',String(active?captionText:''));
    put($('escapeStatus'),'text',String(active&&exitPowered&&!exitOpen&&!bossHolds()?Math.ceil(exitRelease)+'s':''));
    document.body.classList.toggle('reading-record',active&&captionT>0&&captionText[0]!=='[');
  if(controls)controls.update({active,state,torchOn,canInteract:!!interaction,decoys,lasers,mapExpanded,store:STORE?shopOpen():null,melee:!!AR,grenade:ORD?{label:`${ORD.GRENADES[grenadeKind].short} ${grenades[grenadeKind]||0}`,count:grenadeCount()}:null,seat:ride?`Seat ${ride.seat+1}/${VEH.seatCount(ride.kind)}`:null,gun:w.name});
  if(!active)return;
  aboveGroundHUD();
  if(isEclipse())eclipseHUD();
  else if(isOssuary())ossuaryHUD();
  else if(isHeart())heartHUD();
  else if(isCity())cityHUD();
  put($('armorRow'),'hidden',!(P.armor>0));if(P.armor>0){$('armorBar').style.width=P.armor+'%';put($('armorText'),'text',String(Math.ceil(P.armor)));}
  put($('batBar'),'width',(battery*100).toFixed(1)+'%');put($('batBar'),'background',battery<.2?'var(--hp-bad)':'');
  put($('stamBar'),'width',(P.stamina*100).toFixed(1)+'%');put($('stamBar'),'background',P.exhausted?'var(--hp-bad)':'');
  // Contextual vitals: stamina while it is being spent or refilled, the torch once it runs low, the car's health while in one.
  vital($('stamRow'),P.stamina>.985&&!P.exhausted);vital($('batRow'),!TORCH||battery>.35);
  const healed=simulationTime-healedAt<3.5;vital($('healthRow'),P.health>=100&&P.armor<=0&&!healed);
  if($('healthRow')._healed!==healed){$('healthRow')._healed=healed;$('healthRow').classList.toggle('healed',healed);}
  // Health reads green, then amber under 60, red under 35: the bar, the number and the heart all take the colour.
  {const hp=P.health<35?'var(--hp-bad)':P.health<60?'var(--hp-warn)':'var(--hp-good)';put($('healthBar'),'width',P.health+'%');put($('healthBar'),'background',hp);put($('healthText'),'text',Math.ceil(P.health)+'%');put($('healthText'),'color',hp);const heart=$('healthText').closest('.vital');if(heart.dataset.tone!==hp){heart.dataset.tone=hp;heart.style.color=hp;}}
  if(!ownWorld())put($('objectiveText'),'text',String(exitOpen?'RUN':bossHolds()||exitPowered?'':`${fuses} / 3`));
  if(!ownWorld()){const pips=$('objectivePips').children;for(let i=0;i<pips.length;i++)pips[i].classList.toggle('on',i<fuses);put($('objectivePips'),'hidden',!!(exitOpen||bossHolds()));if($('legendObj').textContent!==T.one)put($('legendObj'),'text',String(T.one));}
  put($('floorText'),'text',String(FLOOR().code));
  put($('fpsText'),'text',Math.round(1000/frameAverage)+' FPS');
  put($('laserTxt'),'text',String((touch?'':'G ')+`×${lasers}`));$('laserTxt').classList.toggle('empty',!lasers);
  {const el=$('grenadeTxt');if(el&&ORD){put(el,'text',(touch?'':'X ')+`${ORD.GRENADES[grenadeKind].short} ×${grenades[grenadeKind]||0}`);el.classList.toggle('empty',!grenadeCount());}}
  {const v=ride&&vehicles?vehicles.get(ride.id):null,row=$('carRow');vital(row,!v);
    if(v){const K=VEH.KINDS[v.kind],hull=Math.max(0,Math.ceil(v.hp/K.hp*100)),tone=hull<35?'var(--hp-bad)':hull<60?'var(--hp-warn)':'';
      put($('carName'),'text',K.type==='heli'?'Heli':'Car');put($('carText'),'text',hull+'%');put($('carBar'),'width',hull+'%');put(row,'color',tone);}}
  {const el=$('rideTxt'),v=ride&&vehicles?vehicles.get(ride.id):null;if(el){put(el,'hidden',!v);if(v){const K=VEH.KINDS[v.kind];
    const crew=seatsTaken(v).size+1;
    // One compact gauge: speed large, then crew, fuel (and height, gun heat, rockets where the vehicle has them).
    if(!el.firstElementChild)el.innerHTML='<b class="ride-speed"></b><small>km/h</small><span class="ride-stats"></span>';
    put(el.children[0],'text',String(Math.round(Math.abs(v.speed)*3.6)));
    put(el.children[2],'text',`${K.name} ${crew}/${K.seats.length}${K.type==='heli'?` · ${Math.round(v.y)} m`:''} · fuel ${Math.round(v.fuel/K.fuel*100)}${K.gun?` · gun ${gunshipHeat>=1?'hot':Math.round((1-gunshipHeat)*100)}`:''}${K.rockets?` · rkt ${v.rockets}`:''}`);
    el.classList.toggle('low',v.fuel<K.fuel*VEH.PUMP.low);}}}
  syncPicker();gunReadout();
  $('ammoLbl').classList.toggle('busy',reloadT>0);
  put($('ammoLbl'),'text',String(reloadT>0?`${reloadT.toFixed(1)}s`:''));
  $('reticleHit').style.opacity=hitMarkerT>0?1:0;$('cross').classList.toggle('aiming',aiming);$('cross').classList.toggle('sighted',rigOn&&!!gunRig&&gunRig.sighted);
  // Prompts are the key alone; a revive in progress is its percent; a gate still missing pieces shows its count.
  let prompt='';const key=touch?'USE':'E';
  if(interaction){
    const t=interaction.type,it=interaction.item;
    if(t==='revive')prompt=NET.rvPeer===it.peer?Math.min(99,Math.floor(NET.rvT/reviveTime(it)*100))+'%':it.dn?`HOLD ${key} · TAP CARRY`:key;
    else if(t==='carry')prompt=it?`${key} · LOAD ${VEH.KINDS[it.kind].name.toUpperCase()}`:`${key} · PUT DOWN`;
    else if(t==='door')prompt=it.locked&&!it.open&&!RULES.insideRoom(it.room,P.pos.x,P.pos.z)?'':key;
    else if(t==='bonegate')prompt=ossuaryWorld.canStart(P.pos)?key:`${ossuaryWorld.status().relics} / 3`;
    else if(t==='relic'&&ossuaryWorld.status().engaged[it])prompt=Math.floor(ossuaryWorld.status().turning[it]*100)+'%';
    else if(t==='record')prompt=captionT>6?'':key;
    else if(t==='exit')prompt=fuses===3?key:`${fuses} / 3`;
    else if(t==='vehicle'){const K=VEH.KINDS[it.kind],held=seatsTaken(it),free=K.seats.length-held.size;prompt=`${key} · ${K.name.toUpperCase()}${free<=0?' · FULL':held.has(0)?` · ${free} SEAT${free===1?'':'S'} FREE`:''}`;}
    else if(t==='leave')prompt=`${key} · OUT`;
    else if(t==='cityuse')prompt=`${key} · ${cityWorld.label(it)}`;
    else if(t==='back'&&isCity())prompt=`${key} · WALK BACK`;
    else prompt=key;
  }
  put($('interactionPrompt'),'text',String(prompt));
  put($('controlsHint'),'text',String(''));
}
/* ---------- The Follower (nemesis.js) ---------- */
// One creature that comes down with the survivors from level to level and learns their habits: where they hide, the
// ways they take, whether they lean on the torch, the gun or their legs. nemesis.js decides; here it gets a body (a
// tall, pale stalker), senses (sight lines, the torch beam), legs (the level's own paths and walls), a voice and a
// place in co-op (the host runs it; partners draw it from its frames and each decides whether a strike reached them).
// Its memory is kept on the device between levels and runs. ?follower=0 leaves it out.
const NEM_ON=!!window.HollowNemesis&&new URLSearchParams(location.search).get('follower')!=='0';
const NEMESIS=window.HollowNemesis,LS_NEMESIS='hollow.follower.v1';
let nem=null,nemMemory=null,nemBrain=null,nemSaveT=0,nemSentAt=0,nemStrikeSeen=0,nemNet=null,nemAdaptSeen=0,nemWorld=null,nemLastPhase='',nemHeadsSeen=0,nemHeadD=0,nemKiller=null,nemHinted=false;
const NEM_DAMAGE_SCALE=7; // a gun's per-round damage (creature units) to the Follower's health
// How many times it was shot in the head on this run, kept through a retry, Continue and a reload (solo; in co-op the
// host's frames carry it). A new run starts from none.
const LS_NEM_HEADS='hollow.follower.heads';
function nemesisHeadsSave(){if(NET.inGame)return;try{localStorage.setItem(LS_NEM_HEADS,String(nemBrain?nemBrain.state.heads:0));}catch(e){}}
function nemesisResume(){let n=0;if(!NET.inGame)try{n=Number(localStorage.getItem(LS_NEM_HEADS))||0;}catch(e){n=0;}nemBrain?.setHeads(n);}
function nemesisNewRun(){nemBrain?.setHeads(0);nemesisHeadsSave();}
function nemesisBody(){
  if(nem)return nem;
  const kind='stalker',base=RULES.MONSTERS[kind],T=NEMESIS.TUNE,g=makeMonster(kind),u=g.userData;
  // Taller and thinner than its kin, and bone-pale: it should read at a glance as the one that is not like the others.
  const ash=new THREE.Color(0xb9b3a8);
  g.traverse(o=>{if(!o.isMesh||!o.material||o.material===u.eyeMat)return;
    const one=mat=>{if(!mat||mat===u.eyeMat)return mat;const c=mat.clone();if(c.color)c.color.lerp(ash,.5);if('roughness' in c)c.roughness=Math.min(1,(c.roughness||.8)+.1);return c;};
    o.material=Array.isArray(o.material)?o.material.map(one):one(o.material);});
  g.scale.set(.92,1.22,.92);u.eyeColor=0xcfe2ff;u.eyeMat?.color.setHex(u.eyeColor);
  g.visible=false;scene.add(g);
  const stats=Object.freeze({...base,name:'The Follower',damage:T.damage,radius:.42,height:base.height*1.22,head:base.head*1.22,chase:T.prowl,walk:T.creep});
  nem={g,kind,stats,nemesis:true,deathLine:'The Follower found you. It always does.',pos:new THREE.Vector3(),yaw:0,state:'stalk',path:[],repath:0,goalX:0,goalZ:0,
    anim:HollowMonsterAnim.create(kind,{seed:77}),animYaw:0,motor:CAI.createMotor(kind,stats),voiceT:3,
    dead:false,dormant:false,hang:0,stagger:0,lungeT:0,lungeBoost:0,watched:false,listenT:0,spawned:true,
    stutAcc:0,stutHold:0,stutHeld:false,stutPos:new THREE.Vector3(),stutQ:new THREE.Quaternion(),glint:undefined,moveYaw:0,speedNow:0};
  faceFor(nem,77);
  // Its body out of the bestiary (creatures.js), taller than any survivor, in a dead man's coat, always grinning.
  // The figure above stands in until it comes, and stays if it never does.
  if(window.HollowCreatures){const CR=HollowCreatures.create(THREE);CR.load('follower',qualityLevel==='low'?'low':'high').then(rig=>{if(nem&&!nem.skin){nem.rig=rig;nem.headAt=CR.headAt;nem.skin=CR.wear(nem,rig,{size:2.6,look:{tint:[.8,.79,.78]},key:'follower',glint:GLINT_AT.stalker});}}).catch(e=>console.warn('[The Hollow] the Follower keeps its old body:',e));}
  return nem;
}
function nemesisInit(){
  if(!NEM_ON||nemBrain)return;
  let saved=null;try{saved=JSON.parse(localStorage.getItem(LS_NEMESIS)||'null');}catch(e){saved=null;}
  nemMemory=NEMESIS.createMemory(saved);nemBrain=NEMESIS.createBrain(nemMemory,{rnd:Math.random});nemesisResume();
  nemesisBody();nemBrain.state.pos=nem.pos;nemAdaptSeen=nemesisMask();
  nemWorld={targets:[],seen:nemSeen,lit:nemLit,place:nemPlace,move:nemMove,rnd:Math.random};
}
function nemesisSave(){if(!nemMemory||NET.inGame&&NET.role==='guest')return;try{localStorage.setItem(LS_NEMESIS,JSON.stringify(nemMemory.save()));}catch(e){}}
const nemesisMask=()=>nemMemory?NEMESIS.TACTICS.reduce((m,k,i)=>m|(nemMemory.has(NEMESIS.ADAPT[k].id)?1<<i:0),0):0;
// A new level: it follows on a while after (longer on the run's first level, so the level can be learned first).
function nemesisEnter(arrive){
  if(!NEM_ON)return;nemesisInit();
  nemBrain.enterLevel(FLOOR().id,floor===ROUTE[0]&&arrive==='start');
  nem.g.visible=false;nem.path=[];nem.motor.reset();nemStrikeSeen=nemBrain.state.strikeN;nemNet=null;nemLastPhase='';nemesisSave();
  nemHeadsSeen=nemBrain.state.heads;nemesisLies(nemBrain.state.phase==='dead');
}
// The survivors as it senses them, with their ids: the local one is 'local', partners go by peer id.
function nemTargets(){
  const out=[];
  if(localInDanger())out.push({id:'local',x:P.pos.x,z:P.pos.z,yaw:P.yaw,torch:TORCH?torchOn&&torchGlitch<=0&&battery>.01:aiming&&!reloadT&&blackoutK<.5,running:P.running,crouching:P.crouching,hidden:P.hidden,vx:P.vel.x,vz:P.vel.z});
  if(NET.inGame&&NET.role==='host')for(const R of REMOTES.values())if(liveRemote(R))out.push({id:R.peer,x:R.raw.x,z:R.raw.z,yaw:R.raw.yaw,torch:!!R.raw.torch,running:!!R.raw.run,crouching:!!R.raw.crouch,hidden:!!R.raw.hidden,vx:R.vx||0,vz:R.vz||0});
  return out;
}
const _nemWay={x:0,z:0,far:0};
const nemSightRange=t=>openLevel()?openLevel().sight||44:t.torch?26:outdoorNow?22:15;
// Sight and the beam are line-of-sight marches: each is worked out at most ten times a second for where it stands.
const nemSense={seen:{t:-1,x:0,z:0,v:false},lit:{t:-1,x:0,z:0,v:false}};
function nemCached(c,x,z,fn){if(simulationTime-c.t<.1&&simulationTime>=c.t&&Math.abs(c.x-x)+Math.abs(c.z-z)<.3)return c.v;c.t=simulationTime;c.x=x;c.z=z;return c.v=fn(x,z);}
function nemSeen(x,z){return nemCached(nemSense.seen,x,z,nemSeenNow);}
function nemLit(x,z){return nemCached(nemSense.lit,x,z,nemLitNow);}
function nemSeenNow(x,z){for(const t of nemWorld.targets){if(t.hidden)continue;const d=Math.hypot(x-t.x,z-t.z);if(d>nemSightRange(t))continue;if(CAI.outOfView(t.x,t.z,t.yaw,x,z))continue;if(los(t.x,t.z,x,z))return true;}return false;}
// A torch beam full on it, close enough to hurt its eyes.
function nemLitNow(x,z){for(const t of nemWorld.targets){if(!t.torch||t.hidden)continue;const dx=x-t.x,dz=z-t.z,d=Math.hypot(dx,dz);if(d>NEMESIS.TUNE.litRange||d<.3)continue;
  if((-Math.sin(t.yaw)*dx-Math.cos(t.yaw)*dz)/d<Math.cos(.3))continue;if(los(t.x,t.z,x,z))return true;}return false;}
// Somewhere a body could stand: on the level, off the walls, out of any refuge.
function nemClear(x,z){
  const p={x,z,y:0};resolve(p,.45);if(Math.hypot(p.x-x,p.z-z)>.08)return false;
  if(blocksRay(x,1.2,z)||blocksRay(x,.4,z))return false;
  if(!ownWorld()){if(x<S||z<S||x>(W-1)*S||z>(W-1)*S)return false;if(specialRooms.some(r=>r.shelter&&RULES.insideRoom(r,x,z)))return false;}
  return true;
}
// 'shadow': ahead of them and far, in plain view; 'behind': out of everyone's view, some way back.
function nemPlace(kind,t){
  const fx=-Math.sin(t.yaw),fz=-Math.cos(t.yaw),shadow=kind==='shadow';let searches=0;
  for(let tries=0;tries<48;tries++){
    const loose=tries>=28,d=shadow?(loose?rnd(10,25):rnd(16,25)):rnd(12,19),spread=shadow?(loose?1.6:.7):Math.PI;
    const base=shadow?Math.atan2(fx,fz):Math.atan2(-fx,-fz),a=base+rnd(-spread,spread)*(shadow?1:.6);
    const x=t.x+Math.sin(a)*d,z=t.z+Math.cos(a)*d;
    if(!nemClear(x,z))continue;
    if(shadow){if(!los(t.x,t.z,x,z))continue;}
    else if(nemWorld.targets.some(o=>Math.hypot(o.x-x,o.z-z)<10||!CAI.outOfView(o.x,o.z,o.yaw,x,z)&&los(o.x,o.z,x,z)))continue;
    // Reachable from there (at most a few path searches per appearance: they are the costly part).
    const nav=openLevel()?.nav;
    if(nav&&!(nav.steer({x,z},t,.42,_nemWay).far<90))continue;
    if(mazeNavigator&&!openLevel()){if(++searches>6)break;if(!mazeNavigator.path(x,z,t.x,t.z,.42).length)continue;}
    return {x,z};
  }
  return null;
}
// Walks the way the level's creatures do: along the level's paths where it has them, round its walls everywhere.
function nemMove(p,x,z,sp,dt){
  const m=nem;
  if(sp>8){const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)||1,s=Math.min(d,sp*dt);p.x+=dx/d*s;p.z+=dz/d*s;resolve(p,m.stats.radius);return d-s;}
  const nav=openLevel()?.nav;
  if(nav){const to=nav.steer(p,{x,z},m.stats.radius,_nemWay);moveToward(m,to.x,to.z,sp,dt);}
  else if(mazeNavigator&&!openLevel()){
    if((m.repath-=dt)<=0||Math.hypot(m.goalX-x,m.goalZ-z)>2){m.repath=.45;m.goalX=x;m.goalZ=z;
      m.path=mazeNavigator.path(p.x,p.z,Math.max(S+.65,Math.min((W-1)*S-.65,x)),Math.max(S+.65,Math.min((W-1)*S-.65,z)),m.stats.radius);}
    if(m.path.length)followPath(m,sp,dt,false);else moveToward(m,x,z,sp,dt);
  }else moveToward(m,x,z,sp,dt);
  resolve(p,m.stats.radius);m.moveYaw=m.yaw;
  return Math.hypot(x-p.x,z-p.z);
}
// The host's (or a solo run's) creature: senses, thinks, moves, speaks.
function nemesisThink(dt){
  const b=nemBrain,s=b.state,ox=nem.pos.x,oz=nem.pos.z;
  nemWorld.targets=nemTargets();
  b.update(dt,nemWorld);
  for(const e of s.events)nemesisEvent(e);
  nem.speedNow=s.visible?Math.hypot(nem.pos.x-ox,nem.pos.z-oz)/Math.max(dt,1e-3):0;
  if(s.visible&&nem.speedNow<2.2)nem.yaw=angLerp(nem.yaw,s.yaw,Math.min(1,dt*7));
  nemSaveT-=dt;if(nemSaveT<=0){nemSaveT=15;nemesisSave();}
}
// What the survivors hear and see of each thing it does.
function nemesisEvent(e){
  const T=e.type;
  if(T==='cue')sCreature(nem,e.cue,e.cue==='breath'?1.2:1);
  else if(T==='appear'){scoreSwell('follower');if(e.first&&nemMemory.meets()===1)hud.banner('SOMETHING FOLLOWED YOU',{tone:'danger',kicker:'It will learn how you play',duration:3.6});}
  else if(T==='glimpsed'){camFX.addTrauma(.06);}
  else if(T==='windup'){if(nemBrain.state.victim==='local'||Math.hypot(nem.pos.x-P.pos.x,nem.pos.z-P.pos.z)<6){flashDanger();danger=Math.max(danger,.8);}}
  else if(T==='scratch'){if(nemBrain.state.victim==='local')hud.banner('IT KNOWS THIS PLACE',{tone:'danger',kicker:'Get out, or light it up',duration:3});}
  else if(T==='learned')hud.banner(e.line,{tone:'danger',kicker:e.kicker,duration:3.4});
  else if(T==='driven'&&e.tactic==='light')camFX.addTrauma(.08);
  else if(T==='driven'&&e.tactic==='gun'&&!nemHinted&&!nemBrain.state.heads){nemHinted=true;hud.banner('ONLY THE HEAD KILLS IT',{tone:'danger',kicker:`${NEMESIS.TUNE.heads} shots to the head`,duration:3.4});}
}
// Each machine decides for itself whether a strike reached it.
function nemesisStrikes(strikeN,visible){
  if(strikeN===nemStrikeSeen)return;nemStrikeSeen=strikeN;nem.lungeT=.35;
  if(!visible||!localInDanger()||grace>0||damageT>0)return;
  if(!NEMESIS.strikeLands(nem.pos.x,nem.pos.z,P.pos.x,P.pos.z)){dramaDodge(nem);return;}
  nemesisHurt(nem.stats.damage);
}
function nemesisHurt(damage){
  damage*=blowNow();if(hullBlow(damage))return;
  takeDamage(damage);damageT=tier().breath;nem.anim.attack();
  if(P.health>0)hurtHit(nem);
  else{camFX.addTrauma(.45);}
  sThud(P.pos.x,1,P.pos.z,.18,80);dopaHurt(nem);
  if(P.health<=0){killKind='stalker';caught(nem);killKind=null;return;}
  playerAudio?.hurt(damage);
}
// One shot of the local survivor's gun, however many pellets landed (damage in creature units, as RULES.weaponDamage
// gives them; head: one of them met its head, `distance` m away).
function nemesisShot(damage,head=false,distance=0){
  if(!nemBrain||!nem.g.visible||nem.dead||!(damage>0))return;
  const d=damage*NEM_DAMAGE_SCALE;
  nem.stagger=Math.min(1,(nem.stagger||0)+.35);
  if(head){nemHeadD=distance;hud.hit({headshot:true});}
  if(NET.inGame&&NET.role==='guest'){
    // A shot to its head may not get lost: the running total goes with the presence, which is said again until it
    // arrives (sendNet; the host's side is nemesisHeadsFrom). A body shot is a passing message.
    if(head){NET.nk++;sendNet(true);}else NET.g?.emit('nh',[NET.gen,Math.max(1,Math.min(400,Math.round(d)))]);
    return;}
  nemesisHit(d,head,NEM_ME);
}
// Who fired: a name for this page that stays the same when its connection is made again (a peer id does not).
const NEM_ME=Array.from(crypto.getRandomValues(new Uint32Array(2)),n=>n.toString(36)).join('');
// The host's (or a solo run's) creature takes a hit from survivor `who`; who fired the last one has the kill.
function nemesisHit(damage,head=false,who=null,late=false){
  if(nemBrain.hit(damage,nemWorld,head,late)&&nemBrain.state.phase==='dead')nemKiller=who;
  for(const e of nemBrain.state.events)nemesisEvent(e);
}
function onNemHit(d,peer){const r=Array.isArray(d)&&d[0]===NET.gen&&NET.inGame?REMOTES.get(peer):null;if(!r||NET.role!=='host'||!nemBrain)return;const n=Number(d[1]);if(n>0&&n<=400)nemesisHit(n);}
// Shots to its head that the host has not counted yet, from the running total of survivor `who`. What it has counted
// (NET.nkSeen) goes to everyone with the count itself, so a new host carries on from exactly there.
function nemesisHeadsFrom(who,total){
  const n=total-(NET.nkSeen[who]||0);if(!nemBrain||!who||n<=0)return;
  NET.nkSeen[who]=total;
  for(let i=Math.min(n,NEMESIS.TUNE.heads);i>0;i--)nemesisHit(1,true,who,true);
}
// On every machine: each new shot to its head makes it reel and shows the count, and the last one drops it. Whoever
// fired that one has the kill. The body stays where it fell for as long as the survivors are on the level.
function nemesisWounds(heads,phase){
  if(heads>nemHeadsSeen){nem.stagger=1;nemesisHeadsSave();showMsg(`HEAD ${heads}/${NEMESIS.TUNE.heads}`,1.6);}
  nemHeadsSeen=heads;
  const dead=phase==='dead';if(dead===nem.dead)return;
  nemesisLies(dead);if(!dead)return;
  sCreature(nem,'death');playStinger('climax','follower');sThud(nem.pos.x,.3,nem.pos.z,.4,90);camFX.addTrauma(.2);
  if(nemKiller===NEM_ME){hud.hit({headshot:true,kill:true});dopaKill(nem,true,nemHeadD);}
  hud.banner('THE FOLLOWER IS DEAD',{tone:'objective',kicker:'Nothing follows you now',duration:4});
}
function nemesisLies(dead){if(nem.dead===dead)return;nem.dead=dead;if(!dead){nemKiller=null;nem.anim.reset();nem.stagger=0;}}
// Ray against its head: distance along the ray, or -1. (A little larger than the skull, which is small and never still.)
const NEM_HEAD_GROW=1.35,NEM_NECK=2.1;
// Where its head is now ({x, y, z}), for the tests.
function nemesisHeadAt(){if(!nem.skin||!nem.rig.skull)return null;const b=nem.skin.body.headBone;b.updateWorldMatrix(true,false);const v=new THREE.Vector3().copy(nem.rig.skull.at).applyMatrix4(b.matrixWorld);return {x:v.x,y:v.y,z:v.z,r:nem.rig.skull.r*b.getWorldScale(new THREE.Vector3()).x};}
function nemesisHeadTrace(o,dir,far){return nem&&nem.skin&&nem.g.visible&&!nem.dead?nem.headAt(nem.skin.body,nem.rig,o,dir,far,NEM_HEAD_GROW):-1;}
// Ray against its body (an upright cylinder, up to the neck once it has its real head): distance along the ray, or -1.
function nemesisTrace(o,dir,far){
  if(!nem||!nem.g.visible||nem.dead)return -1;
  const ox=o.x-nem.pos.x,oz=o.z-nem.pos.z,a=dir.x*dir.x+dir.z*dir.z;if(a<1e-5)return -1;
  const r=nem.stats.radius,b=2*(ox*dir.x+oz*dir.z),c=ox*ox+oz*oz-r*r,disc=b*b-4*a*c;if(disc<0)return -1;
  let at=(-b-Math.sqrt(disc))/(2*a);if(at<0)at=(-b+Math.sqrt(disc))/(2*a);if(at<0||at>=far)return -1;
  const y=o.y+dir.y*at;return y>.06&&y<(nem.skin?NEM_NECK:nem.stats.height)?at:-1;
}
// Host: its frame, ten times a second. Guests: draw it between frames and play its voice from its phase.
function nemesisNet(){
  if(!NET.g||!NET.inGame||NET.over||NET.role!=='host'||!nemBrain)return;
  const now=performance.now();if(now-nemSentAt<100)return;nemSentAt=now;
  NET.g.emit('nm',[NET.gen,[...nemBrain.frame(0),nemesisMask(),nemBrain.state.heads],Math.round(now),nemKiller,NET.nkSeen]);
}
function onNemFrame(d,peer){
  const r=Array.isArray(d)&&d[0]===NET.gen&&NET.inGame?REMOTES.get(peer):null;if(!r||r.role!=='host'||NET.role!=='guest')return;
  const ts=levelFrameTs(r,'nmTs',d);if(ts===null)return;const f=NEMESIS.readFrame(d[1]);if(!f)return;
  nemesisInit();
  const fresh=!nemNet||!nemNet.visible&&f.visible;
  const heads=Math.max(0,Math.min(NEMESIS.TUNE.heads,Number(d[1][10])|0));
  // The count is kept here too, in case this machine becomes the host. What happened before the first frame is not news.
  if(!nemNet){nemHeadsSeen=heads;nemesisLies(f.phase==='dead');}
  nemBrain.setHeads(heads);nemKiller=f.phase==='dead'&&typeof d[3]==='string'?d[3]:null;
  NET.nkSeen={};if(d[4]&&typeof d[4]==='object')for(const k of Object.keys(d[4]).slice(0,16))NET.nkSeen[k]=Math.floor(finiteNumber(d[4][k],0,0,1e6));
  nemNet={...f,mask:Number(d[1][9])|0,heads};
  if(fresh&&f.visible){nem.pos.set(f.x,0,f.z);nem.yaw=f.yaw;}
}
function nemesisFollow(dt){
  const f=nemNet;if(!f){nem.g.visible=false;return;}
  const k=1-Math.exp(-dt*10);nem.pos.x+=(f.x-nem.pos.x)*k;nem.pos.z+=(f.z-nem.pos.z)*k;nem.yaw=angLerp(nem.yaw,f.yaw,k);
  nem.speedNow=f.speed;
  if(f.phase!==nemLastPhase){
    if(f.phase==='windup'){sCreature(nem,'scream');if(Math.hypot(nem.pos.x-P.pos.x,nem.pos.z-P.pos.z)<6)flashDanger();}
    else if(f.phase==='scratch')sCreature(nem,'chatter');
    else if(f.phase==='stalk'&&nemLastPhase==='shadow')sCreature(nem,'growl');
  }
  if(f.visible&&!nem.dead&&(nem.voiceT-=dt)<=0){nem.voiceT=rnd(3,5.5);sCreature(nem,Math.hypot(nem.pos.x-P.pos.x,nem.pos.z-P.pos.z)<9?'whisper':'breath');}
  const fresh=f.mask&~nemAdaptSeen;
  if(fresh){for(let i=0;i<NEMESIS.TACTICS.length;i++)if(fresh&1<<i){const a=NEMESIS.ADAPT[NEMESIS.TACTICS[i]];hud.banner(a.line,{tone:'danger',kicker:a.kicker,duration:3.4});}}
  nemAdaptSeen|=f.mask;
}
// Every frame of a round, on every machine.
function nemesisStep(dt){
  if(!NEM_ON||!nemBrain)return;
  if(state==='caught'){if(caughtBy===nem){animateMonster(nem,dt);nem.skin?.step(dt,true);}return;}
  if(aiFrozen){if(nem.g.visible){animateMonster(nem,dt);nem.skin?.step(dt);}return;}
  const host=!NET.inGame||NET.role==='host';
  // It keeps away while the level's own camera has the survivors.
  if(cinematic()&&nemBrain.state.visible&&!nem.dead)nemBrain.banish(20);
  if(host)nemesisThink(dt);else nemesisFollow(dt);
  const s=host?nemBrain.state:nemNet,phase=s?s.phase:'gone',visible=!!(s&&s.visible);
  nemesisStrikes(host?nemBrain.state.strikeN:(nemNet?nemNet.strikeN:nemStrikeSeen),visible);
  nemesisWounds(host?nemBrain.state.heads:(nemNet?nemNet.heads:nemHeadsSeen),phase);
  nemLastPhase=phase;
  // The body: how it moves sets how it is drawn (a fast lope, a creeping stalk, standing and watching).
  nem.state=phase==='flee'||phase==='slip'||nem.speedNow>2.4?'chase':'stalk';
  nem.watched=phase==='shadow'||phase==='scratch'||phase==='windup';
  nem.lungeT=Math.max(0,nem.lungeT-dt);nem.stagger=Math.max(0,nem.stagger-dt*1.5);
  nem.g.userData.speed=nem.speedNow;
  const near=Math.hypot(nem.pos.x-camera.position.x,nem.pos.z-camera.position.z)<70;
  nem.g.visible=visible&&near;
  if(nem.g.visible){animateMonster(nem,dt);nem.skin?.step(dt);if(nem.voiceId!=null&&creatureAudio)creatureAudio.move(nem.voiceId,nem.pos.x,nem.stats.head,nem.pos.z);}
  if(NET.inGame)nemesisNet();
}
function stepSurvival(dt){
  simulationTime+=dt;updatePlayer(dt);updateRooms(dt);updateHorror(dt);updateThreats(dt);hitsStep(dt);
  updateTorch(dt);updateBlackout(dt);updatePickups();markVisited();laserStep(dt);
  if(!ownWorld())chaosStep(dt);
  nemesisStep(dt);
}
function loop(){
  requestAnimationFrame(loop);
  envModsRestore();
  timer.update();const rawDt=timer.getDelta(),dt=Math.min(.05,rawDt);t+=dt;frame++;stepCurtain();
  if(curtainDone&&curtainFrames<=0&&!curtainBusy){curtainDone();curtainDone=null;}
  const sdt=dopaFrame(rawDt,dt);
  if(rawDt>0&&!document.hidden)frameAverage=lerp(frameAverage,Math.min(rawDt*1000,1000),.065);
  autoQuality(rawDt);
  if(NET.inGame)netClocks();
  if(state==='play'){
    elapsed+=rawDt;stepSurvival(sdt);
    if(isEclipse()){if(eclipseWorld.escaped(P.pos)){if(NET.inGame)coopLocalDone('out');else descend();}}
    else if(isOssuary()){const way=ossuaryWorld.leaving(P.pos);
      if(way==='forward'){if(NET.inGame)coopLocalDone('out');else descend();}
      else if(way==='back')goBack();}
    else if(isCity()){if(cityWorld.leaving(P.pos)==='forward'){if(NET.inGame)coopLocalDone('out');else if(lastFloor(floor))cityWin();else descend();}}
    else if(isHeart()){const way=heartWorld.leaving(P.pos);
      if(way==='forward'){if(NET.inGame)coopLocalDone('out');else if(lastFloor(floor))heartWin();else descend();}
      else if(way==='back')goBack();}
    else if(exitOpen&&NET.inGame&&P.pos.x>W*S+.6){coopLocalDone('out');}
    else if(exitOpen&&P.pos.x>W*S+.6&&!lastFloor(floor))descend();
    else if(exitOpen&&P.pos.x>W*S+.6){
      state='win';const m=Math.floor(elapsed/60),s=Math.floor(elapsed%60);
      const kills=monsters.filter((o,i)=>i<monCount&&o.dead).length;
      $('winText').textContent=FLOOR().boss?`The Gravekeeper lies in its own grave, and the bell is quiet. You walked out of Blackwater in ${fmtTime(elapsed)}.`:`Cold air on your face. You got out in ${fmtTime(elapsed)}. Behind you, ${kills>=monCount?'nothing is walking any more':'something keeps walking'}.`;
      $('winRank').textContent='';
      const own=runScore();clearCampaign();
      showScreen('win');recordRun({mode:'solo',escaped:true,time:elapsed,kills:own.kills,score:own.points},'winRank');try{document.exitPointerLock();}catch(e){}
      stopAudio();if(droneGain)fadeTo(droneGain,0,2);mouseDown=false;
    }
    if(droneGain){const target=preferences.effects?.025+fuses*.006:.014;droneGain.gain.setTargetAtTime(target,AC.currentTime,1.2);}
  }else if(state==='caught'){if(isEclipse()){eclipseStep(dt);if(kill.on&&caughtBy?.eclipse){eclipseWorld.frameHead(caughtBy);killPlace(caughtBy);}}
    else if(isOssuary()){ossuaryStep(dt);if(kill.on&&caughtBy?.ossuary){ossuaryWorld.frameHead(caughtBy);killPlace(caughtBy);}}
    else if(isHeart()){heartStep(dt);if(kill.on&&caughtBy?.heart){heartWorld.frameHead(caughtBy);killPlace(caughtBy);}}
    else if(isCity()){cityStep(dt);if(kill.on&&caughtBy?.city){cityWorld.frameHead(caughtBy);killPlace(caughtBy);}}updateCaught(Math.min(.25,rawDt));}
  if(NET.inGame){
    if(state!=='play'&&state!=='caught'&&state!=='coopEnd'){elapsed+=rawDt;simulationTime+=dt;updateRooms(dt);updateThreats(dt);}
    netTick(dt);
  }
  if(qaSurvivors.size)survivorQATick(dt);
  if(state==='caught'||(NET.inGame&&state!=='play'&&state!=='coopEnd'&&state!=='menu'))nemesisStep(sdt);
  bloodMoonStep(rawDt);
  if(state==='play'||state==='caught'||(NET.inGame&&state!=='coopEnd'))monsters.forEach(m=>animateMonster(m,sdt));
  if(kill.on&&state!=='caught'&&state!=='dead')killEnd();
  if(!['menu','pause','dead','win','coopEnd'].includes(state))updateCameraRig(dt);
  updateGun(dt);updatePuffs(dt,sdt);
  if(msgTimer>0){msgTimer-=dt;if(msgTimer<=0)$('msg').style.opacity=0;}

  // camera
  const spectating=state==='spect'||(state==='pause'&&prevState==='spect'),cam=camFX.pose;
  if(spectating){
    const R=watched();camera.position.set(R.pos.x,(R.py||0)+(R.raw.crouch?1:EYE)+lift(R.pos.x,R.pos.z),R.pos.z);camera.rotation.set(R.pitch,R.yaw,0);
  }else{
    camera.rotation.set(P.pitch+cam.rot.pitch,P.yaw+cam.rot.yaw,cam.rot.roll);
    camera.position.set(P.pos.x,P.pos.y+P.eye+lift(P.pos.x,P.pos.z),P.pos.z);
    camera.translateX(cam.pos.x);camera.translateY(cam.pos.y);camera.translateZ(cam.pos.z);
    if(ride&&ride.seat===0&&state==='play')chaseCamera();
    if(state==='caught'&&kill.on)killView(cam);
  }
  // The level takes the camera now and then (The Eclipse, while the sun goes out).
  const cine=state==='play'?openLevel()?.camera?.()||null:null;
  // With camera motion off it only cuts to a view that stands still, where the level has one.
  if(cine&&preferences.motion){camera.position.lerp(cine.position,cine.weight);camera.quaternion.slerp(cine.quaternion,cine.weight);}
  else if(cine?.still){camera.position.copy(cine.still.position);camera.quaternion.copy(cine.still.quaternion);}
  fpRig.visible=!(cine&&(preferences.motion?cine.weight>.05:cine.still))&&!(ride&&ride.seat===0);
  {const bars=cine?cine.bars:0,el=$('cineBars');if(el&&el.dataset.k!==bars.toFixed(2)){el.dataset.k=bars.toFixed(2);el.style.setProperty('--bars',bars.toFixed(2));document.body.classList.toggle('cinematic',bars>.05);}}
  baseFov=lerp(baseFov,aiming&&!reloadT&&!P.running?(rigOn?RIG.adsFov(weaponDefs[weaponIndex].id,55):55):72,1-Math.exp(-dt*10));
  const fov=baseFov+(spectating?0:cam.fov);

  {const f=fov+(spectating?0:dramaFov());if(Math.abs(camera.fov-f)>.01){camera.fov=f;camera.updateProjectionMatrix();}}
  dramaCine(cine,dt);
  torch.position.y=-0.27+cam.weapon.y;
  sky.position.copy(camera.position);
  updateListener();
  audioFrame(dt);

  updateHealthVignette();
  const post=!!(fx&&fx.enabled);
  if(post)hideCssPostOverlays();
  else{
  $('danger').style.opacity=preferences.effects&&(state==='play'||state==='caught')?Math.min(.8,danger*.5+(state==='caught'?.3:0)):0;
  if(state==='play')$('flash').style.opacity=preferences.effects&&damageT>.7?Math.max(0,(damageT-.7)*.7):0;
  }
  hudT-=dt;if(hudT<=0){hudT=.08;updateHUD();}
  if(state==='play'&&gunPicker){if(gunPicker.dial.current!==weaponIndex)syncPicker();if(gunPicker.frame(dt,!preferences.motion))gunReadout();}
  if(state==='play'||state==='spect'){mapT-=dt;if(mapT<=0){mapT=.2;drawMap();}}
  if(post||!preferences.effects||qualityLevel==='low')grainOn(false);else if(frame%6===0)drawGrain();
  envModsApply(dt);
  camera.updateMatrixWorld();fpRig.position.copy(camera.position);fpRig.quaternion.copy(camera.quaternion);
  fpHemi.color.copy(hemi.color);fpHemi.groundColor.copy(hemi.groundColor);setLight(fpHemi,Math.max(.25,hemi.userData.level*.9));
  if(state==='play'||state==='spect'){
    for(const r of specialRooms)r.group.visible=Math.hypot(r.group.position.x-camera.position.x,r.group.position.z-camera.position.z)<38;
    for(const m of monsters)m.g.visible=!!m.spawned&&(!m.dead&&Math.hypot(m.pos.x-camera.position.x,m.pos.z-camera.position.z)<42||m.dead&&m.deadT<18&&Math.hypot(m.pos.x-camera.position.x,m.pos.z-camera.position.z)<25);
  }
  updateAtmosphere(sdt);updatePostFX(dt);envModsPost();
  renderer.info.reset();
  // The ward's decor surfaces may still be coming from prepaint.js's workers: wait for them (up to ~10 s) rather than
  // paint them again here.
  if(state==='menu'&&!warmed&&frame>20&&(frame>600||!window.HollowPrepaint||HollowPrepaint.finished))warmPlayPipelines();
  // The title screens are opaque. Nothing is drawn behind them until the warm-up has compiled the play pipelines
  // without blocking (it then asks for one frame); an earlier frame would compile them all while the menu froze.
  if(state==='menu'&&(warming||!warmed))return;
  if(graphicsDown||levelWarmUntil&&performance.now()<levelWarmUntil)return;
  if(curtainDown){if(!curtainDone||curtainBusy||curtainFrames<=0)return;curtainDrawn();renderRequested=true;}
  if(['menu','pause','dead','win','coopEnd'].includes(state)&&!renderRequested&&lastRenderedState===state)return;
  renderRequested=false;lastRenderedState=state;
  HollowVisuals.settleSurfaces();
  if(fx){fx.render(dt);renderCalls=renderer.info.render.drawCalls;renderedFrames++;return;}
  // clear -> world -> clear depth -> viewmodel, expressed with auto-clear flags: an explicit clear()/clearDepth()
  // would add a full-screen output (tone-mapping) pass each. The world renders straight into the renderer's own HDR
  // frame buffer (internal to three r187), so tone mapping and sRGB output run once, after the viewmodel.
  const hdr=renderer.needsFrameBufferTarget&&typeof renderer._getFrameBufferTarget==='function'?renderer._getFrameBufferTarget():null;
  if(hdr)renderer.setRenderTarget(hdr);renderer.render(scene,camera);if(hdr)renderer.setRenderTarget(null);
  renderer.autoClearColor=false;renderer.render(fpScene,camera);renderer.autoClearColor=true;
  renderCalls=renderer.info.render.drawCalls;renderedFrames++;
}

/* ---------- co-op (two to four players over the live room) ---------- */
const NET={room:null,roomState:'loading',g:null,code:null,role:null,inGame:false,recorded:false,gen:0,seed:0,shots:0,nk:0,nkSeen:{},tk:[],lk:[],lb:[0,0,0,0],dm:[],ff:{},myPeer:null,sendT:0,slowT:0,slowKey:'',monSig:new Array(MAX_MON).fill(''),monSame:new Array(MAX_MON).fill(0),smp:{x:0,z:0,y:0,yaw:0,pitch:0},joinT:0,over:false,unsubs:[],actions:[],actionSeq:0,actionAck:0,ackSeen:0,claimed:new Set(),joining:false,joinToken:0,spect:null,watched:null,pts:[],ptsKey:'',cp:null,retry:null,rv:{},rvPeer:null,rvT:0,rvSeen:'',
  // Host handoff: ht is the host's term (it goes up with each handoff); hostHt, hostAcks, hostSf are what the last host
  // said, kept so the next one carries on from there. hadHost: this room has had a host while we were in it.
  ht:0,hostHt:0,hostAcks:null,hostSf:0,hadHost:false,knownRoom:false,hostCheckT:null,hostlessT:0,pendingAdvance:null};
// Everyone else in the room, keyed by peer id: the host sees every guest, a guest sees the host and the other guests.
const REMOTES=new Map(),MAX_GUESTS=3;
function newRemote(peer){return {present:false,peer,role:'',nm:'Partner',lastNm:'',gn:-1,al:1,out:0,sh:0,lastSh:0,ff:0,ffApplied:0,rv:0,rvApplied:0,rg:'',rp:0,tk:[],lk:[],lb:[0,0,0,0],lastLb:0,nk:0,nkBy:'',dm:[],dmApplied:new Array(MAX_MON).fill(0),ph:'',seed:0,mc:0,mon:null,el:0,
  dn:0,bo:0,lc:0,sf:0,cb:'',iv:0,cr:'',cv:0,dnSeen:0,dnLabel:'',
  raw:{x:0,z:0,y:0,yaw:0,pitch:0,torch:false,run:false,crouch:false,hidden:false,reload:false,aim:false,health:100,weapon:0},pos:new THREE.Vector3(),vx:0,vz:0,yaw:0,pitch:0,stepD:0,seen:false,actions:[],actionAck:0,grants:[],gk:0,rig:null,
  // ts: the sender's clock on the newest pose taken (s); clock, track: when and where to draw them; rt: the sender time drawn this frame
  ts:-1,monTs:-1,rt:null,py:0,lastPr:null,clock:HollowNet.createClock({extrapolate:.35}),track:HollowNet.createTrack({capacity:48}),monTracks:null};}
const partners=()=>[...REMOTES.values()].filter(r=>r.present);
const anyPartner=()=>partners().length>0;
const inRound=r=>r.present&&r.gn===NET.gen;
const liveRemote=r=>inRound(r)&&r.al&&!r.out;
const hostRemote=()=>partners().find(r=>r.role==='host')||null;
const nameList=list=>list.map(r=>r.nm).join(', ');
// Awake creatures in a co-op round: 12 for two survivors, two more for each extra one (B1's sleepers fill the slots left).
// Co-op adds hunters to each floor's own: four for a pair (twelve on B1), two more for each player after.
const coopHunters=players=>Math.min(MAX_MON,FLOOR().active+4+2*Math.max(0,Math.min(4,players)-2));
// The partner a spectator watches: the chosen one while they live, else the first living partner.
function spectRemote(){let r=NET.spect?REMOTES.get(NET.spect):null;if(!r||!liveRemote(r)){r=partners().find(liveRemote)||null;NET.spect=r?r.peer:null;}if(r)NET.watched=r;return r;}
const NOBODY={nm:'Partner',pos:new THREE.Vector3(),raw:{},yaw:0,pitch:0,py:0,al:0};
function watched(){return spectRemote()||NET.watched||NOBODY;}
function cycleSpect(){const live=partners().filter(liveRemote);if(live.length<2)return;const i=live.findIndex(r=>r.peer===NET.spect);const r=live[(i+1)%live.length];NET.spect=r.peer;NET.watched=r;showMsg(r.nm,1.5);}
function seeded(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// Things of the engine's made while a level is built must not take their names (uuids) from its seed: a level built again
// from the same seed would hand out the same names twice, to a lamp and to a picture. Open worlds are made in here.
const trueRandom=Math.random;
function unseeded(make){const o=Math.random;Math.random=trueRandom;try{return make();}finally{Math.random=o;}}
function buildMazeSeeded(seed){worldSeed=seed;prebuiltSeed=0;const o=Math.random;Math.random=seeded(seed);try{buildMaze();}finally{Math.random=o;}}
const r2=v=>Math.round(v*100)/100;
// A partner's bullet hurts like a creature's bite: ~12 per rifle round, ~16 per pistol round, a close shotgun blast ~75.
const FRIENDLY_FIRE=12;

// a partner's body in the world: the modelled survivor carrying their equipped weapon, with a shoulder torch.
// One rig per partner, made when they first appear and reused when another takes their place.
// A fallen co-op survivor lies where they went down, under a simple grave: a dirt mound and a plain rounded stone with
// no symbol or inscription, their name above it and a ring on the ground. A partner who stands in the ring holding E (USE on a phone) for REVIVE_TIME brings them back.
const REVIVE_R=1.6,REVIVE_TIME=5,REVIVE_HEALTH=40,GRAVE_MAT={};
function makeGrave(labelTex){
  if(!GRAVE_MAT.soil){GRAVE_MAT.soil=new THREE.MeshStandardMaterial({color:0x2b2018,roughness:1});
    GRAVE_MAT.stone=new THREE.MeshStandardMaterial({color:0x5a5852,roughness:.95,emissive:0x1a1410,emissiveIntensity:.6});
    GRAVE_MAT.ring=new THREE.MeshBasicMaterial({color:0xb3261a,transparent:true,opacity:.55,depthWrite:false,side:THREE.DoubleSide});}
  const g=new THREE.Group();g.visible=false;
  const mound=new THREE.Mesh(new THREE.SphereGeometry(.5,14,8,0,Math.PI*2,0,Math.PI/2),GRAVE_MAT.soil);mound.scale.set(1,.45,1.9);g.add(mound);
  const slab=new THREE.Mesh(new THREE.BoxGeometry(.5,.55,.1),GRAVE_MAT.stone);slab.position.set(0,.275,-.98);slab.rotation.x=-.05;g.add(slab);
  const top=new THREE.Mesh(new THREE.CylinderGeometry(.25,.25,.1,16,1,false,Math.PI/2,Math.PI),GRAVE_MAT.stone);top.rotation.x=Math.PI/2-.05;top.position.set(0,.55,-.97);g.add(top);
  const ring=new THREE.Mesh(new THREE.RingGeometry(REVIVE_R-.1,REVIVE_R,40),GRAVE_MAT.ring);ring.rotation.x=-Math.PI/2;ring.position.y=.03;g.add(ring);
  const label=new THREE.Sprite(new THREE.SpriteMaterial({map:labelTex,transparent:true,depthWrite:false,fog:false}));label.scale.set(.9,.225,1);label.position.y=1.45;g.add(label);
  scene.add(g);return g;
}
// The fallen partner whose grave the local survivor stands over, if any.
function graveNear(){
  if(!NET.inGame||state!=='play')return null;let best=null,bd=REVIVE_R;
  for(const R of REMOTES.values()){if(!inRound(R)||R.out||!R.seen||R.al&&!R.dn||R.cb)continue;
    const d=Math.hypot(P.pos.x-R.pos.x,P.pos.z-R.pos.z);if(d<bd&&Math.abs(P.pos.y-(R.py||0))<1.2){bd=d;best=R;}}
  return best;
}
// Holding E over a grave: letting go, stepping out of the ring or hiding starts it over. Done, the count for that
// partner goes up in presence (rv) and they come back on their own machine.
function updateRevive(dt){
  const R=useHeld&&!P.hidden&&!NET.over&&!carryPeer?graveNear():null;
  if(!R){NET.rvPeer=null;NET.rvT=0;return;}
  if(R.peer!==NET.rvPeer){NET.rvPeer=R.peer;NET.rvT=0;}
  NET.rvT+=dt;
  if(NET.rvT>=reviveTime(R)){NET.rv[R.peer]=(NET.rv[R.peer]||0)+1;NET.rvPeer=null;NET.rvT=0;useHeld=false;sendNet(true);sPickup('medical');showMsg(R.nm,1.5);}
}
// A partner finished reviving us: up out of the grave where we fell, with some health and a moment's grace.
function coopRevived(r){
  if(downRec&&downRec.down){downUp(DWN.RULES.reviveHealth,r.nm);return;}
  if(NET.myAl!==false)return;
  NET.myAl=true;NET.spect=null;NET.watched=null;NET.rvSeen='';
  P.health=REVIVE_HEALTH;P.vel.set(0,0,0);P.velY=0;P.crouching=false;P.hidden=false;P.stamina=1;P.exhausted=false;damageT=0;grace=3;
  torchOn=TORCH&&battery>.01;gunOut=true;gun.visible=true;camFX.reset();releaseInput();
  if(state==='pause')prevState='play';else{state='play';showScreen(null);if(document.pointerLockElement!==canvas)lock();}
  if(droneGain)fadeTo(droneGain,0.07,1);
  sendNet(true);showMsg(`${REVIVE_HEALTH}%`,2);
}
/* ---------- downed, revive and carry (downed.js) ----------
   In co-op a survivor who would die while a partner still stands goes down instead: crawling, sidearm only, bleeding
   out (a blow takes more of the clock). A partner holds E beside them to lift them (3.5 s; a hit on the reviver sets it
   back), or taps E to throw them over a shoulder and carry them: slowly, gun away. On The Eclipse a carrier can lay
   them in a vehicle's back seat (E beside it) and drive. The level's start, and the open bed of a pickup, are safe:
   there the bleeding stops and the downed survivor steadies and gets up on their own. A third fall on a floor kills,
   and a medical kit clears the count. Each survivor stays the authority over their own body: see downed.js. */
const reviveTime=R=>R&&R.dn&&DWN?DWN.RULES.reviveTime:REVIVE_TIME;
const DOWN_BUSY=['grenade','gkind','decoy','laser','melee','weapon','drop','jump','sprint'],CARRY_BUSY=['grenade','decoy','laser','melee','weapon','drop','jump','sprint','aim','fire'];
function handsBusy(action){return !!(downRec&&downRec.down&&DOWN_BUSY.includes(action)||carryPeer&&!carryVeh&&CARRY_BUSY.includes(action));}
// Partners still on their feet in this round.
const standingPartners=()=>partners().filter(r=>liveRemote(r)&&!r.dn);
let downFinal=false;
function tryGoDown(cause){
  if(!DWN||!downRec||!NET.inGame||NET.over||downFinal||downRec.down)return false;
  if(cause==='fall'||cause==='buried')return false;
  if(!DWN.canGoDown(downRec,standingPartners().length))return false;
  downNow(cause);return true;
}
function downNow(cause){
  DWN.goDown(downRec,cause);
  if(ride){const v=vehicles&&vehicles.get(ride.id);if(v&&ride.seat>0&&!v.wreck){downRec.vehicle=v.id;ride=null;stopEngine();}else stepOut(v);}
  if(carryPeer)dropCarry();
  if(state==='pause')prevState='play';
  P.health=1;damageT=0;grace=Math.max(grace,1);aiming=false;mouseDown=false;fireQueued=false;useHeld=false;sprintHeld=false;crouchHeld=false;P.crouching=false;P.hidden=false;slideT=0;
  const pi=weaponDefs.findIndex(w=>w.id==='pistol');downWeapon=weaponIndex;if(pi>=0&&owned[pi]&&weaponIndex!==pi)selectWeapon(pi,0,true);
  camFX.addTrauma(.7);playerAudio?.hurt(60);controls?.haptic('hurt');sThud(P.pos.x,.2,P.pos.z,.5,70);
  hud.banner(DWN.lastChance(downRec)?'LAST CHANCE':'DOWN',{tone:'danger',kicker:'Crawl to a partner, or to the start',duration:2.8});
  sendNet(true);
}
// Back up: lifted by a partner (by: their name) or steadied in a safe zone.
function downUp(health,by){
  const v=downRec.vehicle&&vehicles?vehicles.get(downRec.vehicle):null;
  DWN.getUp(downRec);P.health=Math.max(P.health,bossWhole?100:health);bossWhole=false;damageT=0;grace=Math.max(grace,2.5);P.vel.set(0,0,0);P.velY=0;
  if(downWeapon>=0&&owned[downWeapon]&&downWeapon!==weaponIndex)selectWeapon(downWeapon,0,true);downWeapon=-1;
  if(v&&!v.wreck&&drives()){const K=VEH.KINDS[v.kind];ride={id:v.id,seat:Math.max(1,DWN.stretcherSeat(K.seats)),kind:v.kind};startEngine();}
  NET.rvSeen='';sPickup('medical');showMsg(`${Math.round(P.health)}%`,2);if(by)hud.banner('UP',{kicker:by,duration:1.6});
  sendNet(true);
}
// The round is over for this survivor (dead for good, or out): nothing carried, nobody down.
function downDone(how){
  if(carryPeer)dropCarry();
  if(!downRec||!downRec.down)return;
  DWN.getUp(downRec);if(how!=='dead')P.health=Math.max(P.health,DWN.RULES.reviveHealth);
  if(downWeapon>=0&&owned[downWeapon])selectWeapon(downWeapon,0,true);downWeapon=-1;
}
function downReset(){if(!downRec)return;DWN.getUp(downRec);DWN.heal(downRec);carryPeer=null;carryVeh=0;carryT=0;downWeapon=-1;$('downHud').hidden=true;}
function downDie(){
  DWN.getUp(downRec);downFinal=true;
  try{showMsg('…',3);coopLocalDone('dead');}finally{downFinal=false;}
}
// The level's safe ground: where the survivors came in.
function safeZones(){
  const s=isEclipse()?HollowEclipse.START:isOssuary()?HollowOssuary.START:isHeart()?HollowHeart.START:openLevel()?.open.START||PED;
  return s?[{x:s.x,z:s.z}]:[];
}
// Where the carried survivor's own eye rides: behind the carrier's shoulder, head down, facing back.
function carriedAt(c){const yaw=c.yaw;return {x:c.pos.x+Math.sin(yaw)*.5-Math.cos(yaw)*.3,z:c.pos.z+Math.cos(yaw)*.5+Math.sin(yaw)*.3,y:c.py||0};}
function downedMove(dt,ix,iz){
  P.running=false;P.sprint=0;P.crouching=false;P.jumpBuffer=0;slideT=0;P.hidden=false;P.strafe=0;
  const k=1-Math.exp(-dt*8);
  const v=downRec.vehicle&&vehicles?vehicles.get(downRec.vehicle):null;
  if(v){const K=VEH.KINDS[v.kind],s=vehicles.seat(v.id,Math.max(0,DWN.stretcherSeat(K.seats)));P.pos.set(s.x,s.y,s.z);P.groundY=s.y;P.velY=0;P.onGround=true;P.eye=lerp(P.eye,.5,k);P.vel.set(0,0,0);P.moving=false;P.noise=.1;return;}
  const c=downRec.carrier?REMOTES.get(downRec.carrier):null;
  if(c&&c.seen){const a=carriedAt(c);P.pos.set(a.x,a.y,a.z);P.groundY=a.y;P.velY=0;P.onGround=true;P.eye=lerp(P.eye,1.1,k);P.vel.set(0,0,0);P.moving=false;P.noise=.2;return;}
  // Crawling: slow, low, no sprint or jump; the walls still hold.
  const len=Math.hypot(ix,iz);if(len>1){ix/=len;iz/=len;}
  const sp=DWN.RULES.crawl,fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw),rx=Math.cos(P.yaw),rz=-Math.sin(P.yaw);
  const kv=1-Math.exp(-10*dt);P.vel.x=lerp(P.vel.x,(fx*iz+rx*ix)*sp,kv);P.vel.z=lerp(P.vel.z,(fz*iz+rz*ix)*sp,kv);
  movePlayer(P.vel.x*dt,P.vel.z*dt);
  P.pos.y=groundHeight(P.pos.x,P.pos.z,P.pos.y);P.groundY=P.pos.y;P.velY=0;P.onGround=true;
  P.eye=lerp(P.eye,DWN.RULES.eye,k);P.moving=len>.08;P.noise=P.moving?.25:.08;
}
// A short tap of E beside a downed partner throws them over the shoulder.
function carryTap(held){
  if(!DWN||held>DWN.RULES.tap||downRec.down||carryPeer||ride||state!=='play')return;
  const R=graveNear();if(!R||!R.dn)return;
  carryPeer=R.peer;carryVeh=0;carryT=0;NET.rvPeer=null;NET.rvT=0;aiming=false;mouseDown=false;fireQueued=false;
  sMetal(0,150,.08);sendNet(true);showMsg(R.nm,1.2);
}
// E while carrying: into the vehicle beside (its back seat), or down on the ground here.
function carryUse(v){
  if(!carryPeer)return;
  if(v){carryVeh=v.id;carryT=0;sMetal(0,240,.12);sendNet(true);return;}
  dropCarry();
}
function dropCarry(){carryPeer=null;carryVeh=0;carryT=0;sendNet(true);}
function downPresence(pk){
  // Presence merges key by key: every field goes every time, so a cleared one is cleared for the others too.
  const d=downRec.down;
  pk.dn=d?[Math.ceil(downRec.bleed),DWN.lastChance(downRec)?1:0,Math.round(DWN.safeShare(downRec)*10)]:0;
  pk.cb=d&&downRec.carrier||'';pk.iv=d&&downRec.vehicle||0;pk.cr=carryPeer||'';pk.cv=carryPeer&&carryVeh||0;
}
// dn: [bleed-out seconds left, last chance, steadying tenths]; cb, iv: carried by, in vehicle; cr, cv: carrying, loading into.
function readDown(r,pr){
  const d=Array.isArray(pr.dn)&&r.al&&!r.out?pr.dn:null;
  r.dn=d?1:0;r.bo=d?finiteNumber(d[0],0,0,600):0;r.lc=d&&d[1]?1:0;r.sf=d?finiteNumber(d[2],0,0,10):0;
  r.cb=d&&typeof pr.cb==='string'?pr.cb:'';r.iv=d?Math.floor(finiteNumber(pr.iv,0,0,1e4)):0;
  r.cr=typeof pr.cr==='string'?pr.cr:'';r.cv=Math.floor(finiteNumber(pr.cv,0,0,1e4));
}
const DOWN_RING=new THREE.MeshBasicMaterial({color:0xff3a22,transparent:true,opacity:.6,depthWrite:false,side:THREE.DoubleSide});
const SAFE_RING=new THREE.MeshBasicMaterial({color:0x8fe0a8,transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide});
let safeRing=null;
function downRing(){const m=new THREE.Mesh(new THREE.RingGeometry(.7,.82,32),DOWN_RING);m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);return m;}
// A downed partner's body: on the floor where they crawl, across their carrier's shoulders, or laid in a back seat.
function placeDownBody(o,R){
  const a=o.avatar,rigged=rigDressed(o);
  if(!R.dn||R.out||!R.al){if(a.rotation.x!==0){a.rotation.x=0;o.label.position.set(0,2.12,0);}if(o.downRing)o.downRing.visible=false;return;}
  a.rotation.order='YXZ';
  let x=R.pos.x,y=(R.py||0)+.1+lift(R.pos.x,R.pos.z),z=R.pos.z,yaw=R.yaw,ground=true;
  const cr=R.cb?(R.cb===NET.myPeer?{x:P.pos.x,y:P.pos.y,z:P.pos.z,yaw:P.yaw}:(q=>q&&q.seen?{x:q.pos.x,y:q.py||0,z:q.pos.z,yaw:q.yaw}:null)(REMOTES.get(R.cb))):null;
  const v=!cr&&R.iv&&vehicles?vehicles.get(R.iv):null;
  // The procedural body tips over from its feet; a rigged one lies in its own pose with its middle on the spot.
  const off=rigged?0:1;
  if(cr){const s=DWN.shoulder(cr);yaw=s.yaw;x=s.x+Math.sin(yaw)*.95*off;z=s.z+Math.cos(yaw)*.95*off;y=s.y;ground=false;}
  else if(v){const K=VEH.KINDS[v.kind],st=vehicles.seat(v.id,Math.max(0,DWN.stretcherSeat(K.seats)));yaw=v.yaw+Math.PI;x=st.x+Math.sin(yaw)*.9*off;z=st.z+Math.cos(yaw)*.9*off;y=st.y-.3*off;ground=false;}
  a.position.set(x,y,z);a.rotation.set(rigged?0:-Math.PI/2+.06,yaw,0);
  o.label.position.set(0,.9,.95*off);
  if(!o.downRing)o.downRing=downRing();
  o.downRing.visible=ground;if(ground){const hx=-Math.sin(yaw)*.85*off,hz=-Math.cos(yaw)*.85*off;o.downRing.position.set(x+hx,(R.py||0)+.03+lift(R.pos.x,R.pos.z),z+hz);}
}
function downTick(dt){
  if(!DWN||!downRec)return;
  const playing=state==='play'||state==='pause'&&prevState==='play';
  let anyDown=false;
  DOWN_RING.opacity=.35+.3*Math.sin(t*5);
  for(const R of REMOTES.values()){
    const d=inRound(R)&&R.dn?1:0;if(d)anyDown=true;
    if(d&&!R.dnSeen&&playing){hud.banner(`${R.nm.toUpperCase()} IS DOWN`,{tone:'danger',kicker:'Hold E beside them · tap E to carry',duration:2.6});sThud(R.pos.x,.2,R.pos.z,.4,60);}
    R.dnSeen=d;
    if(R.rig){const text=d?`${R.nm} · ${DWN.clock(R.bo)}`:R.nm;if(text!==R.dnLabel){R.dnLabel=text;setAvatarName(R.rig,text);}}
  }
  // The carrier's side: confirmed when the downed survivor names us; loaded when they say they are in the vehicle.
  if(carryPeer){
    const R=REMOTES.get(carryPeer);carryT+=dt;
    if(!R||!liveRemote(R)||!R.dn||!playing||downRec.down)dropCarry();
    else if(carryVeh&&R.iv===carryVeh){carryPeer=null;carryVeh=0;carryT=0;sendNet(true);showMsg(R.nm,1.5);}
    else if(R.cb===NET.myPeer)carryT=0;
    else if(R.cb||carryT>2.5)dropCarry();
  }
  // The downed survivor's side: whom to ride with, the bleed-out clock, safe ground.
  if(downRec.down&&playing){
    const cur=downRec.carrier?REMOTES.get(downRec.carrier):null;
    if(cur&&liveRemote(cur)&&!cur.dn&&cur.cr===NET.myPeer&&cur.cv){const v=vehicles&&vehicles.get(cur.cv);if(v&&!v.wreck){downRec.vehicle=v.id;downRec.carrier=null;sMetal(0,200,.12);sendNet(true);}}
    else{
      const claims=partners().filter(r=>liveRemote(r)&&!r.dn&&r.cr===NET.myPeer&&!r.cv).map(r=>r.peer);
      const ch=DWN.chooseCarrier(claims,downRec.carrier);
      if(ch!==downRec.carrier){
        if(ch){const c=REMOTES.get(ch);downRec.vehicle=0;P.yaw=c.yaw+Math.PI;P.pitch=-.2;showMsg(c.nm,1.5);}
        else if(cur&&cur.seen){P.pos.set(cur.pos.x,cur.py||0,cur.pos.z);}
        downRec.carrier=ch;sendNet(true);
      }
    }
    if(downRec.vehicle){const v=vehicles&&vehicles.get(downRec.vehicle);
      if(!v||v.wreck||!drives()){downRec.vehicle=0;if(v){const K=VEH.KINDS[v.kind],off=K.width/2+.75,p={x:v.x-Math.cos(v.yaw)*off,z:v.z+Math.sin(v.yaw)*off};RIDE_WORLD.resolve(p,.4);P.pos.set(p.x,0,p.z);}}}
    const v=downRec.vehicle&&vehicles?vehicles.get(downRec.vehicle):null;
    const safe=!!(v&&DWN.safeVehicle(v.kind))||DWN.inSafeZone(P.pos.x,P.pos.z,safeZones());
    const r=DWN.step(downRec,dt,{safe,alone:standingPartners().length===0});
    if(r==='dead')downDie();else if(r==='up')downUp(DWN.RULES.safeHealth,null);
  }
  // Safe ground glows faintly while anyone is down or carried.
  const showSafe=NET.inGame&&(downRec.down||!!carryPeer||anyDown)&&state!=='coopEnd';
  if(showSafe&&!safeRing){safeRing=new THREE.Mesh(new THREE.RingGeometry(DWN.RULES.safeRadius-.18,DWN.RULES.safeRadius,64),SAFE_RING);safeRing.rotation.x=-Math.PI/2;scene.add(safeRing);}
  if(safeRing){safeRing.visible=showSafe;if(showSafe){const s=safeZones()[0];if(s)safeRing.position.set(s.x,.04,s.z);SAFE_RING.opacity=.16+.08*Math.sin(t*2);}}
  downHud();
}
function downHud(){
  const el=$('downHud');if(!el)return;
  const carrying=!!carryPeer&&!carryVeh,show=state==='play'&&(downRec.down||carrying);
  if(el.hidden!==!show)el.hidden=!show;if(!show)return;
  let title,clock='',fill=0,note='',cls='';
  if(downRec.down){
    const steady=downRec.safe>0;
    title=steady?'STEADYING':DWN.lastChance(downRec)?'LAST CHANCE':downRec.carrier?'CARRIED':'DOWN';cls=steady?'steady':DWN.lastChance(downRec)?'last':'';
    fill=steady?DWN.safeShare(downRec):DWN.bleedShare(downRec);clock=steady?Math.round(fill*100)+'%':DWN.clock(downRec.bleed);
    const c=downRec.carrier&&REMOTES.get(downRec.carrier),v=downRec.vehicle&&vehicles?vehicles.get(downRec.vehicle):null;
    const helper=partners().find(r=>liveRemote(r)&&r.rg===NET.myPeer);
    note=helper?`${helper.nm} · ${helper.rp*10}%`:c?c.nm:v?VEH.KINDS[v.kind].name:'';
  }else{const R=REMOTES.get(carryPeer);title='CARRYING';cls='carry';note=R?R.nm:'';}
  const set=(id,v)=>{const e=$(id);if(e.textContent!==v)e.textContent=v;};
  set('downTitle',title);set('downClock',clock);set('downNote',note);
  $('downFill').style.width=(fill*100).toFixed(1)+'%';
  if(el.className!==cls)el.className=cls;
}
const RIGS=[];
// Partners in rigged bodies (survivors.js): the files load the first time a partner shows up (or QA asks for one),
// and a body takes over from the procedural one only once its pipelines are built. ?survivors=0 keeps the old bodies.
const SURV=window.HollowSurvivors&&new URLSearchParams(location.search).get('survivors')!=='0'?HollowSurvivors.create(THREE,{lite:qualityLevel==='low',
  compile:o=>typeof renderer.compileAsync==='function'&&!graphicsDown?renderer.compileAsync(o,camera,scene):null}):null;
function dressRig(o){if(SURV)SURV.dress(o.avatar,RIGS.indexOf(o));}
const rigDressed=o=>!!(o&&o.avatar.userData.dressed&&o.avatar.userData.dressed.ready);
// A partner's pose in seat i of vehicle v: the driver drives, a rider whose eyes ride high (a pickup bed) kneels up.
function seatPose(v,i){if(i===0)return 'drive';const K=VEH&&VEH.KINDS[v.kind],e=K&&K.eyes?K.eyes[i]:0;return e>1?'kneel':'sit';}
function makeRig(){
  const avatar=HollowVisuals.makeSurvivor(THREE);avatar.visible=false;scene.add(avatar);const rig=avatar.userData;
  // A partner's torch and muzzle lights hang in the scene, not in the avatar: three.js leaves out the lights under a
  // hidden object, and a change in the set of lights rebuilds every material at once (seconds on a big level). So a
  // partner going down, escaping or being watched never touches the lights; placeRigLights follows the avatar, and
  // they go on and off only at the start and end of a round (rigLights). A rig made mid-round lights up from the next.
  const spot=physical(new THREE.SpotLight(0xfff1d6,0,22,0.42,0.55),5,0.5);scene.add(spot);
  const tgt=new THREE.Object3D();scene.add(tgt);spot.target=tgt;
  const flash=physical(new THREE.PointLight(0xffb060,0,10),5,1);scene.add(flash);
  const [labelCv]=cv(256,64),labelTex=new THREE.CanvasTexture(labelCv);
  const label=new THREE.Sprite(new THREE.SpriteMaterial({map:labelTex,transparent:true,depthWrite:false,fog:false}));label.scale.set(0.9,0.225,1);label.position.y=2.12;avatar.add(label);
  const o={avatar,spot,tgt,flash,muzzle:null,label,labelTex,labelCv,weapon:-1,owner:null,grave:makeGrave(labelTex)};setAvatarWeapon(o,0);
  spot.visible=false;flash.visible=false;RIGS.push(o);return o;
}
function setAvatarWeapon(o,i){
  if(i===o.weapon)return;o.weapon=i;o.avatar.userData.setWeapon(i);
  o.muzzle=o.avatar.userData.weapons[i]||o.avatar.userData.weapons[0];
}
// The partner's torch beam and muzzle flash, moved to where the avatar holds them (in the scene: see makeRig).
function placeRigLights(o){
  if(!(o.spot.userData.level>0)&&!(o.flash.userData.level>0))return;
  o.avatar.updateWorldMatrix(true,true);const torch=o.avatar.userData.torch;
  torch.localToWorld(o.spot.position.set(0,0,-0.06));torch.localToWorld(o.tgt.position.set(0.1,-0.25,-6));
  if(o.muzzle)o.muzzle.localToWorld(o.flash.position.copy(o.muzzle.userData.muzzlePosition));
}
function setAvatarName(o,n){const x=o.labelCv.getContext('2d');x.clearRect(0,0,256,64);x.font='30px "Special Elite",monospace';x.textAlign='center';x.textBaseline='middle';
  x.fillStyle='rgba(0,0,0,.55)';const w=Math.min(250,x.measureText(n).width+24);x.fillRect(128-w/2,12,w,40);x.fillStyle='#9fc1ff';x.fillText(n,128,33);o.labelTex.needsUpdate=true;}
function claimRig(r){if(r.rig)return r.rig;const o=RIGS.find(o=>!o.owner)||makeRig();o.owner=r.peer;r.rig=o;r.lastNm='';r.dnLabel='';dressRig(o);return o;}
function releaseRig(r){if(!r.rig)return;r.rig.owner=null;r.rig.avatar.visible=false;r.rig.avatar.rotation.x=0;if(r.rig.downRing)r.rig.downRing.visible=false;r.rig.grave.visible=false;setLight(r.rig.spot,0);setLight(r.rig.flash,0);r.rig=null;}
function rigLights(on){for(const o of RIGS){o.spot.visible=on&&TORCH;o.flash.visible=on&&qualityLevel!=='low';if(!on){o.avatar.visible=false;o.grave.visible=false;}}if(!on)myGrave.visible=false;}
const avatar=makeRig().avatar;
// QA stand-ins for screenshots and checks: partner rigs in their rigged bodies, posed and driven from here each frame.
// survivor({rig, x, y, z, yaw, pitch, turn, vx, vz, crouch, run, aim, reload, down, carried, seat, revive, carrying,
// dead, weapon}) shows rig `rig` (0 by default) and merges the input; survivor({rig, hide: true}) or survivor(false)
// hides it (or all); survivor() reports the body (HollowSurvivors.describe) and the files.
const qaSurvivors=new Map();
function survivorQA(cmd){
  if(cmd===false){for(const i of qaSurvivors.keys())if(!RIGS[i].owner)RIGS[i].avatar.visible=false;qaSurvivors.clear();return null;}
  const i=cmd&&Number.isInteger(cmd.rig)?Math.max(0,Math.min(3,cmd.rig)):0;
  while(RIGS.length<=i)makeRig();
  const o=RIGS[i];
  if(cmd&&cmd.hide){qaSurvivors.delete(i);if(!o.owner)o.avatar.visible=false;return null;}
  if(cmd&&typeof cmd==='object'){dressRig(o);qaSurvivors.set(i,{...(qaSurvivors.get(i)||{}),...cmd});}
  // bench: n full steps of this body's animation timed here (ms per step: its CPU cost per partner per frame in view).
  let bench=null;if(cmd&&cmd.bench>0){const q=qaSurvivors.get(i)||{},n=Math.min(2000,cmd.bench|0),c=o.avatar.userData.dressed;if(c)c.always=true;
    const t0=performance.now();for(let k=0;k<n;k++)o.avatar.userData.animate(q,1/60);bench=(performance.now()-t0)/n;if(c)c.always=false;}
  return {...(window.HollowSurvivors?HollowSurvivors.describe(o.avatar):{ready:false}),visible:o.avatar.visible,files:SURV?SURV.snapshot():null,bench};
}
function survivorQATick(dt){
  for(const [i,q] of qaSurvivors){const o=RIGS[i];if(o.owner)continue;
    o.avatar.visible=true;o.avatar.position.set(q.x||0,q.y||0,q.z||0);o.avatar.rotation.set(0,q.yaw||0,0);
    if(Number.isInteger(q.weapon))setAvatarWeapon(o,q.weapon);
    o.avatar.userData.animate(q,dt);}
}
const survivorSnapshot=()=>SURV?{...SURV.snapshot(),partners:RIGS.filter(o=>o.owner).map(o=>HollowSurvivors.describe(o.avatar))}:null;
// The local survivor's own grave, seen from a partner's eyes while waiting to be brought back.
const myGraveLabel={labelCv:cv(256,64)[0]};myGraveLabel.labelTex=new THREE.CanvasTexture(myGraveLabel.labelCv);
const myGrave=makeGrave(myGraveLabel.labelTex);let myGraveName='';

function sStepAt(x,z,vol){if(!AC||samples?.at('steps',stepSound(isEclipse()?'grass':ownWorld()?'stone':stepKind()),x,.1,z,{gain:vol*4,rate:samples.rand(.93,1.07),ref:1.8,priority:0}))return;const n=AC.currentTime,p=makePanner(1.8,1.2);setPos(p,x,0.1,z);const s=noiseSrc(),f=AC.createBiquadFilter(),g=AC.createGain();
  f.type='lowpass';f.frequency.value=rnd(380,700);s.connect(f);f.connect(g);g.connect(p);env(g,n,0.006,vol,0.13);s.start(n,Math.random());s.stop(n+0.2);}

// Voice chat for the room (voice.js): it lives as long as the room does, through lobby, floors, pause and spectating.
const voiceChat=window.HollowVoice?HollowVoice.create({notify:t=>{showMsg(t,3.5);if(state==='menu')coopErr(t);}}):null;
async function initNet(){
  try{NET.room=await claude.use('room');}catch(e){NET.room=null;}
  NET.roomState=NET.room?'ok':'none';
}
function coopErr(t){$('coopErr').textContent=t||'';}
async function openCoop(){
  state='menu';showScreen('coop');coopErr('');
  {const kept=NET.g?null:savedRoom(),b=$('coopRejoin');b.hidden=!kept||!kept.away;if(kept)b.textContent=`Rejoin ${kept.code}`;}
  if(NET.roomState!=='ok'){coopErr('Connecting…');await initNet();coopErr('');}
  if(NET.g){$('coopChoose').hidden=true;$('coopLobby').hidden=false;renderLobby();}
  else{$('coopChoose').hidden=false;$('coopLobby').hidden=true;}
  if(NET.roomState==='none')coopErr('Can’t reach the game server. Check your internet connection and reload the page.');
}
function randCode(){const a='abcdefghjkmnpqrstuvwxyz23456789';let c='';for(let i=0;i<4;i++)c+=a[Math.floor(Math.random()*a.length)];return c;}
function dropRemotes(){for(const r of REMOTES.values())releaseRig(r);REMOTES.clear();NET.spect=null;NET.watched=null;NET.pts=[];NET.ptsKey='';}
async function joinRoom(code,role){
  if(!NET.room){coopErr('Can’t reach the game server. Check your connection and try again.');return false;}
  if(NET.joining||NET.g)return false;
  // A room left within the hour is taken up again with the floor reached. Whoever hosted before comes back as a guest:
  // the room has carried on under another host, or, if it emptied, the first one back takes it over (hostCheck).
  const kept=savedRoom(),back=kept&&kept.code===code&&kept.away?kept:null;if(back)role='guest';
  const joinToken=++NET.joinToken;NET.joining=true;$('coopCreate').disabled=true;$('coopJoinForm').querySelector('button').disabled=true;
  coopErr(role==='host'?'Opening a game…':'Joining…');
  try{const joined=await NET.room.join('hollow-'+code);if(joinToken!==NET.joinToken){await joined.leave();return false;}NET.g=joined;}
  catch(e){if(joinToken===NET.joinToken){NET.g=null;coopErr(e&&e.code==='limit_reached'?'That game is full.':e&&e.code==='not_permitted'?'The game server refused the connection.':'Couldn’t connect. Try again in a moment.');}return false;}
  finally{if(joinToken===NET.joinToken){NET.joining=false;$('coopCreate').disabled=false;$('coopJoinForm').querySelector('button').disabled=false;}}
  NET.code=code;NET.role=role;NET.gen=0;NET.inGame=false;NET.joinT=performance.now();dropRemotes();
  NET.cp=null;NET.retry=back?back.cp:null;NET.returning=!!back;NET.startFl=back?back.sf:0;
  NET.ht=role==='host'?1:0;NET.hostHt=0;NET.hostAcks=null;NET.hostSf=0;NET.hadHost=false;NET.knownRoom=role==='host'||!!(kept&&kept.code===code);NET.pendingAdvance=null;clearTimeout(NET.hostCheckT);NET.hostCheckT=null;NET.hostlessT=0;
  saveCoop(code,role);rememberRoom(false);
  NET.g.presence({v:4,nm:(playerName||'Guest').slice(0,18),role,ht:NET.ht,ph:'lobby',gn:0}).catch(()=>{});
  NET.unsubs.push(NET.g.onPeers(onPeers,()=>{coopErr('The connection to the game was lost.');if(NET.inGame&&!NET.over)coopShowEnd('Connection lost','Your connection was interrupted. Return to the menu to reconnect.',true);}));
  NET.unsubs.push(NET.g.on('s',onFast));
  NET.unsubs.push(NET.g.on('e',onEclipseFrame),NET.g.on('h',onEclipseHits),NET.g.on('fl',onFlare),NET.g.on('gr',onOrdnance),NET.g.on('vh',onVehicle),NET.g.on('vd',onHullBlow),NET.g.on('bm',onBloodMoon));
  NET.unsubs.push(NET.g.on('o',onOssuaryFrame),NET.g.on('oh',onOssuaryHits));
  NET.unsubs.push(NET.g.on('wx',onWeatherFrame));
  NET.unsubs.push(NET.g.on('hf',onHeartFrame),NET.g.on('hx',onHeartHits));
  NET.unsubs.push(NET.g.on('cf',onCityFrame),NET.g.on('cx',onCityHits));
  NET.unsubs.push(NET.g.on('nm',onNemFrame),NET.g.on('nh',onNemHit));
  voiceChat?.attach(NET.g);
  coopErr('');$('coopChoose').hidden=true;$('coopLobby').hidden=false;$('coopCode').textContent=code;
  renderLobby();
  if(role==='guest')setTimeout(()=>{if(joinToken===NET.joinToken&&NET.g&&NET.role==='guest'&&!hostRemote()&&!NET.hadHost&&!NET.knownRoom)coopErr('No game found with that code yet. Check the code, or wait for the host to open it.');},7000);
  return true;
}
async function leaveRoom(){
  ownEnd();
  rememberRoom(true);saveCoop(null);
  NET.joinToken++;NET.joining=false;clearTimeout(NET.hostCheckT);NET.hostCheckT=null;$('coopCreate').disabled=false;$('coopJoinForm').querySelector('button').disabled=false;
  voiceChat?.detach();
  NET.unsubs.forEach(u=>{try{u();}catch(e){}});NET.unsubs=[];
  const oldRoom=NET.g;
  NET.g=null;NET.inGame=false;NET.role=null;dropRemotes();rigLights(false);
  if(oldRoom){try{await oldRoom.leave();}catch(e){}}
}
function onPeers(ch){
  const peers=ch.peers;const me=peers.find(p=>p.sameTab);if(me)NET.myPeer=me.peer;
  const others=peers.filter(p=>!p.sameTab&&p.presence&&(p.presence.role==='host'||p.presence.role==='guest'));
  let list;
  // Two hosts at once (a handoff that crossed a rejoin): the later term keeps the room, the other becomes a guest.
  if(NET.role==='host'){const rival=pickHost(others);if(rival&&NET.myPeer&&hostBeats(rival,{peer:NET.myPeer,presence:{ht:NET.ht}}))demoteHost();}
  if(NET.role==='host'){
    // The host admits up to three guests, oldest first, and tells everyone who is in.
    const keep=others.filter(p=>p.presence.role==='guest'&&REMOTES.has(p.peer)),fresh=others.filter(p=>p.presence.role==='guest'&&!REMOTES.has(p.peer));
    list=[...keep,...fresh].slice(0,MAX_GUESTS);
    const key=list.map(p=>p.peer).join(',');if(key!==NET.ptsKey){NET.ptsKey=key;NET.pts=list.map(p=>p.peer);if(NET.g)NET.g.presence({pts:NET.pts}).catch(()=>{});}
  }else{
    const host=pickHost(others);
    if(host){
      NET.hadHost=true;NET.hostlessT=0;clearTimeout(NET.hostCheckT);NET.hostCheckT=null;
      const pts=Array.isArray(host.presence.pts)?host.presence.pts.filter(id=>typeof id==='string').slice(0,MAX_GUESTS):null;
      NET.pts=pts||[];
      if(pts&&NET.myPeer&&pts.length>=MAX_GUESTS&&!pts.includes(NET.myPeer)){list=[];coopErr('That game already has four players.');}
      else list=[host,...others.filter(p=>p.presence.role==='guest'&&(!pts||pts.includes(p.peer)))];
    }else{
      // No host (it left, or the room emptied and we are the first back): the partners already here stay, and the
      // next in line takes the room over in a moment (hostCheck).
      list=others.filter(p=>p.presence.role==='guest'&&(REMOTES.has(p.peer)||NET.pts.includes(p.peer))).slice(0,MAX_GUESTS);
      scheduleHostCheck();
    }
  }
  const ids=new Set(list.map(p=>p.peer));
  for(const r of [...REMOTES.values()])if(!ids.has(r.peer)){const was=r.present;r.present=false;releaseRig(r);REMOTES.delete(r.peer);if(NET.spect===r.peer)NET.spect=null;if(was)partnerLeft(r);}
  for(const p of list)readRemote(p.peer,p.presence);
  voiceChat?.roster(partners().map(r=>({peer:r.peer,name:r.nm})));
  if(!NET.inGame)renderLobby();
}
/* ---------- host handoff ----------
   The host runs the creatures, the level and the room's shared state. When the host leaves, the room does not close:
   the next guest in line (the order the host admitted them, then peer id) becomes the host on the spot and the round
   carries on from what every guest already mirrors. Anyone can then join the code, and whoever left can come back. */
const hostTerm=p=>Math.floor(finiteNumber(p.presence&&p.presence.ht,1,1,1e6));
const hostBeats=(a,b)=>hostTerm(a)!==hostTerm(b)?hostTerm(a)>hostTerm(b):a.peer<b.peer;
function pickHost(list){let best=null;for(const p of list)if(p.presence.role==='host'&&(!best||hostBeats(p,best)))best=p;return best;}
// Who takes over: everyone still here works this out the same way, so exactly one steps up.
function hostHeir(){
  const order=id=>{const i=NET.pts.indexOf(id);return i<0?99:i;};
  const ids=[NET.myPeer,...partners().filter(r=>r.role==='guest').map(r=>r.peer)].filter(Boolean);
  ids.sort((a,b)=>order(a)-order(b)||(a<b?-1:a>b?1:0));
  return ids[0]||null;
}
function scheduleHostCheck(){
  if(NET.hostCheckT||NET.role!=='guest'||!NET.g)return;
  if(!NET.hostlessT)NET.hostlessT=performance.now();
  // Right after a host leaves the room the next in line steps up at once; on joining an empty room, a moment's wait
  // first in case its host is still arriving.
  NET.hostCheckT=setTimeout(hostCheck,NET.hadHost?400:1500);
}
function hostCheck(){
  NET.hostCheckT=null;
  if(!NET.g||NET.role!=='guest'||hostRemote())return;
  // Only a room that had a host, or one this device was in before, is taken over: a mistyped code still says so.
  if(!NET.hadHost&&!NET.knownRoom)return;
  // The heir steps up; anyone else waits, and steps up anyway if nobody has after a few seconds (an older page).
  if(hostHeir()===NET.myPeer||performance.now()-NET.hostlessT>6000)promoteHost();
  else scheduleHostCheck();
}
function promoteHost(){
  if(NET.role!=='guest'||!NET.g)return;
  NET.role='host';NET.ht=Math.max(NET.hostHt,1)+1;NET.hadHost=true;NET.hostlessT=0;NET.ptsKey='';
  NET.startFl=NET.hostSf||NET.startFl||0;saveCoop(NET.code,'host');rememberRoom(false);
  // The next round starts where the last host's did (the town, or the level picked).
  if(NET.startFl&&$('coopFloor'))$('coopFloor').value=String(NET.startFl);
  // Carry on from the last host: each guest's actions it handled, and the hits on the creatures it already counted.
  for(const r of REMOTES.values())if(r.role==='guest'){r.actionAck=Math.max(r.actionAck,Math.floor(finiteNumber(NET.hostAcks&&NET.hostAcks[r.peer],0,0)));r.grants=[];
    r.dmApplied=Array.from({length:MAX_MON},(_,i)=>Number(r.dm[i])||0);}
  // What this guest asked the last host for and never heard back about is let go (a door, a pickup: press again).
  NET.actions=[];for(const item of [...ammoBoxes,...roomLoot,...laserPickups])item.pending=false;
  NET.monSig.fill('');NET.monSame.fill(0);NET.slowKey='';
  if(NET.inGame){
    const w=levelWorld();if(w){w.guest?.(false);w.adopt?.(NET.myPeer);}
    // A shot of ours to its head that the last host never counted is ours to count now.
    if(nemNet)nemesisHeadsFrom(NEM_ME,NET.nk);
    // The Follower slips away while it changes hands, and comes back on this machine's brain.
    if(nemBrain&&nemNet){if(nemNet.phase==='dead')nemBrain.state.visible=nemNet.visible;else{nemBrain.banish(12);nem.g.visible=false;}nemNet=null;}
  }
  NET.g.presence({role:'host',ht:NET.ht,dm:null,nk:null,actions:null,gk:null}).catch(()=>{});
  onPeers({peers:NET.g.peers()});
  sendNet(true);
  if(state==='descend'&&NET.pendingAdvance){const a=NET.pendingAdvance;NET.pendingAdvance=null;const next=FLOOR_LIST[a.to],seed=LEVELS.seed(a.to)||1+Math.floor(Math.random()*2e9),gen=NET.gen+1;
    transition(next.code,next.name,a.note,()=>startCoopRound(seed,gen,a.to,coopCarry(),a.back?'back':'start'),a.label);}
  else if(state==='coopEnd'){$('ceAgain').hidden=false;$('ceAgain').textContent=resumable(NET.retry)?`Retry ${FLOOR_LIST[NET.retry.floor].code}`:'Again';$('ceWait').textContent=anyPartner()?'You host now.':'You host now. The room stays open.';}
  else if(NET.inGame&&!NET.over)hud.banner('YOU HOST',{tone:'info',kicker:'The room stays open',duration:3.5});
  if(!NET.inGame){renderLobby();coopErr('You host now.');}
}
function demoteHost(){
  if(NET.role!=='host'||!NET.g)return;
  NET.role='guest';NET.ht=0;NET.pts=[];NET.ptsKey='';saveCoop(NET.code,'guest');
  NET.g.presence({role:'guest',ht:0,pts:null}).catch(()=>{});
  if(NET.inGame)levelWorld()?.guest?.(true);
}
function readRemote(peer,pr){
  let r=REMOTES.get(peer);if(!r){r=newRemote(peer);REMOTES.set(peer,r);}
  const was=r.present,wasRole=r.role;r.present=true;claimRig(r);r.role=pr.role==='host'?'host':'guest';
  r.nm=String(pr.nm||'Partner').slice(0,18);if(r.nm!==r.lastNm){r.lastNm=r.nm;setAvatarName(r.rig,r.nm);}
  // rd: the vehicle and seat this partner holds, if any.
  r.rd=Array.isArray(pr.rd)&&Number.isInteger(pr.rd[0])&&Number.isInteger(pr.rd[1])&&pr.rd[1]>=0&&pr.rd[1]<8?[pr.rd[0],pr.rd[1]]:null;
  r.gn=Math.floor(finiteNumber(pr.gn,0,0,1e9));r.al=pr.al===0?0:1;r.out=pr.out===2?2:pr.out?1:0;r.ph=typeof pr.ph==='string'?pr.ph:'';
  if(STORE&&vehicles)ridesFrom(r,pr.vb);
  const q=r.raw;
  // ts: the sender's clock when this state was written (ms). Pose frames (onFast) run ahead of it: the pose here is
  // read only if it is the newer one. A partner on an older build sends no ts, and its arrival time stands in.
  const fresh=pr!==r.lastPr;r.lastPr=pr;
  const pts=Number.isFinite(pr.ts)?pr.ts/1000:fresh?performance.now()/1000:-1;
  if(Array.isArray(pr.p)&&pts>r.ts){q.x=finiteNumber(pr.p[0],q.x,...spanX());q.z=finiteNumber(pr.p[1],q.z,...spanZ());q.yaw=finiteNumber(pr.p[2],q.yaw);q.pitch=finiteNumber(pr.p[3],q.pitch,-1.35,1.35);q.torch=!!pr.p[4];q.run=!!pr.p[5];q.y=finiteNumber(pr.p[6],0,0,H);q.crouch=!!pr.p[7];q.hidden=!!pr.p[8];q.health=finiteNumber(pr.p[9],100,0,100);q.weapon=Math.floor(finiteNumber(pr.p[10],0,0,weaponDefs.length-1));q.reload=!!pr.p[11];q.aim=!!pr.p[12];
    r.sh=finiteNumber(pr.sh,0,0);notePose(r,pts);}
  // ff: the damage this partner's shots have done to each of the others, keyed by peer
  r.ff=pr.ff&&typeof pr.ff==='object'&&NET.myPeer?finiteNumber(pr.ff[NET.myPeer],0,0):0;r.tk=Array.isArray(pr.tk)?pr.tk.filter(i=>Number.isInteger(i)&&i>=0&&i<ammoBoxes.length):[];
  r.lk=Array.isArray(pr.lk)?pr.lk.filter(i=>Number.isInteger(i)&&i>=0&&i<laserPickups.length):[];
  // rv: how many times this partner has revived each of the others; rg, rp: whom they are reviving now, and how far (tenths)
  r.rv=pr.rv&&typeof pr.rv==='object'&&NET.myPeer?finiteNumber(pr.rv[NET.myPeer],0,0):0;readDown(r,pr);r.rg=typeof pr.rg==='string'?pr.rg:'';r.rp=Math.floor(finiteNumber(pr.rp,0,0,10));
  if(NET.inGame&&r.gn===NET.gen&&r.ph==='play')mergeVisited(pr.vm);
  if(Array.isArray(pr.lb)&&pr.lb.length>=3)r.lb=[Math.floor(finiteNumber(pr.lb[0],0,0,1e6)),finiteNumber(pr.lb[1],0,...spanX()),finiteNumber(pr.lb[2],0,...spanZ()),finiteNumber(pr.lb[3],0,0,H)];
  // A guest's hits and requests: the host acts on them; every guest keeps them too, to carry on if it takes over.
  if(r.role==='guest'){const nk=Array.isArray(pr.nk)&&typeof pr.nk[0]==='string'&&pr.nk[0].length<=16?pr.nk:['',0];r.nkBy=nk[0];r.nk=Math.floor(finiteNumber(nk[1],0,0,1e6));r.dm=Array.isArray(pr.dm)?pr.dm.slice(0,MAX_MON).map(v=>finiteNumber(v,0,0)):[];r.actions=Array.isArray(pr.actions)?pr.actions.slice(0,32):[];
    r.gk=Math.floor(finiteNumber(pr.gk,0,0));if(r.grants.length)r.grants=r.grants.filter(g=>g.n>r.gk);}
  if(NET.role==='guest'&&r.role==='host'){NET.hostHt=hostTerm({presence:pr});NET.hostAcks=pr.acks&&typeof pr.acks==='object'?pr.acks:null;NET.hostSf=Math.floor(finiteNumber(pr.sf,0,0,FLOOR_LIST.length-1));
    if(was&&wasRole==='guest'){showMsg(`${r.nm} · host`,2.5);if(state==='coopEnd'&&pr.ph!=='play')$('ceWait').textContent=`Waiting for ${r.nm} to start another round.`;}}
  if(NET.role==='guest'&&r.role==='host'){if(!Array.isArray(pr.mon))r.mon=null;else if(pts>=r.monTs)readMon(r,pr.mon,pts);r.mc=Math.floor(finiteNumber(pr.mc,0,0,MAX_MON));r.el=finiteNumber(pr.el,0,0,7200);
    // host started (or restarted) a round we're not in yet
    const remoteSeed=finiteNumber(pr.seed,0,0,2147483647);
    // Wait for the host to admit this guest before starting, so late joiners
    // receive their own spawn slot instead of overlapping the first guest.
    // fl: the host's floor. A guest still in the run (on the floor before, or waiting on its card) carries their kit down.
    const remoteFloor=Math.floor(finiteNumber(pr.fl,0,0,FLOOR_LIST.length-1));
    if(pr.ph==='play'&&r.gn>NET.gen&&remoteSeed&&NET.myPeer&&NET.pts.includes(NET.myPeer)){
      const retry=resumable(NET.retry)&&remoteFloor===NET.retry.floor&&(state==='coopEnd'||state==='descend'||!NET.inGame)?retryCarry(NET.retry):null,back=pr.ar===1;
      // sf: the floor the host started this run on (the level picker); anyone may join a run there with a fresh kit.
      // Anyone who joins the code mid-run (back after leaving, or new) comes in on the floor being played with its kit.
      const fresh=remoteFloor?startCarry(remoteFloor):null;
      // ar: the host's group came back from the level after (the guest who went back with them carries their kit back).
      const carry=retry||(NET.inGame&&state!=='coopEnd'&&(remoteFloor===nextFloor(floor)||back&&remoteFloor===prevFloor(floor))?coopCarry():null)||fresh;
      // Only someone who came up through the floors before may enter a later one. A late join or a refresh on a
      // later floor waits in the lobby for the next run, which starts on the first floor.
      if(!remoteFloor||carry)startCoopRound(remoteSeed,r.gn,remoteFloor,carry,back&&carry?'back':'start');
      else coopErr(`The run is on ${FLOOR_LIST[remoteFloor].code} · ${FLOOR_LIST[remoteFloor].name}. You join at the start of the next run.`);}
    if(r.gn===NET.gen&&NET.inGame){
      const ack=pr.acks&&typeof pr.acks==='object'&&NET.myPeer?Number(pr.acks[NET.myPeer])||0:0;
      if(Array.isArray(pr.doors))pr.doors.forEach((v,i)=>{const d=roomDoors[i];if(!d||!Array.isArray(v))return;d.health=Math.max(0,Math.min(100,Number(v[2])||0));
        if(d.guess){if(d.guess>ack)return;d.guess=0;}d.open=!!v[0];d.locked=!!v[1];});
      if(Array.isArray(pr.fuses))for(const l of roomLoot)if(l.type==='fuse'&&pr.fuses.includes(l.id)){l.taken=true;l.g.visible=false;}
      if(Array.isArray(pr.loot))for(const l of roomLoot)if(pr.loot.includes(l.id)){l.taken=true;l.g.visible=false;}
      const grants=pr.grants&&typeof pr.grants==='object'&&NET.myPeer?pr.grants[NET.myPeer]:null;
      if(Array.isArray(grants))for(const grant of grants){if(grant&&typeof grant.id==='string'&&!NET.claimed.has(grant.id)&&['ammo','medical','supplies','laser'].includes(grant.type)){NET.claimed.add(grant.id);rewardLoot(grant.type);sPickup();}}
      fuses=roomLoot.filter(l=>l.type==='fuse'&&l.taken).length;exitPowered=!!pr.power;
            if(fresh)exitRelease=finiteNumber(pr.release,exitPowered?FLOOR().release:0,0,FLOOR().release);exitOpen=exitPowered&&pr.exitOpen===1;
      NET.ackSeen=ack;NET.actions=NET.actions.filter(a=>a.n>ack);for(const item of [...ammoBoxes,...roomLoot,...laserPickups])if(item.pending&&item.pending<=ack)item.pending=false;
    }
    if(pr.ph==='lobby'&&NET.inGame&&state==='coopEnd'){$('ceWait').textContent=`Waiting for ${r.nm} to start another round.`;}
  }
  if(!was){r.lastSh=r.sh;r.lastLb=r.lb[0];r.ffApplied=r.ff;r.rvApplied=r.rv;if(NET.inGame)showMsg(`+ ${r.nm}`,2);}
}
function partnerLeft(r){
  if(NET.inGame&&state!=='coopEnd'){
    // The host leaving ends nothing: the next in line takes the room over (hostCheck) and the round goes on.
    showMsg(`− ${r.nm}`,2);
  }else if(NET.inGame&&state==='coopEnd'&&NET.role==='guest'&&r.role==='host'){$('ceWait').textContent=`${r.nm} left. The room stays open.`;}
}
// A partner is ready in the lobby once their presence arrives and they are not still finishing a round.
const remoteReady=r=>r.present&&r.ph!=='play';
function renderLobby(){
  if(!NET.g)return;
  const ul=$('coopPlayers');ul.textContent='';
  const add=(name,tag)=>{const li=document.createElement('li');li.textContent=name;const sp=document.createElement('span');sp.textContent=tag;li.appendChild(sp);ul.appendChild(li);};
  add(playerName||'Guest',NET.role==='host'?'host':'');
  const list=partners().sort((a,b)=>(b.role==='host')-(a.role==='host'));
  for(const r of list)add(r.nm,(r.role==='host'?'host ':'')+(remoteReady(r)?'✓':'…'));
  if(!hostRemote()&&NET.role==='guest'){const li=document.createElement('li');li.style.color='var(--ash)';li.textContent='…';ul.appendChild(li);}
  else if(1+list.length<4){const li=document.createElement('li');li.style.color='var(--ash)';li.textContent='…';ul.appendChild(li);}
  $('coopStartRow').hidden=NET.role!=='host';
  const resume=resumable(NET.retry)?FLOOR_LIST[NET.retry.floor]:null;
  $('coopStart').textContent=resume?`Resume ${resume.code}`:'Start';$('coopFloor').parentElement.hidden=!!resume;
  $('coopStart').disabled=!(list.length&&list.every(remoteReady));
  // The town as a night of its own can be started alone while nobody has joined.
  if(cityPicked()&&!resume){$('coopStart').textContent=list.length?'Start':'Start alone';$('coopStart').disabled=!list.every(remoteReady);}
  const host=hostRemote();
  if(NET.role==='guest'&&host&&!NET.inGame)coopErr(`Connected. Waiting for ${host.nm} to start the game.`);
}
const cityPicked=()=>CITY_INDEX>=0&&!resumable(NET.retry)&&pickedFloor('coopFloor')===CITY_INDEX;
function hostStart(){
  if(NET.role!=='host')return;
  // Who is alive?: the town, everyone in the room (or alone, while nobody has joined yet).
  if(cityPicked()){
    if(!anyPartner()){leaveRoom().then(()=>{newGameAt(CITY_INDEX);showScreen(null);lock();});return;}
    const seed=1+Math.floor(Math.random()*2e9);NET.startFl=CITY_INDEX;startCoopRound(seed,NET.gen+1,CITY_INDEX,startCarry(CITY_INDEX));return;
  }
  if(!anyPartner())return;
  const seed=1+Math.floor(Math.random()*2e9),c=NET.retry;
  // Everyone fell: back to the start of that floor, each with what they carried onto it. Otherwise a new run from B1.
  if(resumable(c)){const f=FLOOR_LIST[c.floor],back=c.arrive==='back',again=HollowLevels.create(FLOOR_LIST.length,ROUTE);again.load(c.levels);
    transition(f.code,f.name,back?'Back to where you came onto this level, with what you carried.':'Back to the start of the floor, with what you carried down.',()=>startCoopRound(again.seed(c.floor)||seed,NET.gen+1,c.floor,retryCarry(c),back?'back':'start'));return;}
  // A new run: B1, or the floor the host picked, everyone with the guns found above it.
  const fl=pickedFloor('coopFloor');NET.startFl=fl;
  startCoopRound(seed,NET.gen+1,fl,startCarry(fl));
}
// The floor's checkpoint as a carry: the kit, score and time each survivor had on arriving.
function retryCarry(c){return {kit:copyKit(c.kit),score:{...c.score},elapsed:c.elapsed,levels:c.levels||null};}
// A co-op run goes down through every floor like a solo one: once everyone on a floor is out or down and at least one
// survivor got out, the whole group goes on to the next floor together. Each survivor carries their own kit and the
// run's score; one who fell comes round on the next floor with at least half health.
function coopCarry(){
  if(!NET.carry){const kit=currentKit();if(STORE)kit.health=100;else if(!NET.myOut)kit.health=Math.max(kit.health,50);NET.carry={kit,score:runScore()};}
  return NET.carry;
}
// dir: 1 on to the next level, -1 back to the one before (everyone who got out went back the way they came).
function coopAdvance(dir=1){
  NET.over=true;LEVELS.remember(floor,snapshotLevel());
  const carry=coopCarry(),back=dir<0,to=back?prevFloor(floor):nextFloor(floor),next=FLOOR_LIST[to],from=FLOOR().exit;
  const way=back?backText(next):wayText(next);
  const note=`${way} ${NET.myOut?'Everything you carry comes with you.':'You come round with what you carried.'}`;
  const label=back?'Going back':wayLabel(next);
  if(NET.role==='host'){const seed=LEVELS.seed(to)||1+Math.floor(Math.random()*2e9),gen=NET.gen+1;transition(next.code,next.name,note,()=>startCoopRound(seed,gen,to,carry,back?'back':'start'),label);return;}
  // A guest waits on the card for the host's next floor (readRemote starts it when the host's new round arrives),
  // or takes the group there itself if it becomes the host meanwhile (promoteHost).
  NET.pendingAdvance={to,back,note,label};
  state='descend';releaseInput();stopAudio();
  $('descendCode').textContent=next.code;$('descendName').textContent=next.name;$('descendNote').textContent=note;
  $('descendWay').textContent=label;showScreen('descend');
}
// arrive: 'start' at the entrance, or 'back' just inside the way on (the group came back from the level after).
function startCoopRound(seed,gen,fl=0,carry=null,arrive='start'){
  initAudio();settleQuality();ownPause();
  NET.gen=gen;NET.seed=seed;NET.inGame=true;NET.over=false;NET.pendingAdvance=null;NET.myAl=true;NET.myOut=false;NET.myWay=1;NET.recorded=false;NET.shots=0;NET.nk=0;NET.nkSeen={};NET.ff={};NET.tk=[];NET.lk=[];NET.lb=[0,0,0,0];NET.dm=new Array(MAX_MON).fill(0);
  runToken++;$('ceRank').textContent='';
  rigLights(true);
  NET.actions=[];NET.actionSeq=0;NET.actionAck=0;NET.ackSeen=0;NET.claimed.clear();NET.spect=null;NET.watched=null;NET.rv={};NET.rvPeer=null;NET.rvT=0;NET.rvSeen='';
  for(const r of REMOTES.values()){r.rvApplied=r.gn===gen?r.rv:0;r.actions=[];r.actionAck=0;r.grants=[];r.gk=0;r.dmApplied=new Array(MAX_MON).fill(0);r.lastSh=r.gn===gen?r.sh:0;r.lastLb=r.gn===gen?r.lb[0]:0;r.ffApplied=r.gn===gen?r.ff:0;r.seen=false;r.track.reset();if(r.monTracks)for(const tr of r.monTracks)tr.reset();}
  NET.monSig.fill('');NET.monSame.fill(0);NET.slowKey='';
  // A new co-op run starts on B1 with the starting kit; each floor after it is entered with what was carried out.
  floor=Math.max(0,Math.min(FLOOR_LIST.length-1,fl|0));if(!floor&&arrive!=='back'&&!carry?.levels)carry=null;
  // A new run forgets the levels; a retry takes back the ones remembered when that floor was first reached.
  if(!carry){LEVELS.clear();dramaSeen.clear();}else if(carry.levels)LEVELS.load(carry.levels);
  if(!carry||carry.fresh)nemesisNewRun();
  NET.arrive=arrive==='back'?'back':'start';
  scoreBase=carry?{...carry.score}:{points:0,kills:0};NET.carry=null;checkpoint=null;sleepHint=false;wakeBannerT=wakeStingT=howlAt=-99;
  worldSeed=seed;worldArrive=arriveMode(NET.arrive);buildMazeSeeded(seed);resetSurvivor(wearOwned(carry?carry.kit:freshKit(),scoreBase.points));ownBegin();
  P.vel.set(0,0,0);P.velY=0;P.onGround=true;P.stamina=1;P.exhausted=false;camFX.reset();hitsReset();
  if(!carry){battery=1;elapsed=0;}else if(Number.isFinite(carry.elapsed))elapsed=carry.elapsed;danger=0;ambientT=14;$('flash').style.opacity=0;
  visited=new Uint8Array(W*W);
  // Survivors start around the pedestal: the host, then each guest in the order the host admitted them.
  const slot=NET.role==='host'?0:1+Math.max(0,NET.pts.indexOf(NET.myPeer)),at=[[-.85,-.8],[-.85,.8],[-1.65,-.4],[-1.65,.4]][Math.min(3,slot)];
  setHell();P.pos.set(PED.x+at[0],0,PED.z+at[1]);P.yaw=Math.PI/2;P.pitch=0;grace=tier().grace;
  const back=NET.arrive==='back',known=knownLevel();
  const hunters=known?Math.max(1,Math.ceil(coopHunters(1+partners().length)/2)):coopHunters(1+partners().length),sleepers=known?Math.ceil(FLOOR().sleepers/2):FLOOR().sleepers;
  if(back){const a=arrivalPoint(slot);P.pos.set(a.x,0,a.z);P.yaw=a.yaw;}
  if(isEclipse()){if(!back){const to=HollowEclipse.START;P.pos.set(to.x+at[1]*2,0,to.z-at[0]);P.yaw=to.yaw;}hideMonsters();monCount=0;}
  else if(isOssuary()){if(!back){const to=HollowOssuary.START;P.pos.set(to.x+at[1]*1.4,0,to.z+at[0]*.6);P.yaw=to.yaw;}hideMonsters();monCount=0;}
  else if(isHeart()){const to=HollowHeart.START;P.pos.set(to.x+at[1]*1.4,0,to.z+at[0]*.6);P.yaw=to.yaw;hideMonsters();monCount=0;}
  else if(isCity()){if(!back){const to=cityWorld.layout().START;P.pos.set(to.x+at[1]*1.6,0,to.z+at[0]*.8);P.yaw=to.yaw;}hideMonsters();monCount=0;}
  else if(NET.role==='host')spawnMonsters(hunters,sleepers,back?arrivalCell():[3,2]);else{hideMonsters();monCount=hunters;}
  readyNext();
  // This floor's checkpoint: if everyone falls on it, the group tries it again from here.
  NET.cp={floor,kit:currentKit(),score:{...scoreBase},elapsed,arrive:NET.arrive,levels:LEVELS.save()};NET.retry=null;rememberRoom(false);
  // The Gravekeeper fight is solo only: in co-op S2's gate opens on its crypt keys and release alone.
  if(boss){boss.act='gone';boss.g.visible=false;boss.dead=true;boss.spawned=false;}
  showBackMark();restoreLevel(known,back);
  showScore();
  if(droneGain)fadeTo(droneGain,0.07,1);
  nemesisEnter(NET.arrive);dramaIntro(NET.arrive);
  state='play';showScreen(null);lock();
  sendNet(true);
  if(NET.role==='guest'&&!IS_TOUCH&&document.pointerLockElement!==canvas)showMsg('Click',5);
}
// Each survivor records their own result once a run, when it ends: everyone fell, the last floor was escaped, or the
// host left. escaped means out through the last floor's gate.
function coopRecord(){
  if(NET.recorded)return;NET.recorded=true;
  const own=runScore(),mates=partners().filter(r=>r.gn===NET.gen);
  recordRun({mode:'coop',escaped:!!NET.myOut&&NET.myWay!==-1&&lastFloor(floor),time:elapsed,kills:own.kills,score:own.points,partner:(nameList(mates)||'Partner').slice(0,18)},'ceRank');
}
// how: 'out' through the way on, 'back' through the way in, or 'dead'.
function coopLocalDone(how){
  const cause=heartCause;heartCause='';
  if(how==='dead'&&state!=='caught'&&tryGoDown(cause||'hurt'))return;
  downDone(how);ownNote(true);
  NET.myAl=how!=='dead';NET.myOut=how==='out'||how==='back';NET.myWay=how==='back'?-1:1;
  mouseDown=false;setLight(spot,0);setLight(bounce,0);setLight(fpTorchLight,0);setLight(muzzleLight,0);
  torch.visible=false;gun.visible=false;gunOut=false;$('flash').style.opacity=0;
  sendNet(true);
  const mate=spectRemote();
  if(mate){state='spect';showMsg(mate.nm,3);}
  else coopFinish();
}
function hurtByPartner(d,r){
  if(!localInDanger()||P.hidden)return;
  takeDamage(d);damageT=Math.max(damageT,.9);
  {const dx=r.pos.x-P.pos.x,dz=r.pos.z-P.pos.z,dist=Math.max(.01,Math.hypot(dx,dz));camFX.punch((dx*Math.cos(P.yaw)-dz*Math.sin(P.yaw))/dist,.4);camFX.addTrauma(.35);}
  if(P.health<=0){mouseDown=false;stopAudio();if(state==='pause')showScreen(null);state='play';coopLocalDone('dead');
    return;}
  playerAudio?.hurt(d);
}
function coopFinish(){
  if(NET.over)return;
  const meOut=!!NET.myOut,mates=partners().filter(r=>r.gn===NET.gen),outs=mates.filter(r=>r.out),lost=mates.filter(r=>!r.out);
  // On if anyone went on; back if everyone who got out went back the way they came.
  const ahead=meOut&&NET.myWay!==-1||outs.some(r=>r.out===1),behind=meOut&&NET.myWay===-1||outs.some(r=>r.out===2);
  if(ahead&&!lastFloor(floor)){coopAdvance(1);return;}
  if(!ahead&&behind&&prevFloor(floor)>=0){coopAdvance(-1);return;}
  NET.over=true;
  // Everyone fell and nobody got out: the next round retries this floor (on B1 that is a new run anyway).
  NET.retry=!meOut&&!outs.length&&NET.cp&&NET.cp.floor===floor?NET.cp:null;
  let title,text;
  if(meOut&&mates.length&&!lost.length){title='Outside';text=`${mates.length>1?'You all':'You both'} made it out in ${fmtTime(elapsed)}. Behind you, something keeps walking.`;}
  else if(meOut){title='Outside';text=!mates.length?'You made it out alone.':outs.length?`You made it out with ${nameList(outs)}. ${nameList(lost)} didn’t.`:`You made it out. ${nameList(lost)} didn’t.`;}
  else if(outs.length){title='Left behind';text=`${nameList(outs)} made it out. You didn’t.`;}
  else{title=mates.length>1?'It found you all':'It found you both';text=(FLOOR().outdoor?'The night is quiet again.':'The corridors are quiet again.')+(resumable(NET.retry)?` You go back to the start of ${FLOOR().code} · ${FLOOR().name} together.`:'');}
  coopShowEnd(title,text,false);
}
function coopShowEnd(title,text,hostGone){
  state='coopEnd';NET.over=true;stopAudio();ownNote(true);coopRecord();
  if(droneGain)fadeTo(droneGain,0,2);
  $('ceTitle').textContent=title;$('ceTitle').className='title'+(title.startsWith('It found')||title.startsWith('Left')?' red':'');
  $('ceText').textContent=text;
  $('ceAgain').hidden=NET.role!=='host'||hostGone;
  if(hostGone){NET.retry=NET.cp;NET.returning=true;}
  $('ceAgain').textContent=resumable(NET.retry)?`Retry ${FLOOR_LIST[NET.retry.floor].code}`:'Again';
  const host=hostRemote();
  $('ceWait').textContent=hostGone?'':NET.role==='host'?(anyPartner()?'':'Everyone else left.'):`Waiting for ${host?host.nm:'the host'} to start another round.`;
  showScreen('coopEnd');try{document.exitPointerLock();}catch(e){}
  if(NET.role==='host'&&NET.g)NET.g.presence({ph:'lobby'}).catch(()=>{});
}
// A newer pose for partner r, stamped ts on their clock.
function notePose(r,ts){
  const q=r.raw;r.ts=ts;
  if(r.clock.observe(ts,performance.now()/1000))r.track.push(ts,q.x,q.z,q.yaw,q.y,q.pitch);
  if(!r.seen){r.pos.set(q.x,0,q.z);r.yaw=q.yaw;r.pitch=q.pitch;r.py=q.y;r.seen=true;}
}
// The host's creatures as of ts: [x, z, yaw, flags, hp] each. In a pose frame 0 stands for "as it was" (a body lying
// still, a creature standing): its last pose is kept, and noted again at ts so nothing is drawn sliding to it.
function readMon(r,list,ts){
  if(!r.mon)r.mon=new Array(MAX_MON).fill(null);
  if(!r.monTracks)r.monTracks=Array.from({length:MAX_MON},()=>HollowNet.createTrack({capacity:48}));
  r.monTs=ts;
  for(let i=0;i<MAX_MON;i++){
    const v=i<list.length?list[i]:null;
    if(Array.isArray(v)&&v.length>=4&&Number.isFinite(v[0])&&Number.isFinite(v[1])&&Number.isFinite(v[2])&&Number.isFinite(v[3]))
      r.mon[i]=[finiteNumber(v[0],0,-110,W*S+60),finiteNumber(v[1],0,-70,W*S+70),finiteNumber(v[2],0),Math.floor(v[3])&31,finiteNumber(v[4],0,-100,100)];
    else if(v!==0)r.mon[i]=null;
    const d=r.mon[i];if(d)r.monTracks[i].push(ts,d[0],d[1],d[2],0,0);
  }
}
// Pose frames: thirty a second from each survivor in a round, and with the host's, the creatures.
// [ts ms, round, x, z, yaw, pitch, y, bits (torch 1, run 2, crouch 4, hidden 8, reload 16, aim 32), health, weapon, shots, creatures?]
function onFast(d,peer){
  const r=REMOTES.get(peer);if(!r||!r.present||!Array.isArray(d)||d.length<11)return;
  const ts=Number(d[0])/1000;if(!Number.isFinite(ts)||ts<=r.ts||d[1]!==r.gn)return;
  const q=r.raw,b=d[7]|0;
  q.x=finiteNumber(d[2],q.x,...spanX());q.z=finiteNumber(d[3],q.z,...spanZ());q.yaw=finiteNumber(d[4],q.yaw);q.pitch=finiteNumber(d[5],q.pitch,-1.35,1.35);q.y=finiteNumber(d[6],0,0,H);
  q.torch=!!(b&1);q.run=!!(b&2);q.crouch=!!(b&4);q.hidden=!!(b&8);q.reload=!!(b&16);q.aim=!!(b&32);
  q.health=finiteNumber(d[8],100,0,100);q.weapon=Math.floor(finiteNumber(d[9],0,0,weaponDefs.length-1));r.sh=finiteNumber(d[10],0,0);
  notePose(r,ts);
  if(NET.role==='guest'&&r.role==='host'&&Array.isArray(d[11])&&ts>r.monTs)readMon(r,d[11],ts);
}
// Each partner's playout time for this frame (HollowNet clock): the moment on their clock that is drawn now.
function netClocks(){const now=performance.now()/1000;for(const R of REMOTES.values())R.rt=R.clock.time(now);}
const monFrame=m=>[r2(m.pos.x),r2(m.pos.z),r2(m.yaw),(m.state==='chase'?1:0)|(m.dead?2:0)|(m.stagger>0?4:0)|(m.state==='stalk'||m.state==='lurk'?8:0)|(m.dormant?16:0)|(m.roost?32:0)|(m.state==='search'?64:0)|(m.listenT>0?128:0),r2(m.hp)];
// Two streams. Pose frames (this survivor and, from the host, the creatures) go thirty times a second as passing
// events (onFast reads them). Everything else is state: sent when it changes and five times a second regardless, and
// kept by the server for anyone who joins late. Both carry ts, this machine's clock, so a receiver can order them and
// draw motion at the pace it happened rather than the pace it arrived.
function sendNet(force){
  if(!NET.g)return;
  const now=performance.now();if(!force&&now-NET.sendT<30)return;NET.sendT=now;
  const live=NET.inGame&&!NET.over,ts=Math.round(now);
  const p=[r2(P.pos.x),r2(P.pos.z),r2(P.yaw),r2(P.pitch),torchOn?1:0,P.running?1:0,r2(P.pos.y),P.crouching?1:0,P.hidden?1:0,Math.round(P.health),weaponIndex,reloadT>0?1:0,aiming&&!reloadT?1:0];
  const mon=NET.role==='host'?monsters.slice(0,monCount).map(monFrame):null;
  if(live){
    const f=[ts,NET.gen,p[0],p[1],p[2],p[3],p[6],p[4]|p[5]<<1|p[7]<<2|p[8]<<3|p[11]<<4|p[12]<<5,p[9],p[10],NET.shots];
    // A creature whose frame has not changed for eight frames running is sent as 0 until it does.
    if(mon)f.push(mon.map((v,i)=>{const sig=v.join();if(sig!==NET.monSig[i]){NET.monSig[i]=sig;NET.monSame[i]=0;return v;}if(NET.monSame[i]>=8)return 0;NET.monSame[i]++;return v;}));
    NET.g.emit('s',f);
  }
  const ff={};for(const id in NET.ff)ff[id]=r2(NET.ff[id]);
  const pk={gn:NET.gen,ph:live?'play':'lobby',al:NET.myAl===false?0:1,out:NET.myOut?(NET.myWay===-1?2:1):0,ff,tk:NET.tk.slice(0,32),lk:NET.lk.slice(0,16),lb:NET.lb};
  if(live)pk.vm=packVisited();
  pk.rd=live&&ride?[ride.id,ride.seat]:null;   // presence is a patch: null clears the seat once out
  if(STORE)pk.vb=live&&bought.length?boughtNow():null;
  if(NET.g.direct)pk.dl=NET.g.direct();
  if(Object.keys(NET.rv).length)pk.rv=NET.rv;
  if(live&&NET.rvPeer){const R=REMOTES.get(NET.rvPeer);pk.rg=NET.rvPeer;pk.rp=Math.min(9,Math.floor(NET.rvT/reviveTime(R)*10));}else{pk.rg='';pk.rp=0;}
  if(downRec){if(live)downPresence(pk);else{pk.dn=0;pk.cb='';pk.iv=0;pk.cr='';pk.cv=0;}}
  if(NET.role==='guest'){pk.dm=NET.dm.slice(0,MAX_MON).map(r2);pk.nk=[NEM_ME,NET.nk];pk.actions=NET.actions.slice(0,12);pk.gk=NET.ackSeen;}
  if(NET.role==='host'){pk.seed=NET.seed;pk.fl=floor;pk.ar=NET.arrive==='back'?1:0;pk.sf=NET.startFl||0;pk.mc=monCount;pk.pts=NET.pts;
    pk.doors=roomDoors.map(d=>[d.open?1:0,d.locked?1:0,Math.round(d.health)]);pk.fuses=roomLoot.filter(l=>l.type==='fuse'&&l.taken).map(l=>l.id);pk.power=exitPowered?1:0;pk.exitOpen=exitOpen?1:0;
    pk.loot=roomLoot.filter(l=>l.taken&&l.type!=='weapon'&&l.type!=='grenades').map(l=>l.id);
    // per guest: the last action handled and the pickups granted that the guest has not yet confirmed
    pk.acks={};pk.grants={};for(const r of partners())if(r.role==='guest'){pk.acks[r.peer]=r.actionAck;if(r.grants.length)pk.grants[r.peer]=r.grants.map(g=>({id:g.id,type:g.type}));}
  }
  // Everything above is the state that changes in steps; what follows changes all the time and rides along.
  const key=JSON.stringify(pk);
  if(!force&&key===NET.slowKey&&now-NET.slowT<200)return;
  NET.slowKey=key;NET.slowT=now;
  pk.ts=ts;pk.p=p;pk.sh=NET.shots;
  if(mon){pk.el=r2(elapsed);pk.release=r2(exitRelease);pk.mon=mon;}
  NET.g.presence(pk).catch(()=>{});
}
function guestMonsters(dt){
  let target=0;nearestD=99;
  const R=hostRemote();
  if(!R||R.gn!==NET.gen||!R.mon){danger*=0.98;return;}
  monCount=R.mc||coopHunters(1+partners().length);
  for(let i=0;i<MAX_MON;i++){const m=monsters[i],d=R.mon[i];
    if(!d||i>=monCount){m.g.visible=false;m.dead=true;m.dormant=false;continue;}
    const [x,z,yaw,fl,hp]=d;const dead=!!(fl&2),chase=!!(fl&1),stalk=!!(fl&8),asleep=!!(fl&16),up=!!(fl&32);m.hp=Number(hp)||0;m.attackT=Math.max(0,m.attackT-dt);m.lungeT=Math.max(0,m.lungeT-dt);
    if(m.dead&&!dead){clearHits(m);m.spawned=true;m.g.visible=true;m.dead=false;m.deadT=0;m.pos.set(x,0,z);m.yaw=yaw;m.g.rotation.set(0,yaw,0);m.g.userData.eyeMat.color.setHex(m.g.userData.eyeColor||0xff2a14);m.state='wander';m.voiceT=rnd(2,6);m.stepT=rnd(.2,.8);m.lungeT=0;m.lungeCD=0;m.lungeBoost=0;m.spotCD=0;m.stagger=0;m.anim.reset();m.animYaw=m.yaw;
      m.dormant=false;m.riseT=0;m.wakeIn=-1;if(asleep&&!dead)layDown(m,i);m.roost=up;m.hang=up?1:0;}
    if(m.roost&&!up&&!dead)sThud(m.pos.x,.2,m.pos.z,.5,90);
    m.roost=up&&!dead;easeHang(m,dt);
    if(dead&&!m.dead){m.dead=true;m.dormant=false;m.riseT=0;m.deadT=0;m.g.userData.eyeMat.color.set(0x120000);m.g.userData.glow.intensity=0;sCreature(m,'death');
      const lasered=simulationTime-(m.laserT??-99)<2.5;
      m.anim.die(lasered?{dirX:m.laserDir.x,dirZ:m.laserDir.z,yaw:m.yaw,force:1.8,region:'neck',gib:true}:{dirX:m.pos.x-P.pos.x,dirZ:m.pos.z-P.pos.z,yaw:m.yaw});
      if(lasered){m.laserT=-99;laserGore(m,m.laserDir,1.15,true);}
      const left=R.mon.slice(0,monCount).filter(q=>q&&!(q[3]&2)).length;}
    if(m.dead){if(m.g.visible)m.deadT+=dt;continue;}
    if(m.dormant&&!asleep){m.state=chase?'chase':'wander';wakeEffects(m);}
    if(m.dormant){sleeperVoice(m,dt);continue;}
    if(m.riseT>0){m.riseT=Math.max(0,m.riseT-dt);m.g.userData.speed=0;continue;}
    if(chase&&m.state!=='chase')chargeCue(m,true);
    m.spotCD=Math.max(0,(m.spotCD||0)-dt);
    m.state=chase?'chase':stalk?'stalk':up?'roost':fl&64?'search':'wander';m.listenT=fl&128?.2:0;if(fl&4)m.stagger=Math.max(m.stagger,0.1);m.stagger=Math.max(0,m.stagger-dt);
    // Drawn between the host's snapshots at this frame's playout time, with a light ease over the seams.
    const ox=m.pos.x,oz=m.pos.z,sm=NET.smp,got=R.rt!==null&&R.monTracks&&R.monTracks[i].sample(R.rt,sm,.35);
    const tx=got?sm.x:x,tz=got?sm.z:z,far=Math.hypot(tx-ox,tz-oz)>4,k=far?1:HollowNet.ease(28,dt);
    m.pos.x+=(tx-ox)*k;m.pos.z+=(tz-oz)*k;m.yaw=angLerp(m.yaw,got?sm.yaw:yaw,k);
    const moved=far?0:Math.hypot(m.pos.x-ox,m.pos.z-oz);
    m.g.position.copy(m.pos);m.g.rotation.set(0,m.yaw,0);
    m.g.userData.speed=dt>0?moved/dt:0;m.g.userData.chasing=chase;
    updateMonsterAudio(m,dt,moved);
    const dp=Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z);nearestD=Math.min(nearestD,dp);dramaWatch(m,dp,chase&&m.g.userData.speed>m.stats.chase*1.25);
    target=Math.max(target,chase?Math.max(0,1-dp/32):stalk?Math.max(0,1-dp/6)*.18:Math.max(0,1-dp/14)*.35);
    if(localInDanger()&&grace<=0&&m.attackT<=0&&dp<m.stats.radius+PR+.35&&P.pos.y<(m.kind==='crawler'?.6:1.3)&&los(m.pos.x,m.pos.z,P.pos.x,P.pos.z)){m.attackT=m.kind==='warden'?1.7:1.1;damagePlayer(m);}
  }
  danger+=(target-danger)*Math.min(1,dt*2);
}
// The host resolves a guest's queued actions against that guest's own position.
function hostActions(R){
  for(const a of R.actions){
    if(!a||!Number.isInteger(a.n)||a.n<=R.actionAck)continue;R.actionAck=a.n;
    if(a.type==='use')hostUse(a);
    else if(a.type==='door'){
      const d=roomDoors.find(d=>d.id===a.id);if(!d||Math.hypot(d.box.x-R.raw.x,d.box.z-R.raw.z)>3.5)continue;
      const inside=RULES.insideRoom(d.room,R.raw.x,R.raw.z);
      if(a.action==='lock'&&!inside||a.action==='open'&&d.locked&&!inside)continue;
      if(['open','close','lock'].includes(a.action))doorAction(d,a.action);
    }else if(a.type==='loot'||a.type==='fuse'){
      const l=roomLoot.find(l=>l.id===a.id);if(!l||l.taken||l.type==='weapon'||Math.hypot(l.x-R.raw.x,l.z-R.raw.z)>3||!los(R.raw.x,R.raw.z,l.x,l.z))continue;
      if(automaticLoot(l.type)&&!pickupReach(l,R.raw,1.6))continue;
      if(l.type==='fuse')collectLoot(l);
      else if(l.type!=='medical'||R.raw.health<100){l.taken=true;l.g.visible=false;R.grants.push({id:l.id,type:l.type,n:a.n});showMsg(`${R.nm} collected ${l.type==='medical'?'a medical kit':'supplies'}.`,2);}
    }else if(a.type==='ammo'){
      const b=Number.isInteger(a.id)&&a.id>=0&&a.id<ammoBoxes.length?ammoBoxes[a.id]:null;if(b&&!b.taken&&pickupReach(b,R.raw,1.6)){b.taken=true;b.g.visible=false;NET.tk.push(a.id);R.grants.push({id:'ammo:'+a.id,type:'ammo',n:a.n});}
    }else if(a.type==='lpick'){
      const l=Number.isInteger(a.id)&&a.id>=0&&a.id<laserPickups.length?laserPickups[a.id]:null;if(l&&!l.taken&&pickupReach(l,R.raw,1.6)){l.taken=true;l.g.visible=false;NET.lk.push(a.id);R.grants.push({id:'laser:'+a.id,type:'laser',n:a.n});}
    }else if(a.type==='exit'&&Math.hypot(R.raw.x-(W-1)*S,R.raw.z-((W-2)*S+S/2))<3.5)powerExit();
    else if(a.type==='decoy'&&Number.isFinite(a.x)&&Number.isFinite(a.z)&&Math.hypot(a.x-R.raw.x,a.z-R.raw.z)<12)decoyEvents.push({x:a.x,z:a.z,remaining:5,pulse:0});
  }
}
function netTick(dt){
  const spectating=state==='spect'||(state==='pause'&&prevState==='spect'),seen=spectating?spectRemote():null;
  // each partner's avatar + sounds
  for(const R of REMOTES.values()){const o=R.rig;if(!o)continue;
    if(!(R.present&&R.gn===NET.gen&&R.seen)){o.avatar.visible=false;o.grave.visible=false;setLight(o.spot,0);setLight(o.flash,0);continue;}
    const ox=R.pos.x,oz=R.pos.z,sm=NET.smp,got=R.rt!==null&&R.track.sample(R.rt,sm,.35);
    const tx=got?sm.x:R.raw.x,tz=got?sm.z:R.raw.z,far=Math.hypot(tx-ox,tz-oz)>4,k=far?1:HollowNet.ease(30,dt);
    R.pos.x+=(tx-ox)*k;R.pos.z+=(tz-oz)*k;R.py+=((got?sm.y:R.raw.y||0)-R.py)*k;R.yaw=angLerp(R.yaw,got?sm.yaw:R.raw.yaw,k);R.pitch+=((got?sm.pitch:R.raw.pitch)-R.pitch)*k;
    // A teammate in a vehicle sits in its seat as this machine draws the vehicle, not where their last frame put
    // them, so the two move as one (no lag between body and car).
    const rv=R.rd&&drives()?vehicles.get(R.rd[0]):null,seated=!!rv&&!rv.wreck;
    if(seated){const st=vehicles.seat(rv.id,R.rd[1]);R.pos.x=st.x;R.pos.z=st.z;R.py=st.y-SEAT_DROP;R.vx=R.vz=0;}
    const moved=far||seated?0:Math.hypot(R.pos.x-ox,R.pos.z-oz);
    // A rigged partner drops where they die (once seen alive) before the grave takes their place.
    if(R.al)R.dieT=0;else if(R.dieT!==undefined&&R.dieT<9)R.dieT+=dt;
    const dying=!R.al&&!R.out&&R.dieT!==undefined&&R.dieT<2.6&&rigDressed(o)&&state!=='coopEnd';
    // A spectator looks out through the watched partner's eyes, so that body is hidden; the others stay in view.
    // Whoever the night town's helicopter carries is in it, not where they stood on the pad (the host is 'me' there).
    const flying=isCity()&&!!cityWorld&&cityWorld.carries(R.role==='host'?'me':R.peer);
    const show=(R.al&&!R.out||dying)&&R!==seen&&!flying;
    o.avatar.visible=!!show;o.avatar.position.set(R.pos.x,R.py+lift(R.pos.x,R.pos.z),R.pos.z);o.avatar.rotation.y=R.yaw;placeDownBody(o,R);if(flying&&o.downRing)o.downRing.visible=false;
    const down=!R.al&&!R.out&&state!=='coopEnd'&&!dying;o.grave.visible=down;if(down){o.grave.position.set(R.pos.x,R.py+lift(R.pos.x,R.pos.z),R.pos.z);o.grave.rotation.y=R.yaw;}
    if(dt>0&&!far&&!seated){const kv=Math.min(1,dt*8);R.vx+=((R.pos.x-ox)/dt-R.vx)*kv;R.vz+=((R.pos.z-oz)/dt-R.vz)*kv;}
    if(show){setAvatarWeapon(o,R.raw.weapon||0);
      // A rigged body sits facing the way the vehicle points (the look turns its chest and head); bed riders turn whole.
      const still=R.dn&&(R.cb||R.iv),seat=seated&&!R.dn?seatPose(rv,R.rd[1]):'',body=seat&&seat!=='kneel'&&rigDressed(o)?rv.yaw:R.yaw;
      if(body!==R.yaw&&!R.dn)o.avatar.rotation.y=body;
      o.avatar.userData.animate({vx:still?0:R.vx,vz:still?0:R.vz,yaw:body,pitch:R.pitch,turn:angLerp(0,R.yaw-body,1),crouch:seated||R.raw.crouch,run:R.raw.run,aim:R.raw.aim,reload:R.raw.reload,
        down:!!R.dn&&!dying,carried:!!R.cb,seat,shoot:t-(R.shotAt??-9)<1.4,revive:!!R.rg,carrying:!!R.cr&&!R.cv,dead:dying},dt);
      if(!R.dn)o.label.position.y=2.12-o.avatar.userData.state.crouch*.32;}
    setLight(o.spot,TORCH&&R.al&&!R.out&&!flying&&R.raw.torch?2.4:0);
    R.stepD+=moved;if(R.stepD>(R.raw.run?1.1:0.75)){R.stepD=0;if(R.al&&!R.out)sStepAt(R.pos.x,R.pos.z,R.raw.run?0.3:0.13);}
    if(R.sh>R.lastSh){const n=Math.min(3,R.sh-R.lastSh),wid=R.raw.weapon;R.lastSh=R.sh;R.shotAt=t;for(let q=0;q<n;q++)setTimeout(()=>sShotAt(R.pos.x,R.pos.z,wid),q*90);setLight(o.flash,preferences.effects?2.5:0);if(preferences.effects)o.avatar.userData.fire();
      if(NET.role==='host'){const noise=weaponDefs[R.raw.weapon]?.noise||30;alertMonsters(noise,R.raw.x,R.raw.z,0);rouseByShot(R.raw.x,R.raw.z,noise);}}
    setLight(o.flash,o.flash.userData.level*Math.max(0,1-dt*30));placeRigLights(o);
    if(R.rv<R.rvApplied)R.rvApplied=R.rv;else if(R.rv>R.rvApplied){R.rvApplied=R.rv;if((NET.myAl===false||downRec&&downRec.down)&&!NET.myOut&&!NET.over)coopRevived(R);}
    if(R.ff<R.ffApplied)R.ffApplied=R.ff;else if(R.ff-R.ffApplied>.01){const d=R.ff-R.ffApplied;R.ffApplied=R.ff;hurtByPartner(Math.min(d,100),R);}
    // ammo boxes the partner took
    for(const ix of R.tk){const b=ammoBoxes[ix];if(b&&!b.taken){b.taken=true;b.g.visible=false;}}
    for(const ix of R.lk){const l=laserPickups[ix];if(l&&!l.taken){l.taken=true;l.g.visible=false;}}
    if(R.lb[0]>R.lastLb){R.lastLb=R.lb[0];if(R.al&&!R.out&&state!=='coopEnd'){const near=Math.hypot(R.lb[1]-R.raw.x,R.lb[2]-R.raw.z)<3;laserBlast(near?R.lb[1]:R.raw.x,R.lb[3]||0,near?R.lb[2]:R.raw.z,R);}}
    // the host applies each guest's hits and actions
    if(NET.role==='host'&&R.role==='guest'){for(let i=0;i<monCount;i++){const tot=Number(R.dm[i])||0,d=tot-(R.dmApplied[i]||0);if(d>0){R.dmApplied[i]=tot;hitMonster(monsters[i],Math.min(d,30),{x:R.raw.x,z:R.raw.z});}}
      nemesisHeadsFrom(R.nkBy,R.nk);hostActions(R);}
  }
  // spectating: the watched partner's torch is the light we see by
  if(state==='spect'){const w=watched();setLight(spot,w.raw.torch&&w.al?2.6:0);}
  // Graves: our own while we are down, and word of a partner reviving us.
  const iAmDown=NET.inGame&&NET.myAl===false&&!NET.myOut&&!NET.over&&state!=='coopEnd';
  myGrave.visible=iAmDown;
  if(iAmDown){myGrave.position.set(P.pos.x,P.pos.y,P.pos.z);myGrave.rotation.y=P.yaw;const nm=(playerName||'You').slice(0,18);if(nm!==myGraveName){myGraveName=nm;setAvatarName(myGraveLabel,nm);}
    const helper=partners().find(r=>liveRemote(r)&&r.rg===NET.myPeer),key=helper?helper.peer+':'+helper.rp:'';
    if(key!==NET.rvSeen){NET.rvSeen=key;if(helper)showMsg(`${helper.rp*10}%`,1.5);}}
  if(state==='play')updateRevive(dt);else{NET.rvPeer=null;NET.rvT=0;}
  // round over once every survivor is out or down
  if(!NET.over&&NET.inGame){
    const meDone=(state==='spect'||state==='coopEnd'||NET.myAl===false||NET.myOut)&&state!=='play'&&state!=='caught';
    const othersDone=partners().every(r=>r.gn===NET.gen&&(!r.al||r.out));
    if(meDone&&othersDone)coopFinish();
  }
  downTick(dt);
  sendNet(false);eclipseNet();ossuaryNet();heartNet();cityNet();weatherNet();
}
$('coopBtn').addEventListener('click',()=>{initAudio();openCoop();});
$('coopBack').addEventListener('click',async()=>{await leaveRoom();openMenu();});
$('coopCreate').addEventListener('click',async()=>{await joinRoom(randCode(),'host');});
$('coopRejoin').addEventListener('click',async()=>{const kept=savedRoom();if(kept)await joinRoom(kept.code,'guest');else $('coopRejoin').hidden=true;});
$('coopJoinForm').addEventListener('submit',async e=>{e.preventDefault();const c=$('coopCodeIn').value.trim().toLowerCase().replace(/[^a-z0-9]/g,'');
  if(c.length<4){coopErr('Game codes are 4 letters or numbers.');return;}await joinRoom(c,'guest');});
$('coopCopy').addEventListener('click',()=>{const b=$('coopCopy');try{navigator.clipboard.writeText(NET.code||'').then(()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy',1500);},()=>{});}catch(e){}});
$('coopStart').addEventListener('click',()=>hostStart());
$('ceAgain').addEventListener('click',()=>{if(anyPartner())hostStart();else $('ceWait').textContent='Everyone else left. Open a new game from the menu.';});
$('ceLeave').addEventListener('click',async()=>{await leaveRoom();openMenu();});

/* ---------- player name + scoreboard ---------- */
const LS_NAME='hollow.playerName',LS_MOVED='hollow.wallet.moved',LS_SCORES='hollow.scores';
function lsGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
function lsSet(k,v){try{localStorage.setItem(k,v);}catch(e){}}
function cookieGet(k){try{const m=document.cookie.match(new RegExp('(?:^|; )'+k.replace(/\./g,'\\.')+'=([^;]*)'));return m?decodeURIComponent(m[1]):null;}catch(e){return null;}}
function cookieSet(k,v){try{document.cookie=k+'='+encodeURIComponent(v)+';max-age=31536000;path=/;SameSite=None;Secure';}catch(e){}}
let playerName=lsGet(LS_NAME)||cookieGet(LS_NAME)||'';
function setName(v){playerName=v;lsSet(LS_NAME,v);cookieSet(LS_NAME,v);$('whoName').textContent=v;whoShow();renderBoards();}
// Whose row on the board is ours: a name keeps the identity of the browser that claimed it, on every device.
// The shared board names nobody's browser: it gives a mark made from its id (boardMark in server.js), and this one makes the same.
const boardId=()=>WALLET&&WALLET.uid||myId,isRunOf=(r,id)=>!!id&&(r.uid===id||r.uid==='b'+fnv(id));
function fmtTime(sec){const m=Math.floor(sec/60),s=sec-m*60;return m+':'+(s<10?'0':'')+s.toFixed(1);}
function openNameScreen(){state='menu';$('playerName').value=playerName;$('nameErr').textContent='';$('nameCodeRow').hidden=true;$('nameCode').value='';showScreen('name');setTimeout(()=>$('playerName').focus(),30);}
function openMenu(){ownEnd();if(WALLET&&WALLET.status==='taken'){nameTaken();return;}WALLET?.refresh();state='menu';$('whoName').textContent=playerName||'Guest';showScreen('menu');renderBoards();updateContinue();}

// Beside the name in the menu: the money it has, and the code that opens it on another device.
function whoShow(){
  const money=$('whoMoney'),on=!!WALLET&&!!playerName&&['mine','local'].includes(WALLET.status);
  put(money,'hidden',!on);if(on)put(money,'text',fmtScore(WALLET.money));
  const code=on&&WALLET.status==='mine'?WALLET.code:'';put($('whoCode'),'hidden',!code);if(!code)$('codeCard').hidden=true;put($('codeText'),'text',code.slice(0,4)+' '+code.slice(4));
}
function nameTaken(typed=playerName){openNameScreen();$('playerName').value=typed;askCode();}
function askCode(){$('nameErr').textContent='That name is taken. If it is yours, type its code. You find it in the menu where you played before.';$('nameCodeRow').hidden=false;}
// Who is playing. The first time a name is claimed here, what a run saved before names were kept still carried goes with it.
async function ownEnter(name,code){
  const r=await WALLET.enter(name,code);
  if(r.ok&&!r.offline&&!lsGet(LS_MOVED)){
    const s=WALLET.fresh&&!WALLET.playing?savedCampaign():null;lsSet(LS_MOVED,'1');
    if(s){WALLET.set(Math.max(0,s.score.points-s.kit.spent),ownedIn(s.kit));WALLET.refresh();}
  }
  return r;
}
$('whoCode').addEventListener('click',()=>{const card=$('codeCard');card.hidden=!card.hidden;});
$('codeCopy').addEventListener('click',()=>{const b=$('codeCopy');try{navigator.clipboard.writeText(WALLET.code).then(()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy',1500);},()=>{});}catch(e){}});
addEventListener('pagehide',()=>{ownNote();WALLET?.leave();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){ownNote();WALLET?.leave();}else if(state==='menu')WALLET?.refresh();});

let localScores=[];try{localScores=JSON.parse(lsGet(LS_SCORES)||'[]');if(!Array.isArray(localScores))localScores=[];}catch(e){localScores=[];}
localScores=localScores.map(cleanRow).filter(Boolean);
let sharedRows=null,sharedState='loading',myId=null,canPost=null,lastMine=null,scoresCol=null,amOwner=false,runToken=0;
// ===== I1b: chaos, streaks, HUDFX =====
// Chaos director (practical lights that stutter, surge and black out, emergency mood, beacons, scare cues), kill
// streaks, hitstop and the HUDFX layer. Existing code calls in through one-line hooks only: chaosWorldBuilt
// (buildRooms), chaosLightsRefreshed (refreshRoomLights), chaosStep (stepSurvival), dopaFrame (loop; returns the
// hitstop-scaled simulation dt), dopaShotBegin/dopaShotHit/dopaShotEnd (fire), dopaHurt (damagePlayer), dopaSnapshot.
// The streak gets the live effects preference with every kill (a creation-time option would pin it).
const chaos=HollowChaos.create(worldSeed),streak=HollowChaos.createStreak();
const hud=HollowHUDFX.create({root:$('hud'),document,motion:preferences.motion,effects:preferences.effects,touch:dopaTouch(),caption:STORE?'Money':'Score'});
const HITSTOP_SCALE=.08,EMERGENCY_RED=lin(0xff2414),SPARK_DOWN=new THREE.Vector3(0,-1,0),SPARK_CLEAR=2.2,coneTint=new THREE.Color();
let hitstopT=0,chaosLive=false;
// chaos.beacon(0..1), refreshed every simulation step. The atmosphere beacons read chaos.beacon(i) in updateAtmosphere.
const beacons=[chaos.beacon(0),chaos.beacon(1)];
const chaosIn={active:false,danger:0,chasers:0,nearest:99,alarm:false,sheltered:false,effects:true,health:100,lights:0,yaw:0,cue:false};
const dopa={state:'',motion:preferences.motion,effects:preferences.effects,touch:dopaTouch(),snap:chaos.snapshot(),
  hEvents:0,hFuses:0,fuses:0,powered:false,open:false,chasers:0,chaseT:-1e9,lostT:-1e9,emergency:0,shock:0,hemi:-1,
  live:null,liveBase:.45,liveColor:new THREE.Color(),livePhase:0,cones:new Map(),shot:{id:0,hits:0,head:false,list:[],flash0:0},
  flashCD:0,hitstops:0,lastHitstop:0,kills:0,lastKill:null,damage:null,damageHits:0};
function dopaTouch(){return !!(controls?controls.touch:IS_TOUCH);}
function dopaTrauma(amount){const rig=typeof camFX!=='undefined'?camFX:null;if(rig&&typeof rig.addTrauma==='function')rig.addTrauma(amount);}
function chaosWorldBuilt(ward){
  chaos.reset(worldSeed);streak.reset();hud.clear();hitstopT=0;chaosLive=false;chaosHemiRestore();chaosBeacons();
  const h=horror.snapshot();dopa.hEvents=h.events;dopa.hFuses=h.fuses;dopa.snap=chaos.snapshot();
  dopa.fuses=fuses;dopa.powered=exitPowered;dopa.open=exitOpen;dopa.chasers=0;dopa.chaseT=dopa.lostT=-1e9;dopa.emergency=dopa.shock=0;
  dopa.hitstops=dopa.lastHitstop=dopa.kills=dopa.damageHits=dopa.flashCD=0;dopa.lastKill=dopa.damage=null;dopa.cones.clear();
  for(const m of monsters){m.dopaHitT=-1e9;m.dopaHead=false;m.dopaDown=!!m.dead;m.dopaShot=-1;}
  for(const l of practicalLights){l.userData.base=undefined;l.userData.shelter=false;}
  // The shared ward:live strip material (re-armed by decorateWard on every build) flickers with light channel 0.
  let live=ward&&ward.userData.liveMaterial||null;
  if(!live&&ward)ward.traverse(o=>{if(live||!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material])if(m&&m.emissive&&m.emissiveIntensity>0&&m.emissive.r+m.emissive.g+m.emissive.b>0){live=m;break;}});
  dopa.live=live;if(live){dopa.liveBase=live.emissiveIntensity;dopa.liveColor.copy(live.emissive);}
  const practicals=ward&&ward.userData.practicals;dopa.livePhase=practicals&&practicals.length?practicals[0].phase:0;
}
function chaosLightsRefreshed(nearest){
  practicalLights.forEach((l,i)=>{const u=l.userData,info=nearest[i];u.base=u.level;u.shelter=!!(info&&info.shelter);u.phase=info?info.phase:undefined;u.hex=info?info.color:0;(u.tint||(u.tint=new THREE.Color())).copy(l.color);});
}
function chaosStep(dt){
  const h=horror.snapshot(),cue=h.events!==dopa.hEvents||h.fuses!==dopa.hFuses;dopa.hEvents=h.events;dopa.hFuses=h.fuses;
  let chasers=0,lights=0;
  for(let i=0;i<monCount;i++){const m=monsters[i];if(!m.dead&&m.state==='chase')chasers++;}
  for(const l of practicalLights)if(l.visible&&l.userData.base>0)lights++;
  chaosLive=state==='play';dopa.chasers=chasers;
  const c=chaosIn;c.active=chaosLive;c.danger=danger;c.chasers=chasers;c.nearest=nearestD;c.alarm=exitPowered&&!exitOpen;c.sheltered=!!currentShelter();
  c.effects=preferences.effects;c.health=P.health;c.lights=lights;c.yaw=P.yaw;c.cue=cue;
  const events=chaos.update(dt,c);dopa.snap=chaos.snapshot();chaosBeacons();
  for(let i=0;i<events.length;i++)chaosEvent(events[i]);
  // Emergency mood: chases, the exit alarm and blackouts pull the practicals and live strips toward red.
  const s=dopa.snap,target=preferences.effects&&chaosLive?Math.min(1,(s.chasing?.85:0)+(c.alarm?.45:0)+.3*s.blackoutLevel):0;
  dopa.emergency+=(target-dopa.emergency)*(1-Math.exp(-dt*(target>dopa.emergency?2.5:.8)));
  chaosLights();dopaObjectives();
  if(NET.inGame&&NET.role==='guest')dopaGuestKills();
}
// Lights only change intensity and colour here, never .visible. Effects off, shelters and an idle director keep the
// exact base level that refreshRoomLights set.
function chaosLights(){
  const effects=preferences.effects,k=effects?.42*dopa.emergency:0;
  for(let i=0;i<practicalLights.length;i++){
    const l=practicalLights[i],u=l.userData;if(u.base===undefined)continue;
    const steady=!effects||!chaosLive||u.shelter||!(u.base>0);
    setLight(l,steady?u.base:u.base*chaos.lightLevel(i,u.phase));
    if(u.tint){if(steady||k<.002)l.color.copy(u.tint);else l.color.copy(u.tint).lerp(EMERGENCY_RED,k);}
    // The fixture's light shaft (atmosphere cone, assigned in refreshRoomLights) takes the same emergency tint.
    const cone=u.cone;
    if(cone&&typeof cone.setColor==='function'){
      if(!steady&&k>=.002){if(!dopa.cones.has(cone))dopa.cones.set(cone,u.hex);cone.setColor(coneTint.set(u.hex).lerp(EMERGENCY_RED,k));}
      else if(dopa.cones.has(cone)){cone.setColor(dopa.cones.get(cone));dopa.cones.delete(cone);}
    }
  }
  const live=dopa.live;
  if(live){
    const on=effects&&chaosLive;
    live.emissiveIntensity=on?dopa.liveBase*chaos.lightLevel(0,dopa.livePhase):dopa.liveBase;
    if(on&&dopa.emergency>.002)live.emissive.copy(dopa.liveColor).lerp(EMERGENCY_RED,.5*dopa.emergency);else live.emissive.copy(dopa.liveColor);
  }
  // Without the post pipeline a blackout also takes most of the ambient fill (postfx darkens through its own uniform).
  const post=typeof fx!=='undefined'?fx:null,black=effects&&chaosLive&&!(post&&post.enabled)?dopa.snap.blackoutLevel:0;
  if(black>.002){if(dopa.hemi<0)dopa.hemi=hemi.userData.level;setLight(hemi,dopa.hemi*(1-.55*black));}
  else chaosHemiRestore();
}
function chaosHemiRestore(){if(dopa.hemi>=0){setLight(hemi,dopa.hemi);dopa.hemi=-1;}}
function chaosEvent(e){
  if(!e||typeof e!=='object')return;
  // Scares use the HollowHorror convention: x += cos(bearing)*distance, z += sin(bearing)*distance.
  if(e.bearing!=null&&e.x===undefined){const d=e.distance||3;e.x=P.pos.x+Math.cos(e.bearing)*d;e.z=P.pos.z+Math.sin(e.bearing)*d;}
  if(e.type==='chaseStart'){
    dopa.chaseT=simulationTime;dopa.shock=Math.max(dopa.shock,.35);
    // A body getting up has its own banner (wakeEffects); the chase it starts does not replace it.
    if(simulationTime-wakeBannerT>2)hud.banner(dopa.chasers>1?'THEY SEE YOU':'IT SEES YOU',{tone:'danger',duration:1.6});dopaTrauma(.25);
  }else if(e.type==='chaseEnd'){
    if(simulationTime-dopa.chaseT-HollowChaos.LIMITS.chaseEndHold>4&&simulationTime-dopa.lostT>30){dopa.lostT=simulationTime;hud.banner('YOU LOST IT',{tone:'info',duration:1.8});}
  }else if(e.type==='surge'){
    // The postfx surge and blackout uniforms follow the director's levels (chaosVisuals).
    dopa.shock=Math.max(dopa.shock,.3*(e.intensity||0));
  }else if(e.type==='blackout'){
    dopa.shock=Math.max(dopa.shock,.5);
  }else if(e.type==='sparks'){
    chaosSparks(e);
  }else if(HollowChaos.SCARES.includes(e.type)){
    if(e.type==='slam')dopaTrauma(.35);
    dopa.shock=Math.max(dopa.shock,e.type==='slam'||e.type==='scream'?.5:.25);
    chaosCaption(e);
  }
  // Every event's sound (stingers, the surge, the breaker, spark crackle, scare voices) is audioChaosEvent's (I2).
  if(typeof audioChaosEvent==='function')audioChaosEvent(e);
}
function chaosCaption(e){
  if(captionT>0&&captionText[0]!=='[')return;
  const a=HollowHUDFX.bearing(P.pos.x,P.pos.z,P.yaw,e.x,e.z),r=Math.abs(a);
  const where=r<Math.PI/4?'ahead':r>Math.PI*3/4?'behind you':a>0?'to your right':'to your left';
  captionText=e.type==='scream'?`[A scream, somewhere ${where}.]`:e.type==='slam'?`[Metal slams ${where}.]`:e.type==='whisper'?`[Something whispers ${where}.]`:`[Soft laughter ${where}.]`;
  captionT=4;
}
// Sparks rain from the light that cut out, or from the nearest ceiling fixture during a blackout (never a refuge).
// A fixture within SPARK_CLEAR of the player is passed over: sparks falling past the eye smear into screen-tall streaks.
function chaosSparks(e){
  const l=e.light!=null?practicalLights[e.light]:null;let x,z;
  if(l&&l.userData.level>0&&!l.userData.shelter&&Math.hypot(l.position.x-P.pos.x,l.position.z-P.pos.z)>=SPARK_CLEAR){x=l.position.x;z=l.position.z;}
  else{let near=Infinity;for(const f of roomLights){if(f.shelter)continue;const d=Math.hypot(f.x-P.pos.x,f.z-P.pos.z);if(d>=SPARK_CLEAR&&d<near){near=d;x=f.x;z=f.z;}}}
  if(x===undefined)return;
  e.x=x;e.y=2.9;e.z=z;
  const a=typeof atm!=='undefined'?atm:null;
  if(a&&typeof a.sparks==='function')a.sparks(x,2.9,z,{dir:SPARK_DOWN,count:28,speed:3});
}
function chaosBeacons(){for(let i=0;i<beacons.length;i++)beacons[i]=chaos.beacon(i);}
function chaosVisuals(){
  const post=typeof fx!=='undefined'?fx:null;if(!post||!post.uniforms)return;
  const u=post.uniforms,s=dopa.snap,on=preferences.effects&&chaosLive&&state==='play';
  if(u.blackout)u.blackout.value=on?.75*s.blackoutLevel:0;
  // No picture distortion from the director: a surge or a scare never tears, shakes or colour-splits the screen
  // (the lights still stutter and the sounds still play). The kill camera drives these for a death only.
  if(u.surge)u.surge.value=0;
  if(u.aberration)u.aberration.value=0;
  if(u.slowmo)u.slowmo.value=preferences.motion&&state==='play'?Math.min(1,hitstopT/.05):0;
}
function dopaFrame(rawDt,dt){
  hud.update(rawDt);
  const touch=dopaTouch();
  if(preferences.motion!==dopa.motion||preferences.effects!==dopa.effects||touch!==dopa.touch){
    const relight=preferences.effects!==dopa.effects;
    dopa.motion=preferences.motion;dopa.effects=preferences.effects;dopa.touch=touch;
    hud.setOptions({motion:dopa.motion,effects:dopa.effects,touch});if(relight)chaosLights();
  }
  if(state!==dopa.state){dopa.state=state;if(state==='caught'||state==='dead'||state==='win'||state==='coopEnd')hud.clear();}
  if(chaosLive&&state!=='play'&&state!=='pause'){chaosLive=false;chaosIn.active=false;chaos.update(0,chaosIn);dopa.snap=chaos.snapshot();dopa.emergency=0;chaosBeacons();chaosLights();}
  dopa.shock=Math.max(0,dopa.shock-rawDt*1.6);dopa.flashCD=Math.max(0,dopa.flashCD-rawDt);
  let sdt=dt;
  if(NET.inGame||state!=='play')hitstopT=0;
  else if(hitstopT>0){const frozen=Math.min(dt,hitstopT);hitstopT-=frozen;sdt=dt-frozen*(1-HITSTOP_SCALE);}
  chaosVisuals();
  return dramaTime(dt,sdt);
}
function dopaObjectives(){
  const T=TEXT();
  if(fuses!==dopa.fuses){if(fuses>dopa.fuses)hud.banner(`${T.tag} ${fuses}/3`,{tone:'objective',kicker:fuses>=3?T.allKick:T.kick});dopa.fuses=fuses;}
  if(exitPowered!==dopa.powered){if(exitPowered)hud.banner(T.power,{tone:'objective',kicker:T.powerKick});dopa.powered=exitPowered;}
  if(exitOpen!==dopa.open){if(exitOpen)hud.banner(T.open,{tone:'objective',duration:2.8});dopa.open=exitOpen;}
}
// One marker, one streak hit and at most one hitstop per shot, however many pellets land. fire() never targets a
// dead monster, so a monster hit by this shot that is dead at the end of it was killed by it.
function dopaShotBegin(){const s=dopa.shot;s.id++;s.hits=0;s.head=false;s.list.length=0;s.flash0=typeof fxKill!=='undefined'?fxKill:0;}
function dopaShotHit(m,headshot,distance){
  const s=dopa.shot;
  if(m.dopaShot!==s.id){m.dopaShot=s.id;m.dopaShotHead=false;if(s.list.length<12)s.list.push(m);}
  if(headshot){m.dopaShotHead=true;s.head=true;}
  s.hits++;m.dopaDist=distance;m.dopaHitT=simulationTime;m.dopaHead=m.dopaShotHead;
}
function dopaShotEnd(){
  const s=dopa.shot;if(!s.hits)return;
  let killed=null,armored=false,result=null;
  for(const m of s.list){if(m.dead){if(!killed)killed=m;}else if(m.kind==='warden')armored=true;}
  const hit=streak.hit(simulationTime,{headshot:s.head});dopaHitstop(hit.hitstop);
  hud.hit({headshot:s.head,kill:!!killed,armored:armored&&!killed});
  let flash=0;
  for(const m of s.list)if(m.dead){m.dopaResult=dopaKill(m,m.dopaShotHead,m.dopaDist);result=m.dopaResult;flash=Math.max(flash,result.flash);}
  if(killed)dopaKillFlash(flash,s.flash0);
  if(typeof audioOnHit==='function')audioOnHit({m:killed||s.list[0],headshot:s.head,kill:!!killed,armored:armored&&!killed,result});
  if(typeof audioOnKill==='function')for(const m of s.list)if(m.dead)audioOnKill({m,headshot:!!m.dopaShotHead,kill:true,armored:false,result:m.dopaResult});
}
function dopaKill(m,headshot,distance){
  controls?.haptic('kill');
  // With the store a creature pays what store.js says it is worth; a boss pays everybody, once it has fallen (bossFalls).
  const type=m===nem?'follower':m.type||m.kind,worth=!STORE?undefined:STORE.BOSSES.includes(type)?0:STORE.bounty(type);
  const r=streak.kill(simulationTime,{headshot:!!headshot,kind:STORE&&m.type?'':m.kind,distance,effects:preferences.effects,worth});
  if(!STORE)hud.kill({...r,kind:m.kind,headshot:!!headshot});else if(worth)hud.kill({...r,kind:creatureName(m),headshot:!!headshot});
  showScore();dopaHitstop(r.hitstop);
  if(m.kind==='warden')dopaTrauma(.3);
  dopa.kills++;dopa.lastKill={kind:m.kind,headshot:!!headshot,label:r.label,count:r.count,points:r.points,hitstop:r.hitstop,flash:r.flash};
  return r;
}
// Co-op guests only send damage: a host-confirmed death shortly after a local hit counts as the guest's kill.
function dopaGuestKills(){
  for(let i=0;i<monCount;i++){
    const m=monsters[i];
    if(!m.dead){m.dopaDown=false;continue;}
    if(m.dopaDown)continue;m.dopaDown=true;
    if(!(simulationTime-m.dopaHitT<=1.6))continue;
    hud.hit({headshot:!!m.dopaHead,kill:true});
    const r=dopaKill(m,m.dopaHead,m.dopaDist);dopaKillFlash(r.flash,typeof fxKill!=='undefined'?fxKill:0);
    if(typeof audioOnKill==='function')audioOnKill({m,headshot:!!m.dopaHead,kill:true,armored:false,result:r});
  }
}
// The postfx kill flash (fxKill, set to 1 by hitMonster) scales with the streak's flash and starts at most ~3 times a
// second; inside the cooldown the earlier flash just keeps fading. Effects off: the streak flash is 0, so no new flash.
function dopaKillFlash(flash,before){
  if(typeof fxKill==='undefined')return;
  if(flash>0&&dopa.flashCD<=0){fxKill=Math.max(before,.45+.55*flash);dopa.flashCD=.34;}
  else fxKill=before;
}
// Hitstop only slows local solo simulation (stepSurvival and monster animation), never look, HUD, audio or co-op.
function dopaHitstop(seconds){if(NET.inGame||!(seconds>0))return;hitstopT=Math.max(hitstopT,seconds);dopa.hitstops++;dopa.lastHitstop=seconds;}
function dopaHurt(m){
  const bearing=HollowHUDFX.bearing(P.pos.x,P.pos.z,P.yaw,m.pos.x,m.pos.z),amount=Math.min(1,m.stats.damage/50);
  hud.damage(bearing,amount);dopa.damage={bearing,amount,kind:m.kind};dopa.damageHits++;
}
function dopaSnapshot(){
  return {chaos:chaos.snapshot(),chaosIntensity:chaos.intensity(),streak:streak.snapshot(simulationTime),hud:hud.snapshot(),hitstop:hitstopT,
    beacons:beacons.map(b=>({on:b.on,angle:b.angle,intensity:b.intensity})),
    chaosLights:practicalLights.map((l,i)=>({index:i,visible:l.visible,base:l.userData.base===undefined?null:l.userData.base,level:l.userData.level,shelter:!!l.userData.shelter})),
    dopamine:{hitstops:dopa.hitstops,lastHitstop:dopa.lastHitstop,emergency:dopa.emergency,shock:dopa.shock,kills:dopa.kills,lastKill:dopa.lastKill,
      damage:dopa.damage,damageHits:dopa.damageHits,liveEmissive:dopa.live?dopa.live.emissiveIntensity:null,liveBase:dopa.liveBase,
      killFlash:typeof fxKill!=='undefined'?fxKill:null,tintedCones:dopa.cones.size}};
}
/* ---------- drama (drama.js) ----------
   The level's establishing shot, going down, near death, near misses, first sightings, dread and climaxes. drama.js
   owns the timing and the shapes; here they are fed from the game and laid on the camera (after camFX), the film
   pipeline (an ENV_MODS entry), a CSS overlay when there is no pipeline, a low-pass after the hurt one, and the score.
   Slow motion is solo only and goes through the frame's time step like the hitstop; co-op keeps real time. In QA
   sessions nothing fires by itself unless ?drama=1 or HollowTest.drama('auto', true). */
const DRAMA=window.HollowDrama||null,drama=DRAMA?DRAMA.create(0x5eed):null;
const dramaSeen=new Set(),dramaIn={play:false,health:100,down:false,coop:false,motion:true,effects:true,bpm:110,since:-1};
const _dramaQ=new THREE.Quaternion(),_dramaE=new THREE.Euler(0,0,0,'YXZ'),_dramaV=new THREE.Vector3();
let dramaAuto=true,dramaFrozen=false,dramaWasDown=false,dramaScanT=0,dramaHold=-1,dramaLP=null,dramaHz=22000,dramaTitleOn=false,dramaPulseOp=0,dramaWave=0,dramaBoss=false;
// The frame (from dopaFrame): advance drama on the frame's own clamped step (so a slow device stretches its moments
// with the game, and a pause, the descent card or a level's warm-up holds them), feed the score its dread, and scale
// this frame's simulation step for slow motion.
function dramaTime(dt,sdt){
  if(!drama)return sdt;
  const play=state==='play',hold=state==='pause'||state==='descend'||(levelWarmUntil&&performance.now()<levelWarmUntil);
  const down=!!(downRec&&downRec.down);
  if(down!==dramaWasDown){dramaWasDown=down;if(!down)drama.getUp();else if(dramaAuto&&play){drama.knockdown(0);playStinger('down','down');}}
  const I=dramaIn;I.play=play;I.health=dramaAuto?P.health:100;I.down=down;I.coop=!!NET.inGame;I.motion=preferences.motion;I.effects=preferences.effects;
  I.since=playerAudio&&playerAudio.sinceBeat?playerAudio.sinceBeat():-1;
  // QA stills: the whole picture held as it is, heartbeat included.
  if(dramaFrozen)return play&&!NET.inGame?sdt*drama.pose.timeScale:sdt;
  const pose=drama.update(hold?0:dt,I);
  for(let i=0;i<pose.events.length;i++)if(pose.events[i]==='impact'&&play){
    if(preferences.motion){camFX.land(9);camFX.addTrauma(.35);}sThud(P.pos.x,.1,P.pos.z,.6,60);controls?.haptic('hurt');}
  bodyIn.dread=play?pose.dread:0;
  if(AC&&hurtLP)dramaMuffle(play?pose.muffle:0);
  return play&&!NET.inGame?sdt*pose.timeScale:sdt;
}
// Near death, down or in slow motion the world goes dull: a low-pass of its own after the hurt one, so neither
// automation fights the other.
function dramaMuffle(m){
  if(!dramaLP){
    try{const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=22000;f.Q.value=.6;f.connect(hurtOut);hurtLP.connect(f);hurtLP.disconnect(hurtOut);dramaLP=f;}
    catch(e){dramaLP=false;}
  }
  if(!dramaLP)return;
  const hz=m>.01?Math.max(400,22000*Math.pow(.012,m)):22000;
  if(Math.abs(hz-dramaHz)>dramaHz*.03){dramaHz=hz;dramaLP.frequency.setTargetAtTime(hz,AC.currentTime,.09);}
}
// Arriving on a level (startFloor, startCoopRound): forget the last one's moments; the first time this run on a level,
// from its start, the establishing shot. force: QA.
function dramaIntro(arrive,force){
  if(!drama)return false;
  drama.reset();dramaWasDown=!!(downRec&&downRec.down);dramaWave=0;dramaBoss=false;dramaScanT=1.5;
  if(!force&&(!dramaAuto||arrive==='back'||dramaSeen.has(floor)))return false;
  dramaSeen.add(floor);
  if(cinematic())return false;
  const parts=String(TEXT().intro||'').split(' · '),rest=parts.slice(2).join(' · ');
  const code=FLOOR().code,name=parts.length>2?parts[1]:FLOOR().name,sub=(rest.match(/^[^.!?]*[.!?]/)||[rest])[0].trim();
  const y=P.pos.y+(P.eye||EYE),shot=preferences.motion?dramaShot(P.pos.x,y,P.pos.z,P.yaw):{outdoor:false,back:0,up:0,side:1};
  drama.startIntro({code,name,sub,eye:{x:P.pos.x,y,z:P.pos.z},yaw:P.yaw,outdoor:shot.outdoor,motion:preferences.motion,back:shot.back,up:shot.up,side:shot.side});
  $('dramaCode').textContent=code;$('dramaName').textContent=name;$('dramaSub').textContent=sub;
  return true;
}
// Where the shot can start: the open one (high and far behind) above ground where the way to it is clear, else the
// widest indoor one that fits, else a short push in.
function dramaShot(x,y,z,yaw){
  const I=DRAMA.TUNING.intro,first=Math.random()<.5?1:-1;
  const fits=(shot,k,side)=>{const a=yaw+side*shot.orbit,back=shot.back*k,s=shot.side*k*side,cy=y+shot.up*k;
    const cx=x+Math.sin(a)*back+Math.cos(a)*s,cz=z+Math.cos(a)*back-Math.sin(a)*s;
    return !blocksRay(cx,cy,cz)&&sightLine(x,y,z,cx,cy,cz)&&sightLine(cx,cy,cz,x,cy,z);};
  const tries=(shot,ks,outdoor)=>{for(const k of ks)for(const side of [first,-first])if(fits(shot,k,side))return {outdoor,back:shot.back*k,up:shot.up*k,side};return null;};
  return ((FLOOR().outdoor||ownWorld())&&tries(I.open,[1,.7,.45],true))||tries(I.indoor,[1,.7,.45,.25],false)||{outdoor:false,back:.3,up:.15,side:first};
}
// Movement waits while the shot has the camera; any key, click or tap rushes it on (and is swallowed by it).
function dramaLocked(){return !!drama&&state==='play'&&drama.pose.locked;}
function dramaSkip(){return !!drama&&state==='play'&&drama.skipIntro();}
addEventListener('keydown',e=>{if(!e.repeat&&state==='play'&&e.code!=='Escape')dramaSkip();},{capture:true});
addEventListener('pointerdown',e=>{if(state==='play'&&(e.pointerType==='touch'||document.pointerLockElement===canvas))dramaSkip();},{capture:true});
const dramaBars=()=>drama&&state==='play'?drama.pose.bars:0;
const dramaFov=()=>drama&&state==='play'?drama.pose.view.fov:0;
// The render path, after the eclipse's cinematic (which always wins): the view's tilt, the shot's camera, the title, the
// letterbox, the CSS pulse when there is no film pipeline, and ten times a second, who can be seen.
function dramaCine(cine,dt){
  if(!drama)return;
  const pose=drama.pose,play=state==='play';
  if(play&&!(cine&&cine.weight>.01)){
    const V=pose.view;if(V.pitch||V.roll){camera.rotation.x+=V.pitch;camera.rotation.z+=V.roll;}
    const C=drama.cinema(P.pos.x,P.pos.y+P.eye,P.pos.z,P.yaw,P.pitch);
    if(C.weight>0){_dramaE.set(C.pitch,C.yaw,C.roll);_dramaQ.setFromEuler(_dramaE);_dramaV.set(C.x,C.y,C.z);
      camera.position.lerp(_dramaV,C.weight);camera.quaternion.slerp(_dramaQ,C.weight);if(C.weight>.05)fpRig.visible=false;}
  }
  const title=play&&pose.title;if(title!==dramaTitleOn){dramaTitleOn=title;$('dramaTitle').classList.toggle('on',title);}
  // Letterbox: the taller of the eclipse's bars (written above into data-k) and the shot's; rewritten only on a change.
  const el=$('cineBars');
  if(el){const c=Number(el.dataset.k)||0,b=Math.max(c,dramaBars()),k=b.toFixed(2)+'/'+(el.dataset.k||'');
    if(el.dataset.d!==k){el.dataset.d=k;el.style.setProperty('--bars',b.toFixed(2));document.body.classList.toggle('cinematic',b>.05);}}
  // Written in steps of 1/32, on a compositor layer of its own that exists only while it shows (styles.css).
  const op=play&&!(fx&&fx.enabled)?Math.round(Math.min(.95,pose.post.vignette*.9+pose.post.pulse*.6)*32)/32:0;
  if(op!==dramaPulseOp){const el=$('dramaPulse');if((op>0)!==(dramaPulseOp>0))el.classList.toggle('on',op>0);dramaPulseOp=op;el.style.opacity=String(op);}
  dramaScan(dt);
}
// The film look: colour drains, the edge darkens and pulses, the centre pulls in (the slow-motion blur).
ENV_MODS.push({
  apply(look){if(drama&&state==='play')look.exposure*=drama.pose.post.exposure;},
  post(u){if(!drama||state!=='play')return;const p=drama.pose.post;u.saturation.value*=p.saturation;u.vignette.value=Math.min(1,u.vignette.value+p.vignette);
    if(u.slowmo)u.slowmo.value=Math.max(u.slowmo.value,Math.min(1,p.tunnel));}
});
// In view: inside a cone round the line of sight, close enough, nothing in between.
function dramaSees(ex,ey,ez,lx,ly,lz,x,y,z,d,far){
  if(d>far)return false;
  const dx=x-ex,dy=y-ey,dz=z-ez,l=Math.hypot(dx,dy,dz);
  if(l<.6)return true;
  return (dx*lx+dy*ly+dz*lz)/l>.77&&sightLine(ex,ey,ez,x,y,z);
}
// Who is about: a hunter first seen close is a reveal (once an encounter); chasers closing in unseen are dread.
function dramaScan(dt){
  if((dramaScanT-=dt)>0)return;
  const step=.1-dramaScanT;dramaScanT=.1;
  let dread=0;
  if(dramaAuto&&state==='play'){
    const ex=camera.position.x,ey=camera.position.y,ez=camera.position.z,cp=Math.cos(P.pitch),lx=-Math.sin(P.yaw)*cp,ly=Math.sin(P.pitch),lz=-Math.cos(P.yaw)*cp;
    for(let i=0;i<monCount;i++){const m=monsters[i];
      if(!m||m.dead||m.dormant||m.roost||!m.spawned){if(m)drama.forget(m);continue;}
      const d=Math.hypot(m.pos.x-ex,m.pos.z-ez),chase=m.state==='chase';
      const seen=dramaSees(ex,ey,ez,lx,ly,lz,m.pos.x,(m.stats.height||1.7)*.6,m.pos.z,d,chase?24:13);
      if(drama.sight(m,d,seen,true,step))dramaReveal(m.kind);
      if(chase&&!seen&&d<24)dread=Math.max(dread,Math.min(1,(24-d)/19));
    }
    if(typeof nem!=='undefined'&&nem&&nem.g&&nem.g.visible&&!nem.dead){
      const d=Math.hypot(nem.pos.x-ex,nem.pos.z-ez);
      if(drama.sight('follower',d,dramaSees(ex,ey,ez,lx,ly,lz,nem.pos.x,1.2,nem.pos.z,d,13),true,step))dramaReveal('follower');
    }
    // The Eclipse is a horde: no first sightings there. The other worlds' few hunters count.
    const lw=ownWorld()&&!isEclipse()?levelWorld():null;
    if(lw&&lw.enemies)for(const e of lw.enemies()){
      if(e.dead||e.state==='down'){drama.forget(e);continue;}
      const d=Math.hypot(e.pos.x-ex,e.pos.z-ez),h=e.stats&&e.stats.height||1.7;
      if(drama.sight(e,d,dramaSees(ex,ey,ez,lx,ly,lz,e.pos.x,(e.pos.y||0)+h*.6,e.pos.z,d,13),true,step))dramaReveal(e.type||e.kind);
    }
  }
  drama.setDread(dramaHold>=0?dramaHold:Math.max(dread*dread*(3-2*dread),tension?tension.dread*(isEclipse()?.55:1):0));
}
function dramaReveal(kind){
  // Small ones are not worth the orchestra; an average one gets a short, low version, and not often.
  const level=levelOf(kind);if(level===1||level===2&&t<revealFree)return;
  const strength=level===2?.4:1;revealFree=t+50;hush(level===2?.25:.4,level===2?.5:.2);strikeFree=t+3;
  audioAfter(.16,()=>{if(preferences.effects)playStinger('reveal',kind,strength);});
  if(preferences.motion)camFX.addTrauma(.12);
}
// Which side of the view (x, z) is on: -1 left .. 1 right.
function dramaSide(x,z,d){return ((x-P.pos.x)*Math.cos(P.yaw)-(z-P.pos.z)*Math.sin(P.yaw))/Math.max(.01,d);}
// Every creature's rush, every frame (updateMonster; a guest's guestMonsters): one that comes close and leaves without
// a blow is a near miss.
function dramaWatch(m,d,rush){
  if(!drama||!dramaAuto||state!=='play')return;
  const x=dramaSide(m.pos.x,m.pos.z,d);
  if(drama.watch(m,d,m.stats.radius+PR+.35,rush&&localInDanger()&&grace<=0&&!P.hidden,x))dramaMiss(x,m.kind);
}
// The Follower's strike, dodged (nemesisStrikes).
function dramaDodge(m){
  if(!drama||!dramaAuto||state!=='play')return;
  const d=Math.hypot(m.pos.x-P.pos.x,m.pos.z-P.pos.z);if(d>5)return;
  const x=dramaSide(m.pos.x,m.pos.z,d);if(drama.nearMiss(x,'follower'))dramaMiss(x,'follower');
}
// The flinch toward it, and the air it tore (drama.js holds the moment of slow motion).
function dramaMiss(x,kind){
  if(preferences.motion)camFX.punch(-x*.45,.2);
  if(preferences.effects)playStinger('nearmiss',kind);
  controls?.haptic('hurt');
}
// A blow landed (takeDamage): under a quarter health in solo, a moment of adrenaline.
function dramaHurt(){
  if(!drama||!dramaAuto||state!=='play')return;
  if(drama.hurt(P.health)){playStinger('adrenaline','blow');if(preferences.motion)camFX.addTrauma(.25);}
}
// A boss falls (bossDown, the Congregation) or a wave is beaten: slow motion (solo), the boom, the camera settles.
function dramaClimax(kind){
  if(!drama||!dramaAuto)return;
  drama.climax(kind);playStinger(kind==='boss'?'climax':'wave',kind);
}
// The Eclipse (eclipseStep): a wave survived, the Congregation down.
function dramaEclipse(s){
  if(!drama)return;
  const wave=s.phase==='night'?s.wave:0,boss=!!s.boss;
  if(state==='play'){if(dramaBoss&&!boss)dramaClimax('boss');else if(wave>dramaWave&&dramaWave>0)dramaClimax('wave');
    if(wave>dramaWave){audioAfter(dramaWave>0?3.5:0,()=>{scoreSwell('horde');samples?.play('danger','low',{gain:.6,priority:4});});if(dramaWave>0)audioAfter(.7,()=>samples?.play('danger','riser',{nth:0,gain:.45,priority:4}));}
    if(boss&&!dramaBoss){hush(.8,.12);audioAfter(.35,()=>{scoreSwell('boss');samples?.play('danger','riser',{nth:0,gain:.55,priority:4});});audioAfter(3.1,()=>samples?.play('danger','low',{gain:.9,priority:4}));}}
  dramaWave=wave;dramaBoss=boss;
}
function dramaSnapshot(){
  if(!drama)return null;
  return {...drama.snapshot(),auto:dramaAuto,seen:[...dramaSeen],titleOn:dramaTitleOn,pulseCss:dramaPulseOp,muffleHz:dramaLP?Math.round(dramaLP.frequency.value):null,
    camera:{x:camera.position.x,y:camera.position.y,z:camera.position.z},eye:{x:P.pos.x,y:P.pos.y+P.eye,z:P.pos.z},rigVisible:fpRig.visible};
}
// QA (HollowTest.drama): 'auto' on/off, 'intro' now, 'skip', 'knockdown', 'getup', 'nearMiss' (x), 'reveal' (kind),
// 'adrenaline', 'climax' ('boss'|'wave'), 'dread' (0..1, or -1 to let the scan steer), 'freeze' (hold drama's clock,
// for stills); anything else: the state.
function dramaQA(cmd,value){
  if(!drama)return null;
  const T=DRAMA.TUNING;
  if(cmd==='auto')dramaAuto=value!==false;
  else if(cmd==='intro'){dramaSeen.delete(floor);dramaIntro('start',true);}
  else if(cmd==='skip')dramaSkip();
  else if(cmd==='knockdown'){drama.knockdown(Number(value)||0);playStinger('down','down');}
  else if(cmd==='getup')drama.getUp();
  else if(cmd==='nearMiss'){const x=Math.max(-1,Math.min(1,Number(value)||.6));if(drama.nearMiss(x,'qa'))dramaMiss(x,'qa');}
  else if(cmd==='reveal'){if(drama.sight('qa'+(drama.snapshot().counts.reveal||0)+'-'+frame,8,true,true,.1))dramaReveal(String(value||'qa'));}
  else if(cmd==='adrenaline'){if(drama.slowMo('adrenaline',T.adrenaline.length,T.adrenaline.scale))playStinger('adrenaline','qa');}
  else if(cmd==='climax'){const was=dramaAuto;dramaAuto=true;dramaClimax(value==='wave'?'wave':'boss');dramaAuto=was;}
  else if(cmd==='freeze')dramaFrozen=value!==false;
  else if(cmd==='dread')dramaHold=Number.isFinite(Number(value))?Math.min(1,Number(value)):-1;
  return dramaSnapshot();
}
function fnv(str){let h=0x811c9dc5;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h.toString(36);}
function encodeResult(r){const o={n:r.name,t:r.time,k:r.kills,a:r.at};if(r.score)o.s=r.score;if(r.mode==='coop'){o.m='coop';if(r.partner)o.p=r.partner;}if(r.escaped===false)o.e=0;
  const j=JSON.stringify(o);const b=btoa(unescape(encodeURIComponent(j))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');return 'HOLLOW-'+b+'-'+fnv('hollow|'+j);}
function decodeResult(code){
  const m=String(code).trim().match(/^HOLLOW-([A-Za-z0-9_-]+)-([a-z0-9]+)$/);if(!m)return null;
  try{let b=m[1].replace(/-/g,'+').replace(/_/g,'/');while(b.length%4)b+='=';const j=decodeURIComponent(escape(atob(b)));
    if(fnv('hollow|'+j)!==m[2])return null;const o=JSON.parse(j);return cleanRow({name:o.n,time:o.t,kills:o.k,at:o.a,score:o.s,mode:o.m,partner:o.p,escaped:o.e!==0});}catch(e){return null;}
}
function localBest(){const me=nameKey(playerName);return localScores.map(cleanRow).filter(r=>r&&(!me||nameKey(r.name)===me)).sort(compareRuns)[0]||null;}
function copyCode(codeEl,btn){const txt=codeEl.textContent;
  const done=()=>{btn.textContent='Copied';setTimeout(()=>btn.textContent='Copy code',1600);};
  const sel=()=>{try{const r=document.createRange();r.selectNodeContents(codeEl);const s=getSelection();s.removeAllRanges();s.addRange(r);btn.textContent='Press Ctrl+C';}catch(e){}};
  try{navigator.clipboard.writeText(txt).then(done,sel);}catch(e){sel();}}
function updateShare(){
  const posting=sharedRows!==null&&canPost!==false;
  const best=localBest();
  const onBoard=best&&sharedRows&&sharedRows.some(r=>nameKey(r.name)===nameKey(best.name)&&r.mode===best.mode&&compareRuns(r,best)<=0);
  const show=!posting&&sharedState!=='loading'&&best&&!onBoard;
  $('menuShare').hidden=!show;if(show)$('menuCode').textContent=encodeResult(best);
  $('importForm').hidden=!(amOwner&&scoresCol);
}
// Rows without the newer fields are solo escapes, the only results the board used to keep.
function cleanRow(r){if(!r||typeof r!=='object')return null;const time=Number(r.time),escaped=r.escaped!==false,mode=r.mode==='coop'?'coop':'solo';if(!isFinite(time)||time<0||(escaped&&time<=0))return null;
  return {name:String(r.name||'Someone').slice(0,18),time,kills:Math.max(0,Math.min(12,Number(r.kills)||0)),score:Math.max(0,Math.min(1e6,Math.floor(Number(r.score)||0))),
    mode,partner:mode==='coop'?String(r.partner||'').slice(0,18):'',escaped,at:Number(r.at)||0,uid:r.uid||null,imported:!!r.imported};}
// Same order as the server: escapes first, then higher score, then the faster escape or longer survival.
function compareRuns(a,b){return (b.escaped-a.escaped)||(b.score-a.score)||(a.escaped?a.time-b.time:b.time-a.time)||(a.at-b.at);}
function nameKey(n){return String(n||'').replace(/\s+/g,' ').trim().toLowerCase();}
function fmtScore(n){return String(Math.max(0,Math.floor(Number(n)||0))).replace(/\B(?=(\d{3})+(?!\d))/g,',');}
function runSummary(r){return [(r.escaped?'escaped in ':'lasted ')+fmtTime(r.time),r.score?fmtScore(r.score)+' pts':'',r.mode==='coop'?'co-op'+(r.partner?' with '+r.partner:''):''].filter(Boolean).join(' · ');}
// ===== I2: audio integration =====
// Creature voices (audio.js), the player's body (player-audio.js) and the weapons (weapon-audio.js) are driven from
// here; call sites elsewhere only make short calls into this section.
if(!window.HollowPlayerAudio||!window.HollowWeaponAudio)throw new Error('A local game asset could not be loaded.');
const VOICE_PRIORITY={breath:0,step:1,idle:2,pain:2,spot:3,chase:3,whisper:2,moan:2,chatter:2,notice:3,laugh:3,growl:3,howl:3,snarl:3,attack:4,death:4,scream:4,wake:4,cry:4};
// Footsteps by weight: the Warden's tread carries, the others creep about 3-4.5 dB under it.
const STEP_LEVEL={warden:1,stalker:.85,crawler:.85,shrieker:.85};
const audioLater=[],audioLog=[],shotHit={headshot:false,armored:false,heavy:false};
const bodyIn={active:false,stamina:1,exhausted:false,running:false,moving:false,danger:0,chase:false,health:100,effects:true,hidden:false};
// A threat call ducks the player's body bus (heartbeat, grunts, chase music): [max distance m, gain, hold s].
const DUCK={spot:[20,.65,.9],scream:[30,.4,1.4],wake:[30,.45,1.4],notice:[20,.65,.9],howl:[45,.7,1.2],snarl:[10,.6,.8],laugh:[12,.7,1],whisper:[10,.7,1.2]};
let reloadEmpty=false,audioFault=false,audioSeq=0,bodyBus=null,duckFree=0,duckDepth=1,duckEnd=0;
// Master safety limiter: a fast high-ratio compressor (its automatic makeup gain trimmed back out), then a soft
// ceiling at -0.63 dBFS, so a pile-up of shots, screams and stingers never clips. Returns the chain's input.
function masterOut(){
  const comp=AC.createDynamicsCompressor(),trim=AC.createGain(),ceiling=AC.createWaveShaper(),curve=new Float32Array(2049);
  comp.threshold.value=-4;comp.knee.value=3;comp.ratio.value=20;comp.attack.value=.002;comp.release.value=.12;
  trim.gain.value=.816;
  for(let i=0;i<curve.length;i++){const x=i/1024-1,a=Math.abs(x);curve[i]=Math.sign(x)*(a<.8?a:.8+.15*Math.tanh((a-.8)/.15));}
  ceiling.curve=curve;ceiling.oversample='none';
  comp.connect(trim);trim.connect(ceiling);ceiling.connect(AC.destination);
  return comp;
}
// HollowPlayerAudio's own bus. A scream, a rush notice, a laugh or a whisper nearby ducks it, so the call cuts through a
// racing heartbeat and the chase bed; a stinger is never ducked and holds ducking off for 1.5 s.
function bodyOut(){bodyBus=AC.createGain();bodyBus.connect(master);return bodyBus;}
function bodyGain(value,tau){const g=bodyBus.gain,now=AC.currentTime;g.cancelScheduledValues(now);g.setValueAtTime(g.value,now);g.setTargetAtTime(value,now,tau);}
function duckBody(cue,d){
  const k=DUCK[cue],now=AC.currentTime;if(!k||!bodyBus||d>k[0]||now<duckFree)return;
  duckDepth=now<duckEnd?Math.min(duckDepth,k[1]):k[1];duckEnd=Math.max(duckEnd,now+k[2]);
  bodyGain(duckDepth,.03);bodyBus.gain.setTargetAtTime(1,duckEnd,.25);
}
// The music only swells for a horror (SWELLS): a kill or a thing picked up is a small sound of its own.
function playStinger(cue,kind,strength=1){
  if(window.HollowScore?.SWELLS.includes(cue)&&strength>.3)scoreSwell(cue,strength);
  if(!playerAudio||playerAudio.stinger(cue,strength)==null)return false;
  logCue('player',cue,kind);duckFree=AC.currentTime+1.5;duckEnd=0;if(bodyBus)bodyGain(1,.02);
  return true;
}
/* background score (score.js) */
// A quiet dark bed under every level (about 20% of the mix) that swells and climbs in pitch for a few seconds when a
// horror starts: every stinger above, a wave or the Congregation coming, the moon turning, the Follower showing itself.
// Any mode can call scoreSwell(kind); kinds are HollowScore.SWELLS. ?music=0 (or preferences.music=false) keeps it off.
const SCORE_ON=new URLSearchParams(location.search).get('music')!=='0'&&preferences.music!==false;
function scoreInit(){
  if(!window.HollowScore||score)return;
  try{musicBus=AC.createGain();musicBus.connect(master);score=HollowScore.create({context:AC,output:musicBus});score.setEnabled(SCORE_ON);}catch(e){score=null;console.warn('[The Hollow] score unavailable:',e);}
}
function scoreSwell(kind,k){if(score&&score.swell(kind,k)!=null)logCue('score',kind);}
function scoreFrame(dt,active,chase){
  if(score)score.update(dt,{active,paused:state==='pause',danger:Math.min(tension?Math.max(danger*.8,tension.threat):danger,bodyIn.drama??1),dread:bodyIn.dread||0,chase,effects:preferences.effects});
}
// A short ring buffer of played cues for QA (HollowGame.snapshot().audioLog).
function logCue(src,cue,kind){audioLog.push({n:++audioSeq,t:Math.round(t*1000)/1000,src,cue,kind:kind||null});if(audioLog.length>96)audioLog.shift();}
function audioAfter(delay,fn){if(AC)audioLater.push({at:AC.currentTime+delay,fn});}

/* recorded sounds (samples.js) and the danger director (tension.js) */
// Phones decode at 24 kHz, do without the shared echo and play fewer things at once. ?samples=0 keeps every sound synthesized.
const SAMPLES_ON=!!window.HollowSamples&&new URLSearchParams(location.search).get('samples')!=='0';
const tension=window.HollowTension?HollowTension.create():null;
let musicBus=null,strikeFree=0,revealFree=0,swingFree=0,tensionT=0,oldVoices=false,feetAt=new Map();
const levelOf=species=>window.HollowTension&&HollowTension.LEVEL_OF[species]||(species==='follower'?3:2);
// Nothing sounds behind a menu, a pause screen or an end screen: one gate in front of the speakers, closed at once and
// opened softly. What was playing goes on behind it, so a co-op world is simply there again.
const SILENT=new Set(['menu','pause']),ENDED=new Set(['win','dead','coopEnd']);
function gateSound(){
  if(!playGate)return;const open=!SILENT.has(state)&&!ENDED.has(state);if(open===gateOpen)return;gateOpen=open;
  const g=playGate.gain,now=AC.currentTime;g.cancelScheduledValues(now);g.setValueAtTime(g.value,now);g.linearRampToValueAtTime(open?1:0,now+(open?.35:ENDED.has(state)?3:.12));
}
const soundUrl=url=>window.HollowStamp?HollowStamp(url,ASSET_QUERY):url+ASSET_QUERY;
function samplesInit(){
  if(!SAMPLES_ON||samples)return;
  const low=qualityLevel==='low';
  try{samples=HollowSamples.create({context:AC,output:master,rate:low?24000:32000,space:!low,voices:low?12:20}).from(new URL('audio/fx/',document.baseURI).href,soundUrl);}
  catch(e){samples=null;console.warn('[The Hollow] recorded sounds unavailable:',e);}
}
// The older voice banks: the mazes' monsters, and any monster whose own recording did not come.
function loadOldVoices(){
  if(oldVoices||!creatureAudio)return;oldVoices=true;
  creatureAudio.loadBank(new URL('audio/creatures/',document.baseURI).href,soundUrl).catch(e=>console.warn('[The Hollow] creature voices unavailable:',e));
}
// Every place: who lives there (their throats are loaded, the last place's let go) and the air it has.
function soundPlace(){
  return isEclipse()?['plain',['zombie','ghoul','crawler','burnt','colossus','wraith','fiend']]:isOssuary()?['plain',['shade','eclipsed']]:
    isHeart()?['cave',['ringer','drowned','mother']]:isCity()?['city',['lurker','hound','brute','mimic']]:['hall',[]];
}
const THROAT_PACKS=['dead','wet','hound','giant','shade','wing','stalk'];
function audioPlace(){
  feetAt.clear();tension?.reset();
  if(!AC||!ownWorld()||!samples)loadOldVoices();
  if(!samples)return;
  const [air,kinds]=soundPlace(),want=samples.throats(kinds.concat(NEM_ON?'follower':[]));
  samples.space(air);samples.drop(...THROAT_PACKS.filter(name=>!want.includes(name)));
  samples.load('guns','foley','steps','danger',...want,'dread').then(()=>{if(want.some(name=>!samples.has(name)))loadOldVoices();});
}
// The world and the music hold their breath for a moment before something strikes: silence is what makes it loud.
function hush(seconds,depth=.15){
  if(!AC||state!=='play')return;const now=AC.currentTime;
  for(const bus of [worldBus,musicBus])if(bus){const g=bus.gain;g.cancelScheduledValues(now);g.setValueAtTime(g.value,now);g.linearRampToValueAtTime(depth,now+.07);g.setValueAtTime(depth,now+Math.max(.08,seconds));g.setTargetAtTime(1,now+Math.max(.08,seconds),.35);}
}
// What is underfoot, by the country: the plain is ash and earth, the white city's soft ground is salt.
function stepSound(kind){return kind==='grass'?(isEclipse()||isHeart()?'dirt':isOssuary()?'gravel':'grass'):kind==='carpet'||kind==='wood'||kind==='metal'?kind:'stone';}
let stepSide=1;
function recordedStep(vol,kind){
  if(!samples)return false;stepSide=-stepSide;
  return !!samples.play('steps',stepSound(kind),{gain:vol*STEP_GAIN,rate:rnd(.94,1.06),pan:stepSide*.12,priority:1});
}
const STEP_GAIN=2.6;
// Monsters on foot: the nearest few are heard walking, each stride where the body is. Fliers and robes make no steps.
const FEET={zombie:['bare',.8,1],ghoul:['bare',1,.82],burnt:['bare',.95,1.1],crawler:['claw',.7,1],colossus:['tread',2.6,.8],
  shade:['bare',.95,.94],eclipsed:['tread',1.9,.86],ringer:['bare',1,.86],drowned:['claw',.75,.9],ashen:['bare',.95,1.05],mother:['tread',2.2,.9],
  lurker:['bare',1,.9],grinner:['bare',.9,1.08],hound:['claw',.7,1.05],brute:['tread',1.25,1.1]};
const _near=[];
function monsterFeet(){
  if(!samples||!samples.has('steps'))return;
  _near.length=0;
  for(const o of threatList)if(o.d<26&&FEET[o.e.type]&&o.e.pos.y<1.5)_near.push(o);
  _near.sort((a,b)=>a.d-b.d);
  for(let i=0,most=qualityLevel==='low'?2:3;i<_near.length&&i<most;i++){
    const e=_near[i].e,[sound,stride,rate]=FEET[e.type];let f=feetAt.get(e);
    if(!f){feetAt.set(e,{x:e.pos.x,z:e.pos.z,walked:Math.random()*stride});continue;}
    const moved=Math.hypot(e.pos.x-f.x,e.pos.z-f.z);f.x=e.pos.x;f.z=e.pos.z;if(moved>3)continue;
    if((f.walked+=moved)<stride)continue;f.walked%=stride;
    const heavy=sound==='tread',behind=!_near[i].seen,level=levelOf(e.type);
    samples.at('steps',sound,e.pos.x,.1,e.pos.z,{gain:[0,.6,1,1.3,2][level]*(behind?1.25:1)*rnd(.8,1),rate:rate*rnd(.93,1.07),ref:heavy?5:2.4,rolloff:heavy?1:1.25,hrtf:behind&&qualityLevel!=='low',priority:heavy?2:0,wet:samples.wetness(_near[i].d)*.4});
    if(e.boss&&_near[i].d<22&&preferences.motion)camFX.addTrauma(.1*(1-_near[i].d/22));
  }
  if(feetAt.size>40)feetAt.clear();
}
/* Ten times a second: who is near, who hunts, who is behind. The answer drives the drums, the music and the dread, and
   now and then a moment worth a sound of its own. Only true things are told: a sting always has a monster in it. */
const threatList=[],FLY_HUNT=new Set(['warn','dive']),ROAMS=new Set(['roam','search','rise','circle','retreat']);
function threatOf(e,id,x,y,z,hunting,weight,level){
  const cp=Math.cos(P.pitch),dx=x-P.pos.x,dz=z-P.pos.z,d=Math.hypot(dx,dz);if(d>45)return;
  const ahead=d<.6||(-dx*Math.sin(P.yaw)-dz*Math.cos(P.yaw))*cp/d>.62;
  threatList.push({e,id,d,x,y,z,hunting,seen:ahead,weight,level});
}
function tensionFrame(dt,active){
  if(!tension||(tensionT+=dt)<.1)return;
  const step=tensionT;tensionT=0;threatList.length=0;
  if(active&&ownWorld()){
    const lw=levelWorld(),under=lw.open?.isUnder,mine=under?under(P.pos.z):false;
    if(lw.enemies)for(const e of lw.enemies()){
      if(e.dead||e.state==='down'||e.state==='gone'||under&&under(e.pos.z)!==mine)continue;
      const fly=!!e.K?.fly;
      threatOf(e,e,e.pos.x,(e.pos.y||0)+(e.stats?.head||1.6)*.8,e.pos.z,fly?FLY_HUNT.has(e.state):!ROAMS.has(e.state),[0,.6,1,1.2,1.6][levelOf(e.type)],levelOf(e.type));
    }
    if(nem?.g?.visible&&!nem.dead)threatOf(nem,nem,nem.pos.x,1.4,nem.pos.z,nem.state==='chase'||nemLastPhase==='windup',1.2,3);
    // Is it truly in sight? Only worth a look for the nearest few.
    threatList.sort((a,b)=>a.d-b.d);
    for(let i=0;i<threatList.length&&i<6;i++){const o=threatList[i];if(o.seen)o.seen=sightLine(P.pos.x,P.pos.y+P.eye,P.pos.z,o.x,o.y,o.z);}
  }
  for(const e of tension.update(step,{active,safe:grace>3||cinematic()||!localInDanger(),threats:threatList}))tensionMoment(e);
  if(active)monsterFeet();
}
function tensionMoment(e){
  logCue('danger',e.type,e.id?.type||null);
  if(e.type==='omen'){
    const a=e.bearing;samples?.at('dread','omen',P.pos.x+Math.cos(a)*e.distance,6,P.pos.z+Math.sin(a)*e.distance,{gain:1.5,ref:22,rolloff:.9,priority:2,wet:.35});return;
  }
  if(e.type==='release')return;
  // A boss: the world stops, then everything at once. (The Congregation makes its own entrance, dramaEclipse.)
  if(e.type==='boss'){
    if(!isEclipse()&&preferences.effects){strikeFree=t+8;hush(1.1,.06);
      audioAfter(.15,()=>samples?.play('danger','riser',{nth:1,gain:.5,priority:4}));
      audioAfter(.95,()=>{playStinger('chase','boss');scoreSwell('boss');samples?.play('danger','low',{gain:1,priority:4});const m=e.id;if(m&&!m.dead)sVoice(m.voiceKind||'warden','scream',m.pos.x,m.stats?.head||2.4,m.pos.z,1,m.type,true);});}
    return;
  }
  if(!preferences.effects||t<strikeFree)return;
  // A small one only gives itself away with its own voice; the strings and the drums are for more than that.
  if(e.level===1&&e.type==='contact')return;
  strikeFree=t+6;
  if(e.type==='contact'){const strong=e.level>2;hush(strong?.5:.3,strong?.12:.45);audioAfter(strong?.42:.25,()=>playStinger('chase','contact',strong?1:.42));return;}
  // Something close and unseen: the world drops away, and its own voice comes from where it is.
  if(e.level===1)hush(.5,.5);else{hush(.7,.2);audioAfter(.12,()=>playStinger('behind',e.id?.type,e.level===2?.6:1));}
  audioAfter(.3,()=>{const m=e.id;if(m&&!m.dead)sVoice(m.voiceKind||'stalker','growl',m.pos.x,1.4,m.pos.z,1,m.nemesis?'follower':m.type,true);});
}

/* creature voices */
// One creature cue at a world position, gated by distance, the effects setting and the voice budget; walls muffle it.
// species: which monster it is, for the recorded throats (samples.js THROATS).
function sVoice(kind,cue,x,y,z,volume=1,species=null,must=false){
  if(!creatureAudio)return null;
  const spectating=state==='spect'||state==='pause'&&prevState==='spect',viewer=spectating?watched().pos:P.pos,d=Math.hypot(viewer.x-x,viewer.z-z);
  if(d>(cue==='breath'?16:cue==='whisper'?10:cue==='chatter'?14:cue==='scream'||cue==='howl'?60:cue==='wake'||cue==='cry'?48:38))return null;
  if(!preferences.effects){
    if(cue==='notice'||cue==='spot'||cue==='attack'||cue==='scream'||cue==='laugh'||cue==='howl'||cue==='wake'||cue==='cry'){if(d>38)return null;cue='breath';volume*=.65;}
    else if(cue==='whisper'||cue==='moan'||cue==='idle'||cue==='growl'||cue==='chase'||cue==='snarl'||cue==='chatter')volume*=.5;
  }
  // One voice at a time that you can place frightens more than thirty at once (tension.js: who may speak, how loud).
  if(species&&cue!=='step'&&tension){
    // The blow itself is always heard, whoever strikes: the voice is for the ones who may speak.
    if(cue==='attack'&&d<9&&(AC.currentTime>=swingFree||levelOf(species)>2)){swingFree=AC.currentTime+.25;samples?.at('foley','swing',x,y,z,{gain:[0,.8,1.1,1.3,2][levelOf(species)],rate:levelOf(species)===4?.68:rnd(.9,1.08),ref:3,priority:3});}
    const loud=tension.voice(species,cue,d,must);if(!loud)return null;volume*=loud;
  }
  if(cue==='step'&&species==='follower'&&samples?.at('steps','bare',x,y,z,{gain:1.5*volume,rate:.84*rnd(.95,1.05),ref:2.6,hrtf:qualityLevel!=='low',priority:1})){logCue('creature',cue,kind);return null;}
  if(!voiceRoom(cue))return null;
  const eye=spectating?(watched().raw.y||0)+(watched().raw.crouch?1:EYE):P.pos.y+P.eye;
  const id=creatureAudio.play(kind,cue,{x,y,z,volume,species,distance:d,occluded:!sightLine(viewer.x,eye,viewer.z,x,y,z)});
  if(id!=null){logCue('creature',cue,kind);duckBody(cue,d);}
  return id;
}
// A full mix gives up its oldest lowest-priority voice: a growl, laugh or scream must never take a rush's notice.
function voiceRoom(cue){
  if(VOICE_PRIORITY[cue]<3||cue==='notice'||cue==='spot'||cue==='attack'||cue==='death'||cue==='wake'||cue==='cry')return true;
  const s=creatureAudio.snapshot();if(s.activeVoices<s.maxVoices)return true;
  let victim=null;for(const v of s.voices)if(!victim||VOICE_PRIORITY[v.cue]<VOICE_PRIORITY[victim.cue])victim=v;
  return !victim||victim.cue!=='notice';
}
function vox(m){return m.vox||(m.vox={state:null,whisperT:rnd(2,6),moanT:rnd(8,16),laughT:0,laughed:false,chargeT:0,lungeCD:0,lunge:0,painAt:-99,killed:false,said:{attack:-99,scream:-99}});}
function playerSees(m){return watchingMonster(m,{x:P.pos.x,z:P.pos.z,yaw:P.yaw,torch:torchOn})&&los(P.pos.x,P.pos.z,m.pos.x,m.pos.z);}
// The voice timer plus the moments that matter: a chase starting, a stare, a hiding player, a whisper behind your back.
const WEEPERS=new Set(['stalker','crawler']);let cryAt=-99;
function monsterVoice(m,dt){
  const v=vox(m),d=Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z);
  v.killed=false;v.whisperT-=dt;v.moanT-=dt;v.laughT-=dt;v.chargeT-=dt;v.lungeCD-=dt;
  if(m.lungeT>v.lunge+.05)audioOnLunge(m);
  v.lunge=m.lungeT;
  // The two spiders weep once they have found someone, and go on weeping as they close in.
  // A lurker makes no sound but the one breath the scare director gives it.
  if(m.state==='lurk'){v.state='lurk';return;}
  const weeps=WEEPERS.has(m.kind),hunting=m.state==='chase'||m.state==='stalk';
  v.cryT=(v.cryT||0)-dt;
  if(weeps&&hunting&&v.cryT<=0&&d<40&&t-cryAt>1.2){cryAt=t;v.cryT=rnd(4.5,7);m.voiceT=Math.max(m.voiceT,rnd(2.4,3.2));sCreature(m,'cry');}
  if(m.state!==v.state){
    const was=v.state;v.state=m.state;
    if(m.state==='stalk')v.laughed=false;
    // Losing the trail: a long howl that tells the whole floor it is still hunting.
    if(was==='chase'&&m.state==='search'&&t-howlAt>4){howlAt=t;m.voiceT=Math.max(m.voiceT,rnd(4,6));audioAfter(rnd(.2,.6),()=>{if(!m.dead&&!m.dormant)sCreature(m,'howl');});}
    // chargeCue plays the notice; the Warden and the Shrieker follow it with a scream, the sneaky kinds with a growl.
    if(m.state==='chase'&&v.chargeT<=0&&!weeps){
      const cue=m.kind==='warden'||m.kind==='shrieker'?'scream':'growl';v.chargeT=6;m.voiceT=Math.max(m.voiceT,rnd(2.2,3.4));
      if(t-v.said.scream>2)audioAfter(rnd(.35,.55),()=>{if(!m.dead&&m.state==='chase')sCreature(m,cue);});
    }
  }
  if(m.state==='stalk'){
    if(!v.laughed&&(m.watchT>.5||P.hidden&&d<8)){v.laughed=true;sCreature(m,'laugh');m.voiceT=Math.max(m.voiceT,2.5);return;}
    // (It holds its distance at about six metres, a hair over as often as under.)
    if(d<=6.6&&v.whisperT<=0&&!playerSees(m)){v.whisperT=rnd(8,14);sCreature(m,'whisper');m.voiceT=Math.max(m.voiceT,3);return;}
  }else if(m.state!=='chase'&&P.hidden&&d<8&&v.laughT<=0){v.laughT=rnd(20,30);sCreature(m,'laugh');m.voiceT=Math.max(m.voiceT,2.5);return;}
  if(m.voiceT>0)return;
  if(m.state==='chase'){
    // Within reach it snarls, fast and close; far off it may howl to the others.
    if(d<9){m.voiceT=rnd(.9,1.6);sCreature(m,'snarl');}
    else if(d>22&&t-howlAt>7&&Math.random()<.35){howlAt=t;m.voiceT=rnd(3,5);sCreature(m,'howl');}
    else{m.voiceT=rnd(1.6,3);sCreature(m,'growl');}
  }
  else if(m.state==='stalk'){m.voiceT=rnd(4.5,7.5);if(m.kind==='crawler'&&d<12&&Math.random()<.6)sCreature(m,'chatter',.8);else sCreature(m,'breath',.55);}
  else{
    m.voiceT=rnd(5,9);
    if(d<8&&v.whisperT<=0){v.whisperT=rnd(8,14);sCreature(m,'whisper');}
    else if(m.state==='search'&&d>10&&t-howlAt>8&&Math.random()<.3){howlAt=t;sCreature(m,'howl');}
    else if(m.kind==='crawler'&&d<12&&Math.random()<.4)sCreature(m,'chatter',.7);
    else if(v.moanT<=0&&Math.random()<.4){v.moanT=rnd(12,20);sCreature(m,'moan');}
    else sCreature(m,'breath',.85);
  }
}
// A lunge (a pounce, a door bash) growls, the Shrieker screams; a hit on the player already has its attack cue.
function audioOnLunge(m){
  const v=vox(m);if(v.lungeCD>0||t-v.said.attack<.8)return;
  v.lungeCD=m.kind==='shrieker'?8:3;sCreature(m,m.kind==='shrieker'?'scream':'growl');
}
// I1b's fire() hook (dopaShotEnd) reports each shot's result here once: info={m,headshot,kill,armored,result}.
function audioOnHit(info){
  const m=info&&info.m;if(!m||m.dead||info.kill)return;
  const v=vox(m);if(t-v.painAt<1.5)return;
  v.painAt=t;sCreature(m,m.type?'pain':'growl',m.kind==='warden'?.6:.85);m.voiceT=Math.max(m.voiceT,1.2);
}
function audioOnKill(info){
  const m=info&&info.m;if(!m)return;const v=vox(m);if(v.killed)return;v.killed=true;
  const level=levelOf(m.nemesis?'follower':m.type);
  if(m.pos&&(info.headshot||level>2))samples?.at('foley','gore',m.pos.x,1.1,m.pos.z,{gain:level>2?1.5:level===2?1.1:.7,rate:rnd(.88,1.08),ref:4,priority:2});
  const r=info.result;playStinger(info.headshot?'headshot':'kill',m.kind);
  if(r&&(r.count>=2||r.label==='WARDEN DOWN'))playStinger('streak',r.label);
}
// A blow that leaves the survivor standing (hurtfx.js plan): the world goes dull through the master low-pass and creeps
// back; a heavy one rings in the ears, straight into the output past the muffle.
function audioHurt(p){
  if(!AC||!hurtLP||!p)return;
  const now=AC.currentTime,f=hurtLP.frequency,mu=p.muffle;
  if(mu&&mu.amount>.02){
    const from=Math.min(22000,Math.max(100,f.value||22000)),to=Math.max(120,Math.min(from,mu.hz));
    f.cancelScheduledValues(now);f.setValueAtTime(from,now);f.exponentialRampToValueAtTime(to,now+.03);
    f.setTargetAtTime(22000,now+.03+mu.time*.35,mu.time*.3);
    logCue('player','muffle',p.kind||'blow');
  }
  const r=p.ring;
  if(r&&preferences.effects&&preferences.volume>0){
    const peak=.05*r.gain*preferences.volume,g=AC.createGain();g.gain.value=0;g.connect(hurtOut);
    g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(peak,now+.06);g.gain.setTargetAtTime(0,now+.06+r.time*.15,r.time*.3);
    for(const hz of [r.hz,r.hz*1.006]){const o=AC.createOscillator();o.type='sine';o.frequency.value=hz;o.connect(g);o.start(now);o.stop(now+.1+r.time*1.6);}
    logCue('player','ring',p.kind||'blow');
  }
}
// The killing blow lands under the scare hit; the kill sequence (HollowKillAudio) plays the rest.
function audioOnCaught(m){
  if(playerAudio)playStinger('scare','caught');
}

/* chaos director events (I1b calls this for every event) */
function audioChaosEvent(e){
  if(!e||!AC)return;
  if(e.type==='chaseStart'){playStinger('chase');return;}
  if(e.type==='surge'){if(playerAudio&&playerAudio.surge(e.intensity)!=null)logCue('player','surge');return;}
  if(e.type==='blackout'){sThud(P.pos.x,H-.1,P.pos.z,.45,110);logCue('world','blackout');return;}
  // chaosEvent() fills e.x/e.y/e.z (where the sparks fall, where the caption points) before it calls here.
  const placed=Number.isFinite(e.x)&&Number.isFinite(e.z);
  if(e.type==='sparks'){
    const l=Number.isInteger(e.light)?practicalLights[e.light]:null,o=placed?e:l&&l.position;
    if(o&&Number.isFinite(o.x))sSpark(o.x,Number.isFinite(o.y)?o.y:H-.3,o.z);else sSpark(P.pos.x+rnd(-2.5,2.5),H-.1,P.pos.z+rnd(-2.5,2.5));
    logCue('world','sparks');return;
  }
  let x=e.x,z=e.z;
  if(!placed){const b=Number(e.bearing),d=Number(e.distance);if(!Number.isFinite(b)||!Number.isFinite(d))return;x=P.pos.x+Math.cos(b)*d;z=P.pos.z+Math.sin(b)*d;}
  if(e.type==='scream'){sVoice('shrieker','scream',x,1.7,z);playStinger('scare');}
  else if(e.type==='slam'){sThud(x,1.4,z,.95,170);audioAfter(.11,()=>sThud(x,1.1,z,.4,320));logCue('world','slam');playStinger('scare');}
  else if(e.type==='whisper'){sVoice(Math.random()<.5?'stalker':'crawler','whisper',x,1.5,z);}
  else if(e.type==='laugh'){sVoice('stalker','laugh',x,1.6,z);}
}
function sSpark(x,y,z){
  if(!AC)return;const n=AC.currentTime,p=makePanner(2,1.2);setPos(p,x,y,z);
  for(let k=0,grains=preferences.effects?7:3;k<grains;k++){const st=n+rnd(0,.22),s=noiseSrc(),f=AC.createBiquadFilter(),g=AC.createGain();
    f.type='highpass';f.frequency.value=rnd(2500,6000);s.connect(f);f.connect(g);g.connect(p);env(g,st,.001,rnd(.06,.2),rnd(.015,.05));s.start(st,Math.random());s.stop(st+.08);}
  const o=AC.createOscillator(),og=AC.createGain();o.type='sawtooth';o.frequency.value=120;o.connect(og);og.connect(p);env(og,n,.004,.035,.18);o.start(n);o.stop(n+.25);
}

/* weapons */
function sShot(){
  if(!weaponAudio)return;const w=weaponDefs[weaponIndex],floor=stepKind();
  if(weaponAudio.shot(w.id,{aiming,ammo:mag,capacity:w.capacity,indoor:ownWorld()&&samples?(isCity()&&floor==='wood'?.7:0):floor==='grass'?0:1,effects:preferences.effects})!=null)logCue('weapon','shot',w.id);
  weaponAudio.casing(w.id,{surface:floor});
}
function sShotAt(x,z,weapon){
  if(!weaponAudio)return;const viewer=state==='spect'||state==='pause'&&prevState==='spect'?watched().pos:P.pos;
  weaponAudio.remoteShot(weaponDefs[weapon]?.id||'rifle',{x,y:1.5,z,occluded:!los(x,z,viewer.x,viewer.z),distance:Math.hypot(x-viewer.x,z-viewer.z)});
}
function sDry(){if(weaponAudio&&weaponAudio.dry(weaponDefs[weaponIndex].id)!=null)logCue('weapon','dry');}
function sReload(){const w=weaponDefs[weaponIndex];reloadEmpty=mag===0;if(weaponAudio&&weaponAudio.reload(w.id,w.reload,{empty:reloadEmpty})!=null)logCue('weapon','reload',w.id);}
function sPickup(type){playStinger(type==='fuse'?'fuse':'pickup',type);}
// Per pellet, once fire() has resolved it: flesh on monsters, the struck material on walls, doors and props.
// imp (hitzones.js impact()): where the round went picks the flesh sound (a cracking skull, a heavy torso thump...).
function audioBullet(hit,best,distance,wallDistance,imp){
  if(best){
    const m=best.m;
    if(m){if(best.headshot??best.y>m.stats.head)shotHit.headshot=true;if(m.kind==='warden')shotHit.armored=true;}
    if(weaponAudio&&weaponAudio.impact('flesh',{x:hit.x,y:hit.y,z:hit.z,distance,variant:imp?.variant,weight:imp?.weight})!=null)logCue('weapon','impact','flesh');
  }else if(wallDistance<48&&weaponAudio){
    const surface=surfaceAt(hit.x+_d.x*.08,hit.y+_d.y*.08,hit.z+_d.z*.08);
    if(weaponAudio.impact(surface,{x:hit.x,y:hit.y,z:hit.z,distance:wallDistance})!=null)logCue('weapon','impact',surface);
  }
}
function surfaceAt(x,y,z){
  if(y<=0||y>=H)return 'concrete';
  if(metalAt(x,z))return 'metal';
  for(const p of roomProps)if(y<p.h+.05&&Math.abs(x-p.x)<p.w/2+.1&&Math.abs(z-p.z)<p.d/2+.1)return p.h>1.3?'metal':'wood';
  return 'concrete';
}
// One tick per volley, on the same event as the visual hit marker.
function audioHitTick(){
  if(weaponAudio&&weaponAudio.hitMarker({headshot:shotHit.headshot,armored:shotHit.armored,heavy:!!shotHit.heavy})!=null)logCue('weapon','hitMarker',shotHit.headshot?'headshot':shotHit.armored?'armored':'body');
  shotHit.headshot=shotHit.armored=shotHit.heavy=false;
}

/* per frame, stopping and resuming */
function audioFrame(dt){
  if(!AC)return;
  try{
    const now=AC.currentTime;
    for(let i=0;i<audioLater.length;){if(audioLater[i].at<=now)audioLater.splice(i,1)[0].fn();else i++;}
    const active=state==='play';
    let chase=false;
    if(active)for(const m of monsters)if(!m.dead&&m.state==='chase'&&Math.hypot(P.pos.x-m.pos.x,P.pos.z-m.pos.z)<32){chase=true;break;}
    gateSound();tensionFrame(dt,active);if(ownWorld())chase=!!tension?.chase&&tension.level!==1;
    bodyIn.drama=tension&&ownWorld()?tension.drama:1;
    if(!playerAudio)return;
    bodyIn.active=active;bodyIn.stamina=P.stamina;bodyIn.exhausted=P.exhausted;bodyIn.running=P.running;bodyIn.moving=P.moving;
    bodyIn.danger=tension?Math.max(danger,tension.threat):danger;bodyIn.chase=chase;bodyIn.health=P.health;bodyIn.effects=preferences.effects;bodyIn.hidden=P.hidden;
    playerAudio.update(dt,bodyIn);
    scoreFrame(dt,active,chase);
  }catch(error){if(!audioFault){audioFault=true;console.warn('[The Hollow] Audio update failed:',error);}}
}
// keepTails lets the death screen hear the last laugh and the scare hit ring out.
function stopAudio(keepTails){
  eclipseWorld?.stopSound();ossuaryWorld?.stopSound();heartWorld?.stopSound();cityWorld?.stopSound();
  if(weaponAudio)weaponAudio.stop();
  tension?.reset();
  if(keepTails)return;
  samples?.stop();
  if(creatureAudio)creatureAudio.stop();if(playerAudio)playerAudio.stop();score?.stop();audioLater.length=0;
}
// A co-op pause keeps the shared world audible but holds the reload, which no longer advances.
function audioPause(){if(!NET.inGame)stopAudio();else if(weaponAudio)weaponAudio.cancelReload();}
function resumeAudio(){const w=weaponDefs[weaponIndex];if(weaponAudio&&state==='play'&&reloadT>0)weaponAudio.reload(w.id,w.reload,{empty:reloadEmpty,progress:1-reloadT/w.reload});}

function renderBoards(){
  const shared=sharedRows!==null;
  const all=(shared?sharedRows:localScores.map(cleanRow).filter(Boolean)).slice().sort(compareRuns);
  const me=nameKey(playerName);
  const isMine=r=>!!me&&nameKey(r.name)===me&&(!shared||isRunOf(r,boardId())||r.imported);
  // The player's best solo and best co-op runs are marked, and still listed when they fall outside the top ten.
  const mineAt=['solo','coop'].map(mode=>all.findIndex(r=>r.mode===mode&&isMine(r))).filter(i=>i>=0).sort((a,b)=>a-b);
  const myIdx=mineAt.length?mineAt[0]:-1;
  const top=all.slice(0,10);
  const mkRow=(r,rank)=>{const li=document.createElement('li');if(mineAt.includes(rank-1))li.className='me';
    li.title=r.name+': '+runSummary(r);
    const cells=[['rk',String(rank)],['nm',r.name],['tg',[r.mode==='coop'?'co-op':'',r.escaped?'':'fell'].filter(Boolean).join(' · ')],
      ['sc',fmtScore(r.score)],['tm',fmtTime(r.time)],['kl',r.kills?r.kills+(r.kills===1?' kill':' kills'):'no kills']];
    for(const [c,t] of cells){const sp=document.createElement('span');sp.className=c;sp.textContent=t;li.appendChild(sp);}
    li.lastChild.dataset.n=String(r.kills||0);return li;};
  document.querySelectorAll('.board').forEach(b=>{
    b.querySelector('.boardScope').textContent=sharedState==='loading'?'Loading':shared?'All players':'This browser';
    const mine=b.querySelector('.boardMine');mine.textContent='';
    if(playerName&&sharedState!=='loading'){
      if(myIdx>=0){mine.append('Your best: ');const bb=document.createElement('b');bb.textContent='#'+(myIdx+1);mine.append(bb,` of ${all.length} · ${runSummary(all[myIdx])}`);}
      else{const lb=localBest();mine.textContent=lb?`Your best on this browser: ${runSummary(lb)} \u2014 ${all.length>=100?'not in the top 100 yet':'not on the shared board yet'}.`:`${playerName}, finish a run to get on the board.`;}
    }
    const ol=b.querySelector('.boardList');ol.textContent='';
    if(!all.length){const p=document.createElement('p');p.className='empty';p.textContent='No scores yet. Be the first to go in.';ol.appendChild(p);}
    top.forEach((r,i)=>ol.appendChild(mkRow(r,i+1)));
    const below=mineAt.filter(i=>i>=10);
    if(below.length){const g=document.createElement('li');g.className='gap';g.textContent='⋮';ol.appendChild(g);for(const i of below)ol.appendChild(mkRow(all[i],i+1));}
    let foot='';
    if(shared&&canPost===false)foot='Only the owner\u2019s account can post directly. Other players send the owner a result code from the win screen or main menu.';
    else if(!shared&&sharedState==='none')foot='Scores are saved on this browser.';
    else if(shared)foot='Escapes rank first, then score. Every player keeps a best solo and a best co-op run.';
    b.querySelector('.boardFoot').textContent=foot;
  });
  updateShare();
}
async function initBoard(){
  try{
    const db=await claude.use('db');
    if(!db){sharedState='none';renderBoards();return;}
    const user=await claude.use('user');
    if(user){try{myId=await user.id();}catch(e){myId=null;}try{canPost=await user.can('data.write');}catch(e){canPost=null;}try{amOwner=await user.isOwner();}catch(e){amOwner=false;}}
    if(!myId)canPost=false;
    scoresCol=db.collection('scores');
    scoresCol.orderBy('time','asc').limit(100).onSnapshot(snap=>{
      sharedState='live';
      sharedRows=snap.docs.map(d=>{const r=cleanRow(d.data()||{});if(r&&!r.uid)r.uid=d.id;return r;}).filter(Boolean);
      renderBoards();
    },()=>{sharedState='none';sharedRows=null;renderBoards();});
  }catch(e){sharedState='none';renderBoards();}
}
// Two co-op partners on one network share an IP, and the server accepts one score per IP every few seconds.
async function postRun(ref,data){
  for(let attempt=0;;attempt++){
    try{return await ref.set(data);}
    catch(e){if(!e||e.code!=='rate_limited'||attempt>=3)throw e;await new Promise(done=>setTimeout(done,Math.min(10,Math.max(1,Number(e.retryAfter)||3))*1000+Math.random()*400));}
  }
}
// Every finished run is recorded: solo or co-op, escaped or not. noteId is the result screen's rank line.
async function recordRun(run,noteId){
  const row=cleanRow({...run,name:playerName||'Guest',time:Math.min(7200,Math.round(run.time*10)/10),at:Date.now()});if(!row)return;
  const token=++runToken,note=text=>{if(token===runToken)$(noteId).textContent=`Score ${fmtScore(row.score)}.`+(text?' '+text:'');};
  // The end screen's three big numbers.
  for(const [stat,value] of [['score',fmtScore(row.score)],['time',fmtTime(row.time)],['kills',String(row.kills||0)]]){const el=$(noteId).closest('.screen')?.querySelector(`[data-stat="${stat}"]`);if(el)el.textContent=value;}
  lastMine=row;localScores.push(row);localScores.sort(compareRuns);localScores=localScores.slice(0,50);lsSet(LS_SCORES,JSON.stringify(localScores));
  note('');renderBoards();
  let text='';
  if(scoresCol&&myId&&canPost!==false){
    try{
      const cur=sharedRows&&sharedRows.find(r=>isRunOf(r,boardId())&&r.mode===row.mode&&nameKey(r.name)===nameKey(row.name)),kept=!!cur&&compareRuns(cur,row)<=0;
      let best=kept?cur:null;
      if(!kept||cur.name!==row.name){
        const send=kept?cur:row;
        const res=await postRun(scoresCol.doc(myId+'_'+row.mode+'_'+fnv(nameKey(row.name))),{name:row.name,time:send.time,kills:send.kills,score:send.score,mode:send.mode,partner:send.partner,escaped:send.escaped,at:send.at,uid:myId});
        // A best run outside the cached top 100 is only known to the server.
        if(!kept&&res&&res.improved===false&&res.best)best=cleanRow({...row,...res.best,partner:''});
      }
      text=best?`Your best ${row.mode==='coop'?'co-op ':''}run is still: ${runSummary(best)}.`:'New personal best, posted to the board.';
    }catch(e){text='Saved on this browser. Shared board temporarily unavailable.';}
  }else{const r=localScores.indexOf(row)+1;text=r?`Rank ${r} on this browser.`:'';}
  if(noteId==='winRank'){const showCode=canPost===false||!scoresCol;$('winShare').hidden=!showCode;if(showCode)$('winCode').textContent=encodeResult(row);}
  note(text);renderBoards();
}

// Read-only instrumentation is useful for profiling; deterministic test controls
// are deliberately restricted to an explicit localhost QA session.
function animSummary(m){const a=m.anim.snapshot();return {run:a.run,lunge:a.lunge,attack:a.attack,scream:a.scream,dying:a.dying,dead:a.dead,settled:a.settled,deathMode:a.deathMode,footsteps:a.footsteps,rising:a.rising,rise:a.rise,
  pitch:m.g.rotation.x,roll:m.g.rotation.z,y:m.g.position.y,lowest:HollowMonsterAnim.lowest(m.kind,m.anim.pose)};}
function snapshot(){return {
  state,seed:worldSeed,position:{x:P.pos.x,y:P.pos.y,z:P.pos.z},yaw:P.yaw,pitch:P.pitch,onGround:P.onGround,crouching:P.crouching,running:P.running,hidden:P.hidden,health:P.health,stamina:P.stamina,torchOn,battery,
  weapon:weaponDefs[weaponIndex].id,mag,reserve,reloadT,aiming,elapsed,simulationTime,fuses,exitPowered,exitRelease,exitOpen,decoys,lasers,
  floor,floorCode:FLOOR().code,owned:weaponDefs.filter((w,i)=>owned[i]).map(w=>w.id),score:runScore(),
  checkpoint:checkpoint?{floor:checkpoint.floor,elapsed:checkpoint.elapsed,owned:weaponDefs.filter((w,i)=>checkpoint.kit.owned[i]).map(w=>w.id)}:null,
  savedFloor:savedCampaign()?.floor||0,
  levels:LEVELS.save().levels,arrive:checkpoint?.arrive||'start',
  gunPicker:gunPicker?gunPicker.snapshot():null,
  viewmodel:{weapons:weaponModels.filter(model=>model.visible).map(model=>model.userData.kind),torch:torch.visible,rig:gunRig?gunRig.snapshot():null},
  player:{speed:Math.hypot(P.vel.x,P.vel.z),sprint:P.sprint,stamina:P.stamina,exhausted:P.exhausted,sliding:slideT>0,strafe:P.strafe},
  camera:{...camFX.snapshot(),y:camFX.pose.pos.y,x:camFX.pose.pos.x,roll:camFX.pose.rot.roll,pitch:camFX.pose.rot.pitch,fovAdd:camFX.pose.fov,fov:camera.fov,weaponZ:camFX.pose.weapon.z},
  kill:killSnapshot(),
  injury:RULES.injuryLevel(P.health),audio:creatureAudio?creatureAudio.snapshot():null,
  playerAudio:playerAudio?playerAudio.snapshot():null,score:score?score.snapshot():null,weaponAudio:weaponAudio?weaponAudio.snapshot():null,audioLog:audioLog.slice(),soundGate:playGate?playGate.gain.value:null,samples:samples?samples.snapshot():null,tension:tension?tension.snapshot():null,bodyDuck:bodyBus&&AC.currentTime<duckEnd?duckDepth:1,
    horror:{...horror.snapshot(),effects:preferences.effects,notesRead:readNotes.size},
      flashes:{muzzle:!!muzzleFlash?.visible,world:muzzleLight.userData.level,weapon:fpFlash.userData.level,partner:Math.max(0,...RIGS.map(o=>o.flash.userData.level))},
    records:caseNotes.map(n=>({id:n.id,x:n.x,z:n.z,title:n.title})),
    // intensity keeps the r128 light level; candela is the physical value sent to the renderer.
    atmosphere:atm?atm.snapshot():null,weather:weather?weather.snapshot():null,postfx:fx?fx.snapshot():null,realism:realism?realism.snapshot():null,
    lighting:practicalLights.map(l=>({visible:l.visible,intensity:l.userData.level,candela:l.intensity,x:l.position.x,z:l.position.z})),
    notes:captionText,
    ...dopaSnapshot(),
  performance:{fps:Math.round(1000/frameAverage),drawCalls:renderCalls,frames:renderedFrames,triangles:renderer.info.render.triangles,quality:qualityLevel,renderScale,pixelRatio:renderer.getPixelRatio(),wardDetail:wardDetail.value,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,backend:window.HollowBackend},
  rooms:specialRooms.map(r=>({id:r.id,name:r.name,x:r.x,z:r.z,w:r.w,d:r.d,shelter:!!r.shelter,fuse:!!r.fuse})),
  doors:roomDoors.map(d=>({id:d.id,x:d.box.x,z:d.box.z,open:d.open,locked:d.locked,health:d.health})),
  mapGuns:mapGuns.map(g=>({...g})),
  visited:visited.reduce((a,v,i)=>{if(v)a.push(i);return a;},[]),
  loot:roomLoot.map(l=>({id:l.id,type:l.type,x:l.x,z:l.z,taken:l.taken,pending:!!l.pending,...(l.type==='weapon'?{weapon:weaponDefs[l.weapon].id,visible:l.g.visible}:{})})),
  ammoPickups:ammoBoxes.map((b,i)=>({id:i,x:b.x,z:b.z,taken:b.taken,pending:!!b.pending})),
  arsenal:arsenal?{...arsenal.snapshot(),burning:burning.map(b=>({index:monsters.indexOf(b.m),left:b.left})),melee:meleeCD}:null,
  laserPickups:laserPickups.map(l=>({id:l.id,x:l.x,z:l.z,taken:l.taken,pending:!!l.pending,visible:l.g.visible})),
  laser:{...laserFX.snapshot(),cutting:laserBlasts.length,cooldown:laserCD,flash:laserFlashT,last:laserLast?{...laserLast,hit:laserLast.hit.slice()}:null},
  boss:bossSnapshot(),
  enemies:monsters.slice(0,monCount).map((m,i)=>({index:i,kind:m.kind,x:m.pos.x,z:m.pos.z,hp:m.hp,dead:m.dead,state:m.state,speed:m.stats.chase,moveSpeed:m.g.userData.speed,stalkTime:m.stalkT,watchTime:m.watchT,listening:m.listenT>0,bodySpeed:m.motor?m.motor.state.speed:0,lunge:m.lungeBoost>0,lungeCooldown:m.lungeCD,anim:animSummary(m),
    dormant:!!m.dormant,sleep:m.sleep||0,wakeIn:m.wakeIn,rising:m.riseT>0,visible:m.g.visible,body:m.dormant?m.lay.slice():null,hits:hitsSummary(m)})),
  // Hits (hitzones.js, gore.js, hurtfx.js): the last shot that struck a creature, the gore pools, the survivor's hurt.
  shot:lastShot,gore:gore.snapshot(),
  hurt:{last:hurtLast,slow:hurtSlowT>0?1-(1-hurtSlowF)*Math.min(1,hurtSlowT/hurtSlowDur*1.5):1,slowTime:hurtSlowT,pulse:hurtPulse,muffle:hurtLP?hurtLP.frequency.value:null,fx:hurtFX.snapshot()},
  network:(()=>{const list=partners(),R=list.find(r=>r.role==='guest')||list[0]||NOBODY;return{role:NET.role,inGame:NET.inGame,generation:NET.gen,partner:list.length>0,code:NET.code,hostTerm:NET.role==='host'?NET.ht:NET.hostHt,host:NET.role==='host'?'me':hostRemote()?.nm||null,partnerY:R.raw.y||0,partnerCrouching:!!R.raw.crouch,
    partners:list.map(r=>({name:r.nm,role:r.role,present:r.present,alive:!!r.al&&!r.out,inRound:r.gn===NET.gen,down:!!r.dn,bleed:r.bo,carriedBy:r.cb||null,inVehicle:r.iv||0,carrying:r.cr||null,avatar:!!r.rig&&r.rig.avatar.visible,x:r.pos.x,z:r.pos.z,y:r.py,yaw:r.yaw,rawX:r.raw.x,rawZ:r.raw.z,
      link:{delay:r.clock.delay,interval:r.clock.interval,late:r.clock.late,held:r.track.size,starved:r.clock.starved}})),avatars:RIGS.filter(o=>o.owner&&o.avatar.visible).length,spectating:NET.spect&&REMOTES.get(NET.spect)?.nm||null};})(),
  input:{mouseDown,touchX:touchMove.x,touchY:touchMove.y},
  bloodMoon:bloodMoonSnapshot(),
  drama:dramaSnapshot(),
  survivors:survivorSnapshot(),
  // Co-op downed state (downed.js): this survivor's fall, whom they ride with, whom they carry.
  downed:downRec?{down:downRec.down,bleed:downRec.bleed,downs:downRec.downs,safe:downRec.safe,carrier:downRec.carrier,vehicle:downRec.vehicle,carrying:carryPeer,loading:carryVeh,me:NET.myPeer,hud:!$('downHud').hidden,title:$('downTitle').textContent}:null
};}
window.HollowGame=Object.freeze({snapshot});
// For liveupdate.js: whether a reload now would interrupt anything.
window.HollowLive=Object.freeze({state:()=>state,inRoom:()=>!!(NET.g||NET.inGame||NET.joining)});
if(QA_PAGE){
  // Scripted scares stay off in QA sessions (they would move creatures under a test's feet) unless a test asks.
  scareAuto=false;dramaAuto=new URLSearchParams(location.search).get('drama')==='1';
  window.HollowTest=Object.freeze({
    snapshot,maze:()=>grid.map(row=>row.slice()),
    // The landscape kit and what it draws into (QA of surfaces, sky and grass): { kit, scene, camera, renderer }.
    landscape:()=>({kit:landscape,scene,camera,renderer}),
    // Weather: force a phase ('calm','drizzle','rain','storm'), throw a strike now ({dist, angle}), hold the schedule still.
    weather:Object.freeze({force:p=>weather?weather.force(p):false,strike:o=>weather?weather.strike(o||{}):null,freeze:on=>{if(weather)weather.freeze(on);},hold:age=>{if(weather)weather.hold(age);},snapshot:()=>weather?weather.snapshot():null}),
    // The scare director's "behind you" now (returns whether a creature was placed); scareAuto(true) lets it run by itself.
    scare:()=>ownWorld()?!!levelWorld()?.creep?.():tryLurk(true),scareAuto:value=>{scareAuto=!!value;},
    // Drama (drama.js): drama(cmd, value), see dramaQA.
    drama:dramaQA,
    // Score (score.js): music('swell', kind) | music('off'|'on') | music() -> snapshot.
    music:(cmd,value)=>{if(!score)return null;if(cmd==='swell')scoreSwell(value||'scare');else if(cmd==='off'||cmd==='on')score.setEnabled(cmd==='on');return score.snapshot();},
    // Partner bodies (survivors.js): survivor(cmd), see survivorQA.
    survivor:survivorQA,
    colliders:()=>roomProps.map(p=>({...p})),
    pose:({x,z,y=0,yaw=0,pitch=0})=>{P.pos.set(x,y,z);P.vel.set(0,0,0);P.velY=0;P.yaw=yaw;P.pitch=pitch;P.onGround=y===0;},
    silence:()=>{hideMonsters();grace=100000;},
    // No harm comes to this survivor, and the creatures stay where they are (co-op checks that need them about).
    guard:()=>{grace=100000;},
    enemy:(index,pose)=>{const m=monsters[index];m.roost=false;m.hang=0;m.pos.set(pose.x,0,pose.z);m.g.position.copy(m.pos);m.hp=m.stats.hp;m.dead=false;m.spawned=true;m.g.visible=true;m.state=pose.state||'wander';m.path=[];m.yaw=pose.yaw||0;m.g.rotation.set(0,m.yaw,0);m.lastSeen.copy(P.pos);m.attackT=0;m.senseT=0;m.seenTarget=null;m.heardTarget=null;m.stalkT=0;m.watchT=0;m.lost=0;m.spotCD=0;m.repath=0;m.lungeT=0;m.lungeCD=0;m.lungeBoost=0;m.watched=false;m.anim.reset();m.animYaw=m.yaw;m.voiceT=3;grace=0;m.motor?.reset();m.plan=null;m.listenT=0;
      m.dormant=false;m.riseT=0;m.wakeIn=-1;m.sleep=0;m.rate=0;m.g.userData.eyeMat.color.setHex(m.g.userData.eyeColor||0xff2a14);monCount=Math.max(monCount,index+1);clearHits(m);},
    // A sleeping body in slot `index`, lying at (x, z) along `yaw`. Returns its three body points.
    sleeper:(index,{x,z,yaw=0})=>{const m=monsters[index];resetMonster(m,x,z,yaw);layDown(m,index);monCount=Math.max(monCount,index+1);return m.lay.slice();},
    wake:index=>wakeMonster(monsters[index],{x:P.pos.x,z:P.pos.z}),
    // Gives the survivor `ids` (full magazines and the starting reserves) and draws `select`, like the old full kit.
    arm:(ids=['rifle','pistol','shotgun'],select='rifle')=>{
      owned=weaponDefs.map(w=>ids.includes(w.id));weapons=weaponDefs.map(w=>({mag:w.capacity,reserve:w.reserve}));
      const i=weaponDefs.findIndex(w=>w.id===select),k=i>=0&&owned[i]?i:Math.max(0,owned.indexOf(true));
      weaponModels.forEach(g=>g.visible=false);weaponIndex=k;gun=weaponModels[k];gunMag=gun.userData.magazine;muzzleFlash=gun.userData.muzzleFlash;
      mag=weapons[k].mag;reserve=weapons[k].reserve;reloadT=0;fireT=.3;gunKick=0;flashT=0;semiFired=false;stowOwnedWeapons();
      return weaponDefs.filter((w,j)=>owned[j]).map(w=>w.id);},
    // Jumps straight onto floor `index` (a new layout, or `seed`'s), carrying the current kit.
    floor:(index,seed)=>{if(NET.inGame)return;ownPause();scoreBase=runScore();enterFloor(index,currentKit(),seed);showScreen(null);return floor;},
    // Connected levels, without the title card: onward through the way on, or back through the way in (the level left
    // is remembered, as in play). Return the floor arrived on.
    onward:()=>{const to=nextFloor(floor);if(NET.inGame||to<0)return floor;LEVELS.remember(floor,snapshotLevel());ownPause();scoreBase=runScore();enterFloor(to,currentKit(),0,'start');showScreen(null);return floor;},
    back:()=>{const to=prevFloor(floor);if(NET.inGame||to<0)return floor;LEVELS.remember(floor,snapshotLevel());ownPause();scoreBase=runScore();enterFloor(to,currentKit(),0,'back');showScreen(null);return floor;},
    levels:()=>LEVELS.save(),
    // The Follower (nemesis.js): its state and what it has learned; follower('summon') brings it out now near the
    // survivor, follower('reset') forgets everything, follower('teach', tactic) counts a tactic as having worked,
    // follower('head') is one shot to its head.
    follower:(cmd,arg)=>{if(!nemBrain)return null;
      if(cmd==='summon'){nemWorld.targets=nemTargets();nemBrain.summon(nemWorld);}
      else if(cmd==='reset'){nemMemory=NEMESIS.createMemory(null);const was=nemBrain.state.levelId;nemBrain=NEMESIS.createBrain(nemMemory,{rnd:Math.random});nemBrain.state.pos=nem.pos;nemBrain.enterLevel(was,false);nemesisSave();nemesisHeadsSave();}
      else if(cmd==='teach')nemMemory.escaped(arg);
      else if(cmd==='banish')nemBrain.banish(600);
      else if(cmd==='head')nemesisHit(1,true);
      else if(cmd==='shot')nemesisShot(20,true,6); // (this survivor's own round, met its head)
      else if(cmd==='place'&&arg){if(arg.grace===0)grace=0;nem.pos.set(arg.x,0,arg.z);if(Number.isFinite(arg.yaw))nemBrain.state.yaw=nem.yaw=arg.yaw;if(arg.phase){const b=nemBrain.state,tg=nemTargets();let v=tg[0];for(const t of tg)if(Math.hypot(t.x-arg.x,t.z-arg.z)<Math.hypot(v.x-arg.x,v.z-arg.z))v=t;b.phase=arg.phase;b.timer=arg.timer??30;b.visible=true;b.victim=v?v.id:'local';}}
      const s=nemBrain.state;return {phase:s.phase,visible:s.visible,drawn:nem.g.visible,x:r2(nem.pos.x),z:r2(nem.pos.z),hp:s.hp,timer:r2(s.timer),strikes:s.strikeN,heads:s.heads,dead:nem.dead,head:nemesisHeadAt(),level:s.levelId,
        victim:s.victim,grace:r2(grace),adaptations:nemMemory.adaptations(),tactics:nemMemory.tactics(),spots:nemMemory.spots(s.levelId),meets:nemMemory.meets(),style:nemMemory.style(),
        net:nemNet?{phase:nemNet.phase,visible:nemNet.visible,x:r2(nemNet.x),z:r2(nemNet.z),strikes:nemNet.strikeN,hp:nemNet.hp,heads:nemNet.heads}:null};},
    freezeAI:value=>{aiFrozen=!!value;},
    // Blood Moon: bloodMoon('peak') jumps the level's clock to the start of the next moon's phase (omen, rise, peak,
    // wane); bloodMoon(false) / bloodMoon(true) turns the events off / on. Returns the moon's snapshot.
    bloodMoon:value=>{if(value===false||value===true)bloodMoon.on=value&&!!BM;else if(typeof value==='string'&&BM)bloodMoonTo(value,bloodMoon.ph.phase==='calm'?bloodMoon.ph.index:bloodMoon.ph.index+1);bloodMoonStep(0);return bloodMoonSnapshot();},
    eclipse:()=>eclipseWorld,
    ossuary:()=>ossuaryWorld,
    heart:()=>heartWorld,
    // "Who is alive?": the town world (status(), cheat('fuses'|'call'|'evac'|'roll'|'calm'), qaSpawn, layout()).
    city:()=>cityWorld,
    cityIndex:()=>CITY_INDEX,
    // How hard this level is (difficulty.js); blow: what every blow is multiplied by now, partners counted.
    tier:()=>({...tier(),blow:blowNow()}),
    // Level 3's (Blood Eclipse's) floor index (-1 when it is switched off) and the campaign's route through the floors.
    route:()=>({route:ROUTE.slice(),ossuary:OSSUARY_INDEX,town:TOWN_INDEX,next:nextFloor(floor),prev:prevFloor(floor)}),
    // Things carried between levels: carry('eclipse-shard') gives one; carried() lists them.
    carry:id=>{carry(id);return carried.slice();},carried:()=>carried.slice(),
    // The host takes a co-op round straight to floor `index`; the guests follow it there.
    coopFloor:index=>{if(!NET.inGame||NET.role!=='host')return false;startCoopRound(1+Math.floor(Math.random()*2e9),NET.gen+1,index,{kit:currentKit(),score:{...scoreBase},elapsed});return floor;},
    // The score store (store.js): store('open'), store('close'), store('buy', id), store('points', n) earns n, and
    // store('boss', 'comes' | 'falls', kind) says so as a level does. Returns what it all stands at (null with ?store=0).
    store:(cmd,arg,kind)=>{if(!STORE)return null;let sold;
      if(cmd==='open'||cmd==='close')shopToggle(cmd==='open');else if(cmd==='buy')sold=storeBuy(arg);else if(cmd==='points'){streak.add(arg);showScore();}
      else if(cmd==='boss'){if(arg==='comes')bossComes();else bossFalls(kind);}
      shopHas();const offers={};for(const id in STORE.ITEMS)offers[id]={...STORE.offer(id,storeHas)};
      return {open:shopOpen(),made:!!shop,hot:shop&&shop.hot,column:shop?shop.column:-1,purse:purse(),wallet:WALLET&&{name:WALLET.name,money:WALLET.money,items:WALLET.items,status:WALLET.status,saved:WALLET.saved,code:WALLET.code},spent,score:runScore().points,offers,sold,bought:bought.map(b=>({...b})),spots:{...rideSpots},health:P.health,armor:P.armor};},
    // Feed the auto-quality governor `count` frames of `ms` each, starting a fresh window with no settle time.
    autoQualityFrames:(ms,count)=>{const n=finiteNumber(count,0,0,2000),dt=finiteNumber(ms,16,1,1000)/1000;autoMs=autoFrames=autoSettle=0;for(let i=0;i<n;i++)autoQuality(dt);return {quality:qualityLevel,renderScale,wardDetail:wardDetail.value,autoBest};},
    health:value=>{P.health=finiteNumber(value,100,0,100);damageT=0;},torch:value=>{torchOn=value;},
    // Clarity: force a scare blackout now (len seconds) and/or read the blackout state; torchless is the default.
    blackout:len=>{if(blackout&&len!==undefined)blackout.force(len);return {torch:TORCH,k:blackoutK,hemi:hemi.userData.level,exposure:envLook.exposure,fog:scene.fog&&scene.fog.density,...(blackout?blackout.snapshot():{})};},
    // Co-op downed state: down(cause) takes a fatal blow now (down if a partner stands); bleed(s) sets the clock left.
    down:cause=>{if(state!=='play')return state;if(!tryGoDown(cause||'hurt')){P.health=0;coopLocalDone('dead');}return downRec&&downRec.down?'down':state;},
    bleed:seconds=>{if(downRec&&downRec.down)downRec.bleed=finiteNumber(seconds,downRec.bleed,0,600);return downRec?downRec.bleed:0;},
    steady:seconds=>{if(downRec&&downRec.down)downRec.safe=finiteNumber(seconds,downRec.safe,0,DWN.RULES.safeTime);return downRec?downRec.safe:0;},
    // Sets the laser charges carried (0 to LZ.max); returns them.
    lasers:value=>{lasers=Math.floor(finiteNumber(value,LZ.start,0,LZ.max));laserCD=0;return lasers;},
    advance:seconds=>{if(NET.inGame)return;let remaining=finiteNumber(seconds,0,0,10);while(remaining>0&&state==='play'){const dt=Math.min(.05,remaining);remaining-=dt;t+=dt;elapsed+=dt;stepSurvival(dt);updateCameraRig(dt);updateGun(dt);monsters.forEach(m=>animateMonster(m,dt));updatePuffs(dt);gunPicker?.frame(dt,!preferences.motion);}updateHUD();updateHealthVignette();},
    hit:(index,damage)=>hitMonster(monsters[index],damage),
    aim:(index,part)=>aimAtPart(monsters[index],part),
    // Kill sequences: slot `index` (placed at x, z when given) kills the survivor with `kind`'s track (its own by
    // default). hold freezes the kill clock for advanceCaught, which steps it exactly.
    kill:(index,o={})=>{const m=monsters[index];if(state!=='play'||!m)return state;if(Number.isFinite(o.x))window.HollowTest.enemy(index,{x:o.x,z:o.z,state:'chase',yaw:o.yaw||0});
      kill.hold=false;killKind=o.kind||null;P.health=0;damageT=0;grace=0;caught(m);killKind=null;kill.hold=!!o.hold;return state;},
    killHold:value=>{kill.hold=!!value;},killSkip,
    advanceCaught:seconds=>{let remaining=finiteNumber(seconds,0,0,10);while(remaining>0&&state==='caught'){const dt=Math.min(.05,remaining);remaining-=dt;t+=dt;updateCaught(dt,true);if(caughtBy){if(!caughtBy.eclipse){animateMonster(caughtBy,dt);caughtBy.skin?.step(dt,true);}else if(kill.on){levelWorld()?.frameHead(caughtBy);killPlace(caughtBy);}}}return killSnapshot();},
    // Cars, helicopters and grenades on The Eclipse: vehicles() lists them; ride(id) gets in at the wheel, unride() out;
    // grenades({frag:2}) sets what is carried and returns it; throwGrenade(kind) throws one now.
    vehicleModels:()=>vehicles&&vehicles.dressed?vehicles.dressed():[],
    vehicleParts:()=>vehicles?vehicles.list().map(v=>({kind:v.kind,type:VEH.KINDS[v.kind].type,model:!!v.shape&&v.shape.visible,
      wheels:(v.wheels||[]).filter(w=>w.spin.children.some(c=>c.name.startsWith('wheel_'))).length,
      rotor:!!(v.rotor3d&&v.shape&&v.rotor3d.parent===v.shape),tail:!!(v.tail3d&&v.tail3d.name==='tail')})):[],
    // The real rigs and what a shot leaves: gunRig() its snapshot; gunFx('hold'|'freeze', on) keeps the flash lit or the brass
    // still for a screenshot; wallRay(yaw, pitch) how far the world is from the eye that way (-1: open).
    gunRig:()=>gunRig?gunRig.snapshot():null,
    gunFx:(cmd,on)=>{if(!gunFx)return null;if(cmd==='hold'){qaFlashHold=!!on;gunFx.qa.hold(on);}else if(cmd==='freeze')gunFx.qa.freeze(on);return gunFx.snapshot();},
    wallRay:(yaw,pitch=0)=>{const d=new THREE.Vector3(0,0,-1).applyEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));for(let st=.1;st<48;st+=.05)if(blocksRay(P.pos.x+d.x*st,P.pos.y+P.eye+d.y*st,P.pos.z+d.z*st))return +st.toFixed(2);return -1;},
    gunModel:()=>({kind:gun.userData.kind,wearing:!!gun.userData.wearing,slide:!!gun.userData.bolt.getObjectByName('slide'),magazine:!!gun.userData.magazine.getObjectByName('magazine')}),
    vehicles:()=>vehicles?vehicles.list().map(v=>({id:v.id,kind:v.kind,x:v.x,y:v.y,z:v.z,yaw:v.yaw,speed:v.speed,hp:v.hp,wreck:v.wreck})):[],
    ride:id=>{const v=vehicles&&vehicles.get(id);if(v)enterVehicle(v);return ride?{...ride}:null;},
    vehicle:(id,patch)=>{const v=vehicles&&vehicles.get(id);if(!v)return null;for(const k of ['x','y','z','yaw','rotor','fuel','rockets','speed'])if(patch&&Number.isFinite(patch[k]))v[k]=patch[k];return {id:v.id,x:v.x,y:v.y,z:v.z,fuel:v.fuel,rockets:v.rockets,rotor:v.rotor};},
    // hullBlow(damage): a creature's blow on the vehicle ridden; partnerShots(): shots heard from partners this round.
    hullBlow,partnerShots:()=>[...REMOTES.values()].reduce((n,R)=>n+(R.lastSh||0),0),
    unride:()=>{if(ride)stepOut(vehicles&&vehicles.get(ride.id));return ride;},riding:()=>ride?{...ride}:null,
    // seat(i): move to seat i (none: the next free); crew(id): who holds each seat, as this survivor sees it.
    me:()=>({x:P.pos.x,y:P.pos.y,z:P.pos.z,yaw:P.yaw,pitch:P.pitch}),
    // Teammates drawn in vehicle `id`: how far each avatar stands from its seat mark (m), and whether it is sitting.
    seatedAvatars:id=>{const out=[];for(const R of REMOTES.values()){if(!R.rig||!R.rd||R.rd[0]!==id||!R.rig.avatar.visible)continue;const s=vehicles.seat(id,R.rd[1]),a=R.rig.avatar.position;
      out.push({name:R.nm,seat:R.rd[1],gap:Math.hypot(a.x-s.x,a.z-s.z),sitting:(R.rig.avatar.userData.state?.crouch||0)>.5});}return out;},
    seat:i=>{switchSeat(Number.isInteger(i)?i:undefined);return ride?{...ride}:null;},
    crew:id=>{const v=vehicles&&vehicles.get(id);if(!v)return null;const out=new Array(VEH.seatCount(v.kind)).fill(null);if(ride&&ride.id===id)out[ride.seat]='me';
      for(const R of REMOTES.values())if(R.present&&R.gn===NET.gen&&R.rd&&R.rd[0]===id&&R.rd[1]<out.length)out[R.rd[1]]=R.nm;return out;},
    grenades:value=>{if(value&&typeof value==='object')for(const k of GKINDS)if(Number.isFinite(value[k]))grenades[k]=Math.max(0,Math.floor(value[k]));return {...grenades};},
    throwGrenade:kind=>{if(kind&&GKINDS.includes(kind))grenadeKind=kind;grenadeCD=0;throwGrenade();return {...grenades};},
    action:inputAction,pause,quality:applyQuality,pickupReach,
    // The film: the pipeline's snapshot, the art direction's look this frame (looks.js), and pipeline options (QA shutter).
    postfx:o=>fx?(o?fx.setOptions(o):fx.snapshot()):null,look:()=>LOOKS?JSON.parse(JSON.stringify(filmLook())):null,
    path:(index,x,z)=>{setPathTo(monsters[index],x,z);return monsters[index].path.map(cell=>cell.slice());},
    navClear:(ax,az,bx,bz,radius)=>movementClear(ax,az,bx,bz,radius),
    chaosAudio:event=>audioChaosEvent(event),
    // Always B1. The guns carried stay carried, reloaded to their starting rounds.
    build:seed=>{const kit=currentKit();kit.health=100;kit.decoys=3;kit.weapons=kit.weapons.map((w,i)=>owned[i]?{mag:weaponDefs[i].capacity,reserve:weaponDefs[i].reserve}:w);
      floor=0;LEVELS.clear();buildMazeSeeded(seed);resetSurvivor(kit);P.pos.set(PED.x-.85,0,PED.z);P.vel.set(0,0,0);setHell();state='play';showScreen(null);spawnMonsters(FLOOR().active,FLOOR().sleepers);grace=10;
      checkpoint={floor:0,kit:copyKit(kit),elapsed,score:{...scoreBase}};},
    collide:(position,radius=PR)=>{const point={...position};resolve(point,radius);return point;},
    // The Gravekeeper on S2: 'wake' (the bell, and the survivor's grace ends; `value` true skips the toll and the rise), 'hit' (`value` damage),
    // 'pose' ({x, z}), 'phase' (into its second phase now). Returns its snapshot.
    boss:(action,value)=>{const b=boss;if(!b||!FLOOR().boss)return null;
      if(action==='wake'){grace=0;if(b.act==='grave'){exitPowered=true;exitRelease=FLOOR().release;bossAwaken();}if(value===true&&(b.act==='toll'||b.act==='rise')){if(b.act==='toll')bossRise(b);b.actT=0;updateBoss(b,.001);}}
      else if(action==='hit')hitMonster(b,finiteNumber(value,10,0,1000),null,false,1);
      else if(action==='pose'&&value){b.pos.set(value.x,0,value.z);b.g.position.copy(b.pos);}
      else if(action==='phase'&&!b.dead&&b.phase===1){b.hp=Math.min(b.hp,b.stats.hp*.5);bossHit(b,0,false);}
      return bossSnapshot();}
  });
}

// Build the hall, put the survivor at the pedestal and idle behind the title. The title screens hide the world, so the
// B1 ward is built after the menu is up (warmPlayPipelines), or by Play if the player is quicker.
buildStatic();
hall.traverse(o=>{if(o.isMesh){o.updateMatrix();o.matrixAutoUpdate=false;}});hall.updateMatrix();hall.matrixAutoUpdate=false;
floor=0;resetSurvivor(freshKit());setHell();P.pos.set(PED.x-.85,0,PED.z);P.yaw=Math.PI/2;P.pitch=0;
hideMonsters();state='menu';$('msg').style.opacity=0;msgTimer=0;
applyQuality(qualityLevel);if(autoStart)applyQuality(autoStart[0],autoStart[1]);
if(playerName){$('whoName').textContent=playerName;if(WALLET)ownEnter(playerName).then(r=>{if(r.taken&&state==='menu')nameTaken();});openMenu();}else openNameScreen();
// The room this tab is in (sessionStorage): a refresh puts the survivor straight back.
const LS_COOP='hollow.coop';
function saveCoop(code,role){try{if(code)sessionStorage.setItem(LS_COOP,JSON.stringify({code,role}));else sessionStorage.removeItem(LS_COOP);}catch(e){}}
// The last room, kept on this device for an hour after leaving it: the code, the part played, and the floor's checkpoint.
// away: left on purpose, or silent long enough that no tab is still in it.
const LS_ROOM='hollow.room',ROOM_KEEP_MS=3600000;
function rememberRoom(left){
  if(!NET.g||!NET.code||!NET.role)return;
  const cp=state==='coopEnd'?NET.retry:NET.cp||NET.retry;
  try{localStorage.setItem(LS_ROOM,JSON.stringify({code:NET.code,role:NET.role,gen:NET.gen,sf:NET.startFl||0,cp,left:!!left,at:Date.now()}));}catch(e){}
}
function savedRoom(){
  let s=null;try{s=JSON.parse(localStorage.getItem(LS_ROOM)||'null');}catch(e){return null;}
  if(!s||typeof s.code!=='string'||!/^[a-z0-9]{4,}$/.test(s.code)||!(Date.now()-s.at<ROOM_KEEP_MS))return null;
  return {code:s.code,role:s.role==='host'?'host':'guest',gen:Math.floor(finiteNumber(s.gen,0,0,1e9)),sf:Math.floor(finiteNumber(s.sf,0,0,FLOOR_LIST.length-1)),
    cp:checkpointFrom(s.cp),away:!!s.left||Date.now()-s.at>25000};
}
setInterval(()=>rememberRoom(false),10000);
addEventListener('pagehide',()=>rememberRoom(true));
function resumeCoop(){
  let saved=null;try{saved=JSON.parse(sessionStorage.getItem(LS_COOP)||'null');}catch(e){}
  if(!saved||typeof saved.code!=='string'||!/^[a-z0-9]{4,}$/.test(saved.code)||!playerName||NET.g||NET.joining||NET.roomState!=='ok')return;
  showScreen('coop');coopErr('Rejoining the game…');
  // Back in as a guest: the room went on under another host, or this page takes it over again if it is empty.
  joinRoom(saved.code,'guest').then(ok=>{if(!ok&&!NET.g)saveCoop(null);});
}
initBoard();initNet().then(resumeCoop);renderBoards();
loop();
// menu.js lights the title and replays a Play/Multiplay click made while the game was loading.
window.HollowReady=true;try{performance.mark('hollow:ready');}catch(e){}window.dispatchEvent(new Event('hollow:ready'));
// The creature voices are decoded on the first tap or key (audio needs one); their bytes come now, while the menu is
// up, under the same stamped URLs, so that first Play finds them in the browser's cache.
setTimeout(()=>{if(!window.HollowStamp||typeof fetch!=='function')return;const stamp=url=>HollowStamp(url,ASSET_QUERY);
  if(SAMPLES_ON){const fx=new URL('audio/fx/',document.baseURI).href;(async()=>{for(const file of ['index.json','guns.mp3','foley.mp3','steps.mp3','danger.mp3','dead.mp3'])await fetch(stamp(fx+file)).then(r=>r.arrayBuffer());})().catch(()=>{});if(!new URLSearchParams(location.search).get('b1'))return;}
  const base=new URL('audio/creatures/',document.baseURI).href;
  fetch(stamp(base+'bank.json')).then(r=>r.ok?r.json():{}).then(index=>Object.keys(index).forEach(name=>fetch(stamp(base+name+'.mp3')).then(r=>r.arrayBuffer()).catch(()=>{}))).catch(()=>{});},1500);
} catch(error) {
  console.error('[The Hollow] Startup failed:',error);
  document.querySelectorAll('.screen').forEach(screen=>screen.hidden=true);
  const screen=document.createElement('section');screen.className='screen form';screen.setAttribute('role','alert');
  const panel=document.createElement('div');panel.className='panel';
  const title=document.createElement('h1');title.className='title';title.textContent='A little more light.';
  const message=document.createElement('p');message.className='lede';message.textContent='The 3D engine could not start. Enable hardware acceleration, close other busy tabs, or try a current browser.';
  const retry=document.createElement('button');retry.className='link';retry.textContent='Try loading again';retry.addEventListener('click',()=>location.reload());
  panel.append(title,message,retry);screen.append(panel);document.body.append(screen);
}
})();
