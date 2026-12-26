import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffRole } from '../../core/auth/auth.service';
import { Appointment } from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { PhysioStationService } from '../../services/physio-station.service';
import { WaitingRoomPatient } from '../../models/station.models';
import { SidebarComponent } from './sidebar.component';

const SIDEBAR_COLLAPSED_KEY = 'fisiocare_sidebar_collapsed';

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 'apt-1',
    patientId: 'pat-1',
    therapistId: 'th-1',
    date: '2026-05-10',
    time: '09:00',
    durationMinutes: 45,
    type: 'Sesión de terapia',
    therapyType: 'Fisioterapia',
    status: 'Pendiente',
    notes: '',
    ...overrides,
  };
}

function makeStationPatient(overrides: Partial<WaitingRoomPatient> = {}): WaitingRoomPatient {
  return {
    id: 'st-1',
    fullName: 'Ana Pérez',
    phone: '+584141234567',
    shortDiagnosis: 'Lumbalgia',
    queueStatus: 'En camilla',
    arrivalTime: '09:00',
    ...overrides,
  } as WaitingRoomPatient;
}

describe('SidebarComponent', () => {
  let fixture: ComponentFixture<SidebarComponent>;
  let component: SidebarComponent;
  let roleSignal: ReturnType<typeof signal<StaffRole | null>>;
  let loadingSignal: ReturnType<typeof signal<boolean>>;
  let signOutSpy: ReturnType<typeof vi.fn>;
  let appointmentsSignal: ReturnType<typeof signal<Appointment[]>>;
  let bcvRateSignal: ReturnType<typeof signal<number>>;
  let stationPatientsSignal: ReturnType<typeof signal<WaitingRoomPatient[]>>;

  beforeEach(async () => {
    localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    roleSignal = signal<StaffRole | null>('admin');
    loadingSignal = signal<boolean>(false);
    signOutSpy = vi.fn().mockResolvedValue(undefined);
    appointmentsSignal = signal<Appointment[]>([]);
    bcvRateSignal = signal<number>(36.5);
    stationPatientsSignal = signal<WaitingRoomPatient[]>([]);

    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            role: roleSignal.asReadonly(),
            loading: loadingSignal.asReadonly(),
            signingOut: signal(false).asReadonly(),
            signOut: signOutSpy,
          },
        },
        {
          provide: ClinicStateService,
          useValue: {
            todayIso: '2026-05-10',
            appointments: appointmentsSignal.asReadonly(),
            bcvRate: bcvRateSignal.asReadonly(),
          },
        },
        {
          provide: PhysioStationService,
          useValue: {
            patients: stationPatientsSignal.asReadonly(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
  });

  it('should create and display formatted BCV rate', () => {
    expect(component).toBeTruthy();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('36.50 Bs/$');
  });

  it('should show both CLÍNICA and GESTIÓN sections with all 7 routes for admin role', () => {
    const el = fixture.nativeElement as HTMLElement;
    const links = Array.from(el.querySelectorAll('nav a'));
    expect(links.length).toBe(7);
    expect(el.textContent).toContain('CLÍNICA');
    expect(el.textContent).toContain('GESTIÓN');
    expect(el.textContent).toContain('Usuarios');
    expect(el.textContent).toContain('Estación En Sala');
  });

  it('should filter navigation items for recepcion role', () => {
    roleSignal.set('recepcion');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';
    expect(text).toContain('Agenda del Día');
    expect(text).toContain('Pacientes e Historias');
    expect(text).toContain('Caja Multimoneda');
    expect(text).toContain('Presupuestos');
    expect(text).toContain('Configuración');
    expect(text).not.toContain('Estación En Sala');
    expect(text).not.toContain('Usuarios');
  });

  it('should filter navigation items for fisioterapeuta role', () => {
    roleSignal.set('fisioterapeuta');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';
    expect(text).toContain('Agenda del Día');
    expect(text).toContain('Estación En Sala');
    expect(text).toContain('Pacientes e Historias');
    expect(text).toContain('Presupuestos');
    expect(text).not.toContain('Caja Multimoneda');
    expect(text).not.toContain('Usuarios');
    expect(text).not.toContain('Configuración');
  });

  it('should only show CLÍNICA section for pasante role', () => {
    roleSignal.set('pasante');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const links = Array.from(el.querySelectorAll('nav a'));
    expect(links.length).toBe(3);
    expect(el.textContent).toContain('CLÍNICA');
    expect(el.textContent).not.toContain('GESTIÓN');
  });

  it('should show loading skeleton when auth is loading and role is null', () => {
    roleSignal.set(null);
    loadingSignal.set(true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('nav a').length).toBe(0);
    expect(el.querySelectorAll('.motion-safe\\:animate-pulse').length).toBeGreaterThan(0);
  });

  it('should compute todayPendingCount only for today Pendiente appointments', () => {
    appointmentsSignal.set([
      makeAppointment({ id: '1', date: '2026-05-10', status: 'Pendiente' }),
      makeAppointment({ id: '2', date: '2026-05-10', status: 'Pendiente' }),
      makeAppointment({ id: '3', date: '2026-05-10', status: 'Confirmada' }),
      makeAppointment({ id: '4', date: '2026-05-11', status: 'Pendiente' }),
    ]);
    fixture.detectChanges();

    const badge = (fixture.nativeElement as HTMLElement).querySelector(
      '[aria-label="2 citas pendientes hoy"]',
    );
    expect(badge).not.toBeNull();
    expect(badge?.textContent?.trim()).toBe('2');
  });

  it('should compute activeStationCount only for En camilla patients', () => {
    stationPatientsSignal.set([
      makeStationPatient({ id: 's1', queueStatus: 'En camilla' }),
      makeStationPatient({ id: 's2', queueStatus: 'En espera' }),
      makeStationPatient({ id: 's3', queueStatus: 'En camilla' }),
    ]);
    fixture.detectChanges();

    const badge = (fixture.nativeElement as HTMLElement).querySelector(
      '[aria-label="2 pacientes en camilla"]',
    );
    expect(badge).not.toBeNull();
    expect(badge?.textContent?.trim()).toBe('2');
  });

  it('should toggle collapsed state and persist to localStorage', () => {
    const el = fixture.nativeElement as HTMLElement;
    const toggleBtn = el.querySelector<HTMLButtonElement>(
      'button[aria-label="Colapsar menú"], button[aria-label="Expandir menú"]',
    );
    expect(toggleBtn).not.toBeNull();

    const initiallyCollapsed = toggleBtn?.getAttribute('aria-expanded') === 'false';
    toggleBtn?.click();
    fixture.detectChanges();

    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe(String(!initiallyCollapsed));
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe(String(initiallyCollapsed));
  });

  it('should initialize collapsed state from localStorage', () => {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, 'true');
    const freshFixture = TestBed.createComponent(SidebarComponent);
    freshFixture.detectChanges();

    const toggleBtn = (freshFixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Expandir menú"]',
    );
    expect(toggleBtn).not.toBeNull();
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
  });

  it('should emit closeMobile on Escape key only when mobileOpen is true', () => {
    const closeSpy = vi.fn();
    component.closeMobile.subscribe(closeSpy);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closeSpy).not.toHaveBeenCalled();

    fixture.componentRef.setInput('mobileOpen', true);
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it('should emit closeMobile when clicking mobile close button', () => {
    const closeSpy = vi.fn();
    component.closeMobile.subscribe(closeSpy);
    fixture.componentRef.setInput('mobileOpen', true);
    fixture.detectChanges();

    const closeBtn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Cerrar menú lateral"]',
    );
    closeBtn?.click();
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });
});
