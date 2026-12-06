import numpy as np
from norm import normed
G=['none','chest','frontDelts','rearDelts','upperBack','lats','lowerBack','abs','biceps','triceps','forearms','glutes','quads','hamstrings','calves']
gi={g:i for i,g in enumerate(G)}
COL={'none':(60,55,50),'chest':(230,60,60),'frontDelts':(250,160,40),'rearDelts':(200,120,20),'upperBack':(60,120,230),'lats':(40,200,220),
'lowerBack':(140,80,200),'abs':(240,220,60),'biceps':(60,200,80),'triceps':(20,120,40),'forearms':(160,230,140),'glutes':(230,90,180),
'quads':(250,140,110),'hamstrings':(150,40,90),'calves':(120,180,250)}
SH=np.array([0.215,1.425]); HAND=np.array([0.525,0.84])
def segment(P,N,I,prm={}):
    p=dict(armR=0.085,deltR=0.105,tUpper=0.47,tFore=0.83,chestLo=1.235,absLo=0.90,neck=1.53,latLo=1.07,lbHalf=0.085,
           crotch=0.81,gluteLo=0.79,knee=0.50,kneeLo=0.455,ankle=0.12,armpit=1.33); p.update(prm)
    x,y,z=P.T; ax=np.abs(x); nz=N[:,2]
    L=np.zeros(len(P),np.uint8)
    # torso z centre by height
    zc=np.zeros(len(P))
    for yy in np.arange(0,1.85,0.02):
        m=(np.abs(y-yy)<0.012)&(ax<0.2)
        if m.sum(): zc[np.abs(y-yy)<=0.0101]=(z[m].min()+z[m].max())/2
    front=z>zc
    # arm param
    d=HAND-SH; Ld=np.linalg.norm(d); u=d/Ld
    q=np.stack([ax,y],1)-SH; t=(q@u)/Ld; perp=np.abs(q[:,0]*u[1]-q[:,1]*u[0])
    # torso edge below armpit: gap; arm = lateral of torso
    torsoHalf=np.interp(y,[0.85,1.0,1.1,1.2,1.3],[0.19,0.17,0.16,0.16,0.19])
    arm=(t>0.12)&(perp<p['armR'])&((y>p['armpit'])|(ax>torsoHalf))&(y>0.8)
    delt=(np.hypot(ax-SH[0],y-SH[1])<p['deltR'])&(ax>0.13)&(y>1.29)&~(arm&(t>0.3))
    # arms
    L[arm&(t<p['tUpper'])&(nz>=0)]=gi['biceps']; L[arm&(t<p['tUpper'])&(nz<0)]=gi['triceps']
    L[arm&(t>=p['tUpper'])&(t<p['tFore'])]=gi['forearms']
    L[delt&front]=gi['frontDelts']; L[delt&~front]=gi['rearDelts']
    tor=(L==0)&~(arm)&(y>p['crotch'])&(y<p['neck']+0.08)
    # front torso
    f=tor&front
    L[f&(y>=p['chestLo'])&(y<1.47)&(ax>0.015)]=gi['chest']
    L[f&(y>=p['absLo'])&(y<p['chestLo'])]=gi['abs']
    b=tor&~front
    L[b&(y>=1.33)&(y<p['neck']+0.06)]=gi['upperBack']
    L[b&(y>=1.2)&(y<1.33)&(ax<0.07)]=gi['upperBack']
    L[b&(y>=p['latLo'])&(y<1.33)&(ax>=0.07)]=gi['lats']
    L[b&(y>=p['latLo'])&(y<1.2)&(ax<0.07)]=gi['lowerBack']
    L[b&(y>=0.98)&(y<p['latLo'])&(ax<0.11)]=gi['lowerBack']
    L[b&(y>=0.98)&(y<p['latLo'])&(ax>=0.11)]=gi['lats']
    L[b&(y>=p['gluteLo'])&(y<0.98)]=gi['glutes']
    # legs: per-leg centre
    leg=(L==0)&(y<p['crotch']+0.05)&(ax<0.23)&~arm
    zl=np.zeros(len(P))
    for yy in np.arange(0,0.9,0.02):
        m=(np.abs(y-yy)<0.012)&(ax<0.23)&(ax>0.0)
        if m.sum(): zl[np.abs(y-yy)<=0.0101]=(z[m].min()+z[m].max())/2
    fl=z>zl
    th=leg&(y>=p['knee'])&(y<p['crotch']+0.05)
    L[th&fl]=gi['quads']; L[th&~fl&(y<p['gluteLo'])]=gi['hamstrings']
    L[leg&(y>=p['ankle'])&(y<p['kneeLo'])&~fl]=gi['calves']
    return smooth(L,I)
def smooth(L,I,it=8):
    import collections
    n=len(L); nb=[[] for _ in range(n)]
    for a,b,c in I: nb[a]+= [b,c]; nb[b]+=[a,c]; nb[c]+=[a,b]
    for _ in range(it):
        L2=L.copy()
        for i in range(n):
            if nb[i]:
                cnt=np.bincount(L[nb[i]],minlength=len(G)); k=cnt.argmax()
                if cnt[k]>len(nb[i])*0.6: L2[i]=k
        L=L2
    return L
