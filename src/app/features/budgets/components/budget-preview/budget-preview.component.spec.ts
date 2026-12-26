import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_BUDGET_SETTINGS } from '../../../../models/budget.models';
import {
  BudgetPreviewComponent,
  BudgetPreviewData,
} from './budget-preview.component';

describe('BudgetPreviewComponent', () => {
  let fixture: ComponentFixture<BudgetPreviewComponent>;
  let component: BudgetPreviewComponent;

  const sampleData: BudgetPreviewData = {
    city: 'PUERTO LA CRUZ',
    issuedDate: '2026-12-26',
    bcvRate: 50,
    patientName: 'María González',
    patientDocument: 'V-12345678',
    patientGender: 'femenino',
    patientAge: 35,
    medicalDiagnosis: 'Lumbalgia mecánica',
    historyNumber: 'HC-001',
    items: [
      {
        id: 'i-1',
        description: 'Sesiones de fisioterapia',
        quantity: 10,
        unitPriceUsd: 30,
        isSeparateFromConventional: false,
      },
      {
        id: 'i-2',
        description: '   ',
        quantity: 0,
        unitPriceUsd: 40,
        isSeparateFromConventional: true,
      },
    ],
    totalUsd: 340,
    validityDays: 5,
    paymentBeneficiary: DEFAULT_BUDGET_SETTINGS.paymentBeneficiary,
    zelleEmail: DEFAULT_BUDGET_SETTINGS.zelleEmail,
    extraNote: '',
    therapistName: DEFAULT_BUDGET_SETTINGS.therapistName,
    therapistTitle: DEFAULT_BUDGET_SETTINGS.therapistTitle,
    therapistCredentials: DEFAULT_BUDGET_SETTINGS.therapistCredentials,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BudgetPreviewComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(BudgetPreviewComponent);
    fixture.componentRef.setInput('data', sampleData);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('should create and compute tableRows with clamped quantities and fallback descriptions', () => {
    expect(component).toBeTruthy();
    const rows = component.tableRows();
    expect(rows.length).toBe(2);
    expect(rows[0]).toEqual({
      quantity: 10,
      description: 'Sesiones de fisioterapia',
      unitPriceUsd: 30,
      subtotalUsd: 300,
      subtotalBs: 15000,
    });
    expect(rows[1]).toEqual({
      quantity: 1,
      description: 'Sesión de fisioterapia',
      unitPriceUsd: 40,
      subtotalUsd: 40,
      subtotalBs: 2000,
    });
  });

  it('should compute totalBs, formattedDate, and fallback importantNote', () => {
    expect(component.totalBs()).toBe(17000);
    expect(component.formattedDate().toLowerCase()).toContain('diciembre');
    expect(component.importantNote()).toBe(DEFAULT_BUDGET_SETTINGS.extraNote);
  });

  it('should clamp negative bcvRate to 0', () => {
    fixture.componentRef.setInput('data', { ...sampleData, bcvRate: -10 });
    fixture.detectChanges();
    expect(component.totalBs()).toBe(0);
    expect(component.tableRows()[0].subtotalBs).toBe(0);
  });
});
