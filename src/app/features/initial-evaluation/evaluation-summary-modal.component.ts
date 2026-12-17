import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideCopy,
  lucidePrinter,
  lucideSave,
} from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmSeparator } from '@spartan-ng/helm/separator';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import {
  ClinicalTestResult,
  formatClinicalTestResultSummary,
} from '../../models/clinical-tests.models';
import { InitialEvaluationRecord } from './initial-evaluation.models';

export interface EvaluationSummaryDialogContext {
  record: InitialEvaluationRecord;
  confirmMode?: boolean;
  confirmLabel?: string;
}

export interface EvaluationSummaryDialogResult {
  confirmed: boolean;
}

@Component({
  selector: 'app-evaluation-summary-modal',
  imports: [HlmDialogImports, HlmButton, HlmBadgeImports, HlmSeparator, HlmSpinner, NgIcon],
  providers: [
    provideIcons({
      lucideCopy,
      lucideCheck,
      lucidePrinter,
      lucideSave,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-h-0 w-full min-w-0 flex-col',
  },
  templateUrl: './evaluation-summary-modal.component.html',
})
export class EvaluationSummaryModalComponent {
  protected readonly ctx = injectBrnDialogContext<EvaluationSummaryDialogContext>();
  private readonly dialogRef = inject<BrnDialogRef<EvaluationSummaryDialogResult>>(BrnDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private copyTimerId: ReturnType<typeof setTimeout> | null = null;

  protected readonly copied = signal(false);
  protected readonly saving = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copyTimerId) clearTimeout(this.copyTimerId);
    });
  }

  protected get record(): InitialEvaluationRecord {
    return this.ctx.record;
  }

  protected get confirmMode(): boolean {
    return Boolean(this.ctx.confirmMode);
  }

  protected get confirmLabel(): string {
    return this.ctx.confirmLabel ?? 'Confirmar y Guardar';
  }

  protected formatExamResult(res: ClinicalTestResult): string {
    return formatClinicalTestResultSummary(res);
  }

  protected printSheet(): void {
    window.print();
  }

  protected confirmSave(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.dialogRef.close({ confirmed: true });
  }

  protected close(): void {
    this.dialogRef.close({ confirmed: false });
  }

  protected async copyForWhatsApp(): Promise<void> {
    const r = this.record;
    const lines = [
      `*EVALUACIÓN INICIAL SOMOS FISIO*`,
      `• *Historia:* ${r.historyNumber} (${r.admissionDate})`,
      `• *Paciente:* ${r.fullName} (${r.cedulaPrefix}${r.cedulaNumber}, ${r.age} años)`,
      `• *DX Médico:* ${r.medicalDiagnosis}`,
      `• *Zonas afectadas:* ${r.affectedZones.join(', ') || 'No especificadas'}`,
      `• *Dolor EVA:* ${r.evaIntensity}/10 (${[r.painDepth, r.painPhase].filter(Boolean).join(', ') || '—'})`,
      `• *Diagnóstico Funcional:* ${r.functionalDiagnosis}`,
      `• *Terapias sugeridas:* ${r.suggestedTherapies.join(', ')}`,
      `• *Sesiones recomendadas:* ${r.recommendedSessions} sesiones`,
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      this.copied.set(true);
      if (this.copyTimerId) clearTimeout(this.copyTimerId);
      this.copyTimerId = setTimeout(() => this.copied.set(false), 2500);
    } catch {
      // Fallback silencioso si el navegador bloquea clipboard
    }
  }
}
