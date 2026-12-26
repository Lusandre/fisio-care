import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { BodyView } from './initial-evaluation.models';

export interface SvgBodyRegion {
  id: string;
  label: string;
  group: 'Cabeza/Tronco' | 'Miembro Superior' | 'Miembro Inferior';
  d: string;
}

const ANTERIOR_REGIONS: SvgBodyRegion[] = [
  // Cabeza y Cuello
  {
    id: 'Cabeza (Anterior)',
    label: 'Cabeza / Rostro',
    group: 'Cabeza/Tronco',
    d: 'M130 12 C116 12 108 23 109 38 C110 51 119 59 130 59 C141 59 150 51 151 38 C152 23 144 12 130 12 Z',
  },
  {
    id: 'Cuello (Anterior)',
    label: 'Cuello Anterior',
    group: 'Cabeza/Tronco',
    d: 'M118 59 Q130 63 142 59 L145 76 Q130 80 115 76 Z',
  },

  // Tronco
  {
    id: 'Pectoral / Tórax Der.',
    label: 'Tórax Der.',
    group: 'Cabeza/Tronco',
    d: 'M96 80 Q113 77 130 79 L130 132 Q112 134 95 128 Z',
  },
  {
    id: 'Pectoral / Tórax Izq.',
    label: 'Tórax Izq.',
    group: 'Cabeza/Tronco',
    d: 'M130 79 Q147 77 164 80 L165 128 Q148 134 130 132 Z',
  },
  {
    id: 'Abdomen Superior',
    label: 'Abdomen Sup.',
    group: 'Cabeza/Tronco',
    d: 'M96 130 Q130 135 164 130 L161 162 Q130 165 99 162 Z',
  },
  {
    id: 'Abdomen Inferior / Pelvis',
    label: 'Abdomen Inf. / Pelvis',
    group: 'Cabeza/Tronco',
    d: 'M99 163 Q130 166 161 163 L156 196 L130 206 L104 196 Z',
  },

  // Miembro Superior Derecho (Izquierda en pantalla)
  {
    id: 'Hombro Der.',
    label: 'Hombro Der.',
    group: 'Miembro Superior',
    d: 'M95 80 C80 81 71 91 69 106 L89 112 L95 96 Z',
  },
  {
    id: 'Brazo Der.',
    label: 'Brazo Der.',
    group: 'Miembro Superior',
    d: 'M69 108 L89 113 L84 152 L64 148 Z',
  },
  {
    id: 'Codo Der.',
    label: 'Codo Der.',
    group: 'Miembro Superior',
    d: 'M64 149 L84 153 L81 171 L60 167 Z',
  },
  {
    id: 'Antebrazo Der.',
    label: 'Antebrazo Der.',
    group: 'Miembro Superior',
    d: 'M60 168 L81 172 L73 212 L55 208 Z',
  },
  {
    id: 'Muñeca / Mano Der.',
    label: 'Muñeca / Mano Der.',
    group: 'Miembro Superior',
    d: 'M55 209 L73 213 L71 242 C67 248 56 247 51 239 L51 222 Z',
  },

  // Miembro Superior Izquierdo (Derecha en pantalla)
  {
    id: 'Hombro Izq.',
    label: 'Hombro Izq.',
    group: 'Miembro Superior',
    d: 'M165 80 C180 81 189 91 191 106 L171 112 L165 96 Z',
  },
  {
    id: 'Brazo Izq.',
    label: 'Brazo Izq.',
    group: 'Miembro Superior',
    d: 'M191 108 L171 113 L176 152 L196 148 Z',
  },
  {
    id: 'Codo Izq.',
    label: 'Codo Izq.',
    group: 'Miembro Superior',
    d: 'M196 149 L176 153 L179 171 L200 167 Z',
  },
  {
    id: 'Antebrazo Izq.',
    label: 'Antebrazo Izq.',
    group: 'Miembro Superior',
    d: 'M200 168 L179 172 L187 212 L205 208 Z',
  },
  {
    id: 'Muñeca / Mano Izq.',
    label: 'Muñeca / Mano Izq.',
    group: 'Miembro Superior',
    d: 'M205 209 L187 213 L189 242 C193 248 204 247 209 239 L209 222 Z',
  },

  // Miembro Inferior Derecho
  {
    id: 'Cadera / Ingle Der.',
    label: 'Cadera / Ingle Der.',
    group: 'Miembro Inferior',
    d: 'M103 197 L129 207 L127 228 L97 224 C97 212 99 203 103 197 Z',
  },
  {
    id: 'Muslo Der.',
    label: 'Muslo (Cuádriceps) Der.',
    group: 'Miembro Inferior',
    d: 'M97 225 L127 229 L123 292 L99 292 C95 268 95 245 97 225 Z',
  },
  {
    id: 'Rodilla Der.',
    label: 'Rodilla Der.',
    group: 'Miembro Inferior',
    d: 'M99 293 L123 293 L122 318 L100 318 Z',
  },
  {
    id: 'Pierna Der.',
    label: 'Pierna (Tibia) Der.',
    group: 'Miembro Inferior',
    d: 'M100 319 L122 319 L118 394 L102 394 C98 368 98 342 100 319 Z',
  },
  {
    id: 'Tobillo / Pie Der.',
    label: 'Tobillo / Pie Der.',
    group: 'Miembro Inferior',
    d: 'M102 395 L118 395 L121 416 C121 423 112 426 101 426 C92 426 89 421 93 414 Z',
  },

  // Miembro Inferior Izquierdo
  {
    id: 'Cadera / Ingle Izq.',
    label: 'Cadera / Ingle Izq.',
    group: 'Miembro Inferior',
    d: 'M157 197 L131 207 L133 228 L163 224 C163 212 161 203 157 197 Z',
  },
  {
    id: 'Muslo Izq.',
    label: 'Muslo (Cuádriceps) Izq.',
    group: 'Miembro Inferior',
    d: 'M163 225 L133 229 L137 292 L161 292 C165 268 165 245 163 225 Z',
  },
  {
    id: 'Rodilla Izq.',
    label: 'Rodilla Izq.',
    group: 'Miembro Inferior',
    d: 'M161 293 L137 293 L138 318 L160 318 Z',
  },
  {
    id: 'Pierna Izq.',
    label: 'Pierna (Tibia) Izq.',
    group: 'Miembro Inferior',
    d: 'M160 319 L138 319 L142 394 L158 394 C162 368 162 342 160 319 Z',
  },
  {
    id: 'Tobillo / Pie Izq.',
    label: 'Tobillo / Pie Izq.',
    group: 'Miembro Inferior',
    d: 'M158 395 L142 395 L139 416 C139 423 148 426 159 426 C168 426 171 421 167 414 Z',
  },
];

