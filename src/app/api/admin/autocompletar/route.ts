import { puede } from '@/lib/auth/roles';
import { aprender } from '@/lib/medical/autocompletar';
import { staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Lo que el sistema aprendió de los textos ya guardados: frases por campo (con cuántas veces se usaron)
 * y la dosis habitual de cada medicamento. Solo con sesión del panel.
 */
export const GET = staffRoute(async ({ repo, staff }) => {
  const samples = await repo.listTextSamples();
  // La asistente solo aprende de las fichas (antecedentes), no de consultas ni recetas
  return aprender(puede(staff.role, 'clinica') ? samples : { ...samples, evolutions: [], prescriptions: [] });
});
