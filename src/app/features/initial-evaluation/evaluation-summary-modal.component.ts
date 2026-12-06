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
  templateUrl: './evaluation-summary-modal.component.html',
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
