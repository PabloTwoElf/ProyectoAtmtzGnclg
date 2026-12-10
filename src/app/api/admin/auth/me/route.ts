import type { NextRequest } from 'next/server';
import { dataMode } from '@/lib/data-mode';
import { json, readSession } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const session = await readSession(request);
  if (!session) return json({ error: 'Sin sesión' }, 401);
  return json({ user: { name: session.name, email: session.email, role: session.role }, mode: dataMode() });
}
