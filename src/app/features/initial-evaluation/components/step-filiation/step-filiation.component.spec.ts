import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, Validators } from '@angular/forms';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Patient } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { Step1FormGroup } from '../../evaluation-form.types';
import { CedulaPrefix, DominantHand } from '../../initial-evaluation.models';
import { StepFiliationComponent } from './step-filiation.component';

function createStep1Form(fb: FormBuilder): Step1FormGroup {
  return fb.nonNullable.group({
    historyNumber: ['HIST-2026-001'],
    admissionDate: ['2026-06-15', [Validators.required]],
    fullName: ['', [Validators.required]],
    cedulaPrefix: ['V-' as CedulaPrefix, [Validators.required]],
    cedulaNumber: ['', [Validators.required]],
    isMinorWithoutId: [false],
    birthDate: ['', [Validators.required]],
    dominantHand: ['Diestro' as DominantHand, [Validators.required]],
    occupation: ['', [Validators.required]],
    mobilePhone: ['', [Validators.required]],
    address: ['', [Validators.required]],
    email: [''],
    referredBy: [''],
  });
}

function mockPatient(id: string, fullName: string, cedula: string): Patient {
  return {
    id,
    fullName,
    cedula,
    phone: '04141234567',
    activePackage: null,
    clinicalAssessment: {
      weightKg: 70,
      heightCm: 170,
      origin: 'Particular',
      medicalDiagnosis: '',
      mainSymptom: '',
      affectedZones: [],
      updatedAt: '2026-06-01',
    },
  };
}

describe('StepFiliationComponent', () => {
  let fixture: ComponentFixture<StepFiliationComponent>;
  let component: StepFiliationComponent;
  let form: Step1FormGroup;

  const patientsList = [
    mockPatient('p1', 'María González', 'V-14.222.333'),
    mockPatient('p2', 'Luis Ramírez', 'E-81.000.111'),
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StepFiliationComponent],
      providers: [
        {
          provide: ClinicStateService,
          useValue: {
            patients: signal<Patient[]>(patientsList),
          },
        },
      ],
    }).compileComponents();

    const fb = TestBed.inject(FormBuilder);
    form = createStep1Form(fb);

    fixture = TestBed.createComponent(StepFiliationComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('form', form);
    fixture.componentRef.setInput('todayIso', '2026-06-15');
    fixture.componentRef.setInput('allowPatientPrefill', true);
    fixture.detectChanges();
  });

  it('should create and filter patients by name or cedula digits', () => {
    const internal = component as unknown as {
      patientSearchQuery: { set: (v: string) => void };
      filteredPrefillPatients: () => Patient[];
    };

    expect(component).toBeTruthy();
    expect(internal.filteredPrefillPatients()).toHaveLength(2);

    internal.patientSearchQuery.set('14222');
    expect(internal.filteredPrefillPatients().map((p) => p.id)).toEqual(['p1']);

    internal.patientSearchQuery.set('luis');
    expect(internal.filteredPrefillPatients().map((p) => p.id)).toEqual(['p2']);
  });

  it('should emit prefillPatient when selecting a patient', () => {
    const spy = vi.fn();
    component.prefillPatient.subscribe(spy);

    const internal = component as unknown as {
      selectPrefillPatient: (p: Patient) => void;
      patientPickerOpen: () => boolean;
    };

    internal.selectPrefillPatient(patientsList[0]);
    expect(spy).toHaveBeenCalledWith(patientsList[0]);
    expect(internal.patientPickerOpen()).toBe(false);
  });

  it('should format cedula thousands and clear cedula when minor toggle is enabled', () => {
    const internal = component as unknown as {
      onCedulaInput: () => void;
      onMinorToggle: (checked: boolean) => void;
      onPrefixChange: (v: CedulaPrefix) => void;
    };

    form.controls.cedulaNumber.setValue('18456789');
    internal.onCedulaInput();
    expect(form.controls.cedulaNumber.value).toBe('18.456.789');

    internal.onPrefixChange('E-');
    expect(form.controls.cedulaPrefix.value).toBe('E-');

    internal.onMinorToggle(true);
    expect(form.controls.isMinorWithoutId.value).toBe(true);
    expect(form.controls.cedulaNumber.value).toBe('');
  });
});
