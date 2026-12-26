import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { BudgetDocument, DEFAULT_BUDGET_SETTINGS } from '../../../../models/budget.models';
import { BudgetTableComponent } from './budget-table.component';

describe('BudgetTableComponent', () => {
  let fixture: ComponentFixture<BudgetTableComponent>;
  let component: BudgetTableComponent;

  function makeBudget(overrides: Partial<BudgetDocument>): BudgetDocument {
    return {
      id: 'b-1',
      budgetCode: 'PRES-001',
      patientId: 'p-1',
      historyNumber: 'HC-001',
      city: DEFAULT_BUDGET_SETTINGS.city,
      issuedDate: '2026-12-25',
      patientName: 'María González',
      patientDocument: 'V-12345678',
      patientGender: 'femenino',
      patientAge: 34,
      medicalDiagnosis: 'Lumbalgia',
      items: [],
      totalUsd: 300,
      validityDays: 5,
      paymentBeneficiary: DEFAULT_BUDGET_SETTINGS.paymentBeneficiary,
      zelleEmail: DEFAULT_BUDGET_SETTINGS.zelleEmail,
      extraNote: DEFAULT_BUDGET_SETTINGS.extraNote,
      therapistName: DEFAULT_BUDGET_SETTINGS.therapistName,
      therapistTitle: DEFAULT_BUDGET_SETTINGS.therapistTitle,
      therapistCredentials: DEFAULT_BUDGET_SETTINGS.therapistCredentials,
      createdAt: '2026-12-25T10:00:00Z',
      ...overrides,
    };
  }

  const budgets: BudgetDocument[] = [
    makeBudget({
      id: 'b-1',
      budgetCode: 'PRES-001',
      patientName: 'María González',
      historyNumber: 'HC-001',
      issuedDate: '2026-12-25',
      validityDays: 5,
    }),
    makeBudget({
      id: 'b-2',
      budgetCode: 'PRES-002',
      patientName: 'Carlos Pérez',
      historyNumber: null,
      issuedDate: '2026-12-01',
      validityDays: 5,
    }),
    makeBudget({
      id: 'b-3',
      budgetCode: 'PRES-003',
      patientName: 'Ana Torres',
      historyNumber: 'HC-003',
      issuedDate: '2026-12-24',
      validityDays: 10,
    }),
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BudgetTableComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(BudgetTableComponent);
    fixture.componentRef.setInput('budgets', budgets);
    fixture.componentRef.setInput('todayIso', '2026-12-26');
    fixture.componentRef.setInput('isAdmin', true);
    fixture.detectChanges();

    component = fixture.componentInstance;
  });

  it('should create and list all budgets with pagination metadata', () => {
    expect(component).toBeTruthy();
    expect(component.totalItems()).toBe(3);
    expect(component.totalPages()).toBe(1);
    expect(component.pageRangeLabel()).toBe('Mostrando 1–3 de 3');
    expect(component.hasActiveFilters()).toBe(false);
  });

  it('should filter by searchQuery, validityFilter, and historyFilter', () => {
    component.onSearchInput({ target: { value: 'carlos' } } as unknown as Event);
    expect(component.filteredBudgets().map((b) => b.id)).toEqual(['b-2']);
    expect(component.hasActiveFilters()).toBe(true);

    component.resetFilters();
    expect(component.hasActiveFilters()).toBe(false);

    component.onValidityChange('expired');
    expect(component.filteredBudgets().map((b) => b.id)).toEqual(['b-2']);

    component.onValidityChange('active');
    expect(component.filteredBudgets().map((b) => b.id)).toEqual(['b-1', 'b-3']);

    component.onValidityChange('all');
    component.onHistoryChange('unlinked');
    expect(component.filteredBudgets().map((b) => b.id)).toEqual(['b-2']);

    component.onHistoryChange('linked');
    expect(component.filteredBudgets().map((b) => b.id)).toEqual(['b-1', 'b-3']);
  });

  it('should paginate and reset page to 1 when filters change', () => {
    component.onPageSizeChange(2);
    expect(component.totalPages()).toBe(2);
    expect(component.paginatedBudgets().map((b) => b.id)).toEqual(['b-1', 'b-2']);

    component.nextPage();
    expect(component.safeCurrentPage()).toBe(2);
    expect(component.paginatedBudgets().map((b) => b.id)).toEqual(['b-3']);

    component.prevPage();
    expect(component.safeCurrentPage()).toBe(1);

    component.nextPage();
    component.onValidityChange('active');
    expect(component.safeCurrentPage()).toBe(1);
  });

  it('should correctly evaluate isExpired using business days and require delete confirmation', () => {
    expect(component.isExpired(budgets[0], '2026-12-26')).toBe(false);
    expect(component.isExpired(budgets[1], '2026-12-26')).toBe(true);
    expect(component.formatDate('2026-12-25')).toBe('25/12/2026');

    component.requestDelete('b-1');
    expect(component.confirmDeleteId()).toBe('b-1');
    component.cancelDelete();
    expect(component.confirmDeleteId()).toBeNull();
  });
});
