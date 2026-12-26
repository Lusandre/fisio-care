import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideActivity,
  lucideChevronLeft,
  lucideChevronRight,
  lucideTrendingDown,
  lucideTrendingUp,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { SessionEvolution } from '../../../../models/clinic.models';
import { PainChartComponent } from '../../pain-chart.component';
import { STATUS_BADGE_CLASSES, evaBadgeClass } from '../../patients.utils';

export interface EvolutionTimelineItem {
  evolution: SessionEvolution;
  therapistName: string;
  sessionNumber: number;
  formattedDate: string;
}

const GENERIC_ZONES = new Set(['por definir', 'zona tratada', 'sin definir', 'n/a', '-']);

@Component({
  selector: 'app-patient-evolution-tab',
  imports: [
    RouterLink,
    NgIcon,
    HlmCardImports,
    HlmBadgeImports,
    HlmButton,
    HlmSkeleton,
    PainChartComponent,
  ],
  providers: [
    provideIcons({
      lucideTrendingDown,
      lucideTrendingUp,
      lucideActivity,
      lucideChevronLeft,
      lucideChevronRight,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patient-evolution-tab.component.html',
})
export class PatientEvolutionTabComponent {
  readonly evolutions = input.required<SessionEvolution[]>();
  readonly timelineItems = input.required<EvolutionTimelineItem[]>();
  readonly canAccessStation = input<boolean>(false);

  protected readonly badgeClasses = STATUS_BADGE_CLASSES;
  protected readonly evaBadgeClass = evaBadgeClass;
  protected readonly pageSize = 5;
  protected readonly currentPage = signal(1);

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.timelineItems().length / this.pageSize)),
  );

  protected readonly safeCurrentPage = computed(() =>
    Math.min(this.currentPage(), this.totalPages()),
  );

  protected readonly paginatedItems = computed(() => {
    const start = (this.safeCurrentPage() - 1) * this.pageSize;
    return this.timelineItems().slice(start, start + this.pageSize);
  });

  protected readonly pageRangeLabel = computed(() => {
    const total = this.timelineItems().length;
    if (total === 0) return '';
    const start = (this.safeCurrentPage() - 1) * this.pageSize + 1;
    const end = Math.min(total, start + this.pageSize - 1);
    return `${start}–${end} de ${total}`;
  });

  constructor() {
    // Reiniciar a la página 1 al cambiar de paciente o lista de evoluciones
    effect(() => {
      const firstId = this.timelineItems()[0]?.evolution.id ?? null;
      const total = this.timelineItems().length;
      void firstId;
      void total;
      this.currentPage.set(1);
    });
  }

  protected prevPage(): void {
    if (this.safeCurrentPage() <= 1) return;
    this.currentPage.set(this.safeCurrentPage() - 1);
    this.scrollToTimelineTop();
  }

  protected nextPage(): void {
    if (this.safeCurrentPage() >= this.totalPages()) return;
    this.currentPage.set(this.safeCurrentPage() + 1);
    this.scrollToTimelineTop();
  }

  private scrollToTimelineTop(): void {
    if (typeof document === 'undefined') return;
    document.getElementById('evolution-timeline-heading')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }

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
}
