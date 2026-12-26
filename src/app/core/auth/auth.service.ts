import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { User } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';
import { SupabaseClientService } from '../repositories/supabase/supabase-client.service';

export type StaffRole = 'admin' | 'recepcion' | 'fisioterapeuta' | 'pasante';

export interface StaffProfile {
  id: string;
  fullName: string;
  role: StaffRole;
  specialty: string | null;
  avatarInitials: string;
  isActive: boolean;
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  admin: 'Administrador',
  recepcion: 'Asistente de Recepción',
  fisioterapeuta: 'Fisioterapeuta',
  pasante: 'Pasante',
};

const DEMO_ROLE_STORAGE_KEY = 'fisio_demo_auth_role_v1';

const DEMO_PROFILES: Record<StaffRole, StaffProfile> = {
  admin: {
    id: 'demo-admin',
    fullName: 'Dr. Ricardo Morales',
    role: 'admin',
    specialty: 'Dirección Clínica',
    avatarInitials: 'RM',
    isActive: true,
  },
  recepcion: {
    id: 'demo-recepcion',
    fullName: 'Mariana Delgado',
    role: 'recepcion',
    specialty: 'Coordinación de Citas y Caja',
    avatarInitials: 'MD',
    isActive: true,
  },
  fisioterapeuta: {
    id: 'demo-fisio',
    fullName: 'Lic. Valeria Mendoza',
    role: 'fisioterapeuta',
    specialty: 'Traumatológica',
    avatarInitials: 'VM',
    isActive: true,
  },
  pasante: {
    id: 'demo-pasante',
    fullName: 'Br. Sebastián Rivas',
    role: 'pasante',
    specialty: 'Pasantía Clínica',
    avatarInitials: 'SR',
    isActive: true,
  },
};

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly supabase = inject(SupabaseClientService).client;
  private readonly router = inject(Router);

  private readonly _user = signal<User | null>(null);
  private readonly _profile = signal<StaffProfile | null>(null);
  private readonly _demoProfile = signal<StaffProfile | null>(this.loadDemoProfile());
  private readonly _loading = signal<boolean>(environment.useSupabase);
  private readonly _signingOut = signal<boolean>(false);

  private readonly readyPromise: Promise<void>;

  readonly user = this._user.asReadonly();
  readonly profile = computed(() => this._profile() ?? this._demoProfile());
  readonly loading = this._loading.asReadonly();
  readonly signingOut = this._signingOut.asReadonly();

  readonly isAuthenticated = computed(
    () => this._demoProfile() !== null || this._user() !== null,
  );

  readonly role = computed<StaffRole | null>(() => this.profile()?.role ?? null);

  readonly roleLabel = computed(() => {
    const r = this.role();
    return r ? ROLE_LABELS[r] : '';
  });

  constructor() {
    if (environment.useSupabase) {
      this.readyPromise = this.initSession();
      this.supabase.auth.onAuthStateChange((event, session) => {
        const nextUser = session?.user ?? null;
        const currentUserId = this._user()?.id ?? null;

        if (event === 'TOKEN_REFRESHED' && nextUser?.id === currentUserId) {
          return;
        }

        if (nextUser && nextUser.id === currentUserId && this._profile() !== null) {
          return;
        }

        this._user.set(nextUser);
        if (nextUser) {
          void this.loadProfile(nextUser.id);
        } else {
          this._profile.set(null);
        }
      });
    } else {
      this.readyPromise = Promise.resolve();
    }
  }

  private loadDemoProfile(): StaffProfile | null {
    if (environment.useSupabase) return null;
    try {
      const saved = localStorage.getItem(DEMO_ROLE_STORAGE_KEY) as StaffRole | null;
      if (saved && saved in DEMO_PROFILES) {
        return DEMO_PROFILES[saved];
      }
    } catch {
      // Ignorar
    }
    return null;
  }

  async waitUntilReady(): Promise<void> {
    await this.readyPromise;
  }

  private async initSession(): Promise<void> {
    try {
      const { data } = await this.supabase.auth.getSession();
      this._user.set(data.session?.user ?? null);
      if (data.session?.user) {
        await this.loadProfile(data.session.user.id);
      }
    } finally {
      this._loading.set(false);
    }
  }

  private async loadProfile(userId: string): Promise<void> {
    const { data } = await this.supabase
      .from('profiles')
      .select('id, full_name, role, specialty, avatar_initials, is_active')
      .eq('id', userId)
      .single();

    if (data) {
      this._profile.set({
        id: data.id as string,
        fullName: data.full_name as string,
        role: data.role as StaffRole,
        specialty: (data.specialty as string | null) ?? null,
        avatarInitials: data.avatar_initials as string,
        isActive: data.is_active as boolean,
      });
    }
  }

  hasAnyRole(allowedRoles: readonly StaffRole[]): boolean {
    const current = this.role();
    if (!current) return false;
    return allowedRoles.includes(current);
  }

  defaultRouteForRole(role: StaffRole | null = this.role()): string {
    switch (role) {
      case 'fisioterapeuta':
      case 'pasante':
        return '/estacion';
      case 'admin':
      case 'recepcion':
        return '/agenda';
      default:
        return '/login';
    }
  }

  async signIn(email: string, password: string): Promise<{ error: string | null }> {
    if (!environment.useSupabase) {
      // En modo demo, mapea correos de ejemplo o entra como admin si no usa los botones rápidos
      const lower = email.toLowerCase();
      let matchedRole: StaffRole = 'admin';
      if (lower.includes('recep')) matchedRole = 'recepcion';
      else if (lower.includes('fisio')) matchedRole = 'fisioterapeuta';
      else if (lower.includes('pasan')) matchedRole = 'pasante';
      this.signInDemoRole(matchedRole);
      return { error: null };
    }

    try {
      const { data, error } = await this.supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        return { error: error.message };
      }
      if (data.user) {
        await this.loadProfile(data.user.id);
      }
      this._user.set(data.user);
      return { error: null };
    } catch {
      return { error: 'NETWORK_ERROR' };
    }
  }

  async requestPasswordReset(email: string): Promise<{ error: string | null }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!environment.useSupabase) {
      return { error: null };
    }
    try {
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;
      const { error } = await this.supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      });
      return { error: error ? error.message : null };
    } catch {
      return { error: 'NETWORK_ERROR' };
    }
  }

  signInDemoRole(role: StaffRole): void {
    this._demoProfile.set(DEMO_PROFILES[role]);
    try {
      localStorage.setItem(DEMO_ROLE_STORAGE_KEY, role);
    } catch {
      // Ignorar
    }
  }

  async signOut(): Promise<void> {
    if (this._signingOut()) return;
    this._signingOut.set(true);
    try {
      if (environment.useSupabase) {
        try {
          await this.supabase.auth.signOut();
        } catch {
          // Continuar limpieza local incluso si el Wi-Fi de la clínica está inestable
        }
      }
      this._user.set(null);
      this._profile.set(null);
      this._demoProfile.set(null);
      try {
        localStorage.removeItem(DEMO_ROLE_STORAGE_KEY);
        localStorage.removeItem('fisio_clinic_demo_v1');
        localStorage.removeItem('fisio_station_v2');
        localStorage.removeItem('fisio_station_timers_v1');
      } catch {
        // Ignorar
      }
      await this.router.navigate(['/login']);
    } finally {
      this._signingOut.set(false);
    }
  }
}
