import { redirect } from 'next/navigation';

/** /admin lleva directo al panel (o al ingreso si no hay sesión). */
export default function AdminIndex() {
  redirect('/admin/dashboard');
}
