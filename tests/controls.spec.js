const {test,expect}=require('@playwright/test');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');

const controlsPath=resolve(__dirname,'../public/controls.js');
const stylesPath=resolve(__dirname,'../public/styles.css');
const markup=readFileSync(resolve(__dirname,'../public/index.html'),'utf8')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace(/<link\b[^>]*>/g,'');

async function setup(page,{forceTouch,hybrid=false}={}){
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><canvas id="game"></canvas>');
  await page.addStyleTag({path:stylesPath});
  if(hybrid)await page.evaluate(()=>{
    Object.defineProperty(navigator,'maxTouchPoints',{value:5,configurable:true});
    const native=window.matchMedia.bind(window);
    window.matchMedia=query=>{
      const result=native(query);
      if(query==='(pointer: coarse)')Object.defineProperty(result,'matches',{value:false});
      if(query==='(any-pointer: fine)')Object.defineProperty(result,'matches',{value:true});
      return result;
    };
  });
  await page.addScriptTag({path:controlsPath});
  await page.evaluate(forceTouch=>{
    window.inputLog={actions:[],moves:[],looks:[],pointers:[]};
    window.makeControls=()=>HollowControls.create({
      canvas:document.getElementById('game'),
      onAction:(action,pressed)=>inputLog.actions.push([action,pressed]),
      onMove:(x,y)=>inputLog.moves.push([x,y]),
      onLook:(dx,dy)=>inputLog.looks.push([dx,dy])
    });
    window.testControls=makeControls();
    testControls.update({active:true,state:'play',...(typeof forceTouch==='boolean'?{touch:forceTouch}:{})});
    document.addEventListener('pointerdown',event=>{
      const control=event.target.closest('#touchMove,#touchLook,.touch-button');
      if(control)inputLog.pointers.push({id:event.pointerId,selector:control.id?'#'+control.id:'.touch-'+control.dataset.action});
    },{capture:true});
  },forceTouch);
}

async function center(page,selector){
  const r=await page.locator(selector).boundingBox();
  return {x:r.x+r.width/2,y:r.y+r.height/2};
}

async function touch(cdp,type,points=[]){
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(point=>({...point,radiusX:4,radiusY:4,force:1}))});
}

test('desktop and hybrid devices keep mouse input available, then detect real touch',async({page})=>{
  await setup(page,{hybrid:true});
  expect(await page.evaluate(()=>navigator.maxTouchPoints)).toBe(5);
  expect(await page.evaluate(()=>testControls.touch)).toBe(false);
  await expect(page.locator('#touchControls')).toBeHidden();
  await page.locator('#game').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:51,bubbles:true});
  expect(await page.evaluate(()=>testControls.touch)).toBe(true);
  await expect(page.locator('#touchControls')).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/touch-mode/);
  await page.evaluate(()=>testControls.update({active:false}));
  await expect(page.locator('#touchControls')).toBeHidden();
  await page.evaluate(()=>testControls.destroy());
  await expect(page.locator('#touchControls')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/touch-mode/);
  await page.locator('#game').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:52,bubbles:true});
  await expect(page.locator('body')).not.toHaveClass(/touch-mode/);
  // Optional callbacks really are optional, including repeated lifecycle cleanup.
  await page.evaluate(()=>{const c=HollowControls.create({});c.update({active:true,touch:true});c.destroy();c.destroy();c.update({active:true});});
  await expect(page.locator('#touchControls')).toHaveCount(0);
});

