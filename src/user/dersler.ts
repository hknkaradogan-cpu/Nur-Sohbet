// Kur'an Öğren içeriği. Metinler ehil bir hoca tarafından gözden geçirilmelidir.
export type Harf = { h: string; ad: string; ses: string; bitisir: boolean; kalin?: boolean };
const x = (h: string, ad: string, ses: string, bitisir = true, kalin = false): Harf => ({ h, ad, ses, bitisir, kalin });
export const HARFLER: Harf[] = [
  x('ا', 'Elif', 'Kendi sesi yoktur, harekesini okutur.', false), x('ب', 'Be', 'Türkçedeki b gibi.'), x('ت', 'Te', 'İnce t.'), x('ث', 'Se', 'Peltek s: dil ucu üst dişlerin ucuna değer.'), x('ج', 'Cim', 'Türkçedeki c gibi.'),
  x('ح', 'Ha', 'Boğazın ortasından, hırıltısız h.'), x('خ', 'Hı', 'Boğazdan, hırıltılı ve kalın h.', true, true), x('د', 'Dal', 'İnce d.', false), x('ذ', 'Zel', 'Peltek z: dil ucu üst dişlerin ucuna değer.', false), x('ر', 'Ra', 'Türkçedeki r; harekesine göre kalın ya da ince.', false),
  x('ز', 'Ze', 'Türkçedeki z gibi.', false), x('س', 'Sin', 'İnce s.'), x('ش', 'Şın', 'Türkçedeki ş gibi.'), x('ص', 'Sad', 'Kalın s.', true, true), x('ض', 'Dad', 'Kalın d; dilin yanı üst azı dişlerine değer.', true, true),
  x('ط', 'Tı', 'Kalın t.', true, true), x('ظ', 'Zı', 'Kalın ve peltek z.', true, true), x('ع', 'Ayn', 'Boğazın ortasından, sıkarak çıkar.'), x('غ', 'Gayn', 'Boğazdan, kalın g ile ğ arası.', true, true), x('ف', 'Fe', 'Türkçedeki f gibi.'),
  x('ق', 'Kaf', 'Dil kökünden, kalın k.', true, true), x('ك', 'Kef', 'İnce k.'), x('ل', 'Lam', 'İnce l.'), x('م', 'Mim', 'Türkçedeki m gibi.'), x('ن', 'Nun', 'Türkçedeki n gibi.'), x('و', 'Vav', 'Dudaklar yuvarlanarak v.', false), x('ه', 'He', 'Göğüsten, hafif h.'), x('ي', 'Ye', 'Türkçedeki y gibi.'),
];
const Z = '\u0640'; // tatvil: harfin bitişik biçimini gösterir
export const sekiller = (h: Harf) => [{ ad: 'Yalnız', v: h.h }, ...(h.bitisir ? [{ ad: 'Başta', v: h.h + Z }, { ad: 'Ortada', v: Z + h.h + Z }] : []), { ad: 'Sonda', v: Z + h.h }];

export type Kart = { a: string; o: string; n?: string };
export type Ders = { key: string; baslik: string; ozet: string; anlatim: string[]; harfler?: Harf[]; kartlar: Kart[] };
const U = '\u064e', E = '\u0650', O = '\u064f', AN = '\u064b', IN = '\u064d', UN = '\u064c', SK = '\u0652', SD = '\u0651';
const ince: [string, string][] = [['ب', 'b'], ['ت', 't'], ['ج', 'c'], ['د', 'd'], ['س', 's'], ['ش', 'ş'], ['ف', 'f'], ['ك', 'k'], ['ل', 'l'], ['م', 'm'], ['ن', 'n'], ['ي', 'y']];
const kalin: [string, string][] = [['ص', 's'], ['ط', 't'], ['غ', 'g'], ['ق', 'k']];
const hepsi = (f: (h: string, l: string, k: boolean) => Kart[]) => [...ince.flatMap(([h, l]) => f(h, l, false)), ...kalin.flatMap(([h, l]) => f(h, l, true))];
const grup = (a: number, b: number) => HARFLER.slice(a, b);
const harfDersi = (n: number, a: number, b: number): Ders => ({ key: `harf-${n}`, baslik: `Harfler ${n}`, ozet: `${HARFLER[a].ad} ile ${HARFLER[b - 1].ad} arası`, harfler: grup(a, b), kartlar: grup(a, b).map((h) => ({ a: h.h, o: h.ad })),
  anlatim: ["Kur'an harfleri sağdan sola yazılır. Bir harf; kelimenin başında, ortasında ve sonunda farklı görünebilir.", 'Harfe dokunarak yazılış şekillerini gör ve sesini dinle.'] });
