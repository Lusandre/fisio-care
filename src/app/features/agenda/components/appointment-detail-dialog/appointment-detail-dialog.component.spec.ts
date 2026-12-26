import { DIALOG_DATA } from '@angular/cdk/dialog';
import { Signal, WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffRole } from '../../../../core/auth/auth.service';
import {
  Appointment,
  AppointmentStatus,
  Patient,
  PatientTreatmentBalance,
  Therapist,
} from '../../../../models/clinic.models';
import {
  MessageTemplate,
  SystemMessageTemplateKey,
} from '../../../../models/message-template.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { MessageTemplateService } from '../../../../services/message-template.service';
import {
  AppointmentDetailDialogComponent,
  AppointmentDetailDialogContext,
} from './appointment-detail-dialog.component';

interface TestableDetailDialog {
  canEditSchedule: Signal<boolean>;
  canStartSession: Signal<boolean>;
  canAccessCashier: Signal<boolean>;
  pendingCriticalAction: WritableSignal<AppointmentStatus | null>;
  isDestructiveCriticalAction: Signal<boolean>;
  statusFeedback: WritableSignal<string | null>;
  statusError: WritableSignal<string | null>;
  appointment: Signal<Appointment | null>;
  patient: Signal<Patient | null>;
  timeRange: Signal<string>;
  formattedDate: Signal<string>;
  hasPendingDebt: Signal<boolean>;
  isTerminalStatus: Signal<boolean>;
  suggestedTemplateKey: Signal<SystemMessageTemplateKey>;
  renderedWhatsAppMessage: Signal<string>;
  whatsAppUrl: Signal<string | null>;
  onManualStatusSelect(value: AppointmentStatus | AppointmentStatus[] | null | undefined): void;
  confirmCriticalAction(): void;
  applyStatus(status: AppointmentStatus): Promise<void>;
  closeDialog(): void;
  editAppointment(): void;
  scheduleFollowUp(): void;
  startSession(): void;
  viewPatient(): void;
  openCashier(): void;
  openMessagePreview(): void;
}

