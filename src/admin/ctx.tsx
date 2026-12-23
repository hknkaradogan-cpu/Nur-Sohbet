import React, { createContext, useContext, useEffect } from 'react';
import { rpc } from '../shared/api';
import { useAuth } from '../shared/auth';
import { useLoad } from '../shared/useLoad';
export type Me = { role: string | null; rank: number; applied: boolean; channels: string[] };
const C = createContext<{ me: Me | null; error: string | null; reload: () => Promise<void> }>({ me: null, error: null, reload: async () => {} });
export const useMe = () => useContext(C);
export function MeProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth(); const id = session?.user.id; const l = useLoad(async () => (id ? await rpc<Me>('staff_me') : null), [id]);
  const { reload } = l; useEffect(() => { const t = setInterval(() => void reload(), 60000); return () => clearInterval(t); }, [reload]);
  return <C.Provider value={{ me: l.data, error: l.error, reload: l.reload }}>{children}</C.Provider>;
}
export const ROL: Record<string, string> = { superadmin: 'Baş yönetici', admin: 'Yönetici', operator: 'Yayın operatörü (DJ)', moderator: 'Moderatör' };
