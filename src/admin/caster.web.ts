import type { Caster } from './caster.types';
const s = { on: false, level: 0, sent: 0, pending: 0, weak: false, error: null };
export const caster: Caster = { supported: false, state: () => s, subscribe: () => () => {}, async start() { throw new Error('Mikrofon yayını telefondaki uygulamadan yapılır.'); }, async stop() {} };
