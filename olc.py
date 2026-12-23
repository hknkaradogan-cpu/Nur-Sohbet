# Aynı ayetin tek dosyası ile sure kaydı içindeki yerini ses dalgasından karşılaştırır.
import json,gzip,subprocess,urllib.request,concurrent.futures as cf,statistics as st,numpy as np,imageio_ffmpeg,os
FF=imageio_ffmpeg.get_ffmpeg_exe(); SR=8000
Z=json.load(gzip.open('ham/zaman.json.gz'))['zaman']
ES={'mishary-alafasy/r1':'Alafasy_128kbps','abdulbasit-abdulsamad/r3':'Abdul_Basit_Murattal_64kbps','mahmoud-husary/r1':'Husary_64kbps','muhammad-minshawi/r1':'Minshawy_Murattal_128kbps','abdulrahman-sudais/r1':'Abdurrahmaan_As-Sudais_192kbps'}
SURE=[1,12,18,19,36,55,56,67,73,78,87,93,97,103,108,112,113,114]
def al(u):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'NurSohbet/1.0'}),timeout=60).read()
        except Exception as e:
            if k==4: raise
def pcm(b):
    p=subprocess.run([FF,'-loglevel','error','-i','pipe:0','-f','s16le','-ac','1','-ar',str(SR),'-'],input=b,capture_output=True); return np.frombuffer(p.stdout,dtype=np.int16).astype(np.float32)
def yer(x,y):   # x parçası y içinde nerede? (örnek, benzerlik)
    n=len(x)+len(y); N=1<<(n-1).bit_length(); c=np.fft.irfft(np.fft.rfft(y,N)*np.conj(np.fft.rfft(x,N)),N)[:len(y)-len(x)+1]
    e=np.concatenate([[0],np.cumsum(y*y)]); en=np.sqrt(np.maximum(e[len(x):len(x)+len(c)]-e[:len(c)],1))*np.sqrt((x*x).sum()+1); r=c/en; i=int(np.argmax(r)); return i,float(r[i])
def is_(a):
    k,s=a; f=ES[k]; out=[]
    try: Y=pcm(al(f'https://cdn.mp3quran.net/audio/{k}/{s:03d}.mp3'))
    except Exception as e: return [(k,s,0,str(e))]
    z={r[0]:r for r in Z[k][s-1]}; n=max(z); ay=sorted(set(np.linspace(1,n,min(n,7)).astype(int).tolist()))
    for a in ay:
        try: X=pcm(al(f'https://everyayah.com/data/{f}/{s:03d}{a:03d}.mp3'))
        except Exception as e: out.append((k,s,a,str(e))); continue
        t0,t1=z[a][1],z[a][2]; L=int(1.6*SR); P=4*SR
        nz=np.flatnonzero(np.abs(X)>350); 
        if len(nz)<L: continue
        b0=max(0,int(nz[0])); b1=min(len(X),int(nz[-1]))
        def bul(par,bek):  # par: X içindeki başlangıç, bek: Y içindeki beklenen yer
            x=X[par:par+L]; lo=max(0,bek-P); y=Y[lo:bek+P+L]
            if len(y)<=len(x): return None
            i,r=yer(x,y); return round((lo+i-bek)*1000/SR),round(r,3)
        A=bul(b0,int(t0*SR/1000)+b0); so=max(b0,b1-L); B=bul(so,int(t0*SR/1000)+so)
        out.append((k,s,a,A,B,round(len(X)*1000/SR),t1-t0,round(b0*1000/SR)))
    return out
isler=[(k,s) for k in ES for s in SURE]; R=[]
with cf.ThreadPoolExecutor(6) as ex:
    for o in ex.map(is_,isler): R+=o
json.dump(R,open('ham/olcum.json','w'))
for k in ES:
    r=[x for x in R if x[0]==k and len(x)>5 and x[3] and x[4]]; iy=[x for x in r if x[3][1]>.5]; print(k,'ölçülen',len(r),'aynı kayıt',len(iy),'benzerlik medyan',round(st.median([x[3][1] for x in r]),3) if r else None)
    if iy:
        b=sorted(x[3][0] for x in iy); s=sorted(x[4][0] for x in iy if x[4][1]>.5); q=lambda v,p: v[min(len(v)-1,int(len(v)*p))]
        print('   baş kayması ms p5,p25,p50,p75,p95',[q(b,p) for p in (.05,.25,.5,.75,.95)],' son kayması',[q(s,p) for p in (.05,.25,.5,.75,.95)] if s else None)
print('hatalar',[x for x in R if len(x)==4][:10])
