import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCamera,
  lucideEye,
  lucideFileText,
  lucideFolderOpen,
  lucideImage,
  lucidePaperclip,
  lucidePencil,
  lucidePlus,
  lucidePrinter,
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
import { InitialEvaluationRecord } from '../../../initial-evaluation/initial-evaluation.models';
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
      lucidePlus,
      lucideFileText,
      lucidePrinter,
      lucidePencil,
      lucideCamera,
      lucideUpload,
      lucidePaperclip,
      lucideFolderOpen,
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

  readonly patient = input.required<Patient>();
  readonly histories = input.required<InitialEvaluationRecord[]>();
  readonly canManageHistories = input<boolean>(false);
  readonly existingHistoryNumbers = input.required<ReadonlySet<string>>();

  readonly createHistory = output<void>();
  readonly previewHistory = output<InitialEvaluationRecord>();
  readonly editHistory = output<InitialEvaluationRecord>();
  readonly openReferencedHistory = output<string>();

  protected readonly confirmDeleteDocId = signal<string | null>(null);
  protected readonly loadedPatients = signal<Record<string, boolean>>({});

  protected readonly canManageDocuments = computed(() => {
    const role = this.auth.role();
    return role === 'admin' || role === 'recepcion' || role === 'fisioterapeuta';
  });

  protected readonly documentsVisible = computed(() =>
    Boolean(this.loadedPatients()[this.patient().id]),
  );

  protected readonly patientDocuments = computed(() =>
    this.documentsService.getDocumentsForPatient(this.patient().id),
  );

  protected readonly loadingDocuments = computed(
    () => this.documentsService.loadingPatientId() === this.patient().id,
  );

  protected async loadPatientDocuments(): Promise<void> {
    const pid = this.patient().id;
    if (!pid) return;
    this.loadedPatients.update((prev) => ({ ...prev, [pid]: true }));
    await this.documentsService.loadForPatient(pid);
  }

  protected openCameraUpload(): void {
    const ref = this.dialogService.open(PatientDocumentUploadDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[580px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
      context: {
        patientId: this.patient().id,
        patientName: this.patient().fullName,
        histories: this.histories(),
        mode: 'camera',
      } satisfies PatientDocumentUploadDialogContext,
    });

    ref.closed$.subscribe((raw) => {
      const res = raw as { uploaded?: PatientDocument } | undefined;
      if (res?.uploaded) {
        this.loadedPatients.update((prev) => ({ ...prev, [this.patient().id]: true }));
      }
    });
  }

  protected onFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0];
    if (inputEl) inputEl.value = '';
    if (!file) return;

    const ref = this.dialogService.open(PatientDocumentUploadDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[580px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
      context: {
        patientId: this.patient().id,
        patientName: this.patient().fullName,
        histories: this.histories(),
        mode: 'file',
        initialFile: file,
      } satisfies PatientDocumentUploadDialogContext,
    });

    ref.closed$.subscribe((raw) => {
      const res = raw as { uploaded?: PatientDocument } | undefined;
      if (res?.uploaded) {
        this.loadedPatients.update((prev) => ({ ...prev, [this.patient().id]: true }));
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
    this.confirmDeleteDocId.set(id);
  }

  protected cancelDeleteDocument(): void {
    this.confirmDeleteDocId.set(null);
  }

  protected async confirmDeleteDocument(doc: PatientDocument): Promise<void> {
    const ok = await this.documentsService.deleteDocument(doc);
    if (ok) {
      this.confirmDeleteDocId.set(null);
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
    return this.formatEsDate(datePart);
  }

  protected formatEsDate(iso: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
    return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
  }

  protected evaBadgeClass(eva: number): string {
    if (eva >= 7) return 'border-rose-200 bg-rose-50 text-rose-800';
    if (eva >= 4) return 'border-amber-200 bg-amber-50 text-amber-800';
    return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  }

  protected isAlertHistoryTag(tag: string): boolean {
    const lower = tag.toLowerCase();
    return (
      lower.includes('alergia') ||
      lower.includes('cirug') ||
      lower.includes('marcapaso') ||
      lower.includes('implante')
    );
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
      return hasPositive
        ? 'border-rose-200 bg-rose-50 text-rose-800'
        : 'border-emerald-200 bg-emerald-50 text-emerald-800';
    }
    return 'border-primary/25 bg-primary/5 text-foreground';
  }
}
