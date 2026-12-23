# Tek ayet dosyalarındaki kelime zamanlarını (quran-align, CC BY 4.0) sure kaydının zamanına taşır.
import sys,zipfile,concurrent.futures as cf
from ortak import *
k=sys.argv[1]; f=ES[k]; sr=8000; t=gzip.open(f'ham/kelime-{f}.json.gz').read().decode('utf8','replace'); W={(x['surah'],x['ayah']):x['segments'] for x in json.loads(t[t.index('[{'):])}
zf=None
try: zf=zipfile.ZipFile(al(f'https://everyayah.com/data/{f}/000_versebyverse.zip','/tmp/a.zip')); ad={os.path.basename(n):n for n in zf.namelist()}; print('zip',len(ad))
except Exception as e: print('zip yok, tek tek alınacak',e); ad={}
def ayet(s,a):
    n=f'{s:03d}{a:03d}.mp3'
    return pcm(zf.read(ad[n]) if n in ad else al(f'https://everyayah.com/data/{f}/{n}'),sr)
def yer(x,y):
    n=len(x)+len(y); N=1<<(n-1).bit_length(); c=np.fft.irfft(np.fft.rfft(y,N)*np.conj(np.fft.rfft(x,N)),N)[:len(y)-len(x)+1].astype(np.float64)
    e=np.concatenate([[0],np.cumsum(y.astype(np.float64)**2)]); en=np.sqrt(np.maximum(e[len(x):len(x)+len(c)]-e[:len(c)],(x**2).sum()*.05+1e3))*np.sqrt((x.astype(np.float64)**2).sum()+1e3); r=c/en; i=int(np.argmax(r)); return i,float(r[i])
def baslar(seg,n):  # her kelimenin başlangıcı (ms); birleşik parçalar bölünür, eksikler aradan bulunur
    v=[None]*n; son=0
    for a,b,p,q in sorted(seg,key=lambda x:x[2]):
        a=min(a,n-1); b=min(max(b,a+1),n)
        for j in range(a,b):
            if v[j] is None: v[j]=p+(q-p)*(j-a)/(b-a)
        son=max(son,q)
    return v,son
def doldur(v,son):
    n=len(v); bil=[(i,x) for i,x in enumerate(v) if x is not None]
    if not bil: return None
    if v[0] is None: v[0]=max(0,bil[0][1]-250*bil[0][0])
    i=0
    while i<n:
        if v[i] is None:
            j=i
            while j<n and v[j] is None: j+=1
            l=v[i-1]; r=v[j] if j<n else son
            for m in range(i,j): v[m]=l+(r-l)*(m-i+1)/(j-i+1)
            i=j
        else: i+=1
    for i in range(1,n): v[i]=max(v[i],v[i-1]+40)
    return v
def sure(s):
    Y=sure_ses(k,s,sr); z={r[0]:r for r in Z[k][s-1]}; out=[]; q=[]
    for a in range(1,len(K[s-1])+1):
        n=K[s-1][a-1]; t0,t1=z[a][1],z[a][2]; seg=W.get((s,a)) or []; v,son=baslar(seg,n); v=doldur(v,son)
        if v is None: out.append(None); q.append(0); continue
        try: X=ayet(s,a)
        except Exception as e: out.append(None); q.append(0); continue
        nz=np.flatnonzero(np.abs(X)>300); L=int(1.5*sr); P=int(3.2*sr); nk=[]
        if len(nz):
            b0,b1=int(nz[0]),int(nz[-1]); L=min(L,max(int(.5*sr),b1-b0)); m=max(3,min(9,(b1-b0)//(4*sr)))
            for par in sorted({int(x) for x in np.linspace(b0,max(b0,b1-L),m)}):
                x=X[par:par+L]
                if np.sqrt((x**2).mean())<250: continue
                bek=int(t0*sr/1000)+par; lo=max(0,bek-P); y=Y[lo:bek+P+L]
                if len(y)<=len(x)+10: continue
                i,r=yer(x,y); nk.append((par*1000/sr,(lo+i-bek)*1000/sr,r))
        iy=[x for x in nk if x[2]>.45] or [x for x in nk if x[2]>.3]
        if iy:
            med=float(np.median([x[1] for x in iy])); iy=[x for x in iy if abs(x[1]-med)<max(180,.03*(b1-b0)*1000/sr)]
        if not iy: out.append([round(t0+x-v[0]) for x in v]); q.append(0); continue
        xs=[x[0] for x in iy]; ls=[x[1] for x in iy]; out.append([round(t0+x+float(np.interp(x,xs,ls))) for x in v]); q.append(round(float(np.mean([x[2] for x in iy])),2))
    return s,out,q
R=[None]*114; Q=[None]*114
with cf.ThreadPoolExecutor(4) as ex:
    for s,o,q in ex.map(sure,range(1,115)): R[s-1]=o; Q[s-1]=q
fl=[x for q in Q for x in q]; print(k,'ayet',len(fl),'ölçülemeyen',sum(x==0 for x in fl),'ortalama benzerlik',round(np.mean([x for x in fl if x]),3))
d=[R[s][a][0]-{r[0]:r for r in Z[k][s]}[a+1][1] for s in range(114) for a in range(len(K[s])) if R[s][a]]; print('ilk kelime - ayet başı ms',np.percentile(d,[1,5,25,50,75,95,99]).round().tolist())
os.makedirs('cikti',exist_ok=True); json.dump({'k':k,'kelime':R,'guven':Q},open('cikti/'+k.replace('/','_')+'.json','w'))
