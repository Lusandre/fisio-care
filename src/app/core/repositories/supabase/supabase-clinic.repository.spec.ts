import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseClientService } from './supabase-client.service';
import { SupabaseClinicRepository } from './supabase-clinic.repository';

interface QueryResult<T = unknown> {
  data?: T;
  error?: { message: string; code?: string } | null;
}

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  upsert: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  gte: ReturnType<typeof vi.fn>;
  lte: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
  maybeSingle: ReturnType<typeof vi.fn>;
  then: (
    onFulfilled: (value: QueryResult) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise<unknown>;
}

function createQueryBuilder(result: QueryResult): MockQueryBuilder {
  const resolved: QueryResult = {
    data: result.data ?? null,
    error: result.error ?? null,
  };
  const builder: MockQueryBuilder = {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    upsert: vi.fn(),
    eq: vi.fn(),
    gte: vi.fn(),
    lte: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    single: vi.fn().mockResolvedValue(resolved),
    maybeSingle: vi.fn().mockResolvedValue(resolved),
    then: (onFulfilled, onRejected) => Promise.resolve(resolved).then(onFulfilled, onRejected),
  };

  for (const method of [
    'select',
    'insert',
    'update',
    'upsert',
    'eq',
    'gte',
    'lte',
    'order',
    'limit',
  ] as const) {
    builder[method].mockReturnValue(builder);
  }
  return builder;
}

