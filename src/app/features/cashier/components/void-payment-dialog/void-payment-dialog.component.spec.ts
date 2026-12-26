import { DIALOG_DATA } from '@angular/cdk/dialog';
import { Signal, WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaymentRecord } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import {
  VoidPaymentDialogComponent,
  VoidPaymentDialogContext,
} from './void-payment-dialog.component';

interface TestableVoidPaymentDialog {
  saving: WritableSignal<boolean>;
  submitted: WritableSignal<boolean>;
  errorMessage: WritableSignal<string | null>;
  form: FormGroup<{ reason: FormControl<string> }>;
  formatEsDate(iso: string): string;
  hasReasonError(): boolean;
  cancel(): void;
  confirm(): Promise<void>;
}

describe('VoidPaymentDialogComponent', () => {
  let fixture: ComponentFixture<VoidPaymentDialogComponent>;
  let component: TestableVoidPaymentDialog;
  let voidPaymentSpy: ReturnType<typeof vi.fn>;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: Signal<string>;
  };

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
    voidPaymentSpy = vi.fn().mockResolvedValue({ ok: true });
    dialogRefMock = {
      dialogId: 4,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal('open').asReadonly(),
    };

    const ctx: VoidPaymentDialogContext = {
      payment: samplePayment,
      patientName: 'María González',
    };

    await TestBed.configureTestingModule({
      imports: [VoidPaymentDialogComponent],
      providers: [
        { provide: ClinicStateService, useValue: { voidPayment: voidPaymentSpy } },
        { provide: BrnDialogRef, useValue: dialogRefMock },
        { provide: DIALOG_DATA, useValue: ctx },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(VoidPaymentDialogComponent);
    component = fixture.componentInstance as unknown as TestableVoidPaymentDialog;
    fixture.detectChanges();
  });

  it('should create and format ISO date', () => {
    expect(fixture.componentInstance).toBeTruthy();
    expect(component.formatEsDate('2026-12-26')).toBe('26/12/2026');
    expect(component.hasReasonError()).toBe(false);
  });

  it('should validate reason length before calling voidPayment', async () => {
    component.form.controls.reason.setValue('ab');

    await component.confirm();

    expect(component.submitted()).toBe(true);
    expect(component.hasReasonError()).toBe(true);
    expect(voidPaymentSpy).not.toHaveBeenCalled();
  });

  it('should void payment and close dialog with voided: true on success', async () => {
    component.form.controls.reason.setValue('Cobro duplicado por error');

    await component.confirm();

    expect(voidPaymentSpy).toHaveBeenCalledWith('pay-1', 'Cobro duplicado por error');
    expect(dialogRefMock.close).toHaveBeenCalledWith({ voided: true });
    expect(component.saving()).toBe(false);
  });

  it('should show errorMessage and keep dialog open when voidPayment fails', async () => {
    voidPaymentSpy.mockResolvedValueOnce({ ok: false, error: 'Sin permisos' });
    component.form.controls.reason.setValue('Error en monto');

    await component.confirm();

    expect(component.errorMessage()).toBe('Sin permisos');
    expect(dialogRefMock.close).not.toHaveBeenCalled();
  });

  it('should close with voided: false on cancel', () => {
    component.cancel();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ voided: false });
  });
});
