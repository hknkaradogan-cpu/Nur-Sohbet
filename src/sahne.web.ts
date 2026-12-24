import type { ComponentType } from 'react';
/** Adreste ?sahne= varsa uygulama yerine yayın sahnesi açılır (Sahne.tsx). */
export const sahne = (): ComponentType | null => (new URLSearchParams(window.location.search).has('sahne') ? (require('./shared/studyo/Sahne') as { default: ComponentType }).default : null);
