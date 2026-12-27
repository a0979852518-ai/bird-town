// 小鳥變聲:在聲音執行緒上跑,不佔畫面的時間。
// 做法:用 2 倍左右的速度重播聲音(音高和口腔共鳴一起變高,像被壓小),追到最新的聲音時往回跳「剛好幾個聲帶週期」再接上,所以說話速度不變、接縫聽不出來。
// 只有 4.2 kHz 以下變尖;更高的氣音(ㄙ、ㄕ、ㄑ)保持原樣,這樣才聽得懂在說什麼。
class Chirp{
 constructor(sr){
  this.sr=sr;this.k=sr/48000;this.N=16384;this.lo=new Float32Array(this.N);this.hi=new Float32Array(this.N);this.w=0;this.p=-1;this.q=-1;this.f=0;
  this.F=Math.round(.0045*sr);this.J0=Math.round(.0024*sr);this.J1=Math.round(.0165*sr);this.min=Math.round(.0045*sr*2.9)+8;
  this.f0=170;this.rate=1.95;this.env=0;this.slow=0;this.kick=0;this.seed=1;
  this.A=Chirp.lp(4200/sr,.5412);this.B=Chirp.lp(4200/sr,1.3066);this.C=Chirp.lp(4200/sr,.5412,1);this.D=Chirp.lp(4200/sr,1.3066,1);
 }
 static lp(f,q,high){const w=2*Math.PI*f,c=Math.cos(w),a=Math.sin(w)/(2*q),n=1+a,g=high?(1+c)/2:(1-c)/2;return{b0:g/n,b1:(high?-2:2)*g/n,b2:g/n,a1:-2*c/n,a2:(1-a)/n,x1:0,x2:0,y1:0,y2:0}}
 static run(s,x){const y=s.b0*x+s.b1*s.x1+s.b2*s.x2-s.a1*s.y1-s.a2*s.y2;s.x2=s.x1;s.x1=x;s.y2=s.y1;s.y1=Math.abs(y)<1e-20?0:y;return s.y1}
 at(b,p){const i=Math.floor(p),u=p-i,m=this.N-1,a=b[i-1&m],c=b[i&m],d=b[i+1&m],e=b[i+2&m];return c+.5*u*(d-a+u*(2*a-5*c+4*d-e+u*(3*(c-d)+e-a)))}
 // 往回跳多遠接起來最順:先粗找(每 4 點),再細找
 back(p){
  const b=this.lo,m=this.N-1,M=this.min-8,s=Math.floor(p);let e0=1e-9;for(let i=0;i<M;i+=4){const x=b[s+i&m];e0+=x*x}
  const score=(j,h)=>{let c=0,e=1e-9;for(let i=0;i<M;i+=h){const x=b[s+i&m],y=b[s+i-j&m];c+=x*y;e+=y*y}return c/Math.sqrt(e0*(h===4?1:4/h)*e)};
  let best=-2,at=this.J1;const L=this.L||(this.L=new Float32Array(2048));for(let j=this.J0,n=0;j<=this.J1;j+=4,n++){const c=L[n]=score(j,4);const v=c+.04*j/this.J1;if(v>best){best=v;at=j}}
  const c=L[(at-this.J0)/4];if(c<.55||e0/M*4<1e-7){this.voiced=0;this.seed=this.seed*16807%2147483647;return Math.round(this.J1*(.6+.4*this.seed/2147483647))} // 氣音和雜音:每次跳不一樣遠,才不會嗡嗡叫
  let fine=at,top=-2;for(let j=at-4;j<=at+4;j++){const v=score(j,2);if(v>top){top=v;fine=j}}
  let one=fine;for(let n=0,j=this.J0;j<at;j+=4,n++)if(n&&L[n]>c*.93&&L[n]>=L[n-1]&&L[n]>=L[n+1]){one=j;break} // 最短的週期就是說話的音高
  this.voiced=1;const f=this.sr/one;if(f>70&&f<420)this.f0*=Math.pow(f/this.f0,.03);return fine
 }
 // 聲音低的人拉高多一點,聲音高的人少一點,聽起來才都像小鳥
 get base(){return Math.min(2.3,Math.max(1.75,1.95*Math.pow(170/this.f0,.35)))}
 process(x,y,mul=1){
  const m=this.N-1,F=this.F,n=y.length;let pw=0;
  for(let i=0;i<n;i++){const v=x?x[i]:0;this.lo[this.w+i&m]=Chirp.run(this.B,Chirp.run(this.A,v));this.hi[this.w+i&m]=Chirp.run(this.D,Chirp.run(this.C,v));pw+=v*v}
  this.w+=n;const e=Math.sqrt(pw/n);this.env+=(e-this.env)*(e>this.env?.5:.06);this.slow+=(e-this.slow)*(e>this.slow?.035:.02);
  if(this.env>.012&&this.env>this.slow*1.9&&this.kick<.04)this.kick=.24; // 每個字開頭音高往下滑一下,像鳥叫的「啾」
  const r=(this.rate+=(this.base-this.rate)*.02)*mul*(1+this.kick);this.kick*=Math.exp(-n/(this.sr*.035));
  if(this.p<0)this.p=this.w-n-this.min-this.J1/2;const late=Math.round(this.min+this.J1*.45);
  for(let i=0;i<n;i++){
   const w=this.w-n+i;
   if(this.f<=0&&w-this.p<this.min){this.q=this.p;this.p-=this.back(this.p);this.f=F}
   let s=this.at(this.lo,this.p);this.p+=r;
   if(this.f>0){const u=.5-.5*Math.cos(Math.PI*this.f/F);s+=(this.at(this.lo,this.q)-s)*u;this.q+=r;this.f--}
   y[i]=s+.6*this.hi[w-late&m]}
  if(this.w>1e9){const o=Math.floor((this.w-this.N*2)/this.N)*this.N;this.w-=o;this.p-=o;this.q-=o}
 }
}
if(typeof registerProcessor==='function')registerProcessor('chirp',class extends AudioWorkletProcessor{
 static get parameterDescriptors(){return[{name:'speed',defaultValue:1,minValue:.5,maxValue:2,automationRate:'k-rate'}]}
 constructor(){super();this.c=new Chirp(sampleRate);this.on=true;this.idle=0;this.port.onmessage=()=>{this.on=false}}
 process(i,o,p){const x=i[0][0];this.idle=x?0:this.idle+1;if(this.idle<150)this.c.process(x,o[0][0],p.speed[0]);return this.on}
});
if(typeof module==='object')module.exports=Chirp;
