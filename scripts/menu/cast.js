// Runs in the page: ten of The Eclipse's dead, risen and standing, kept in window.CAST for figures.js.
const w=HollowTest.eclipse();HollowTest.guard();
// eye on the avenue south of the altar; the sun is 24 deg west of north, 14.5 deg up
const eye={x:0,z:92};HollowTest.pose({x:eye.x,z:eye.z,yaw:8*Math.PI/180,pitch:.1});
const t={x:eye.x,z:eye.z};
const list=['colossus','zombie','zombie','zombie','zombie','ghoul','burnt','zombie','ghoul','zombie'];
window.CAST=list.map(k=>w.debug.riser(k,t,14,30));
HollowTest.advance(4);HollowTest.advance(4);HollowTest.advance(1.5);
return CAST.map(e=>[e.type,e.state,e.dead,+e.pos.x.toFixed(1),+e.pos.z.toFixed(1),e.g&&e.g.visible]);
