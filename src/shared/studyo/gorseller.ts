import React from 'react';
import { Image, type ImageSourcePropType, type StyleProp, View, type ViewStyle } from 'react-native';
import { fileUrl } from '../config';

type Gorsel = { id: string; kat: string; ad: string; src: ImageSourcePropType };
export const GORSEL_KAT = ['Nur Dini Sohbet', 'Camiler', 'Kâbe', "Kur'an", 'Dua', 'Tesbih, seccade', 'Kandil, Ramazan', 'Ayet, hadis', 'Huzur'] as const;
const g = (id: string, kat: (typeof GORSEL_KAT)[number], ad: string, src: ImageSourcePropType): Gorsel => ({ id, kat, ad, src });
/** Uygulamayla gelen hazır görseller. Dinleyicinin telefonunda da bulunduğu için yayında anında açılır. */
export const GORSELLER: Gorsel[] = [
  g('nur-1', 'Nur Dini Sohbet', 'Göl kenarında cami', require('../../../assets/gorsel/nur-1.webp')), g('nur-2', 'Nur Dini Sohbet', "Rahlede Kur'an", require('../../../assets/gorsel/nur-2.webp')), g('nur-mikrofon', 'Nur Dini Sohbet', 'Yayın mikrofonu', require('../../../assets/gorsel/nur-mikrofon.webp')),
  g('cami-gol', 'Camiler', 'Hilal ve minareler', require('../../../assets/gorsel/cami-gol.webp')), g('cami-gece', 'Camiler', 'Gece camisi', require('../../../assets/gorsel/cami-gece.webp')), g('cami-mor', 'Camiler', 'Akşam vakti cami', require('../../../assets/gorsel/cami-mor.webp')),
  g('kabe-aksam', 'Kâbe', 'Akşam vakti Kâbe', require('../../../assets/gorsel/kabe-aksam.webp')), g('kabe-gece', 'Kâbe', 'Gece Kâbe', require('../../../assets/gorsel/kabe-gece.webp')), g('kabe-safak', 'Kâbe', 'Şafakta Kâbe', require('../../../assets/gorsel/kabe-safak.webp')),
  g('kuran-rahle', "Kur'an", "Rahlede Kur'an-ı Kerim", require('../../../assets/gorsel/kuran-rahle.webp')), g('kuran-gul', "Kur'an", "Kur'an ve güller", require('../../../assets/gorsel/kuran-gul.webp')),
  g('dua-rabbena', 'Dua', 'Rabbenâ duası', require('../../../assets/gorsel/dua-rabbena.webp')), g('dua-ilim', 'Dua', 'İlim duası', require('../../../assets/gorsel/dua-ilim.webp')), g('dua-anababa', 'Dua', 'Anne baba duası', require('../../../assets/gorsel/dua-anababa.webp')),
  g('tesbih', 'Tesbih, seccade', 'Tesbih', require('../../../assets/gorsel/tesbih.webp')), g('seccade', 'Tesbih, seccade', 'Seccade', require('../../../assets/gorsel/seccade.webp')),
  g('kandil', 'Kandil, Ramazan', 'Kandil tebriği', require('../../../assets/gorsel/kandil.webp')), g('ramazan', 'Kandil, Ramazan', 'Ramazan tebriği', require('../../../assets/gorsel/ramazan.webp')), g('cuma', 'Kandil, Ramazan', 'Cuma tebriği', require('../../../assets/gorsel/cuma.webp')), g('fener', 'Kandil, Ramazan', 'Fener', require('../../../assets/gorsel/fener.webp')),
  g('ayet-huzur', 'Ayet, hadis', "Ra'd 28", require('../../../assets/gorsel/ayet-huzur.webp')), g('ayet-kolaylik', 'Ayet, hadis', 'İnşirâh 5', require('../../../assets/gorsel/ayet-kolaylik.webp')), g('hadis-kuran', 'Ayet, hadis', "Kur'an öğreten", require('../../../assets/gorsel/hadis-kuran.webp')), g('hadis-niyet', 'Ayet, hadis', 'Ameller niyetlere göre', require('../../../assets/gorsel/hadis-niyet.webp')),
  g('huzur-deniz', 'Huzur', 'Deniz ve hilal', require('../../../assets/gorsel/huzur-deniz.webp')), g('hilal-cami', 'Huzur', 'Hilal altında cami', require('../../../assets/gorsel/hilal-cami.webp')),
];
export const hazirGorsel = (id: string) => GORSELLER.find((x) => x.id === id) ?? null;
/** Sunucudaki görsel değerini ekranda gösterilecek kaynağa çevirir. Bilinmeyen değer boş döner. */
export function gorselKaynak(x: string | null | undefined): ImageSourcePropType | null {
  if (!x) return null; if (x.startsWith('hazir:')) return hazirGorsel(x.slice(6))?.src ?? null; return { uri: fileUrl('yayin-gorsel', x) };
}
/** 16:9 yayın görseli. Uygulamayla gelen resimlerin kendi boyu düzeni bozmasın diye kutuya oturtulur. */
export const Resim = ({ src, style, etiket }: { src: ImageSourcePropType; style?: StyleProp<ViewStyle>; etiket?: string }) => React.createElement(View, { accessible: !!etiket, accessibilityRole: etiket ? 'image' : undefined, accessibilityLabel: etiket, style: [{ width: '100%', aspectRatio: 16 / 9, overflow: 'hidden', backgroundColor: '#122450' }, style] }, React.createElement(Image, { source: src, resizeMode: 'cover', style: { width: '100%', height: '100%' } }));
