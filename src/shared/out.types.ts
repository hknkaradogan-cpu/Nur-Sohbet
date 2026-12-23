export type OutStatus = { playing: boolean; buffering: boolean; idle: boolean; ended: boolean; error: string | null };
export type Meta = { title: string; artist?: string; artworkUrl?: string };
export interface Out {
  listen(status: (s: OutStatus) => void, tick: () => void): void;
  begin(meta: Meta): Promise<void>; meta(m: Meta): void;
  load(url: string, hls: boolean, startSec: number): void;
  resume(): void; pause(): void; end(): void; volume(v: number): void;
}
