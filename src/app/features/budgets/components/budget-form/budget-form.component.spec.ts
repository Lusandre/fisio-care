import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateBudgetDto, DEFAULT_BUDGET_SETTINGS } from '../../../../models/budget.models';
import { Patient } from '../../../../models/clinic.models';
import { ServicePrice } from '../../../../models/service-price.models';
import { ServicePriceService } from '../../../../services/service-price.service';
import { InitialEvaluationRecord } from '../../../initial-evaluation/initial-evaluation.models';
import { BudgetFormComponent } from './budget-form.component';

describe('BudgetFormComponent', () => {
  let fixture: ComponentFixture<BudgetFormComponent>;
  let component: BudgetFormComponent;

  const baseDraft: CreateBudgetDto = {
    patientId: 'p-1',
    historyNumber: null,
    city: DEFAULT_BUDGET_SETTINGS.city,
    issuedDate: '2026-12-26',
    patientName: 'María González',
    patientDocument: 'V-12345678',
    patientGender: 'femenino',
    patientAge: 35,
    medicalDiagnosis: 'Lumbalgia',
    items: [
      {
        id: 'item-1',
        description: 'sesiones de fisioterapia',
        quantity: 5,
        unitPriceUsd: 30,
        isSeparateFromConventional: false,
      },
    ],
    totalUsd: 150,
    validityDays: 5,
    paymentBeneficiary: DEFAULT_BUDGET_SETTINGS.paymentBeneficiary,
    zelleEmail: DEFAULT_BUDGET_SETTINGS.zelleEmail,
    extraNote: DEFAULT_BUDGET_SETTINGS.extraNote,
    therapistName: DEFAULT_BUDGET_SETTINGS.therapistName,
    therapistTitle: DEFAULT_BUDGET_SETTINGS.therapistTitle,
    therapistCredentials: DEFAULT_BUDGET_SETTINGS.therapistCredentials,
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

  const histories: InitialEvaluationRecord[] = [
    {
      historyNumber: 'HC-001',
      fullName: 'María González',
      cedulaPrefix: 'V-',
      cedulaNumber: '12345678',
      medicalDiagnosis: 'Lumbalgia',
    } as unknown as InitialEvaluationRecord,
    {
      historyNumber: 'HC-002',
      fullName: 'Otro Paciente',
      cedulaPrefix: 'V-',
      cedulaNumber: '99999999',
      medicalDiagnosis: 'Esguince',
    } as unknown as InitialEvaluationRecord,
  ];

  const activeServices: ServicePrice[] = [
    {
      id: 'svc-1',
      serviceKey: 'ondas-choque',
      name: 'Ondas de Choque',
      description: 'Aplicación de Ondas de Choque',
      category: 'adicional',
      priceUsd: 80,
      isSeparateFromConventional: true,
      isSystem: true,
      isActive: true,
      sortOrder: 1,
      updatedAt: '2026-12-01',
    },
  ];

  beforeEach(async () => {
    const servicePriceMock = {
      activeServices: signal(activeServices).asReadonly(),
      defaultSessionPriceUsd: signal(30).asReadonly(),
    };

    await TestBed.configureTestingModule({
      imports: [BudgetFormComponent],
      providers: [{ provide: ServicePriceService, useValue: servicePriceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(BudgetFormComponent);
    fixture.componentRef.setInput('draft', baseDraft);
    fixture.componentRef.setInput('patients', patients);
    fixture.componentRef.setInput('histories', histories);
    fixture.componentRef.setInput('bcvRate', 50);
    fixture.detectChanges();

    component = fixture.componentInstance;
  });

  it('should create and compute totalBs and filteredHistories by patient cedula', () => {
    expect(component).toBeTruthy();
    expect(component.totalBs()).toBe(7500);
    expect(component.filteredHistories().map((h) => h.historyNumber)).toEqual(['HC-001']);
    expect(component.presets().length).toBe(1);
  });

  it('should emit selectPatient and selectHistory normalized values', () => {
    const patSpy = vi.fn();
    const histSpy = vi.fn();
    component.selectPatient.subscribe(patSpy);
    component.selectHistory.subscribe(histSpy);

    component.onPatientChange('manual');
    expect(patSpy).toHaveBeenCalledWith(null);

    component.onPatientChange('p-1');
    expect(patSpy).toHaveBeenCalledWith('p-1');

    component.onHistoryChange('none');
    expect(histSpy).toHaveBeenCalledWith(null);

    component.onHistoryChange('HC-001');
    expect(histSpy).toHaveBeenCalledWith('HC-001');
  });

  it('should emit updated draft with recalculated totalUsd when adding and removing items', () => {
    const draftSpy = vi.fn();
    component.draftChange.subscribe(draftSpy);

    component.addPresetItem({
      label: 'Ondas de Choque',
      description: 'Aplicación de Ondas de Choque',
      defaultPriceUsd: 80,
      isSeparateFromConventional: true,
    });

    expect(draftSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        totalUsd: 230,
      }),
    );

    component.removeItem('item-1');
    expect(draftSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        items: [],
        totalUsd: 0,
      }),
    );
  });

  it('should add blank item using defaultSessionPriceUsd and update quantities/prices safely', () => {
    const draftSpy = vi.fn();
    component.draftChange.subscribe(draftSpy);

    component.addBlankItem();
    const emitted = draftSpy.mock.calls[0][0] as CreateBudgetDto;
    expect(emitted.items.length).toBe(2);
    expect(emitted.items[1].unitPriceUsd).toBe(30);
    expect(emitted.totalUsd).toBe(180);

    component.onItemQty('item-1', { target: { value: '0' } } as unknown as Event);
    const qtyEmitted = draftSpy.mock.calls[1][0] as CreateBudgetDto;
    expect(qtyEmitted.items[0].quantity).toBe(1);
    expect(qtyEmitted.totalUsd).toBe(30);

    component.onItemPrice('item-1', { target: { value: '45' } } as unknown as Event);
    const priceEmitted = draftSpy.mock.calls[2][0] as CreateBudgetDto;
    expect(priceEmitted.items[0].unitPriceUsd).toBe(45);
    expect(priceEmitted.totalUsd).toBe(225);
  });

  it('should format itemToString helpers and filter patients by search', () => {
    expect(component.patientItemToString('manual')).toContain('Ingreso manual');
    expect(component.patientItemToString('p-1')).toContain('María González');
    expect(component.historyItemToString('none')).toContain('Sin historia');

    component.onPatientSearchInput({ target: { value: '12345678' } } as unknown as Event);
    expect(component.filteredPatients().length).toBe(1);
  });
});
