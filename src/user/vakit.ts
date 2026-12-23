import { CalculationMethod, Coordinates, PrayerTimes, Qibla } from 'adhan';
const S = 'Adana,37,35.32;Adıyaman,37.76,38.28;Afyonkarahisar,38.76,30.54;Ağrı,39.72,43.05;Aksaray,38.37,34.03;Amasya,40.65,35.83;Ankara,39.93,32.86;Antalya,36.9,30.7;Ardahan,41.11,42.7;Artvin,41.18,41.82;Aydın,37.85,27.85;Balıkesir,39.65,27.88;Bartın,41.63,32.34;Batman,37.89,41.13;Bayburt,40.26,40.22;Bilecik,40.14,29.98;Bingöl,38.88,40.5;Bitlis,38.4,42.11;Bolu,40.74,31.61;Burdur,37.72,30.29;Bursa,40.19,29.06;Çanakkale,40.15,26.41;Çankırı,40.6,33.61;Çorum,40.55,34.95;Denizli,37.77,29.09;Diyarbakır,37.91,40.23;Düzce,40.84,31.16;Edirne,41.68,26.56;Elazığ,38.68,39.22;Erzincan,39.75,39.49;Erzurum,39.9,41.27;Eskişehir,39.78,30.52;Gaziantep,37.07,37.38;Giresun,40.91,38.39;Gümüşhane,40.46,39.48;Hakkâri,37.57,43.74;Hatay,36.2,36.16;Iğdır,39.92,44.04;Isparta,37.76,30.55;İstanbul,41.01,28.98;İzmir,38.42,27.14;Kahramanmaraş,37.58,36.93;Karabük,41.2,32.62;Karaman,37.18,33.22;Kars,40.6,43.1;Kastamonu,41.38,33.78;Kayseri,38.73,35.48;Kırıkkale,39.84,33.51;Kırklareli,41.73,27.22;Kırşehir,39.15,34.16;Kilis,36.72,37.12;Kocaeli,40.77,29.94;Konya,37.87,32.48;Kütahya,39.42,29.98;Malatya,38.35,38.31;Manisa,38.61,27.43;Mardin,37.31,40.74;Mersin,36.8,34.63;Muğla,37.22,28.36;Muş,38.73,41.49;Nevşehir,38.62,34.71;Niğde,37.97,34.68;Ordu,40.98,37.88;Osmaniye,37.07,36.25;Rize,41.02,40.52;Sakarya,40.77,30.4;Samsun,41.29,36.33;Siirt,37.93,41.94;Sinop,42.03,35.15;Sivas,39.75,37.02;Şanlıurfa,37.16,38.79;Şırnak,37.52,42.46;Tekirdağ,40.98,27.51;Tokat,40.31,36.55;Trabzon,41,39.72;Tunceli,39.11,39.55;Uşak,38.67,29.41;Van,38.49,43.38;Yalova,40.65,29.27;Yozgat,39.82,34.81;Zonguldak,41.45,31.79;Berlin,52.52,13.4;Köln,50.94,6.96;Viyana,48.21,16.37;Amsterdam,52.37,4.9;Brüksel,50.85,4.35;Paris,48.86,2.35;Londra,51.51,-0.13;Lefkoşa,35.19,33.38;Bakü,40.41,49.87;Mekke,21.42,39.83;Medine,24.47,39.61';
export const CITIES = S.split(';').map((x) => { const [n, a, b] = x.split(','); return { n, lat: +a, lon: +b }; });
export type City = (typeof CITIES)[number];
export const cityOf = (n: string) => CITIES.find((x) => x.n === n) ?? CITIES.find((x) => x.n === 'İstanbul')!;
const N = [['İmsak', 'fajr'], ['Güneş', 'sunrise'], ['Öğle', 'dhuhr'], ['İkindi', 'asr'], ['Akşam', 'maghrib'], ['Yatsı', 'isha']] as const;
export type Vakit = { ad: string; at: Date };
export function vakitler(city: City, day = new Date()): Vakit[] {
  const t = new PrayerTimes(new Coordinates(city.lat, city.lon), day, CalculationMethod.Turkey());
  return N.map(([ad, k]) => ({ ad, at: t[k] }));
}
export function sonraki(city: City, now = new Date()): Vakit {
  const y = new Date(now); y.setDate(y.getDate() + 1);
  return vakitler(city, now).find((v) => v.at > now) ?? vakitler(city, y)[0];
}
export const kible = (city: City) => Math.round(Qibla(new Coordinates(city.lat, city.lon)));
export const saat = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const HA = ['Muharrem', 'Safer', 'Rebîülevvel', 'Rebîülâhir', 'Cemâziyelevvel', 'Cemâziyelâhir', 'Receb', 'Şâban', 'Ramazan', 'Şevval', 'Zilkade', 'Zilhicce'];
export function hicri(d = new Date()): string {
  try { const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d); const g = (t: string) => Number(p.find((x) => x.type === t)?.value.replace(/\D/g, ''));
    const m = HA[g('month') - 1]; return m && g('year') < 1600 ? `${g('day')} ${m} ${g('year')}` : ''; } catch { return ''; }
}