test.describe('touch controls',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390},deviceScaleFactor:1});

  test('phone detection shows the play actions; Use, laser, frag and decoy only while they can be used',async({page})=>{
    await setup(page);
    expect(await page.evaluate(()=>testControls.touch)).toBe(true);
    const shown=()=>page.locator('.touch-button:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.action).sort());
    const always=['aim','crouch','fire','jump','map','melee','pause','reload','torch'];
    // The stick sprints by itself, so Sprint is offered only with that turned off.
    await page.evaluate(()=>testControls.update({state:'play',canInteract:false,lasers:0,decoys:0,grenade:{label:'Frag 0',count:0}}));
    expect(await shown()).toEqual(always);
    await page.evaluate(()=>{testControls.update({canInteract:true,lasers:1,decoys:2,grenade:{label:'Frag 2',count:2}});testControls.setOptions({autoSprint:false});});
    expect(await shown()).toEqual([...always,'decoy','grenade','interact','laser','sprint'].sort());
    // A button never goes from under the finger that holds it.
    await page.locator('.touch-interact').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:71,bubbles:true});
    await page.evaluate(()=>testControls.update({canInteract:false}));await expect(page.locator('.touch-interact')).toBeVisible();
    await page.locator('.touch-interact').dispatchEvent('pointerup',{pointerType:'touch',pointerId:71,bubbles:true});
    await page.evaluate(()=>testControls.update({canInteract:false}));await expect(page.locator('.touch-interact')).toBeHidden();
    await expect(page.locator('.touch-jump')).toHaveAccessibleName('Jump');
  });

  test('real simultaneous move, look and fire capture separate pointers and clamp diagonal speed',async({page,context,browserName})=>{
    test.skip(browserName!=='chromium','Real multi-touch injection uses Chromium CDP.');
    await setup(page);
    const cdp=await context.newCDPSession(page),stick=await center(page,'#touchMove .joystick-ring'),fire=await center(page,'.touch-fire');
    const points=[{id:1,...stick},{id:2,x:460,y:180},{id:3,...fire}];
    await touch(cdp,'touchStart',points);
    expect(await page.evaluate(()=>inputLog.pointers.every(p=>document.querySelector(p.selector).hasPointerCapture(p.id)))).toBe(true);
    points[0].y-=36;points[1].x+=29;points[1].y-=11;
    await touch(cdp,'touchMove',points);
    let log=await page.evaluate(()=>inputLog);
    expect(log.moves.at(-1)[1]).toBeGreaterThan(.5);
    expect(log.looks.at(-1)).toEqual([29,-11]);
    expect(log.actions).toEqual([['fire',true]]);
    // Both held touches leave their original hit areas. Capture must retain ownership.
    points[0].x+=210;points[0].y-=130;points[2].x-=180;points[2].y-=130;
    await touch(cdp,'touchMove',points);
    log=await page.evaluate(()=>inputLog);
    expect(Math.hypot(...log.moves.at(-1))).toBeCloseTo(1,6);
    expect(log.actions).toEqual([['fire',true]]);
    // FIRE doubles as a look pad: dragging it turns the view, here by exactly the drag.
    expect(log.looks).toEqual([[29,-11],[-180,-130]]);
    await touch(cdp,'touchEnd');
    log=await page.evaluate(()=>inputLog);
    expect(log.moves.at(-1)).toEqual([0,0]);
    expect(log.actions).toEqual([['fire',true],['fire',false]]);
    await expect(page.locator('.touch-fire')).toHaveAttribute('aria-pressed','false');
  });

  test('cancel, blur, visibility, resize, state change, deactivate and destroy release every held input',async({page,context,browserName})=>{
    test.skip(browserName!=='chromium','Real multi-touch injection uses Chromium CDP.');
    await setup(page);const cdp=await context.newCDPSession(page);
    for(const cause of ['cancel','blur','pagehide','visibility','resize','state','inactive','destroy']){
      await test.step(cause,async()=>{
        await page.evaluate(()=>{
          testControls.destroy();inputLog={actions:[],moves:[],looks:[],pointers:[]};
          testControls=makeControls();testControls.update({active:true,state:'play'});
        });
        const stick=await center(page,'#touchMove .joystick-ring'),fire=await center(page,'.touch-fire'),crouch=await center(page,'.touch-crouch');
        // The stick comes to the thumb, so it moves only once the thumb does.
        await touch(cdp,'touchStart',[{id:1,...stick},{id:2,...fire},{id:3,...crouch}]);
        await touch(cdp,'touchMove',[{id:1,x:stick.x,y:stick.y-35},{id:2,...fire},{id:3,...crouch}]);
        expect((await page.evaluate(()=>inputLog.moves)).at(-1)[1]).toBeGreaterThan(.5);
        if(cause==='cancel')await touch(cdp,'touchCancel');
        else await page.evaluate(cause=>{
          if(cause==='inactive')testControls.update({active:false});
          else if(cause==='state')testControls.update({state:'pause'});
          else if(cause==='destroy')testControls.destroy();
          else if(cause==='visibility'){
            Object.defineProperty(document,'hidden',{value:true,configurable:true});
            document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;
          }else window.dispatchEvent(new Event(cause));
        },cause);
        const log=await page.evaluate(()=>inputLog);
        expect(log.moves.at(-1),cause).toEqual([0,0]);
        for(const action of ['fire','crouch'])expect(log.actions.filter(e=>e[0]===action),cause).toEqual([[action,true],[action,false]]);
        if(cause!=='cancel')await touch(cdp,'touchEnd');
      });
    }
  });

  test('two fingers sharing fire cannot release each other’s held action',async({page})=>{
    await setup(page);
    await page.locator('.touch-fire').dispatchEvent('pointerdown',{pointerId:101,pointerType:'touch',bubbles:true});
    await page.locator('.touch-fire').dispatchEvent('pointerdown',{pointerId:102,pointerType:'touch',bubbles:true});
    await page.locator('.touch-fire').dispatchEvent('pointerup',{pointerId:101,pointerType:'touch',bubbles:true});
    expect(await page.evaluate(()=>inputLog.actions)).toEqual([['fire',true]]);
    await expect(page.locator('.touch-fire')).toHaveAttribute('aria-pressed','true');
    await page.locator('.touch-fire').dispatchEvent('lostpointercapture',{pointerId:102,pointerType:'touch',bubbles:true});
    expect(await page.evaluate(()=>inputLog.actions)).toEqual([['fire',true],['fire',false]]);
  });

  test('assistive activation sustains frame-based actions and torch reports its actual toggle state',async({page})=>{
    await setup(page);
    await page.locator('.touch-fire').focus();await page.keyboard.press('Enter');
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    expect(await page.evaluate(()=>inputLog.actions)).toEqual([['fire',true]]);
    await expect(page.locator('.touch-fire')).toHaveAttribute('aria-pressed','true');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(()=>inputLog.actions)).toEqual([['fire',true],['fire',false]]);
    await page.locator('.touch-aim').focus();await page.keyboard.press('Enter');
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    expect((await page.evaluate(()=>inputLog.actions)).slice(-2)).toEqual([['aim',true],['aim',false]]);
    await page.evaluate(()=>testControls.update({torchOn:true}));
    await page.locator('.touch-torch').tap();
    await expect(page.locator('.touch-torch')).toHaveAttribute('aria-pressed','true');
    await page.evaluate(()=>testControls.update({torchOn:false}));
    await expect(page.locator('.touch-torch')).toHaveAttribute('aria-pressed','false');
  });

  test('all phone and tablet control targets are on-screen, at least 44px and non-overlapping',async({page})=>{
    await setup(page);
    await page.evaluate(()=>{testControls.setOptions({autoSprint:false});testControls.update({seat:'Seat 1/4'});});   // every button there is
    for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[768,1024]]){
      await page.setViewportSize({width,height});
      const bounds=await page.locator('.touch-button,#touchGuns,#touchMove .joystick-ring').evaluateAll(nodes=>nodes.filter(n=>!n.hidden).map(n=>({name:n.id||n.dataset.action||'move stick',...n.getBoundingClientRect().toJSON()})));
      for(const r of bounds){
        const note=r.name+' at '+width+'×'+height;
        expect(r.width,note).toBeGreaterThanOrEqual(44);expect(r.height,note).toBeGreaterThanOrEqual(44);
        expect(r.x,note).toBeGreaterThanOrEqual(0);expect(r.y,note).toBeGreaterThanOrEqual(0);
        expect(r.right,note).toBeLessThanOrEqual(width);expect(r.bottom,note).toBeLessThanOrEqual(height);
      }
      for(let i=0;i<bounds.length;i++)for(let j=i+1;j<bounds.length;j++){
        const a=bounds[i],b=bounds[j],overlapX=Math.min(a.right,b.right)-Math.max(a.left,b.left),overlapY=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
        expect(overlapX>2&&overlapY>2,a.name+' overlaps '+b.name+' at '+width+'×'+height).toBe(false);
      }
    }
  });

  test('the move stick comes to the thumb and pushing it past the ring straight ahead sprints',async({page,context,browserName})=>{
    test.skip(browserName!=='chromium','Real multi-touch injection uses Chromium CDP.');
    await setup(page);const cdp=await context.newCDPSession(page);
    const zone=await page.locator('#touchMove').boundingBox(),home=await center(page,'#touchMove .joystick-ring');
    // Well away from the ring's home, but inside the stick's area.
    const start={x:Math.min(zone.x+zone.width-70,home.x+120),y:Math.max(zone.y+70,home.y-90)};
    await touch(cdp,'touchStart',[{id:1,...start}]);
    const moved=await center(page,'#touchMove .joystick-ring');
    expect(Math.abs(moved.x-start.x)).toBeLessThan(2);expect(Math.abs(moved.y-start.y)).toBeLessThan(2);
    expect(await page.evaluate(()=>inputLog.moves.at(-1)||[0,0])).toEqual([0,0]);
    await touch(cdp,'touchMove',[{id:1,x:start.x,y:start.y-30}]);
    let log=await page.evaluate(()=>inputLog);
    expect(log.moves.at(-1)[1]).toBeGreaterThan(.4);expect(log.actions).toEqual([]);
    await touch(cdp,'touchMove',[{id:1,x:start.x+6,y:start.y-80}]);
    log=await page.evaluate(()=>inputLog);
    expect(log.actions).toEqual([['sprint',true]]);
    await touch(cdp,'touchMove',[{id:1,x:start.x,y:start.y-20}]);
    log=await page.evaluate(()=>inputLog);
    expect(log.actions).toEqual([['sprint',true],['sprint',false]]);
    // Straight back sprints too.
    await touch(cdp,'touchMove',[{id:1,x:start.x,y:start.y+80}]);await touch(cdp,'touchMove',[{id:1,x:start.x+80,y:start.y+10}]);
    expect(await page.evaluate(()=>inputLog.actions.slice(2))).toEqual([['sprint',true],['sprint',false]]);
    await touch(cdp,'touchEnd');
    const back=await center(page,'#touchMove .joystick-ring');
    await expect.poll(async()=>Math.hypot(...Object.values(await center(page,'#touchMove .joystick-ring')).map((v,i)=>v-[home.x,home.y][i]))).toBeLessThan(2);
    expect(back).toBeTruthy();
  });

  test('a finger on the gun picker turns it with its own pointer, whatever the other thumbs do, and a pause lets it go',async({page,context,browserName})=>{
    test.skip(browserName!=='chromium','Real multi-touch injection uses Chromium CDP.');
    await setup(page);const cdp=await context.newCDPSession(page);
    await page.evaluate(()=>{window.guns=[];testControls.destroy();inputLog={actions:[],moves:[],looks:[],pointers:[]};
      testControls=HollowControls.create({canvas:document.getElementById('game'),onAction:(a,p)=>inputLog.actions.push([a,p]),onMove:(x,y)=>inputLog.moves.push([x,y]),onLook:(x,y)=>inputLog.looks.push([x,y]),
        onGuns:(phase,x,t,side)=>guns.push([phase,Math.round(x),Math.round(side)])});
      testControls.update({active:true,state:'play',touch:true,gun:'M9 · Sidearm'});});
    await expect(page.locator('#touchGuns')).toHaveAttribute('aria-label','Change gun. In hand: M9 · Sidearm');
    const zone=await center(page,'#touchGuns'),fire=await center(page,'.touch-fire'),stick=await center(page,'#touchMove .joystick-ring');
    const run={id:1,x:stick.x,y:stick.y-30},shoot={id:2,...fire};
    await touch(cdp,'touchStart',[{id:1,...stick}]);await touch(cdp,'touchMove',[run]);await touch(cdp,'touchStart',[run,shoot]);
    await touch(cdp,'touchStart',[run,shoot,{id:3,x:zone.x+40,y:zone.y}]);await touch(cdp,'touchMove',[run,shoot,{id:3,x:zone.x-30,y:zone.y}]);
    await touch(cdp,'touchEnd',[{id:3,x:zone.x-30,y:zone.y}]);
    expect(await page.evaluate(()=>guns)).toEqual([['grab',Math.round(zone.x+40),40],['move',Math.round(zone.x-30),0],['drop',Math.round(zone.x-30),-30]]);
    const log=await page.evaluate(()=>inputLog);
    expect(log.actions,'fire is still held').toEqual([['fire',true]]);expect(log.moves.at(-1)[1],'and the survivor still runs').toBeGreaterThan(.4);expect(log.looks).toEqual([]);
    await page.evaluate(()=>{guns.length=0;});
    await touch(cdp,'touchStart',[run,shoot,{id:3,...zone}]);await page.evaluate(()=>testControls.update({active:false,state:'pause'}));
    expect((await page.evaluate(()=>guns)).map(g=>g[0])).toEqual(['grab','cancel']);
  });

  test('Bash shows only with a melee attack, haptics follow the setting and the page never scrolls or zooms under play',async({page})=>{
    await setup(page);
    await page.evaluate(()=>{window.buzz=[];navigator.vibrate=p=>{buzz.push(p);return true;};});
    await expect(page.locator('.touch-melee')).toBeVisible();
    await page.evaluate(()=>testControls.update({melee:false}));
    await expect(page.locator('.touch-melee')).toBeHidden();
    await page.evaluate(()=>testControls.update({melee:true}));
    await page.locator('.touch-melee').tap();
    expect((await page.evaluate(()=>inputLog.actions)).filter(a=>a[0]==='melee')).toEqual([['melee',true],['melee',false]]);
    await page.evaluate(()=>{testControls.haptic('fire');testControls.haptic('fire');testControls.haptic('hurt');
      testControls.setOptions({haptics:false});testControls.haptic('kill');});
    expect(await page.evaluate(()=>buzz)).toEqual(await page.evaluate(()=>[HollowControls.HAPTICS.fire,HollowControls.HAPTICS.hurt]));
    const blocked=await page.evaluate(()=>['touchmove','gesturestart','dblclick'].map(type=>{const e=new Event(type,{bubbles:true,cancelable:true});document.body.dispatchEvent(e);return e.defaultPrevented;}));
    expect(blocked).toEqual([true,true,true]);
    expect(await page.evaluate(()=>document.documentElement.classList.contains('touch-playing'))).toBe(true);
    await page.evaluate(()=>testControls.update({active:false}));
    expect(await page.evaluate(()=>{const e=new Event('touchmove',{bubbles:true,cancelable:true});document.body.dispatchEvent(e);return e.defaultPrevented;})).toBe(false);
  });

  test('in portrait a one-time hint asks to turn the phone sideways',async({page})=>{
    await page.setViewportSize({width:390,height:844});
    await setup(page);
    await expect(page.locator('#touchRotate')).toBeVisible();
    await page.locator('#touchRotate').tap();
    await expect(page.locator('#touchRotate')).toBeHidden();
  });
});

