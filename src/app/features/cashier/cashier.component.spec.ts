import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { of, Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffRole } from '../../core/auth/auth.service';
import {
  ExchangeRateSource,
  Patient,
  PatientTreatmentBalance,
  PaymentMethodConfig,
  PaymentRecord,
  Therapist,
} from '../../models/clinic.models';
import { BudgetService } from '../../services/budget.service';
import { ClinicStateService } from '../../services/clinic-state.service';
import { ServicePriceService } from '../../services/service-price.service';
import { CashierComponent } from './cashier.component';
import { CashierSubmitPayload } from './components/cashier-payment-form/cashier-payment-form.component';
import { VoidPaymentDialogResult } from './components/void-payment-dialog/void-payment-dialog.component';

describe('CashierComponent', () => {
  let fixture: ComponentFixture<CashierComponent>;
  let component: CashierComponent;
  let roleSignal: WritableSignal<StaffRole | null>;
  let addPaymentSpy: ReturnType<typeof vi.fn>;
  let updateBcvSpy: ReturnType<typeof vi.fn>;
  let dialogOpenSpy: ReturnType<typeof vi.fn>;
  let closedSubject: Subject<VoidPaymentDialogResult | undefined>;

  const patients: Patient[] = [
    {
      id: 'p-1',
      fullName: 'María González',
      cedula: 'V-12345678',
      phone: '0414-1234567',
      activePackage: null,
      clinicalAssessment: {
        weightKg: 60,
        heightCm: 165,
        origin: 'Particular',
        medicalDiagnosis: 'Lumbalgia',
        mainSymptom: 'Dolor',
        affectedZones: [],
        updatedAt: '2026-12-26',
      },
    },
  ];

  const therapists: Therapist[] = [
    { id: 't-1', fullName: 'Lcda. Yudleydis León', specialty: 'Trauma', avatarInitials: 'YL' },
  ];

  const paymentMethods: PaymentMethodConfig[] = [
    { id: 'pm-cash-usd', name: 'Efectivo USD', currency: 'USD', requiresReference: false },
    { id: 'pm-pago-movil', name: 'Pago Móvil', currency: 'Bs', requiresReference: true },
  ];

  const samplePayment: PaymentRecord = {
    id: 'pay-1',
    date: '2026-12-26',
    time: '09:30',
    patientId: 'p-1',
    therapistId: 't-1',
    concept: '1 sesión',
    conceptType: 'Sesión / Adelanto',
    methodId: 'pm-cash-usd',
    methodName: 'Efectivo USD',
    currency: 'USD',
    amountUsd: 30,
    amountBs: 1500,
    exchangeRate: 50,
    status: 'active',
  };

  beforeEach(async () => {
    roleSignal = signal<StaffRole | null>('admin');
    addPaymentSpy = vi.fn().mockResolvedValue(undefined);
    updateBcvSpy = vi.fn().mockResolvedValue(true);
    closedSubject = new Subject<VoidPaymentDialogResult | undefined>();
    dialogOpenSpy = vi.fn().mockReturnValue({ closed$: closedSubject.asObservable() });

    const stateMock = {
      todayIso: '2026-12-26',
      todayUsdTotal: signal(30).asReadonly(),
      todayBsTotal: signal(0).asReadonly(),
      todayPayments: signal([samplePayment]).asReadonly(),
      bcvRate: signal(50).asReadonly(),
      bcvSource: signal<ExchangeRateSource>('dolarapi').asReadonly(),
      bcvUpdatedAt: signal<string | null>('2026-12-26T08:00:00Z').asReadonly(),
      patients: signal(patients).asReadonly(),
      therapists: signal(therapists).asReadonly(),
      appointments: signal([]).asReadonly(),
      evolutions: signal([]).asReadonly(),
      payments: signal([samplePayment]).asReadonly(),
      paidByBudgetId: signal(new Map<string, number>()).asReadonly(),
      patientBalancesMap: signal(new Map<string, PatientTreatmentBalance>()).asReadonly(),
      paymentMethods,
      getPatientById: (id: string) => patients.find((p) => p.id === id),
      addPayment: addPaymentSpy,
      updateManualBcvRate: updateBcvSpy,
    };

    const budgetServiceMock = {
      budgets: signal([]).asReadonly(),
    };

    const servicePriceMock = {
      activeExtraServices: signal([]).asReadonly(),
      defaultSessionPriceUsd: signal(30).asReadonly(),
      getPriceByKey: (_k: string, fallback: number) => fallback,
    };

    await TestBed.configureTestingModule({
      imports: [CashierComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({ patientId: 'p-1' })),
            snapshot: { queryParamMap: convertToParamMap({ patientId: 'p-1' }) },
          },
        },
        { provide: ClinicStateService, useValue: stateMock },
        { provide: BudgetService, useValue: budgetServiceMock },
        { provide: ServicePriceService, useValue: servicePriceMock },
        { provide: AuthService, useValue: { role: roleSignal.asReadonly() } },
        { provide: HlmDialogService, useValue: { open: dialogOpenSpy } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CashierComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create with initialPatientId from query params and role-based canEditBcv', () => {
    expect(component).toBeTruthy();
    expect(component.initialPatientId()).toBe('p-1');
    expect(component.canEditBcv()).toBe(true);

    roleSignal.set('fisioterapeuta');
    expect(component.canEditBcv()).toBe(false);

    roleSignal.set('recepcion');
    expect(component.canEditBcv()).toBe(true);
  });

  it('should handle payment submission success and failure', async () => {
    const payload: CashierSubmitPayload = {
      patientId: 'p-1',
      therapistId: 't-1',
      budgetId: null,
      concept: '1 sesión',
      conceptType: 'Sesión / Adelanto',
      sessionsCount: 1,
      lineItems: [],
      paymentSplits: [],
      methodId: 'pm-cash-usd',
      methodName: 'Efectivo USD',
      currency: 'USD',
      amountUsd: 30,
      amountBs: 1500,
      exchangeRate: 50,
    };

    const ok = await component.handlePaymentSubmit(payload);
    expect(ok).toBe(true);
    expect(addPaymentSpy).toHaveBeenCalledWith(payload);
    expect(component.successMessage()).toContain('Cobro registrado');

    addPaymentSpy.mockRejectedValueOnce(new Error('DB error'));
    const failed = await component.handlePaymentSubmit(payload);
    expect(failed).toBe(false);
    expect(component.errorMessage()).toBeTruthy();
  });

  it('should handle BCV rate updates', async () => {
    const ok = await component.handleSaveBcvRate(52.5);
    expect(ok).toBe(true);
    expect(updateBcvSpy).toHaveBeenCalledWith(52.5);
    expect(component.successMessage()).toContain('52.50');

    updateBcvSpy.mockResolvedValueOnce(false);
    const fail = await component.handleSaveBcvRate(55);
    expect(fail).toBe(false);
    expect(component.errorMessage()).toContain('No se pudo actualizar');
  });

  it('should open closing dialog and void dialog and show voided feedback', () => {
    component.openClosingDialog();
    expect(dialogOpenSpy).toHaveBeenCalled();

    component.openVoidDialog(samplePayment);
    closedSubject.next({ voided: true });
    expect(component.successMessage()).toContain('anulado correctamente');

    component.dismissFeedback();
    expect(component.successMessage()).toBeNull();
    expect(component.errorMessage()).toBeNull();
  });
});
