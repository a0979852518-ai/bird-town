/* 橘虎斑的設定。換別種貓或別種四足動物:換一份 GLB,照這個格式寫一份設定就好,其他程式不用改。
   長度單位是「模型單位」,時間是秒,角度是弧度。 */
(function(){'use strict';
const leg=(a,b,c,paw,front)=>['L','R'].map(s=>({a:a+'.'+s,b:b+'.'+s,c:c+'.'+s,paw:paw+'.'+s,front}));
// 奔跑和衝刺(Tabby_Run_v2):一段動作有 4 步,每步略有不同。原速每秒 3.72 和 5.58 單位,一步 1.55 和 1.86 單位;from 是完全換成奔跑的速度
const RUN=from=>({clip:'Run',steps:4,stride:1.55,phase:.65,duty:.23,until:4.4,from,long:1.08,hop:1.25,short:.7}),SPRINT={clip:'Sprint',steps:4,stride:1.86,phase:.64,duty:.21,from:5.6,long:1.12,hop:2.6,cad:4.3};
window.PET.breeds=window.PET.breeds||{};
window.PET.breeds.tabby={
 name:'橘虎斑',model:'cat/tabby.glb.js',extra:['cat/tabby-climb.glb.js','cat/tabby-run.glb.js','cat/tabby-hunt.glb.js'],scale:.6,height:.68,back:.494,hump:.13,
 view:{eye:[0,.07,.1],snout:[9,0]}, // 第一人稱:眼睛在頭骨的哪裡;頭要留下哪一段口鼻(往前超過、低於多少;貓的臉很短,留著會擋住畫面,所以不留)
 root:'Root',pelvis:'Pelvis',spine:['Spine','Chest'],neck:'Neck',head:'Head',ears:['Ear.L','Ear.R'],eyes:['Eye.L','Eye.R'],blink:'Idle',
 legs:[...leg('Arm','Forearm','FrontPaw','FrontPaw',true),...leg('Thigh','Shin','Hock','BackPaw',false)],
 tail:Array.from({length:16},(_,i)=>'Tail.'+String(i+1).padStart(2,'0')),
 tailOptions:{sway:'TailSway',flick:'TailFlick',firm:22,soft:9,gain:1.7,limit:.1,counter:.2,floor:.022},
 turnArm:.17, // 原地轉彎時,腳要走的半徑
 foot:{reach:.12,slack:.028,time:.22,lift:.035,uneven:.36}, // 腳最多可以被固定偏多遠、偏多少要補一步、一步多久、抬多高、能適應的高低差
 gaze:{yaw:1.2,up:.75,down:.8,give:2.3},
 /* 狀態機。kind:loop 循環、once 單次、gait 依速度混合;group 是姿勢(站 stand/伏低 low/坐 sit),to 是播完變成哪種姿勢 */
 states:{
  Move:{kind:'gait',group:'stand',idle:'Idle',start:.15,gaits:[{clip:'Walk',stride:.5,phase:0,duty:.72,until:.62,from:0},{clip:'Trot',stride:.65,phase:.15,duty:.6,until:1.8,from:.88,long:1.12,hop:1.25},RUN(2.2),SPRINT],
   // 玩家操作(d.wide):W 是散步、Shift 經過小跑變成奔跑,再快就是衝刺。long 步子最多放大幾倍、hop 踩地時間最多縮短幾倍、cad 每秒最多跑幾步(再快就靠騰空的距離)、short 步子最小縮到幾倍
   wide:[{clip:'Walk',stride:.5,phase:0,duty:.72,until:1.2,from:0,long:1.2,hop:1.15},{clip:'Trot',stride:.65,phase:.15,duty:.6,until:2.7,from:1.7,long:1.12,hop:1.25},RUN(3.6),SPRINT]},
  Sneak:{kind:'gait',group:'low',idle:'CrouchIdle',start:.12,gaits:[{clip:'Stalk',stride:.46,phase:0,duty:.79,from:0}]},
  // fresh:每次都從第一格播起(這些動作頭尾都是站姿)
  LookAround:{kind:'loop',group:'stand',clip:'LookAround',fresh:true,look:.15},
  Alert:{kind:'loop',group:'stand',clip:'Alert',fresh:true},
  Sniff:{kind:'loop',group:'stand',clip:'Sniff',fresh:true,look:0},
  Stretch:{kind:'once',group:'stand',clip:'Stretch',next:'Move',look:0},
  PawTap:{kind:'once',group:'stand',clip:'PawTap',next:'Move',look:.4},
  Jump:{kind:'once',group:'stand',clip:'Jump',next:'Move',air:[.45,1.14],look:.5},
  Pounce:{kind:'once',group:'stand',also:['low'],clip:'Pounce',next:'Move',air:[.465,1.14],lowStart:.3,look:.5},
  Crouch:{kind:'once',group:'stand',to:'low',clip:'Crouch',next:'Sneak'},
  Rise:{kind:'once',group:'low',to:'stand',clip:'Rise',next:'Move'},
  SitDown:{kind:'once',group:'stand',to:'sit',clip:'SitDown',next:'Sit',look:.7},
  Sit:{kind:'loop',group:'sit',clip:'SitIdle'},
  StandUp:{kind:'once',group:'sit',to:'stand',clip:'StandUp',next:'Move',look:.7},
  // 玩家操作用。manual:播到哪一格由物理決定,而且拿掉動作本身的垂直位移
  Leap:{kind:'manual',group:'stand',clip:'Jump',look:.6},
  Dive:{kind:'manual',group:'stand',clip:'Pounce',look:.6},
  // 爬牆:ClimbWall_Loop,原速每輪 1.6 秒前進 0.30 單位(每秒 0.1875)。hold 停下時抓著牆;ends 步子放大時往身體這邊放大(往外已經伸直了)
  Climb:{kind:'gait',group:'wall',hold:true,look:.35,slack:.17,uneven:.5,gaits:[{clip:'ClimbWall_Loop',stride:.3,phase:0,duty:.73,from:0,long:1.35,hop:1.15,ends:true}]},
  // 抓鳥(自己做的動作,tools/hunt_clips.js):扭屁股、按住咬住叼起來、趴著吃、洗臉。連線用順序當編號,新的狀態一律加在最後面
  Wiggle:{kind:'loop',group:'low',clip:'Wiggle',look:.5},
  Catch:{kind:'once',group:'stand',also:['low'],clip:'Catch',next:'Move',look:0},
  Feast:{kind:'loop',group:'low',clip:'Feast',fresh:true,look:0},
  Groom:{kind:'loop',group:'sit',clip:'Groom',fresh:true,look:0}},
 // 獵物:嘴巴在頭骨上的位置;抓住時按在地上的位置;第幾秒咬住;吃的時候哪幾段在扯
 prey:{mouth:[0,-.045,.15],ground:[0,.03,.41],bite:.33,tug:[[.52,1],[2.7,3.2]],gulp:4.4},
 bridge:{'stand>low':'Crouch','low>stand':'Rise','stand>sit':'SitDown','sit>stand':'StandUp'},
 // CrossFade 秒數:「從>到」優先,再來「>到」,再來「從>」,其他 0.3
 fades:{'Move>Sneak':.4,'Sneak>Move':.35,'Leap>Climb':.12,'Climb>Leap':.08,'>LookAround':.4,'>Leap':.09,'>Dive':.1,'Leap>Move':.2,'Dive>Move':.2,'Dive>Climb':.12,'>Climb':.2,'Climb>':.2,'>Jump':.12,'Move>Pounce':.15,'Sneak>Pounce':.14,'>PawTap':.18,'>Stretch':.25,'>Crouch':.16,'Crouch>Sneak':.16,'>Rise':.18,'Rise>Move':.18,'>SitDown':.2,'SitDown>Sit':.25,'Sit>StandUp':.25,'StandUp>Move':.2,'Jump>Move':.16,'Pounce>Move':.16,'PawTap>Move':.18,'Stretch>Move':.25,'>Sniff':.35,'Sniff>':.35,'LookAround>':.35,'>Alert':.2,'>Catch':.1,'Catch>':.2,'Sneak>Wiggle':.25,'Wiggle>Pounce':.12,'>Feast':.35,'Feast>':.35,'>Groom':.4,'Groom>':.35},
 // 每種狀態的尾巴:sway 疊多少慢擺、rate 擺動快慢、flick 每秒想甩幾次尾尖、tip 只動尾尖(保留原姿勢的尾巴形狀)、tension 緊繃程度
 tails:{
  default:{sway:.8,rate:.85,flick:.12,tip:false,tension:1},
  LookAround:{sway:.55,rate:.95,flick:.16},Alert:{sway:.12,rate:1.3,flick:.3,tip:true,tension:1.5},Sniff:{sway:.6,rate:.8,flick:.1},
  Sneak:{sway:0,flick:.42,tip:true,tension:1.25},Crouch:{sway:0,flick:.1,tip:true,tension:1.25},Rise:{sway:0,flick:.05,tip:true},
  Sit:{sway:0,flick:.2,tip:true,tension:1.1},SitDown:{sway:0,flick:0,tip:true},StandUp:{sway:0,flick:0,tip:true},
  Leap:{sway:0,flick:0,tip:true,tension:.85},Dive:{sway:0,flick:0,tip:true,tension:.85},Climb:{sway:0,flick:.25,tip:true,tension:.9},
  Stretch:{sway:0,flick:0,tip:true},Jump:{sway:0,flick:0,tip:true,tension:.9},Pounce:{sway:0,flick:0,tip:true,tension:.9},PawTap:{sway:.4,rate:1.1,flick:.25},
  Wiggle:{sway:0,flick:.9,tip:true,tension:1.4},Catch:{sway:0,flick:.5,tip:true,tension:1.3},Feast:{sway:.3,rate:.7,flick:.3},Groom:{sway:0,flick:.25,tip:true}}
};
})();
