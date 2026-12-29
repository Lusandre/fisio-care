import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideCopy,
  lucideDownload,
  lucideShieldCheck,
  lucideSparkles,
} from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { Patient, PatientEpisode, SessionEvolution } from '../../../../models/clinic.models';
import { InitialEvaluationRecord } from '../../../initial-evaluation/initial-evaluation.models';
import { buildPatientClinicalExportText } from '../../utils/patient-ai-export.utils';

export interface PatientAiExportDialogContext {
  patient: Patient;
  histories: readonly InitialEvaluationRecord[];
  evolutions: readonly SessionEvolution[];
  episodes?: readonly PatientEpisode[];
  resolveTherapistName: (therapistId: string) => string;
  safetyAlerts: readonly string[];
  todayIso: string;
}

@Component({
  selector: 'app-patient-ai-export-dialog',
  imports: [HlmDialogImports, HlmButton, HlmBadgeImports, HlmSwitch, NgIcon],
  providers: [
    provideIcons({
      lucideSparkles,
      lucideCopy,
      lucideCheck,
      lucideDownload,
      lucideShieldCheck,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-h-0 w-full min-w-0 flex-col',
  },
  templateUrl: './patient-ai-export-dialog.component.html',
})
export class PatientAiExportDialogComponent {
  protected readonly ctx = injectBrnDialogContext<PatientAiExportDialogContext>();
  private readonly dialogRef = inject<BrnDialogRef<void>>(BrnDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private copyTimerId: ReturnType<typeof setTimeout> | null = null;

  protected readonly omitSensitiveIds = signal(true);
  protected readonly selectedEpisodeId = signal<string | null>(null);
  protected readonly copied = signal(false);
  protected readonly copyError = signal<string | null>(null);

  protected readonly availableEpisodes = computed(() => this.ctx.episodes ?? []);

  protected readonly filteredEvolutions = computed(() => {
    const epId = this.selectedEpisodeId();
    if (!epId) return this.ctx.evolutions;
    return this.ctx.evolutions.filter((ev) => ev.episodeId === epId);
  });

  protected readonly filteredEpisodes = computed(() => {
    const epId = this.selectedEpisodeId();
    const eps = this.availableEpisodes();
    if (!epId) return eps;
    return eps.filter((ep) => ep.id === epId);
  });

  protected readonly generatedText = computed(() =>
    buildPatientClinicalExportText({
      patient: this.ctx.patient,
      histories: this.ctx.histories,
      evolutions: this.filteredEvolutions(),
      episodes: this.filteredEpisodes(),
      resolveTherapistName: this.ctx.resolveTherapistName,
      safetyAlerts: this.ctx.safetyAlerts,
      todayIso: this.ctx.todayIso,
      omitSensitiveIds: this.omitSensitiveIds(),
    }),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copyTimerId) clearTimeout(this.copyTimerId);
    });
  }

  protected async copyText(): Promise<void> {
    this.copyError.set(null);
    try {
      await navigator.clipboard.writeText(this.generatedText());
      this.copied.set(true);
      if (this.copyTimerId) clearTimeout(this.copyTimerId);
      this.copyTimerId = setTimeout(() => this.copied.set(false), 2800);
    } catch {
      this.copyError.set(
        'No se pudo copiar automáticamente. Selecciona el texto manualmente o usa «Descargar .txt».',
      );
    }
  }

  protected downloadTxt(): void {
    const content = this.generatedText();
    const safeName = this.ctx.patient.fullName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
    const filename = `expediente-${safeName || 'paciente'}-${this.ctx.todayIso}.txt`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
