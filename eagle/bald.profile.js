/* 白頭海鵰的設定。每一種大型鳥一份,互不影響。要加新的鳥:換模型,照這個格式寫一份。單位:公尺、公斤、秒、弧度 */
(function(root){'use strict';
const API=typeof module!=='undefined'&&module.exports?{}:(root.RAPTOR=root.RAPTOR||{});API.breeds=API.breeds||{};
API.breeds.bald={name:'白頭海鵰',
 flight:{
  mass:4.5,span:2.05,area:.6,      // 體重、翼展、翼面積
  area_min:.3,span_min:.32,         // 完全收翅時,剩下的面積和翼展比例
  shoulder:.13,wing_z:.012,sweep:.1,dihedral:.045,flex:.05, // 肩膀位置、翅膀升力中心、收翅時往後移多少、上反角、升力把翅膀往上彎多少
  cl_slope:4.7,camber:.055,setting:.03,cl_max:1.52,cl_flat:1.05, // 升力係數
  cd_wing:.017,cd_flat:1.75,oswald:.95,   // 阻力係數
  body_drag:.0065,leg_drag:.016,side_area:.05,dive_drag:.0312,v_dive:36.8, // 身體、腳的阻力面積;俯衝極速附近阻力會大增
  tail_area:.1,tail_arm:.47,shift:.05,   // 尾羽面積、力臂;翅膀前後移動能幫多少
  pitch_i:.16,yaw_i:.3,roll_i:.2,        // 轉動慣量:越大越笨重
  pitch_kp:80,pitch_ki:40,pitch_kd:14,roll_kp:1.5,roll_kd:.55,yaw_hold:.14,yaw_damp:.5,
  inc_max:.13,bank_max:.88,bank_hand:.95,bank_rate:1.9,turn_gain:1.15,turn_rate:1.25, // 左右翼迎角最多差多少、滑鼠最多側傾、單邊收翼最多側傾
  path_gain:2,load_max:4.6,aoa_max:.212,aoa_brake:.2,        // 最多承受幾倍體重、平常最大迎角、煞車時多抬多少
  wing_speed:7,tuck_one:.5,raise:.42,raise_inc:.1,  // 翅膀動作快慢、單邊收翼收多少、抬翼角度和迎角
  stall_in:.1,stall_out:.32,stall_drop:1,stall_roll:1,stall_damp:.35,righting:.07,roll_tuck:.45,   // 失速形成快、恢復慢
  cruise:19.4,top:41.7,              // 一般飛行 70 公里、衝刺最高 150 公里(這裡是公尺/秒)
  fast_power:680,sprint_power:2100,fast_fold:.18,sprint_fold:.42, // 巡航和衝刺時拍翼的功率、飛快時翅膀收多少
  flap_power:215,flap_force:1.05,flap_up:.6,flap_up_fast:.12, // 拍翼功率(瓦)、力道上限(幾倍體重)、慢和快的時候往上的角度
  energy:{sprint:.1,climb:.085,launch:.07,flap:.052,turn:.02,fly:.006,glide:.018}}, // 每秒用掉多少體力(滿的是 1);glide 是滑翔時恢復
 /* ---- 遊戲裡的操作 ---- */
 play:{
  hp:100,heal:6,safe:4.6,deadly:14.5,             // 血量、站著休息每秒恢復多少、撞擊速度(公尺/秒)多少以下沒事、多少會死
  walk:.78,run:2.3,accel:1.7,brake:2.9,turn:2.5,turn_run:1.5,turn_acc:8, // 地面:走、快走、加速、減速、轉身速度、轉身要多久才轉得起來
  hop:2.35,hop_wait:1.5,hop_cost:.12,              // 原地跳:起跳速度、下一次要等多久、用掉多少體力
  off_speed:4.6,off_up:1.45,gain:[1.4,1.15],push:3.1,runway:3.4,edge:2.2, // 離地需要的空速、離地時往上的速度、高處蹬出去的速度、助跑要有多長的空地、多高算高處
  rate:.92,rest:.8,cruise:19.4,burst_min:.08,      // 強力拍翼動畫播多快、兩次之間至少滑翔多久、按住 W 想維持的速度、體力低於多少就拍不動
  trim:[.2,15.5,23],                               // 沒有拍翼時身體自然往下滑多少,讓速度停在 70 公里左右
  slow:4.2,flare:5.8,flare_perch:7.2,touch:[1.7,3.8],       // 進場時的煞車、降落減速度(平地、樹枝電線)、著地時剩多少前進速度
  body:.2,reach:.92,ceiling:165,margin:130},       // 身體半徑、翅膀碰撞的長度、飛多高和飛出鎮外多遠會自己轉回來
 /* ---- 骨架和動畫 ---- */
 model:'eagle/bald.glb.js',scale:1,center:[0,.478,.098], // 重心:在 Body 那根骨頭
 view:{eye:[0,.105,.1],snout:[9,0],turn:[.85,1.15]}, // 第一人稱:眼睛在頭骨的哪裡;視線離身體正前方多遠開始淡掉;頭要留下哪一段喙(往前超過、低於多少;從裡面看會變成碎片,所以不留)
 root:'Root',body:'Body',neck:'Neck',head:'Head',eyes:['Eye.L','Eye.R'],tail:'Tail',fan:[1,2,3,4,5,6,7].map(i=>'Rectrix.0'+i),
 wing:['Shoulder','Humerus','Elbow','Wrist','Hand','Primaries','Fingertips'],leg:['Leg','Tarsus','Foot'],toes:['Foot','Talons','Hallux'],
 beats:[['PowerBurst',.32,1.48],['GroundLaunch',1.1,3.23],['PerchLaunch',.52,1.45]], // 哪一段時間是在拍翼
 launch:{clip:'GroundLaunch',off:1.18,open:.68},perch:{clip:'PerchLaunch',off:.57},land:{clip:'Landing',touch:2.03,settle:2.6},
 stride:.48175,stride_most:1.75,hip:.1,sway:[.055,.012,0], // 走一輪多遠、步子最多放大多少、步子前後的中心、走路時身體晃多少
 bank_full:.9,bank_peak:1.25,brake_pose:1.62,legs_pose:1.9,fold:[2.42,3],fold_full:.3,fan_open:.55,inc_show:1.6,
 bend:[[.5,.12,.55],[0,.1,.2],[.22,.2,.15],[.16,.3,.1],[.08,.5,0],[.04,.8,0],[0,1.1,0]], // 抬壓、抖動、翼面角度在七節翅膀上怎麼分配
 fades:{'>launch':.16,'>perch':.16,'launch>air':.3,'perch>air':.3,'air>land':.3,'land>ground':.35,'>ground':.3,'ground>air':.35,'land>air':.3}
};
if(typeof module!=='undefined'&&module.exports)module.exports=API.breeds.bald;
})(typeof window!=='undefined'?window:globalThis);
