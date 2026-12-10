import { staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Servicios con precio (para la agenda y los cobros). */
export const GET = staffRoute(async ({ repo }) => ({ services: await repo.listServices() }));
