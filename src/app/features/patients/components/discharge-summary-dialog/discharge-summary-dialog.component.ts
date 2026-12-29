import { DOCUMENT } from '@angular/common';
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
  lucideCheckCircle2,
  lucideCopy,
  lucideMessageCircle,
  lucidePrinter,
} from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { Patient, PatientEpisode, SessionEvolution } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { MessageTemplateService } from '../../../../services/message-template.service';
import { formatEsDate } from '../../patients.utils';

export interface DischargeSummaryDialogContext {
  patient: Patient;
  episode: PatientEpisode;
  evolutions: readonly SessionEvolution[];
  todayIso: string;
}

@Component({
  selector: 'app-discharge-summary-dialog',
  imports: [HlmDialogImports, HlmButton, HlmBadgeImports, NgIcon],
  providers: [
    provideIcons({
      lucideCheckCircle2,
      lucidePrinter,
      lucideCopy,
      lucideCheck,
      lucideMessageCircle,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex min-h-0 w-full min-w-0 flex-col',
  },
  templateUrl: './discharge-summary-dialog.component.html',
})
export class DischargeSummaryDialogComponent {
  protected readonly ctx = injectBrnDialogContext<DischargeSummaryDialogContext>();
  private readonly dialogRef = inject<BrnDialogRef<void>>(BrnDialogRef);
  private readonly state = inject(ClinicStateService);
  private readonly messageTemplates = inject(MessageTemplateService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private cleanupPrint: (() => void) | null = null;

  protected readonly copied = signal(false);
  protected readonly formatEsDate = formatEsDate;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copyTimer) clearTimeout(this.copyTimer);
      this.cleanupPrint?.();
    });
  }

  protected readonly episodeEvolutions = computed(() => {
    const epId = this.ctx.episode.id;
    const matched = this.ctx.evolutions.filter((e) => e.episodeId === epId);
    const list = matched.length > 0 ? matched : this.ctx.evolutions;
    return [...list].sort((a, b) => a.date.localeCompare(b.date));
  });

  protected readonly firstEvolution = computed(() => this.episodeEvolutions()[0] ?? null);
  protected readonly lastEvolution = computed(() => {
    const list = this.episodeEvolutions();
    return list.length > 0 ? list[list.length - 1] : null;
  });

  protected readonly closedDateFormatted = computed(() =>
    formatEsDate(this.ctx.episode.closedAt || this.ctx.patient.dischargedAt?.slice(0, 10) || this.ctx.todayIso),
  );

  protected readonly openedDateFormatted = computed(() =>
    formatEsDate(this.ctx.episode.openedAt),
  );

  protected readonly plainSummaryText = computed(() => {
    const p = this.ctx.patient;
    const ep = this.ctx.episode;
    const first = this.firstEvolution();
    const last = this.lastEvolution();
    const lines = [
      `RESUMEN DE ALTA FISIOTERAPÉUTICA · SOMOS FISIO`,
      `Paciente: ${p.fullName} (${p.cedula})`,
      `Episodio #${ep.episodeNumber}: ${ep.reason}`,
      `Periodo: ${this.openedDateFormatted()} al ${this.closedDateFormatted()}`,
      `Sesiones realizadas: ${this.episodeEvolutions().length}`,
      `Motivo del alta: ${ep.dischargeReason || 'Alta terapéutica'}`,
    ];
    if (first && last) {
      lines.push(`Evolución del dolor (EVA): ${first.painScale}/10 → ${last.painScale}/10`);
      lines.push(`Movilidad al cierre: ${last.mobilityLevel}`);
    }
    if (ep.dischargeNotes?.trim()) {
      lines.push(`Observaciones y recomendaciones: ${ep.dischargeNotes.trim()}`);
    }
    return lines.join('\n');
  });

  protected readonly whatsAppUrl = computed(() => {
    const p = this.ctx.patient;
    if (!p.phone) return null;
    const tpl = this.messageTemplates
      .activeTemplates()
      .find((t) => t.templateKey === 'patient_discharge');
    const fallback =
      'Hola {{paciente}}, desde {{clinica}} nos alegra haberte acompañado en tu recuperación. Te confirmamos tu alta con fecha {{fecha}}. Recuerda continuar con tus ejercicios en casa y escribirnos si necesitas una revisión en el futuro. ¡Mucho éxito!';
    const baseMsg = this.messageTemplates.renderMessage(tpl?.body ?? fallback, {
      paciente: p.fullName,
      fecha: this.closedDateFormatted(),
      hora: '',
      terapeuta: 'nuestro equipo',
      terapia: this.ctx.episode.reason,
      clinica: 'Somos Fisio',
    });
    const fullMsg = this.ctx.episode.dischargeNotes?.trim()
      ? `${baseMsg}\n\nObservaciones: ${this.ctx.episode.dischargeNotes.trim()}`
      : baseMsg;
    return this.state.buildWhatsAppUrl(p.phone, fullMsg);
  });

  protected async copySummary(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.plainSummaryText());
      this.copied.set(true);
      if (this.copyTimer) clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => this.copied.set(false), 2500);
    } catch {
      // Ignorar si el navegador bloquea el portapapeles
    }
  }

  protected printSummary(): void {
    this.cleanupPrint?.();
    const prevTitle = this.document.title;
    this.document.title = `Resumen de Alta - ${this.ctx.patient.fullName} (${this.closedDateFormatted()})`;
    const restore = () => {
      this.document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
      this.cleanupPrint = null;
    };
    window.addEventListener('afterprint', restore);
    this.cleanupPrint = restore;
    window.print();
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
