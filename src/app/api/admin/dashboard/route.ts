import { buildDashboard } from '@/server/dashboard';
import { staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = staffRoute(async ({ repo }) => buildDashboard(repo));
