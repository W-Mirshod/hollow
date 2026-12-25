// Runs in the page with `const C={eye,pitch,yaw,fov,size,plate,sets}` in front: photographs the empty world (plate) and each
// set of figures, with a white-on-black mask of the figures alone. A place in a set is [cast number, metres, angle off the sun, turn].
const {scene,camera,fpRig,fx,renderer,THREE}=HollowTest.raw();
const A=24*Math.PI/180,eye=C.eye;
const old=renderer.getSize(new THREE.Vector2()).clone(),pr=renderer.getPixelRatio();
if(C.size){renderer.setPixelRatio(1);renderer.setSize(C.size[0],C.size[1],false);fx.setSize&&fx.setSize(C.size[0],C.size[1]);}
const put=(e,d,off,face,s)=>{const a=A+off;e.pos.x=eye[0]-Math.sin(a)*d;e.pos.z=eye[2]-Math.cos(a)*d;e.g.position.set(e.pos.x,0,e.pos.z);e.yaw=Math.atan2(eye[0]-e.pos.x,eye[2]-e.pos.z)+(face||0);e.g.rotation.set(0,e.yaw,0);e.g.visible=true;e.g.updateMatrixWorld(true);};
const show=(on)=>CAST.forEach(e=>{e.g.visible=on;});
fpRig.visible=false;
camera.position.set(eye[0],eye[1],eye[2]);camera.rotation.set(C.pitch,A+C.yaw,0,'YXZ');camera.fov=C.fov;camera.aspect=C.size[0]/C.size[1];camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
const u=fx.uniforms,T=fx.tuning;for(const k of ['grain','vignette','aberration','danger','damage'])u[k].value=0;T.chromatic.value=0;T.barrel.value=0;
const out={},grab=()=>renderer.domElement.toDataURL('image/png');
const extra=[...HollowTest.eclipse().enemies()].filter(e=>!CAST.includes(e));extra.forEach(e=>e.g.visible=false);
show(false);if(C.plate){fx.render(0);out.plate=grab();}
const black=new THREE.Color(0);
for(const [n,places] of Object.entries(C.sets||{})){
  show(false);const used=[];places.forEach(([i,d,o,f])=>{put(CAST[i],d,o,f);used.push(CAST[i].g);});
  fx.render(0);out[n]=grab();
  // coverage: the figures alone, white on black
  const hid=[],keep=new Set();used.forEach(g=>{for(let p=g;p;p=p.parent)keep.add(p);});
  const walk=o=>{for(const c of o.children){if(used.includes(c))continue;if(keep.has(c))walk(c);else if(c.visible){hid.push(c);c.visible=false;}}};walk(scene);
  const bg=scene.background,bn=scene.backgroundNode,fg=scene.fog,fn=scene.fogNode;scene.background=black;scene.backgroundNode=null;scene.fog=null;scene.fogNode=null;
  scene.overrideMaterial=new THREE.MeshBasicNodeMaterial({color:0xffffff,side:THREE.DoubleSide,fog:false});
  renderer.render(scene,camera);out[n+'Mask']=grab();
  scene.overrideMaterial=null;scene.background=bg;scene.backgroundNode=bn;scene.fog=fg;scene.fogNode=fn;hid.forEach(c=>c.visible=true);
}
renderer.setPixelRatio(pr);renderer.setSize(old.x,old.y,false);
return {img:out,info:[CAST.map(e=>e.type+':'+e.state)]};
