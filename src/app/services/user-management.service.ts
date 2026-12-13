import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService, StaffRole } from '../core/auth/auth.service';
import { ErrorNotificationService } from '../core/errors/error-notification.service';
import { toFriendlyNetworkError } from '../core/network/network-status.service';
import {
  CreateManagedUserDto,
  ManagedUser,
  USERS_REPOSITORY,
  UpdateManagedUserDto,
} from '../core/repositories/users.repository';

export type {
  CreateManagedUserDto,
  ManagedUser,
  UpdateManagedUserDto,
} from '../core/repositories/users.repository';

const USERS_STORAGE_KEY = 'fisio_users_demo_v1';

function createInitialDemoUsers(): ManagedUser[] {
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: 'demo-admin',
      fullName: 'Dr. Ricardo Morales',
      email: 'admin@fisiocare.com',
      role: 'admin',
      specialty: 'Dirección Clínica',
      avatarInitials: 'RM',
      isActive: true,
      createdAt: today,
    },
    {
      id: 'demo-recepcion',
      fullName: 'Mariana Delgado',
      email: 'recepcion@fisiocare.com',
      role: 'recepcion',
      specialty: 'Coordinación de Citas y Caja',
      avatarInitials: 'MD',
      isActive: true,
      createdAt: today,
    },
    {
      id: 'demo-fisio-1',
      fullName: 'Lic. Valeria Mendoza',
      email: 'valeria.mendoza@fisiocare.com',
      role: 'fisioterapeuta',
      specialty: 'Traumatológica',
      avatarInitials: 'VM',
      isActive: true,
      createdAt: today,
    },
    {
      id: 'demo-fisio-2',
      fullName: 'Lic. Carlos Pérez',
      email: 'carlos.perez@fisiocare.com',
      role: 'fisioterapeuta',
      specialty: 'Deportiva',
      avatarInitials: 'CP',
      isActive: true,
      createdAt: today,
    },
    {
      id: 'demo-fisio-3',
      fullName: 'Lic. Sofía Rojas',
      email: 'sofia.rojas@fisiocare.com',
      role: 'fisioterapeuta',
      specialty: 'Neurológica',
      avatarInitials: 'SR',
      isActive: true,
      createdAt: today,
    },
    {
      id: 'demo-pasante',
      fullName: 'Br. Sebastián Rivas',
      email: 'pasante@fisiocare.com',
      role: 'pasante',
      specialty: 'Pasantía Clínica',
      avatarInitials: 'SR',
      isActive: true,
      createdAt: today,
    },
  ];
}

