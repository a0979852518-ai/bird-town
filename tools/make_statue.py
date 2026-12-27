"""把很大的 GLB(單一物件、一組貼圖)做成公園雕像用的輕量模型,寫到 town/statue.js。
用法: python3 tools/make_statue.py 模型.glb   需要 numpy scipy scikit-image opencv-python-headless xatlas fast-simplification
步驟:填成實心體積 → 重建表面 → 減到約 2.2 萬面 → 攤平貼圖 → 把原模型的顏色和表面細節烘進貼圖。"""
import json, os, pathlib, struct, sys, tempfile
import numpy as np
OUT = pathlib.Path(__file__).resolve().parent.parent / 'town'; raw = open(sys.argv[1], 'rb').read(); os.chdir(tempfile.mkdtemp())
n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20+n]); o = 28 + n; view = lambda i: raw[o + j['bufferViews'][i].get('byteOffset', 0):][:j['bufferViews'][i]['byteLength']]
P = j['meshes'][0]['primitives'][0]; acc = lambda i, t, w: np.frombuffer(view(j['accessors'][i]['bufferView']), t).reshape(-1, w)
tex = j['materials'][j['meshes'][0]['primitives'][0].get('material', 0)]['pbrMetallicRoughness']['baseColorTexture']['index']; open('base.jpg', 'wb').write(view(j['images'][j['textures'][tex]['source']]['bufferView']))
np.savez('m.npz', V=acc(P['attributes']['POSITION'], '<f4', 3), N=acc(P['attributes']['NORMAL'], '<f4', 3), U=acc(P['attributes']['TEXCOORD_0'], '<f4', 2), F=acc(P['indices'], '<u4', 3))

# ---- 重建表面 ----
import numpy as np,scipy.ndimage as nd,time,fast_simplification as fs
from skimage.measure import marching_cubes
from scipy.spatial import cKDTree
t=time.time();m=np.load('m.npz');V=m['V'];F=m['F']
# 補點:大三角形的中心和邊也算,避免破洞
P=np.concatenate([V,V[F].mean(1)]);R=420;h=1/R;pad=8;org=P.min(0)-pad*h;dim=np.ceil((P.max(0)-P.min(0))/h).astype(int)+2*pad+1
I=np.floor((P-org)/h).astype(np.int32);O=np.zeros(dim,bool);O[tuple(I.T)]=True
# 三角形比格子大的地方再細分
e=np.linalg.norm(V[F[:,0]]-V[F[:,1]],axis=1);e=np.maximum(e,np.linalg.norm(V[F[:,1]]-V[F[:,2]],axis=1));b=F[e>h*.7];print('大三角形',len(b))
r=np.random.default_rng(1)
for _ in range(40):
    w=r.random((len(b),2));k=w.sum(1)>1;w[k]=1-w[k];q=V[b[:,0]]*(1-w.sum(1))[:,None]+V[b[:,1]]*w[:,:1]+V[b[:,2]]*w[:,1:];O[tuple(np.floor((q-org)/h).astype(int).T)]=True
s=nd.generate_binary_structure(3,1);D=nd.binary_dilation(O,s,2);out=nd.label(~D)[0];L=out==out[0,0,0];S=~L;S=nd.binary_erosion(S,s,2);S|=O;print('體積填滿',S.sum()/O.sum(),time.time()-t)
np.savez('vol.npz',S=S,org=org)
lab,n=nd.label(S,np.ones((3,3,3)));c=np.bincount(lab.ravel());c[0]=0;S=lab==c.argmax();print('最大塊占',c.max()/c.sum())
G=nd.gaussian_filter(S.astype(np.float32),.9);v,f,_,_=marching_cubes(G,.42);v=(v+.5)*h+org;print('mc',len(f),time.time()-t)
np.savez('mc.npz',v=v.astype('f4'),f=f)