test('menus retain unique required IDs, remain horizontally contained and fit compact landscape pause',async({page})=>{
  await page.setContent(markup);for(const sheet of ['styles.css','hudfx.css','menus.css'])await page.addStyleTag({path:resolve(__dirname,'../public',sheet)});
  const ids=await page.locator('[id]').evaluateAll(nodes=>nodes.map(n=>n.id));
  expect(new Set(ids).size).toBe(ids.length);
  for(const id of ['healthBar','healthText','carText','carBar','objectiveText','interactionPrompt','controlsHint','weaponName','gunDial','reticleHit','fpsText','settingsQuality','settingsSensitivity','settingsVolume','settingsMotion','startDarkBtn','coopBtn','resumeBtn','pauseMenuBtn'])expect(ids).toContain(id);
  for(const [width,height] of [[320,568],[390,340],[568,320],[844,390],[1280,800]]){
    await page.setViewportSize({width,height});
    for(const id of ['name','menu','coop','coopEnd','pause','dead','win']){
      const bounds=await page.evaluate(id=>{
        for(const screen of document.querySelectorAll('.screen'))screen.hidden=screen.id!==id;
        const screen=document.getElementById(id);screen.scrollTop=0;
        return {scrollWidth:screen.scrollWidth,clientWidth:screen.clientWidth,scrollHeight:screen.scrollHeight,clientHeight:screen.clientHeight};
      },id);
      expect(bounds.scrollWidth,id+' horizontal overflow at '+width+'×'+height).toBeLessThanOrEqual(bounds.clientWidth);
      if(id==='pause'&&width>height&&height<=520)expect(bounds.scrollHeight,'compact pause at '+width+'×'+height).toBeLessThanOrEqual(bounds.clientHeight);
    }
  }
});

