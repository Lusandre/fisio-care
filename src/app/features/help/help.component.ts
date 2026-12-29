import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowRight,
  lucideBookOpen,
  lucideHelpCircle,
  lucideImage,
  lucideSearch,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';

type HelpRoleFilter = 'all' | 'recepcion' | 'fisioterapeuta' | 'general';

interface HelpGuideSection {
  id: string;
  title: string;
  roleFilter: Exclude<HelpRoleFilter, 'all'>;
  roleLabel: string;
  route: string;
  routeLabel: string;
  summary: string;
  steps: string[];
  tips: string[];
  imageSrc: string;
  imageAlt: string;
}

const HELP_SECTIONS: readonly HelpGuideSection[] = [
  {
    id: 'agenda',
    title: '1. Agenda del Día y Mi Agenda',
    roleFilter: 'recepcion',
    roleLabel: 'Recepción / Fisios',
    route: '/agenda',
    routeLabel: 'Ir a Agenda',
    summary:
      'Programa citas, filtra por fisioterapeuta, reprograma arrastrando bloques y confirma la llegada del paciente.',
    steps: [
      'Haz clic en un horario vacío o en "+ Nueva Cita", selecciona primero al fisioterapeuta y luego al paciente.',
      'Si el paciente es nuevo, puedes registrarlo rápido con cédula V/E o como menor sin cédula.',
      'Al llegar el paciente a la clínica, cambia el estado de la cita a "Confirmada" para enviarlo a Estación en Sala.',
      'Fisioterapeutas y pasantes ven "Mi Agenda" en modo solo lectura con sus propias citas.',
    ],
    tips: [
      'En la vista semanal/diaria puedes arrastrar una cita para reprogramarla rápidamente.',
    ],
    imageSrc: '/manual-assets/01-agenda-desktop.png',
    imageAlt: 'Captura de la Agenda del Día en FisioCare',
  },
  {
    id: 'estacion',
    title: '2. Estación en Sala (6 Camillas)',
    roleFilter: 'fisioterapeuta',
    roleLabel: 'Fisioterapeuta / Pasante',
    route: '/estacion',
    routeLabel: 'Ir a Estación',
    summary:
      'Asigna pacientes confirmados a las camillas C1–C6, marca equipos/técnicas aplicadas y finaliza la sesión.',
    steps: [
      'En "En Espera Hoy", selecciona una camilla libre (C1–C6) y presiona "Pasar a C#".',
      'Marca los agentes físicos, equipos de Alta Tecnología (+Plus) y terapia manual aplicados.',
      'Registra el nivel de dolor EVA (1–10), movilidad y notas clínicas.',
      'Presiona "Finalizar Sesión": la cita pasa a Completada, se libera la camilla y queda lista para cobro en Caja.',
    ],
    tips: [
      'La vista móvil usa pestañas ("En Espera" y "Atención") para trabajar cómodo con una mano.',
    ],
    imageSrc: '/manual-assets/02-estacion-desktop.png',
    imageAlt: 'Captura de la Estación en Sala con 6 camillas',
  },
  {
    id: 'pacientes',
    title: '3. Pacientes, Altas, Episodios e Historias',
    roleFilter: 'general',
    roleLabel: 'Todo el equipo',
    route: '/pacientes',
    routeLabel: 'Ir a Pacientes',
    summary:
      'Gestiona el ciclo de vida del paciente (Activos, Inactivos +30d, De alta), episodios de atención, saldos e Historias Iniciales.',
    steps: [
      'Usa los filtros rápidos (Activos, Saldo pend., Inactivos +30d, De alta) o busca por nombre/cédula para evitar duplicados.',
      'Al terminar un tratamiento, presiona "Dar de alta" (puedes cancelar citas futuras, liquidar sesiones a favor o emitir el Resumen de Alta en PDF/WhatsApp).',
      'Si un alta fue por error, usa "Revertir alta"; si regresa por una nueva lesión, usa "Nuevo ingreso" (o agéndale una cita) para abrir un episodio separado.',
      'En "Historias Médicas" crea o edita la evaluación inicial y usa "Crear presupuesto" para cotizar directo.',
    ],
    tips: [
      'Los tratamientos con costo adicional se destacan con el badge +Plus en el desglose, y en Evolución puedes filtrar la gráfica EVA por episodio.',
    ],
    imageSrc: '/manual-assets/03-pacientes-desktop.png',
    imageAlt: 'Captura de Pacientes y Auditoría Rápida de Tratamiento',
  },
  {
    id: 'presupuestos',
    title: '4. Presupuestos Clínicos',
    roleFilter: 'general',
    roleLabel: 'Recepción / Fisios',
    route: '/presupuestos',
    routeLabel: 'Ir a Presupuestos',
    summary:
      'Genera presupuestos vinculados a la Historia Inicial, listos para copiar por WhatsApp o imprimir en PDF.',
    steps: [
      'Haz clic en "+ Crear presupuesto" y selecciona el paciente y su Historia Inicial vinculada.',
      'Agrega los pasos del plan (sesiones de fisioterapia, Onda de Choque, Tecarterapia, etc.).',
      'Guarda el presupuesto para llevar historial o usa "Copiar texto" / "Imprimir / PDF".',
    ],
    tips: [
      'El sistema convierte automáticamente las cantidades a texto y calcula el total en USD y referencia Bs.',
    ],
    imageSrc: '/manual-assets/04-presupuestos-desktop.png',
    imageAlt: 'Captura del módulo de Presupuestos',
  },
  {
    id: 'caja',
    title: '5. Caja Multimoneda y Pagos Mixtos',
    roleFilter: 'recepcion',
    roleLabel: 'Recepción / Admin',
    route: '/caja',
    routeLabel: 'Ir a Caja',
    summary:
      'Registra pagos de sesiones, adelantos, tratamientos +Plus y abonos a presupuestos en USD y Bolívares.',
    steps: [
      'Si el paciente acaba de finalizar sesión hoy, selecciónalo en "Sesiones finalizadas hoy por cobrar" para autocompletar.',
      'Elige el fisioterapeuta que atiende y ajusta la cantidad de sesiones o tratamientos adicionales.',
      'Para pagos divididos (ej. Efectivo USD + Pago Móvil), presiona "+ Pago mixto" hasta cuadrar el total.',
      'Cada movimiento congela el monto en USD, la tasa BCV y el equivalente en Bs al momento del cobro.',
    ],
    tips: [
      'En "Presupuesto (Total/Abono)" puedes cobrar un abono parcial y ver el saldo pendiente en tiempo real.',
    ],
    imageSrc: '/manual-assets/05-caja-desktop.png',
    imageAlt: 'Captura de Caja Multimoneda',
  },
];

@Component({
  selector: 'app-help',
  imports: [
    NgOptimizedImage,
    RouterLink,
    NgIcon,
    HlmCardImports,
    HlmButtonImports,
    HlmBadgeImports,
    HlmInput,
  ],
  providers: [
    provideIcons({
      lucideHelpCircle,
      lucideSearch,
      lucideArrowRight,
      lucideBookOpen,
      lucideImage,
    }),
  ],
  templateUrl: './help.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpComponent {
  readonly searchQuery = signal('');
  readonly roleFilter = signal<HelpRoleFilter>('all');
  readonly missingImages = signal<Record<string, boolean>>({});

  readonly filteredSections = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const role = this.roleFilter();

    return HELP_SECTIONS.filter((sec) => {
      if (role !== 'all' && sec.roleFilter !== role) return false;
      if (!q) return true;
      const haystack = [sec.title, sec.summary, ...sec.steps, ...sec.tips]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  });

  onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  onImageError(sectionId: string): void {
    this.missingImages.update((map) => ({ ...map, [sectionId]: true }));
  }
}
