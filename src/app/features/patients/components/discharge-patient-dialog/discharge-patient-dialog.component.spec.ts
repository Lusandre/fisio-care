import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Patient, PatientEpisode, PatientTreatmentBalance } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import {
  DischargePatientDialogComponent,
  DischargePatientDialogContext,
} from './discharge-patient-dialog.component';

describe('DischargePatientDialogComponent', () => {
  let fixture: ComponentFixture<DischargePatientDialogComponent>;
  let component: DischargePatientDialogComponent;
  let dischargeMock: ReturnType<typeof vi.fn>;
  let dialogCloseMock: ReturnType<typeof vi.fn>;

  const mockPatient: Patient = {
    id: 'p-1',
    fullName: 'María González',
    cedula: 'V-19.482.310',
    phone: '+584145551284',
    careStatus: 'active',
    activePackage: null,
    clinicalAssessment: {
      weightKg: 60,
      heightCm: 165,
      origin: 'Particular',
      medicalDiagnosis: 'Lumbalgia',
      mainSymptom: 'Dolor lumbar',
      affectedZones: [],
      updatedAt: '2026-12-01',
    },
  };

  const mockEpisode: PatientEpisode = {
    id: 'ep-1',
    patientId: 'p-1',
    episodeNumber: 1,
    reason: 'Lumbalgia',
    status: 'active',
    openedAt: '2026-12-01',
  };

  const mockBalance: PatientTreatmentBalance = {
    sessionsPaid: 5,
    sessionsUsed: 6,
    sessionsBalance: -1,
    extras: [],
    hasPositiveBalance: false,
  };

  beforeEach(async () => {
    dischargeMock = vi.fn().mockResolvedValue({ ok: true, cancelledCount: 2 });
    dialogCloseMock = vi.fn();

    const ctx: DischargePatientDialogContext = {
      patient: mockPatient,
      activeEpisode: mockEpisode,
      episodeVisitsCount: 6,
      upcomingAppointmentsCount: 2,
      balance: mockBalance,
    };

    await TestBed.configureTestingModule({
      imports: [DischargePatientDialogComponent],
      providers: [
        {
          provide: ClinicStateService,
          useValue: { dischargePatient: dischargeMock },
        },
        {
          provide: BrnDialogRef,
          useValue: {
            dialogId: 1,
            close: dialogCloseMock,
            registerDescription: vi.fn(),
            unregisterDescription: vi.fn(),
            state: signal<'open' | 'closed'>('open'),
          },
        },
        {
          provide: DIALOG_DATA,
          useValue: ctx,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DischargePatientDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates with default reason Alta terapéutica and cancelFutureAppointments enabled when upcoming > 0', () => {
    expect(component).toBeTruthy();
    const internal = component as unknown as {
      cancelFutureAppointments: () => boolean;
      hasPendingBalance: boolean;
    };
    expect(internal.cancelFutureAppointments()).toBe(true);
    expect(internal.hasPendingBalance).toBe(true);
  });

  it('calls dischargePatient and closes dialog with result on confirm', async () => {
    const internal = component as unknown as {
      confirmDischarge: () => Promise<void>;
      form: { controls: { notes: { setValue: (v: string) => void } } };
    };
    internal.form.controls.notes.setValue('Alta sin dolor.');

    await internal.confirmDischarge();

    expect(dischargeMock).toHaveBeenCalledWith({
      patientId: 'p-1',
      dischargeReason: 'Alta terapéutica',
      dischargeNotes: 'Alta sin dolor.',
      cancelFutureAppointments: true,
    });
    expect(dialogCloseMock).toHaveBeenCalledWith({
      discharged: true,
      cancelledAppointmentsCount: 2,
    });
  });

  it('shows error message and keeps dialog open when discharge fails', async () => {
    dischargeMock.mockResolvedValueOnce({ ok: false, error: 'Error de red' });
    const internal = component as unknown as {
      confirmDischarge: () => Promise<void>;
      errorMessage: () => string | null;
    };

    await internal.confirmDischarge();
    expect(internal.errorMessage()).toBe('Error de red');
    expect(dialogCloseMock).not.toHaveBeenCalled();
  });

  it('blocks confirmDischarge when patient has an active session in room', async () => {
    const internal = component as unknown as {
      ctx: DischargePatientDialogContext;
      isInSession: boolean;
      confirmDischarge: () => Promise<void>;
      errorMessage: () => string | null;
    };
    internal.ctx.inSessionAppointmentsCount = 1;

    expect(internal.isInSession).toBe(true);
    await internal.confirmDischarge();
    expect(dischargeMock).not.toHaveBeenCalled();
    expect(internal.errorMessage()).toContain('En sala');
    expect(dialogCloseMock).not.toHaveBeenCalled();
  });
});
