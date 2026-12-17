import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideBedDouble,
  lucideBellRing,
  lucideCheckCircle2,
  lucideStethoscope,
  lucideUsers,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { AppliedTherapy, MobilityLevel, StationId, TherapyOption } from '../../models/station.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { PhysioStationService } from '../../services/physio-station.service';
import { TherapyTimerService } from '../../services/therapy-timer.service';
import { StationAttentionPanelComponent } from './components/station-attention-panel/station-attention-panel.component';
import { StationBedsBarComponent } from './components/station-beds-bar/station-beds-bar.component';
import { StationWaitingListComponent } from './components/station-waiting-list/station-waiting-list.component';
import {
  TherapyTimerDialogComponent,
  TherapyTimerDialogContext,
  TherapyTimerDialogResult,
} from './components/therapy-timer-dialog/therapy-timer-dialog.component';

@Component({
  selector: 'app-station',
  imports: [
    NgIcon,
    HlmButtonImports,
    HlmBadgeImports,
    StationBedsBarComponent,
    StationWaitingListComponent,
    StationAttentionPanelComponent,
  ],
  providers: [
    provideIcons({
      lucideStethoscope,
      lucideCheckCircle2,
      lucideAlertCircle,
      lucideX,
      lucideUsers,
      lucideBedDouble,
      lucideBellRing,
    }),
  ],
  templateUrl: './station.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StationComponent {
  readonly stationService = inject(PhysioStationService);
  readonly timerService = inject(TherapyTimerService);
  private readonly clinicState = inject(ClinicStateService);
  private readonly dialogService = inject(HlmDialogService);

  readonly mobileTab = signal<'queue' | 'attention'>('queue');
  readonly isSubmitting = signal(false);

  readonly therapistOptions = computed(() =>
    this.clinicState.therapists().map((t) => ({ id: t.id, fullName: t.fullName }))
  );

  readonly patientNamesMap = computed<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const p of this.clinicState.patients()) {
      map[p.id] = p.fullName;
    }
    return map;
  });

  onSelectBed(stationId: StationId): void {
    const bed = this.stationService.stations().find((s) => s.id === stationId);
    if (!bed) return;

    if (bed.status === 'Ocupada') {
      this.stationService.selectStation(stationId);
      this.mobileTab.set('attention');
      return;
    }

    // Si la camilla está libre y hay un paciente primero en espera, no lo asignamos sin confirmación implícita;
    // solo enfocamos la cola de espera en móvil para que el fisio elija quién pasa.
    if (this.stationService.waitingPatients().length > 0) {
      this.mobileTab.set('queue');
    }
  }

  async onAssignPatient(payload: { appointmentId: string; stationId: StationId }): Promise<void> {
    const ok = await this.stationService.assignAppointmentToStation(
      payload.appointmentId,
      payload.stationId
    );
    if (ok) {
      this.mobileTab.set('attention');
    }
  }

  onTherapistFilterChange(therapistId: string): void {
    this.stationService.adminTherapistFilter.set(therapistId);
  }

  onMoveStation(targetStationId: StationId): void {
    void this.stationService.moveActivePatientToStation(targetStationId);
  }

  onPainScaleChange(painScale: number): void {
    const patient = this.stationService.activePatient();
    if (patient) {
      this.stationService.setPainScale(patient.id, painScale);
    }
  }

  onMobilityLevelChange(level: MobilityLevel): void {
    const patient = this.stationService.activePatient();
    if (patient) {
      this.stationService.setMobilityLevel(patient.id, level);
    }
  }

  onClinicalNotesChange(notes: string): void {
    const patient = this.stationService.activePatient();
    if (patient) {
      this.stationService.setClinicalNotes(patient.id, notes);
    }
  }

  onToggleTherapy(option: TherapyOption): void {
    const patient = this.stationService.activePatient();
    const station = this.stationService.activePatientStation();
    const draft = this.stationService.activeDraft();
    if (!patient || !station || !draft) return;

    const alreadySelected = draft.appliedTherapies.some((t) => t.optionId === option.id);
    if (alreadySelected) {
      this.stationService.removeTherapy(patient.id, option.id);
      return;
    }

    const ref = this.dialogService.open(TherapyTimerDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[500px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
      context: {
        option,
        patientName: patient.fullName,
        stationLabel: station.shortLabel,
        defaultZone: patient.affectedZone || 'Zona tratada',
      } satisfies TherapyTimerDialogContext,
    });

    ref.closed$.subscribe((raw) => {
      const result = raw as TherapyTimerDialogResult | undefined;
      if (!result?.confirmed) return;

      this.stationService.addTherapy(patient.id, option, {
        zone: result.zone,
        parameters: result.parameters,
      });

      if (result.enableTimer) {
        this.timerService.startTimer({
          patientId: patient.id,
          patientName: patient.fullName,
          stationLabel: station.shortLabel,
          optionId: option.id,
          therapyName: option.name,
          durationMinutes: result.durationMinutes,
        });
      }
    });
  }

  onUpdateTherapyDetail(payload: {
    optionId: string;
    patch: Partial<Pick<AppliedTherapy, 'zone' | 'parameters'>>;
  }): void {
    const patient = this.stationService.activePatient();
    if (patient) {
      this.stationService.updateTherapyDetail(patient.id, payload.optionId, payload.patch);
    }
  }

  async onFinalizeSession(): Promise<void> {
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    try {
      const ok = await this.stationService.finalizeActiveSession();
      if (ok && !this.stationService.activePatient()) {
        this.mobileTab.set('queue');
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
