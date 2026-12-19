import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { SessionEvolution } from '../../../../models/clinic.models';
import { PainChartComponent } from '../../pain-chart.component';

export interface EvolutionTimelineItem {
  evolution: SessionEvolution;
  therapistName: string;
  sessionNumber: number;
  formattedDate: string;
}

const GENERIC_ZONES = new Set(['por definir', 'zona tratada', 'sin definir', 'n/a', '-']);

@Component({
  selector: 'app-patient-evolution-tab',
  imports: [HlmCardImports, HlmBadgeImports, HlmSkeleton, PainChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patient-evolution-tab.component.html',
})
export class PatientEvolutionTabComponent {
  readonly evolutions = input.required<SessionEvolution[]>();
  readonly timelineItems = input.required<EvolutionTimelineItem[]>();

  protected readonly latestEvolution = computed(() => {
    const items = this.timelineItems();
    return items.length > 0 ? items[0].evolution : null;
  });

  protected readonly evaDelta = computed<number | null>(() => {
    const items = this.timelineItems();
    if (items.length < 2) return null;
    const latest = items[0].evolution.painScale;
    const first = items[items.length - 1].evolution.painScale;
    return latest - first;
  });

  protected isMeaningfulZone(zone?: string): boolean {
    const clean = (zone ?? '').trim().toLowerCase();
    return clean.length > 0 && !GENERIC_ZONES.has(clean);
  }

  protected isGenericClinicalNote(note?: string): boolean {
    const clean = (note ?? '').trim().toLowerCase();
    return clean === 'sesión completada en sala.' || clean === 'sesion completada en sala.';
  }

  protected evaBadgeClass(eva: number): string {
    if (eva >= 7) return 'border-rose-200 bg-rose-50 text-rose-800';
    if (eva >= 4) return 'border-amber-200 bg-amber-50 text-amber-800';
    return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  }
}
