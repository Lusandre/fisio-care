import { ChangeDetectionStrategy, Component, input } from '@angular/core';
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

@Component({
  selector: 'app-patient-evolution-tab',
  imports: [HlmCardImports, HlmBadgeImports, HlmSkeleton, PainChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patient-evolution-tab.component.html',
})
export class PatientEvolutionTabComponent {
  readonly evolutions = input.required<SessionEvolution[]>();
  readonly timelineItems = input.required<EvolutionTimelineItem[]>();

  protected evaBadgeClass(eva: number): string {
    if (eva >= 7) return 'border-rose-200 bg-rose-50 text-rose-800';
    if (eva >= 4) return 'border-amber-200 bg-amber-50 text-amber-800';
    return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  }
}
