import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideActivity,
  lucideAlertTriangle,
  lucideBedDouble,
  lucideBellRing,
  lucideCheckCircle2,
  lucideClock,
  lucideHand,
  lucideLogOut,
  lucideSlidersHorizontal,
  lucideSparkles,
  lucideTimer,
  lucideUserRound,
  lucideX,
  lucideZap,
} from '@ng-icons/lucide';
import { BrnSelectImports } from '@spartan-ng/brain/select';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import {
  AppliedTherapy,
  MobilityLevel,
  Station,
  StationId,
  StationSessionDraft,
  TherapyCategory,
  TherapyOption,
  WaitingRoomPatient,
} from '../../../../models/station.models';
import { TherapyTimerService } from '../../../../services/therapy-timer.service';
import { MANUAL_QUICK_CHIPS } from '../../station-therapy-params';
import {
  FinishSessionConfirmDialogComponent,
  FinishSessionConfirmDialogContext,
  FinishSessionConfirmDialogResult,
} from '../finish-session-confirm-dialog/finish-session-confirm-dialog.component';

export interface StationPatientClinicalContext {
  historyTags: readonly string[];
  lastEvolution: {
    dateLabel: string;
    painScale: number;
    mobilityLevel: MobilityLevel;
  } | null;
}

@Component({
  selector: 'app-station-attention-panel',
  imports: [
    NgIcon,
    BrnSelectImports,
    HlmSelectImports,
    HlmButtonImports,
    HlmBadgeImports,
    HlmCardImports,
    HlmInput,
    HlmTextarea,
    HlmLabel,
    HlmSpinner,
  ],
  providers: [
    provideIcons({
      lucideBedDouble,
      lucideCheckCircle2,
      lucideClock,
      lucideZap,
      lucideSparkles,
      lucideHand,
      lucideActivity,
      lucideBellRing,
      lucideAlertTriangle,
      lucideLogOut,
      lucideSlidersHorizontal,
      lucideTimer,
      lucideUserRound,
      lucideX,
    }),
  ],
  templateUrl: './station-attention-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey($event)',
  },
})
export class StationAttentionPanelComponent {
  protected readonly timerService = inject(TherapyTimerService);
  private readonly dialogService = inject(HlmDialogService);

  readonly patient = input<WaitingRoomPatient | null>(null);
  readonly station = input<Station | null>(null);
  readonly draft = input<StationSessionDraft | null>(null);
  readonly clinicalContext = input<StationPatientClinicalContext | null>(null);
  readonly freeStations = input.required<Station[]>();
  readonly therapyCatalog = input.required<TherapyOption[]>();
  readonly hasAdditionalTechSelected = input<boolean>(false);
  readonly saving = input<boolean>(false);
  readonly movingStation = input<boolean>(false);
  readonly releasingStation = input<boolean>(false);
  readonly nowMs = input.required<number>();

  readonly moveStation = output<StationId>();
  readonly releaseStation = output<void>();
  readonly viewPatient = output<string>();
  readonly painScaleChange = output<number>();
  readonly mobilityLevelChange = output<MobilityLevel>();
  readonly clinicalNotesChange = output<string>();
  readonly toggleTherapy = output<TherapyOption>();
  readonly startTimerForTherapy = output<string>();
  readonly updateTherapyDetail = output<{
    optionId: string;
    patch: Partial<Pick<AppliedTherapy, 'zone' | 'parameters'>>;
  }>();
  readonly finalize = output<void>();

  readonly confirmingRelease = signal(false);
  readonly evaError = signal(false);
  readonly moveSelectValue = signal<StationId | null>(null);

  readonly painValues = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  readonly mobilityLevels: MobilityLevel[] = ['Muy limitada', 'Moderada', 'Funcional', 'Completa'];
  readonly categories: { key: TherapyCategory; label: string; icon: string }[] = [
    {
      key: 'Agentes Físicos / Electroterapia',
      label: 'Agentes Físicos / Electroterapia',
      icon: 'lucideZap',
    },
    {
      key: 'Alta Tecnología',
      label: 'Alta Tecnología',
      icon: 'lucideSparkles',
    },
    {
      key: 'Terapia Manual y Vendajes',
      label: 'Terapia Manual y Vendajes',
      icon: 'lucideHand',
    },
  ];

