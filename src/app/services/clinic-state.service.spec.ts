import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffProfile } from '../core/auth/auth.service';
import { ErrorNotificationService } from '../core/errors/error-notification.service';
import {
  CLINIC_REPOSITORY,
  ClinicRepository,
} from '../core/repositories/clinic.repository';
import { createInitialClinicState } from '../data/mock-clinic.data';
import {
  Appointment,
  ClinicPersistedState,
  Patient,
  PaymentRecord,
} from '../models/clinic.models';
import { ClinicStateService } from './clinic-state.service';

function makePatient(overrides: Partial<Patient> = {}): Patient {
  return {
    id: 'pat-1',
    profileStatus: 'complete',
    fullName: 'María González',
    isMinorWithoutId: false,
    documentType: 'V',
    documentNumber: '19482310',
    cedula: 'V-19482310',
    phone: '+58 414 555 1284',
    activePackage: {
      id: 'pkg-1',
      name: 'Paquete 10 sesiones',
      totalSessions: 10,
      remainingSessions: 5,
      priceUsd: 250,
      purchasedAt: '2026-12-01',
    },
    clinicalAssessment: {
      weightKg: 65,
      heightCm: 165,
      origin: 'Particular',
      medicalDiagnosis: 'Post-op LCA',
      mainSymptom: 'Dolor rodilla',
      affectedZones: [],
      updatedAt: '2026-12-01',
    },
    ...overrides,
  };
}

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 'apt-1',
    patientId: 'pat-1',
    therapistId: 'ther-1',
    date: '2026-12-21', // Monday
    time: '09:00',
    durationMinutes: 120,
    type: 'Sesión de terapia',
    therapyType: 'Fisioterapia',
    status: 'Pendiente',
    packageDeducted: false,
    ...overrides,
  };
}

