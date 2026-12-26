import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TherapyTimerService } from '../../../../services/therapy-timer.service';
import {
  TherapyTimerDialogComponent,
  TherapyTimerDialogContext,
} from './therapy-timer-dialog.component';

const MOCK_CTX: TherapyTimerDialogContext = {
  option: {
    id: 'tens',
    name: 'TENS',
    category: 'Agentes Físicos / Electroterapia',
    hasAdditionalCharge: false,
    defaultParamHint: '15 min',
    requiresTimer: true,
  },
  patientName: 'María González',
  stationLabel: 'C1',
  defaultZone: 'Hombro Der.',
};

describe('TherapyTimerDialogComponent', () => {
  let fixture: ComponentFixture<TherapyTimerDialogComponent>;
  let component: TherapyTimerDialogComponent;
  let requestPermissionMock: ReturnType<typeof vi.fn>;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  beforeEach(async () => {
    requestPermissionMock = vi.fn().mockResolvedValue('granted');
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    await TestBed.configureTestingModule({
      imports: [TherapyTimerDialogComponent],
      providers: [
        { provide: DIALOG_DATA, useValue: MOCK_CTX },
        { provide: BrnDialogRef, useValue: dialogRefMock },
        {
          provide: TherapyTimerService,
          useValue: {
            getNotificationPermission: vi.fn().mockReturnValue('default'),
            requestNotificationPermission: requestPermissionMock,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TherapyTimerDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize with suggested minutes from defaultParamHint and default zone', () => {
    const internal = component as unknown as {
      form: {
        controls: {
          zone: { value: string };
          enableTimer: { value: boolean };
          durationMinutes: { value: number };
        };
      };
      formattedPreview: () => string;
    };

    expect(component).toBeTruthy();
    expect(internal.form.controls.zone.value).toBe('Hombro Der.');
    expect(internal.form.controls.enableTimer.value).toBe(true);
    expect(internal.form.controls.durationMinutes.value).toBe(15);
    expect(internal.formattedPreview()).toContain('15 min');
  });

  it('should update minutes via selectQuickMinutes and submit confirmed payload', async () => {
    const internal = component as unknown as {
      selectQuickMinutes: (m: number) => void;
      submit: () => Promise<void>;
    };

    internal.selectQuickMinutes(20);
    await internal.submit();

    expect(requestPermissionMock).toHaveBeenCalledTimes(1);
    expect(dialogRefMock.close).toHaveBeenCalledWith(
      expect.objectContaining({
        confirmed: true,
        zone: 'Hombro Der.',
        enableTimer: true,
        durationMinutes: 20,
      }),
    );
  });

  it('should block submit when durationMinutes is out of bounds and close on cancel', async () => {
    const internal = component as unknown as {
      form: { controls: { durationMinutes: { setValue: (v: number) => void } } };
      submit: () => Promise<void>;
      cancel: () => void;
    };

    internal.form.controls.durationMinutes.setValue(0);
    await internal.submit();
    expect(dialogRefMock.close).not.toHaveBeenCalled();

    internal.cancel();
    expect(dialogRefMock.close).toHaveBeenCalledWith(
      expect.objectContaining({ confirmed: false }),
    );
  });
});
