import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, vi } from 'vitest';
import {
  ManagedUser,
  UserManagementService,
} from '../../../../services/user-management.service';
import {
  UserFormDialogComponent,
  UserFormDialogContext,
} from './user-form-dialog.component';

const EXISTING_USER: ManagedUser = {
  id: 'u2',
  fullName: 'Lcda. Ana',
  email: 'ana@fisio.com',
  role: 'fisioterapeuta',
  specialty: 'Deportiva',
  avatarInitials: 'LA',
  isActive: true,
  createdAt: '2026-01-01',
};

describe('UserFormDialogComponent', () => {
  let fixture: ComponentFixture<UserFormDialogComponent>;
  let component: UserFormDialogComponent;
  let createUserMock: ReturnType<typeof vi.fn>;
  let updateUserMock: ReturnType<typeof vi.fn>;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  function setup(ctx: UserFormDialogContext): void {
    createUserMock = vi.fn().mockResolvedValue({ error: null });
    updateUserMock = vi.fn().mockResolvedValue({ error: null });
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    TestBed.configureTestingModule({
      imports: [UserFormDialogComponent],
      providers: [
        { provide: DIALOG_DATA, useValue: ctx },
        { provide: BrnDialogRef, useValue: dialogRefMock },
        {
          provide: UserManagementService,
          useValue: {
            saving: signal(false),
            createUser: createUserMock,
            updateUser: updateUserMock,
          },
        },
      ],
    });

    fixture = TestBed.createComponent(UserFormDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('should require password in create mode and call createUser when valid', async () => {
    setup({});
    const internal = component as unknown as {
      isEditMode: boolean;
      userForm: { patchValue: (v: Record<string, unknown>) => void; invalid: boolean };
      submit: () => Promise<void>;
    };

    expect(internal.isEditMode).toBe(false);
    await internal.submit();
    expect(internal.userForm.invalid).toBe(true);
    expect(createUserMock).not.toHaveBeenCalled();

    internal.userForm.patchValue({
      fullName: 'Nuevo Fisio',
      email: 'nuevo@fisio.com',
      password: 'secret123',
      role: 'fisioterapeuta',
    });
    await internal.submit();
    expect(createUserMock).toHaveBeenCalledTimes(1);
    expect(dialogRefMock.close).toHaveBeenCalledWith({ saved: true });
  });

  it('should allow empty password in edit mode and show formError on failure', async () => {
    setup({ user: EXISTING_USER });
    updateUserMock.mockResolvedValueOnce({ error: 'Correo duplicado' });

    const internal = component as unknown as {
      isEditMode: boolean;
      submit: () => Promise<void>;
      formError: () => string | null;
      cancel: () => void;
    };

    expect(internal.isEditMode).toBe(true);
    await internal.submit();
    expect(updateUserMock).toHaveBeenCalledWith('u2', expect.objectContaining({ email: 'ana@fisio.com' }));
    expect(internal.formError()).toBe('Correo duplicado');
    expect(dialogRefMock.close).not.toHaveBeenCalled();

    internal.cancel();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ saved: false });
  });
});
