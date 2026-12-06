import { Injectable, inject } from '@angular/core';
import { StaffRole } from '../../auth/auth.service';
import {
  CreateManagedUserDto,
  ManagedUser,
  UpdateManagedUserDto,
  UsersRepository,
} from '../users.repository';
import { SupabaseClientService } from './supabase-client.service';

interface ProfileRow {
  id: string;
  full_name: string;
  email: string | null;
  role: string;
  specialty: string | null;
  avatar_initials: string;
  is_active: boolean;
  created_at: string;
}

interface ManageUsersResponse {
  user?: ProfileRow;
  error?: string;
}

function mapRowToManagedUser(row: ProfileRow): ManagedUser {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email ?? 'Sin correo registrado',
    role: row.role as StaffRole,
    specialty: row.specialty ?? null,
    avatarInitials: row.avatar_initials,
    isActive: row.is_active,
    createdAt: String(row.created_at).slice(0, 10),
  };
}

@Injectable({
  providedIn: 'root',
})
export class SupabaseUsersRepository implements UsersRepository {
  private readonly supabase = inject(SupabaseClientService).client;

  async listUsers(): Promise<{ data: ManagedUser[]; error: string | null }> {
    const { data, error } = await this.supabase
      .from('profiles')
      .select('id, full_name, email, role, specialty, avatar_initials, is_active, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      return { data: [], error: error.message };
    }

    const rows = (data ?? []) as ProfileRow[];
    return {
      data: rows.map(mapRowToManagedUser),
      error: null,
    };
  }

  async createUser(
    dto: CreateManagedUserDto,
  ): Promise<{ data: ManagedUser | null; error: string | null }> {
    return this.invokeManageUsers({
      action: 'create',
      fullName: dto.fullName,
      email: dto.email,
      password: dto.password ?? '',
      role: dto.role,
      specialty: dto.specialty,
    });
  }

  async updateUser(
    userId: string,
    dto: UpdateManagedUserDto,
  ): Promise<{ data: ManagedUser | null; error: string | null }> {
    return this.invokeManageUsers({
      action: 'update',
      userId,
      fullName: dto.fullName,
      email: dto.email,
      password: dto.password ?? '',
      role: dto.role,
      specialty: dto.specialty,
    });
  }

  async updateUserRole(userId: string, newRole: StaffRole): Promise<{ error: string | null }> {
    const { error } = await this.supabase
      .from('profiles')
      .update({ role: newRole })
      .eq('id', userId);
    return { error: error ? error.message : null };
  }

  async setUserActive(userId: string, isActive: boolean): Promise<{ error: string | null }> {
    const { error } = await this.supabase
      .from('profiles')
      .update({ is_active: isActive })
      .eq('id', userId);
    return { error: error ? error.message : null };
  }

  private async invokeManageUsers(
    body: Record<string, unknown>,
  ): Promise<{ data: ManagedUser | null; error: string | null }> {
    const { data, error } = await this.supabase.functions.invoke<ManageUsersResponse>(
      'manage-users',
      { body },
    );

    if (error) {
      const extracted = await this.extractFunctionError(error);
      return { data: null, error: extracted };
    }

    if (data?.error) {
      return { data: null, error: data.error };
    }

    if (!data?.user) {
      return { data: null, error: 'Respuesta inesperada del servidor de usuarios.' };
    }

    return {
      data: mapRowToManagedUser(data.user),
      error: null,
    };
  }

  private async extractFunctionError(err: { message: string; context?: unknown }): Promise<string> {
    const ctx = err.context as { json?: () => Promise<{ error?: string }> } | undefined;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const parsed = await ctx.json();
        if (parsed?.error) return parsed.error;
      } catch {
        // Fallback to message
      }
    }
    return err.message;
  }
}
