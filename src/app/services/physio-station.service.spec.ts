import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffProfile, StaffRole } from '../core/auth/auth.service';
import {
  STATION_REPOSITORY,
  SessionAlreadyFinalizedError,
  StationRepository,
} from '../core/repositories/station.repository';
import { Appointment, Patient, Therapist } from '../models/clinic.models';
import { Station } from '../models/station.models';
import { ClinicStateService } from './clinic-state.service';
import { PhysioStationService, THERAPY_CATALOG } from './physio-station.service';
import { TherapyTimerService } from './therapy-timer.service';

function makePatient(id = 'pat-1', fullName = 'Carlos Pérez'): Patient {
  return {
    id,
    fullName,
    cedula: 'V-18000001',
    phone: '+58 414 111 2222',
    activePackage: {
      id: 'pkg-1',
      name: 'Paquete 10',
      totalSessions: 10,
      remainingSessions: 6,
      priceUsd: 250,
      purchasedAt: '2026-12-01',
    },
    clinicalAssessment: {
      weightKg: 75,
      heightCm: 175,
      origin: 'Particular',
      medicalDiagnosis: 'Lumbalgia',
      mainSymptom: 'Dolor lumbar',
      affectedZones: [
        { zoneId: 'lumbar', zoneName: 'Lumbar', laterality: 'Bilateral' },
      ],
      updatedAt: '2026-12-01',
    },
  };
}

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 'apt-1',
    patientId: 'pat-1',
    therapistId: 'ther-1',
    date: '2026-12-21',
    time: '09:00',
    durationMinutes: 120,
    type: 'Sesión de terapia',
    therapyType: 'Fisioterapia',
    status: 'Confirmada',
    ...overrides,
  };
}

