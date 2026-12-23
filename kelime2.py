# Kaydı farklı olan okuyucuda kelime yerlerini, zamanları bilinen okuyucularla ses hizalayarak (MFCC + DTW) bulur.
import sys,concurrent.futures as cf
from ortak import *
from numba import njit
hedef=sys.argv[1]; kay=[x for x in ES if x!=hedef]; H=.02; N=512; w=np.hanning(400).astype(np.float32)
def mel(n=40):
    f=lambda m:700*(10**(m/2595)-1); m=np.linspace(2595*np.log10(1+60/700),2595*np.log10(1+7600/700),n+2); b=np.floor((N+1)*f(m)/SR).astype(int); F=np.zeros((n,N//2+1),np.float32)
    for i in range(n):
        for j in range(b[i],b[i+1]): F[i,j]=(j-b[i])/max(1,b[i+1]-b[i])
        for j in range(b[i+1],b[i+2]): F[i,j]=(b[i+2]-j)/max(1,b[i+2]-b[i+1])
    return F
MF=mel(); DC=np.array([[np.cos(np.pi*i*(j+.5)/40) for j in range(40)] for i in range(14)],np.float32)
def oz(y):
    h=int(SR*H); n=max(0,(len(y)-400)//h+1)
    if n<4: return None
    y=np.append(y[0],y[1:]-.97*y[:-1]); ix=np.arange(400)[None]+h*np.arange(n)[:,None]; S=np.abs(np.fft.rfft(y[ix]*w,N))**2; E=np.log(S@MF.T+1e2); c=E@DC.T; c=(c-c.mean(0))/(c.std(0)+1e-3); d=np.zeros_like(c); d[1:-1]=(c[2:]-c[:-2])/2; c[:,0]*=1.3
    return np.concatenate([c,1.2*d],1).astype(np.float32)
@njit(cache=True,fastmath=True)
def dtw(A,B):
    n,m,D=A.shape[0],B.shape[0],A.shape[1]; bp=np.zeros((n,m),np.uint8); prev=np.full(m,1e18); cur=np.empty(m); r=m/n; band=max(120.,.28*m)
    for i in range(n):
        lo=max(0,int(i*r-band)); hi=min(m,int(i*r+band)+1); cur[:]=1e18
        for j in range(lo,hi):
            d=0.
            for q in range(D): x=A[i,q]-B[j,q]; d+=x*x
            d=d**.5
            if i==0 and j==0: cur[j]=d; continue
            a=prev[j-1]+d*1.0 if i and j else 1e18; b=prev[j]+d*1.15 if i else 1e18; c=cur[j-1]+d*1.15 if j else 1e18
            if a<=b and a<=c: cur[j]=a; bp[i,j]=0
            elif b<=c: cur[j]=b; bp[i,j]=1
            else: cur[j]=c; bp[i,j]=2
        prev,cur=cur,prev
    i,j=n-1,m-1; s=np.zeros(n); k=np.zeros(n)
    while True:
        s[i]+=j; k[i]+=1
        if i==0 and j==0: break
        b=bp[i,j]
        if b==0: i-=1; j-=1
        elif b==1: i-=1
        else: j-=1
    return s/k
def kirp(y):   # baştaki ve sondaki sessizliği atar, atılan süreyi döndürür
    h=160; n=len(y)//h
    if n<20: return y,0
    e=np.sqrt((y[:n*h].reshape(n,h)**2).mean(1)); th=max(120.,np.percentile(e,95)*.045); z=np.flatnonzero(e>th)
    if not len(z): return y,0
    a=max(0,z[0]-3); b=min(n,z[-1]+8); return y[a*h:b*h],a*h/SR*1000
def yukle(k):
    d=json.load(open(f"cikti/{k.replace('/','_')}.json")); return d['kelime'],d['guven']
RF={k:yukle(k) for k in kay}
def parca(Y,k,s,a):
    z={r[0]:r for r in Z[k][s-1]}[a]; t0=max(0,z[1]-120); y=Y[int(t0*SR/1000):int((z[2]+120)*SR/1000)]; y,k0=kirp(y); return y,t0+k0
def sure(s):
    T=sure_ses(hedef,s); G={k:sure_ses(k,s) for k in kay}; out=[]; q=[]
    for a in range(1,len(K[s-1])+1):
        n=K[s-1][a-1]; y,ty=parca(T,hedef,s,a); B=oz(y); est=[]
        if B is not None:
            for k in kay:
                kw=RF[k][0][s-1][a-1]
                if kw is None or RF[k][1][s-1][a-1]==0: continue
                x,tx=parca(G[k],k,s,a); A=oz(x)
                if A is None: continue
                m=dtw(A,B); fr=(np.array(kw)-tx)/1000/H; est.append(ty+np.interp(fr,np.arange(len(m)),m)*H*1000)
        if not est: out.append(None); q.append(None); continue
        E=np.array(est); v=np.median(E,0); v[0]=min(v[0],ty+60)
        for i in range(1,n): v[i]=max(v[i],v[i-1]+40)
        out.append([round(float(x)) for x in v]); q.append(round(float(np.median(np.abs(E-v))),0))
    return s,out,q
dtw(np.zeros((5,28),np.float32),np.zeros((6,28),np.float32)); R=[None]*114; Q=[None]*114
with cf.ThreadPoolExecutor(3) as ex:
    for s,o,q in ex.map(sure,range(1,115)): R[s-1]=o; Q[s-1]=q
fl=[x for q in Q for x in q if x is not None]; print(hedef,'ayet',len(fl),'boş',6236-len(fl),'okuyucular arası sapma ms p50,p75,p90,p95,p99',np.percentile(fl,[50,75,90,95,99]).tolist())
if hedef in ES:  # bilinen okuyucuda doğruluk sınaması
    G,g=yukle(hedef); e=[abs(R[s][a][i]-G[s][a][i]) for s in range(114) for a in range(len(K[s])) if R[s][a] and G[s][a] and g[s][a]>.5 for i in range(len(G[s][a]))]; print('SINAMA',hedef,'kelime',len(e),'hata ms p50,p75,p90,p95,p99',np.percentile(e,[50,75,90,95,99]).round().tolist(),'300 ms içinde %',round(100*np.mean(np.array(e)<300),1))
    ob=[abs(R[s][a][i]-G[s][a][i])<.5*max(200,(G[s][a][i+1]-G[s][a][i])) for s in range(114) for a in range(len(K[s])) if R[s][a] and G[s][a] and g[s][a]>.5 for i in range(len(G[s][a])-1)]; print('SINAMA yarım kelimeden az kayma %',round(100*np.mean(ob),1))
    os.makedirs('sinama',exist_ok=True); json.dump({'k':hedef,'kelime':R,'guven':Q},open('sinama/'+hedef.replace('/','_')+'.json','w'))
else: json.dump({'k':hedef,'kelime':R,'guven':Q},open('cikti/'+hedef.replace('/','_')+'.json','w'))