describe('ClinicStateService', () => {
  let service: ClinicStateService;
  let userSignal: ReturnType<typeof signal<{ id: string } | null>>;
  let isAuthenticatedSignal: ReturnType<typeof signal<boolean>>;
  let profileSignal: ReturnType<typeof signal<StaffProfile | null>>;
  let notifySpy: ReturnType<typeof vi.fn>;
  let repoMock: {
    loadSnapshot: ReturnType<typeof vi.fn>;
    getLatestExchangeRate: ReturnType<typeof vi.fn>;
    insertManualExchangeRate: ReturnType<typeof vi.fn>;
    createAppointment: ReturnType<typeof vi.fn>;
    updateAppointmentStatus: ReturnType<typeof vi.fn>;
    rescheduleAppointment: ReturnType<typeof vi.fn>;
    updateAppointment: ReturnType<typeof vi.fn>;
    createPatient: ReturnType<typeof vi.fn>;
    completePatientProfile: ReturnType<typeof vi.fn>;
    updatePatientBasicInfo: ReturnType<typeof vi.fn>;
    recordPayment: ReturnType<typeof vi.fn>;
    voidPayment: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    localStorage.clear();
    userSignal = signal<{ id: string } | null>(null);
    isAuthenticatedSignal = signal(false);
    profileSignal = signal<StaffProfile | null>(null);
    notifySpy = vi.fn();

    repoMock = {
      loadSnapshot: vi.fn(),
      getLatestExchangeRate: vi.fn().mockResolvedValue(null),
      insertManualExchangeRate: vi.fn(),
      createAppointment: vi.fn(),
      updateAppointmentStatus: vi.fn().mockResolvedValue({ packageDeducted: false }),
      rescheduleAppointment: vi.fn(),
      updateAppointment: vi.fn(),
      createPatient: vi.fn(),
      completePatientProfile: vi.fn().mockResolvedValue(makePatient()),
      updatePatientBasicInfo: vi.fn(),
      recordPayment: vi.fn(),
      voidPayment: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        ClinicStateService,
        { provide: CLINIC_REPOSITORY, useValue: repoMock as unknown as ClinicRepository },
        {
          provide: AuthService,
          useValue: {
            user: userSignal,
            isAuthenticated: isAuthenticatedSignal,
            profile: profileSignal,
          },
        },
        {
          provide: ErrorNotificationService,
          useValue: { notify: notifySpy },
        },
      ],
    });

    service = TestBed.inject(ClinicStateService);
  });

  it('loads full snapshot from repository and falls back to latest BCV rate on error', async () => {
    const snapshot: ClinicPersistedState = {
      ...createInitialClinicState(),
      patients: [makePatient()],
      appointments: [makeAppointment()],
      evolutions: [],
      payments: [],
      bcvRate: 52.5,
      bcvSource: 'dolarapi',
    };
    repoMock.loadSnapshot.mockResolvedValueOnce(snapshot);

    await service.refreshFromRepository();
    expect(service.patients().length).toBe(1);
    expect(service.bcvRate()).toBe(52.5);

    repoMock.loadSnapshot.mockRejectedValueOnce(new Error('Snapshot failed'));
    repoMock.getLatestExchangeRate.mockResolvedValueOnce({
      rate: 55.12,
      recordedAt: '2026-12-20T12:00:00Z',
      source: 'manual',
    });

    await service.refreshFromRepository();
    expect(service.bcvRate()).toBe(55.12);
    expect(service.bcvSource()).toBe('manual');
  });

  it('validates and updates manual BCV rate locally and via repository', async () => {
    expect(await service.updateManualBcvRate(0)).toBe(false);
    expect(await service.updateManualBcvRate(-10)).toBe(false);
    expect(await service.updateManualBcvRate(Number.NaN)).toBe(false);

    // Local update when unauthenticated
    const okLocal = await service.updateManualBcvRate(48.12346);
    expect(okLocal).toBe(true);
    expect(service.bcvRate()).toBe(48.1235);
    expect(service.bcvSource()).toBe('manual');

    // Remote update when authenticated
    userSignal.set({ id: 'u-1' });
    repoMock.insertManualExchangeRate.mockResolvedValueOnce({
      rate: 51.25,
      recordedAt: '2026-12-20T15:00:00Z',
      source: 'manual',
    });
    const okRemote = await service.updateManualBcvRate(51.25);
    expect(okRemote).toBe(true);
    expect(service.bcvRate()).toBe(51.25);

    repoMock.insertManualExchangeRate.mockRejectedValueOnce(new Error('DB error'));
    const failedRemote = await service.updateManualBcvRate(60);
    expect(failedRemote).toBe(false);
    expect(notifySpy).toHaveBeenCalled();
  });

  it('rejects weekend appointments and detects exact-time therapist conflicts', async () => {
    // 2026-12-20 is Sunday
    const weekendRes = await service.addAppointment({
      patientId: 'pat-1',
      therapistId: 'ther-1',
      date: '2026-12-20',
      time: '09:00',
      type: 'Sesión de terapia',
      therapyType: 'Fisioterapia',
    });
    expect(weekendRes.ok).toBe(false);
    expect(weekendRes.error).toContain('lunes a viernes');

    // 2026-12-21 is Monday
    const mondayRes = await service.addAppointment({
      patientId: 'pat-1',
      therapistId: 'ther-1',
      date: '2026-12-21',
      time: '09:00',
      type: 'Sesión de terapia',
      therapyType: 'Fisioterapia',
    });
    expect(mondayRes.ok).toBe(true);
    const createdId = mondayRes.appointment!.id;

    // Exact same therapist + date + time -> conflict
    expect(
      service.hasAppointmentConflict({
        therapistId: 'ther-1',
        date: '2026-12-21',
        time: '09:00',
      }),
    ).toBe(true);

    // Excluding self -> no conflict
    expect(
      service.hasAppointmentConflict({
        therapistId: 'ther-1',
        date: '2026-12-21',
        time: '09:00',
        excludeAppointmentId: createdId,
      }),
    ).toBe(false);

    // Partial overlap (09:30) is allowed
    expect(
      service.hasAppointmentConflict({
        therapistId: 'ther-1',
        date: '2026-12-21',
        time: '09:30',
      }),
    ).toBe(false);

    // Cancelled appointment does not cause conflict
    await service.updateAppointmentStatus(createdId, 'Cancelada');
    expect(
      service.hasAppointmentConflict({
        therapistId: 'ther-1',
        date: '2026-12-21',
        time: '09:00',
      }),
    ).toBe(false);
  });

  it('deducts package session only once when appointment transitions to Completada or No asistió', async () => {
    repoMock.loadSnapshot.mockResolvedValueOnce({
      ...createInitialClinicState(),
      patients: [makePatient()],
      appointments: [makeAppointment({ id: 'apt-1', status: 'Confirmada' })],
      evolutions: [],
      payments: [],
    });
    await service.refreshFromRepository();

    await service.updateAppointmentStatus('apt-1', 'Completada');
    expect(service.getPatientById('pat-1')?.activePackage?.remainingSessions).toBe(4);

    // Changing status again must NOT double-deduct
    await service.updateAppointmentStatus('apt-1', 'No asistió');
    expect(service.getPatientById('pat-1')?.activePackage?.remainingSessions).toBe(4);
  });

  it('validates duration and weekday when rescheduling appointments', async () => {
    const added = await service.addAppointment({
      patientId: 'pat-1',
      therapistId: 'ther-1',
      date: '2026-12-21',
      time: '09:00',
      type: 'Sesión de terapia',
      therapyType: 'Fisioterapia',
    });
    const id = added.appointment!.id;

    expect((await service.rescheduleAppointment('missing', { date: '2026-12-22', time: '10:00' })).ok).toBe(false);
    expect((await service.rescheduleAppointment(id, { date: '2026-12-20', time: '10:00' })).ok).toBe(false);
    expect((await service.rescheduleAppointment(id, { date: '2026-12-22', time: '10:00', durationMinutes: 15 })).ok).toBe(false);
    expect((await service.rescheduleAppointment(id, { date: '2026-12-22', time: '10:00', durationMinutes: 300 })).ok).toBe(false);

    const ok = await service.rescheduleAppointment(id, {
      date: '2026-12-22',
      time: '11:00',
      durationMinutes: 90,
    });
    expect(ok.ok).toBe(true);
    const updated = service.appointments().find((a) => a.id === id);
    expect(updated?.date).toBe('2026-12-22');
    expect(updated?.time).toBe('11:00');
    expect(updated?.durationMinutes).toBe(90);
  });

  it('creates adult and minor patients and rejects duplicate cedulas', async () => {
    const adultRes = await service.quickCreatePatient({
      fullName: '  Pedro Gómez  ',
      isMinorWithoutId: false,
      documentType: 'V',
      documentNumber: '12.345.678',
      phone: '+58 412 000 1111',
    });
    expect(adultRes.patient?.cedula).toBe('V-12345678');

    const dupRes = await service.quickCreatePatient({
      fullName: 'Otro Pedro',
      isMinorWithoutId: false,
      documentType: 'V',
      documentNumber: '12345678',
      phone: '+58 412 999 8888',
    });
    expect(dupRes.error).toContain('Ya existe un paciente');

    const minorRes = await service.quickCreatePatient({
      fullName: 'Sofía Gómez',
      isMinorWithoutId: true,
      representativeName: 'Pedro Gómez',
      representativeDocumentType: 'V',
      representativeDocumentNumber: '12.345.678',
      phone: '+58 412 000 1111',
    });
    expect(minorRes.patient?.cedula).toBe('Menor (Rep. V-12345678)');
    expect(minorRes.patient?.isMinorWithoutId).toBe(true);
  });

  it('upserts patient from history matching by normalized cedula or phone', async () => {
    repoMock.loadSnapshot.mockResolvedValueOnce({
      ...createInitialClinicState(),
      patients: [makePatient({ id: 'pat-1', cedula: 'V-19482310', phone: '04145551284', profileStatus: 'quick' })],
      appointments: [],
      evolutions: [],
      payments: [],
    });
    await service.refreshFromRepository();

    const updated = service.upsertPatientFromHistory({
      fullName: 'María González Actualizada',
      cedula: 'V-19.482.310',
      phone: '+58 414 555 1284',
      birthDate: '1991-03-14',
      occupation: 'Contadora',
      address: 'Chacao',
      medicalDiagnosis: 'Tendinitis',
      mainSymptom: 'Dolor al caminar',
      affectedZoneLabels: ['Rodilla Der.', 'Hombro Izq.'],
    });

    expect(updated.id).toBe('pat-1');
    expect(updated.profileStatus).toBe('complete');
    expect(updated.clinicalAssessment.affectedZones[0].laterality).toBe('Derecha');
    expect(updated.clinicalAssessment.affectedZones[1].laterality).toBe('Izquierda');
    expect(service.patients().length).toBe(1);
  });

  it('tracks multicurrency totals, split payments, budget totals, voided exclusions, and patient balances', async () => {
    repoMock.loadSnapshot.mockResolvedValueOnce({
      ...createInitialClinicState(),
      patients: [makePatient({ id: 'pat-1' })],
      appointments: [],
      evolutions: [
        {
          id: 'ev-1',
          patientId: 'pat-1',
          therapistId: 'ther-1',
          date: service.todayIso,
          painScale: 4,
          mobilityLevel: 'Moderada',
          mobilityNotes: '',
          clinicalNotes: 'Sesión 1',
          homeRoutine: [],
          appliedTherapies: [
            {
              optionId: 'ondas-choque',
              name: 'Ondas de Choque',
              category: 'Alta Tecnología',
              hasAdditionalCharge: true,
              zone: 'Hombro',
              parameters: '2000',
            },
          ],
        },
      ],
      payments: [],
      bcvRate: 50,
    });
    await service.refreshFromRepository();

    // Split payment: $40 USD + Bs 1000 ($20 USD at rate 50) = $60 total, 2 sessions + 2 Ondas de Choque
    const splitPay: PaymentRecord = await service.addPayment({
      patientId: 'pat-1',
      budgetId: 'bud-1',
      concept: 'Sesiones + Ondas',
      conceptType: 'Sesiones + Adicionales',
      sessionsCount: 2,
      lineItems: [
        { id: 'l1', description: 'Sesiones', quantity: 2, unitPriceUsd: 30, kind: 'session' },
        { id: 'l2', description: 'Onda de Choque', quantity: 2, unitPriceUsd: 80, kind: 'extra' },
      ],
      paymentSplits: [
        {
          id: 'sp-1',
          methodId: 'zelle',
          methodName: 'Zelle',
          currency: 'USD',
          amountUsd: 40,
          amountBs: 0,
        },
        {
          id: 'sp-2',
          methodId: 'pago-movil',
          methodName: 'Pago Móvil',
          currency: 'Bs',
          amountUsd: 20,
          amountBs: 1000,
        },
      ],
      methodId: 'mixto',
      methodName: 'Mixto',
      currency: 'USD',
      amountUsd: 60,
      amountBs: 3000,
      exchangeRate: 50,
    });

    expect(service.todayUsdTotal()).toBe(40);
    expect(service.todayBsTotal()).toBe(1000);
    expect(service.paidByBudgetId().get('bud-1')).toBe(60);

    const balance = service.getPatientBalance('pat-1');
    expect(balance.sessionsPaid).toBe(2);
    expect(balance.sessionsUsed).toBe(1);
    expect(balance.sessionsBalance).toBe(1);
    expect(balance.extras[0]?.paid).toBe(2);
    expect(balance.extras[0]?.used).toBe(1);
    expect(balance.extras[0]?.balance).toBe(1);
    expect(balance.hasPositiveBalance).toBe(true);

    // Reject short void reason
    expect((await service.voidPayment(splitPay.id, 'no')).ok).toBe(false);

    // Void payment -> excluded from totals, budget map, and patient balance
    const voidRes = await service.voidPayment(splitPay.id, 'Error de monto');
    expect(voidRes.ok).toBe(true);
    expect(service.todayUsdTotal()).toBe(0);
    expect(service.todayBsTotal()).toBe(0);
    expect(service.paidByBudgetId().get('bud-1')).toBeUndefined();
    expect(service.getPatientBalance('pat-1').sessionsPaid).toBe(0);
  });

  it('builds sanitized WhatsApp URLs', () => {
    const url = service.buildWhatsAppUrl('+58 (414) 555-1284', 'Hola Carlos!');
    expect(url).toBe('https://wa.me/584145551284?text=Hola%20Carlos!');
  });
});
