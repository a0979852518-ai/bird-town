/* 棕熊的聲音:全部即時合成。低吼 = 很低的鋸齒波加雜訊,音量每秒抖 25 到 35 下(喉嚨的粗糙感),再過兩個共振峰。
   離得越遠越小聲、越悶。 */
(function(){'use strict';
const BEAR=window.BEAR,{hypot,max,min,round,random}=Math;let dist=null;
const curve=()=>{if(dist)return dist;dist=new Float32Array(257);for(let i=0;i<257;i++){const x=i/128-1;dist[i]=Math.tanh(x*3.2)}return dist};
// f0 基頻的起中尾、T 多長、g 音量、F 共振峰、n 雜訊比例、r 每秒抖幾下
const KIND={roar:{f0:[62,118,58],T:1.5,g:.75,F:[430,880,2100],n:.75,r:29},growl:{f0:[52,64,46],T:.75,g:.42,F:[300,640,1500],n:.45,r:24},moan:{f0:[88,104,74],T:.9,g:.28,F:[340,700,1700],n:.25,r:18},yelp:{f0:[150,240,120],T:.42,g:.5,F:[520,1150,2300],n:.4,r:34},die:{f0:[96,70,38],T:1.8,g:.5,F:[380,700,1500],n:.5,r:20}};
function throat(s,k,v,far){
 const c=s.ctx,t=c.currentTime+.01,{f0,T,g,F,n,r}=KIND[k],w=.94+random()*.12,o=c.createOscillator(),o2=c.createOscillator(),b=c.createBufferSource(),ng=c.createGain(),sh=c.createWaveShaper(),am=c.createGain(),lfo=c.createOscillator(),lg=c.createGain(),out=c.createGain(),lp=c.createBiquadFilter();
 for(const[q,m]of[[o,1],[o2,1.503]]){q.type='sawtooth';q.frequency.setValueAtTime(f0[0]*w*m,t);q.frequency.exponentialRampToValueAtTime(f0[1]*w*m,t+T*.35);q.frequency.exponentialRampToValueAtTime(f0[2]*w*m,t+T)}
 b.buffer=s.noise;b.loop=true;ng.gain.value=n;b.connect(ng);const mixr=c.createGain();mixr.gain.value=.5;o.connect(mixr);o2.connect(mixr);ng.connect(mixr);sh.curve=curve();mixr.connect(sh);sh.connect(am);am.gain.value=.62;lfo.type='triangle';lfo.frequency.value=r*w;lg.gain.value=.38;lfo.connect(lg);lg.connect(am.gain);
 F.forEach((f,i)=>{const q=c.createBiquadFilter(),m=c.createGain();q.type='bandpass';q.frequency.setValueAtTime(f*.82,t);q.frequency.linearRampToValueAtTime(f*1.08,t+T*.35);q.frequency.linearRampToValueAtTime(f*.78,t+T);q.Q.value=[1.6,2.4,3][i];m.gain.value=[1,.7,.22][i];am.connect(q);q.connect(m);m.connect(lp)});
 lp.type='lowpass';lp.frequency.value=max(320,4200*(1-far));lp.connect(out);const vol=g*v+.0002;out.gain.setValueAtTime(.0001,t);out.gain.exponentialRampToValueAtTime(vol,t+T*.16);out.gain.setValueAtTime(vol,t+T*.55);out.gain.exponentialRampToValueAtTime(.0001,t+T);out.connect(s.out);for(const q of[o,o2,b,lfo]){q.start(t,q===b?random():undefined);q.stop(t+T+.05)}}
const REACH={roar:95,growl:48,moan:40,yelp:55,die:70,slam:60,thud:40,step:22,huff:34,sniff:12,snap:34,hit:42};
BEAR.sound=function(E,k,p,at){const s=E.sound,e=E.ear?.();if(!s?.ctx||!s.on||s.quiet||!e||!at)return;const l=hypot(at[0]-e[0],at[1]-e[1],at[2]-e[2]),R=REACH[k]||40;if(l>R)return;const far=l/R,v=p*(1-far)**1.8;if(v<.004)return;
 if(KIND[k])return throat(s,k,v,far);
 if(k==='huff'){s.puff(520,.26,.42*v+.0003,.7,.42);s.puff(150,.2,.3*v+.0003,.8,.6)}
 if(k==='sniff')for(let i=0;i<3;i++)setTimeout(()=>s.ctx&&s.on&&!s.quiet&&s.puff(1500,.09,.16*v+.0002,1.1,1.5),i*170);
 if(k==='snap'){s.puff(1900,.05,.4*v+.0003,1.6,.6);s.tone(240,.06,.16*v+.0003,'square',.5)}
 if(k==='step'){s.puff(110,.13,.55*v+.0003,.8,.5);s.puff(700,.05,.07*v+.0002,.6,.5)}
 if(k==='thud'){s.puff(85,.3,.9*v+.0003,.7,.4);s.tone(48,.26,.5*v+.0003,'sine',.5);s.puff(900,.08,.12*v+.0002,.5,.4)}
 if(k==='slam'){s.puff(130,.32,.8*v+.0003,.6,.35);s.tone(60,.24,.5*v+.0003,'sine',.45)}
 if(k==='hit'){s.puff(260,.14,.8*v+.0003,.7,.4);s.puff(1600,.07,.3*v+.0003,.8,.4);s.tone(82,.14,.42*v+.0003,'sine',.5)}};
// 每段動作在第幾秒發出什麼聲音
BEAR.cries={Alert:[[.2,'huff',.4]],Sniff:[[.75,'sniff',.8],[1.5,'sniff',.9],[2.4,'sniff',.7]],RearUp:[[.45,'huff',.5],[1.5,'sniff',.7]],Threat:[[.12,'huff',.8],[.8,'roar',1],[1.95,'huff',.5]],Stomp:[[.18,'huff',.8],[.92,'huff',.9]],BluffCharge:[[.2,'huff',1],[.42,'growl',1],[1.05,'huff',.7]],Swipe_L:[[.4,'growl',.8]],Swipe_R:[[.4,'growl',.8]],Bite:[[.3,'growl',.8],[.58,'snap',1]],RushAttack:[[.36,'growl',.8],[.86,'roar',.9]],Maul:[[.42,'growl',1],[.77,'snap',1],[1.3,'growl',.9],[1.83,'snap',1]],Flinch:[[.04,'huff',.7]]};
})();
