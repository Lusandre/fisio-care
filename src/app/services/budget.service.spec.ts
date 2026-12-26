import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../core/auth/auth.service';
import {
  BUDGET_REPOSITORY,
  BudgetRepository,
} from '../core/repositories/budget.repository';
import {
  BudgetDocument,
  CreateBudgetDto,
  DEFAULT_BUDGET_SETTINGS,
  formatIsoDateShort,
  isBudgetExpired,
} from '../models/budget.models';
import {
  BudgetService,
  formatSpanishDateLong,
} from './budget.service';

function makeBudgetDto(overrides: Partial<CreateBudgetDto> = {}): CreateBudgetDto {
  return {
    patientId: 'pat-1',
    historyNumber: 'HIST-2026-001',
    city: DEFAULT_BUDGET_SETTINGS.city,
    issuedDate: '2026-12-20',
    patientName: 'Carlos Pérez',
    patientDocument: 'V-18.500.100',
    patientGender: 'masculino',
    patientAge: 34,
    medicalDiagnosis: 'Lumbalgia mecánica',
    items: [
      {
        id: 'item-1',
        description: 'sesiones de fisioterapia',
        quantity: 10,
        unitPriceUsd: 30,
        isSeparateFromConventional: false,
      },
      {
        id: 'item-2',
        description: 'Aplicación de Onda de Choque',
        quantity: 3,
        unitPriceUsd: 80,
        isSeparateFromConventional: true,
      },
    ],
    totalUsd: 540,
    validityDays: 5,
    paymentBeneficiary: DEFAULT_BUDGET_SETTINGS.paymentBeneficiary,
    zelleEmail: DEFAULT_BUDGET_SETTINGS.zelleEmail,
    extraNote: '',
    therapistName: DEFAULT_BUDGET_SETTINGS.therapistName,
    therapistTitle: DEFAULT_BUDGET_SETTINGS.therapistTitle,
    therapistCredentials: DEFAULT_BUDGET_SETTINGS.therapistCredentials,
    ...overrides,
  };
}

describe('BudgetService', () => {
  let service: BudgetService;
  let userSignal: ReturnType<typeof signal<{ id: string } | null>>;
  let repoMock: {
    loadBudgets: ReturnType<typeof vi.fn>;
    createBudget: ReturnType<typeof vi.fn>;
    deleteBudget: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    localStorage.clear();
    userSignal = signal<{ id: string } | null>(null);
    repoMock = {
      loadBudgets: vi.fn().mockResolvedValue([]),
      createBudget: vi.fn(),
      deleteBudget: vi.fn().mockResolvedValue(undefined),
    };

    TestBed.configureTestingModule({
      providers: [
        BudgetService,
        { provide: BUDGET_REPOSITORY, useValue: repoMock as unknown as BudgetRepository },
        { provide: AuthService, useValue: { user: userSignal } },
      ],
    });

    service = TestBed.inject(BudgetService);
  });

  describe('helper formatters', () => {
    it('formats ISO dates into long Spanish and DD/MM/YYYY formats', () => {
      expect(formatSpanishDateLong('2026-03-05')).toBe('05 de Marzo del 2026');
      expect(formatSpanishDateLong('2026-12-20')).toBe('20 de Diciembre del 2026');
      expect(formatSpanishDateLong('invalid-date')).toBe('invalid-date');
      expect(formatIsoDateShort('2026-03-05')).toBe('05/03/2026');
    });

    it('calculates business-day expiration skipping weekends', () => {
      // Friday 2026-12-18 + 5 business days = Friday 2026-12-25
      expect(isBudgetExpired('2026-12-18', 5, '2026-12-25')).toBe(false);
      expect(isBudgetExpired('2026-12-18', 5, '2026-12-26')).toBe(true);
    });
  });

  it('creates and deletes budgets locally when unauthenticated', async () => {
    const dto = makeBudgetDto();
    const created = await service.createBudget(dto);

    expect(created).not.toBeNull();
    expect(created?.budgetCode).toBe('PRES-0001');
    expect(service.budgets().length).toBe(1);

    const deleted = await service.deleteBudget(created!.id);
    expect(deleted).toBe(true);
    expect(service.budgets().length).toBe(0);
    expect(repoMock.createBudget).not.toHaveBeenCalled();
  });

  it('loads, creates, and deletes budgets via repository when authenticated', async () => {
    const remoteDoc: BudgetDocument = {
      ...makeBudgetDto(),
      id: 'db-1',
      budgetCode: 'PRES-0010',
      createdAt: '2026-12-20T12:00:00.000Z',
    };
    repoMock.loadBudgets.mockResolvedValue([remoteDoc]);
    repoMock.createBudget.mockResolvedValue({
      ...remoteDoc,
      id: 'db-2',
      budgetCode: 'PRES-0011',
    });

    userSignal.set({ id: 'user-1' });
    await service.loadBudgets();
    expect(service.budgets()).toEqual([remoteDoc]);
    expect(service.loading()).toBe(false);

    const created = await service.createBudget(makeBudgetDto());
    expect(created?.id).toBe('db-2');
    expect(service.budgets().map((b) => b.id)).toEqual(['db-2', 'db-1']);

    const deleted = await service.deleteBudget('db-2');
    expect(deleted).toBe(true);
    expect(repoMock.deleteBudget).toHaveBeenCalledWith('db-2');
    expect(service.budgets().map((b) => b.id)).toEqual(['db-1']);
  });

  it('sets errorMessage when repository load, create, or delete fails', async () => {
    userSignal.set({ id: 'user-1' });
    repoMock.loadBudgets.mockRejectedValue(new Error('Load failure'));
    await service.loadBudgets();
    expect(service.errorMessage()).toBe('Load failure');
    expect(service.loading()).toBe(false);

    repoMock.createBudget.mockRejectedValue(new Error('Create failure'));
    const created = await service.createBudget(makeBudgetDto());
    expect(created).toBeNull();
    expect(service.errorMessage()).toBeTruthy();
    expect(service.saving()).toBe(false);

    repoMock.deleteBudget.mockRejectedValue(new Error('Delete failure'));
    const deleted = await service.deleteBudget('db-1');
    expect(deleted).toBe(false);
    expect(service.errorMessage()).toBeTruthy();
  });

  it('builds plain text summary with dynamic therapist/payment data, BCV rate conversion and optional Zelle line', () => {
    const dto = makeBudgetDto({
      therapistName: 'Lcda. Ana Pérez',
      paymentBeneficiary: 'Banco Mercantil · 0105-0000-00-0000000000',
    });
    const text = service.buildPlainText(dto, 50);

    expect(text).toContain('Lcda. Ana Pérez');
    expect(text).toContain('Banco Mercantil · 0105-0000-00-0000000000');
    expect(text).toContain('PUERTO LA CRUZ, 20 de Diciembre del 2026');
    expect(text).toContain('Tasa Ref. BCV: 50.00 Bs./USD');
    expect(text).toContain('Paciente: Carlos Pérez | C.I.: V-18.500.100 | Edad: 34 años');
    expect(text).toContain('• 10 x sesiones de fisioterapia — P. Unit.: $30.00 | Subtotal: $300.00 (Bs. 15000.00)');
    expect(text).toContain('MONTO TOTAL A CANCELAR: $540.00 | Bs. 27000.00');
    expect(text).toContain(`Zelle: ${DEFAULT_BUDGET_SETTINGS.zelleEmail}`);
  });
});
