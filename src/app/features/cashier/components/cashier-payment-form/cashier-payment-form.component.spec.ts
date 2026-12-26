import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BudgetDocument, DEFAULT_BUDGET_SETTINGS } from '../../../../models/budget.models';
import {
  Patient,
  PatientTreatmentBalance,
  PaymentMethodConfig,
  SessionEvolution,
  Therapist,
} from '../../../../models/clinic.models';
import { ServicePrice } from '../../../../models/service-price.models';
import { ServicePriceService } from '../../../../services/service-price.service';
import {
  CashierPaymentFormComponent,
  CashierSubmitPayload,
} from './cashier-payment-form.component';

describe('CashierPaymentFormComponent', () => {
  let fixture: ComponentFixture<CashierPaymentFormComponent>;
  let component: CashierPaymentFormComponent;
  let onSubmitSpy: ReturnType<typeof vi.fn<(payload: CashierSubmitPayload) => Promise<boolean>>>;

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

  const budgets: BudgetDocument[] = [
    {
      id: 'b-1',
      budgetCode: 'PRES-001',
      patientId: 'p-1',
      historyNumber: 'HC-001',
      city: DEFAULT_BUDGET_SETTINGS.city,
      issuedDate: '2026-12-26',
      patientName: 'María González',
      patientDocument: 'V-12345678',
      patientGender: 'femenino',
      patientAge: 35,
      medicalDiagnosis: 'Lumbalgia',
      items: [
        {
          id: 'i-1',
          description: 'Sesiones de fisioterapia',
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
      createdAt: '2026-12-26T09:00:00Z',
    },
  ];

  const evolutions: SessionEvolution[] = [
    {
      id: 'ev-1',
      appointmentId: 'apt-1',
      patientId: 'p-1',
      therapistId: 't-1',
      date: '2026-12-26',
      painScale: 5,
      mobilityLevel: 'Moderada',
      mobilityNotes: '',
      clinicalNotes: 'Sesión realizada',
      appliedTherapies: [
        {
          optionId: 'laser-alta',
          name: 'Láser Alta Potencia',
          hasAdditionalCharge: true,
        },
      ],
      homeRoutine: [],
    },
  ];

  const activeExtraServices: ServicePrice[] = [
    {
      id: 'svc-laser',
      serviceKey: 'laser-alta',
      name: 'Láser Alta Potencia',
      description: 'Láser de Alta Potencia',
      category: 'adicional',
      priceUsd: 40,
      isSeparateFromConventional: true,
      isSystem: true,
      isActive: true,
      sortOrder: 1,
      updatedAt: '2026-12-01',
    },
  ];

  beforeEach(async () => {
    onSubmitSpy = vi.fn<(payload: CashierSubmitPayload) => Promise<boolean>>().mockResolvedValue(true);

    const servicePriceMock = {
      activeExtraServices: signal(activeExtraServices).asReadonly(),
      defaultSessionPriceUsd: signal(30).asReadonly(),
      getPriceByKey: (key: string, fallback: number) =>
        key === 'laser-alta' ? 40 : fallback,
    };

    await TestBed.configureTestingModule({
      imports: [CashierPaymentFormComponent],
      providers: [
        provideRouter([]),
        { provide: ServicePriceService, useValue: servicePriceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CashierPaymentFormComponent);
    fixture.componentRef.setInput('patients', patients);
    fixture.componentRef.setInput('therapists', therapists);
    fixture.componentRef.setInput('appointments', []);
    fixture.componentRef.setInput('evolutions', evolutions);
    fixture.componentRef.setInput('payments', []);
    fixture.componentRef.setInput('budgets', budgets);
    fixture.componentRef.setInput('paidByBudgetId', new Map<string, number>([['b-1', 100]]));
    fixture.componentRef.setInput('patientBalances', new Map<string, PatientTreatmentBalance>());
    fixture.componentRef.setInput('paymentMethods', paymentMethods);
    fixture.componentRef.setInput('bcvRate', 50);
    fixture.componentRef.setInput('todayIso', '2026-12-26');
    fixture.componentRef.setInput('onSubmitPayment', onSubmitSpy);
    fixture.detectChanges();

    component = fixture.componentInstance;
  });

  it('should create with no patient preselected and detect pending completed sessions today', () => {
    expect(component).toBeTruthy();
    expect(component.selectedPatientId()).toBe('');
    expect(component.pendingCompletedToday().length).toBe(1);
    expect(component.totalChargeUsd()).toBe(30);
    expect(component.totalChargeBs()).toBe(1500);
  });

  it('should require patient selection before submitting', async () => {
    await component.submit();
    expect(component.formError()).toContain('Selecciona un paciente');
    expect(onSubmitSpy).not.toHaveBeenCalled();
  });

  it('should auto-fill session + uncovered extra when selecting a pending session', () => {
    component.selectPendingSession(evolutions[0]);
    fixture.detectChanges();

    expect(component.selectedPatientId()).toBe('p-1');
    expect(component.linkedAppointmentId()).toBe('apt-1');
    expect(component.sessionsCount()).toBe(1);
    expect(component.extraItems().length).toBe(1);
    expect(component.totalChargeUsd()).toBe(70);
  });

  it('should handle mixed payment splits and validate required reference', async () => {
    component.selectPatient(patients[0]);
    fixture.detectChanges();
    component.extraItems.set([]);
    component.sessionsCount.set(2); // $60
    fixture.detectChanges();

    component.splits.set([
      { id: 's-1', methodId: 'pm-cash-usd', amountUsd: 30, reference: '' },
    ]);
    component.addPaymentSplit(); // adds Pago Móvil with remaining $30
    expect(component.splits().length).toBe(2);
    expect(component.isSplitBalanced()).toBe(true);

    // Missing reference on Pago Móvil
    await component.submit();
    expect(component.formError()).toContain('requiere número de referencia');
    expect(onSubmitSpy).not.toHaveBeenCalled();

    // Provide reference and submit
    const secondSplitId = component.splits()[1].id;
    component.onSplitRefInput(secondSplitId, { target: { value: '123456' } } as unknown as Event);

    await component.submit();
    expect(onSubmitSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        patientId: 'p-1',
        amountUsd: 60,
        amountBs: 3000,
        currency: 'Mixto',
      }),
    );
  });

  it('should compute budget remaining balance and submit budget payment', async () => {
    component.selectPatient(patients[0]);
    fixture.detectChanges();
    component.chargeMode.set('budget');
    fixture.detectChanges();

    expect(component.selectedBudget()?.id).toBe('b-1');
    expect(component.selectedBudgetPaidUsd()).toBe(100);
    expect(component.selectedBudgetRemainingUsd()).toBe(200);
    expect(component.totalChargeUsd()).toBe(200);

    await component.submit();
    expect(onSubmitSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        budgetId: 'b-1',
        conceptType: 'Presupuesto completo',
        sessionsCount: 10,
        amountUsd: 200,
      }),
    );
  });
});
