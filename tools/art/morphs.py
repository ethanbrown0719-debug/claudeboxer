import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import xfer; from xfer import *; import xbody; _W=xfer._W
E='expression/units/caucasian/'; M='macrodetails/'
eyeC={'L':np.array([.0329,-.1222,1.5737]),'R':np.array([-.0329,-.1222,1.5737])}
import scipy.sparse as sp; from scipy.sparse.csgraph import dijkstra
_a=np.concatenate([q1[:,[0,1]],q1[:,[1,2]],q1[:,[2,3]],q1[:,[3,0]]]); _l=np.linalg.norm(P1[_a[:,0]]-P1[_a[:,1]],axis=1); _G=sp.coo_matrix((_l,(_a[:,0],_a[:,1])),shape=(len(P1),)*2).tocsr(); _G=_G.maximum(_G.T); _bd=np.unique(_a[hm[_a[:,0]]!=hm[_a[:,1]]]); _gd=dijkstra(_G,indices=_bd,min_only=True); fade=np.where(hm,np.clip(_gd/.055,0,1),0); fade=np.minimum(fade,np.clip((P1[:,2]-1.392)/.07,0,1)); fade=fade*fade*(3-2*fade); fade=smooth(_W,fade[:,None],10)[:,0]; fade[~hm]=0
top=hm&(P1[:,2]>1.47); lids=np.unique(q1[np.isin(fs1,[2,3])]); 
def procr(D):   # strip similarity motion of the skull so only shape remains, anchored at the eyes
    idx=np.where(top)[0]; A=P1[idx]; B_=A+D[idx]; ca,cb_=A.mean(0),B_.mean(0); U,s,Vt=np.linalg.svd((A-ca).T@(B_-cb_)); R=(U@Vt); sc=s.sum()/((B_-cb_)**2).sum(); Q=((P1+D)-cb_)*sc@R.T+ca; o=Q-P1; e=o[lids].mean(0); o=o-np.array([0,e[1],e[2]]); return smooth(_W,o,2)*fade[:,None]
