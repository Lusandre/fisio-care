import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideBedDouble,
  lucideCheckCircle2,
  lucideStethoscope,
  lucideUsers,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { AppliedTherapy, MobilityLevel, StationId, TherapyOption } from '../../models/station.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { PhysioStationService } from '../../services/physio-station.service';
import { StationAttentionPanelComponent } from './components/station-attention-panel/station-attention-panel.component';
import { StationBedsBarComponent } from './components/station-beds-bar/station-beds-bar.component';
import { StationWaitingListComponent } from './components/station-waiting-list/station-waiting-list.component';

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
    }),
  ],
  templateUrl: './station.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StationComponent {
  readonly stationService = inject(PhysioStationService);
  private readonly clinicState = inject(ClinicStateService);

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
    if (patient) {
      this.stationService.toggleTherapy(patient.id, option);
    }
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
