'use client';

/** La cuenta que usa el panel, disponible en cualquier pantalla (rol, nombre y permisos). */
import { createContext, useContext } from 'react';
import { puede, type Permiso, type StaffRole } from '@/lib/auth/roles';

export interface ShellUser {
  name: string;
  email: string;
  role: StaffRole;
  mustChangePassword?: boolean;
}

const SesionContext = createContext<ShellUser | null>(null);
export const SesionProvider = SesionContext.Provider;

export function useSesion() {
  const user = useContext(SesionContext);
  return {
    user,
    puede: (permiso: Permiso) => puede(user?.role, permiso),
  };
}
