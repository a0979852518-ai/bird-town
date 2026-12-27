// 語音:把朋友的聲音變成小鳥聲,從他那隻鳥的位置傳出來。變聲本身在 voice-worklet.js(聲音執行緒),這裡只管位置和音量。
window.BirdVoice=function(X){'use strict';
 const {sound,cam,bird,town,clamp,damp,envelope,state}=X,lines=new Map,q=new THREE.Quaternion,v3=new THREE.Vector3;
 let kit=null,loading=null,seed=0;
 // 共用的部分:總音量、防爆音、街道的回聲
 function boot(){
  if(kit||loading)return loading;const c=sound.start(true);if(!c||!c.audioWorklet)return null;
  return loading=c.audioWorklet.addModule('bird/voice-worklet.js').then(()=>{
   const bus=c.createGain(),stop=c.createDynamicsCompressor(),room=c.createConvolver(),n=Math.round(c.sampleRate*.8),b=c.createBuffer(2,n,c.sampleRate);
   for(let k=0;k<2;k++){const d=b.getChannelData(k);let y=0;for(let i=0;i<n;i++){const t=i/n;y+=((Math.random()*2-1)*Math.exp(-6.5*t)*Math.min(1,i/(c.sampleRate*.012))-y)*(.55-.4*t);d[i]=y}}
   room.buffer=b;bus.gain.value=1.5;stop.threshold.value=-5;stop.knee.value=4;stop.ratio.value=16;stop.attack.value=.002;stop.release.value=.12;room.connect(bus);bus.connect(stop);stop.connect(c.destination);kit={c,bus,room}
  }).catch(e=>{console.error('語音',e);loading=null})
 }
 // 一個人的聲音:變聲 → 拉平大小聲 → (悶) → (遠近) → 左右前後
 function chain(src){
  const {c}=kit,bi=(type,f,g=0,Q=.7)=>{const b=c.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=Q;b.gain.value=g;return b};
  const w=new AudioWorkletNode(c,'chirp',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'}),hp=bi('highpass',320),hi=bi('peaking',3300,4.5,.8),co=c.createDynamicsCompressor(),an=c.createAnalyser();
  co.threshold.value=-30;co.knee.value=14;co.ratio.value=5;co.attack.value=.004;co.release.value=.14;an.fftSize=1024;an.smoothingTimeConstant=0;src.connect(w);w.connect(an);w.connect(hp);hp.connect(hi);hi.connect(co);
  return{w,co,an,buf:new Float32Array(1024),kill(){try{src.disconnect();w.port.postMessage(0);w.disconnect();hp.disconnect();hi.disconnect();co.disconnect()}catch{}}}
 }
 class Line{
  constructor(stream){this.stream=stream;this.level=0;this.mouth=0;this.talk=0;this.block=0;this.wall=0;this.scan=(seed+=.07)%.2}
  open(){
   const {c,bus,room}=kit;this.el=new Audio();this.el.muted=true;this.el.srcObject=this.stream;this.el.play().catch(()=>{}); // Chrome 要有播放元件接著,遠端的聲音才會流進來
   this.src=c.createMediaStreamSource(this.stream);const n=this.n=chain(this.src),lo=this.lo=c.createBiquadFilter(),g=this.g=c.createGain(),p=this.p=c.createPanner(),wet=this.wet=c.createGain();
   lo.type='lowpass';lo.frequency.value=16000;lo.Q.value=.5;g.gain.value=0;wet.gain.value=0;p.panningModel='HRTF';p.distanceModel='linear';p.rolloffFactor=0;n.co.connect(lo);lo.connect(g);g.connect(p);p.connect(bus);lo.connect(wet);wet.connect(room)
  }
  close(){this.n?.kill();for(const x of[this.lo,this.g,this.p,this.wet])x?.disconnect();if(this.el){this.el.srcObject=null;this.el=null}this.n=null}
  hear(dt){const n=this.n;n.an.getFloatTimeDomainData(n.buf);let s=0;for(const v of n.buf)s+=v*v;this.level=Math.sqrt(s/n.buf.length);const t=envelope(n.buf);this.mouth=damp(this.mouth,t,t>this.mouth?35:15,dt);if(this.mouth<.002)this.mouth=0;this.talk=this.level>.014?.35:Math.max(0,this.talk-dt)}
  // 以自己的鳥為耳朵的位置、以鏡頭的方向為面向
  put(m,dt){
   const {c}=kit,t=c.currentTime,S=state(),o=m.p,e=bird.middle,u=m.seen?o.middle:e,d3=[u[0]-e[0],u[1]-e[1],u[2]-e[2]],d=this.d=Math.hypot(...d3),n=d>1e-3?d3.map(v=>v/d):[0,0,0];
   v3.set(...d3).applyQuaternion(q.copy(cam.quaternion).conjugate());if(d<.3)v3.z-=.3-d;v3.normalize();const P=this.p;if(P.positionX){P.positionX.value=v3.x;P.positionY.value=v3.y;P.positionZ.value=v3.z}else P.setPosition(v3.x,v3.y,v3.z);
   if((this.scan-=dt)<0){this.scan=.2;this.wall=m.seen&&d>1&&d<220&&town.ray(e,n,d-.25,false)?1:0}this.block=damp(this.block,this.wall,7,dt);
   const near=4/(4+.42*Math.max(0,d-4)),g=m.seen?near*(1-.5*this.block):.5;this.vol=g;
   this.g.gain.setTargetAtTime(g,t,.04);this.wet.gain.setTargetAtTime(.5*clamp(d/45)*Math.sqrt(near)*(.6+.4*this.block),t,.08);this.lo.frequency.setTargetAtTime(Math.max(1300,Math.max(3000,16000*Math.exp(-d/110))*(1-.9*this.block)),t,.06);
   const k=(a,on)=>on?clamp(a[0]*n[0]+a[1]*n[1]+a[2]*n[2],-80,80):0;this.n.w.parameters.get('speed').setTargetAtTime(clamp((343+k(bird.v,S.running))/(343+k(o.v,!o.idle)),.75,1.33),t,.03) // 都卜勒:靠近時更尖,遠離時變低
  }
 }
 const api={boot,lines,
  attach(id,stream){api.detach(id);lines.set(id,new Line(stream))},detach(id){const l=lines.get(id);if(l){lines.delete(id);l.close()}},
  update(dt,mates){
   let loud=0;if(lines.size&&!kit&&sound.ctx)boot();
   if(kit)for(const[id,l]of lines){const m=mates.get(id);if(!m)continue;try{if(!l.n)l.open();l.hear(dt);l.put(m,dt);if(l.talk>0)loud=Math.max(loud,l.vol)}catch(e){console.error('語音',e);api.detach(id)}}
   sound.duck(loud)},
  // 試聽:說三秒,再放一次給自己聽
  async test(stream,say){
   if(api.busy)return;api.busy=true;let x,gate,wait;try{await boot();if(!kit)throw Error('這個瀏覽器不能變聲');const{c,bus}=kit;await c.resume();x=c.createMediaStreamSource(stream);gate=c.createGain();wait=c.createDelay(4);wait.delayTime.value=3.2;x.connect(gate);gate.connect(wait);const n=chain(wait);n.co.connect(bus);
    const sleep=t=>new Promise(r=>setTimeout(r,t));for(let i=3;i;i--){say(`請說話… ${i}`);await sleep(1000)}gate.gain.value=0;say('這就是朋友聽到的聲音');await sleep(3600);n.kill();say('')}catch(e){console.error(e);say('試聽失敗：'+e.message)}
   try{x?.disconnect();gate?.disconnect();wait?.disconnect()}catch{}api.busy=false},
  get kit(){return kit}};
 return api
};
