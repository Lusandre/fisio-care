import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Patient,
  PaymentMethodConfig,
  PaymentRecord,
  Therapist,
} from '../../../../models/clinic.models';
import { CashierPaymentsTableComponent } from './cashier-payments-table.component';

describe('CashierPaymentsTableComponent', () => {
  let fixture: ComponentFixture<CashierPaymentsTableComponent>;
  let component: CashierPaymentsTableComponent;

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
    { id: 't-2', fullName: 'Lic. Carlos Ruiz', specialty: 'Deportiva', avatarInitials: 'CR' },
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
      therapistId: 't-2',
      concept: 'Láser',
      conceptType: 'Tratamiento adicional',
      methodId: 'pm-pago-movil',
      methodName: 'Pago Móvil',
      currency: 'Bs',
      amountUsd: 40,
      amountBs: 2000,
      exchangeRate: 50,
      reference: 'REF-888',
      status: 'voided',
    },
    {
      id: 'pay-3',
      date: '2026-12-25',
      time: '14:00',
      patientId: 'p-1',
      therapistId: 't-1',
      concept: 'Sesión ayer',
      conceptType: 'Sesión / Adelanto',
      methodId: 'pm-cash-usd',
      methodName: 'Efectivo USD',
      currency: 'USD',
      amountUsd: 30,
      amountBs: 1500,
      exchangeRate: 50,
      status: 'active',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CashierPaymentsTableComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CashierPaymentsTableComponent);
    fixture.componentRef.setInput('payments', payments);
    fixture.componentRef.setInput('patients', patients);
    fixture.componentRef.setInput('therapists', therapists);
    fixture.componentRef.setInput('paymentMethods', paymentMethods);
    fixture.componentRef.setInput('todayIso', '2026-12-26');
    fixture.componentRef.setInput('canVoid', true);
    fixture.detectChanges();

    component = fixture.componentInstance;
  });

  it('should create and default to today dateScope', () => {
    expect(component).toBeTruthy();
    expect(component.filteredPayments().map((p) => p.id)).toEqual(['pay-1', 'pay-2']);
    expect(component.activeFilteredCount()).toBe(1);
    expect(component.voidedFilteredCount()).toBe(1);
    expect(component.hasActiveFilters()).toBe(false);
  });

  it('should filter by dateScope, therapist, method, and searchQuery', () => {
    component.onDateScopeChange('all');
    expect(component.filteredPayments().length).toBe(3);
    expect(component.hasActiveFilters()).toBe(true);

    component.onTherapistChange('t-2');
    expect(component.filteredPayments().map((p) => p.id)).toEqual(['pay-2']);

    component.resetFilters();
    expect(component.dateScope()).toBe('today');
    expect(component.hasActiveFilters()).toBe(false);

    component.onMethodChange('Pago Móvil');
    expect(component.filteredPayments().map((p) => p.id)).toEqual(['pay-2']);

    component.onMethodChange('all');
    component.onSearchInput({ target: { value: 'ref-888' } } as unknown as Event);
    expect(component.filteredPayments().map((p) => p.id)).toEqual(['pay-2']);
  });

  it('should paginate and format helpers', () => {
    component.onDateScopeChange('all');
    component.onPageSizeChange(2);
    expect(component.totalPages()).toBe(2);
    expect(component.pageRangeLabel()).toBe('Mostrando 1–2 de 3');

    component.nextPage();
    expect(component.safeCurrentPage()).toBe(2);
    expect(component.paginatedPayments().map((p) => p.id)).toEqual(['pay-3']);

    component.prevPage();
    expect(component.safeCurrentPage()).toBe(1);

    expect(component.getPatientName('p-1')).toBe('María González');
    expect(component.getPatientCedula('p-1')).toBe('V-12345678');
    expect(component.getTherapistName('t-1')).toBe('Lcda. Yudleydis León');
    expect(component.getTherapistName(null)).toBe('Sin asignar');
    expect(component.formatEsDate('2026-12-26')).toBe('26/12/2026');
  });

  it('should emit voidPayment output when triggered', () => {
    const spy = vi.fn();
    component.voidPayment.subscribe(spy);
    component.voidPayment.emit(payments[0]);
    expect(spy).toHaveBeenCalledWith(payments[0]);
  });
});
