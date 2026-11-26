(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  const W = 1000, H = 800, R = { x:55, y:45, w:890, h:674 };
  const state = new WashState();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const makeCanvas = (w=W,h=H) => {
    const c = document.createElement('canvas'); c.width=w; c.height=h; return c;
  };
  const clean=makeCanvas(), floor=makeCanvas(), mud=makeCanvas(), silt=makeCanvas(), grime=makeCanvas();
  const coating=makeCanvas(), masked=makeCanvas(), mask=makeCanvas(state.width,state.height);
  const cc=clean.getContext('2d'), fc=floor.getContext('2d'), oc=coating.getContext('2d');
  const tc=masked.getContext('2d'), mc=mask.getContext('2d');
  const maskData=mc.createImageData(state.width,state.height);
  const foamMask=makeCanvas(state.width,state.height), foamArt=makeCanvas();
  const fmc=foamMask.getContext('2d'), fac=foamArt.getContext('2d');
  const foamData=fmc.createImageData(state.width,state.height);
  const rugImage=new Image();
  let tool='water', ready=false, down=false, started=false, finished=false, hover=false, keyboard=false;
  let changed=true, lastTime=0, uiTime=0, runoffTime=0, runoffMass=0, runoffTone=0;
  let winDialogTimer=null;
  let pointer={x:650,y:390}, previous={...pointer}, activePointer=null;
  let streams=[], drops=[], sparkles=[], sound=false, audioCtx, noiseGain, noiseFilter;
  const keys=new Set();
  try { sound=localStorage.getItem('otmeny-water-sound')==='true'; } catch {}
  function seeded(seed) { return () => { seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
  function rect(c,x,y,w,h,r,color) {
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
  }
  function drawClean() {
    const rand=seeded(4321);
    cc.clearRect(0,0,W,H);
    cc.save();cc.shadowColor='#29342145';cc.shadowBlur=25;cc.shadowOffsetY=12;
    rect(cc,R.x,R.y,R.w,R.h,2,'#564330');cc.restore();
    // Loose cotton fringe, outside the washable textile.
    cc.lineCap='round';
    for(let y=R.y+3;y<R.y+R.h-3;y+=3.5) {
      const length=10+rand()*9;
      cc.lineWidth=1.5;cc.strokeStyle=['#d7c9ab','#ebe1ca','#ad9d7c'][Math.floor(rand()*3)];
      cc.beginPath();cc.moveTo(R.x+1,y);cc.quadraticCurveTo(R.x-6,y+2,R.x-length,y+(rand()-.5)*4);
      cc.moveTo(R.x+R.w-1,y);cc.quadraticCurveTo(R.x+R.w+7,y-1,R.x+R.w+length,y+(rand()-.5)*4);cc.stroke();
    }
    cc.drawImage(rugImage,R.x,R.y,R.w,R.h);
  }

  function drawFloor() {
    fc.fillStyle='#e1e5d9';fc.fillRect(0,0,W,H);
    fc.strokeStyle='#b7c2ac20';fc.lineWidth=1.5;
    for(let x=0;x<W;x+=200){fc.beginPath();fc.moveTo(x,0);fc.lineTo(x,H);fc.stroke();}
    for(let y=0;y<H;y+=200){fc.beginPath();fc.moveTo(0,y);fc.lineTo(W,y);fc.stroke();}
    rect(fc,448,754,104,13,6,'#b6c1ab50');
    fc.strokeStyle='#9eaf9360';fc.lineWidth=2;
    for(let x=459;x<543;x+=8){fc.beginPath();fc.moveTo(x,757);fc.lineTo(x,764);fc.stroke();}
  }
  function drawDirt() {
    const rand=seeded(804);
    for(const [surface,base,dark,light] of [[grime,'#9a8261','#59432d50','#d6bb8c45'],[mud,'#2c2b25','#070b09a0','#6e624d55'],[silt,'#796248','#392a1d59','#bea27650']]) {
      const c=surface.getContext('2d');
      c.save();c.beginPath();c.rect(R.x,R.y,R.w,R.h);c.clip();
      c.fillStyle=base;c.fillRect(R.x,R.y,R.w,R.h);
      for(let i=0;i<220;i++){
        const x=R.x+rand()*R.w,y=R.y+rand()*R.h,r=12+rand()*95;
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,rand()>.3?dark:light);g.addColorStop(1,'#00000000');
        c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
      }
      for(let i=0;i<30000;i++){
        c.globalAlpha=.02+rand()*.12;c.fillStyle=rand()>.5?'#dfcba6':'#060b08';
        c.fillRect(R.x+rand()*R.w,R.y+rand()*R.h,.5+rand()*2,.5+rand()*2);
      }
      c.globalAlpha=.1;c.fillStyle='#d8c39a';
      for(let y=R.y;y<R.y+R.h;y+=3)c.fillRect(R.x,y,R.w,.5);
      c.restore();
    }
  }
  function updateCoating() {
    oc.clearRect(0,0,W,H);
    for(const [texture,coverage,layerName] of [[grime,state.grime,'grime'],[silt,state.silt,'silt'],[mud,state.mud,'mud']]) {
      for(let i=0;i<coverage.length;i++) maskData.data[i*4+3]=Math.round(WashState.opacity(coverage[i],layerName)*255);
      mc.putImageData(maskData,0,0);
      tc.globalCompositeOperation='source-over';tc.clearRect(0,0,W,H);tc.drawImage(texture,0,0);
      tc.globalCompositeOperation='destination-in';tc.drawImage(mask,R.x,R.y,R.w,R.h);
      oc.drawImage(masked,0,0);
    }
    fac.clearRect(0,0,W,H);
    for(let i=0;i<state.foam.length;i++) {
      const k=i*4;foamData.data[k]=246;foamData.data[k+1]=251;foamData.data[k+2]=242;
      foamData.data[k+3]=Math.round(Math.pow(state.foam[i],.7)*248);
    }
    fmc.putImageData(foamData,0,0);fac.drawImage(foamMask,R.x,R.y,R.w,R.h);
    fac.save();fac.beginPath();fac.rect(R.x,R.y,R.w,R.h);fac.clip();
    for(let iy=2;iy<state.height;iy+=5)for(let ix=2;ix<state.width;ix+=5) {
      const f=state.foam[iy*state.width+ix];if(f<.04)continue;
      const x=R.x+(ix+.5)*R.w/state.width,y=R.y+(iy+.5)*R.h/state.height,r=3+(ix*iy%8);
      fac.beginPath();fac.arc(x,y,r,0,Math.PI*2);fac.lineWidth=1.2;fac.strokeStyle='rgba(170,193,179,'+f*.26+')';fac.stroke();
      fac.beginPath();fac.arc(x-r*.15,y-r*.15,r*.8,Math.PI,Math.PI*1.8);fac.strokeStyle='rgba(255,255,255,'+f*.85+')';fac.lineWidth=2;fac.stroke();
      fac.beginPath();fac.arc(x-r*.35,y-r*.35,1.6,0,Math.PI*2);fac.fillStyle='rgba(255,255,255,'+f+')';fac.fill();
    }
    fac.restore();changed=false;
  }
  function contains(x,y) { return x>=R.x&&x<=R.x+R.w&&y>=R.y&&y<=R.y+R.h; }
  function spawnWater(t) {
    if(reduced||tool!=='water')return;
    for(let i=0;i<10&&drops.length<260;i++) {
      const angle=Math.random()*Math.PI*2, speed=2+Math.random()*6;
      drops.push({x:pointer.x+(Math.random()-.5)*130,y:pointer.y+(Math.random()-.5)*120,
        vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,r:.8+Math.random()*2.3,life:1});
    }
    if(t-runoffTime<65||runoffMass<.01)return;
    const tone=runoffTone/runoffMass;
    for(let i=0;i<4&&streams.length<48;i++){
      const x=pointer.x+(Math.random()-.5)*140,y=pointer.y+15+Math.random()*30;
      if(!contains(x,y))continue;
      streams.push({x,y,width:2+Math.random()*4,tone,speed:2.1+Math.random()*1.4,age:0,travel:0,
        length:150+Math.random()*180,phase:Math.random()*6.28,path:[{x,y}]});
    }
    runoffTime=t;runoffMass=0;runoffTone=0;
  }
  function drawWater(dt) {
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    for(const s of streams) {
      s.age+=dt;s.speed=Math.min(6,s.speed+.06*dt);
      s.x+=Math.sin(s.age*.11+s.phase)*.45*dt;s.y+=s.speed*dt;s.travel+=s.speed*dt;
      s.path.push({x:s.x,y:s.y});if(s.path.length>20)s.path.shift();
      const fade=Math.min(1,(1-s.travel/s.length)*3);
      const color=[110-s.tone*85,94-s.tone*69,67-s.tone*44].map(Math.round);
      for(let j=1;j<s.path.length;j++){
        const a=s.path[j-1],b=s.path[j],k=j/(s.path.length-1);
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
        ctx.lineWidth=s.width*(.3+k*1.6);ctx.strokeStyle='rgba('+color+','+(fade*(.06+k*.3))+')';ctx.stroke();
        ctx.lineWidth=.6;ctx.strokeStyle='rgba(235,245,227,'+fade*k*.15+')';ctx.stroke();
      }
      ctx.fillStyle='rgba('+color+','+fade*.32+')';ctx.beginPath();
      ctx.ellipse(s.x,s.y,s.width*.65,s.width*1.45,0,0,Math.PI*2);ctx.fill();
      if(s.y>R.y+R.h+20)s.travel=s.length;
    }
    streams=streams.filter(s=>s.travel<s.length);
    for(const p of drops) {
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=.1*dt;p.life-=.035*dt;
      ctx.fillStyle='rgba(245,255,251,'+Math.max(0,p.life*.85)+')';
      ctx.beginPath();ctx.ellipse(p.x,p.y,p.r,p.r*1.5,-.3,0,Math.PI*2);ctx.fill();
    }
    drops=drops.filter(p=>p.life>0);ctx.restore();
  }
  function drawTool(t) {
    if(!ready||finished||(!hover&&started&&!keyboard))return;
    const x=pointer.x,y=pointer.y,r=state.toolRadius(tool)*R.w;
    ctx.save();
    ctx.strokeStyle=down?'#f6fff470':'#fbfff5a0';ctx.lineWidth=1.2;
    ctx.setLineDash(down?[]:[4,7]);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
    if(tool==='brush') {
      ctx.translate(x,y);ctx.rotate(-.18+(down&&!reduced?Math.sin(t*.045)*.1:0));
      ctx.shadowColor='#182c2538';ctx.shadowBlur=12;ctx.shadowOffsetY=7;
      rect(ctx,-73,-39,146,78,22,'#c2a56f');ctx.shadowColor='transparent';
      for(let i=-67;i<69;i+=5){ctx.strokeStyle=i%3?'#daca9e':'#9c865b';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(i,30);ctx.lineTo(i+(down?Math.sin(t*.03)*3:0),49);ctx.stroke();}
      rect(ctx,-73,-43,146,74,20,'#d5b67b');rect(ctx,-53,-31,106,46,18,'#627859');rect(ctx,-44,-25,88,25,11,'#8f9f77');
      ctx.restore();return;
    }
    if(tool==='foam') {
      if(down){ctx.strokeStyle='#fbfff6bb';ctx.lineWidth=3;for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(x+58,y+25);ctx.lineTo(x-38+i*17,y-27+Math.sin(t*.015+i)*12);ctx.stroke();}}
      ctx.translate(x+55,y+58);ctx.rotate(.3);ctx.shadowColor='#263a292c';ctx.shadowBlur=12;ctx.shadowOffsetY=7;
      rect(ctx,-29,-20,58,89,15,'#f1ead5');rect(ctx,-22,2,44,42,7,'#a2b394');
      rect(ctx,-16,-37,32,20,4,'#758b69');rect(ctx,-7,-59,14,25,3,'#d2dbc8');rect(ctx,-27,-66,41,11,4,'#728b68');
      ctx.strokeStyle='#f4f6e6';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,23,10,0,Math.PI*2);ctx.stroke();ctx.restore();return;
    }
    // A dense, fast pressure jet with an opaque core, moving filaments and impact mist.
    const sx=x+128,sy=y+155;
    if(down){
      const impact=ctx.createRadialGradient(x,y,4,x,y,r);
      impact.addColorStop(0,'#f2ffff45');impact.addColorStop(.5,'#e6ffff28');impact.addColorStop(1,'#d9ffff00');
      ctx.fillStyle=impact;ctx.fillRect(x-r,y-r,r*2,r*2);
      ctx.beginPath();ctx.moveTo(sx-6,sy+3);ctx.lineTo(x-94,y+23);ctx.quadraticCurveTo(x-80,y-77,x+75,y-54);ctx.lineTo(sx+8,sy-5);ctx.closePath();
      const jet=ctx.createLinearGradient(sx,sy,x,y);jet.addColorStop(0,'#f4ffffd0');jet.addColorStop(.5,'#e4ffff85');jet.addColorStop(1,'#eaffff10');ctx.fillStyle=jet;ctx.fill();
      for(let i=0;i<34;i++){
        const ex=x-85+i*5.1,ey=y-35+Math.sin(i*1.7)*26;
        const phase=reduced?.12:((t*.0038+i*.079)%1),end=Math.min(1,phase+.35+(i%3)*.1);
        ctx.beginPath();ctx.moveTo(sx+(ex-sx)*phase,sy+(ey-sy)*phase);
        ctx.lineTo(sx+(ex-sx)*end,sy+(ey-sy)*end);
        ctx.strokeStyle=i%3?'#f3ffffc0':'#c1efff80';ctx.lineWidth=1.1+(i%4)*.65;ctx.stroke();
      }
      ctx.strokeStyle='#faffffda';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(x+32,y+35);ctx.stroke();
      if(!reduced)for(let i=0;i<14;i++){
        const a=i*Math.PI*2/14+t*.002,rad=22+((t*.08+i*17)%62);
        ctx.beginPath();ctx.ellipse(x+Math.cos(a)*rad,y+Math.sin(a)*rad*.7,2.5+(i%3),1.4,a,0,Math.PI*2);ctx.fillStyle='#edffffa0';ctx.fill();
      }
    }
    ctx.translate(x+190,y+220);ctx.rotate(-.76);
    ctx.shadowColor='#243d3440';ctx.shadowBlur=10;ctx.shadowOffsetY=6;
    ctx.strokeStyle='#40594b';ctx.lineWidth=13;ctx.beginPath();ctx.moveTo(1,61);ctx.bezierCurveTo(23,125,72,130,106,175);ctx.stroke();
    rect(ctx,-19,-21,38,87,11,'#47664f');rect(ctx,-11,-15,12,65,5,'#7a9278');
    rect(ctx,-8,-82,16,63,4,'#bbc9c5');rect(ctx,-4,-82,5,63,2,'#e0e9e3');rect(ctx,-18,-91,36,21,5,'#b99e5c');
    rect(ctx,-18,-91,36,6,3,'#dfce92');rect(ctx,-10,-1,20,17,4,'#324b3a');
    ctx.restore();
  }

  function updateUI() {
    const n=finished?100:Math.min(99,Math.floor(state.progress()*100));
    $('percent').innerHTML=n+'<span>%</span>';$('progressFill').style.width=n+'%';
    $('progress').setAttribute('aria-valuenow',String(n));
    if(!finished) {
      $('statusText').textContent=state.progress()>=.94&&state.foamAmount()>=.02?'Смой остатки пены душем.':
        tool==='foam'?'Нанеси пену, затем смой или потри.':tool==='brush'?'Потри ковёр. С пеной грязь отходит легче.':
        n>=75?'Ещё немного — и готово.':n>=25?'Узор уже проявляется.':'Смывай грязь мощной струёй.';
    }
  }
  function win() {
    finished=true;changed=true;stop();document.body.classList.add('complete');
    $('status').querySelector('use').setAttribute('href','#check');
    $('statusText').textContent='Готово! Ковёр чистый.';
    $('resetText').textContent='Ещё раз';$('announcement').textContent='Готово! Ковёр полностью чистый.';
    if(!reduced) for(let i=0;i<30;i++)sparkles.push({x:R.x+Math.random()*R.w,y:R.y+Math.random()*R.h,life:.5+Math.random()*.5,phase:Math.random()*6.28});
    updateUI();
    winDialogTimer=setTimeout(()=>{
      winDialogTimer=null;
      if(!finished||$('winDialog').open)return;
      $('winDialog').showModal();$('winTitle').focus({preventScroll:true});
    },650);
  }
  function render(t) {
    const dt=Math.min(2,(t-lastTime)/16.667||1);lastTime=t;
    if(keyboard&&keys.size) {
      const speed=7*dt;
      if(keys.has('ArrowLeft'))pointer.x-=speed;if(keys.has('ArrowRight'))pointer.x+=speed;
      if(keys.has('ArrowUp'))pointer.y-=speed;if(keys.has('ArrowDown'))pointer.y+=speed;
      pointer.x=Math.max(R.x,Math.min(R.x+R.w,pointer.x));pointer.y=Math.max(R.y,Math.min(R.y+R.h,pointer.y));
    }
    if(down&&ready&&!finished){
      const distance=Math.hypot(pointer.x-previous.x,pointer.y-previous.y);
      const steps=Math.max(1,Math.ceil(distance/12));
      for(let i=1;i<=steps;i++){
        const x=previous.x+(pointer.x-previous.x)*i/steps,y=previous.y+(pointer.y-previous.y)*i/steps;
        const result=state.apply((x-R.x)/R.w,(y-R.y)/R.h,dt/steps,state.toolRadius(tool),tool);
        if(tool==='water'){runoffMass+=result.mass;runoffTone+=result.mass*result.darkness;}
      }
      previous={...pointer};changed=true;spawnWater(t);
    }
    if(t-uiTime>100){
      if(started&&!finished&&state.finishIfReady())win();
      updateUI();uiTime=t;
    }
    if(changed)updateCoating();
    ctx.clearRect(0,0,W,H);ctx.drawImage(floor,0,0);
    if(ready){ctx.drawImage(clean,0,0);ctx.drawImage(coating,0,0);ctx.drawImage(foamArt,0,0);}
    drawWater(dt);drawTool(t);
    for(const p of sparkles){
      p.life-=.012*dt;const a=Math.max(0,p.life)*.7,s=2+Math.sin(t*.007+p.phase)*2;
      ctx.strokeStyle='rgba(255,248,218,'+a+')';ctx.lineWidth=1.4;
      ctx.beginPath();ctx.moveTo(p.x-s,p.y);ctx.lineTo(p.x+s,p.y);ctx.moveTo(p.x,p.y-s);ctx.lineTo(p.x,p.y+s);ctx.stroke();
    }
    sparkles=sparkles.filter(p=>p.life>0);
    requestAnimationFrame(render);
  }
  function position(event) {
    const b=canvas.getBoundingClientRect(),scale=Math.min(b.width/W,b.height/H);
    return {x:(event.clientX-b.left-(b.width-W*scale)/2)/scale,
      y:(event.clientY-b.top-(b.height-H*scale)/2)/scale};
  }
  function initAudio() {
    if(audioCtx)return;
    try{
      audioCtx=new (window.AudioContext||window.webkitAudioContext)();
      const buffer=audioCtx.createBuffer(1,audioCtx.sampleRate*2,audioCtx.sampleRate);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=(Math.random()*2-1)*.3;
      const source=audioCtx.createBufferSource();source.buffer=buffer;source.loop=true;
      noiseFilter=audioCtx.createBiquadFilter();noiseFilter.type='lowpass';noiseFilter.frequency.value=4200;
      noiseGain=audioCtx.createGain();noiseGain.gain.value=0;
      source.connect(noiseFilter);noiseFilter.connect(noiseGain);noiseGain.connect(audioCtx.destination);source.start();
    }catch {audioCtx=null;}
  }
  function updateAudio(){
    if(sound&&down&&!finished)initAudio();
    if(audioCtx&&noiseGain){
      if(sound&&down)audioCtx.resume().catch(()=>{});
      noiseGain.gain.setTargetAtTime(sound&&down&&!finished?(tool==='water'?.22:tool==='brush'?.1:.07):0,audioCtx.currentTime,.07);
      noiseFilter.frequency.setTargetAtTime(tool==='water'?4200:tool==='brush'?1500:800,audioCtx.currentTime,.07);
    }
  }
  function begin(){
    if(!ready||finished)return;
    down=true;started=true;previous={...pointer};$('startHint').classList.add('dismissed');updateAudio();
  }
  function stop(){
    down=false;keys.clear();activePointer=null;runoffMass=0;runoffTone=0;updateAudio();
  }
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||activePointer!==null||!ready||finished)return;
    event.preventDefault();keyboard=false;hover=true;pointer=position(event);activePointer=event.pointerId;
    canvas.setPointerCapture(event.pointerId);canvas.focus({preventScroll:true});begin();
  });
  canvas.addEventListener('pointermove',event=>{
    if(activePointer!==null&&event.pointerId!==activePointer)return;
    if(down&&event.pointerType==='mouse'&&event.buttons===0)stop();
    keyboard=false;hover=true;pointer=position(event);
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,event=>{
    if(event.pointerId===activePointer)stop();
  });
  canvas.addEventListener('pointerleave',()=>{hover=false;});
  canvas.addEventListener('keydown',event=>{
    if(event.key.startsWith('Arrow')||event.code==='Space'){
      event.preventDefault();
      if(!keyboard){keyboard=true;hover=true;pointer={x:500,y:380};previous={...pointer};}
      if(event.code==='Space'){if(!down)begin();}else keys.add(event.key);
    }
  });
  canvas.addEventListener('keyup',event=>{
    keys.delete(event.key);
    if(event.code==='Space'){event.preventDefault();down=false;updateAudio();}
  });
  canvas.addEventListener('blur',stop);window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  function reset(){
    clearTimeout(winDialogTimer);winDialogTimer=null;
    if($('winDialog').open)$('winDialog').close();
    stop();state.reset();finished=false;started=false;changed=true;hover=false;keyboard=false;
    streams=[];drops=[];sparkles=[];pointer={x:650,y:390};previous={...pointer};
    document.body.classList.remove('complete');$('startHint').classList.remove('dismissed');
    $('status').querySelector('use').setAttribute('href','#water');
    $('statusText').textContent='Смывай грязь мощной струёй.';$('resetText').textContent='Заново';
    $('announcement').textContent='Новый ковёр. Можно начинать мойку.';selectTool('water');updateUI();
  }
  function selectTool(value) {
    if(!['water','foam','brush'].includes(value))return;
    stop();tool=value;
    document.querySelectorAll('[data-tool]').forEach(button=>{
      button.classList.toggle('active',button.dataset.tool===tool);
      button.setAttribute('aria-pressed',String(button.dataset.tool===tool));
    });
    $('status').querySelector('use').setAttribute('href',finished?'#check':tool==='foam'?'#soap':tool==='brush'?'#brush':'#water');
    updateUI();
  }
  document.querySelectorAll('[data-tool]').forEach(button=>button.addEventListener('click',()=>selectTool(button.dataset.tool)));
  document.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||$('winDialog').open)return;
    if(['1','2','3'].includes(event.key)){event.preventDefault();selectTool(['water','foam','brush'][Number(event.key)-1]);}
  });
  $('resetButton').addEventListener('click',reset);
  $('winReplayButton').addEventListener('click',reset);
  $('winCloseButton').addEventListener('click',()=>$('winDialog').close());
  $('winDialog').addEventListener('close',()=>canvas.focus({preventScroll:true}));
  $('soundButton').addEventListener('click',()=>{
    sound=!sound;if(sound)initAudio();
    try{localStorage.setItem('otmeny-water-sound',String(sound));}catch{}
    updateSoundButton();updateAudio();
  });
  function updateSoundButton(){
    $('soundButton').setAttribute('aria-pressed',String(sound));
    $('soundButton').setAttribute('aria-label',sound?'Выключить звук воды':'Включить звук воды');
  }
  function loadRug(){
    $('loadError').hidden=true;$('hintText').textContent='Загружаю ковёр…';
    rugImage.src='rug-koposhimsya-light.png';
  }
  rugImage.onload=()=>{
    drawClean();ready=true;$('hintText').textContent='Зажми и веди по ковру';changed=true;
  };
  rugImage.onerror=()=>{$('loadError').hidden=false;$('startHint').classList.add('dismissed');};
  $('reloadButton').addEventListener('click',()=>{loadRug();$('startHint').classList.remove('dismissed');});
  drawFloor();drawDirt();updateSoundButton();loadRug();requestAnimationFrame(render);
})();