gs=lambda c,s:np.exp(-(((P1-np.array(c))/np.array(s))**2).sum(1)); N1=rz.vnormals(P1,T1)
def add(d_): return sum(xf(k)*w for k,w in d_.items())
def rawm(k): return smooth(_W,raw(M+k)*1.04,3)
mean=sum(rawm(x+'-male-young') for x in('african','asian','caucasian'))/3
def macro(k): return procr(rawm(k)-mean)
def both(a,w=1): return {f'{a%s}':w for s in('l','r')}
ID={
'african':macro('african-male-young'),'asian':macro('asian-male-young'),'caucasian':macro('caucasian-male-young'),
'old':macro('caucasian-male-old')-macro('caucasian-male-young'),
'noseWide':add({'nose/nose-scale-horiz-incr':1,'nose/nose-flaring-incr':.6}),'noseLong':add({'nose/nose-scale-depth-incr':1,'nose/nose-scale-vert-incr':.5}),'noseHump':add({'nose/nose-hump-incr':1.2}),'noseFlat':add({'nose/nose-compression-compress':.8,'nose/nose-point-down':.4}),
'jawWide':add({'chin/chin-bones-incr':1,'chin/chin-width-incr':.8}),'chinOut':add({'chin/chin-prominent-incr':1,'chin/chin-prognathism-incr':.5}),'chinLong':add({'chin/chin-height-incr':1}),
'cheekbone':add({'cheek/l-cheek-bones-incr':1,'cheek/r-cheek-bones-incr':1}),'gaunt':add({'cheek/l-cheek-volume-decr':1,'cheek/r-cheek-volume-decr':1,'cheek/l-cheek-inner-decr':.6,'cheek/r-cheek-inner-decr':.6}),
'lips':add({'mouth/mouth-lowerlip-volume-incr':1,'mouth/mouth-upperlip-volume-incr':1,'mouth/mouth-upperlip-height-incr':.6,'mouth/mouth-lowerlip-height-incr':.6}),'mouthWide':add({'mouth/mouth-scale-horiz-incr':1}),
'brow':add({'eyebrows/eyebrows-trans-forward':1,'eyebrows/eyebrows-trans-down':.5,'forehead/forehead-nubian-decr':.4}),'eyeNarrow':add({'eyes/l-eye-height2-decr':1,'eyes/r-eye-height2-decr':1,'eyes/l-eye-eyefold-down':.6,'eyes/r-eye-eyefold-down':.6}),
'square':add({'head/head-square':.8}),'oval':add({'head/head-oval':.8}),'fat':add({'head/head-fat-incr':1,'neck/neck-double-incr':.4}),'ears':add({'ears/l-ear-scale-incr':1,'ears/r-ear-scale-incr':1,'ears/l-ear-wing-incr':.6,'ears/r-ear-wing-incr':.6}),'forehead':add({'forehead/forehead-scale-vert-incr':1,'forehead/forehead-temple-decr':.5})}
# broken nose : bridge pushed sideways with S curve
x=P1; w=gs((0,-.150,1.553),(.016,.022,.018)); o=np.zeros_like(P1); o[:,0]=.0042*w*np.sin((P1[:,2]-1.545)/.016*1.3+1.1); o[:,1]=.0018*gs((0,-.146,1.560),(.013,.02,.007)); ID['noseBroken']=o
def swell(c,s,a,dirw=(0,-1,.0)): return (N1*.65+np.array(dirw)*.35)*(gs(c,s)*a)[:,None]*(~np.isin(np.arange(len(P1)),lids))[:,None]
EX={'jaw':xf(E+'mouth-open',1),'teeth':add({E+'mouth-retraction':.55,E+'mouth-parling':1.0,E+'mouth-part-later':.7}),'browDown':add({E+'eyebrows-left-down':1.2,E+'eyebrows-right-down':1.2,E+'nose-compression':.8}),'browUp':add({E+'eyebrows-left-up':1,E+'eyebrows-right-up':1}),
'squint':add({E+'eye-left-slit':1.2,E+'eye-right-slit':1.2,E+'nose-left-elevation':.6,E+'nose-right-elevation':.6}),'blow':add({E+'mouth-pursing':.7,E+'mouth-protusion':.5}),'down':add({E+'mouth-depression':1.,E+'mouth-corner-puller':-.4}),
'swL':swell((.037,-.122,1.586),(.020,.03,.011),.0095)+swell((.040,-.118,1.558),(.019,.03,.010),.0062),'swR':swell((-.037,-.122,1.586),(.020,.03,.011),.0095)+swell((-.040,-.118,1.558),(.019,.03,.010),.0062),'swM':swell((.018,-.145,1.507),(.020,.02,.012),.0050)+swell((-.045,-.108,1.535),(.022,.03,.018),.0045)}
for k in ID: ID[k]=ID[k]*np.maximum(fade,0)[:,None]**(.0 if k in('african','asian','caucasian','old') else 1.)
if __name__=='__main__':
    np.savez(S+'/work/morphs.npz',**{'id_'+k:v.astype(np.float32) for k,v in ID.items()},**{'ex_'+k:v.astype(np.float32) for k,v in EX.items()}); print({k:round(float(np.linalg.norm(v,axis=1).max()*1000),1) for k,v in {**ID,**EX}.items()})
    from PIL import Image,ImageDraw
    ims=[]
    for k,D in [('caucasian',ID['caucasian']),('fat+jaw',ID['fat']+ID['jawWide']),('jaw',EX['jaw']*.5),('teeth',EX['teeth']+EX['jaw']*.12),('browDown+squint',EX['browDown']+EX['squint']),('blow',EX['blow']),('swL+swM',EX['swL']+EX['swM']),('down+browUp',EX['down']+EX['browUp']),('african',ID['african']),('asian',ID['asian']),('old',ID['old']),('noseBroken',ID['noseBroken'])]:
        im=Image.fromarray(shade(P1+D,[HF,HQ],W=230,H=290)); ImageDraw.Draw(im).text((8,6),k,fill=(255,255,120)); ims.append(im)
    s=Image.new('RGB',(460*4,290*3)); [s.paste(im,(460*(i%4),290*(i//4))) for i,im in enumerate(ims)]; s.save(S+'/work/mo.png')
