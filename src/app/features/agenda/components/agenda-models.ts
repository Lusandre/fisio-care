import { AppointmentStatus, Therapist } from '../../../models/clinic.models';

export type CalendarViewType = 'workWeek' | 'timeGridWeek' | 'timeGridDay' | 'dayGridMonth';

export interface CalendarViewOption {
  id: CalendarViewType;
  label: string;
  ariaLabel: string;
}

export const CALENDAR_VIEW_OPTIONS: readonly CalendarViewOption[] = [
  { id: 'workWeek', label: 'L-V', ariaLabel: 'Vista Lunes a Viernes' },
  { id: 'timeGridWeek', label: 'Semana', ariaLabel: 'Vista semanal completa' },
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
  { dot: '#0F766E', bg: '#CCFBF1', border: '#0F766E', text: '#115E59' },
  { dot: '#0284C7', bg: '#E0F2FE', border: '#0284C7', text: '#075985' },
  { dot: '#7C3AED', bg: '#EDE9FE', border: '#7C3AED', text: '#5B21B6' },
  { dot: '#D97706', bg: '#FEF3C7', border: '#D97706', text: '#92400E' },
  { dot: '#E11D48', bg: '#FFE4E6', border: '#E11D48', text: '#9F1239' },
  { dot: '#059669', bg: '#D1FAE5', border: '#059669', text: '#065F46' },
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
  timeRange: string;
  sessionCounter: string | null;
  dotColor: string;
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
