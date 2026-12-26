import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { Patient, PatientTreatmentBalance } from '../../../../models/clinic.models';
import {
  BillableBalanceRow,
  PatientOverviewTabComponent,
} from './patient-overview-tab.component';

const MOCK_PATIENT: Patient = {
  id: 'p1',
  fullName: 'María González',
  cedula: 'V-14.222.333',
  phone: '04141234567',
  activePackage: null,
  clinicalAssessment: {
    weightKg: 65,
    heightCm: 165,
    origin: 'Particular',
    medicalDiagnosis: 'Tendinitis',
    mainSymptom: 'Dolor hombro',
    affectedZones: [],
    updatedAt: '2026-06-01',
  },
};

describe('PatientOverviewTabComponent', () => {
  let fixture: ComponentFixture<PatientOverviewTabComponent>;
  let component: PatientOverviewTabComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PatientOverviewTabComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientOverviewTabComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('patient', MOCK_PATIENT);
    fixture.componentRef.setInput('treatmentWeeks', 2);
    fixture.componentRef.setInput('balance', {
      sessionsPaid: 5,
      sessionsUsed: 3,
      sessionsBalance: 2,
      extras: [
        { key: 'laser-alta', label: 'Láser Alta Potencia', paid: 0, used: 1, balance: -1 },
      ],
      hasPositiveBalance: true,
    } satisfies PatientTreatmentBalance);
    fixture.detectChanges();
  });

  it('should create and compute billableRows, debt, credit, and activity flags', () => {
    const internal = component as unknown as {
      billableRows: () => BillableBalanceRow[];
      hasAnyDebt: () => boolean;
      hasAnyCredit: () => boolean;
      hasAnyActivity: () => boolean;
    };

    expect(component).toBeTruthy();
    const rows = internal.billableRows();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ key: '__sessions__', isPlus: false, balance: 2 });
    expect(rows[1]).toMatchObject({ key: 'laser-alta', isPlus: true, balance: -1 });
    expect(internal.hasAnyDebt()).toBe(true);
    expect(internal.hasAnyCredit()).toBe(true);
    expect(internal.hasAnyActivity()).toBe(true);
  });

  it('should report no activity/debt/credit when balance is empty', () => {
    fixture.componentRef.setInput('balance', {
      sessionsPaid: 0,
      sessionsUsed: 0,
      sessionsBalance: 0,
      extras: [],
      hasPositiveBalance: false,
    } satisfies PatientTreatmentBalance);
    fixture.detectChanges();

    const internal = component as unknown as {
      hasAnyDebt: () => boolean;
      hasAnyCredit: () => boolean;
      hasAnyActivity: () => boolean;
    };

    expect(internal.hasAnyDebt()).toBe(false);
    expect(internal.hasAnyCredit()).toBe(false);
    expect(internal.hasAnyActivity()).toBe(false);
  });
});
