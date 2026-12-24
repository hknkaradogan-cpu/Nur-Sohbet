#!/usr/bin/env python3
"""assets/meal.json ve assets/takip/*.json dosyalarını üretir.
Girdi klasörü (veri dalı): ham/zaman.json.gz (mp3quran.net ayet zamanları), ham/meal.json.gz (QuranEnc turkish_shahin), son/*.json.gz (kelime zamanları).
Takip biçimi: sure başına bir metin. Ayetler ';' ile ayrılır; her ayet: önceki ayet başına göre fark (36 tabanı, 10 ms) + '.' + her kelime için iki haneli 36 tabanı fark (10 ms)."""
import json,gzip,sys,os,glob
D=sys.argv[1]; L=lambda f: json.load(gzip.open(f)); A='0123456789abcdefghijklmnopqrstuvwxyz'
def b36(n):
    s=''
    while True:
        s=A[n%36]+s; n//=36
        if not n: return s
K=json.load(open('assets/kuran.json')); m=L(D+'/ham/meal.json.gz'); t=next(x for x in m['liste']['translations'] if x['key']=='turkish_shahin'); M=m['meal']['turkish_shahin']
assert [len(s) for s in M]==[len(x['v']) for x in K] and not any(r[3] for s in M for r in s)
json.dump({'surum':t['version'],'v':[[r[2] for r in s] for s in M]},open('assets/meal.json','w'),ensure_ascii=False,separators=(',',':'))
Z=L(D+'/ham/zaman.json.gz')['zaman']; os.makedirs('assets/takip',exist_ok=True)
KW={}
for f in glob.glob(D+'/son/cikti*.json.gz')+glob.glob(D+'/son/[!s]*.json.gz'):
    x=L(f); KW.setdefault(x['k'],x)
# İkinci ölçüm (başka okuyucularla ses hizalama): tek dosyadan taşınan zaman tutmuyorsa bu kullanılır.
IK={}
for f in glob.glob(D+'/denetim/*.json.gz')+glob.glob(D+'/son/sinama*.json.gz'):
    x=L(f); IK.setdefault(x['k'],x)
BIL=('mishary-alafasy/r1','abdulbasit-abdulsamad/r3','mahmoud-husary/r1','muhammad-minshawi/r1'); ort=lambda v: sorted(v)[len(v)//2]
def sec(k,s,a,n):   # (kelime zamanları veya None, kaynak)
    x=KW.get(k); w=x and x['kelime'][s][a-1]; g=x and x['guven'][s][a-1]; w=w if w and len(w)==n else None
    if k not in BIL: return (w,'hizalama') if w and g is not None and g<=220 else (None,'yok')
    y=IK.get(k); v=y and y['kelime'][s][a-1]; q=y and y['guven'][s][a-1]; v=v if v and len(v)==n and q is not None and q<=220 else None
    if k=='mishary-alafasy/r1' and v and q<=150: return v,'hizalama'   # bu okuyucunun tek ayet dosyaları başka bir kayıttan
    if w and g and g>0.3:
        if v and q<=100 and ort([abs(b-c) for b,c in zip(w,v)])>250: return v,'düzeltilen'
        return w,'taşınan'
    return (v,'tamamlanan') if v else (None,'yok')
from collections import Counter
for k in Z:
    out=[]; kl=0; ay=0; nasil=Counter()
    for s in range(114):
        z={r[0]:r for r in Z[k][s]}; on=0; p=[]; sonraki=[z[a+1][1] for a in range(1,len(K[s]['v']))]+[z[len(K[s]['v'])][2]]
        for a in range(1,len(K[s]['v'])+1):
            n=len(K[s]['v'][a-1].split(' ')); ay+=1; w,ne=sec(k,s,a,n); nasil[ne]+=1; iyi=w is not None
            bas=max(0,round((w[0] if iyi else z[a][1])/10)); bas=max(bas,on+(1 if a>1 else 0))
            e=''
            if iyi:
                son=bas; sinir=round(sonraki[a-1]/10)+30
                for y in w[1:]:
                    c=max(son+1,min(round(y/10),max(sinir,son+1))); d=min(1295,c-son); e+=b36(d).rjust(2,'0'); son+=d
                kl+=1
            p.append(b36(bas-on)+('.'+e if iyi else '')); on=bas
        out.append(';'.join(p))
    ad=k.split('/')[0]; json.dump(out,open(f'assets/takip/{ad}.json','w'),separators=(',',':')); print(ad,'ayet',ay,'kelime takibi olan',kl,dict(nasil),os.path.getsize(f'assets/takip/{ad}.json'))
