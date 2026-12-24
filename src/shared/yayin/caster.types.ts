export type CastState = { on: boolean; level: number; sent: number; pending: number; weak: boolean; error: string | null; not?: string | null };
export interface Caster { supported: boolean; state(): CastState; subscribe(f: () => void): () => void; start(streamId: string): Promise<void>; stop(): Promise<void> }
