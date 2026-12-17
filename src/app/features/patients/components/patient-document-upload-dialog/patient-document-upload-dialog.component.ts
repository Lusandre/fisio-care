import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideCamera,
  lucideFileText,
  lucideRotateCcw,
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
  mode: 'file' | 'camera';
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
      lucideCamera,
      lucideUpload,
      lucideRotateCcw,
      lucideFileText,
      lucideAlertCircle,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full min-w-0',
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

  private readonly videoRef = viewChild<ElementRef<HTMLVideoElement>>('cameraVideo');

  protected readonly categories = PATIENT_DOCUMENT_CATEGORIES;
  protected readonly submitted = signal(false);
  protected readonly processing = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly cameraActive = signal(false);
  protected readonly cameraError = signal<string | null>(null);
  protected readonly processedImage = signal<ProcessedDocumentImage | null>(null);
  protected readonly pdfFile = signal<File | null>(null);
  protected readonly previewUrl = signal<string | null>(null);

  private activeStream: MediaStream | null = null;
  private activeObjectUrl: string | null = null;

  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(120)]],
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
      this.stopCamera();
      this.revokePreviewUrl();
    });
  }

  ngOnInit(): void {
    if (this.ctx.mode === 'file' && this.ctx.initialFile) {
      void this.handleSelectedFile(this.ctx.initialFile);
    } else if (this.ctx.mode === 'camera') {
      void this.startCamera();
    }
  }

  protected async handleFileInput(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (input) input.value = '';
    if (!file) return;
    this.stopCamera();
    await this.handleSelectedFile(file);
  }

  protected async handleSelectedFile(file: File): Promise<void> {
    this.errorMessage.set(null);
    this.cameraError.set(null);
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

  protected async startCamera(): Promise<void> {
    this.cameraError.set(null);
    this.errorMessage.set(null);
    this.processedImage.set(null);
    this.pdfFile.set(null);
    this.revokePreviewUrl();
    this.stopCamera();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      this.cameraError.set(
        'Tu navegador no permite acceso directo a la cámara aquí. Usa el botón de abajo para tomar o elegir una foto.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      this.activeStream = stream;
      this.cameraActive.set(true);

      queueMicrotask(() => {
        const video = this.videoRef()?.nativeElement;
        if (video) {
          video.srcObject = stream;
          void video.play().catch(() => undefined);
        }
      });
    } catch {
      this.cameraError.set(
        'No se pudo abrir la cámara (permiso denegado o cámara no disponible). Puedes usar el botón alternativo para capturar o subir una foto.',
      );
    }
  }

  protected async captureFromCamera(): Promise<void> {
    const video = this.videoRef()?.nativeElement;
    if (!video || !video.videoWidth || !video.videoHeight) {
      this.errorMessage.set('La cámara aún no está lista para capturar.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.errorMessage.set('No se pudo capturar el fotograma de la cámara.');
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rawBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92),
    );
    if (!rawBlob) {
      this.errorMessage.set('Error al capturar la imagen de la cámara.');
      return;
    }

    this.stopCamera();

    if (!this.form.controls.title.value.trim()) {
      this.form.controls.title.setValue('Foto de récipe / documento');
    }

    await this.runCanvasProcessing(rawBlob);
  }

  protected retakePhoto(): void {
    this.processedImage.set(null);
    this.revokePreviewUrl();
    void this.startCamera();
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
    this.submitted.set(true);
    this.errorMessage.set(null);
    this.form.markAllAsTouched();

    if (!this.hasReadyPayload()) {
      this.errorMessage.set('Primero captura o selecciona una foto o archivo PDF.');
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
    } finally {
      this.saving.set(false);
    }
  }

  protected cancel(): void {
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

  private stopCamera(): void {
    if (this.activeStream) {
      for (const track of this.activeStream.getTracks()) {
        track.stop();
      }
      this.activeStream = null;
    }
    this.cameraActive.set(false);
  }

  private revokePreviewUrl(): void {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    this.previewUrl.set(null);
  }
}
