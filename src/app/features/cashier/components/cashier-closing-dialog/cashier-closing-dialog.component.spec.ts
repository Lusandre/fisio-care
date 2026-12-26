import { Signal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Patient,
  PaymentMethodConfig,
  PaymentRecord,
  Therapist,
} from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { CashierClosingDialogComponent } from './cashier-closing-dialog.component';

interface TestableClosingDialog {
  dateControl: FormControl<string>;
  dayPayments: Signal<PaymentRecord[]>;
  activeDayPayments: Signal<PaymentRecord[]>;
  voidedDayPayments: Signal<PaymentRecord[]>;
  methodBreakdown: Signal<
    { methodName: string; currency: 'USD' | 'Bs'; count: number; totalUsd: number; totalBs: number }[]
  >;
  totalUsdCollected: Signal<number>;
  totalBsCollected: Signal<number>;
  totalRefUsd: Signal<number>;
  getPatientName(patientId: string): string;
  getTherapistName(therapistId?: string | null): string;
  formatEsDate(iso: string): string;
  printReport(): void;
  exportCsv(): void;
  close(): void;
}

describe('CashierClosingDialogComponent', () => {
  let fixture: ComponentFixture<CashierClosingDialogComponent>;
  let component: TestableClosingDialog;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: Signal<string>;
  };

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

  const payments: PaymentRecord[] = [
    {
      id: 'pay-1',
      date: '2026-12-26',
      time: '09:00',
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
    },
    {
      id: 'pay-2',
      date: '2026-12-26',
      time: '10:00',
      patientId: 'p-1',
      therapistId: 't-1',
      concept: 'Pago mixto',
      conceptType: 'Sesión / Adelanto',
      methodId: 'pm-cash-usd',
      methodName: 'Efectivo USD + Pago Móvil',
      currency: 'Mixto',
      amountUsd: 50,
      amountBs: 2500,
      exchangeRate: 50,
      status: 'active',
      paymentSplits: [
        {
          id: 'sp-1',
          methodId: 'pm-cash-usd',
          methodName: 'Efectivo USD',
          currency: 'USD',
          amountUsd: 20,
          amountBs: 1000,
        },
        {
          id: 'sp-2',
          methodId: 'pm-pago-movil',
          methodName: 'Pago Móvil',
          currency: 'Bs',
          amountUsd: 30,
          amountBs: 1500,
          reference: '998877',
        },
      ],
    },
    {
      id: 'pay-3',
      date: '2026-12-26',
      time: '11:00',
      patientId: 'p-1',
      therapistId: null,
      concept: 'Anulado',
      conceptType: 'Sesión / Adelanto',
      methodId: 'pm-cash-usd',
      methodName: 'Efectivo USD',
      currency: 'USD',
      amountUsd: 40,
      amountBs: 2000,
      exchangeRate: 50,
      status: 'voided',
      voidReason: 'Duplicado',
    },
  ];

  beforeEach(async () => {
    dialogRefMock = {
      dialogId: 3,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal('open').asReadonly(),
    };

    const stateMock = {
      todayIso: '2026-12-26',
      payments: signal(payments).asReadonly(),
      paymentMethods,
      getPatientById: (id: string) => patients.find((p) => p.id === id),
      getTherapistById: (id: string) => therapists.find((t) => t.id === id),
    };

    await TestBed.configureTestingModule({
      imports: [CashierClosingDialogComponent],
      providers: [
        { provide: ClinicStateService, useValue: stateMock },
        { provide: BrnDialogRef, useValue: dialogRefMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CashierClosingDialogComponent);
    component = fixture.componentInstance as unknown as TestableClosingDialog;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create and compute active vs voided payments and method breakdown', () => {
    expect(fixture.componentInstance).toBeTruthy();
    expect(component.dayPayments().length).toBe(3);
    expect(component.activeDayPayments().length).toBe(2);
    expect(component.voidedDayPayments().length).toBe(1);

    expect(component.totalUsdCollected()).toBe(50);
    expect(component.totalBsCollected()).toBe(1500);
    expect(component.totalRefUsd()).toBe(80);

    const breakdown = component.methodBreakdown();
    expect(breakdown.find((r) => r.methodName === 'Efectivo USD')?.count).toBe(2);
    expect(breakdown.find((r) => r.methodName === 'Pago Móvil')?.totalBs).toBe(1500);
  });

  it('should format dates and resolve names', () => {
    expect(component.formatEsDate('2026-12-26')).toBe('26/12/2026');
    expect(component.getPatientName('p-1')).toBe('María González');
    expect(component.getTherapistName('t-1')).toBe('Lcda. Yudleydis León');
    expect(component.getTherapistName(null)).toBe('Sin asignar');
  });

  it('should filter payments when selected date changes', () => {
    component.dateControl.setValue('2026-12-25');
    expect(component.dayPayments()).toEqual([]);
    expect(component.totalRefUsd()).toBe(0);
  });

  it('should close dialog when close is called', () => {
    component.close();
    expect(dialogRefMock.close).toHaveBeenCalled();
  });

  it('should invoke window.print on printReport', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    component.printReport();
    expect(printSpy).toHaveBeenCalled();
  });
});