# ---- 減面、攤平、烘焙 ----
import numpy as np,cv2,time,fast_simplification as fs,xatlas,scipy.ndimage as nd
from scipy.spatial import cKDTree
t=time.time();m=np.load('m.npz');V,N,U,F=m['V'],m['N'],m['U'],m['F'];mc=np.load('mc.npz');TRI=22000;SZ=2048
f0=mc['f'][:,::-1].copy()
# 皮膚的地方先磨平(原模型額頭上有嵌在皮膚裡的細線),頭髮不動
import scipy.sparse as sp
T0=cv2.imread('base.jpg');h0=T0.shape[0];C0=T0[np.clip((U[:,1]*h0).astype(int),0,h0-1),np.clip((U[:,0]*h0).astype(int),0,h0-1)].astype('f4').mean(1)
mv=mc['v'].astype('f8');lum=C0[cKDTree(V).query(mv,k=8,workers=-1)[1]].mean(1);n=len(mv);r=np.concatenate([f0[:,0],f0[:,1],f0[:,2]]);c=np.concatenate([f0[:,1],f0[:,2],f0[:,0]]);A=sp.csr_matrix((np.ones(len(r)),(r,c)),(n,n));A=((A+A.T)>0).astype('f8');A=sp.diags(1/np.maximum(A.sum(1).A1 if hasattr(A.sum(1),'A1') else np.asarray(A.sum(1)).ravel(),1))@A
skin=np.clip((lum-58)/22,0,1)
for _ in range(12):skin=.5*skin+.5*(A@skin)
skin=np.clip(skin*1.6-.6,0,1)*(1-np.exp(-((mv[:,0]/.32)**2+((mv[:,1]-.49)/.055)**2)**2)*0);print('皮膚比例',skin.mean())
for _ in range(26):
    for k in(.6,-.62):mv+=k*skin[:,None]*(A@mv-mv)
SK=cKDTree(mv);v,f=fs.simplify(mv.astype('f4'),f0.astype('i4'),target_count=TRI,agg=3)
# 去掉退化三角形、沒用到的點
a=np.linalg.norm(np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]),axis=1);f=f[a>1e-9];u,inv=np.unique(f,return_inverse=True);v=v[u];f=inv.reshape(-1,3)
vol=np.einsum('ij,ij->i',v[f[:,0]],np.cross(v[f[:,1]],v[f[:,2]])).sum()/6;print('體積',vol,'面',len(f),'點',len(v));assert vol>0
tree=cKDTree(V);d,i=tree.query(v,k=12,workers=-1);fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);vn=np.zeros_like(v);[np.add.at(vn,f[:,k],fn) for k in range(3)];vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-12
np.savez('low.npz',v=v,f=f)
at=xatlas.Atlas();at.add_mesh(v,f.astype('u4'),vn);c=xatlas.ChartOptions();c.max_iterations=1;p=xatlas.PackOptions();p.resolution=SZ;p.padding=3;p.bilinear=True;at.generate(c,p);vm,idx,uv=at[0];print('uv 島',at.chart_count,'頂點',len(vm),'使用率',at.utilization,time.time()-t)
uv=np.asarray(uv);uv=uv/max(1,uv.max()/1.0) if uv.max()>1 else uv
P=v[vm];VN=vn[vm]
tx=uv*SZ-.5;ys,xs,ps,ns=[],[],[],[]
for tri in idx:
    q=tx[tri];x0,y0=np.floor(q.min(0)-1).astype(int);x1,y1=np.ceil(q.max(0)+1).astype(int);x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,SZ-1),min(y1,SZ-1);X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
    A,B,C=q;D=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1])
    if abs(D)<1e-9:continue
    b=((X-A[0])*(C[1]-A[1])-(C[0]-A[0])*(Y-A[1]))/D;g=((B[0]-A[0])*(Y-A[1])-(X-A[0])*(B[1]-A[1]))/D;a_=1-b-g;pad=1.0/max(1,np.sqrt(abs(D)));k=(a_>-pad)&(b>-pad)&(g>-pad)
    if not k.any():continue
    w=np.stack([a_[k],b[k],g[k]],1).clip(0,1);w/=w.sum(1)[:,None];ys.append(Y[k]);xs.append(X[k]);ps.append(w@P[tri]);ns.append(w@VN[tri])
