import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChevronDown,
  lucideEye,
  lucideFileText,
  lucideImage,
  lucidePaperclip,
  lucidePencil,
  lucidePlus,
  lucidePrinter,
  lucideRefreshCw,
  lucideTrash2,
  lucideUpload,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { AuthService } from '../../../../core/auth/auth.service';
import { Patient } from '../../../../models/clinic.models';
import {
  ClinicalTestResult,
  formatClinicalTestResultSummary,
} from '../../../../models/clinical-tests.models';
import {
  PATIENT_DOCUMENT_CATEGORIES,
  PatientDocument,
  PatientDocumentCategory,
} from '../../../../models/patient-document.models';
import { PatientDocumentsService } from '../../../../services/patient-documents.service';
import { formatFileSize } from '../../../../shared/utils/image-document-processor';
import {
  InitialEvaluationRecord,
  isStepCompleted,
} from '../../../initial-evaluation/initial-evaluation.models';
import {
  STATUS_BADGE_CLASSES,
  evaBadgeClass,
  formatEsDate,
  isClinicalSafetyTag,
} from '../../patients.utils';
import {
  PatientDocumentUploadDialogComponent,
  PatientDocumentUploadDialogContext,
} from '../patient-document-upload-dialog/patient-document-upload-dialog.component';
import {
  PatientDocumentViewerDialogComponent,
  PatientDocumentViewerDialogContext,
} from '../patient-document-viewer-dialog/patient-document-viewer-dialog.component';

