import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideDownload,
  lucideExternalLink,
  lucideRefreshCw,
  lucideRotateCw,
  lucideZoomIn,
} from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import {
  PATIENT_DOCUMENT_CATEGORIES,
  PatientDocument,
} from '../../../../models/patient-document.models';
import { PatientDocumentsService } from '../../../../services/patient-documents.service';
import { formatFileSize } from '../../../../shared/utils/image-document-processor';
import { mimeTypeToExtension } from '../../patients.utils';

export interface PatientDocumentViewerDialogContext {
  document: PatientDocument;
}

const ZOOM_STEPS: readonly ('fit' | number)[] = ['fit', 100, 150, 200];

@Component({
  selector: 'app-patient-document-viewer-dialog',
  imports: [HlmDialogImports, HlmButton, HlmBadgeImports, HlmSpinner, NgIcon],
  providers: [
    provideIcons({
      lucideZoomIn,
      lucideRefreshCw,
      lucideRotateCw,
      lucideDownload,
      lucideExternalLink,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full min-w-0',
    '(keydown)': 'onKeydown($event)',
  },
  templateUrl: './patient-document-viewer-dialog.component.html',
})
export class PatientDocumentViewerDialogComponent implements OnInit {
  private readonly documentsService = inject(PatientDocumentsService);
  private readonly dialogRef = inject<BrnDialogRef<void>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<PatientDocumentViewerDialogContext>();

  protected readonly zoomPercent = signal<'fit' | number>('fit');
  protected readonly rotationDeg = signal<number>(0);
  protected readonly signedUrl = signal<string | null>(
    this.documentsService.getCachedSignedUrl(this.ctx.document.storagePath),
  );
  protected readonly rotatedDataUrl = signal<string | null>(null);
  protected readonly loadingUrl = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly viewAnnouncement = signal<string>('');

  protected readonly isImage = computed(() =>
    this.ctx.document.mimeType.startsWith('image/'),
  );
  protected readonly displayImageUrl = computed(
    () => this.rotatedDataUrl() ?? this.signedUrl(),
  );
  protected readonly isTransformed = computed(
    () => this.zoomPercent() !== 'fit' || this.rotationDeg() !== 0,
  );
  protected readonly downloadFilename = computed(
    () => `${this.ctx.document.title}.${mimeTypeToExtension(this.ctx.document.mimeType)}`,
  );
  protected readonly categoryLabel = computed(
    () =>
      PATIENT_DOCUMENT_CATEGORIES.find((c) => c.id === this.ctx.document.category)?.label ??
      this.ctx.document.category,
  );
  protected readonly formattedSize = computed(() =>
    formatFileSize(this.ctx.document.fileSizeBytes),
  );

  ngOnInit(): void {
    if (!this.signedUrl()) {
      void this.loadUrl();
    }
  }

  protected async loadUrl(): Promise<void> {
    this.loadingUrl.set(true);
    this.errorMessage.set(null);
    this.rotatedDataUrl.set(null);
    try {
      const url = await this.documentsService.resolveSignedUrl(this.ctx.document.storagePath);
      this.signedUrl.set(url);
      if (!url) {
        this.errorMessage.set(
          'No se pudo cargar la vista previa del documento. Verifica tu conexión e intenta nuevamente.',
        );
      }
    } catch {
      this.signedUrl.set(null);
      this.errorMessage.set(
        'Error de conexión al cargar el documento. Verifica tu Wi-Fi e intenta nuevamente.',
      );
    } finally {
      this.loadingUrl.set(false);
    }
  }

  protected setZoom(mode: 'fit' | number): void {
    this.zoomPercent.set(mode);
    this.viewAnnouncement.set(mode === 'fit' ? 'Zoom ajustado a pantalla.' : `Zoom al ${mode}%.`);
  }

  protected async rotateRight(): Promise<void> {
    const nextDeg = (this.rotationDeg() + 90) % 360;
    this.rotationDeg.set(nextDeg);
    this.viewAnnouncement.set(`Imagen rotada a ${nextDeg} grados.`);

    const src = this.signedUrl();
    if (!src || nextDeg === 0) {
      this.rotatedDataUrl.set(null);
      return;
    }

    try {
      const dataUrl = await this.renderRotatedImage(src, nextDeg);
      if (this.rotationDeg() === nextDeg) {
        this.rotatedDataUrl.set(dataUrl);
      }
    } catch {
      // Fallback: keep null so CSS transform is applied if CORS blocks canvas readback
      this.rotatedDataUrl.set(null);
    }
  }

  protected resetView(): void {
    this.zoomPercent.set('fit');
    this.rotationDeg.set(0);
    this.rotatedDataUrl.set(null);
    this.viewAnnouncement.set('Vista restablecida.');
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!this.isImage() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '+' || event.key === '=') {
      const idx = ZOOM_STEPS.indexOf(this.zoomPercent());
      if (idx >= 0 && idx < ZOOM_STEPS.length - 1) {
        event.preventDefault();
        this.setZoom(ZOOM_STEPS[idx + 1]);
      }
    } else if (event.key === '-') {
      const idx = ZOOM_STEPS.indexOf(this.zoomPercent());
      if (idx > 0) {
        event.preventDefault();
        this.setZoom(ZOOM_STEPS[idx - 1]);
      }
    } else if (event.key === '0') {
      event.preventDefault();
      this.resetView();
    } else if (event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      void this.rotateRight();
    }
  }

  protected close(): void {
    this.dialogRef.close();
  }

  private renderRotatedImage(url: string, deg: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const swap = deg === 90 || deg === 270;
        const canvas = document.createElement('canvas');
        canvas.width = swap ? img.naturalHeight : img.naturalWidth;
        canvas.height = swap ? img.naturalWidth : img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((deg * Math.PI) / 180);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        resolve(canvas.toDataURL('image/webp', 0.9));
      };
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = url;
    });
  }
}
