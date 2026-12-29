import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Patient, PatientEpisode } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import {
  ReadmitPatientDialogComponent,
  ReadmitPatientDialogContext,
} from './readmit-patient-dialog.component';

describe('ReadmitPatientDialogComponent', () => {
  let fixture: ComponentFixture<ReadmitPatientDialogComponent>;
  let component: ReadmitPatientDialogComponent;
  let readmitMock: ReturnType<typeof vi.fn>;
  let dialogCloseMock: ReturnType<typeof vi.fn>;

  const mockPatient: Patient = {
    id: 'p-1',
    fullName: 'María González',
    cedula: 'V-19.482.310',
    phone: '+584145551284',
    careStatus: 'discharged',
    activePackage: null,
    clinicalAssessment: {
      weightKg: 60,
      heightCm: 165,
      origin: 'Particular',
      medicalDiagnosis: 'Esguince de tobillo',
      mainSymptom: 'Dolor tobillo',
      affectedZones: [],
      updatedAt: '2026-10-01',
    },
  };

  const createdEpisode: PatientEpisode = {
    id: 'ep-2',
    patientId: 'p-1',
    episodeNumber: 2,
    reason: 'Tendinitis de hombro izquierdo',
    status: 'active',
    openedAt: '2026-12-26',
  };

  beforeEach(async () => {
    readmitMock = vi.fn().mockResolvedValue({ ok: true, episode: createdEpisode });
    dialogCloseMock = vi.fn();

    const ctx: ReadmitPatientDialogContext = {
      patient: mockPatient,
      nextEpisodeNumber: 2,
      lastEpisode: {
        id: 'ep-1',
        patientId: 'p-1',
        episodeNumber: 1,
        reason: 'Esguince de tobillo',
        status: 'discharged',
        openedAt: '2026-10-01',
        closedAt: '2026-11-01',
      },
    };

    await TestBed.configureTestingModule({
      imports: [ReadmitPatientDialogComponent],
      providers: [
        {
          provide: ClinicStateService,
          useValue: { readmitPatient: readmitMock },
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

    fixture = TestBed.createComponent(ReadmitPatientDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('blocks submit when reason is empty', async () => {
    const internal = component as unknown as {
      submit: (openEval?: boolean) => Promise<void>;
      submitted: () => boolean;
    };

    await internal.submit(false);
    expect(internal.submitted()).toBe(true);
    expect(readmitMock).not.toHaveBeenCalled();
  });

  it('calls readmitPatient and closes with episode and openEvaluation flag', async () => {
    const internal = component as unknown as {
      applyChip: (label: string) => void;
      submit: (openEval?: boolean) => Promise<void>;
    };

    internal.applyChip('Tendinitis de hombro izquierdo');
    await internal.submit(true);

    expect(readmitMock).toHaveBeenCalledWith({
      patientId: 'p-1',
      reason: 'Tendinitis de hombro izquierdo',
    });
    expect(dialogCloseMock).toHaveBeenCalledWith({
      readmitted: true,
      episode: createdEpisode,
      openEvaluation: true,
    });
  });
});
