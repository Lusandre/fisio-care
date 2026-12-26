import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateBudgetDto } from '../../../models/budget.models';
import { SupabaseBudgetRepository } from './supabase-budget.repository';
import { SupabaseClientService } from './supabase-client.service';

interface QueryResult<T = unknown> {
  data?: T;
  error?: { message: string; code?: string } | null;
}

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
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
    delete: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    single: vi.fn().mockResolvedValue(resolved),
    then: (onFulfilled, onRejected) => Promise.resolve(resolved).then(onFulfilled, onRejected),
  };

  for (const method of ['select', 'insert', 'delete', 'eq', 'order', 'limit'] as const) {
    builder[method].mockReturnValue(builder);
  }
  return builder;
}

describe('SupabaseBudgetRepository', () => {
  let repository: SupabaseBudgetRepository;
  let fromMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fromMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        SupabaseBudgetRepository,
        {
          provide: SupabaseClientService,
          useValue: { client: { from: fromMock } },
        },
      ],
    });

    repository = TestBed.inject(SupabaseBudgetRepository);
  });

  describe('loadBudgets', () => {
    it('queries budgets ordered by issued_date and created_at desc with limit 50 and maps snake_case rows', async () => {
      const row: Record<string, unknown> = {
        id: 'budget-1',
        budget_code: 'PRE-2026-001',
        patient_id: 'pat-1',
        history_number: 'HC-001',
        city: 'LECHERÍA',
        issued_date: '2026-12-20',
        patient_name: 'María Pérez',
        patient_document: 'V-18.123.456',
        patient_gender: 'femenino',
        patient_age: '34',
        medical_diagnosis: 'Lumbalgia mecánica',
        items: [
          {
            id: 'item-1',
            description: 'Sesiones de fisioterapia',
            quantity: 10,
            unitPriceUsd: 30,
            isSeparateFromConventional: false,
          },
        ],
        total_usd: '300.50',
        validity_days: '7',
        payment_beneficiary: 'Clínica Fisio',
        zelle_email: 'pagos@fisio.com',
        extra_note: 'Nota adicional',
        therapist_name: 'Lcda. Ana',
        therapist_title: 'Fisioterapeuta',
        therapist_credentials: 'MPPS 123',
        created_at: '2026-12-20T10:00:00.000Z',
      };

      const builder = createQueryBuilder({ data: [row] });
      fromMock.mockReturnValue(builder);

      const result = await repository.loadBudgets();

      expect(fromMock).toHaveBeenCalledWith('budgets');
      expect(builder.select).toHaveBeenCalledWith('*');
      expect(builder.order).toHaveBeenNthCalledWith(1, 'issued_date', { ascending: false });
      expect(builder.order).toHaveBeenNthCalledWith(2, 'created_at', { ascending: false });
      expect(builder.limit).toHaveBeenCalledWith(50);

      expect(result).toEqual([
        {
          id: 'budget-1',
          budgetCode: 'PRE-2026-001',
          patientId: 'pat-1',
          historyNumber: 'HC-001',
          city: 'LECHERÍA',
          issuedDate: '2026-12-20',
          patientName: 'María Pérez',
          patientDocument: 'V-18.123.456',
          patientGender: 'femenino',
          patientAge: 34,
          medicalDiagnosis: 'Lumbalgia mecánica',
          items: [
            {
              id: 'item-1',
              description: 'Sesiones de fisioterapia',
              quantity: 10,
              unitPriceUsd: 30,
              isSeparateFromConventional: false,
            },
          ],
          totalUsd: 300.5,
          validityDays: 7,
          paymentBeneficiary: 'Clínica Fisio',
          zelleEmail: 'pagos@fisio.com',
          extraNote: 'Nota adicional',
          therapistName: 'Lcda. Ana',
          therapistTitle: 'Fisioterapeuta',
          therapistCredentials: 'MPPS 123',
          createdAt: '2026-12-20T10:00:00.000Z',
        },
      ]);
    });

    it('applies safe fallback defaults for nullable/missing row fields', async () => {
      const minimalRow: Record<string, unknown> = {
        id: 'budget-2',
      };
      fromMock.mockReturnValue(createQueryBuilder({ data: [minimalRow] }));

      const [budget] = await repository.loadBudgets();

      expect(budget.id).toBe('budget-2');
      expect(budget.budgetCode).toBe('');
      expect(budget.patientId).toBeNull();
      expect(budget.historyNumber).toBeNull();
      expect(budget.city).toBe('PUERTO LA CRUZ');
      expect(budget.patientGender).toBe('masculino');
      expect(budget.patientAge).toBe(0);
      expect(budget.items).toEqual([]);
      expect(budget.totalUsd).toBe(0);
      expect(budget.validityDays).toBe(5);
      expect(budget.createdAt).toBeTruthy();
    });

    it('throws when Supabase returns an error', async () => {
      fromMock.mockReturnValue(
        createQueryBuilder({ error: { message: 'Permission denied on budgets' } }),
      );

      await expect(repository.loadBudgets()).rejects.toThrow('Permission denied on budgets');
    });
  });

  describe('createBudget', () => {
    it('maps CreateBudgetDto camelCase fields to snake_case columns and returns mapped document', async () => {
      const dto: CreateBudgetDto = {
        patientId: 'pat-9',
        historyNumber: 'HC-009',
        city: 'BARCELONA',
        issuedDate: '2026-12-22',
        patientName: 'Carlos Ruiz',
        patientDocument: 'V-14.000.111',
        patientGender: 'masculino',
        patientAge: 42,
        medicalDiagnosis: 'Cervicalgia',
        items: [
          {
            id: 'i-1',
            description: 'Onda de Choque',
            quantity: 2,
            unitPriceUsd: 80,
            isSeparateFromConventional: true,
          },
        ],
        totalUsd: 160,
        validityDays: 5,
        paymentBeneficiary: 'Beneficiario',
        zelleEmail: 'zelle@fisio.com',
        extraNote: 'Válido 5 días',
        therapistName: 'Lcda. Yudleydis',
        therapistTitle: 'Fisioterapeuta',
        therapistCredentials: 'MPPS 2446',
      };

      const returnedRow: Record<string, unknown> = {
        id: 'budget-99',
        budget_code: 'PRE-2026-099',
        patient_id: dto.patientId,
        history_number: dto.historyNumber,
        city: dto.city,
        issued_date: dto.issuedDate,
        patient_name: dto.patientName,
        patient_document: dto.patientDocument,
        patient_gender: dto.patientGender,
        patient_age: dto.patientAge,
        medical_diagnosis: dto.medicalDiagnosis,
        items: dto.items,
        total_usd: dto.totalUsd,
        validity_days: dto.validityDays,
        payment_beneficiary: dto.paymentBeneficiary,
        zelle_email: dto.zelleEmail,
        extra_note: dto.extraNote,
        therapist_name: dto.therapistName,
        therapist_title: dto.therapistTitle,
        therapist_credentials: dto.therapistCredentials,
        created_at: '2026-12-22T12:00:00.000Z',
      };

      const builder = createQueryBuilder({ data: returnedRow });
      fromMock.mockReturnValue(builder);

      const created = await repository.createBudget(dto);

      expect(fromMock).toHaveBeenCalledWith('budgets');
      expect(builder.insert).toHaveBeenCalledWith({
        patient_id: 'pat-9',
        history_number: 'HC-009',
        city: 'BARCELONA',
        issued_date: '2026-12-22',
        patient_name: 'Carlos Ruiz',
        patient_document: 'V-14.000.111',
        patient_gender: 'masculino',
        patient_age: 42,
        medical_diagnosis: 'Cervicalgia',
        items: dto.items,
        total_usd: 160,
        validity_days: 5,
        payment_beneficiary: 'Beneficiario',
        zelle_email: 'zelle@fisio.com',
        extra_note: 'Válido 5 días',
        therapist_name: 'Lcda. Yudleydis',
        therapist_title: 'Fisioterapeuta',
        therapist_credentials: 'MPPS 2446',
      });
      expect(builder.select).toHaveBeenCalledWith('*');
      expect(builder.single).toHaveBeenCalledTimes(1);
      expect(created.id).toBe('budget-99');
      expect(created.budgetCode).toBe('PRE-2026-099');
      expect(created.totalUsd).toBe(160);
    });

    it('propagates insert errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Insert failed' } }));

      const dto: CreateBudgetDto = {
        patientId: null,
        historyNumber: null,
        city: 'PUERTO LA CRUZ',
        issuedDate: '2026-12-22',
        patientName: 'Test',
        patientDocument: 'V-1',
        patientGender: 'masculino',
        patientAge: 20,
        medicalDiagnosis: 'Dx',
        items: [],
        totalUsd: 0,
        validityDays: 5,
        paymentBeneficiary: '',
        zelleEmail: '',
        extraNote: '',
        therapistName: '',
        therapistTitle: '',
        therapistCredentials: '',
      };

      await expect(repository.createBudget(dto)).rejects.toThrow('Insert failed');
    });
  });

  describe('deleteBudget', () => {
    it('deletes the budget by id', async () => {
      const builder = createQueryBuilder({ data: null, error: null });
      fromMock.mockReturnValue(builder);

      await repository.deleteBudget('budget-42');

      expect(fromMock).toHaveBeenCalledWith('budgets');
      expect(builder.delete).toHaveBeenCalledTimes(1);
      expect(builder.eq).toHaveBeenCalledWith('id', 'budget-42');
    });

    it('throws when delete fails', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'FK constraint error' } }));

      await expect(repository.deleteBudget('budget-42')).rejects.toThrow('FK constraint error');
    });
  });
});
