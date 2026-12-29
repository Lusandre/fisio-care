import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffProfile } from '../core/auth/auth.service';
import { ErrorNotificationService } from '../core/errors/error-notification.service';
import {
  CLINIC_REPOSITORY,
  ClinicRepository,
} from '../core/repositories/clinic.repository';
import { addDaysIso, createInitialClinicState } from '../data/mock-clinic.data';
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

  it('discharges and readmits patients locally, cancelling future appointments and tracking episodes', async () => {
    const futureDate = addDaysIso(service.todayIso, 1);
    const pastTimeToday = '00:00';
    const pat = makePatient({ id: 'pat-1', careStatus: 'active' });
    const futureApt = makeAppointment({
      id: 'apt-future',
      patientId: 'pat-1',
      date: futureDate,
      time: '09:00',
      status: 'Pendiente',
    });
    const earlierTodayApt = makeAppointment({
      id: 'apt-earlier',
      patientId: 'pat-1',
      date: service.todayIso,
      time: pastTimeToday,
      status: 'Confirmada',
    });

    repoMock.loadSnapshot.mockResolvedValueOnce({
      ...createInitialClinicState(),
      patients: [pat],
      appointments: [futureApt, earlierTodayApt],
      evolutions: [
        {
          id: 'ev-1',
          patientId: 'pat-1',
          therapistId: 'th-1',
          episodeId: null,
          date: '2026-12-01',
          painScale: 5,
          mobilityLevel: 'Moderada',
          mobilityNotes: '',
          clinicalNotes: 'Sesión 1',
          homeRoutine: [],
        },
      ],
      payments: [],
      episodes: [
        {
          id: 'ep-1',
          patientId: 'pat-1',
          episodeNumber: 1,
          reason: 'Esguince de tobillo',
          status: 'active',
          openedAt: '2026-12-01',
        },
      ],
    });

    await service.refreshFromRepository();
    // Solo la cita futura de mañana cuenta; la de hoy a las 00:00 no se cancela
    expect(service.getUpcomingAppointmentsForPatient('pat-1')).toHaveLength(1);

    const disRes = await service.dischargePatient({
      patientId: 'pat-1',
      dischargeReason: 'Alta terapéutica',
      dischargeNotes: 'Recuperado sin dolor',
      cancelFutureAppointments: true,
    });
    expect(disRes.ok).toBe(true);
    expect(disRes.cancelledCount).toBe(1);
    expect(service.getPatientById('pat-1')?.careStatus).toBe('discharged');
    expect(service.appointments().find((a) => a.id === 'apt-future')?.status).toBe('Cancelada');
    expect(service.appointments().find((a) => a.id === 'apt-earlier')?.status).toBe('Confirmada');
    // Adopta evolución huérfana (episodeId null) al episodio cerrado
    expect(service.evolutions().find((e) => e.id === 'ev-1')?.episodeId).toBe('ep-1');
    expect(service.getActiveEpisode('pat-1')).toBeNull();

    const readmitRes = await service.readmitPatient({
      patientId: 'pat-1',
      reason: 'Tendinitis de hombro',
    });
    expect(readmitRes.ok).toBe(true);
    expect(readmitRes.episode?.episodeNumber).toBe(2);
    expect(service.getPatientById('pat-1')?.careStatus).toBe('active');
    expect(service.getEpisodesByPatient('pat-1')).toHaveLength(2);

    const stats = service.getPatientVisitStats('pat-1');
    expect(stats.totalEpisodes).toBe(2);
    expect(stats.dischargedEpisodes).toBe(1);
    expect(stats.totalVisits).toBe(1);
    expect(stats.visitsByEpisodeId.get('ep-1')).toBe(1);
  });

  it('blocks discharge when patient has an appointment En sala', async () => {
    const pat = makePatient({ id: 'pat-in-room', careStatus: 'active' });
    const inRoomApt = makeAppointment({
      id: 'apt-room',
      patientId: 'pat-in-room',
      date: service.todayIso,
      status: 'En sala',
    });

    repoMock.loadSnapshot.mockResolvedValueOnce({
      ...createInitialClinicState(),
      patients: [pat],
      appointments: [inRoomApt],
      evolutions: [],
      payments: [],
      episodes: [],
    });

    await service.refreshFromRepository();
    expect(service.isPatientInSession('pat-in-room')).toBe(true);

    const disRes = await service.dischargePatient({
      patientId: 'pat-in-room',
      dischargeReason: 'Alta terapéutica',
      cancelFutureAppointments: true,
    });
    expect(disRes.ok).toBe(false);
    expect(disRes.error).toContain('En sala');
    expect(service.getPatientById('pat-in-room')?.careStatus).toBe('active');
  });

  it('creates initial Episode #1 automatically in quickCreatePatient (local mode)', async () => {
    const { patient, error } = await service.quickCreatePatient({
      fullName: 'Carlos Nuevo',
      isMinorWithoutId: false,
      documentType: 'V',
      documentNumber: '25111222',
      phone: '+584145550000',
    });

    expect(error).toBeUndefined();
    expect(patient).toBeDefined();
    expect(patient?.careStatus).toBe('active');
    expect(patient?.activeEpisodeId).toBeTruthy();

    const activeEp = service.getActiveEpisode(patient!.id);
    expect(activeEp).not.toBeNull();
    expect(activeEp?.episodeNumber).toBe(1);
    expect(activeEp?.id).toBe(patient?.activeEpisodeId);
  });

  it('auto-readmits discharged patient and links medicalHistoryNumber when saving a history', async () => {
    const dischargedPat = makePatient({
      id: 'pat-dis',
      cedula: 'V-20.111.222',
      phone: '+58 414 111 2222',
      careStatus: 'discharged',
      activeEpisodeId: null,
    });

    repoMock.loadSnapshot.mockResolvedValueOnce({
      ...createInitialClinicState(),
      patients: [dischargedPat],
      appointments: [],
      evolutions: [],
      payments: [],
      episodes: [
        {
          id: 'ep-old',
          patientId: 'pat-dis',
          episodeNumber: 1,
          reason: 'Lesión vieja',
          status: 'discharged',
          openedAt: '2026-10-01',
          closedAt: '2026-11-01',
        },
      ],
    });

    await service.refreshFromRepository();

    service.upsertPatientFromHistory({
      historyNumber: 'HIST-2026-099',
      fullName: dischargedPat.fullName,
      cedula: dischargedPat.cedula,
      phone: dischargedPat.phone,
      medicalDiagnosis: 'Cervicalgia aguda',
      mainSymptom: 'Dolor al girar el cuello',
      affectedZoneLabels: ['Cervical'],
    });

    await Promise.resolve();

    const updated = service.getPatientById('pat-dis');
    expect(updated?.careStatus).toBe('active');
    const activeEp = service.getActiveEpisode('pat-dis');
    expect(activeEp?.episodeNumber).toBe(2);
    expect(activeEp?.reason).toBe('Cervicalgia aguda');
    expect(activeEp?.medicalHistoryNumber).toBe('HIST-2026-099');
  });

  it('forfeits remaining positive sessions when requested and restores them on revertPatientDischarge', async () => {
    const pat = makePatient({ id: 'pat-credit', careStatus: 'active' });
    repoMock.loadSnapshot.mockResolvedValueOnce({
      ...createInitialClinicState(),
      patients: [pat],
      appointments: [],
      evolutions: [],
      payments: [
        {
          id: 'pay-credit',
          date: service.todayIso,
          time: '09:00',
          patientId: 'pat-credit',
          concept: 'Paquete 5 sesiones',
          conceptType: 'Sesión / Adelanto',
          sessionsCount: 5,
          methodId: 'pm-cash-usd',
          methodName: 'Efectivo USD',
          currency: 'USD',
          amountUsd: 150,
          amountBs: 7800,
          exchangeRate: 52,
          status: 'active',
        },
      ],
      episodes: [
        {
          id: 'ep-credit-1',
          patientId: 'pat-credit',
          episodeNumber: 1,
          reason: 'Lumbalgia',
          status: 'active',
          openedAt: '2026-12-01',
        },
      ],
    });

    await service.refreshFromRepository();
    expect(service.getPatientBalance('pat-credit').sessionsBalance).toBe(5);

    const disRes = await service.dischargePatient({
      patientId: 'pat-credit',
      dischargeReason: 'Alta voluntaria',
      dischargeNotes: 'Reembolso acordado',
      cancelFutureAppointments: false,
      forfeitRemainingSessions: true,
    });
    expect(disRes.ok).toBe(true);
    expect(disRes.forfeitedSessions).toBe(5);
    expect(service.getPatientBalance('pat-credit').sessionsBalance).toBe(0);
    expect(service.getPatientById('pat-credit')?.activePackage).toBeNull();

    // Editar nota de cierre
    const editRes = await service.updateEpisodeDischargeInfo({
      episodeId: 'ep-credit-1',
      dischargeReason: 'Otro',
      dischargeNotes: 'Cierre actualizado',
    });
    expect(editRes.ok).toBe(true);
    expect(service.getPatientById('pat-credit')?.dischargeReason).toBe('Otro');
    expect(service.getPatientById('pat-credit')?.dischargeNotes).toBe('Cierre actualizado');

    // Revertir alta por error: reabre el mismo episodio #1 y devuelve el saldo
    const revertRes = await service.revertPatientDischarge('pat-credit', 'ep-credit-1');
    expect(revertRes.ok).toBe(true);
    expect(revertRes.episode?.episodeNumber).toBe(1);
    expect(service.getPatientById('pat-credit')?.careStatus).toBe('active');
    expect(service.getEpisodesByPatient('pat-credit')).toHaveLength(1);
    expect(service.getPatientBalance('pat-credit').sessionsBalance).toBe(5);
  });
});
