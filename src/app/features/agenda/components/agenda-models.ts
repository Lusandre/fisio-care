import { Appointment, AppointmentStatus, Therapist } from '../../../models/clinic.models';

export type CalendarViewType = 'timeGridWeek' | 'timeGridDay' | 'dayGridMonth';

export interface CalendarViewOption {
  id: CalendarViewType;
  label: string;
  ariaLabel: string;
}

export const CALENDAR_VIEW_OPTIONS: readonly CalendarViewOption[] = [
  { id: 'timeGridWeek', label: 'Semana', ariaLabel: 'Vista semanal' },
  { id: 'timeGridDay', label: 'Día', ariaLabel: 'Vista diaria' },
  { id: 'dayGridMonth', label: 'Mes', ariaLabel: 'Vista mensual' },
];

export const ALL_APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  'Pendiente',
  'Confirmada',
  'En sala',
  'Completada',
  'Cancelada',
  'No asistió',
];

export interface TherapistColorScheme {
  dot: string;
  bg: string;
  border: string;
  text: string;
}

const THERAPIST_PALETTE: readonly TherapistColorScheme[] = [
  {
    dot: 'var(--agenda-th-0-dot)',
    bg: 'var(--agenda-th-0-bg)',
    border: 'var(--agenda-th-0-border)',
    text: 'var(--agenda-th-0-text)',
  },
  {
    dot: 'var(--agenda-th-1-dot)',
    bg: 'var(--agenda-th-1-bg)',
    border: 'var(--agenda-th-1-border)',
    text: 'var(--agenda-th-1-text)',
  },
  {
    dot: 'var(--agenda-th-2-dot)',
    bg: 'var(--agenda-th-2-bg)',
    border: 'var(--agenda-th-2-border)',
    text: 'var(--agenda-th-2-text)',
  },
  {
    dot: 'var(--agenda-th-3-dot)',
    bg: 'var(--agenda-th-3-bg)',
    border: 'var(--agenda-th-3-border)',
    text: 'var(--agenda-th-3-text)',
  },
  {
    dot: 'var(--agenda-th-4-dot)',
    bg: 'var(--agenda-th-4-bg)',
    border: 'var(--agenda-th-4-border)',
    text: 'var(--agenda-th-4-text)',
  },
  {
    dot: 'var(--agenda-th-5-dot)',
    bg: 'var(--agenda-th-5-bg)',
    border: 'var(--agenda-th-5-border)',
    text: 'var(--agenda-th-5-text)',
  },
];

export function getTherapistColor(
  therapistId: string,
  therapists: readonly Therapist[],
): TherapistColorScheme {
  const index = therapists.findIndex((t) => t.id === therapistId);
  const safeIndex = index >= 0 ? index % THERAPIST_PALETTE.length : 0;
  return THERAPIST_PALETTE[safeIndex];
}

export interface AppointmentEventExtendedProps {
  appointmentId: string;
  patientName: string;
  therapistName: string;
  therapistInitials: string;
  status: AppointmentStatus;
  statusDotClass: string;
  isFirstEvaluation: boolean;
  timeRange: string;
  dotColor: string;
}

export function getStatusDotClass(status: AppointmentStatus): string {
  switch (status) {
    case 'Pendiente':
      return 'bg-amber-500';
    case 'Confirmada':
      return 'bg-sky-500';
    case 'En sala':
      return 'bg-teal-600';
    case 'Completada':
      return 'bg-emerald-600';
    case 'No asistió':
      return 'bg-orange-500';
    case 'Cancelada':
      return 'bg-rose-500';
  }
}

export const CLINIC_CLOSE_MINUTES = 16 * 60; // 16:00
export const CLINIC_TOTAL_BEDS = 6;
export const DEFAULT_APPOINTMENT_DURATION_MINUTES = 120;

export function parseTimeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
}

export function getMaxDurationMinutesForStart(time: string): number {
  const startMinutes = parseTimeToMinutes(time);
  return Math.max(30, CLINIC_CLOSE_MINUTES - startMinutes);
}

export function appointmentsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return startA < endB && endA > startB;
}

export function countConcurrentClinicAppointments(
  appointments: readonly Appointment[],
  params: {
    date: string;
    time: string;
    durationMinutes: number;
    excludeAppointmentId?: string;
  },
): number {
  const start = parseTimeToMinutes(params.time);
  const end = start + Math.max(30, params.durationMinutes);
  let count = 0;

  for (const apt of appointments) {
    if (apt.id === params.excludeAppointmentId) continue;
    if (apt.date !== params.date) continue;
    if (apt.status === 'Cancelada' || apt.status === 'No asistió') continue;
    const aptStart = parseTimeToMinutes(apt.time);
    const aptEnd = aptStart + (apt.durationMinutes ?? DEFAULT_APPOINTMENT_DURATION_MINUTES);
    if (appointmentsOverlap(start, end, aptStart, aptEnd)) {
      count++;
    }
  }

  return count;
}

export function formatIsoDateEs(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export const TIME_SLOTS_30MIN: readonly string[] = Array.from({ length: 18 }, (_, idx) => {
  const totalMinutes = 7 * 60 + idx * 30; // 07:00 .. 15:30 (hasta las 16:00)
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
});

export const DURATION_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '60 min' },
  { value: 90, label: '90 min' },
  { value: 120, label: '120 min' },
];

export function addMinutesToTime(time: string, minutesToAdd: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0) + minutesToAdd;
  const clamped = Math.min(Math.max(total, 7 * 60), 16 * 60);
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