describe('AppointmentDetailDialogComponent', () => {
  let fixture: ComponentFixture<AppointmentDetailDialogComponent>;
  let component: TestableDetailDialog;
  let roleSignal: WritableSignal<StaffRole | null>;
  let appointmentsSignal: WritableSignal<Appointment[]>;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: Signal<string>;
  };
  let dialogServiceMock: { open: ReturnType<typeof vi.fn> };
  let updateStatusSpy: ReturnType<typeof vi.fn>;

  const therapist: Therapist = {
    id: 't-1',
    fullName: 'Lcda. Yudleydis León',
    specialty: 'Trauma',
    avatarInitials: 'YL',
  };

  const patient: Patient = {
    id: 'p-1',
    fullName: 'María González',
    cedula: 'V-12345678',
    phone: '0414-1234567',
    activePackage: null,
    clinicalAssessment: {
      weightKg: 60,
      heightCm: 165,
      origin: 'Particular',
      medicalDiagnosis: 'Lumbalgia',
      mainSymptom: 'Dolor',
      affectedZones: [],
      updatedAt: '2026-12-26',
    },
  };

  const baseAppointment: Appointment = {
    id: 'apt-1',
    patientId: 'p-1',
    therapistId: 't-1',
    date: '2026-12-28',
    time: '09:00',
    durationMinutes: 60,
    type: 'Sesión de terapia',
    therapyType: 'Fisioterapia',
    status: 'Pendiente',
  };

  const templates: MessageTemplate[] = [
    {
      id: 'tpl-1',
      templateKey: 'appointment_confirmation',
      name: 'Confirmación de cita',
      category: 'confirmacion_cita',
      description: 'Confirmar cita',
      body: 'Hola {{paciente}}, cita el {{fecha}} a las {{hora}} con {{terapeuta}}.',
      isSystem: true,
      isActive: true,
      sortOrder: 1,
      updatedAt: '2026-12-01',
    },
    {
      id: 'tpl-2',
      templateKey: 'appointment_reminder',
      name: 'Recordatorio',
      category: 'whatsapp',
      description: 'Recordatorio',
      body: 'Recordatorio para {{paciente}}.',
      isSystem: true,
      isActive: true,
      sortOrder: 2,
      updatedAt: '2026-12-01',
    },
  ];

  const balance: PatientTreatmentBalance = {
    sessionsPaid: 1,
    sessionsUsed: 2,
    sessionsBalance: -1,
    extras: [],
    hasPositiveBalance: false,
  };

  beforeEach(async () => {
    roleSignal = signal<StaffRole | null>('admin');
    appointmentsSignal = signal<Appointment[]>([{ ...baseAppointment }]);
    updateStatusSpy = vi.fn().mockResolvedValue({ ok: true });
    dialogServiceMock = { open: vi.fn() };
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal('open').asReadonly(),
    };

    const stateMock = {
      appointments: appointmentsSignal.asReadonly(),
      therapists: signal([therapist]).asReadonly(),
      getPatientById: (id: string) => (id === 'p-1' ? patient : undefined),
      getTherapistById: (id: string) => (id === 't-1' ? therapist : undefined),
      getPatientBalance: () => balance,
      buildWhatsAppUrl: (phone: string, msg: string) =>
        `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,
      updateAppointmentStatus: updateStatusSpy,
    };

    const templatesMock = {
      activeTemplates: signal(templates).asReadonly(),
      renderMessage: (body: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce(
          (acc, [k, v]) => acc.replaceAll(`{{${k}}}`, v),
          body,
        ),
      formatIsoDateToDisplay: (iso: string) => iso,
    };

    const ctx: AppointmentDetailDialogContext = { appointmentId: 'apt-1' };

    await TestBed.configureTestingModule({
      imports: [AppointmentDetailDialogComponent],
      providers: [
        { provide: ClinicStateService, useValue: stateMock },
        { provide: MessageTemplateService, useValue: templatesMock },
        { provide: AuthService, useValue: { role: roleSignal.asReadonly() } },
        { provide: HlmDialogService, useValue: dialogServiceMock },
        { provide: BrnDialogRef, useValue: dialogRefMock },
        { provide: DIALOG_DATA, useValue: ctx },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppointmentDetailDialogComponent);
    component = fixture.componentInstance as unknown as TestableDetailDialog;
    fixture.detectChanges();
  });

  it('should create and compute appointment metadata and balance debt', () => {
    expect(fixture.componentInstance).toBeTruthy();
    expect(component.appointment()?.id).toBe('apt-1');
    expect(component.patient()?.fullName).toBe('María González');
    expect(component.timeRange()).toBe('09:00 – 10:00');
    expect(component.formattedDate()).toContain('28/12/2026');
    expect(component.hasPendingDebt()).toBe(true);
    expect(component.isTerminalStatus()).toBe(false);
  });

  it('should compute role permissions for admin vs fisioterapeuta', () => {
    expect(component.canEditSchedule()).toBe(true);
    expect(component.canStartSession()).toBe(true);
    expect(component.canAccessCashier()).toBe(true);

    roleSignal.set('fisioterapeuta');
    expect(component.canEditSchedule()).toBe(false);
    expect(component.canStartSession()).toBe(true);
    expect(component.canAccessCashier()).toBe(false);
  });

  it('should suggest confirmation template for Pendiente and render WhatsApp message', () => {
    expect(component.suggestedTemplateKey()).toBe('appointment_confirmation');
    expect(component.renderedWhatsAppMessage()).toContain('María González');
    expect(component.whatsAppUrl()).toContain('https://wa.me/0414-1234567');
  });

  it('should require confirmation for critical statuses and apply immediately for non-critical', async () => {
    component.onManualStatusSelect('Cancelada');
    expect(component.pendingCriticalAction()).toBe('Cancelada');
    expect(component.isDestructiveCriticalAction()).toBe(true);
    expect(updateStatusSpy).not.toHaveBeenCalled();

    component.confirmCriticalAction();
    await Promise.resolve();
    expect(updateStatusSpy).toHaveBeenCalledWith('apt-1', 'Cancelada');
  });

  it('should set statusError when updateAppointmentStatus fails', async () => {
    updateStatusSpy.mockResolvedValue({ ok: false, error: 'Error al guardar' });

    await component.applyStatus('Confirmada');

    expect(component.statusError()).toBe('Error al guardar');
    expect(component.statusFeedback()).toBeNull();
  });

  it('should close dialog with proper action payloads', () => {
    component.editAppointment();
    expect(dialogRefMock.close).toHaveBeenCalledWith({
      action: 'edit',
      appointment: baseAppointment,
    });

    component.scheduleFollowUp();
    expect(dialogRefMock.close).toHaveBeenCalledWith({
      action: 'scheduleFollowUp',
      appointment: baseAppointment,
    });

    component.startSession();
    expect(dialogRefMock.close).toHaveBeenCalledWith({
      action: 'startSession',
      appointmentId: 'apt-1',
    });

    component.viewPatient();
    expect(dialogRefMock.close).toHaveBeenCalledWith({
      action: 'viewPatient',
      patientId: 'p-1',
    });

    component.openCashier();
    expect(dialogRefMock.close).toHaveBeenCalledWith({
      action: 'openCashier',
      patientId: 'p-1',
    });

    component.closeDialog();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ action: 'close' });
  });

  it('should open message preview dialog', () => {
    component.openMessagePreview();
    expect(dialogServiceMock.open).toHaveBeenCalled();
  });
});
