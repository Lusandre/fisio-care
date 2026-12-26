import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffRole } from '../../core/auth/auth.service';
import { BudgetDocument, DEFAULT_BUDGET_SETTINGS } from '../../models/budget.models';
import { Patient } from '../../models/clinic.models';
import { BudgetService } from '../../services/budget.service';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { ServicePriceService } from '../../services/service-price.service';
import { InitialEvaluationRecord } from '../initial-evaluation/initial-evaluation.models';
import { BudgetsComponent } from './budgets.component';

describe('BudgetsComponent', () => {
  let fixture: ComponentFixture<BudgetsComponent>;
  let component: BudgetsComponent;
  let roleSignal: WritableSignal<StaffRole | null>;
  let budgetsSignal: WritableSignal<BudgetDocument[]>;
  let budgetErrorSignal: WritableSignal<string | null>;
  let budgetServiceMock: {
    budgets: ReturnType<WritableSignal<BudgetDocument[]>['asReadonly']>;
    loading: ReturnType<WritableSignal<boolean>['asReadonly']>;
    saving: ReturnType<WritableSignal<boolean>['asReadonly']>;
    deletingId: ReturnType<WritableSignal<string | null>['asReadonly']>;
    errorMessage: ReturnType<WritableSignal<string | null>['asReadonly']>;
    loadBudgets: ReturnType<typeof vi.fn>;
    createBudget: ReturnType<typeof vi.fn>;
    deleteBudget: ReturnType<typeof vi.fn>;
    buildPlainText: ReturnType<typeof vi.fn>;
  };

  const samplePatient: Patient = {
    id: 'p-1',
    fullName: 'María González',
    cedula: 'V-12345678',
    phone: '0414-1234567',
    birthDate: '1990-05-10',
    activePackage: null,
    clinicalAssessment: {
      weightKg: 60,
      heightCm: 165,
      origin: 'Particular',
      medicalDiagnosis: 'Cervicalgia',
      mainSymptom: 'Dolor cuello',
      affectedZones: [],
      updatedAt: '2026-12-26',
    },
  };

  const sampleHistory = {
    historyNumber: 'HC-001',
    fullName: 'María González',
    cedulaPrefix: 'V-',
    cedulaNumber: '12345678',
    age: 36,
    medicalDiagnosis: 'Cervicalgia crónica',
    recommendedSessions: 12,
  } as unknown as InitialEvaluationRecord;

  const sampleBudget: BudgetDocument = {
    id: 'b-1',
    budgetCode: 'PRES-001',
    patientId: 'p-1',
    historyNumber: 'HC-001',
    city: DEFAULT_BUDGET_SETTINGS.city,
    issuedDate: '2026-12-26',
    patientName: 'María González',
    patientDocument: 'V-12345678',
    patientGender: 'femenino',
    patientAge: 36,
    medicalDiagnosis: 'Cervicalgia crónica',
    items: [
      {
        id: 'i-1',
        description: 'sesiones de fisioterapia',
        quantity: 10,
        unitPriceUsd: 30,
        isSeparateFromConventional: false,
      },
    ],
    totalUsd: 300,
    validityDays: 5,
    paymentBeneficiary: DEFAULT_BUDGET_SETTINGS.paymentBeneficiary,
    zelleEmail: DEFAULT_BUDGET_SETTINGS.zelleEmail,
    extraNote: DEFAULT_BUDGET_SETTINGS.extraNote,
    therapistName: DEFAULT_BUDGET_SETTINGS.therapistName,
    therapistTitle: DEFAULT_BUDGET_SETTINGS.therapistTitle,
    therapistCredentials: DEFAULT_BUDGET_SETTINGS.therapistCredentials,
    createdAt: '2026-12-26T10:00:00Z',
  };

  beforeEach(async () => {
    roleSignal = signal<StaffRole | null>('admin');
    budgetsSignal = signal<BudgetDocument[]>([sampleBudget]);
    budgetErrorSignal = signal<string | null>(null);

    budgetServiceMock = {
      budgets: budgetsSignal.asReadonly(),
      loading: signal(false).asReadonly(),
      saving: signal(false).asReadonly(),
      deletingId: signal<string | null>(null).asReadonly(),
      errorMessage: budgetErrorSignal.asReadonly(),
      loadBudgets: vi.fn().mockResolvedValue(undefined),
      createBudget: vi.fn().mockResolvedValue(sampleBudget),
      deleteBudget: vi.fn().mockResolvedValue(true),
      buildPlainText: vi.fn().mockReturnValue('Presupuesto texto plano'),
    };

    const clinicStateMock = {
      todayIso: '2026-12-26',
      bcvRate: signal(50).asReadonly(),
      patients: signal([samplePatient]).asReadonly(),
      getPatientById: (id: string) => (id === 'p-1' ? samplePatient : undefined),
    };

    const historiesMock = {
      histories: signal([sampleHistory]).asReadonly(),
      getHistoriesByCedula: (ced: string) =>
        ced.includes('12345678') ? [sampleHistory] : [],
    };

    const servicePriceMock = {
      activeServices: signal([]).asReadonly(),
      defaultSessionPriceUsd: signal(30).asReadonly(),
    };

    const authMock = {
      role: roleSignal.asReadonly(),
      hasAnyRole: (roles: StaffRole[]) => {
        const r = roleSignal();
        return r !== null && roles.includes(r);
      },
    };

    await TestBed.configureTestingModule({
      imports: [BudgetsComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
        { provide: BudgetService, useValue: budgetServiceMock },
        { provide: ClinicStateService, useValue: clinicStateMock },
        { provide: MedicalHistoriesService, useValue: historiesMock },
        { provide: ServicePriceService, useValue: servicePriceMock },
        { provide: AuthService, useValue: authMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BudgetsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create in list mode with admin permissions', () => {
    expect(component).toBeTruthy();
    expect(component.viewMode()).toBe('list');
    expect(component.isAdmin()).toBe(true);
    expect(component.canCreateBudget()).toBe(true);
  });

  it('should open create editor and return to list', () => {
    component.openCreateBudget();
    expect(component.viewMode()).toBe('editor');
    expect(component.editorMobileTab()).toBe('form');

    component.backToList();
    expect(component.viewMode()).toBe('list');
  });

  it('should populate draft when selecting patient with linked history', () => {
    component.openCreateBudget();
    component.onSelectPatient('p-1');

    expect(component.draft().patientId).toBe('p-1');
    expect(component.draft().historyNumber).toBe('HC-001');
    expect(component.draft().patientName).toBe('María González');
    expect(component.draft().items[0].quantity).toBe(12);
    expect(component.draft().totalUsd).toBe(360);
  });

  it('should validate required patient name and items before saving', async () => {
    component.openCreateBudget();
    await component.onSave();
    expect(component.actionError()).toContain('nombre del paciente');
    expect(budgetServiceMock.createBudget).not.toHaveBeenCalled();

    component.draft.update((d) => ({ ...d, patientName: 'María', items: [] }));
    await component.onSave();
    expect(component.actionError()).toContain('al menos un paso');
  });

  it('should save valid budget and switch back to list with successMessage', async () => {
    component.openCreateBudget();
    component.onSelectPatient('p-1');

    await component.onSave();

    expect(budgetServiceMock.createBudget).toHaveBeenCalled();
    expect(component.viewMode()).toBe('list');
    expect(component.successMessage()).toContain('PRES-001');
  });

  it('should load saved budget into read-only view mode and allow duplicating as new', () => {
    component.onViewSavedBudget(sampleBudget);
    expect(component.viewMode()).toBe('view');
    expect(component.activeBudgetCode()).toBe('PRES-001');
    expect(component.previewData().patientName).toBe('María González');

    component.onDuplicateActiveBudget();
    expect(component.viewMode()).toBe('editor');
    expect(component.activeBudgetCode()).toBeNull();
    expect(component.editorMobileTab()).toBe('form');
  });

  it('should require discard confirmation when leaving a dirty editor draft', () => {
    component.openCreateBudget();
    component.onSelectPatient('p-1');
    expect(component.isDirty()).toBe(true);

    component.backToList();
    expect(component.confirmDiscard()).toBe(true);
    expect(component.viewMode()).toBe('editor');

    component.backToList();
    expect(component.confirmDiscard()).toBe(false);
    expect(component.viewMode()).toBe('list');
  });

  it('should delete saved budget and show feedback', async () => {
    await component.onDeleteSavedBudget('b-1');
    expect(budgetServiceMock.deleteBudget).toHaveBeenCalledWith('b-1');
    expect(component.successMessage()).toContain('eliminado');

    component.dismissFeedback();
    expect(component.successMessage()).toBeNull();
  });

  it('should trigger window.print and restore document title on afterprint', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const originalTitle = document.title;

    component.onViewSavedBudget(sampleBudget);
    component.onPrint();

    expect(printSpy).toHaveBeenCalled();
    expect(document.title).toContain('PRES-001');
    expect(document.body.classList.contains('printing-budget-sheet')).toBe(true);

    window.dispatchEvent(new Event('afterprint'));
    expect(document.title).toBe(originalTitle);
    expect(document.body.classList.contains('printing-budget-sheet')).toBe(false);
  });
});
