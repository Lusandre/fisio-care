import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ManagedUser,
  UserManagementService,
} from '../../../../services/user-management.service';
import {
  DeactivateUserDialogComponent,
  DeactivateUserDialogContext,
} from './deactivate-user-dialog.component';

const MOCK_USER: ManagedUser = {
  id: 'u2',
  fullName: 'Lcda. Ana',
  email: 'ana@fisio.com',
  role: 'fisioterapeuta',
  specialty: 'Traumatología',
  avatarInitials: 'LA',
  isActive: true,
  createdAt: '2026-01-01',
};

describe('DeactivateUserDialogComponent', () => {
  let fixture: ComponentFixture<DeactivateUserDialogComponent>;
  let component: DeactivateUserDialogComponent;
  let toggleUserActiveMock: ReturnType<typeof vi.fn>;
  let savingSig: ReturnType<typeof signal<boolean>>;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  beforeEach(async () => {
    toggleUserActiveMock = vi.fn().mockResolvedValue(undefined);
    savingSig = signal(false);
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    await TestBed.configureTestingModule({
      imports: [DeactivateUserDialogComponent],
      providers: [
        {
          provide: DIALOG_DATA,
          useValue: { user: MOCK_USER } satisfies DeactivateUserDialogContext,
        },
        { provide: BrnDialogRef, useValue: dialogRefMock },
        {
          provide: UserManagementService,
          useValue: {
            saving: savingSig,
            toggleUserActive: toggleUserActiveMock,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DeactivateUserDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and close with confirmed false on cancel', () => {
    const internal = component as unknown as { cancel: () => void };
    expect(component).toBeTruthy();

    internal.cancel();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ confirmed: false });
  });

  it('should toggle user active and close with confirmed true on confirm', async () => {
    const internal = component as unknown as { confirm: () => Promise<void> };
    await internal.confirm();

    expect(toggleUserActiveMock).toHaveBeenCalledWith('u2');
    expect(dialogRefMock.close).toHaveBeenCalledWith({ confirmed: true });
  });

  it('should ignore confirm when saving is true', async () => {
    savingSig.set(true);
    const internal = component as unknown as { confirm: () => Promise<void> };
    await internal.confirm();

    expect(toggleUserActiveMock).not.toHaveBeenCalled();
  });
});
