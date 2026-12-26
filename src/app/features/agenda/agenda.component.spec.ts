import { Signal, WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { EventInput } from '@fullcalendar/core';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffProfile, StaffRole } from '../../core/auth/auth.service';
import { Appointment, AppointmentStatus, Patient, Therapist } from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { PhysioStationService } from '../../services/physio-station.service';
import { AgendaComponent } from './agenda.component';
import { CalendarViewType } from './components/agenda-models';
import { AgendaStatusCounts } from './components/agenda-toolbar/agenda-toolbar.component';

interface TestableAgendaComponent {
  currentView: WritableSignal<CalendarViewType>;
  selectedTherapistId: WritableSignal<string>;
  selectedStatusFilter: WritableSignal<AppointmentStatus | null>;
  searchQuery: WritableSignal<string>;
  visibleRange: WritableSignal<{ start: string; end: string } | null>;
  rescheduleError: WritableSignal<string | null>;
  feedbackMessage: WritableSignal<string | null>;
  lastUndoableMove: WritableSignal<{
    appointmentId: string;
    date: string;
    time: string;
    durationMinutes?: number;
  } | null>;
  isReadOnlySchedule: Signal<boolean>;
  activeInRoomBeds: Signal<number>;
  filteredAppointments: Signal<Appointment[]>;
  visibleAppointments: Signal<Appointment[]>;
  hasActiveFilters: Signal<boolean>;
  statusCounts: Signal<AgendaStatusCounts>;
  calendarEvents: Signal<EventInput[]>;
  toggleStatusFilter(status: AppointmentStatus | null): void;
  clearAllFilters(): void;
  onViewChange(view: CalendarViewType): void;
  openCreateDialog(date?: string, time?: string, duration?: number): void;
  undoLastReschedule(): Promise<void>;
  showFeedback(
    message: string,
    undoMove?: {
      appointmentId: string;
      date: string;
      time: string;
      durationMinutes?: number;
    } | null,
  ): void;
  dismissFeedback(): void;
}

class MockResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

