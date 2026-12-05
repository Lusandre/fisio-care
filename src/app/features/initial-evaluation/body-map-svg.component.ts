import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
} from '@angular/core';
import { BodyView } from './initial-evaluation.models';

interface SvgBodyRegion {
  id: string;
  label: string;
  d: string;
}

const ANTERIOR_REGIONS: SvgBodyRegion[] = [
  { id: 'Cabeza / Cuello (Anterior)', label: 'Cabeza / Cuello', d: 'M120 14 a22 24 0 1 1 -0.1 0 z M109 60 h22 v16 h-22 z' },
  { id: 'Tórax', label: 'Tórax', d: 'M86 78 h68 l-4 52 h-60 z' },
  { id: 'Abdomen', label: 'Abdomen', d: 'M90 132 h60 l-4 46 h-52 z' },
  { id: 'Hombro Der.', label: 'Hombro Der.', d: 'M62 82 a16 14 0 0 1 22 -4 v26 h-22 z' },
  { id: 'Hombro Izq.', label: 'Hombro Izq.', d: 'M156 78 a16 14 0 0 1 22 4 v22 h-22 z' },
  { id: 'Brazo / Codo Der.', label: 'Brazo / Codo Der.', d: 'M58 106 h22 l-6 46 h-20 z' },
  { id: 'Brazo / Codo Izq.', label: 'Brazo / Codo Izq.', d: 'M160 106 h22 l4 46 h-20 z' },
  { id: 'Antebrazo / Muñeca Der.', label: 'Antebrazo / Muñeca Der.', d: 'M52 154 h20 l-8 50 h-18 z' },
  { id: 'Antebrazo / Muñeca Izq.', label: 'Antebrazo / Muñeca Izq.', d: 'M168 154 h20 l6 50 h-18 z' },
  { id: 'Cadera Der.', label: 'Cadera Der.', d: 'M88 180 h31 v28 h-33 z' },
  { id: 'Cadera Izq.', label: 'Cadera Izq.', d: 'M121 180 h31 l2 28 h-33 z' },
  { id: 'Muslo Der.', label: 'Muslo Der.', d: 'M86 210 h31 l-3 66 h-26 z' },
  { id: 'Muslo Izq.', label: 'Muslo Izq.', d: 'M123 210 h31 l-2 66 h-26 z' },
  { id: 'Rodilla Der.', label: 'Rodilla Der.', d: 'M88 278 h26 v24 h-26 z' },
  { id: 'Rodilla Izq.', label: 'Rodilla Izq.', d: 'M126 278 h26 v24 h-26 z' },
  { id: 'Pierna / Tobillo / Pie Der.', label: 'Pierna / Tobillo / Pie Der.', d: 'M89 304 h24 l-3 74 h-22 z M84 380 h30 v14 h-34 z' },
  { id: 'Pierna / Tobillo / Pie Izq.', label: 'Pierna / Tobillo / Pie Izq.', d: 'M127 304 h24 l2 74 h-22 z M126 380 h30 l4 14 h-34 z' },
];

const POSTERIOR_REGIONS: SvgBodyRegion[] = [
  { id: 'Cabeza / Cuello (Posterior)', label: 'Cabeza / Cuello Post.', d: 'M120 14 a22 24 0 1 1 -0.1 0 z M109 60 h22 v16 h-22 z' },
  { id: 'Columna Dorsal', label: 'Columna Dorsal', d: 'M86 78 h68 l-4 52 h-60 z' },
  { id: 'Columna Lumbar', label: 'Columna Lumbar', d: 'M90 132 h60 l-4 46 h-52 z' },
  { id: 'Hombro Post. Der.', label: 'Hombro Post. Der.', d: 'M156 78 a16 14 0 0 1 22 4 v22 h-22 z' },
  { id: 'Hombro Post. Izq.', label: 'Hombro Post. Izq.', d: 'M62 82 a16 14 0 0 1 22 -4 v26 h-22 z' },
  { id: 'Brazo / Codo Post. Der.', label: 'Brazo / Codo Post. Der.', d: 'M160 106 h22 l4 46 h-20 z' },
  { id: 'Brazo / Codo Post. Izq.', label: 'Brazo / Codo Post. Izq.', d: 'M58 106 h22 l-6 46 h-20 z' },
  { id: 'Antebrazo / Mano Post. Der.', label: 'Antebrazo / Mano Post. Der.', d: 'M168 154 h20 l6 50 h-18 z' },
  { id: 'Antebrazo / Mano Post. Izq.', label: 'Antebrazo / Mano Post. Izq.', d: 'M52 154 h20 l-8 50 h-18 z' },
  { id: 'Glúteo / Cadera Der.', label: 'Glúteo / Cadera Der.', d: 'M121 180 h31 l2 28 h-33 z' },
  { id: 'Glúteo / Cadera Izq.', label: 'Glúteo / Cadera Izq.', d: 'M88 180 h31 v28 h-33 z' },
  { id: 'Muslo Post. Der.', label: 'Muslo Post. Der.', d: 'M123 210 h31 l-2 66 h-26 z' },
  { id: 'Muslo Post. Izq.', label: 'Muslo Post. Izq.', d: 'M86 210 h31 l-3 66 h-26 z' },
  { id: 'Rodilla Post. Der.', label: 'Hueco Poplíteo Der.', d: 'M126 278 h26 v24 h-26 z' },
  { id: 'Rodilla Post. Izq.', label: 'Hueco Poplíteo Izq.', d: 'M88 278 h26 v24 h-26 z' },
  { id: 'Gemelo / Tobillo / Pie Der.', label: 'Gemelo / Tobillo / Pie Der.', d: 'M127 304 h24 l2 74 h-22 z M126 380 h30 l4 14 h-34 z' },
  { id: 'Gemelo / Tobillo / Pie Izq.', label: 'Gemelo / Tobillo / Pie Izq.', d: 'M89 304 h24 l-3 74 h-22 z M84 380 h30 v14 h-34 z' },
];

