import { InjectionToken, inject } from '@angular/core';
import { StaffProfile, StaffRole } from '../auth/auth.service';
import { SupabaseUsersRepository } from './supabase/supabase-users.repository';

export interface ManagedUser extends StaffProfile {
  email: string;
  createdAt: string;
}

export interface CreateManagedUserDto {
  fullName: string;
  email: string;
  password?: string;
  role: StaffRole;
  specialty: string;
}

export interface UpdateManagedUserDto {
  fullName: string;
  email: string;
  password?: string;
  role: StaffRole;
  specialty: string;
}

export interface UsersRepository {
  listUsers(): Promise<{ data: ManagedUser[]; error: string | null }>;
  createUser(dto: CreateManagedUserDto): Promise<{ data: ManagedUser | null; error: string | null }>;
  updateUser(
    userId: string,
    dto: UpdateManagedUserDto,
  ): Promise<{ data: ManagedUser | null; error: string | null }>;
  updateUserRole(userId: string, newRole: StaffRole): Promise<{ error: string | null }>;
  setUserActive(userId: string, isActive: boolean): Promise<{ error: string | null }>;
}

export const USERS_REPOSITORY = new InjectionToken<UsersRepository>(
  'USERS_REPOSITORY',
  {
    providedIn: 'root',
    factory: () => inject(SupabaseUsersRepository),
  },
);