function buildInitials(fullName: string): string {
  const parts = fullName
    .replace(/^(Dr\.|Dra\.|Lic\.|Br\.)\s+/i, '')
    .trim()
    .split(/\s+/);
  if (parts.length === 0) return 'FC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

@Injectable({
  providedIn: 'root',
})
export class UserManagementService {
  private readonly usersRepo = inject(USERS_REPOSITORY);
  private readonly auth = inject(AuthService);
  private readonly errorNotifications = inject(ErrorNotificationService);

  private readonly _users = signal<ManagedUser[]>(this.loadInitialUsers());
  readonly users = this._users.asReadonly();

  private readonly _loading = signal(false);
  readonly loading = this._loading.asReadonly();

  private readonly _saving = signal(false);
  readonly saving = this._saving.asReadonly();

  private readonly _loadError = signal<string | null>(null);
  readonly loadError = this._loadError.asReadonly();

  readonly activeCount = computed(
    () => this._users().filter((u) => u.isActive).length,
  );

  constructor() {
    if (environment.useSupabase) {
      effect(() => {
        const user = this.auth.user();
        if (user) {
          void this.refreshFromSupabase();
        } else {
          this._users.set([]);
        }
      });
    } else {
      effect(() => {
        const snapshot = this._users();
        try {
          localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(snapshot));
        } catch {
          // Ignorar errores de almacenamiento
        }
      });
    }
  }

  private loadInitialUsers(): ManagedUser[] {
    if (environment.useSupabase) return [];
    try {
      const raw = localStorage.getItem(USERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ManagedUser[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback
    }
    return createInitialDemoUsers();
  }

  async refreshFromSupabase(): Promise<void> {
    if (!environment.useSupabase) return;
    this._loading.set(true);
    this._loadError.set(null);
    try {
      const { data, error } = await this.usersRepo.listUsers();
      if (error) {
        this._loadError.set(error);
        return;
      }
      this._users.set(data);
    } finally {
      this._loading.set(false);
    }
  }

  async createUser(dto: CreateManagedUserDto): Promise<{ error: string | null }> {
    if (environment.useSupabase) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          error: 'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        };
      }
      this._saving.set(true);
      try {
        const { data, error } = await this.usersRepo.createUser(dto);
        if (error || !data) {
          return { error: toFriendlyNetworkError(error, 'No se pudo crear el usuario.') };
        }
        this._users.update((list) => [data, ...list]);
        return { error: null };
      } catch (err) {
        return { error: toFriendlyNetworkError(err, 'No se pudo crear el usuario.') };
      } finally {
        this._saving.set(false);
      }
    }

    const emailNormalized = dto.email.trim().toLowerCase();
    if (this._users().some((u) => u.email.toLowerCase() === emailNormalized)) {
      return { error: 'Ya existe un usuario con ese correo electrónico.' };
    }

    const newUser: ManagedUser = {
      id: `usr-${Date.now()}`,
      fullName: dto.fullName.trim(),
      email: emailNormalized,
      role: dto.role,
      specialty: dto.specialty.trim() || null,
      avatarInitials: buildInitials(dto.fullName),
      isActive: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    this._users.update((list) => [newUser, ...list]);
    return { error: null };
  }

  async updateUser(
    userId: string,
    dto: UpdateManagedUserDto,
  ): Promise<{ error: string | null }> {
    if (environment.useSupabase) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          error: 'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        };
      }
      this._saving.set(true);
      try {
        const { data, error } = await this.usersRepo.updateUser(userId, dto);
        if (error || !data) {
          return { error: toFriendlyNetworkError(error, 'No se pudo actualizar el usuario.') };
        }
        this._users.update((list) => list.map((u) => (u.id === userId ? data : u)));
        return { error: null };
      } catch (err) {
        return { error: toFriendlyNetworkError(err, 'No se pudo actualizar el usuario.') };
      } finally {
        this._saving.set(false);
      }
    }

    const emailNormalized = dto.email.trim().toLowerCase();
    if (
      this._users().some(
        (u) => u.id !== userId && u.email.toLowerCase() === emailNormalized,
      )
    ) {
      return { error: 'Ya existe otro usuario con ese correo electrónico.' };
    }

    this._users.update((list) =>
      list.map((u) =>
        u.id === userId
          ? {
              ...u,
              fullName: dto.fullName.trim(),
              email: emailNormalized,
              role: dto.role,
              specialty: dto.specialty.trim() || null,
              avatarInitials: buildInitials(dto.fullName),
            }
          : u,
      ),
    );
    return { error: null };
  }

  async updateUserRole(userId: string, newRole: StaffRole): Promise<void> {
    if (environment.useSupabase) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.errorNotifications.notify({
          title: 'Sin conexión',
          message: 'Sin conexión a internet. No se pudo actualizar el rol.',
          isChunkError: false,
        });
        return;
      }
      try {
        const { error } = await this.usersRepo.updateUserRole(userId, newRole);
        if (error) {
          this.errorNotifications.notify({
            title: 'Error al cambiar rol',
            message: toFriendlyNetworkError(error, 'No se pudo actualizar el rol.'),
            isChunkError: false,
          });
          return;
        }
      } catch (err) {
        this.errorNotifications.notify({
          title: 'Error al cambiar rol',
          message: toFriendlyNetworkError(err, 'No se pudo actualizar el rol.'),
          isChunkError: false,
        });
        return;
      }
    }

    this._users.update((list) =>
      list.map((u) => (u.id === userId ? { ...u, role: newRole } : u)),
    );
  }

  async toggleUserActive(userId: string): Promise<void> {
    const target = this._users().find((u) => u.id === userId);
    if (!target) return;
    const nextActive = !target.isActive;

    if (environment.useSupabase) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.errorNotifications.notify({
          title: 'Sin conexión',
          message: 'Sin conexión a internet. No se pudo cambiar el estado del usuario.',
          isChunkError: false,
        });
        return;
      }
      try {
        const { error } = await this.usersRepo.setUserActive(userId, nextActive);
        if (error) {
          this.errorNotifications.notify({
            title: 'Error al actualizar usuario',
            message: toFriendlyNetworkError(error, 'No se pudo cambiar el estado del usuario.'),
            isChunkError: false,
          });
          return;
        }
      } catch (err) {
        this.errorNotifications.notify({
          title: 'Error al actualizar usuario',
          message: toFriendlyNetworkError(err, 'No se pudo cambiar el estado del usuario.'),
          isChunkError: false,
        });
        return;
      }
    }

    this._users.update((list) =>
      list.map((u) => (u.id === userId ? { ...u, isActive: nextActive } : u)),
    );
  }

  resetDemoUsers(): void {
    if (environment.useSupabase) return;
    try {
      localStorage.removeItem(USERS_STORAGE_KEY);
    } catch {
      // Ignorar
    }
    this._users.set(createInitialDemoUsers());
  }
}
