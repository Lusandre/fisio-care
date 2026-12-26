import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, vi } from 'vitest';
import {
  FinishSessionConfirmDialogComponent,
  FinishSessionConfirmDialogContext,
} from './finish-session-confirm-dialog.component';

describe('FinishSessionConfirmDialogComponent', () => {
  let fixture: ComponentFixture<FinishSessionConfirmDialogComponent>;
  let component: FinishSessionConfirmDialogComponent;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  function setup(painScale: number): void {
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    const ctx: FinishSessionConfirmDialogContext = {
      stationShortLabel: 'C1',
      patientName: 'María González',
      painScale,
      mobilityLevel: 'Funcional',
      appliedTherapiesCount: 2,
      plusTherapies: [],
      hasRunningTimers: false,
    };

    TestBed.configureTestingModule({
      imports: [FinishSessionConfirmDialogComponent],
      providers: [
        { provide: DIALOG_DATA, useValue: ctx },
        { provide: BrnDialogRef, useValue: dialogRefMock },
      ],
    });

    fixture = TestBed.createComponent(FinishSessionConfirmDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('should compute EVA badge classes for high, medium, and low pain', () => {
    setup(8);
    expect((component as unknown as { evaBadgeClass: () => string }).evaBadgeClass()).toContain('rose');

    TestBed.resetTestingModule();
    setup(5);
    expect((component as unknown as { evaBadgeClass: () => string }).evaBadgeClass()).toContain('amber');

    TestBed.resetTestingModule();
    setup(2);
    expect((component as unknown as { evaBadgeClass: () => string }).evaBadgeClass()).toContain('emerald');
  });

  it('should close dialog with confirmed true or false', () => {
    setup(3);
    const internal = component as unknown as { cancel: () => void; confirm: () => void };

    internal.cancel();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ confirmed: false });

    internal.confirm();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ confirmed: true });
  });
});
