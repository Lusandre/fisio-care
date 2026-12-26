import { DIALOG_DATA } from '@angular/cdk/dialog';
import { Signal, WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Appointment,
  AppointmentType,
  Patient,
  PatientTreatmentBalance,
  Therapist,
  TherapyType,
} from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import {
  AppointmentFormDialogComponent,
  AppointmentFormDialogContext,
} from './appointment-form-dialog.component';

interface TestableAppointmentFormDialog {
  isEditMode: boolean;
  submitted: WritableSignal<boolean>;
  quickPatientMode: WritableSignal<boolean>;
  confirmingDiscard: WritableSignal<boolean>;
  patientSearchQuery: WritableSignal<string>;
  selectedTherapistId: WritableSignal<string>;
  dateControl: FormControl<string>;
  time: WritableSignal<string>;
  durationMinutes: WritableSignal<number>;
  selectedPatientId: WritableSignal<string>;
  quickNameControl: FormControl<string>;
  quickIsMinor: WritableSignal<boolean>;
  quickDocNumberControl: FormControl<string>;
  quickPhoneControl: FormControl<string>;
  appointmentType: WritableSignal<AppointmentType>;
  therapyType: WritableSignal<TherapyType>;
  formError: WritableSignal<string | null>;
  computedEndTime: Signal<string>;
  hasScheduleConflict: Signal<boolean>;
  searchedPatients: Signal<Patient[]>;
  hasUnsavedQuickPatientData: Signal<boolean>;
  selectExistingPatient(patient: Patient): void;
  openQuickPatientFromSearch(): void;
  exitQuickPatientMode(): void;
  onTimeChange(value: string | string[] | null | undefined): void;
  onAppointmentTypeChange(value: AppointmentType | AppointmentType[] | null | undefined): void;
  cancel(): void;
  confirmDiscardAndClose(): void;
  submit(): Promise<void>;
}

