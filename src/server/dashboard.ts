import type { Repository } from './db';
import { addDays, dayRange, todayInClinic, weekdayOf } from '@/lib/schedule';
import { pregnancyStatus } from '@/lib/medical/obstetrics';
import { ACTIVE_STATUSES, type DashboardData } from '@/lib/medical/types';

/** Lunes de la semana de `date`. */
export function mondayOf(date: string): string {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

export function monthBounds(date: string): { first: string; last: string; nextFirst: string } {
  const [year, month] = date.split('-').map(Number);
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const nextFirst = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
  return { first, last: addDays(nextFirst, -1), nextFirst };
}

export async function buildDashboard(repo: Repository): Promise<DashboardData> {
  const today = todayInClinic();
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const month = monthBounds(today);
  const monthRange = dayRange(month.first, Math.round((Date.parse(month.nextFirst) - Date.parse(month.first)) / 86400000));

  const [weekAgenda, patients, newPatients, prescriptions, charges, pregnant] = await Promise.all([
    repo.listAgenda(dayRange(monday, 7)),
    repo.countPatients(),
    repo.countPatients({ createdFrom: monthRange.from }),
    repo.countPrescriptions(monthRange),
    repo.listCharges({ from: monday < month.first ? monday : month.first, to: sunday > month.last ? sunday : month.last }),
    repo.listPregnant(),
  ]);

  const todayAppointments = weekAgenda.filter((a) => a.clinicDate === today && a.status !== 'CANCELLED');
  const monthCharges = charges.filter((c) => c.chargedOn >= month.first && c.chargedOn <= month.last);
  const sum = (list: typeof charges) => Math.round(list.reduce((total, c) => total + c.amount, 0) * 100) / 100;

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return {
      date,
      appointments: weekAgenda.filter((a) => a.clinicDate === date && a.status !== 'CANCELLED').length,
      income: sum(charges.filter((c) => c.chargedOn === date && c.status === 'PAGADO')),
    };
  });

  const upcomingBirths = pregnant
    .map((p) => {
      const status = pregnancyStatus(p, today);
      return status
        ? { patientId: p.id, name: `${p.firstName} ${p.lastName}`, fpp: status.fpp, weeks: status.weeks, days: status.days }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null && item.fpp >= addDays(today, -14))
    .sort((a, b) => a.fpp.localeCompare(b.fpp))
    .slice(0, 6);

  return {
    today,
    mode: repo.mode,
    kpis: {
      appointmentsToday: todayAppointments.length,
      pendingToday: todayAppointments.filter((a) => a.status === 'PENDING').length,
      patients,
      newPatientsMonth: newPatients,
      incomeMonth: sum(monthCharges.filter((c) => c.status === 'PAGADO')),
      pendingMonth: sum(monthCharges.filter((c) => c.status === 'PENDIENTE')),
      prescriptionsMonth: prescriptions,
    },
    week,
    todayAppointments: todayAppointments.filter((a) => ACTIVE_STATUSES.includes(a.status) || a.status === 'COMPLETED'),
    upcomingBirths,
  };
}