const POSTERIOR_REGIONS: SvgBodyRegion[] = [
  // Cabeza y Cervical
  {
    id: 'Cabeza (Posterior)',
    label: 'Cráneo / Occipital',
    group: 'Cabeza/Tronco',
    d: 'M130 12 C116 12 108 23 109 38 C110 51 119 59 130 59 C141 59 150 51 151 38 C152 23 144 12 130 12 Z',
  },
  {
    id: 'Columna Cervical',
    label: 'Columna Cervical',
    group: 'Cabeza/Tronco',
    d: 'M118 59 Q130 63 142 59 L145 76 Q130 80 115 76 Z',
  },

  // Espalda (Escápulas y Columna)
  {
    id: 'Escápula / Dorsal Izq.',
    label: 'Zona Escapular Izq.',
    group: 'Cabeza/Tronco',
    d: 'M96 80 Q113 77 124 79 L124 134 Q108 135 95 128 Z',
  },
  {
    id: 'Escápula / Dorsal Der.',
    label: 'Zona Escapular Der.',
    group: 'Cabeza/Tronco',
    d: 'M136 79 Q147 77 164 80 L165 128 Q152 135 136 134 Z',
  },
  {
    id: 'Columna Dorsal',
    label: 'Columna Dorsal',
    group: 'Cabeza/Tronco',
    d: 'M125 79 H135 V134 H125 Z',
  },
  {
    id: 'Columna Lumbar',
    label: 'Columna Lumbar',
    group: 'Cabeza/Tronco',
    d: 'M98 135 Q130 139 162 135 L159 172 Q130 175 101 172 Z',
  },
  {
    id: 'Sacro / Coxis',
    label: 'Zona Sacra',
    group: 'Cabeza/Tronco',
    d: 'M118 173 H142 L136 198 H124 Z',
  },

  // Miembro Superior Izquierdo (Izquierda en vista posterior)
  {
    id: 'Hombro Post. Izq.',
    label: 'Hombro Post. Izq.',
    group: 'Miembro Superior',
    d: 'M95 80 C80 81 71 91 69 106 L89 112 L95 96 Z',
  },
  {
    id: 'Brazo Post. Izq.',
    label: 'Brazo (Tríceps) Izq.',
    group: 'Miembro Superior',
    d: 'M69 108 L89 113 L84 152 L64 148 Z',
  },
  {
    id: 'Codo Post. Izq.',
    label: 'Codo Post. Izq.',
    group: 'Miembro Superior',
    d: 'M64 149 L84 153 L81 171 L60 167 Z',
  },
  {
    id: 'Antebrazo Post. Izq.',
    label: 'Antebrazo Post. Izq.',
    group: 'Miembro Superior',
    d: 'M60 168 L81 172 L73 212 L55 208 Z',
  },
  {
    id: 'Muñeca / Mano Post. Izq.',
    label: 'Mano Post. Izq.',
    group: 'Miembro Superior',
    d: 'M55 209 L73 213 L71 242 C67 248 56 247 51 239 L51 222 Z',
  },

  // Miembro Superior Derecho (Derecha en vista posterior)
  {
    id: 'Hombro Post. Der.',
    label: 'Hombro Post. Der.',
    group: 'Miembro Superior',
    d: 'M165 80 C180 81 189 91 191 106 L171 112 L165 96 Z',
  },
  {
    id: 'Brazo Post. Der.',
    label: 'Brazo (Tríceps) Der.',
    group: 'Miembro Superior',
    d: 'M191 108 L171 113 L176 152 L196 148 Z',
  },
  {
    id: 'Codo Post. Der.',
    label: 'Codo Post. Der.',
    group: 'Miembro Superior',
    d: 'M196 149 L176 153 L179 171 L200 167 Z',
  },
  {
    id: 'Antebrazo Post. Der.',
    label: 'Antebrazo Post. Der.',
    group: 'Miembro Superior',
    d: 'M200 168 L179 172 L187 212 L205 208 Z',
  },
  {
    id: 'Muñeca / Mano Post. Der.',
    label: 'Mano Post. Der.',
    group: 'Miembro Superior',
    d: 'M205 209 L187 213 L189 242 C193 248 204 247 209 239 L209 222 Z',
  },

  // Miembro Inferior Izquierdo
  {
    id: 'Glúteo Izq.',
    label: 'Glúteo Izq.',
    group: 'Miembro Inferior',
    d: 'M101 173 L117 173 L123 199 L128 218 L97 216 C96 198 98 184 101 173 Z',
  },
  {
    id: 'Muslo Post. Izq.',
    label: 'Isquiotibiales Izq.',
    group: 'Miembro Inferior',
    d: 'M97 217 L128 219 L123 292 L99 292 C95 268 95 242 97 217 Z',
  },
  {
    id: 'Hueco Poplíteo Izq.',
    label: 'Hueco Poplíteo Izq.',
    group: 'Miembro Inferior',
    d: 'M99 293 L123 293 L122 318 L100 318 Z',
  },
  {
    id: 'Gemelo Izq.',
    label: 'Gemelo / Pantorrilla Izq.',
    group: 'Miembro Inferior',
    d: 'M100 319 L122 319 L118 394 L102 394 C97 368 97 342 100 319 Z',
  },
  {
    id: 'Talón / Tendón Aquiles Izq.',
    label: 'Aquiles / Talón Izq.',
    group: 'Miembro Inferior',
    d: 'M102 395 L118 395 L120 422 C115 426 105 426 100 422 Z',
  },

  // Miembro Inferior Derecho
  {
    id: 'Glúteo Der.',
    label: 'Glúteo Der.',
    group: 'Miembro Inferior',
    d: 'M159 173 L143 173 L137 199 L132 218 L163 216 C164 198 162 184 159 173 Z',
  },
  {
    id: 'Muslo Post. Der.',
    label: 'Isquiotibiales Der.',
    group: 'Miembro Inferior',
    d: 'M163 217 L132 219 L137 292 L161 292 C165 268 165 242 163 217 Z',
  },
  {
    id: 'Hueco Poplíteo Der.',
    label: 'Hueco Poplíteo Der.',
    group: 'Miembro Inferior',
    d: 'M161 293 L137 293 L138 318 L160 318 Z',
  },
  {
    id: 'Gemelo Der.',
    label: 'Gemelo / Pantorrilla Der.',
    group: 'Miembro Inferior',
    d: 'M160 319 L138 319 L142 394 L158 394 C163 368 163 342 160 319 Z',
  },
  {
    id: 'Talón / Tendón Aquiles Der.',
    label: 'Aquiles / Talón Der.',
    group: 'Miembro Inferior',
    d: 'M158 395 L142 395 L140 422 C145 426 155 426 160 422 Z',
  },
];

@Component({
  selector: 'app-body-map-svg',
  imports: [NgIcon],
  providers: [provideIcons({ lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './body-map-svg.component.html',
})
export class BodyMapSvgComponent {
  readonly selectedZones = input.required<string[]>();
  readonly toggleZone = output<string>();

  protected readonly view = signal<BodyView>('anterior');

  protected readonly currentRegions = computed<SvgBodyRegion[]>(() =>
    this.view() === 'anterior' ? ANTERIOR_REGIONS : POSTERIOR_REGIONS,
  );

  protected isSelected(zoneId: string): boolean {
    return this.selectedZones().includes(zoneId);
  }
}
