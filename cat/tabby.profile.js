/* 橘虎斑的設定。換別種貓或別種四足動物:換一份 GLB,照這個格式寫一份設定就好,其他程式不用改。
   長度單位是「模型單位」,時間是秒,角度是弧度。 */
(function(){'use strict';
const leg=(a,b,c,paw,front)=>['L','R'].map(s=>({a:a+'.'+s,b:b+'.'+s,c:c+'.'+s,paw:paw+'.'+s,front}));
window.PET.breeds=window.PET.breeds||{};
window.PET.breeds.tabby={
 name:'橘虎斑',model:'cat/tabby.glb.js',scale:.6,height:.68,back:.494,hump:.13,
 root:'Root',pelvis:'Pelvis',spine:['Spine','Chest'],neck:'Neck',head:'Head',ears:['Ear.L','Ear.R'],eyes:['Eye.L','Eye.R'],blink:'Idle',
 legs:[...leg('Arm','Forearm','FrontPaw','FrontPaw',true),...leg('Thigh','Shin','Hock','BackPaw',false)],
 tail:Array.from({length:16},(_,i)=>'Tail.'+String(i+1).padStart(2,'0')),
 tailOptions:{sway:'TailSway',flick:'TailFlick',firm:22,soft:9,gain:1.7,limit:.1,counter:.2,floor:.022},
 turnArm:.17, // 原地轉彎時,腳要走的半徑
 foot:{reach:.12,slack:.028,time:.22,lift:.035,uneven:.36}, // 腳最多可以被固定偏多遠、偏多少要補一步、一步多久、抬多高、能適應的高低差
 gaze:{yaw:1.2,up:.75,down:.8,give:2.3},
 /* 狀態機。kind:loop 循環、once 單次、gait 依速度混合;group 是姿勢(站 stand/伏低 low/坐 sit),to 是播完變成哪種姿勢 */
 states:{
  Move:{kind:'gait',group:'stand',idle:'Idle',start:.15,gaits:[{clip:'Walk',stride:.5,phase:0,duty:.72,until:.62,from:0},{clip:'Trot',stride:.65,phase:.15,duty:.6,until:1.3,from:.88},{clip:'Run',stride:1.03,phase:.91,duty:.47,from:1.78}]},
  Sneak:{kind:'gait',group:'low',idle:'CrouchIdle',start:.12,gaits:[{clip:'Stalk',stride:.46,phase:0,duty:.79,from:0}]},
  LookAround:{kind:'loop',group:'stand',clip:'LookAround',look:.15},
  Alert:{kind:'loop',group:'stand',clip:'Alert'},
  Sniff:{kind:'loop',group:'stand',clip:'Sniff',look:0},
  Stretch:{kind:'once',group:'stand',clip:'Stretch',next:'Move',look:0},
  PawTap:{kind:'once',group:'stand',clip:'PawTap',next:'Move',look:.4},
  Jump:{kind:'once',group:'stand',clip:'Jump',next:'Move',air:[.45,1.14],look:.5},
  Pounce:{kind:'once',group:'stand',also:['low'],clip:'Pounce',next:'Move',air:[.465,1.14],lowStart:.3,look:.5},
  Crouch:{kind:'once',group:'stand',to:'low',clip:'Crouch',next:'Sneak'},
  Rise:{kind:'once',group:'low',to:'stand',clip:'Rise',next:'Move'},
  SitDown:{kind:'once',group:'stand',to:'sit',clip:'SitDown',next:'Sit',look:.7},
  Sit:{kind:'loop',group:'sit',clip:'SitIdle'},
  StandUp:{kind:'once',group:'sit',to:'stand',clip:'StandUp',next:'Move',look:.7},
  // 玩家操作用。manual:播到哪一格由物理決定,而且拿掉動作本身的垂直位移;Climb:步態貼在牆上,腳掌張開一點、前腳往前伸
  Leap:{kind:'manual',group:'stand',clip:'Jump',look:.6},
  Dive:{kind:'manual',group:'stand',clip:'Pounce',look:.6},
  Climb:{kind:'gait',group:'wall',idle:'CrouchIdle',start:.2,look:.6,spread:1.32,stretch:.035,gaits:[{clip:'Stalk',stride:.46,phase:0,duty:.79,until:.7,from:0},{clip:'Trot',stride:.65,phase:.15,duty:.6,from:1.3}]}},
 bridge:{'stand>low':'Crouch','low>stand':'Rise','stand>sit':'SitDown','sit>stand':'StandUp'},
 // CrossFade 秒數:「從>到」優先,再來「>到」,再來「從>」,其他 0.3
 fades:{'>Leap':.09,'>Dive':.1,'Leap>Move':.2,'Dive>Move':.2,'Leap>Climb':.12,'Dive>Climb':.12,'>Climb':.2,'Climb>':.2,'>Jump':.12,'Move>Pounce':.15,'Sneak>Pounce':.14,'>PawTap':.18,'>Stretch':.25,'>Crouch':.16,'Crouch>Sneak':.16,'>Rise':.18,'Rise>Move':.18,'>SitDown':.2,'SitDown>Sit':.25,'Sit>StandUp':.25,'StandUp>Move':.2,'Jump>Move':.16,'Pounce>Move':.16,'PawTap>Move':.18,'Stretch>Move':.25,'>Sniff':.35,'Sniff>':.35,'>LookAround':.3,'LookAround>':.35,'>Alert':.2},
 // 每種狀態的尾巴:sway 疊多少慢擺、rate 擺動快慢、flick 每秒想甩幾次尾尖、tip 只動尾尖(保留原姿勢的尾巴形狀)、tension 緊繃程度
 tails:{
  default:{sway:.8,rate:.85,flick:.12,tip:false,tension:1},
  LookAround:{sway:.55,rate:.95,flick:.16},Alert:{sway:.12,rate:1.3,flick:.3,tip:true,tension:1.5},Sniff:{sway:.6,rate:.8,flick:.1},
  Sneak:{sway:0,flick:.42,tip:true,tension:1.25},Crouch:{sway:0,flick:.1,tip:true,tension:1.25},Rise:{sway:0,flick:.05,tip:true},
  Sit:{sway:0,flick:.2,tip:true,tension:1.1},SitDown:{sway:0,flick:0,tip:true},StandUp:{sway:0,flick:0,tip:true},
  Leap:{sway:0,flick:0,tip:true,tension:.85},Dive:{sway:0,flick:0,tip:true,tension:.85},Climb:{sway:0,flick:.25,tip:true,tension:.9},
  Stretch:{sway:0,flick:0,tip:true},Jump:{sway:0,flick:0,tip:true,tension:.9},Pounce:{sway:0,flick:0,tip:true,tension:.9},PawTap:{sway:.4,rate:1.1,flick:.25}}
};
})();
