import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
} from '@angular/core';
import { InitialEvaluationRecord } from './initial-evaluation.models';

@Component({
  selector: 'app-evaluation-summary-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-[1px] sm:p-6 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eval-summary-title"
    >
      <div class="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl print:max-h-none print:border-none print:shadow-none">
        <!-- Toolbar (oculta al imprimir) -->
        <div class="print-hidden flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div>
            <span class="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
              Historia Clínica Generada
            </span>
            <h2 id="eval-summary-title" class="text-base font-bold text-slate-900">
              {{ record().historyNumber }} · {{ record().fullName }}
            </h2>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            @if (confirmMode()) {
              <button
                type="button"
                (click)="close.emit()"
                class="min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Seguir editando
              </button>
              <button
                type="button"
                (click)="confirmed.emit()"
                class="min-h-11 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                {{ confirmLabel() }}
              </button>
            } @else {
              <button
                type="button"
                (click)="copyForWhatsApp()"
                class="min-h-11 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                @if (copied()) {
                  ¡Resumen copiado!
                } @else {
                  Copiar Resumen para WhatsApp
                }
              </button>

              <button
                type="button"
                (click)="printSheet()"
                class="min-h-11 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Imprimir / Guardar PDF
              </button>

              <button
                type="button"
                (click)="close.emit()"
                class="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cerrar
              </button>
            }
          </div>
        </div>

        <!-- Hoja Clínica -->
        <div class="print-sheet flex-1 space-y-5 overflow-y-auto p-6 text-sm text-slate-800 print:overflow-visible">
          <!-- Encabezado Clínico -->
          <div class="flex flex-col justify-between gap-2 border-b-2 border-[#0F766E] pb-4 sm:flex-row sm:items-end">
            <div>
              <p class="text-lg font-bold text-[#0F766E]">FisioCare · Evaluación Inicial Fisioterapéutica</p>
              <p class="text-xs text-slate-500">Historia Clínica Digital</p>
            </div>
            <div class="text-left text-xs sm:text-right">
              <p><strong>N° Historia:</strong> {{ record().historyNumber }}</p>
              <p><strong>Fecha de Ingreso:</strong> {{ record().admissionDate }}</p>
            </div>
          </div>

          <!-- Bloque 1: Filiación -->
          <section class="space-y-2">
            <h3 class="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
              1. Filiación y Datos Personales
            </h3>
            <div class="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
              <p><strong>Paciente:</strong> {{ record().fullName }}</p>
              <p><strong>C.I.:</strong> {{ record().cedulaPrefix }}{{ record().cedulaNumber }}</p>
              <p><strong>Edad:</strong> {{ record().age }} años ({{ record().birthDate }})</p>
              <p><strong>Mano Dominante:</strong> {{ record().dominantHand }}</p>
              <p><strong>Profesión / Oficio:</strong> {{ record().occupation }}</p>
              <p><strong>Celular:</strong> {{ record().mobilePhone }}</p>
              @if (record().homePhone) {
                <p><strong>Tel. Habitación:</strong> {{ record().homePhone }}</p>
              }
              @if (record().email) {
                <p><strong>E-mail:</strong> {{ record().email }}</p>
              }
              @if (record().referredBy) {
                <p><strong>Referido por:</strong> {{ record().referredBy }}</p>
              }
              <p class="sm:col-span-3"><strong>Dirección:</strong> {{ record().address }}</p>
            </div>
          </section>

          <!-- Bloque 2: Subjetivo -->
          <section class="space-y-2">
            <h3 class="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
              2. Subjetivo (Motivo y Anamnesis)
            </h3>
            <div class="space-y-1.5 text-xs">
              <p><strong>DX Médico / Motivo:</strong> {{ record().medicalDiagnosis }}</p>
              <p>
                <strong>Antecedentes:</strong>
                {{ record().personalHistoryTags.join(', ') || 'Ninguno referido' }}
                @if (record().personalHistoryNotes) {
                  — {{ record().personalHistoryNotes }}
                }
              </p>
              <p>
                <strong>Tratamiento Farmacológico:</strong>
                {{ record().pharmacologicalTags.join(', ') || 'Ninguno' }}
                @if (record().pharmacologicalNotes) {
                  — {{ record().pharmacologicalNotes }}
                }
              </p>
              <p class="whitespace-pre-line"><strong>Anamnesis:</strong> {{ record().anamnesis }}</p>
            </div>
          </section>

          <!-- Bloque 3: Mapa y Dolor -->
          <section class="space-y-2">
            <h3 class="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
              3. Mapa Corporal y Semiología del Dolor
            </h3>
            <div class="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <p class="sm:col-span-2">
                <strong>Zonas Afectadas:</strong> {{ record().affectedZones.join(', ') }}
              </p>
              <p><strong>Intensidad EVA:</strong> {{ record().evaIntensity }} / 10</p>
              <p><strong>Profundidad / Fase:</strong> {{ record().painDepth }} · {{ record().painPhase }}</p>
              <p><strong>Tipo de Dolor:</strong> {{ record().painTypes.join(', ') || 'No especificado' }}</p>
              <p>
                <strong>Sensaciones Anómalas:</strong>
                {{ record().anomalousSensations.join(', ') || 'Ninguna' }}
              </p>
              <p>
                <strong>Comportamiento:</strong>
                {{ record().painBehaviorTags.join(', ') || 'No especificado' }}
                @if (record().painBehaviorNotes) {
                  ({{ record().painBehaviorNotes }})
                }
              </p>
              <p>
                <strong>Sueño:</strong>
                {{ record().interruptsSleep ? 'Interrumpe el sueño — ' + record().sleepNotes : 'No interrumpe' }}
              </p>
              <p>
                <strong>Agravantes:</strong>
                {{ record().aggravatingFactors.join(', ') || '—' }}
                @if (record().aggravatingNotes) {
                  ({{ record().aggravatingNotes }})
                }
              </p>
              <p>
                <strong>Mitigantes:</strong>
                {{ record().mitigatingFactors.join(', ') || '—' }}
                @if (record().mitigatingNotes) {
                  ({{ record().mitigatingNotes }})
                }
              </p>
              <p class="sm:col-span-2">
                <strong>Limitaciones Funcionales:</strong>
                {{ record().functionalLimitations.join(', ') || '—' }}
                @if (record().functionalLimitationsNotes) {
                  ({{ record().functionalLimitationsNotes }})
                }
              </p>
            </div>
          </section>

          <!-- Bloque 4: Examen Físico, Diagnóstico y Plan -->
          <section class="space-y-2">
            <h3 class="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
              4. Examen Físico, Diagnóstico Funcional y Plan
            </h3>
            <div class="space-y-2 text-xs">
              <p>
                <strong>Estudios Paraclínicos:</strong>
                {{ record().paraclinicalTags.join(', ') || 'No aporta' }}
                @if (record().paraclinicalNotes) {
                  — {{ record().paraclinicalNotes }}
                }
              </p>
              <p>
                <strong>Marcha y Postura:</strong>
                {{ record().gaitPostureTags.join(', ') || 'Sin alteraciones referidas' }}
                @if (record().gaitPostureNotes) {
                  — {{ record().gaitPostureNotes }}
                }
              </p>

              @if (record().amaMeasurements.length > 0) {
                <div class="overflow-x-auto rounded-lg border border-slate-200">
                  <table class="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr class="bg-slate-50 text-[10px] uppercase text-slate-500">
                        <th class="px-3 py-1.5">Articulación / Mov.</th>
                        <th class="px-3 py-1.5">AMA Activo</th>
                        <th class="px-3 py-1.5">AMA Pasivo</th>
                        <th class="px-3 py-1.5">Daniels (0-5)</th>
                        <th class="px-3 py-1.5">Dolor</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                      @for (m of record().amaMeasurements; track $index) {
                        <tr>
                          <td class="px-3 py-1.5 font-medium">{{ m.joint }}</td>
                          <td class="px-3 py-1.5">{{ m.activeRom }}°</td>
                          <td class="px-3 py-1.5">{{ m.passiveRom }}°</td>
                          <td class="px-3 py-1.5">{{ m.danielsStrength }}/5</td>
                          <td class="px-3 py-1.5">{{ m.painOnMovement ? 'Sí' : 'No' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }

              @if (record().palpationNotes) {
                <p><strong>Palpación:</strong> {{ record().palpationNotes }}</p>
              }

              @if (record().specialTests.length > 0) {
                <p>
                  <strong>Pruebas Especiales:</strong>
                  @for (t of record().specialTests; track $index; let last = $last) {
                    {{ t.name }}: <strong>{{ t.result }}</strong>@if (!last) {, }
                  }
                </p>
              }

              <p>
                <strong>Pruebas Neurológicas:</strong>
                {{ record().neurologicalTags.join(', ') || 'Conservadas' }}
                @if (record().neurologicalNotes) {
                  — {{ record().neurologicalNotes }}
                }
              </p>

              <div class="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-1">
                <p><strong>Diagnóstico Funcional:</strong> {{ record().functionalDiagnosis }}</p>
                <p>
                  <strong>Terapias Sugeridas:</strong> {{ record().suggestedTherapies.join(', ') }}
                </p>
                <p>
                  <strong>Plan de Sesiones Recomendadas:</strong> {{ record().recommendedSessions }} sesiones
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  `,
})
export class EvaluationSummaryModalComponent {
  readonly record = input.required<InitialEvaluationRecord>();
  readonly confirmMode = input<boolean>(false);
  readonly confirmLabel = input<string>('Confirmar y Guardar');
  readonly confirmed = output<void>();
  readonly close = output<void>();

  protected readonly copied = signal(false);

  protected printSheet(): void {
    window.print();
  }

  protected async copyForWhatsApp(): Promise<void> {
    const r = this.record();
    const lines = [
      `*EVALUACIÓN INICIAL FISIOCARE*`,
      `• *Historia:* ${r.historyNumber} (${r.admissionDate})`,
      `• *Paciente:* ${r.fullName} (${r.cedulaPrefix}${r.cedulaNumber}, ${r.age} años)`,
      `• *DX Médico:* ${r.medicalDiagnosis}`,
      `• *Zonas afectadas:* ${r.affectedZones.join(', ')}`,
      `• *Dolor EVA:* ${r.evaIntensity}/10 (${r.painDepth}, ${r.painPhase})`,
      `• *Diagnóstico Funcional:* ${r.functionalDiagnosis}`,
      `• *Terapias sugeridas:* ${r.suggestedTherapies.join(', ')}`,
      `• *Sesiones recomendadas:* ${r.recommendedSessions} sesiones`,
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    } catch {
      // Fallback silencioso si el navegador bloquea clipboard
    }
  }
}