describe('AppointmentFormDialogComponent', () => {
  let fixture: ComponentFixture<AppointmentFormDialogComponent>;
  let component: TestableAppointmentFormDialog;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: Signal<string>;
  };
  let addAppointmentSpy: ReturnType<typeof vi.fn>;
  let updateAppointmentSpy: ReturnType<typeof vi.fn>;
  let quickCreatePatientSpy: ReturnType<typeof vi.fn>;

  const therapists: Therapist[] = [
    { id: 't-1', fullName: 'Lcda. Yudleydis León', specialty: 'Trauma', avatarInitials: 'YL' },
    { id: 't-2', fullName: 'Lic. Carlos Ruiz', specialty: 'Deportiva', avatarInitials: 'CR' },
  ];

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

  const appointments: Appointment[] = [
    {
      id: 'apt-existing',
      patientId: 'p-1',
      therapistId: 't-1',
      date: '2026-12-28',
      time: '09:00',
      durationMinutes: 60,
      type: 'Sesión de terapia',
      therapyType: 'Fisioterapia',
      status: 'Confirmada',
    },
  ];

  const emptyBalance: PatientTreatmentBalance = {
    sessionsPaid: 0,
    sessionsUsed: 0,
    sessionsBalance: 0,
    extras: [],
    hasPositiveBalance: false,
  };

  function setup(ctx: AppointmentFormDialogContext) {
    addAppointmentSpy = vi.fn().mockResolvedValue({ ok: true });
    updateAppointmentSpy = vi.fn().mockResolvedValue({ ok: true });
    quickCreatePatientSpy = vi.fn().mockResolvedValue({
      patient: { ...patients[0], id: 'p-new', fullName: 'Nuevo Paciente' },
      error: null,
    });

    dialogRefMock = {
      dialogId: 2,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal('open').asReadonly(),
    };

    const stateMock = {
      todayIso: '2026-12-28',
      therapists: signal(therapists).asReadonly(),
      patients: signal(patients).asReadonly(),
      appointments: signal(appointments).asReadonly(),
      getPatientById: (id: string) => patients.find((p) => p.id === id),
      getTherapistById: (id: string) => therapists.find((t) => t.id === id),
      getPatientBalance: () => emptyBalance,
      addAppointment: addAppointmentSpy,
      updateAppointment: updateAppointmentSpy,
      quickCreatePatient: quickCreatePatientSpy,
    };

    TestBed.configureTestingModule({
      imports: [AppointmentFormDialogComponent],
      providers: [
        { provide: ClinicStateService, useValue: stateMock },
        { provide: BrnDialogRef, useValue: dialogRefMock },
        { provide: DIALOG_DATA, useValue: ctx },
      ],
    });

    fixture = TestBed.createComponent(AppointmentFormDialogComponent);
    component = fixture.componentInstance as unknown as TestableAppointmentFormDialog;
    fixture.detectChanges();
  }

  beforeEach(() => {
    setup({
      mode: 'create',
      initialDate: '2026-12-28',
      initialTime: '09:00',
      initialDurationMinutes: 60,
      initialTherapistId: 't-1',
    });
  });

  it('should create in create mode and detect schedule conflicts', () => {
    expect(fixture.componentInstance).toBeTruthy();
    expect(component.isEditMode).toBe(false);
    expect(component.computedEndTime()).toBe('10:00');
    expect(component.hasScheduleConflict()).toBe(true);
  });

  it('should search patients by name or document digits', () => {
    component.patientSearchQuery.set('maria');
    expect(component.searchedPatients().map((p) => p.id)).toEqual(['p-1']);

    component.patientSearchQuery.set('123456');
    expect(component.searchedPatients().map((p) => p.id)).toEqual(['p-1']);
  });

  it('should clamp duration when changing start time near closing hour', () => {
    component.durationMinutes.set(90);
    component.onTimeChange('15:30');
    expect(component.time()).toBe('15:30');
    expect(component.durationMinutes()).toBe(30);
  });

  it('should reset therapyType when switching appointmentType to Primera valoración', () => {
    component.therapyType.set('Láser');
    component.onAppointmentTypeChange('Primera valoración');
    expect(component.appointmentType()).toBe('Primera valoración');
    expect(component.therapyType()).toBe('Fisioterapia');
  });

  it('should validate required therapist and patient before submitting', async () => {
    component.selectedTherapistId.set('');
    await component.submit();
    expect(component.formError()).toContain('fisioterapeuta');

    component.selectedTherapistId.set('t-1');
    await component.submit();
    expect(component.formError()).toContain('paciente');
    expect(addAppointmentSpy).not.toHaveBeenCalled();
  });

  it('should submit existing patient appointment and close with saved: true', async () => {
    component.selectExistingPatient(patients[0]);
    component.time.set('11:00');

    await component.submit();

    expect(addAppointmentSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        patientId: 'p-1',
        therapistId: 't-1',
        date: '2026-12-28',
        time: '11:00',
      }),
    );
    expect(dialogRefMock.close).toHaveBeenCalledWith({ saved: true });
  });

  it('should handle quick patient creation and discard confirmation', async () => {
    component.patientSearchQuery.set('Pedro Rojas');
    component.openQuickPatientFromSearch();

    expect(component.quickPatientMode()).toBe(true);
    expect(component.quickNameControl.value).toBe('Pedro Rojas');
    expect(component.hasUnsavedQuickPatientData()).toBe(true);

    component.cancel();
    expect(component.confirmingDiscard()).toBe(true);
    expect(dialogRefMock.close).not.toHaveBeenCalled();

    component.confirmDiscardAndClose();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ saved: false });
  });

  it('should create quick patient then add appointment when quick form is valid', async () => {
    component.openQuickPatientFromSearch();
    component.quickNameControl.setValue('Pedro Rojas');
    component.quickDocNumberControl.setValue('20123456');
    component.quickPhoneControl.setValue('04141234567');

    await component.submit();

    expect(quickCreatePatientSpy).toHaveBeenCalled();
    expect(addAppointmentSpy).toHaveBeenCalledWith(
      expect.objectContaining({ patientId: 'p-new' }),
    );
    expect(dialogRefMock.close).toHaveBeenCalledWith({ saved: true });
  });
});
