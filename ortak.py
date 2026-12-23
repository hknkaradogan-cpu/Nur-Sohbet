import json,gzip,subprocess,urllib.request,os,sys,time,numpy as np,imageio_ffmpeg
FF=imageio_ffmpeg.get_ffmpeg_exe(); SR=16000
Z=json.load(gzip.open('ham/zaman.json.gz'))['zaman']; K=json.load(open('ham/kelime-sayisi.json'))
ES={'mishary-alafasy/r1':'Alafasy_128kbps','abdulbasit-abdulsamad/r3':'Abdul_Basit_Murattal_64kbps','mahmoud-husary/r1':'Husary_64kbps','muhammad-minshawi/r1':'Minshawy_Murattal_128kbps'}
HEP=list(ES)+['abdulrahman-sudais/r1','maher-muaiqly/r1','saad-ghamdi/r1']
def al(u,yol=None):
    for k in range(6):
        try:
            r=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'NurSohbet/1.0'}),timeout=120)
            if yol is None: return r.read()
            with open(yol,'wb') as f:
                while True:
                    b=r.read(1<<20)
                    if not b: return yol
                    f.write(b)
        except Exception as e:
            if k==5: raise
            time.sleep(2*(k+1))
def pcm(b,sr=SR):
    p=subprocess.run([FF,'-loglevel','error','-i','pipe:0' if isinstance(b,bytes) else b,'-f','s16le','-ac','1','-ar',str(sr),'-'],input=b if isinstance(b,bytes) else None,capture_output=True); return np.frombuffer(p.stdout,dtype=np.int16).astype(np.float32)
sure_ses=lambda k,s,sr=SR: pcm(al(f'https://cdn.mp3quran.net/audio/{k}/{s:03d}.mp3'),sr)
