import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import {
  ManagedUser,
  UserManagementService,
} from '../../services/user-management.service';
import { UsersComponent } from './users.component';

const MOCK_USERS: ManagedUser[] = [
  {
    id: 'u1',
    fullName: 'Admin Principal',
    email: 'admin@fisio.com',
    role: 'admin',
    specialty: '',
    avatarInitials: 'AP',
    isActive: true,
    createdAt: '2026-01-01',
  },
  {
    id: 'u2',
    fullName: 'Lcda. Yudleydis León',
    email: 'yud@fisio.com',
    role: 'fisioterapeuta',
    specialty: 'Deportiva',
    avatarInitials: 'YL',
    isActive: true,
    createdAt: '2026-01-02',
  },
  {
    id: 'u3',
    fullName: 'Recepción Inactiva',
    email: 'rec@fisio.com',
    role: 'recepcion',
    specialty: '',
    avatarInitials: 'RI',
    isActive: false,
    createdAt: '2026-01-03',
  },
];

describe('UsersComponent', () => {
  let fixture: ComponentFixture<UsersComponent>;
  let component: UsersComponent;
  let refreshMock: ReturnType<typeof vi.fn>;
  let toggleUserActiveMock: ReturnType<typeof vi.fn>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    refreshMock = vi.fn().mockResolvedValue(undefined);
    toggleUserActiveMock = vi.fn().mockResolvedValue(undefined);
    dialogOpenMock = vi.fn();

    await TestBed.configureTestingModule({
      imports: [UsersComponent],
      providers: [
        {
          provide: UserManagementService,
          useValue: {
            users: signal<ManagedUser[]>(MOCK_USERS),
            activeCount: signal(2),
            loading: signal(false),
            saving: signal(false),
            error: signal<string | null>(null),
            refreshFromSupabase: refreshMock,
            toggleUserActive: toggleUserActiveMock,
          },
        },
        {
          provide: AuthService,
          useValue: {
            user: signal({ id: 'u1' }),
            profile: signal({ id: 'u1', role: 'admin' }),
          },
        },
        {
          provide: HlmDialogService,
          useValue: { open: dialogOpenMock },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UsersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create, refresh users on init, and filter by status/role/query', () => {
    const internal = component as unknown as {
      filteredUsers: () => ManagedUser[];
      statusFilter: { set: (v: 'all' | 'active' | 'inactive') => void };
      searchQuery: { set: (v: string) => void };
      onRoleFilterChange: (r: 'all' | 'fisioterapeuta') => void;
      countByRole: (r: 'admin' | 'fisioterapeuta') => number;
    };

    expect(component).toBeTruthy();
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(internal.filteredUsers().map((u) => u.id)).toEqual(['u1', 'u2']);
    expect(internal.countByRole('fisioterapeuta')).toBe(1);

    internal.statusFilter.set('inactive');
    expect(internal.filteredUsers().map((u) => u.id)).toEqual(['u3']);

    internal.statusFilter.set('all');
    internal.onRoleFilterChange('fisioterapeuta');
    expect(internal.filteredUsers().map((u) => u.id)).toEqual(['u2']);

    internal.onRoleFilterChange('all');
    internal.searchQuery.set('deportiva');
    expect(internal.filteredUsers().map((u) => u.id)).toEqual(['u2']);
  });

  it('should open modals for new/edit/deactivate and reactivate inactive user directly', () => {
    const internal = component as unknown as {
      openNewModal: () => void;
      openEditModal: (u: ManagedUser) => void;
      onToggleStatusClick: (u: ManagedUser) => void;
    };

    internal.openNewModal();
    internal.openEditModal(MOCK_USERS[1]);
    internal.onToggleStatusClick(MOCK_USERS[1]);
    expect(dialogOpenMock).toHaveBeenCalledTimes(3);

    internal.onToggleStatusClick(MOCK_USERS[2]);
    expect(toggleUserActiveMock).toHaveBeenCalledWith('u3');
  });
});