  constructor() {
    // Cerrar confirmaciones inline y limpiar error EVA al cambiar de camilla o paciente activo
    effect(() => {
      this.station()?.id;
      this.patient()?.id;
      this.confirmingRelease.set(false);
      this.evaError.set(false);
    });
  }

  readonly groupedTherapies = computed(() => {
    const catalog = this.therapyCatalog();
    return this.categories.map((cat) => ({
      ...cat,
      options: catalog.filter((o) => o.category === cat.key),
    }));
  });

  readonly plusTherapiesSelected = computed(() =>
    (this.draft()?.appliedTherapies ?? []).filter((t) => t.hasAdditionalCharge),
  );

  readonly hasRunningTimers = computed(() =>
    this.timerService.hasRunningTimersForPatient(this.patient()?.id ?? null),
  );

  readonly stationItemToString = (id: StationId): string => {
    return this.freeStations().find((s) => s.id === id)?.name ?? id;
  };

  isTherapySelected(optionId: string): boolean {
    const current = this.draft();
    if (!current) return false;
    return current.appliedTherapies.some((t) => t.optionId === optionId);
  }

  formatElapsed(startedAtMs: number | null): string {
    if (!startedAtMs) return '0 min';
    const mins = Math.max(0, Math.floor((this.nowMs() - startedAtMs) / 60000));
    if (mins < 60) return `${mins} min`;
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hours}h ${rem}m`;
  }

  onMoveStation(stationId: StationId | null | undefined): void {
    if (stationId) {
      this.moveStation.emit(stationId);
      // Resetear inmediatamente para que el trigger vuelva al placeholder "Mover camilla"
      this.moveSelectValue.set(null);
    }
  }

  onRequestRelease(): void {
    this.confirmingRelease.set(true);
    this.focusById('station-release-cancel-btn');
  }

  onCancelRelease(): void {
    this.confirmingRelease.set(false);
    this.focusById('station-release-trigger-btn');
  }

  onConfirmRelease(): void {
    this.confirmingRelease.set(false);
    this.releaseStation.emit();
  }

  onSelectPainScale(val: number): void {
    this.evaError.set(false);
    this.painScaleChange.emit(val);
  }

  onRequestFinalize(): void {
    const activePatient = this.patient();
    const activeStation = this.station();
    const activeDraft = this.draft();
    if (!activePatient || !activeStation || !activeDraft) return;

    if (activeDraft.painScale === null) {
      this.evaError.set(true);
      if (typeof document !== 'undefined') {
        const evaSection = document.getElementById('station-eva-section');
        evaSection?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        this.focusById('station-eva-btn-0');
      }
      return;
    }

    this.evaError.set(false);
    this.confirmingRelease.set(false);

    const dialogRef = this.dialogService.open<
      FinishSessionConfirmDialogResult,
      FinishSessionConfirmDialogContext
    >(FinishSessionConfirmDialogComponent, {
      context: {
        stationShortLabel: activeStation.shortLabel,
        patientName: activePatient.fullName,
        painScale: activeDraft.painScale,
        mobilityLevel: activeDraft.mobilityLevel,
        appliedTherapiesCount: activeDraft.appliedTherapies.length,
        plusTherapies: this.plusTherapiesSelected(),
        hasRunningTimers: this.hasRunningTimers(),
      },
      contentClass: 'w-[calc(100vw-1.5rem)] max-w-md p-4 sm:p-6',
    });

    dialogRef.closed$.subscribe((result) => {
      if (result?.confirmed) {
        this.finalize.emit();
      }
    });
  }

  protected onEscapeKey(event: Event): void {
    if (this.confirmingRelease()) {
      event.preventDefault();
      this.onCancelRelease();
    }
  }

  private focusById(id: string): void {
    if (typeof document === 'undefined') return;
    queueMicrotask(() => {
      document.getElementById(id)?.focus();
    });
  }

  onNotesInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.clinicalNotesChange.emit(value);
  }

  getManualQuickChips(optionId: string): readonly string[] {
    return MANUAL_QUICK_CHIPS[optionId] ?? [];
  }

  onSelectQuickChip(optionId: string, value: string): void {
    this.updateTherapyDetail.emit({ optionId, patch: { parameters: value } });
  }

  onZoneInput(optionId: string, event: Event): void {
    const zone = (event.target as HTMLInputElement).value;
    this.updateTherapyDetail.emit({ optionId, patch: { zone } });
  }
}