@Component({
  selector: 'app-patient-histories-tab',
  imports: [RouterLink, NgIcon, HlmCardImports, HlmButton, HlmBadgeImports, HlmSpinner],
  providers: [
    provideIcons({
      lucideChevronDown,
      lucidePlus,
      lucideFileText,
      lucidePrinter,
      lucidePencil,
      lucideRefreshCw,
      lucideUpload,
      lucidePaperclip,
      lucideImage,
      lucideEye,
      lucideTrash2,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patient-histories-tab.component.html',
})
export class PatientHistoriesTabComponent {
  private readonly auth = inject(AuthService);
  private readonly dialogService = inject(HlmDialogService);
  protected readonly documentsService = inject(PatientDocumentsService);

  private readonly cancelDeleteBtn = viewChild<ElementRef<HTMLButtonElement>>('cancelDeleteBtn');

  readonly patient = input.required<Patient>();
  readonly histories = input.required<InitialEvaluationRecord[]>();
  readonly canManageHistories = input<boolean>(false);
  readonly existingHistoryNumbers = input.required<ReadonlySet<string>>();

  readonly createHistory = output<void>();
  readonly previewHistory = output<InitialEvaluationRecord>();
  readonly editHistory = output<InitialEvaluationRecord>();
  readonly openReferencedHistory = output<string>();
  readonly documentFeedback = output<string>();

  protected readonly badgeClasses = STATUS_BADGE_CLASSES;
  protected readonly formatEsDate = formatEsDate;
  protected readonly evaBadgeClass = evaBadgeClass;
  protected readonly isAlertHistoryTag = isClinicalSafetyTag;
  protected readonly isStepCompleted = isStepCompleted;

  protected readonly confirmDeleteDocId = signal<string | null>(null);
  protected readonly deleteErrorByDocId = signal<Record<string, string>>({});
  protected readonly expandedTests = signal<Record<string, boolean>>({});
  protected readonly expandedHistories = signal<Record<string, boolean>>({});
  protected readonly isDraggingFile = signal(false);
  private dragDepth = 0;

  protected readonly canManageDocuments = computed(() => {
    const role = this.auth.role();
    return role === 'admin' || role === 'recepcion' || role === 'fisioterapeuta';
  });

  protected readonly patientDocuments = computed(() =>
    this.documentsService.getDocumentsForPatient(this.patient().id),
  );

  protected readonly loadingDocuments = computed(
    () => this.documentsService.loadingPatientId() === this.patient().id,
  );

  constructor() {
    effect(() => {
      const pid = this.patient().id;
      if (pid) {
        void this.documentsService.loadForPatient(pid);
      }
    });
  }

  protected isHistoryExpanded(hist: InitialEvaluationRecord): boolean {
    return Boolean(this.expandedHistories()[hist.historyNumber]);
  }

  protected toggleHistoryExpanded(hist: InitialEvaluationRecord): void {
    const current = this.isHistoryExpanded(hist);
    this.expandedHistories.update((prev) => ({
      ...prev,
      [hist.historyNumber]: !current,
    }));
  }

  protected retryLoadDocuments(): void {
    const pid = this.patient().id;
    if (pid) {
      void this.documentsService.loadForPatient(pid);
    }
  }

  protected isTestsExpanded(historyNumber: string): boolean {
    return Boolean(this.expandedTests()[historyNumber]);
  }

  protected toggleExpandTests(historyNumber: string): void {
    this.expandedTests.update((prev) => ({
      ...prev,
      [historyNumber]: !prev[historyNumber],
    }));
  }

  protected hasPerSideSummary(res: ClinicalTestResult): boolean {
    if (res.kind === 'bilateral') return true;
    if (res.kind === 'binary' || res.kind === 'scale') {
      return Boolean(res.leftValue || res.rightValue);
    }
    return false;
  }

  protected onFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0];
    if (inputEl) inputEl.value = '';
    if (!file) return;
    this.openUploadDialog(file);
  }

  protected onDragEnter(event: DragEvent): void {
    if (!this.canManageDocuments()) return;
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.dragDepth += 1;
    this.isDraggingFile.set(true);
  }

  protected onDragOver(event: DragEvent): void {
    if (!this.canManageDocuments()) return;
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  protected onDragLeave(event: DragEvent): void {
    if (!this.canManageDocuments()) return;
    event.preventDefault();
    this.dragDepth = Math.max(0, this.dragDepth - 1);
    if (this.dragDepth === 0) {
      this.isDraggingFile.set(false);
    }
  }

  protected onFileDrop(event: DragEvent): void {
    if (!this.canManageDocuments()) return;
    event.preventDefault();
    this.dragDepth = 0;
    this.isDraggingFile.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    this.openUploadDialog(file);
  }

  private openUploadDialog(file: File): void {
    const ref = this.dialogService.open<{ uploaded?: PatientDocument }>(
      PatientDocumentUploadDialogComponent,
      {
        contentClass:
          'w-[calc(100vw-1.5rem)] max-w-[580px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
        context: {
          patientId: this.patient().id,
          patientName: this.patient().fullName,
          histories: this.histories(),
          initialFile: file,
        } satisfies PatientDocumentUploadDialogContext,
      },
    );

    ref.closed$.subscribe((result) => {
      if (result?.uploaded) {
        this.documentFeedback.emit(`Documento "${result.uploaded.title}" adjuntado correctamente.`);
      }
    });
  }

  protected openViewer(doc: PatientDocument): void {
    this.dialogService.open(PatientDocumentViewerDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[780px] max-h-[92dvh] overflow-y-auto p-4 sm:p-6',
      context: {
        document: doc,
      } satisfies PatientDocumentViewerDialogContext,
    });
  }

  protected requestDeleteDocument(id: string): void {
    this.deleteErrorByDocId.update((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    this.confirmDeleteDocId.set(id);
    queueMicrotask(() => {
      this.cancelDeleteBtn()?.nativeElement.focus();
    });
  }

  protected cancelDeleteDocument(): void {
    const currentId = this.confirmDeleteDocId();
    if (currentId && this.documentsService.deletingId() === currentId) return;
    this.confirmDeleteDocId.set(null);
  }

  protected async confirmDeleteDocument(doc: PatientDocument): Promise<void> {
    if (this.documentsService.deletingId() === doc.id) return;
    try {
      const ok = await this.documentsService.deleteDocument(doc);
      if (ok) {
        this.confirmDeleteDocId.set(null);
        this.deleteErrorByDocId.update((prev) => {
          const next = { ...prev };
          delete next[doc.id];
          return next;
        });
        this.documentFeedback.emit(`Documento "${doc.title}" eliminado.`);
      } else {
        const msg =
          this.documentsService.errorMessage() ??
          'No se pudo eliminar el documento. Intenta nuevamente.';
        this.deleteErrorByDocId.update((prev) => ({ ...prev, [doc.id]: msg }));
      }
    } catch {
      this.deleteErrorByDocId.update((prev) => ({
        ...prev,
        [doc.id]: 'Error de conexión al eliminar el documento. Intenta nuevamente.',
      }));
    }
  }

  protected getCategoryLabel(category: PatientDocumentCategory): string {
    return (
      PATIENT_DOCUMENT_CATEGORIES.find((c) => c.id === category)?.label ?? category
    );
  }

  protected formatDocSize(bytes: number): string {
    return formatFileSize(bytes);
  }

  protected formatDocDate(iso: string): string {
    const datePart = (iso ?? '').slice(0, 10);
    return formatEsDate(datePart);
  }

  protected formatProgressLabel(hist: InitialEvaluationRecord): string {
    const step = hist.lastCompletedStep ?? 0;
    return step > 0 ? `En progreso · Paso ${step}/5` : 'Borrador';
  }

  protected formatPainMeta(hist: InitialEvaluationRecord): string {
    return [hist.painPhase, hist.painDepth].filter(Boolean).join(' · ');
  }

  protected hasReferenced(historyNumber: string): boolean {
    return this.existingHistoryNumbers().has(historyNumber.trim().toUpperCase());
  }

  protected formatExamResult(res: ClinicalTestResult): string {
    if (res.kind === 'binary' && !res.leftValue && !res.rightValue) {
      return res.value === 'Positivo (+)' ? '+' : '−';
    }
    return formatClinicalTestResultSummary(res);
  }

  protected examResultBadgeClass(res: ClinicalTestResult): string {
    if (res.kind === 'binary') {
      const hasPositive =
        res.value === 'Positivo (+)' ||
        res.leftValue === 'Positivo (+)' ||
        res.rightValue === 'Positivo (+)';
      return hasPositive ? STATUS_BADGE_CLASSES.rose : STATUS_BADGE_CLASSES.emerald;
    }
    return 'border-primary/25 bg-primary/5 text-foreground';
  }
}