ys,xs=np.concatenate(ys),np.concatenate(xs);ps,ns=np.concatenate(ps),np.concatenate(ns);print('貼圖點',len(ys),time.time()-t)
T=cv2.imread('base.jpg');h=T.shape[0];C=T[np.clip((U[:,1]*h).astype(int),0,h-1),np.clip((U[:,0]*h).astype(int),0,h-1)].astype(np.float32)
col=np.zeros((len(ys),3),np.float32);nor=np.zeros((len(ys),3),np.float32)
for s in range(0,len(ys),400000):
    e=slice(s,s+400000);d,i=tree.query(ps[e]+ns[e]*.004,k=6,workers=-1);dot=np.einsum('ijk,ik->ij',N[i],ns[e]);w=np.exp(-(d/.0022)**2)*np.clip(dot,.02,1)+1e-9;w/=w.sum(1)[:,None];col[e]=np.einsum('ij,ijk->ik',w,C[i]);nor[e]=np.einsum('ij,ijk->ik',w,N[i])
sk=skin[SK.query(ps,workers=-1)[1]][:,None]*.55;nor/=np.linalg.norm(nor,axis=1)[:,None]+1e-9;nor=nor*(1-sk)+ns*sk;nor/=np.linalg.norm(nor,axis=1)[:,None]+1e-9;print('烘焙',time.time()-t)
# 凹處變暗:用體積算
R=420;hh=1/R;pad=8;org=np.concatenate([V[::7]]).min(0)-pad*hh;lo=np.load('vol.npz');S=lo['S'];org=lo['org'];ao=np.ones(len(ys),np.float32)
for sg,k in((6,.35),(18,.7)):
    G=nd.gaussian_filter(S.astype(np.float32),sg,truncate=2.5);q=((ps+ns*sg*hh-org)*R-.5).T;val=nd.map_coordinates(G,q,order=1,mode='nearest');ao*=1-k*np.clip(val-.17,0,.8)
print('ao',np.percentile(ao,[1,10,50,90]))
def img(a,fill):
    I=np.zeros((SZ,SZ,3),np.float32);M=np.zeros((SZ,SZ),np.uint8);I[ys,xs]=a;M[ys,xs]=1
    for _ in range(10):
        K=np.ones((3,3),np.float32);w=cv2.filter2D(M.astype(np.float32),-1,K);b=cv2.filter2D(I*M[...,None],-1,K)/np.maximum(w,1)[...,None];z=(M==0)&(w>0);I[z]=b[z];M[z]=1
    I[M==0]=fill;return np.clip(I,0,255).astype(np.uint8)
cv2.imwrite('col.png',img(255*np.power(np.clip(col*ao[:,None],0,255)/255,.8),(20,24,30)));cv2.imwrite('nor.png',img((nor[:,::-1]*.5+.5)*255,(128,128,128)))
np.savez('baked.npz',v=P,n=VN,f=idx,uv=uv);print('好',time.time()-t)

# ---- 打包 ----
import numpy as np,cv2,base64,os
m=np.load('baked.npz');v,uv,f=m['v'],m['uv'],m['f'];b=lambda a:base64.b64encode(a.tobytes()).decode()
q=np.round(v*32000).astype('<i2');u=np.round(np.clip(uv,0,1)*65535).astype('<u2')
def jpg(i,s,k):
    a=cv2.imread(i);a=cv2.resize(a,(s,s),interpolation=cv2.INTER_AREA) if a.shape[0]!=s else a;n=i[:3]+'.jpg';cv2.imwrite(n,a,[cv2.IMWRITE_JPEG_QUALITY,k]);d=open(n,'rb').read();print(n,len(d));return 'data:image/jpeg;base64,'+base64.b64encode(d).decode()
D=str(OUT);os.makedirs(D,exist_ok=True)
s='// 公園的大雕像。由使用者提供的 child_face_3d_model.glb(481 萬面、192 MB)重新做成 %d 面,細節烘在貼圖裡。\nwindow.STATUE={v:"%s",u:"%s",f:"%s",col:"%s",nor:"%s"};\n'%(len(f),b(q),b(u),b(f.astype('<u2')),jpg('col.png',2048,82),jpg('nor.png',1024,84));open(D+'/statue.js','w').write(s);print(len(s))
