import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideBedDouble,
  lucideBellRing,
  lucideCheckCircle2,
  lucideRefreshCw,
  lucideStethoscope,
  lucideUndo2,
  lucideUsers,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import {
  AppliedTherapy,
  MobilityLevel,
  StationId,
  TherapyOption,
} from '../../models/station.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { PhysioStationService } from '../../services/physio-station.service';
import { TherapyTimer, TherapyTimerService } from '../../services/therapy-timer.service';
import {
  StationAttentionPanelComponent,
  StationPatientClinicalContext,
} from './components/station-attention-panel/station-attention-panel.component';
import { StationBedsBarComponent } from './components/station-beds-bar/station-beds-bar.component';
import { StationWaitingListComponent } from './components/station-waiting-list/station-waiting-list.component';
import {
  TherapyTimerDialogComponent,
  TherapyTimerDialogContext,
  TherapyTimerDialogResult,
} from './components/therapy-timer-dialog/therapy-timer-dialog.component';
import { MANUAL_QUICK_CHIPS } from './station-therapy-params';

function formatIsoEs(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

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
      lucideRefreshCw,
      lucideUndo2,
    }),
  ],
  templateUrl: './station.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StationComponent implements OnDestroy {
  readonly stationService = inject(PhysioStationService);
  readonly timerService = inject(TherapyTimerService);
  private readonly clinicState = inject(ClinicStateService);
  private readonly historiesService = inject(MedicalHistoriesService);
  private readonly dialogService = inject(HlmDialogService);
  private readonly router = inject(Router);

  private undoTimer: ReturnType<typeof setTimeout> | null = null;

  readonly mobileTab = signal<'queue' | 'attention'>(
    this.stationService.activePatientStation() ? 'attention' : 'queue',
  );
  readonly preferredFreeBedId = signal<StationId | null>(null);
  readonly isSubmitting = signal(false);
  readonly lastRemovedTherapy = signal<{
    patientId: string;
    therapy: AppliedTherapy;
    timer: TherapyTimer | null;
  } | null>(null);

  readonly therapistOptions = computed(() =>
    this.clinicState.therapists().map((t) => ({ id: t.id, fullName: t.fullName })),
  );

  readonly patientNamesMap = computed<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const p of this.clinicState.patients()) {
      map[p.id] = p.fullName;
    }
    return map;
  });

  readonly activePatientClinicalContext = computed<StationPatientClinicalContext | null>(() => {
    const active = this.stationService.activePatient();
    if (!active) return null;

    const pat = this.clinicState.getPatientById(active.id);
    const cedulaDigits = (pat?.documentNumber ?? pat?.cedula ?? '').replace(/\D/g, '');
    const matchingHistory = this.historiesService
      .histories()
      .filter((h) => {
        if (cedulaDigits && h.cedulaNumber.replace(/\D/g, '') === cedulaDigits) return true;
        return h.fullName.trim().toLowerCase() === active.fullName.trim().toLowerCase();
      })
      .sort((a, b) => (b.admissionDate || '').localeCompare(a.admissionDate || ''))[0];

    const historyTags = matchingHistory
      ? Array.from(
          new Set([
            ...(matchingHistory.personalHistoryTags ?? []),
            ...(matchingHistory.pharmacologicalTags ?? []),
          ]),
        ).slice(0, 6)
      : [];

    const lastEv = this.clinicState
      .evolutions()
      .filter((ev) => ev.patientId === active.id)
      .sort((a, b) => b.date.localeCompare(a.date))[0];

    return {
      historyTags,
      lastEvolution: lastEv
        ? {
            dateLabel: formatIsoEs(lastEv.date),
            painScale: lastEv.painScale,
            mobilityLevel: lastEv.mobilityLevel,
          }
        : null,
    };
  });

  onSelectBed(stationId: StationId): void {
    const bed = this.stationService.stations().find((s) => s.id === stationId);
    if (!bed) return;

    if (bed.status === 'Ocupada') {
      this.preferredFreeBedId.set(null);
      this.stationService.selectStation(stationId);
      this.mobileTab.set('attention');
      return;
    }

    // Camilla libre: preseleccionarla en la cola de espera y enfocar la cola en móvil
    this.preferredFreeBedId.set(stationId);
    if (this.stationService.waitingPatients().length > 0) {
      this.mobileTab.set('queue');
    }
  }

  onJumpToAlertStation(stationLabel: string): void {
    const bed = this.stationService
      .stations()
      .find((s) => s.shortLabel === stationLabel && s.status === 'Ocupada');
    if (bed) {
      this.stationService.selectStation(bed.id);
      this.mobileTab.set('attention');
    }
  }

  async onAssignPatient(payload: { appointmentId: string; stationId: StationId }): Promise<void> {
    const ok = await this.stationService.assignAppointmentToStation(
      payload.appointmentId,
      payload.stationId,
    );
    if (ok) {
      this.preferredFreeBedId.set(null);
      this.mobileTab.set('attention');
    }
  }

  onTherapistFilterChange(therapistId: string): void {
    this.stationService.adminTherapistFilter.set(therapistId);
  }

  onMoveStation(targetStationId: StationId): void {
    void this.stationService.moveActivePatientToStation(targetStationId);
  }

  async onReleaseStation(): Promise<void> {
    const ok = await this.stationService.releaseActiveStationToWaiting();
    if (ok && !this.stationService.activePatient()) {
      this.mobileTab.set('queue');
    }
  }

  onViewPatient(patientId: string): void {
    this.clinicState.selectedPatientId.set(patientId);
    void this.router.navigate(['/pacientes']);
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
      const activeTimer = this.timerService.getTimerForTherapy(patient.id, option.id);
      const removed = this.stationService.removeTherapy(patient.id, option.id);
      if (removed) {
        this.showUndoRemovedTherapy(patient.id, removed, activeTimer);
      }
      return;
    }

    // Terapia manual sin temporizador: 1 toque directo sin abrir modal
    if (option.requiresTimer === false) {
      const defaultChip = MANUAL_QUICK_CHIPS[option.id]?.[0] ?? option.defaultParamHint;
      this.stationService.addTherapy(patient.id, option, {
        zone: patient.affectedZone || 'Zona tratada',
        parameters: defaultChip,
      });
      return;
    }

    this.openTherapyTimerDialog({
      option,
      patientId: patient.id,
      patientName: patient.fullName,
      stationLabel: station.shortLabel,
      defaultZone: patient.affectedZone || 'Zona tratada',
      isEditing: false,
    });
  }

  onStartTimerForTherapy(optionId: string): void {
    const patient = this.stationService.activePatient();
    const station = this.stationService.activePatientStation();
    const option = this.stationService.therapyCatalog.find((o) => o.id === optionId);
    if (!patient || !station || !option) return;

    const existing = this.stationService
      .activeDraft()
      ?.appliedTherapies.find((t) => t.optionId === optionId);
    const existingTimer = this.timerService.getTimerForTherapy(patient.id, optionId);

    this.openTherapyTimerDialog({
      option,
      patientId: patient.id,
      patientName: patient.fullName,
      stationLabel: station.shortLabel,
      defaultZone: existing?.zone || patient.affectedZone || 'Zona tratada',
      isEditing: true,
      existingParamValues: existing?.paramValues,
      existingExtraNote: existing?.extraNote,
      existingTimer,
      forceEnableTimer: option.requiresTimer === false,
    });
  }

  private openTherapyTimerDialog(params: {
    option: TherapyOption;
    patientId: string;
    patientName: string;
    stationLabel: string;
    defaultZone: string;
    isEditing: boolean;
    existingParamValues?: Record<string, string>;
    existingExtraNote?: string;
    existingTimer?: TherapyTimer | null;
    forceEnableTimer?: boolean;
  }): void {
    const {
      option,
      patientId,
      patientName,
      stationLabel,
      defaultZone,
      isEditing,
      existingParamValues,
      existingExtraNote,
      existingTimer,
      forceEnableTimer,
    } = params;

    const ref = this.dialogService.open(TherapyTimerDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[500px] max-h-[90dvh] overflow-y-auto [scrollbar-gutter:stable] p-4 sm:p-6',
      context: {
        option,
        patientName,
        stationLabel,
        defaultZone,
        isEditing,
        existingParamValues,
        existingExtraNote,
        existingTimer,
        forceEnableTimer,
      } satisfies TherapyTimerDialogContext,
    });

    ref.closed$.subscribe((raw) => {
      const result = raw as TherapyTimerDialogResult | undefined;
      if (!result?.confirmed) return;

      const draft = this.stationService.activeDraft();
      const exists = draft?.appliedTherapies.some((t) => t.optionId === option.id);
      if (exists) {
        this.stationService.updateTherapyDetail(patientId, option.id, {
          zone: result.zone,
          parameters: result.parameters,
          paramValues: result.paramValues,
          extraNote: result.extraNote,
        });
      } else {
        this.stationService.addTherapy(patientId, option, {
          zone: result.zone,
          parameters: result.parameters,
          paramValues: result.paramValues,
          extraNote: result.extraNote,
        });
      }

      if (result.enableTimer) {
        this.timerService.startTimer({
          patientId,
          patientName,
          stationLabel,
          optionId: option.id,
          therapyName: option.name,
          durationMinutes: result.durationMinutes,
        });
      } else if (isEditing) {
        this.timerService.cancelTimer(patientId, option.id);
      }
    });
  }

  private showUndoRemovedTherapy(
    patientId: string,
    therapy: AppliedTherapy,
    timer: TherapyTimer | null,
  ): void {
    this.lastRemovedTherapy.set({ patientId, therapy, timer });
    if (this.undoTimer) clearTimeout(this.undoTimer);
    this.undoTimer = setTimeout(() => {
      this.lastRemovedTherapy.set(null);
      this.undoTimer = null;
    }, 7000);
  }

  onUndoRemoveTherapy(): void {
    const item = this.lastRemovedTherapy();
    if (!item) return;
    this.stationService.restoreTherapy(item.patientId, item.therapy);
    if (item.timer) {
      this.timerService.restoreTimer(item.timer);
    }
    this.dismissUndoToast();
  }

  dismissUndoToast(): void {
    this.lastRemovedTherapy.set(null);
    if (this.undoTimer) {
      clearTimeout(this.undoTimer);
      this.undoTimer = null;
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

  onRetryRefresh(): void {
    this.stationService.dismissFeedback();
    void this.stationService.refreshStationsFromSupabase();
  }

  ngOnDestroy(): void {
    if (this.undoTimer) {
      clearTimeout(this.undoTimer);
      this.undoTimer = null;
    }
  }
}