describe('SupabaseClinicRepository', () => {
  let repository: SupabaseClinicRepository;
  let fromMock: ReturnType<typeof vi.fn>;
  let rpcMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fromMock = vi.fn();
    rpcMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        SupabaseClinicRepository,
        {
          provide: SupabaseClientService,
          useValue: {
            client: {
              from: fromMock,
              rpc: rpcMock,
            },
          },
        },
      ],
    });

    repository = TestBed.inject(SupabaseClinicRepository);
  });

  describe('loadSnapshot', () => {
    it('hydrates all 8 clinic tables and maps snake_case rows into ClinicPersistedState', async () => {
      const tableBuilders: Record<string, MockQueryBuilder> = {
        profiles: createQueryBuilder({
          data: [
            {
              id: 'ther-1',
              full_name: 'Lcda. Yudleydis',
              specialty: null,
              avatar_initials: null,
            },
          ],
        }),
        patients: createQueryBuilder({
          data: [
            {
              id: 'pat-1',
              profile_status: 'complete',
              full_name: 'Juan Pérez',
              is_minor_without_id: false,
              document_type: 'V',
              document_number: '18123456',
              representative_name: null,
              representative_document_type: null,
              representative_document_number: null,
              phone: '04141112233',
              home_phone: '02812223344',
              email: 'juan@test.com',
              birth_date: '1990-05-15',
              dominant_hand: 'Diestro',
              occupation: 'Abogado',
              address: 'Lechería',
              referred_by: 'Dr. Silva',
            },
            {
              id: 'pat-2',
              profile_status: 'quick',
              full_name: 'Sofía Niño',
              is_minor_without_id: true,
              document_type: null,
              document_number: null,
              representative_name: 'Elena Niño',
              representative_document_type: 'E',
              representative_document_number: '80111222',
              phone: '04120001122',
            },
          ],
        }),
        patient_packages: createQueryBuilder({
          data: [
            {
              id: 'pkg-1',
              patient_id: 'pat-1',
              name: 'Paquete 10 sesiones',
              total_sessions: '10',
              remaining_sessions: '7',
              price_usd: '250',
              purchased_at: '2026-12-01',
            },
          ],
        }),
        clinical_assessments: createQueryBuilder({
          data: [
            {
              patient_id: 'pat-1',
              weight_kg: '78.5',
              height_cm: '176',
              origin: 'Remisión médica',
              medical_diagnosis: 'Lumbalgia crónica',
              main_symptom: 'Dolor al sentarse',
              affected_zones: [{ zoneId: 'lumbar', zoneName: 'Lumbar', laterality: 'Bilateral' }],
              updated_at: '2026-12-10',
            },
          ],
        }),
        appointments: createQueryBuilder({
          data: [
            {
              id: 'apt-1',
              patient_id: 'pat-1',
              therapist_id: 'ther-1',
              appointment_date: '2026-12-22',
              appointment_time: '09:00',
              duration_minutes: '45',
              appointment_type: 'Sesión de terapia',
              therapy_type: 'Terapia Manual',
              status: 'Confirmada',
              notes: 'Traer resonancia',
              package_deducted: true,
            },
          ],
        }),
        session_evolutions: createQueryBuilder({
          data: [
            {
              id: 'evo-1',
              appointment_id: 'apt-1',
              patient_id: 'pat-1',
              therapist_id: 'ther-1',
              evolution_date: '2026-12-20',
              pain_scale: '4',
              mobility_level: 'Funcional',
              mobility_notes: 'Buen rango',
              clinical_notes: 'Evolución favorable',
              applied_therapies: [],
              home_routine: [],
            },
          ],
        }),
        payments: createQueryBuilder({
          data: [
            {
              id: 'pay-1',
              payment_date: '2026-12-20',
              payment_time: '10:30',
              patient_id: 'pat-1',
              therapist_id: 'ther-1',
              budget_id: 'bud-1',
              concept: 'Paquete 10 sesiones',
              concept_type: 'Paquete 10 sesiones',
              sessions_count: '10',
              line_items: [],
              payment_splits: [],
              appointment_id: 'apt-1',
              method_name: 'Pago Móvil',
              currency: 'Bs',
              amount_usd: '250',
              amount_bs: '13250',
              exchange_rate: '53',
              reference: '998877',
              status: 'voided',
              voided_at: '2026-12-21T10:00:00.000Z',
              voided_by: 'admin-1',
              void_reason: 'Error de monto',
            },
          ],
        }),
        exchange_rates: createQueryBuilder({
          data: [
            {
              id: 'rate-1',
              currency: 'USD_BCV',
              rate: '53.42',
              source: 'dolarapi',
              recorded_at: '2026-12-22T08:00:00.000Z',
            },
          ],
        }),
        patient_episodes: createQueryBuilder({
          data: [
            {
              id: 'ep-1',
              patient_id: 'pat-1',
              episode_number: 1,
              reason: 'Lumbalgia',
              medical_history_number: null,
              status: 'active',
              opened_at: '2026-12-01',
              closed_at: null,
              discharge_reason: null,
              discharge_notes: null,
              discharged_by: null,
            },
          ],
        }),
      };

      fromMock.mockImplementation((table: string) => tableBuilders[table]);

      const state = await repository.loadSnapshot();

      expect(state.therapists).toEqual([
        {
          id: 'ther-1',
          fullName: 'Lcda. Yudleydis',
          specialty: 'Fisioterapia',
          avatarInitials: 'FC',
        },
      ]);

      expect(state.patients).toHaveLength(2);
      expect(state.patients[0].cedula).toBe('V-18123456');
      expect(state.patients[0].activePackage).toEqual({
        id: 'pkg-1',
        name: 'Paquete 10 sesiones',
        totalSessions: 10,
        remainingSessions: 7,
        priceUsd: 250,
        purchasedAt: '2026-12-01',
      });
      expect(state.patients[0].clinicalAssessment.medicalDiagnosis).toBe('Lumbalgia crónica');

      expect(state.patients[1].cedula).toBe('Menor (Rep. E-80111222)');
      expect(state.patients[1].activePackage).toBeNull();
      expect(state.patients[1].clinicalAssessment.medicalDiagnosis).toBe(
        'Pendiente por valoración inicial',
      );

      expect(state.appointments[0]).toEqual({
        id: 'apt-1',
        patientId: 'pat-1',
        therapistId: 'ther-1',
        episodeId: null,
        date: '2026-12-22',
        time: '09:00',
        durationMinutes: 45,
        type: 'Sesión de terapia',
        therapyType: 'Terapia Manual',
        status: 'Confirmada',
        notes: 'Traer resonancia',
        packageDeducted: true,
      });

      expect(state.evolutions[0].painScale).toBe(4);
      expect(state.payments[0].methodId).toBe('pm-pago-móvil');
      expect(state.payments[0].status).toBe('voided');
      expect(state.payments[0].voidReason).toBe('Error de monto');

      expect(state.bcvRate).toBe(53.42);
      expect(state.bcvSource).toBe('dolarapi');
      expect(state.bcvUpdatedAt).toBe('2026-12-22T08:00:00.000Z');
    });

    it('falls back to bcvRate 52.45 and manual source when exchange_rates is empty', async () => {
      fromMock.mockImplementation(() => createQueryBuilder({ data: [] }));

      const state = await repository.loadSnapshot();

      expect(state.bcvRate).toBe(52.45);
      expect(state.bcvSource).toBe('manual');
      expect(state.bcvUpdatedAt).toBeNull();
    });
  });

  describe('createPatient, completePatientProfile & updatePatientBasicInfo', () => {
    it('createPatient strips non-digits from documentNumber for adult patients', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'pat-10',
          profile_status: 'quick',
          full_name: 'Luis Soto',
          is_minor_without_id: false,
          document_type: 'V',
          document_number: '19222333',
          phone: '04149998877',
          email: 'luis@test.com',
        },
      });
      fromMock.mockReturnValue(builder);

      const patient = await repository.createPatient({
        fullName: '  Luis Soto  ',
        isMinorWithoutId: false,
        documentType: 'V',
        documentNumber: '19.222.333',
        phone: ' 04149998877 ',
        email: ' luis@test.com ',
      });

      expect(builder.insert).toHaveBeenCalledWith({
        profile_status: 'quick',
        full_name: 'Luis Soto',
        is_minor_without_id: false,
        document_type: 'V',
        document_number: '19222333',
        representative_name: null,
        representative_document_type: null,
        representative_document_number: null,
        phone: '04149998877',
        email: 'luis@test.com',
      });
      expect(patient.cedula).toBe('V-19222333');
    });

    it('createPatient stores representative fields and nullifies patient doc fields for minors', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'pat-11',
          profile_status: 'quick',
          full_name: 'Mateo Díaz',
          is_minor_without_id: true,
          document_type: null,
          document_number: null,
          representative_name: 'Laura Díaz',
          representative_document_type: 'V',
          representative_document_number: '15111222',
          phone: '04241112233',
        },
      });
      fromMock.mockReturnValue(builder);

      const patient = await repository.createPatient({
        fullName: 'Mateo Díaz',
        isMinorWithoutId: true,
        representativeName: ' Laura Díaz ',
        representativeDocumentType: 'V',
        representativeDocumentNumber: '15.111.222',
        phone: '04241112233',
      });

      expect(builder.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          is_minor_without_id: true,
          document_type: null,
          document_number: null,
          representative_name: 'Laura Díaz',
          representative_document_type: 'V',
          representative_document_number: '15111222',
        }),
      );
      expect(patient.cedula).toBe('Menor (Rep. V-15111222)');
    });

    it('createPatient maps PostgreSQL 23505 unique error to friendly duplicate cedula message', async () => {
      fromMock.mockReturnValue(
        createQueryBuilder({ error: { code: '23505', message: 'duplicate key value' } }),
      );

      await expect(
        repository.createPatient({
          fullName: 'Dup',
          isMinorWithoutId: false,
          documentType: 'V',
          documentNumber: '123456',
          phone: '0414',
        }),
      ).rejects.toThrow('Ya existe un paciente registrado con esa cédula.');
    });

    it('completePatientProfile sets profile_status complete and optional fields', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'pat-10',
          profile_status: 'complete',
          full_name: 'Luis Soto',
          is_minor_without_id: false,
          document_type: 'V',
          document_number: '19222333',
          phone: '04149998877',
          birth_date: '1988-03-12',
          dominant_hand: 'Zurdo',
          occupation: 'Médico',
          address: 'Barcelona',
        },
      });
      fromMock.mockReturnValue(builder);

      const updated = await repository.completePatientProfile('pat-10', {
        fullName: '  Luis Soto ',
        phone: ' 04149998877 ',
        birthDate: '1988-03-12',
        dominantHand: 'Zurdo',
        occupation: ' Médico ',
        address: ' Barcelona ',
        homePhone: ' ',
        email: '',
        referredBy: ' Dr. Pérez ',
      });

      expect(builder.update).toHaveBeenCalledWith({
        profile_status: 'complete',
        birth_date: '1988-03-12',
        dominant_hand: 'Zurdo',
        occupation: 'Médico',
        address: 'Barcelona',
        home_phone: null,
        email: null,
        referred_by: 'Dr. Pérez',
        full_name: 'Luis Soto',
        phone: '04149998877',
      });
      expect(builder.eq).toHaveBeenCalledWith('id', 'pat-10');
      expect(updated.profileStatus).toBe('complete');
    });

    it('updatePatientBasicInfo only patches defined optional fields', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'pat-10',
          profile_status: 'quick',
          full_name: 'Luis Editado',
          is_minor_without_id: false,
          document_type: 'V',
          document_number: '19222333',
          phone: '04140000000',
          address: 'Nueva dirección',
        },
      });
      fromMock.mockReturnValue(builder);

      await repository.updatePatientBasicInfo('pat-10', {
        fullName: ' Luis Editado ',
        phone: ' 04140000000 ',
        address: ' Nueva dirección ',
      });

      const patch = builder.update.mock.calls[0][0] as Record<string, unknown>;
      expect(patch).toEqual({
        full_name: 'Luis Editado',
        phone: '04140000000',
        email: null,
        address: 'Nueva dirección',
      });
      expect('representative_name' in patch).toBe(false);
    });
  });

  describe('updateAssessment', () => {
    it('upserts clinical_assessments on patient_id conflict', async () => {
      const builder = createQueryBuilder({ data: null, error: null });
      fromMock.mockReturnValue(builder);

      await repository.updateAssessment('pat-1', {
        weightKg: 72,
        heightCm: 170,
        origin: 'Particular',
        medicalDiagnosis: 'Esguince grado II',
        mainSymptom: 'Edema',
        affectedZones: [{ zoneId: 'tobillo', zoneName: 'Tobillo', laterality: 'Derecha' }],
        updatedAt: '2026-12-22',
      });

      expect(fromMock).toHaveBeenCalledWith('clinical_assessments');
      expect(builder.upsert).toHaveBeenCalledWith(
        {
          patient_id: 'pat-1',
          weight_kg: 72,
          height_cm: 170,
          origin: 'Particular',
          medical_diagnosis: 'Esguince grado II',
          main_symptom: 'Edema',
          affected_zones: [{ zoneId: 'tobillo', zoneName: 'Tobillo', laterality: 'Derecha' }],
          updated_at: '2026-12-22',
        },
        { onConflict: 'patient_id' },
      );
    });
  });

  describe('appointments CRUD & atomic status RPC', () => {
    it('getAppointmentsByRange filters with gte/lte and orders by date and time', async () => {
      const builder = createQueryBuilder({
        data: [
          {
            id: 'apt-2',
            patient_id: 'pat-1',
            therapist_id: 'ther-1',
            appointment_date: '2026-12-23',
            appointment_time: '11:00',
            duration_minutes: 60,
            appointment_type: 'Primera valoración',
            therapy_type: 'Fisioterapia',
            status: 'Pendiente',
            notes: null,
            package_deducted: false,
          },
        ],
      });
      fromMock.mockReturnValue(builder);

      const list = await repository.getAppointmentsByRange('2026-12-20', '2026-12-27');

      expect(builder.gte).toHaveBeenCalledWith('appointment_date', '2026-12-20');
      expect(builder.lte).toHaveBeenCalledWith('appointment_date', '2026-12-27');
      expect(builder.order).toHaveBeenNthCalledWith(1, 'appointment_date');
      expect(builder.order).toHaveBeenNthCalledWith(2, 'appointment_time');
      expect(list[0].id).toBe('apt-2');
      expect(list[0].notes).toBeUndefined();
    });

    it('createAppointment inserts snake_case row with default duration 60 and status Pendiente', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'apt-3',
          patient_id: 'pat-1',
          therapist_id: 'ther-1',
          appointment_date: '2026-12-24',
          appointment_time: '08:30',
          duration_minutes: 60,
          appointment_type: 'Sesión de terapia',
          therapy_type: 'Láser',
          status: 'Pendiente',
          notes: 'Nota',
          package_deducted: false,
        },
      });
      fromMock.mockReturnValue(builder);

      const created = await repository.createAppointment({
        patientId: 'pat-1',
        therapistId: 'ther-1',
        date: '2026-12-24',
        time: '08:30',
        type: 'Sesión de terapia',
        therapyType: 'Láser',
        notes: '  Nota  ',
      });

      expect(builder.insert).toHaveBeenCalledWith({
        patient_id: 'pat-1',
        therapist_id: 'ther-1',
        episode_id: null,
        appointment_date: '2026-12-24',
        appointment_time: '08:30',
        duration_minutes: 60,
        appointment_type: 'Sesión de terapia',
        therapy_type: 'Láser',
        status: 'Pendiente',
        notes: 'Nota',
      });
      expect(created.id).toBe('apt-3');
    });

    it('rescheduleAppointment updates date, time, and optional duration_minutes', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'apt-3',
          patient_id: 'pat-1',
          therapist_id: 'ther-1',
          appointment_date: '2026-12-26',
          appointment_time: '15:00',
          duration_minutes: 90,
          appointment_type: 'Sesión de terapia',
          therapy_type: 'Láser',
          status: 'Confirmada',
          notes: null,
          package_deducted: false,
        },
      });
      fromMock.mockReturnValue(builder);

      const rescheduled = await repository.rescheduleAppointment('apt-3', {
        date: '2026-12-26',
        time: '15:00',
        durationMinutes: 90,
      });

      expect(builder.update).toHaveBeenCalledWith({
        appointment_date: '2026-12-26',
        appointment_time: '15:00',
        duration_minutes: 90,
      });
      expect(builder.eq).toHaveBeenCalledWith('id', 'apt-3');
      expect(rescheduled.durationMinutes).toBe(90);
    });

    it('updateAppointmentStatus invokes update_appointment_status_atomic RPC', async () => {
      rpcMock.mockResolvedValue({ data: { package_deducted: true }, error: null });

      const result = await repository.updateAppointmentStatus('apt-3', 'Completada');

      expect(rpcMock).toHaveBeenCalledWith('update_appointment_status_atomic', {
        p_appointment_id: 'apt-3',
        p_new_status: 'Completada',
      });
      expect(result).toEqual({ packageDeducted: true });
    });
  });

  describe('saveEvolution', () => {
    it('inserts evolution and marks appointment Completada when completeAppointment is true', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'evo-5',
          appointment_id: 'apt-5',
          patient_id: 'pat-1',
          therapist_id: 'ther-1',
          evolution_date: '2026-12-22',
          pain_scale: 3,
          mobility_level: 'Funcional',
          mobility_notes: 'Estable',
          clinical_notes: 'Sin dolor al final',
          applied_therapies: [],
          home_routine: [],
        },
      });
      fromMock.mockReturnValue(builder);
      rpcMock.mockResolvedValue({ data: { package_deducted: true }, error: null });

      const evo = await repository.saveEvolution({
        appointmentId: 'apt-5',
        patientId: 'pat-1',
        therapistId: 'ther-1',
        painScale: 3,
        mobilityLevel: 'Funcional',
        mobilityNotes: 'Estable',
        clinicalNotes: 'Sin dolor al final',
        homeRoutine: [],
        completeAppointment: true,
      });

      expect(builder.insert).toHaveBeenCalledWith({
        appointment_id: 'apt-5',
        patient_id: 'pat-1',
        therapist_id: 'ther-1',
        pain_scale: 3,
        mobility_level: 'Funcional',
        mobility_notes: 'Estable',
        clinical_notes: 'Sin dolor al final',
        home_routine: [],
      });
      expect(rpcMock).toHaveBeenCalledWith('update_appointment_status_atomic', {
        p_appointment_id: 'apt-5',
        p_new_status: 'Completada',
      });
      expect(evo.id).toBe('evo-5');
    });
  });

  describe('recordPayment & voidPayment RPCs', () => {
    it('recordPayment calls record_payment_atomic with exact p_* args and returns active PaymentRecord', async () => {
      rpcMock.mockResolvedValue({ data: 'pay-77', error: null });

      const record = await repository.recordPayment({
        patientId: 'pat-1',
        therapistId: 'ther-1',
        budgetId: 'bud-1',
        appointmentId: 'apt-1',
        concept: 'Sesión individual',
        conceptType: 'Cita individual',
        sessionsCount: 1,
        lineItems: [],
        paymentSplits: [],
        methodName: 'Efectivo USD',
        currency: 'USD',
        amountUsd: 30,
        amountBs: 1590,
        exchangeRate: 53,
        reference: 'REF-1',
      });

      expect(rpcMock).toHaveBeenCalledWith('record_payment_atomic', {
        p_patient_id: 'pat-1',
        p_therapist_id: 'ther-1',
        p_budget_id: 'bud-1',
        p_appointment_id: 'apt-1',
        p_concept: 'Sesión individual',
        p_concept_type: 'Cita individual',
        p_sessions_count: 1,
        p_line_items: [],
        p_payment_splits: [],
        p_method_name: 'Efectivo USD',
        p_currency: 'USD',
        p_amount_usd: 30,
        p_amount_bs: 1590,
        p_exchange_rate: 53,
        p_reference: 'REF-1',
      });
      expect(record.id).toBe('pay-77');
      expect(record.methodId).toBe('pm-efectivo-usd');
      expect(record.status).toBe('active');
    });

    it('voidPayment calls void_payment_atomic with trimmed reason and maps returned row', async () => {
      rpcMock.mockResolvedValue({
        data: {
          id: 'pay-77',
          payment_date: '2026-12-20',
          payment_time: '11:00',
          patient_id: 'pat-1',
          therapist_id: null,
          budget_id: null,
          concept: 'Sesión',
          concept_type: 'Cita individual',
          sessions_count: 1,
          line_items: [],
          payment_splits: [],
          appointment_id: null,
          method_name: 'Zelle',
          currency: 'USD',
          amount_usd: 30,
          amount_bs: 1590,
          exchange_rate: 53,
          reference: null,
          voided_at: '2026-12-22T10:00:00.000Z',
          voided_by: 'admin-1',
          void_reason: 'Cobro duplicado',
        },
        error: null,
      });

      const voided = await repository.voidPayment('pay-77', '  Cobro duplicado  ');

      expect(rpcMock).toHaveBeenCalledWith('void_payment_atomic', {
        p_payment_id: 'pay-77',
        p_reason: 'Cobro duplicado',
      });
      expect(voided.status).toBe('voided');
      expect(voided.methodId).toBe('pm-zelle');
      expect(voided.voidReason).toBe('Cobro duplicado');
    });
  });

  describe('exchange rates', () => {
    it('getLatestExchangeRate returns mapped ExchangeRateRecord or null when invalid', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'er-1',
          currency: 'USD_BCV',
          rate: '54.1234',
          source: 'dolarapi',
          recorded_at: '2026-12-22T09:00:00.000Z',
        },
      });
      fromMock.mockReturnValue(builder);

      const rate = await repository.getLatestExchangeRate();

      expect(builder.eq).toHaveBeenCalledWith('currency', 'USD_BCV');
      expect(builder.maybeSingle).toHaveBeenCalledTimes(1);
      expect(rate).toEqual({
        id: 'er-1',
        currency: 'USD_BCV',
        rate: 54.1234,
        source: 'dolarapi',
        recordedAt: '2026-12-22T09:00:00.000Z',
      });
    });

    it('getLatestExchangeRate returns null for non-positive rate', async () => {
      fromMock.mockReturnValue(
        createQueryBuilder({
          data: { id: 'er-2', currency: 'USD_BCV', rate: 0, source: 'manual', recorded_at: '' },
        }),
      );

      const rate = await repository.getLatestExchangeRate();
      expect(rate).toBeNull();
    });

    it('insertManualExchangeRate validates positive finite rate and rounds to 4 decimals', async () => {
      await expect(repository.insertManualExchangeRate(0)).rejects.toThrow(
        'La tasa de cambio debe ser un número mayor a 0.',
      );

      const builder = createQueryBuilder({
        data: {
          id: 'er-3',
          currency: 'USD_BCV',
          rate: 55.1235,
          source: 'manual',
          recorded_at: '2026-12-22T12:00:00.000Z',
        },
      });
      fromMock.mockReturnValue(builder);

      const inserted = await repository.insertManualExchangeRate(55.12346);

      expect(builder.insert).toHaveBeenCalledWith({
        currency: 'USD_BCV',
        rate: 55.1235,
        source: 'manual',
      });
      expect(inserted.rate).toBe(55.1235);
      expect(inserted.source).toBe('manual');
    });

    it('updateBcvRate delegates to insertManualExchangeRate with USD_BCV', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'er-4',
          currency: 'USD_BCV',
          rate: 56,
          source: 'manual',
          recorded_at: '2026-12-22T13:00:00.000Z',
        },
      });
      fromMock.mockReturnValue(builder);

      await repository.updateBcvRate(56);

      expect(builder.insert).toHaveBeenCalledWith({
        currency: 'USD_BCV',
        rate: 56,
        source: 'manual',
      });
    });
  });
});