describe('AgendaComponent', () => {
  let fixture: ComponentFixture<AgendaComponent>;
  let component: TestableAgendaComponent;
  let roleSignal: WritableSignal<StaffRole | null>;
  let profileSignal: WritableSignal<StaffProfile | null>;
  let appointmentsSignal: WritableSignal<Appointment[]>;
  let dialogOpenSpy: ReturnType<typeof vi.fn>;
  let rescheduleSpy: ReturnType<typeof vi.fn>;
  let closedSubject: Subject<{ saved?: boolean } | undefined>;

  const therapists: Therapist[] = [
    { id: 't-1', fullName: 'Lcda. Yudleydis León', specialty: 'Trauma', avatarInitials: 'YL' },
    { id: 't-2', fullName: 'Lic. Carlos Ruiz', specialty: 'Deportiva', avatarInitials: 'CR' },
  ];

  const patients: Patient[] = [
    {
      id: 'p-1',
      fullName: 'María González',
      cedula: 'V-12345678',
      documentNumber: '12345678',
      phone: '0414-1234567',
      activePackage: null,
      clinicalAssessment: {
        weightKg: 60,
        heightCm: 165,
        origin: 'Particular',
        medicalDiagnosis: 'Lumbalgia',
        mainSymptom: 'Dolor lumbar',
        affectedZones: [],
        updatedAt: '2026-12-26',
      },
    },
    {
      id: 'p-2',
      fullName: 'José Pérez',
      cedula: 'V-87654321',
      documentNumber: '87654321',
      phone: '0412-7654321',
      activePackage: null,
      clinicalAssessment: {
        weightKg: 75,
        heightCm: 175,
        origin: 'Particular',
        medicalDiagnosis: 'Tendinitis',
        mainSymptom: 'Dolor hombro',
        affectedZones: [],
        updatedAt: '2026-12-26',
      },
    },
  ];

  const initialAppointments: Appointment[] = [
    {
      id: 'apt-1',
      patientId: 'p-1',
      therapistId: 't-1',
      date: '2026-12-28',
      time: '08:00',
      durationMinutes: 60,
      type: 'Primera valoración',
      therapyType: 'Fisioterapia',
      status: 'En sala',
    },
    {
      id: 'apt-2',
      patientId: 'p-2',
      therapistId: 't-2',
      date: '2026-12-28',
      time: '09:00',
      durationMinutes: 60,
      type: 'Sesión de terapia',
      therapyType: 'Láser',
      status: 'Confirmada',
    },
    {
      id: 'apt-3',
      patientId: 'p-1',
      therapistId: 't-1',
      date: '2026-12-29',
      time: '10:00',
      durationMinutes: 60,
      type: 'Sesión de terapia',
      therapyType: 'Fisioterapia',
      status: 'Cancelada',
    },
  ];

  beforeEach(async () => {
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    }

    roleSignal = signal<StaffRole | null>('admin');
    profileSignal = signal<StaffProfile | null>({
      id: 't-1',
      fullName: 'Lcda. Yudleydis León',
      role: 'admin',
      specialty: 'Trauma',
      avatarInitials: 'YL',
      isActive: true,
    });
    appointmentsSignal = signal<Appointment[]>([...initialAppointments]);
    closedSubject = new Subject();
    dialogOpenSpy = vi.fn().mockReturnValue({ closed$: closedSubject.asObservable() });
    rescheduleSpy = vi.fn().mockResolvedValue({ ok: true });

    const stateMock = {
      todayIso: '2026-12-28',
      therapists: signal(therapists).asReadonly(),
      appointments: appointmentsSignal.asReadonly(),
      selectedPatientId: signal<string | null>(null),
      getPatientById: (id: string) => patients.find((p) => p.id === id),
      getTherapistById: (id: string) => therapists.find((t) => t.id === id),
      hasAppointmentConflict: vi.fn().mockReturnValue(false),
      rescheduleAppointment: rescheduleSpy,
    };

    const authMock = {
      role: roleSignal.asReadonly(),
      profile: profileSignal.asReadonly(),
    };

    const stationMock = {
      startFromAppointment: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [AgendaComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
        { provide: ClinicStateService, useValue: stateMock },
        { provide: AuthService, useValue: authMock },
        { provide: PhysioStationService, useValue: stationMock },
        { provide: HlmDialogService, useValue: { open: dialogOpenSpy } },
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(AgendaComponent);
    component = fixture.componentInstance as unknown as TestableAgendaComponent;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create and compute activeInRoomBeds and statusCounts', () => {
    expect(fixture.componentInstance).toBeTruthy();
    component.visibleRange.set({ start: '2026-12-28', end: '2026-12-30' });

    expect(component.isReadOnlySchedule()).toBe(false);
    expect(component.activeInRoomBeds()).toBe(1);
    expect(component.statusCounts()).toEqual({
      total: 3,
      pending: 0,
      confirmed: 1,
      inRoom: 1,
      completed: 0,
      noShow: 0,
      canceled: 1,
    });
  });

  it('should filter appointments by therapist, search query, and status', () => {
    component.visibleRange.set({ start: '2026-12-28', end: '2026-12-30' });

    component.selectedTherapistId.set('t-2');
    expect(component.filteredAppointments().map((a) => a.id)).toEqual(['apt-2']);
    expect(component.hasActiveFilters()).toBe(true);

    component.clearAllFilters();
    expect(component.selectedTherapistId()).toBe('all');
    expect(component.hasActiveFilters()).toBe(false);

    component.searchQuery.set('maria');
    expect(component.filteredAppointments().map((a) => a.id)).toEqual(['apt-1', 'apt-3']);

    component.toggleStatusFilter('En sala');
    expect(component.calendarEvents().map((e) => e.id)).toEqual(['apt-1']);

    component.toggleStatusFilter('En sala');
    expect(component.selectedStatusFilter()).toBeNull();
  });

  it('should restrict schedule to own appointments in read-only therapist role', () => {
    roleSignal.set('fisioterapeuta');
    component.visibleRange.set({ start: '2026-12-28', end: '2026-12-30' });

    expect(component.isReadOnlySchedule()).toBe(true);
    expect(component.filteredAppointments().map((a) => a.id)).toEqual(['apt-1', 'apt-3']);
    expect(component.calendarEvents().every((e) => e.editable === false)).toBe(true);
  });

  it('should open create dialog and show feedback when saved', () => {
    component.openCreateDialog('2026-12-28', '10:00', 60);
    expect(dialogOpenSpy).toHaveBeenCalled();

    closedSubject.next({ saved: true });
    expect(component.feedbackMessage()).toBe('Cita agendada correctamente.');
  });

  it('should undo last reschedule and clear undo state', async () => {
    component.showFeedback('Reprogramada', {
      appointmentId: 'apt-1',
      date: '2026-12-28',
      time: '08:00',
      durationMinutes: 60,
    });

    await component.undoLastReschedule();

    expect(rescheduleSpy).toHaveBeenCalledWith('apt-1', {
      date: '2026-12-28',
      time: '08:00',
      durationMinutes: 60,
    });
    expect(component.lastUndoableMove()).toBeNull();
    expect(component.feedbackMessage()).toContain('08:00');

    component.dismissFeedback();
    expect(component.feedbackMessage()).toBeNull();
  });
});
