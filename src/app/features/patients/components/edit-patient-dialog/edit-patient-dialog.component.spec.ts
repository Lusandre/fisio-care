import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, vi } from 'vitest';
import { Patient } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import {
  EditPatientDialogComponent,
  EditPatientDialogContext,
} from './edit-patient-dialog.component';

function buildPatient(overrides: Partial<Patient> = {}): Patient {
  return {
    id: 'p1',
    fullName: 'María González',
    cedula: 'V-14.222.333',
    phone: '04141234567',
    email: 'maria@test.com',
    address: 'Caracas',
    activePackage: null,
    clinicalAssessment: {
      weightKg: 65,
      heightCm: 165,
      origin: 'Particular',
      medicalDiagnosis: '',
      mainSymptom: '',
      affectedZones: [],
      updatedAt: '2026-06-01',
    },
    ...overrides,
  };
}

describe('EditPatientDialogComponent', () => {
  let fixture: ComponentFixture<EditPatientDialogComponent>;
  let component: EditPatientDialogComponent;
  let updatePatientMock: ReturnType<typeof vi.fn>;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  function setup(patient: Patient): void {
    updatePatientMock = vi.fn().mockResolvedValue({ patient });
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    TestBed.configureTestingModule({
      imports: [EditPatientDialogComponent],
      providers: [
        { provide: DIALOG_DATA, useValue: { patient } satisfies EditPatientDialogContext },
        { provide: BrnDialogRef, useValue: dialogRefMock },
        {
          provide: ClinicStateService,
          useValue: { updatePatientBasicInfo: updatePatientMock },
        },
      ],
    });

    fixture = TestBed.createComponent(EditPatientDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('should initialize form with patient values and validate required fields', async () => {
    setup(buildPatient());
    const internal = component as unknown as {
      form: {
        controls: {
          fullName: { setValue: (v: string) => void };
          phone: { setValue: (v: string) => void };
          email: { setValue: (v: string) => void };
        };
        invalid: boolean;
      };
      submit: () => Promise<void>;
    };

    expect(component).toBeTruthy();
    expect(internal.form.invalid).toBe(false);

    internal.form.controls.fullName.setValue('  ');
    internal.form.controls.phone.setValue('123');
    internal.form.controls.email.setValue('not-an-email');
    await internal.submit();

    expect(internal.form.invalid).toBe(true);
    expect(updatePatientMock).not.toHaveBeenCalled();
  });

  it('should call updatePatientBasicInfo and close dialog on success', async () => {
    const patient = buildPatient();
    setup(patient);
    const internal = component as unknown as { submit: () => Promise<void> };

    await internal.submit();
    expect(updatePatientMock).toHaveBeenCalledWith('p1', {
      fullName: 'María González',
      phone: '04141234567',
      email: 'maria@test.com',
      address: 'Caracas',
    });
    expect(dialogRefMock.close).toHaveBeenCalledWith({ saved: true, patient });
  });

  it('should display error message when update returns an error', async () => {
    setup(buildPatient());
    updatePatientMock.mockResolvedValue({ error: 'Error de servidor' });

    const internal = component as unknown as {
      submit: () => Promise<void>;
      errorMessage: () => string | null;
    };

    await internal.submit();
    expect(internal.errorMessage()).toBe('Error de servidor');
    expect(dialogRefMock.close).not.toHaveBeenCalled();
  });

  it('should validate representative fields when patient is minor without ID', () => {
    setup(
      buildPatient({
        isMinorWithoutId: true,
        representativeName: '',
        representativeDocumentNumber: '',
      }),
    );

    const internal = component as unknown as {
      form: { controls: { representativeName: { invalid: boolean } } };
      cancel: () => void;
    };

    expect(internal.form.controls.representativeName.invalid).toBe(true);
    internal.cancel();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ saved: false });
  });
});
