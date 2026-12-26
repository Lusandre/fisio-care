import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideFileText,
  lucideUpload,
} from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import {
  MAX_PATIENT_DOCUMENT_BYTES,
  PATIENT_DOCUMENT_CATEGORIES,
  PatientDocument,
  PatientDocumentCategory,
  ProcessedDocumentImage,
} from '../../../../models/patient-document.models';
import { PatientDocumentsService } from '../../../../services/patient-documents.service';
import {
  formatFileSize,
  processDocumentImage,
} from '../../../../shared/utils/image-document-processor';
import { InitialEvaluationRecord } from '../../../initial-evaluation/initial-evaluation.models';

export interface PatientDocumentUploadDialogContext {
  patientId: string;
  patientName: string;
  histories: InitialEvaluationRecord[];
  initialFile?: File;
}

export interface PatientDocumentUploadDialogResult {
  uploaded?: PatientDocument;
}

const MAX_PDF_BYTES = MAX_PATIENT_DOCUMENT_BYTES; // 1.5 MB

@Component({
  selector: 'app-patient-document-upload-dialog',
  imports: [
    ReactiveFormsModule,
    HlmDialogImports,
    HlmFieldImports,
    HlmInput,
    HlmSelectImports,
    HlmButton,
    HlmBadgeImports,
    HlmSpinner,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucideUpload,
      lucideFileText,
      lucideAlertCircle,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full min-w-0',
    '(document:paste)': 'onPaste($event)',
  },
  templateUrl: './patient-document-upload-dialog.component.html',
})
export class PatientDocumentUploadDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly documentsService = inject(PatientDocumentsService);
  private readonly dialogRef =
    inject<BrnDialogRef<PatientDocumentUploadDialogResult>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<PatientDocumentUploadDialogContext>();

  protected readonly categories = PATIENT_DOCUMENT_CATEGORIES;
  protected readonly submitted = signal(false);
  protected readonly processing = signal(false);
  protected readonly saving = signal(false);
  protected readonly draggingOver = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly processedImage = signal<ProcessedDocumentImage | null>(null);
  protected readonly pdfFile = signal<File | null>(null);
  protected readonly previewUrl = signal<string | null>(null);

  private activeObjectUrl: string | null = null;

  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
    category: ['recipe' as PatientDocumentCategory, [Validators.required]],
    historyNumber: ['none'],
  });

  protected readonly hasReadyPayload = computed(
    () => Boolean(this.processedImage()) || Boolean(this.pdfFile()),
  );

  protected readonly categoryItemToString = (cat: PatientDocumentCategory): string =>
    this.categories.find((c) => c.id === cat)?.label ?? cat;

  protected readonly historyItemToString = (historyNumber: string): string => {
    if (historyNumber === 'none') return 'General del paciente (sin historia específica)';
    const found = this.ctx.histories.find((h) => h.historyNumber === historyNumber);
    return found
      ? `${found.historyNumber} · ${found.medicalDiagnosis || 'Evaluación inicial'}`
      : historyNumber;
  };

  protected readonly formatSize = formatFileSize;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.revokePreviewUrl();
    });
  }

  ngOnInit(): void {
    if (this.ctx.initialFile) {
      void this.handleSelectedFile(this.ctx.initialFile);
    }
  }

  protected onDragOver(event: DragEvent): void {
    if (this.saving() || this.processing()) return;
    event.preventDefault();
    this.draggingOver.set(true);
  }

  protected onDragLeave(): void {
    this.draggingOver.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.draggingOver.set(false);
    if (this.saving() || this.processing()) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void this.handleSelectedFile(file);
    }
  }

  protected onPaste(event: ClipboardEvent): void {
    if (this.saving() || this.processing()) return;
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file && (file.type.startsWith('image/') || file.type === 'application/pdf')) {
          event.preventDefault();
          void this.handleSelectedFile(file);
          return;
        }
      }
    }
  }

  protected async handleFileInput(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (input) input.value = '';
    if (!file) return;
    await this.handleSelectedFile(file);
  }

  protected async handleSelectedFile(file: File): Promise<void> {
    if (this.saving() || this.processing()) return;
    this.errorMessage.set(null);
    this.pdfFile.set(null);
    this.processedImage.set(null);
    this.revokePreviewUrl();

    if (!this.form.controls.title.value.trim()) {
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      this.form.controls.title.setValue(baseName || 'Documento adjunto');
    }

    if (file.type === 'application/pdf') {
      if (file.size > MAX_PDF_BYTES) {
        this.errorMessage.set('El archivo PDF supera el límite permitido de 1.5 MB.');
        return;
      }
      this.pdfFile.set(file);
      return;
    }

    if (!file.type.startsWith('image/')) {
      this.errorMessage.set('Formato no soportado. Selecciona una imagen (JPG, PNG, WebP) o un PDF.');
      return;
    }

    await this.runCanvasProcessing(file);
  }

  protected onCategoryChange(
    value: PatientDocumentCategory | PatientDocumentCategory[] | null | undefined,
  ): void {
    const next = Array.isArray(value) ? value[0] : value;
    if (next) {
      this.form.controls.category.setValue(next);
    }
  }

  protected onHistoryChange(value: string | string[] | null | undefined): void {
    const next = Array.isArray(value) ? value[0] : value;
    if (next) {
      this.form.controls.historyNumber.setValue(next);
    }
  }

  protected async submit(): Promise<void> {
    if (this.saving() || this.processing()) return;
    this.submitted.set(true);
    this.errorMessage.set(null);
    this.form.markAllAsTouched();

    if (!this.hasReadyPayload()) {
      this.errorMessage.set('Primero selecciona una foto o archivo PDF.');
      return;
    }

    if (this.form.invalid) {
      return;
    }

    const raw = this.form.getRawValue();
    const historyNumber = raw.historyNumber === 'none' ? null : raw.historyNumber;
    const processed = this.processedImage();
    const pdf = this.pdfFile();

    this.saving.set(true);
    try {
      const uploaded = processed
        ? await this.documentsService.uploadDocument(
            {
              patientId: this.ctx.patientId,
              historyNumber,
              title: raw.title,
              category: raw.category,
              mimeType: processed.mimeType,
              originalWidth: processed.originalWidth,
              originalHeight: processed.originalHeight,
              processedWidth: processed.processedWidth,
              processedHeight: processed.processedHeight,
            },
            processed.blob,
          )
        : pdf
          ? await this.documentsService.uploadDocument(
              {
                patientId: this.ctx.patientId,
                historyNumber,
                title: raw.title,
                category: raw.category,
                mimeType: 'application/pdf',
              },
              pdf,
            )
          : null;

      if (!uploaded) {
        this.errorMessage.set(
          this.documentsService.errorMessage() ?? 'No se pudo subir el documento.',
        );
        return;
      }

      this.dialogRef.close({ uploaded });
    } catch {
      this.errorMessage.set(
        'Ocurrió un error inesperado al subir el documento. Verifica tu conexión e intenta nuevamente.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected cancel(): void {
    if (this.saving()) return;
    this.dialogRef.close();
  }

  private async runCanvasProcessing(file: Blob): Promise<void> {
    this.processing.set(true);
    try {
      const result = await processDocumentImage(file, {
        maxWidth: 1200,
        quality: 0.75,
        filter: 'grayscale(100%) contrast(1.35) brightness(1.05)',
      });
      this.processedImage.set(result);
      const url = URL.createObjectURL(result.blob);
      this.activeObjectUrl = url;
      this.previewUrl.set(url);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'No se pudo procesar la imagen.',
      );
    } finally {
      this.processing.set(false);
    }
  }

  private revokePreviewUrl(): void {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    this.previewUrl.set(null);
  }
}
