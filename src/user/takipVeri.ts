import { coz, yer, type Zaman } from './takip';
const DOSYA: Record<string, () => string[]> = {
  'mishary-alafasy/r1': () => require('../../assets/takip/mishary-alafasy.json'), 'abdulbasit-abdulsamad/r3': () => require('../../assets/takip/abdulbasit-abdulsamad.json'), 'mahmoud-husary/r1': () => require('../../assets/takip/mahmoud-husary.json'),
  'muhammad-minshawi/r1': () => require('../../assets/takip/muhammad-minshawi.json'), 'abdulrahman-sudais/r1': () => require('../../assets/takip/abdulrahman-sudais.json'), 'maher-muaiqly/r1': () => require('../../assets/takip/maher-muaiqly.json'), 'saad-ghamdi/r1': () => require('../../assets/takip/saad-ghamdi.json'),
};
let son: { k: string; z: Zaman } | null = null;
export function zamanlar(okuyan: string, sure: number): Zaman { const k = `${okuyan}|${sure}`; if (son?.k !== k) son = { k, z: coz(DOSYA[okuyan]()[sure - 1]) }; return son.z; }
/** Okuyan değişince aynı ayetten sürdürmek için yeni kayıttaki saniye. */
export function ayniAyet(eski: string, yeni: string, sure: number, ms: number) { const a = yer(coz(DOSYA[eski]()[sure - 1]), ms).a; return a > 1 ? coz(DOSYA[yeni]()[sure - 1]).bas[a - 1] / 1000 : 0; }
