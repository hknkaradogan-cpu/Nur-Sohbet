// Yayın mikserinin tarayıcıdaki hâli. Hesap telefondaki Karistirici.kt ve Dsp.kt ile aynıdır; tests/web-mikser.test.mjs ikisini aynı ölçülerle sınar.
// Tarayıcının ses iş parçacığında (AudioWorklet) çalışır: sayfa meşgulken ses kesilmez.
export const BLOK = 1024;
const sinir = (x, a, b) => Math.max(a, Math.min(b, x));
/** Kaydırıcı yüzdesini kulağa doğal gelen kazanca çevirir: %75 -4 dB, %20 -22 dB. */
export const kazanc = (y) => Math.pow(sinir(y, 0, 100) / 100, 1.6);

class YuksekGecis {
  constructor(SR, f = 85) { const w = 2 * Math.PI * f / SR, al = Math.sin(w) / Math.SQRT2, c = Math.cos(w), a0 = 1 + al; this.b0 = (1 + c) / 2 / a0; this.b1 = -(1 + c) / a0; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0; this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  isle(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b0 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = Math.abs(y) < 1e-15 ? 0 : y; return y; }
}
/** Konuşmanın yoğun olduğu 170-4000 Hz bandı. */
class KonusmaBandi { constructor(SR) { this.y = new YuksekGecis(SR, 170); this.a = this.b = 0; } isle(x) { this.a += (this.y.isle(x) - this.a) * .42; this.b += (this.a - this.b) * .42; return this.b; } }
class Tarak { constructor(n) { this.b = new Float32Array(n); this.i = 0; this.s = 0; } f(x) { const y = this.b[this.i]; this.s = y * .72 + this.s * .28; this.b[this.i] = x + this.s * .84; if (++this.i === this.b.length) this.i = 0; return y; } }
class Gecis { constructor(n) { this.b = new Float32Array(n); this.i = 0; } f(x) { const y = this.b[this.i]; this.b[this.i] = x + y * .5; if (++this.i === this.b.length) this.i = 0; return y - x * .5; } }
class Yanki {
  constructor() { const t = (l) => l.map((n) => new Tarak(Math.floor(n * 1.3))); this.sol = t([1557, 1617, 1491, 1422]); this.sag = t([1580, 1640, 1514, 1445]); this.g1 = [new Gecis(225), new Gecis(556)]; this.g2 = [new Gecis(248), new Gecis(579)]; this.l = this.r = 0; }
  isle(x) { let a = 0, b = 0; for (const t of this.sol) a += t.f(x); for (const t of this.sag) b += t.f(x); for (const t of this.g1) a = t.f(a); for (const t of this.g2) b = t.f(b); this.l = a * .25; this.r = b * .25; }
}
/** Taşmayı önleyen sınırlayıcı. */
class Sinirlayici {
  constructor() { this.g = 1; }
  isle(v, n) { let tepe = 0, g = this.g; for (let i = 0; i < n; i++) { const t = Math.max(Math.abs(v[i * 2]), Math.abs(v[i * 2 + 1])), h = t * g > .92 ? .92 / t : 1; g = h < g ? h : Math.min(1, g + .00004); const a = sinir(v[i * 2] * g, -.98, .98), b = sinir(v[i * 2 + 1] * g, -.98, .98); v[i * 2] = a; v[i * 2 + 1] = b; tepe = Math.max(tepe, Math.abs(a), Math.abs(b)); } this.g = g; return tepe; }
}

const UZUN = 52; // en çok 1,2 saniye gecikme
/** Hoparlörden çıkıp mikrofona kaçan müziği öğrenir; bu ses konuşma sanılmaz. */
export class KacakTahmini {
  constructor(SN) { this.SN = SN; this.x = new Float64Array(UZUN); this.ex = new Float64Array(UZUN); this.exx = new Float64Array(UZUN); this.exy = new Float64Array(UZUN); this.i = 0; this.oran = 0; this.gecikme = 0; this.baslat(); }
  baslat() { this.ex.fill(0); this.exx.fill(0); this.exy.fill(0); this.ey = this.eyy = 0; this.say = 0; this.iz = this.xS = this.yS = 0; }
  isle(calinan, y) {
    const { x, ex, exx, exy } = this; this.i = (this.i + 1) % UZUN; x[this.i] = calinan; const u = 1 - Math.exp(-this.SN / 2.5);
    this.ey += (y - this.ey) * u; this.eyy += (y * y - this.eyy) * u; if (this.say < 100000) this.say++;
    let enIyi = 0, d = -1; const vy = this.eyy - this.ey * this.ey;
    for (let k = 0; k < UZUN; k++) {
      const v = x[(this.i - k + UZUN) % UZUN]; ex[k] += (v - ex[k]) * u; exx[k] += (v * v - exx[k]) * u; exy[k] += (v * y - exy[k]) * u;
      const vx = exx[k] - ex[k] * ex[k], c = exy[k] - ex[k] * this.ey;
      if (c > 0 && vx > 1e-16 && vy > 1e-18 && vx > .06 * ex[k] * ex[k]) { const r = c * c / (vx * vy); if (r > enIyi) { enIyi = r; d = k; } }
    }
    if (d >= 0 && this.say > 60 && enIyi > .55) { const c = exy[d] - ex[d] * this.ey, a = c / (exx[d] - ex[d] * ex[d]); this.oran += (a - this.oran) * .12; this.gecikme = d; }
    else if (calinan < 1e-9) this.oran *= .9999;
    // Mikrofon, kaçan müzikten daha sessiz olamaz: beklenenden sessizse tahmin hemen indirilir (yankı önleyici kaçağı zaten silmiştir).
    this.xS += (x[(this.i - this.gecikme + UZUN) % UZUN] - this.xS) * .15; this.yS += (y - this.yS) * .15;
    if (this.say > 12 && this.xS > 1e-9 && this.oran * this.xS > this.yS * 1.8) this.oran += (this.yS * 1.2 / this.xS - this.oran) * .3;
    let t = 0; for (let k = Math.max(0, this.gecikme - 2); k <= Math.min(UZUN - 1, this.gecikme + 3); k++) t = Math.max(t, x[(this.i - k + UZUN) % UZUN]);
    this.iz = Math.max(t * this.oran, this.iz * .74); return this.iz;
  }
}
/** Konuşma algılama: mikrofonun kazançtan önceki sesine bakar, kazanç kaydırıcısı algılamayı etkilemez. */
export class KonusmaAlgi {
  constructor(SN) { this.hassasiyet = 50; this.kacak = new KacakTahmini(SN); this.duzey = 0; this.esik = .006; this.konusma = false; this.taban = .003; this.ust = 0; }
  baslat() { this.konusma = false; this.ust = 0; this.duzey = 0; this.taban = Math.min(this.taban, .006); this.kacak.baslat(); }
  isle(rms, calinanGuc) {
    const h = sinir(this.hassasiyet, 0, 100); this.duzey = rms; const kac = Math.sqrt(this.kacak.isle(calinanGuc, rms * rms));
    this.taban = sinir(rms < this.taban ? this.taban * .88 + rms * .12 : this.konusma ? Math.min(rms, this.taban * 1.0019) : Math.min(rms, this.taban * 1.0081), .0002, .05);
    const enAz = Math.pow(10, (-24 - .38 * h) / 20), pay = Math.pow(10, (16 - .12 * h) / 20), kpay = Math.pow(10, (6.5 - .05 * h) / 20);
    this.esik = Math.max(enAz, this.taban * pay, kac * kpay);
    if (rms > this.esik) this.ust++; else if (rms < this.esik * .7) this.ust = 0;
    return (this.konusma = this.ust >= 2 || (this.konusma && this.ust > 0));
  }
}

const kanal = (acik, ses) => ({ acik, ses, tepe: 0, g: 0 });
const ILERI = 3, HEDEF = .14, TAVAN = .7;
const tavan = (t) => (t > TAVAN ? TAVAN / t : 1);
/** Beş kanalı tek yayına karıştırır; konuşma sürerken müziği yumuşakça kısar (sidechain). Müzik hiç durmaz, yalnızca düzeyi değişir. */
export class Karistirici {
  constructor(SR) {
    this.SN = BLOK / SR; this.muzik = kanal(true, 90); this.mikrofon = kanal(true, 85); this.uyari = kanal(true, 60); this.ortam = kanal(false, 50); this.efekt = kanal(true, 40);
    this.kisAcik = true; this.kisSeviye = 20; this.akilli = true; this.atak = 150; this.birak = 1000; this.bekle = 800; this.kapi = true; this.otoSes = true; this.yanki = 0;
    this.algi = new KonusmaAlgi(this.SN); this.konus = false; this.konusuyor = false; this.anlik = 90; this.acil = false;
    this.kis = 0; this.gN = kazanc(90); this.gD = kazanc(20); this.gA = 0; this.agc = 1.6; this.guc = HEDEF * HEDEF / 2.56; this.vg = 0; this.sonSes = 1e9;
    this.yg = new YuksekGecis(SR); this.bMik = new KonusmaBandi(SR); this.bYer = new KonusmaBandi(SR); this.yn = new Yanki(); this.sn = new Sinirlayici(); this.gec = new Float32Array(BLOK * ILERI); this.gi = 0; this.tp = new Float32Array(ILERI + 1); this.vl = 1;
  }
  mikSifirla() { this.algi.baslat(); this.vg = 0; this.sonSes = 1e9; this.gec.fill(0); this.tp.fill(0); }
  acilSustur() { this.acil = true; }
  baslat() { this.kis = 0; this.konusuyor = false; this.gN = kazanc(this.muzik.ses); this.gD = kazanc(Math.min(this.muzik.ses, this.kisSeviye)); this.anlik = this.muzik.ses; }
  isle(mus, muzikVar, ses, mikVar, uy, ef, yerel, cik) {
    const { muzik, mikrofon, uyari, ortam, efekt, algi } = this, SN = this.SN; let top = 0, dar = 0, cal = 0, mt = 0;
    if (mikVar) for (let i = 0; i < BLOK; i++) { const x = this.yg.isle(ses[i]); ses[i] = x; top += x * x; const ax = x < 0 ? -x : x; if (ax > mt) mt = ax; const b = this.bMik.isle(x); dar += b * b; if (yerel) { const y = this.bYer.isle(yerel[i]); cal += y * y; } }
    else ses.fill(0);
    if (this.acil) { this.acil = false; this.vg = 0; this.gec.fill(0); ses.fill(0); this.tp.fill(0); mt = 0; }
    const tp = this.tp; for (let j = 0; j < ILERI; j++) tp[j] = tp[j + 1]; tp[ILERI] = mt;
    const rms = Math.sqrt(top / BLOK), konusma = mikVar && algi.isle(Math.sqrt(dar / BLOK), cal / BLOK);
    if (konusma) { this.sonSes = 0; const g = rms * rms; this.guc += (g - this.guc) * (g > this.guc ? .06 : .02); if (this.otoSes) this.agc += (sinir(HEDEF / Math.sqrt(Math.max(this.guc, 1e-7)), .3, 6) - this.agc) * .08; else this.agc = 1; } else this.sonSes += SN * 1000;
    const konusuyor = (this.konusuyor = this.konus && mikVar && (!this.akilli || this.sonSes < this.bekle));
    this.kis = this.kisAcik && konusuyor ? Math.min(1, this.kis + SN * 1000 / Math.max(20, this.atak)) : Math.max(0, this.kis - SN * 1000 / Math.max(50, this.birak));
    const s = this.kis * this.kis * (3 - 2 * this.kis);
    this.gN += (kazanc(muzik.ses) - this.gN) * .4; this.gD += (kazanc(Math.min(muzik.ses, this.kisSeviye)) - this.gD) * .4; this.gA += ((muzik.acik && muzikVar ? 1 : 0) - this.gA) * .45; if (this.gA < .0005) this.gA = 0;
    const d0 = Math.max(this.gD, .0008); let dg = this.gN < .0008 ? this.gN : this.gN * Math.pow(d0 / this.gN, s); if (this.gN >= .0008 && this.kis >= 1 && this.gD < .0009) dg = 0;
    this.anlik = 100 * Math.pow(dg, 1 / 1.6); const hM = this.gA * dg, hU = uyari.acik ? kazanc(uyari.ses) : 0, hE = efekt.acik ? kazanc(efekt.ses) : 0;
    const or = ortam.acik ? kazanc(ortam.ses) * 1.6 : 0, ko = this.konus && mikrofon.acik ? kazanc(mikrofon.ses) * this.agc * 1.35 : 0, hV = !mikVar ? 0 : Math.max(or, !this.kapi || this.sonSes < 420 ? ko : ko * .1);
    const yk = this.yanki / 100, m0 = muzik.g, u0 = uyari.g, e0 = efekt.g, v0 = this.vg; this.vg += (hV - this.vg) * (hV > this.vg ? .7 : .12); muzik.g = hM; uyari.g += (hU - uyari.g) * .5; efekt.g += (hE - efekt.g) * .5;
    // Sesin kendi sınırlayıcısı: 70 ms ilerisini görür, yüksek ses müziği aşağı çekmez
    const vm = Math.max(v0, this.vg), l0 = tavan(tp[0] * vm), hd = Math.min(l0, tavan(tp[1] * vm)), vl0 = Math.min(this.vl, l0), vl = (this.vl = hd < vl0 ? hd : Math.min(hd, vl0 + .05));
    let tM = 0, tV = 0, tU = 0, tE = 0;
    for (let i = 0; i < BLOK; i++) {
      const sg = this.gec[this.gi]; this.gec[this.gi] = ses[i]; if (++this.gi === this.gec.length) this.gi = 0;
      const k = (i + 1) / BLOK, mg = m0 + (hM - m0) * k, v = sg * (v0 + (this.vg - v0) * k) * (vl0 + (vl - vl0) * k), ug = u0 + (uyari.g - u0) * k, fg = e0 + (efekt.g - e0) * k;
      const mL = mus[i * 2] * mg, mR = mus[i * 2 + 1] * mg, u1 = uy[i] * ug, f1 = ef[i] * fg; if (yk > 0) this.yn.isle(v);
      cik[i * 2] = mL + v + u1 + f1 + (yk > 0 ? this.yn.l * yk : 0); cik[i * 2 + 1] = mR + v + u1 + f1 + (yk > 0 ? this.yn.r * yk : 0);
      tM = Math.max(tM, Math.abs(mL), Math.abs(mR)); tV = Math.max(tV, Math.abs(v)); tU = Math.max(tU, Math.abs(u1)); tE = Math.max(tE, Math.abs(f1));
    }
    muzik.tepe = Math.max(muzik.tepe, tM); uyari.tepe = Math.max(uyari.tepe, tU); efekt.tepe = Math.max(efekt.tepe, tE);
    if (this.konus || !ortam.acik) mikrofon.tepe = Math.max(mikrofon.tepe, tV); else ortam.tepe = Math.max(ortam.tepe, tV);
    return this.sn.isle(cik, BLOK);
  }
}

// ---- Tarayıcı bağlantısı -----------------------------------------------------
// Girişler: 0 konsolun müziği, 1 başka sekmenin sesi, 2 mikrofon, 3 efekt, 4 uyarı. Çıkış: yalnızca bu cihazdan duyulan ses. Yayına giden ses ayrıca postayla kodlayıcıya verilir.
if (typeof registerProcessor === 'function') registerProcessor('nur-mikser', class extends AudioWorkletProcessor {
  constructor() {
    super(); const SR = sampleRate, k = (this.k = new Karistirici(SR)); k.baslat(); this.p = 0; this.say = 0; this.tepe = 0; this.algiSon = 1e9; this.uygSes = 1e9; this.mik = false; this.akiyor = false; this.pcm = false; this.yerel = .8; this.kulaklik = false; this.acik = true; this.yk = 0;
    const f = (n) => new Float32Array(n); this.gm = f(BLOK * 2); this.gu = f(BLOK * 2); this.gv = f(BLOK); this.ge = f(BLOK); this.gy = f(BLOK); this.top = f(BLOK * 2); this.ref = f(BLOK); this.cik = f(BLOK * 2); this.yer = f(BLOK * 2);
    this.port.onmessage = ({ data: d }) => {
      if (d.kanal) { const c = k[d.kanal]; c.acik = d.acik; c.ses = d.ses; } else if (d.k) Object.assign(k, d.k); if (d.hassas !== undefined) k.algi.hassasiyet = d.hassas;
      if (d.konus !== undefined) k.konus = d.konus; if (d.mik !== undefined) { this.mik = d.mik; if (d.mik) k.mikSifirla(); } if (d.acil) k.acilSustur(); if (d.akiyor !== undefined) this.akiyor = d.akiyor; if (d.pcm !== undefined) this.pcm = d.pcm; if (d.yerel !== undefined) this.yerel = d.yerel / 100; if (d.kulaklik !== undefined) this.kulaklik = d.kulaklik; if (d.dur) this.acik = false;
    };
  }
  blok() {
    const k = this.k, { gm, gu, gv, ge, gy, top, ref, cik, yer } = this; let uyg = 0;
    for (let i = 0; i < BLOK * 2; i++) { top[i] = gm[i] + gu[i]; const a = Math.abs(gu[i]); if (a > uyg) uyg = a; }
    this.uygSes = uyg > .0003 ? 0 : this.uygSes + 1; const hop = this.mik && !this.kulaklik;
    if (hop) for (let i = 0; i < BLOK; i++) ref[i] = gm[i * 2] * this.yk + gu[i * 2] + (ge[i] * k.efekt.g + gy[i] * k.uyari.g) * this.yerel;
    this.tepe = Math.max(this.tepe, k.isle(top, this.akiyor || uyg > 0 || this.uygSes < 140, gv, this.mik, gy, ge, hop ? ref : null, cik)); this.algiSon = k.algi.konusma ? 0 : this.algiSon + k.SN * 1000;
    // Yayıncının kendi duyduğu ses: başka sekmenin sesi zaten duyulduğu için ona eklenmez. Kulaklık yokken mikrofon açılınca kısılır.
    const h = kazanc(k.anlik) * this.yerel * (k.muzik.acik ? 1 : 0) * (k.konus && !this.kulaklik ? .2 : 1), y0 = this.yk; this.yk = h;
    for (let i = 0; i < BLOK; i++) { const g = y0 + (h - y0) * ((i + 1) / BLOK), e = (ge[i] * k.efekt.g + gy[i] * k.uyari.g) * this.yerel; yer[i * 2] = gm[i * 2] * g + e; yer[i * 2 + 1] = gm[i * 2 + 1] * g + e; }
    if (this.pcm) { const b = cik.slice(); this.port.postMessage({ pcm: b.buffer }, [b.buffer]); }
    if (++this.say % 4 === 0) {
      this.port.postMessage({ olcu: { m: k.muzik.tepe, v: k.mikrofon.tepe, u: k.uyari.tepe, o: k.ortam.tepe, e: k.efekt.tepe, c: this.tepe, anlik: k.anlik, konus: k.konus, acikMik: this.mik, konusuyor: k.konusuyor, algi: this.mik && this.algiSon < 260, ham: this.mik ? k.algi.duzey : 0, esik: k.algi.esik, uygSes: this.uygSes * k.SN * 1000 } });
      for (const a of ['muzik', 'mikrofon', 'uyari', 'ortam', 'efekt']) k[a].tepe = 0; this.tepe = 0;
    }
  }
  process(giris, cikis) {
    const n = 128, p = this.p, al = (g, h, cift) => { const a = g && g[0]; if (!a) { h.fill(0, cift ? p * 2 : p, cift ? (p + n) * 2 : p + n); return; } const b = g[1] || a; if (cift) for (let i = 0; i < n; i++) { h[(p + i) * 2] = a[i]; h[(p + i) * 2 + 1] = b[i]; } else for (let i = 0; i < n; i++) h[p + i] = a[i]; };
    const o = cikis[0]; for (let i = 0; i < n; i++) { o[0][i] = this.yer[(p + i) * 2]; if (o[1]) o[1][i] = this.yer[(p + i) * 2 + 1]; }
    al(giris[0], this.gm, true); al(giris[1], this.gu, true); al(this.mik ? giris[2] : null, this.gv, false); al(giris[3], this.ge, false); al(giris[4], this.gy, false);
    if ((this.p = p + n) >= BLOK) { this.p = 0; this.blok(); } return this.acik;
  }
});
