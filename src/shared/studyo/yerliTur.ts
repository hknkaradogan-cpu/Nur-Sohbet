export type Abone = { remove(): void };
/** Ses mikserinin komutları. Telefonda Kotlin (modules/nur-mikser), tarayıcıda WebAudio (public/ses/mikser.js) aynı komutlarla çalışır; konsolun geri kalanı ortaktır. */
export type Yerli = {
  basla(baslik: string): Promise<void>; durdur(): Promise<void>; calisiyor(): boolean; yayinBasla(bit: number, dilimMs: number): Promise<void>; yayinDurdur(): Promise<void>;
  kanal(ad: string, acik: boolean, ses: number): void; konus(ac: boolean): void; acilSessiz(): void; kisma(acik: boolean, seviye: number): void; algilama(akilli: boolean, hassasiyet: number, atak: number, birak: number, bekle: number): void;
  mikrofonAyari(gurultu: boolean, yankiEngel: boolean, kapi: boolean, otoSes: boolean, yanki: number): void; yerelSes(ses: number): void;
  cal(url: string, kimlik: string, konum: number, oynasin: boolean): void; parcaAdi(ad: string): void; sonraki(url: string | null, kimlik: string | null): void; oynat(ac: boolean): void; git(ms: number): void; sus(): void;
  efekt(ad: string): void; efektSus(): void; kayitBasla(bit: number): Promise<string>; kayitDurdur(): Promise<string | null>; kayitSakla(yol: string, ad: string): Promise<string | null>;
  uygulamaDestek(): boolean; uygulamaAc(): Promise<string | null>; uygulamaKapat(): Promise<void>; pilSerbest(): boolean; pilIste(): Promise<void>; xiaomi(): boolean; pilSayfasi(): Promise<void>; yarimYayin(): string | null;
  /** Canlı hattın yayıncı ucu (sunucu/canli). */ hatAc(url: string, jeton: string): void; hatKapat(): void;
  addListener(ad: string, f: (e: never) => void): Abone;
};
