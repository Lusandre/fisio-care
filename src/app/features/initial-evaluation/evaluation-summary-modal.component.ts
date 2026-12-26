import { DOCUMENT } from '@angular/common';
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
import {
  InitialEvaluationRecord,
  formatIsoToEsDate,
  getCompletedStep,
  isPlusTherapy,
  isStepCompleted,
} from './initial-evaluation.models';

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
  private readonly document = inject(DOCUMENT);
  private copyTimerId: ReturnType<typeof setTimeout> | null = null;
  private cleanupPrintListeners: (() => void) | null = null;

  protected readonly copied = signal(false);
  protected readonly copyError = signal<string | null>(null);
  protected readonly saving = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copyTimerId) clearTimeout(this.copyTimerId);
      this.cleanupPrintListeners?.();
    });
  }

  protected get record(): InitialEvaluationRecord {
    return this.ctx.record;
  }

  protected get completedStep(): number {
    return getCompletedStep(this.record);
  }

  protected get isIncomplete(): boolean {
    return this.completedStep < 5;
  }

  protected get hasStep2(): boolean {
    return isStepCompleted(this.record, 2);
  }

  protected get hasStep3(): boolean {
    return isStepCompleted(this.record, 3);
  }

  protected get hasStep4(): boolean {
    return isStepCompleted(this.record, 4);
  }

  protected get hasStep5(): boolean {
    return isStepCompleted(this.record, 5);
  }

  protected get confirmMode(): boolean {
    return Boolean(this.ctx.confirmMode);
  }

  protected get confirmLabel(): string {
    return this.ctx.confirmLabel ?? 'Confirmar y Guardar';
  }

  protected get hasParaclinicalDetails(): boolean {
    const details = this.record.paraclinicalDetails;
    return Boolean(details && Object.keys(details).length > 0);
  }

  protected evaBadgeClass(eva: number): string {
    if (eva >= 7) {
      return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200';
    }
    if (eva >= 4) {
      return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200';
    }
    return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200';
  }

  protected formatExamResult(res: ClinicalTestResult): string {
    return formatClinicalTestResultSummary(res);
  }

  protected formatDate(iso: string | null | undefined): string {
    return formatIsoToEsDate(iso);
  }

  protected isPlus(therapyLabel: string): boolean {
    return isPlusTherapy(therapyLabel);
  }

  protected printSheet(): void {
    this.cleanupPrintListeners?.();
    const body = this.document.body;
    const prevTitle = this.document.title;
    const kindLabel =
      this.record.historyKind === 'hombro' ? 'Historia Clinica Hombro' : 'Historia Clinica';
    const patient = (this.record.fullName || 'Paciente').trim();
    const date = (this.record.admissionDate || '').trim();
    const dateSuffix = date ? ` (${date})` : '';
    const safeTitle = `${kindLabel} - ${this.record.historyNumber} - ${patient}${dateSuffix}`
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    body.classList.add('printing-clinical-sheet');
    if (safeTitle) {
      this.document.title = safeTitle;
    }

    const restore = () => {
      body.classList.remove('printing-clinical-sheet');
      this.document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
      this.cleanupPrintListeners = null;
    };

    window.addEventListener('afterprint', restore);
    this.cleanupPrintListeners = restore;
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
    const cedulaDisplay =
      r.isMinorWithoutId || r.cedulaNumber === 'Menor sin C.I.'
        ? 'Menor sin C.I.'
        : `${r.cedulaPrefix}${r.cedulaNumber}`;
    const lines = [
      ...(this.isIncomplete
        ? [`⚠️ *BORRADOR INCOMPLETO (Paso ${this.completedStep} de 5)*`]
        : []),
      `*EVALUACIÓN INICIAL SOMOS FISIO*`,
      `• *Historia:* ${r.historyNumber} (${this.formatDate(r.admissionDate)})`,
      `• *Paciente:* ${r.fullName} (${cedulaDisplay}${r.age ? `, ${r.age} años` : ''})`,
    ];

    if (this.hasStep2 && r.medicalDiagnosis) {
      lines.push(`• *DX Médico:* ${r.medicalDiagnosis}`);
    }
    if (this.hasStep3) {
      lines.push(`• *Zonas afectadas:* ${r.affectedZones.join(', ') || 'No especificadas'}`);
      if (r.evaIntensity !== null) {
        lines.push(
          `• *Dolor EVA:* ${r.evaIntensity}/10 (${[r.painDepth, r.painPhase].filter(Boolean).join(', ') || '—'})`,
        );
      }
    }
    if (this.hasStep5) {
      if (r.functionalDiagnosis) {
        lines.push(`• *Diagnóstico Funcional:* ${r.functionalDiagnosis}`);
      }
      if (r.suggestedTherapies.length > 0) {
        const formattedTherapies = r.suggestedTherapies.map((t) =>
          this.isPlus(t) ? `${t} (+Plus)` : t,
        );
        lines.push(`• *Terapias sugeridas:* ${formattedTherapies.join(', ')}`);
      }
      if (r.recommendedSessions !== null) {
        lines.push(`• *Sesiones recomendadas:* ${r.recommendedSessions} sesiones`);
      }
    }

    this.copyError.set(null);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      this.copied.set(true);
      if (this.copyTimerId) clearTimeout(this.copyTimerId);
      this.copyTimerId = setTimeout(() => this.copied.set(false), 2500);
    } catch {
      this.copyError.set(
        'No se pudo acceder al portapapeles del navegador. Verifica los permisos o usa Imprimir / PDF.',
      );
    }
  }
}