test('context prompts never cover phone movement or action buttons',async({page})=>{
  await page.setContent(markup);await page.addStyleTag({path:stylesPath});await page.addScriptTag({path:controlsPath});
  await page.evaluate(()=>{
    document.querySelectorAll('.screen').forEach(n=>n.hidden=true);
    document.getElementById('hud').hidden=false;
    window.promptControls=HollowControls.create({canvas:document.getElementById('game')});
    promptControls.update({active:true,state:'play',touch:true});
  });
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[768,1024]]){
    await page.setViewportSize({width,height});
    for(const message of ['USE','99%','2 / 3']){
      const geometry=await page.evaluate(message=>{
        const prompt=document.getElementById('interactionPrompt');prompt.textContent=message;
        return {prompt:prompt.getBoundingClientRect().toJSON(),buttons:[...document.querySelectorAll('.touch-button,#touchMove .joystick-ring')].filter(n=>!n.hidden).map(n=>({name:n.id||n.dataset.action||'move stick',...n.getBoundingClientRect().toJSON()}))};
      },message);
      const a=geometry.prompt;expect(a.x).toBeGreaterThanOrEqual(0);expect(a.y).toBeGreaterThanOrEqual(0);expect(a.right).toBeLessThanOrEqual(width);expect(a.bottom).toBeLessThanOrEqual(height);
      for(const b of geometry.buttons){const overlapX=Math.min(a.right,b.right)-Math.max(a.left,b.left),overlapY=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
        expect(overlapX>2&&overlapY>2,`Prompt overlaps ${b.name} at ${width}×${height}`).toBe(false);
      }
    }
  }
});
