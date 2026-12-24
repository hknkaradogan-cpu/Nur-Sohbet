/** Tilavette okunan ayetin ve kelimenin yeri. Veriyi scripts/takip-yaz.py üretir; biçim orada anlatılır. */
export type Zaman = { bas: number[]; kelime: (number[] | null)[] };
export function coz(t: string): Zaman {
  let son = 0; const bas: number[] = []; const kelime: (number[] | null)[] = [];
  for (const p of t.split(';')) {
    const [a, w] = p.split('.'); son += parseInt(a, 36); bas.push(son * 10); if (w === undefined) { kelime.push(null); continue; }
    let x = son; const k = [x * 10]; for (let i = 0; i < w.length; i += 2) { x += parseInt(w.slice(i, i + 2), 36); k.push(x * 10); } kelime.push(k);
  }
  return { bas, kelime };
}
const sira = (v: number[], ms: number) => { let a = 0, b = v.length; while (a < b) { const m = (a + b) >> 1; if (v[m] <= ms) a = m + 1; else b = m; } return a; };
/** a: okunan ayet (0: ayet başlamadı, besmele). k: kelimenin sırası, kelime zamanı yoksa -1. */
export function yer(z: Zaman, ms: number): { a: number; k: number } { const a = sira(z.bas, ms); const w = a ? z.kelime[a - 1] : null; return { a, k: w ? Math.max(0, sira(w, ms) - 1) : -1 }; }
