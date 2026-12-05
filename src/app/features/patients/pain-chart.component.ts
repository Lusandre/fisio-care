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
  template: `
    <div class="rounded-xl border border-slate-200 bg-white p-4">
      <div class="mb-3 flex items-center justify-between">
        <div>
          <h4 class="text-sm font-semibold text-slate-900">Evolución de Dolor (EVA 1–10)</h4>
          <p class="text-xs text-slate-500">Tendencia por sesión registrada</p>
        </div>
        @if (points().length > 0) {
          <span class="rounded-md bg-teal-50 px-2.5 py-1 text-xs font-semibold text-[#0F766E]">
            Último: {{ points()[points().length - 1].pain }}/10
          </span>
        }
      </div>

      @if (points().length === 0) {
        <p class="py-6 text-center text-xs text-slate-400">
          Sin sesiones registradas para graficar.
        </p>
      } @else {
        <svg
          viewBox="0 0 420 150"
          class="h-40 w-full overflow-visible"
          role="img"
          aria-label="Gráfico de evolución de escala de dolor EVA"
        >
          <!-- Grid lines -->
          @for (level of [2, 5, 8, 10]; track level) {
            @let gy = yForPain(level);
            <line
              x1="32"
              [attr.y1]="gy"
              x2="404"
              [attr.y2]="gy"
              stroke="#E2E8F0"
              stroke-dasharray="3 3"
            />
            <text
              x="24"
              [attr.y]="gy + 4"
              text-anchor="end"
              class="fill-slate-400 text-[10px]"
            >
              {{ level }}
            </text>
          }

          <!-- Line -->
          @if (polylinePoints()) {
            <polyline
              fill="none"
              stroke="#0F766E"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              [attr.points]="polylinePoints()"
            />
          }

          <!-- Data points -->
          @for (pt of points(); track $index) {
            <circle
              [attr.cx]="pt.x"
              [attr.cy]="pt.y"
              r="5"
              [attr.fill]="pt.pain >= 7 ? '#E11D48' : pt.pain >= 4 ? '#D97706' : '#0F766E'"
              stroke="#FFFFFF"
              stroke-width="2"
            />
            <text
              [attr.x]="pt.x"
              [attr.y]="pt.y - 10"
              text-anchor="middle"
              class="fill-slate-700 text-[10px] font-semibold"
            >
              {{ pt.pain }}
            </text>
            <text
              [attr.x]="pt.x"
              y="142"
              text-anchor="middle"
              class="fill-slate-400 text-[9px]"
            >
              {{ pt.date.slice(5) }}
            </text>
          }
        </svg>
      }
    </div>
  `,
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