describe('PhysioStationService', () => {
  let service: PhysioStationService;
  let userSignal: ReturnType<typeof signal<{ id: string } | null>>;
  let roleSignal: ReturnType<typeof signal<StaffRole>>;
  let profileSignal: ReturnType<typeof signal<StaffProfile | null>>;
  let appointmentsSignal: ReturnType<typeof signal<Appointment[]>>;
  let patientsMap: Map<string, Patient>;
  let therapistsList: Therapist[];
  let clinicStateMock: {
    todayIso: string;
    appointments: ReturnType<typeof signal<Appointment[]>>;
    therapists: ReturnType<typeof signal<Therapist[]>>;
    getPatientById: ReturnType<typeof vi.fn>;
    getTherapistById: ReturnType<typeof vi.fn>;
    updateAppointmentStatus: ReturnType<typeof vi.fn>;
    refreshFromRepository: ReturnType<typeof vi.fn>;
  };
  let timerServiceMock: {
    clearPatientTimers: ReturnType<typeof vi.fn>;
    cancelTimer: ReturnType<typeof vi.fn>;
  };
  let stationRepoMock: {
    loadStations: ReturnType<typeof vi.fn>;
    assignStation: ReturnType<typeof vi.fn>;
    releaseStation: ReturnType<typeof vi.fn>;
    saveSessionEvolution: ReturnType<typeof vi.fn>;
    finalizeSessionAtomic: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T09:00:00.000Z'));
    localStorage.clear();

    userSignal = signal<{ id: string } | null>(null);
    roleSignal = signal<StaffRole>('admin');
    profileSignal = signal<StaffProfile | null>({
      id: 'ther-1',
      fullName: 'Lic. Valeria',
      role: 'admin',
      specialty: 'Traumatológica',
      avatarInitials: 'LV',
      isActive: true,
    });

    patientsMap = new Map([
      ['pat-1', makePatient('pat-1', 'Carlos Pérez')],
      ['pat-2', makePatient('pat-2', 'Ana Torres')],
    ]);
    therapistsList = [
      {
        id: 'ther-1',
        fullName: 'Lic. Valeria',
        specialty: 'Traumatológica',
        avatarInitials: 'LV',
      },
      {
        id: 'ther-2',
        fullName: 'Lic. Sofía',
        specialty: 'Deportiva',
        avatarInitials: 'LS',
      },
    ];
    appointmentsSignal = signal<Appointment[]>([
      makeAppointment({ id: 'apt-1', patientId: 'pat-1', therapistId: 'ther-1', time: '10:00' }),
      makeAppointment({ id: 'apt-2', patientId: 'pat-2', therapistId: 'ther-2', time: '09:00' }),
    ]);

    clinicStateMock = {
      todayIso: '2026-12-21',
      appointments: appointmentsSignal,
      therapists: signal(therapistsList),
      getPatientById: vi.fn((id: string) => patientsMap.get(id)),
      getTherapistById: vi.fn((id: string) => therapistsList.find((t) => t.id === id)),
      updateAppointmentStatus: vi.fn().mockResolvedValue({ ok: true }),
      refreshFromRepository: vi.fn().mockResolvedValue(undefined),
    };

    timerServiceMock = {
      clearPatientTimers: vi.fn(),
      cancelTimer: vi.fn(),
    };

    stationRepoMock = {
      loadStations: vi.fn().mockResolvedValue([]),
      assignStation: vi.fn().mockResolvedValue(undefined),
      releaseStation: vi.fn().mockResolvedValue(undefined),
      saveSessionEvolution: vi.fn().mockResolvedValue(undefined),
      finalizeSessionAtomic: vi.fn().mockResolvedValue({
        evolutionId: 'ev-1',
        packageDeducted: true,
      }),
    };

    TestBed.configureTestingModule({
      providers: [
        PhysioStationService,
        { provide: ClinicStateService, useValue: clinicStateMock },
        { provide: TherapyTimerService, useValue: timerServiceMock },
        {
          provide: AuthService,
          useValue: {
            user: userSignal,
            role: roleSignal,
            profile: profileSignal,
          },
        },
        {
          provide: STATION_REPOSITORY,
          useValue: stationRepoMock as unknown as StationRepository,
        },
      ],
    });

    service = TestBed.inject(PhysioStationService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('initializes 6 empty stations and sorts waitingPatients by time respecting therapist filters', () => {
    expect(service.stations().length).toBe(6);
    expect(service.freeStations().length).toBe(6);
    expect(service.occupiedStations().length).toBe(0);

    // Admin sees all waiting patients sorted by time (09:00 before 10:00)
    expect(service.waitingPatients().map((p) => p.id)).toEqual(['pat-2', 'pat-1']);

    // Admin filters by ther-1
    service.adminTherapistFilter.set('ther-1');
    expect(service.waitingPatients().map((p) => p.id)).toEqual(['pat-1']);

    // Non-admin only sees own therapist appointments
    roleSignal.set('fisioterapeuta');
    expect(service.effectiveTherapistFilter()).toBe('ther-1');
    expect(service.waitingPatients().map((p) => p.id)).toEqual(['pat-1']);
  });

  it('assigns an appointment to a station, manages draft therapies, and releases back to waiting', async () => {
    const ok = await service.assignAppointmentToStation('apt-1', 'camilla-1');
    expect(ok).toBe(true);
    expect(service.selectedStationId()).toBe('camilla-1');
    expect(service.occupiedStations().length).toBe(1);
    expect(service.activePatient()?.id).toBe('pat-1');
    expect(clinicStateMock.updateAppointmentStatus).toHaveBeenCalledWith('apt-1', 'En sala');

    // Draft mutations
    service.setPainScale('pat-1', 6);
    service.setMobilityLevel('pat-1', 'Muy limitada');
    service.setClinicalNotes('pat-1', 'Buena tolerancia');

    const tens = THERAPY_CATALOG.find((t) => t.id === 'tens')!;
    const shockwave = THERAPY_CATALOG.find((t) => t.id === 'ondas-choque')!;
    service.addTherapy('pat-1', tens);
    service.addTherapy('pat-1', tens); // duplicate ignored
    expect(service.activeDraft()?.appliedTherapies.length).toBe(1);
    expect(service.hasAdditionalTechSelected()).toBe(false);

    service.addTherapy('pat-1', shockwave, { zone: 'Hombro Der.', parameters: '2500 disparos' });
    expect(service.hasAdditionalTechSelected()).toBe(true);

    service.updateTherapyDetail('pat-1', 'tens', { parameters: '20 min · 80 Hz' });
    expect(
      service.activeDraft()?.appliedTherapies.find((t) => t.optionId === 'tens')?.parameters,
    ).toBe('20 min · 80 Hz');

    const removed = service.removeTherapy('pat-1', 'tens');
    expect(removed?.optionId).toBe('tens');
    expect(timerServiceMock.cancelTimer).toHaveBeenCalledWith('pat-1', 'tens');

    service.restoreTherapy('pat-1', removed!);
    expect(service.activeDraft()?.appliedTherapies.length).toBe(2);

    // Release back to waiting
    const released = await service.releaseActiveStationToWaiting();
    expect(released).toBe(true);
    expect(service.occupiedStations().length).toBe(0);
    expect(service.selectedStationId()).toBeNull();
    expect(clinicStateMock.updateAppointmentStatus).toHaveBeenCalledWith('apt-1', 'Confirmada');
    expect(timerServiceMock.clearPatientTimers).toHaveBeenCalledWith('pat-1');
  });

  it('rolls back station assignment in Supabase if updating appointment status fails', async () => {
    userSignal.set({ id: 'u-1' });
    clinicStateMock.updateAppointmentStatus.mockResolvedValueOnce({
      ok: false,
      error: 'Status update failed',
    });

    const ok = await service.assignAppointmentToStation('apt-1', 'camilla-2');
    expect(ok).toBe(false);
    expect(stationRepoMock.assignStation).toHaveBeenCalledWith('camilla-2', {
      patientId: 'pat-1',
      appointmentId: 'apt-1',
      therapistId: 'ther-1',
    });
    expect(stationRepoMock.releaseStation).toHaveBeenCalledWith('camilla-2');
    expect(service.actionError()).toBe('Status update failed');
  });

  it('moves active patient to a free station and rolls back in Supabase on target assign failure', async () => {
    await service.assignAppointmentToStation('apt-1', 'camilla-1');

    // Local move succeeds
    await service.moveActivePatientToStation('camilla-3');
    expect(service.selectedStationId()).toBe('camilla-3');
    expect(service.stations().find((s) => s.id === 'camilla-1')?.status).toBe('Libre');
    expect(service.stations().find((s) => s.id === 'camilla-3')?.status).toBe('Ocupada');

    // Remote move fails on target assign -> rolls back original station
    userSignal.set({ id: 'u-1' });
    stationRepoMock.releaseStation.mockResolvedValueOnce(undefined);
    stationRepoMock.assignStation
      .mockRejectedValueOnce(new Error('Target occupied'))
      .mockResolvedValueOnce(undefined);

    await service.moveActivePatientToStation('camilla-4');
    expect(stationRepoMock.releaseStation).toHaveBeenCalledWith('camilla-3');
    expect(stationRepoMock.assignStation).toHaveBeenCalledWith('camilla-3', {
      patientId: 'pat-1',
      appointmentId: 'apt-1',
      therapistId: 'ther-1',
    });
    expect(service.actionError()).toBeTruthy();
  });

  it('finalizes active session atomically via Supabase and handles SessionAlreadyFinalizedError idempotently', async () => {
    await service.assignAppointmentToStation('apt-1', 'camilla-1');
    service.setPainScale('pat-1', 3);
    service.setClinicalNotes('pat-1', 'Evolución favorable');

    userSignal.set({ id: 'u-1' });
    const emptyStations: Station[] = service.stations().map((s) => ({
      ...s,
      status: 'Libre',
      patientId: null,
      appointmentId: null,
      therapistId: null,
      therapistName: null,
      startedAtMs: null,
    }));
    stationRepoMock.loadStations.mockResolvedValue(emptyStations);

    const ok = await service.finalizeActiveSession();
    expect(ok).toBe(true);
    expect(stationRepoMock.finalizeSessionAtomic).toHaveBeenCalledWith(
      expect.objectContaining({
        stationId: 'camilla-1',
        appointmentId: 'apt-1',
        patientId: 'pat-1',
        painScale: 3,
      }),
    );
    expect(timerServiceMock.clearPatientTimers).toHaveBeenCalledWith('pat-1');
    expect(service.successMessage()).toContain('finalizada');

    // Concurrency case: SessionAlreadyFinalizedError treated as idempotent success
    await service.assignAppointmentToStation('apt-2', 'camilla-2');
    stationRepoMock.finalizeSessionAtomic.mockRejectedValueOnce(
      new SessionAlreadyFinalizedError(),
    );

    const idempotentOk = await service.finalizeActiveSession();
    expect(idempotentOk).toBe(true);
    expect(service.successMessage()).toContain('ya había sido registrada');
    expect(service.actionError()).toBeNull();
  });

  it('handles startFromAppointment when already in bed or when all stations are occupied', async () => {
    await service.assignAppointmentToStation('apt-1', 'camilla-1');
    service.selectedStationId.set(null);

    await service.startFromAppointment('apt-1');
    expect(service.selectedStationId()).toBe('camilla-1');

    // Fill all 6 stations via refreshStationsFromSupabase
    const allOccupied: Station[] = service.stations().map((s, idx) => ({
      ...s,
      status: 'Ocupada',
      patientId: `pat-x-${idx}`,
      appointmentId: `apt-x-${idx}`,
      therapistId: 'ther-1',
      therapistName: 'Lic. Valeria',
      startedAtMs: Date.now(),
    }));
    stationRepoMock.loadStations.mockResolvedValueOnce(allOccupied);
    await service.refreshStationsFromSupabase();

    await service.startFromAppointment('apt-2');
    expect(service.actionError()).toContain('Todas las camillas están ocupadas');
  });
});