export const DERSLER: Ders[] = [
  harfDersi(1, 0, 10), harfDersi(2, 10, 19), harfDersi(3, 19, 28),
  { key: 'ustun', baslik: 'Üstün', ozet: 'Harfin üstündeki eğik çizgi: e / a', anlatim: ['Üstün, harfin üstüne konur. İnce harfleri “e”, kalın harfleri “a” sesiyle okutur.', 'Örnek: be, te, se; ama kalınlarda sa, ta, ka.'], kartlar: hepsi((h, l, k) => [{ a: h + U, o: l + (k ? 'a' : 'e'), n: k ? 'kalın' : undefined }]) },
  { key: 'esre', baslik: 'Esre', ozet: 'Harfin altındaki eğik çizgi: i / ı', anlatim: ['Esre, harfin altına konur. İnce harfleri “i”, kalın harfleri “ı”ya yakın okutur.'], kartlar: hepsi((h, l, k) => [{ a: h + E, o: l + (k ? 'ı' : 'i'), n: k ? 'kalın' : undefined }]) },
  { key: 'otre', baslik: 'Ötre', ozet: 'Harfin üstündeki küçük vav: ü / u', anlatim: ['Ötre, harfin üstüne konan küçük vav biçimidir. İnce harfleri “ü”, kalın harfleri “u” sesiyle okutur.'], kartlar: hepsi((h, l, k) => [{ a: h + O, o: l + (k ? 'u' : 'ü'), n: k ? 'kalın' : undefined }]) },
  { key: 'tenvin', baslik: 'Tenvin', ozet: 'İki üstün, iki esre, iki ötre', anlatim: ['Tenvin, kelime sonunda harekenin çift yazılmasıdır ve sona “n” sesi ekler.', 'İki üstün: en / an. İki esre: in / ın. İki ötre: ün / un.'], kartlar: [['ب', 'b'], ['د', 'd'], ['م', 'm'], ['ن', 'n']].flatMap(([h, l]) => [{ a: h + AN, o: l + 'en' }, { a: h + IN, o: l + 'in' }, { a: h + UN, o: l + 'ün' }]) },
  { key: 'cezm', baslik: 'Cezm (sükûn)', ozet: 'Harfi harekesiz okutur', anlatim: ['Cezm, harfin üstündeki küçük yuvarlaktır. Harf harekesizdir ve kendinden önceki harfe bağlanarak okunur.', 'Örnek: mim üstün, nun cezm: men.'], kartlar: [{ a: 'مَنْ', o: 'men' }, { a: 'مِنْ', o: 'min' }, { a: 'كُنْ', o: 'kün' }, { a: 'قُلْ', o: 'kul' }, { a: 'لَمْ', o: 'lem' }, { a: 'هُمْ', o: 'hüm' }, { a: 'كَمْ', o: 'kem' }, { a: 'بَلْ', o: 'bel' }] },
  { key: 'sedde', baslik: 'Şedde', ozet: 'Harfi iki kez okutur', anlatim: ['Şedde, harfin üstündeki küçük “w” biçimidir. Harf önce cezmli, sonra harekeli gibi iki kez okunur.', 'Örnek: rab-be.'], kartlar: [{ a: `رَب${SD}${U}`, o: 'rabbe' }, { a: `إِن${SD}${U}`, o: 'inne' }, { a: `ثُم${SD}${U}`, o: 'sümme' }, { a: `كُل${SD}${O}`, o: 'küllü' }, { a: `أَن${SD}${U}`, o: 'enne' }, { a: `مِم${SD}${U}`, o: 'mimme' }] },
  { key: 'med', baslik: 'Uzatma (med)', ozet: 'Elif, vav ve ye ile uzatma', anlatim: ['Üstünden sonra gelen harekesiz elif, ötreden sonra gelen cezmli vav, esreden sonra gelen cezmli ye sesi uzatır.', 'Uzatma, bir elif miktarıdır: bir parmak kaldırıp indirecek kadar.'], kartlar: [{ a: 'بَا', o: 'bâ' }, { a: 'بُو', o: 'bû' }, { a: 'بِي', o: 'bî' }, { a: 'نَا', o: 'nâ' }, { a: 'نُو', o: 'nû' }, { a: 'فِي', o: 'fî' }, { a: 'قَالَ', o: 'kâle' }, { a: 'يَقُولُ', o: 'yekûlü' }, { a: 'قِيلَ', o: 'kîle' }] },
  { key: 'kelime', baslik: 'Kelime okuma', ozet: "Kur'an'dan sık geçen kelimeler", anlatim: ["Öğrendiklerini birleştir. Bu kelimeler Kur'an-ı Kerim'de sık geçer."], kartlar: [{ a: 'رَبِّ', o: 'rabbi', n: 'Rabbim' }, { a: 'كِتَابٌ', o: 'kitâbün', n: 'kitap' }, { a: 'نُورٌ', o: 'nûrun', n: 'nur, ışık' }, { a: 'يَوْمٌ', o: 'yevmün', n: 'gün' }, { a: 'خَيْرٌ', o: 'hayrun', n: 'hayır, daha iyi' }, { a: 'قَلْبٌ', o: 'kalbün', n: 'kalp' }, { a: 'عِلْمٌ', o: 'ilmün', n: 'ilim' }, { a: 'صَبْرٌ', o: 'sabrun', n: 'sabır' }, { a: 'رَحْمَةٌ', o: 'rahmetün', n: 'rahmet' }] },
  { key: 'tecvid', baslik: 'Tecvide giriş', ozet: 'Kalkale, izhar, ihfa, iklab', anlatim: ['Tecvid, harfleri hakkını vererek okumaktır.', 'Kalkale: ق ط ب ج د harfleri cezmli olunca ses hafifçe titretilir.', 'İzhar: cezmli nun ya da tenvinden sonra ا ح خ ع غ ه gelirse nun açıkça okunur.', 'İklab: cezmli nun ya da tenvinden sonra ب gelirse nun, mim sesine döner ve genizden tutulur.', 'İdgam: cezmli nun ya da tenvinden sonra ي ر م ل و ن gelirse nun, sonraki harfe katılır.', 'İhfa: kalan on beş harfte nun, izhar ile idgam arası, genizden gizlenerek okunur.', 'Bu kuralların uygulaması kulaktan öğrenilir: bir hocayla çalış ve tilaveti dinle.'], kartlar: [{ a: 'ق ط ب ج د', o: 'Kalkale harfleri' }, { a: 'ا ح خ ع غ ه', o: 'İzhar harfleri' }, { a: 'ب', o: 'İklab harfi' }, { a: 'ي ر م ل و ن', o: 'İdgam harfleri' }] },
];
export const KISA_SURELER = [1, 112, 113, 114, 111, 110, 109, 108, 107, 106, 105, 103];
export function sinav(d: Ders, n = 8): { soru: Kart; secenek: string[] }[] {
  const mix = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  return mix(d.kartlar).slice(0, n).map((soru) => ({ soru, secenek: mix([soru.o, ...mix([...new Set(d.kartlar.map((k) => k.o))].filter((o) => o !== soru.o)).slice(0, 3)]) }));
}
