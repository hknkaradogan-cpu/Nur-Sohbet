export type OutStatus = { playing: boolean; buffering: boolean; idle: boolean; ended: boolean; error: string | null };
export type Meta = { title: string; artist?: string; artworkUrl?: string };
export interface Out {
  listen(status: (s: OutStatus) => void, tick: () => void): void;
  begin(meta: Meta): Promise<void>; meta(m: Meta): void;
  load(url: string, hls: boolean, startSec: number): void;
  /** Canlı yayın: önce canlı hattan (bir saniye civarı gecikme), kurulamazsa kendiliğinden eski yoldan (HLS) çalar. */
  canli(hat: string | null, hls: string): void; /** Canlı yayın şu an eski yoldan mı geliyor? */ yedekte(): boolean;
  resume(): void; pause(): void; end(): void; volume(v: number): void;
}
