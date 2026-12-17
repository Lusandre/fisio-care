import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideActivity,
  lucideBedDouble,
  lucideBellRing,
  lucideCheckCircle2,
  lucideClock,
  lucideHand,
  lucideSparkles,
  lucideX,
  lucideZap,
} from '@ng-icons/lucide';
import { BrnSelectImports } from '@spartan-ng/brain/select';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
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
      lucideX,
    }),
  ],
  templateUrl: './station-attention-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StationAttentionPanelComponent {
  protected readonly timerService = inject(TherapyTimerService);

  readonly patient = input<WaitingRoomPatient | null>(null);
  readonly station = input<Station | null>(null);
  readonly draft = input<StationSessionDraft | null>(null);
  readonly freeStations = input.required<Station[]>();
  readonly therapyCatalog = input.required<TherapyOption[]>();
  readonly hasAdditionalTechSelected = input<boolean>(false);
  readonly saving = input<boolean>(false);

  readonly moveStation = output<StationId>();
  readonly painScaleChange = output<number>();
  readonly mobilityLevelChange = output<MobilityLevel>();
  readonly clinicalNotesChange = output<string>();
  readonly toggleTherapy = output<TherapyOption>();
  readonly updateTherapyDetail = output<{
    optionId: string;
    patch: Partial<Pick<AppliedTherapy, 'zone' | 'parameters'>>;
  }>();
  readonly finalize = output<void>();

  readonly painValues = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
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

  readonly groupedTherapies = computed(() => {
    const catalog = this.therapyCatalog();
    return this.categories.map((cat) => ({
      ...cat,
      options: catalog.filter((o) => o.category === cat.key),
    }));
  });

  readonly stationItemToString = (id: StationId): string => {
    return this.freeStations().find((s) => s.id === id)?.name ?? id;
  };

  isTherapySelected(optionId: string): boolean {
    const current = this.draft();
    if (!current) return false;
    return current.appliedTherapies.some((t) => t.optionId === optionId);
  }

  getAppliedTherapy(optionId: string): AppliedTherapy | undefined {
    return this.draft()?.appliedTherapies.find((t) => t.optionId === optionId);
  }

  formatElapsed(startedAtMs: number | null): string {
    if (!startedAtMs) return '0 min';
    const mins = Math.max(0, Math.floor((Date.now() - startedAtMs) / 60000));
    if (mins < 60) return `${mins} min`;
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hours}h ${rem}m`;
  }

  onMoveStation(stationId: StationId | null | undefined): void {
    if (stationId) {
      this.moveStation.emit(stationId);
    }
  }

  onNotesInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.clinicalNotesChange.emit(value);
  }

  onZoneInput(optionId: string, event: Event): void {
    const zone = (event.target as HTMLInputElement).value;
    this.updateTherapyDetail.emit({ optionId, patch: { zone } });
  }

  onParametersInput(optionId: string, event: Event): void {
    const parameters = (event.target as HTMLInputElement).value;
    this.updateTherapyDetail.emit({ optionId, patch: { parameters } });
  }
}
