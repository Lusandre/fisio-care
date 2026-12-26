import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { SessionEvolution } from '../../models/clinic.models';

interface ChartPoint {
  x: number;
  y: number;
  pain: number;
  date: string;
  shortDate: string;
  showDateLabel: boolean;
  showPainLabel: boolean;
}

@Component({
  selector: 'app-pain-chart',
  imports: [HlmCardImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pain-chart.component.html',
})
export class PainChartComponent {
  readonly evolutions = input.required<SessionEvolution[]>();

  protected readonly points = computed<ChartPoint[]>(() => {
    const list = this.evolutions();
    if (list.length === 0) return [];
    const minX = 44;
    const maxX = 396;
    const step = list.length === 1 ? 0 : (maxX - minX) / (list.length - 1);
    const labelStride = list.length > 14 ? 3 : list.length > 8 ? 2 : 1;

    return list.map((ev, idx) => {
      const isEdge = idx === 0 || idx === list.length - 1;
      const onStride = idx % labelStride === 0;
      const avoidLastCollision =
        idx === list.length - 2 && list.length > 8 && !isEdge;
      return {
        x: list.length === 1 ? (minX + maxX) / 2 : minX + idx * step,
        y: this.yForPain(ev.painScale),
        pain: ev.painScale,
        date: ev.date,
        shortDate: this.formatShortDate(ev.date),
        showDateLabel: isEdge || (onStride && !avoidLastCollision),
        showPainLabel: list.length <= 12 || isEdge || (onStride && !avoidLastCollision),
      };
    });
  });

  protected readonly polylinePoints = computed(() =>
    this.points()
      .map((p) => `${p.x},${p.y}`)
      .join(' '),
  );

  protected readonly chartAriaLabel = computed(() => {
    const pts = this.points();
    if (pts.length === 0) {
      return 'Gráfico de evolución de dolor EVA sin sesiones registradas.';
    }
    const first = pts[0];
    const last = pts[pts.length - 1];
    return `Evolución de dolor EVA en ${pts.length} ${pts.length === 1 ? 'sesión' : 'sesiones'}: inicio ${first.pain}/10 (${first.shortDate}), último ${last.pain}/10 (${last.shortDate}).`;
  });

  protected yForPain(pain: number): number {
    // 1 -> y=120, 10 -> y=22
    const clamped = Math.max(1, Math.min(10, pain));
    return 120 - ((clamped - 1) / 9) * 98;
  }

  private formatShortDate(iso: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
    return match ? `${match[3]}/${match[2]}` : iso.slice(5);
  }
}
