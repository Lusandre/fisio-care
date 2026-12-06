import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SessionEvolution } from '../../models/clinic.models';

interface ChartPoint {
  x: number;
  y: number;
  pain: number;
  date: string;
}

@Component({
  selector: 'app-pain-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pain-chart.component.html',
})
export class PainChartComponent {
  readonly evolutions = input.required<SessionEvolution[]>();

  protected readonly points = computed<ChartPoint[]>(() => {
    const list = this.evolutions();
    if (list.length === 0) return [];
    const minX = 48;
    const maxX = 388;
    const step = list.length === 1 ? 0 : (maxX - minX) / (list.length - 1);

    return list.map((ev, idx) => ({
      x: list.length === 1 ? (minX + maxX) / 2 : minX + idx * step,
      y: this.yForPain(ev.painScale),
      pain: ev.painScale,
      date: ev.date,
    }));
  });

  protected readonly polylinePoints = computed(() =>
    this.points()
      .map((p) => `${p.x},${p.y}`)
      .join(' '),
  );

  protected yForPain(pain: number): number {
    // 1 -> y=120, 10 -> y=18
    const clamped = Math.max(1, Math.min(10, pain));
    return 120 - ((clamped - 1) / 9) * 102;
  }
}