@Component({
  selector: 'app-body-map-svg',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
      <!-- Toggle Vista -->
      <div class="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Vista del mapa corporal">
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="view() === 'anterior'"
          (click)="view.set('anterior')"
          [class]="
            view() === 'anterior'
              ? 'bg-[#0F766E] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          "
          class="min-h-11 rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
        >
          Vista Anterior
        </button>
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="view() === 'posterior'"
          (click)="view.set('posterior')"
          [class]="
            view() === 'posterior'
              ? 'bg-[#0F766E] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          "
          class="min-h-11 rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
        >
          Vista Posterior
        </button>
      </div>

      <p class="text-center text-[11px] font-medium text-slate-500">
        Toca directamente las zonas del cuerpo afectadas ({{ view() === 'anterior' ? 'Frontal' : 'Espalda' }})
      </p>

      <!-- SVG Silueta -->
      <div class="flex justify-center">
        <svg
          viewBox="0 0 240 410"
          class="h-80 w-auto max-w-full select-none"
          role="img"
          [attr.aria-label]="'Mapa corporal ' + view()"
        >
          <!-- Eje anatómico sutil en posterior -->
          @if (view() === 'posterior') {
            <line
              x1="120"
              y1="78"
              x2="120"
              y2="178"
              stroke="#CBD5E1"
              stroke-width="1.5"
              stroke-dasharray="3 3"
            />
          }

          @for (region of currentRegions(); track region.id) {
            @let active = isSelected(region.id);
            <path
              [attr.d]="region.d"
              [attr.fill]="active ? '#0F766E' : '#F1F5F9'"
              [attr.stroke]="active ? '#064E3B' : '#94A3B8'"
              stroke-width="1.5"
              stroke-linejoin="round"
              tabindex="0"
              role="button"
              [attr.aria-pressed]="active"
              [attr.aria-label]="region.label"
              (click)="toggleZone.emit(region.id)"
              (keydown.enter)="toggleZone.emit(region.id)"
              (keydown.space)="$event.preventDefault(); toggleZone.emit(region.id)"
              class="cursor-pointer transition-colors duration-150 hover:fill-teal-200 focus:outline-none"
            >
              <title>{{ region.label }}</title>
            </path>
          }

          <!-- Etiquetas Izq / Der anatómicas -->
          <text x="16" y="28" class="fill-slate-400 text-[10px] font-semibold">
            {{ view() === 'anterior' ? 'DER.' : 'IZQ.' }}
          </text>
          <text x="200" y="28" class="fill-slate-400 text-[10px] font-semibold">
            {{ view() === 'anterior' ? 'IZQ.' : 'DER.' }}
          </text>
        </svg>
      </div>

      <!-- Lista Interactiva de Zonas Afectadas -->
      <div class="border-t border-slate-200 pt-3">
        <div class="mb-2 flex items-center justify-between">
          <span class="text-xs font-bold uppercase tracking-wide text-slate-600">
            Zonas Afectadas ({{ selectedZones().length }})
          </span>
        </div>

        @if (selectedZones().length === 0) {
          <p class="rounded-xl border border-dashed border-slate-200 py-3 text-center text-xs text-slate-400">
            Ninguna zona seleccionada aún.
          </p>
        } @else {
          <div class="flex flex-wrap gap-1.5">
            @for (zone of selectedZones(); track zone) {
              <button
                type="button"
                (click)="toggleZone.emit(zone)"
                class="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700"
              >
                <span>{{ zone }}</span>
                <span aria-hidden="true">✕</span>
              </button>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class BodyMapSvgComponent {
  readonly selectedZones = input.required<string[]>();
  readonly toggleZone = output<string>();

  protected readonly view = signal<BodyView>('anterior');

  protected currentRegions(): SvgBodyRegion[] {
    return this.view() === 'anterior' ? ANTERIOR_REGIONS : POSTERIOR_REGIONS;
  }

  protected isSelected(zoneId: string): boolean {
    return this.selectedZones().includes(zoneId);
  }
}
