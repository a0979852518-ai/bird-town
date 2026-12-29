/* 棕熊的設定。換另一種熊或大型動物:換一份 GLB 和事件檔,照這個格式寫一份就好。
   長度公尺、時間秒、角度弧度、質量公斤。模型朝 +z,+x 是熊自己的左邊。
   移動速度、步伐、攻擊判定時間都從 bear/events.js(Bear_Events.json)讀,這裡不重複寫。 */
(function(){'use strict';
const BEAR=window.BEAR=window.BEAR||{},front=s=>({id:'F'+s,front:true,pre:'Scapula.'+s,a:'Arm.'+s,b:'Forearm.'+s,c:'FrontPaw.'+s,toe:'FrontToes.'+s}),hind=s=>({id:'H'+s,front:false,a:'Thigh.'+s,b:'Shin.'+s,c:'Hock.'+s,d:'BackPaw.'+s,toe:'BackToes.'+s});
BEAR.breeds={brown:{
 name:'棕熊',model:'bear/brown.glb.js',scale:1,mass:210,height:1.2,
 root:'Root',pelvis:'Pelvis',spine:['Lumbar','Spine','Chest'],neck:'Neck',head:'Head',jaw:'Jaw',tail:'Tail',eyes:['Eye.L','Eye.R'],blink:'Idle',
 legs:[front('L'),front('R'),hind('L'),hind('R')],idle:'Idle',
 /* 步態由慢到快。前兩種是左右交替的四拍,後兩種是跑步的不對稱步態。
    shift:走變跑時,跑的節拍相對於走的節拍要錯開多少,四隻腳要改的時間才最少;late:哪一隻腳算到下一步 */
 gaits:[{clip:'Walk'},{clip:'FastWalk'},{clip:'Run',shift:-.15,late:'HR'},{clip:'Charge',shift:-.15,late:'HR'}],
 swap:[2.95,2.7], // 快過 2.95 改成跑,慢過 2.7 才改回走
 foot:{reach:[.34,.4],slack:.07,time:.46,lift:.075,uneven:.5}, // 腳最多可以被固定偏多遠[前腳,後腳]、站著時偏多少要補一步、一步多久、抬多高、能適應的高低差
 gaze:{yaw:1.15,up:.62,down:.7},
 /* 動作。fin/fout:混合進出幾秒;exit:過了這一秒才能接別的動作(收力做完);jaw:嘴巴由動作決定,不聽麥克風;
    turn:[到第幾秒為止還能修正方向, 每秒最多轉多少, 總共最多轉多少];phase:預備、發力、接觸、收力結束的時間;cost:體力;mass:打在別人身上的有效質量 */
 acts:{
  Turn_L:{fin:.16,fout:.22,exit:1.25,half:.7},Turn_R:{fin:.16,fout:.22,exit:1.25,half:.7},
  Alert:{fin:.3,fout:.4,exit:.7,look:.8},Sniff:{fin:.35,fout:.4,exit:.9,look:.15},
  RearUp:{fin:.2,fout:.35,exit:4.2,hold:[1.4,2.65],look:.8,rise:[.4,1.15],drop:[3.05,3.85]},
  Threat:{fin:.18,fout:.35,exit:2.05,jaw:true,look:.6},Stomp:{fin:.15,fout:.3,exit:1.2,jaw:true,look:.4,cost:.04},
  BluffCharge:{fin:.13,fout:.3,exit:1.3,jaw:true,look:.4,turn:[.3,1.2,.35],cost:.08},
  Swipe_L:{fin:.12,fout:.3,exit:.98,jaw:true,look:.35,turn:[.42,1.5,.5],phase:[.3,.55,.705,.98],cost:.055,mass:27},
  Swipe_R:{fin:.12,fout:.3,exit:.98,jaw:true,look:.35,turn:[.42,1.5,.5],phase:[.3,.55,.705,.98],cost:.055,mass:27},
  Bite:{fin:.12,fout:.3,exit:1.2,jaw:true,look:.2,turn:[.4,1.3,.4],phase:[.28,.54,.615,1.2],cost:.06,mass:40},
  RushAttack:{fin:.14,fout:.32,exit:1.75,jaw:true,look:.2,turn:[.8,.8,.35],phase:[.3,1.0333,1.148,1.75],cost:.2,mass:210},
  Maul:{fin:.16,fout:.35,exit:2.45,jaw:true,look:0,turn:[.45,1.1,.4],phase:[.45,.69,1.9,2.45],cost:.12,mass:60},
  Flinch:{fin:.06,fout:.25,exit:.55,jaw:true,look:.2}},
 /* 移動。accel:起步的加速度,越快越弱;brake:放開鍵慢慢停/用力煞車;grip:轉彎時地面撐得住的側向加速度,決定最小轉彎半徑 */
 move:{accel:3.3,top:7.7,ease:3.6,brake:5.4,grip:4.2,spin:1.35,turn_acc:[5,2.6],near:.75,step:.46,edge:.6,tip:.68},
 /* 體力:0~1。charge 超過跑步速度時每秒用掉多少,run 跑步,rest 站著、walk 走路時恢復 */
 wind:{charge:.105,run:.018,walk:.04,rest:.085,tired:.12,back:.4},
 play:{hp:260,heal:3.2,safe:7.4,deadly:17.5}, // 血量、休息時每秒恢復、落地速度多少以下沒事、多少會死
 /* 身體的碰撞球:[哪根骨頭, 往前多少, 高度, 半徑] */
 hull:[['Chest',.1,.78,.43],['Pelvis',0,.78,.42],['Head',.2,1.02,.24]],box:[.92,1.95,.02,1.28,-.02],
 /* 攻擊判定的形狀。位置相對於骨頭:掌是爪根到爪尖,嘴是上下牙中間 */
 hit:{'FrontToes.L':[[0,0,.02,.13],[0,-.02,.14,.11]],'FrontToes.R':[[0,0,.02,.13],[0,-.02,.14,.11]],Jaw:[[0,-.02,.1,.12],[0,0,.2,.11]]},
 view:{eye:[0,.17,.19],snout:[9,0]}, // 第一人稱:眼睛在頭骨的哪裡;頭要留下哪一段口鼻(往前超過、低於多少;從裡面看會擋住畫面,所以不留)
}};
})();
