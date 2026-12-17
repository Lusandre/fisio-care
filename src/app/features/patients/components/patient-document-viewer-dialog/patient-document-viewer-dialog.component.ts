import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideDownload,
  lucideExternalLink,
  lucideZoomIn,
  lucideZoomOut,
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

export interface PatientDocumentViewerDialogContext {
  document: PatientDocument;
}

@Component({
  selector: 'app-patient-document-viewer-dialog',
  imports: [HlmDialogImports, HlmButton, HlmBadgeImports, HlmSpinner, NgIcon],
  providers: [
    provideIcons({
      lucideZoomIn,
      lucideZoomOut,
      lucideDownload,
      lucideExternalLink,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full min-w-0',
  },
  templateUrl: './patient-document-viewer-dialog.component.html',
})
export class PatientDocumentViewerDialogComponent implements OnInit {
  private readonly documentsService = inject(PatientDocumentsService);
  private readonly dialogRef = inject<BrnDialogRef<void>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<PatientDocumentViewerDialogContext>();

  protected readonly zoomPercent = signal<'fit' | number>('fit');
  protected readonly signedUrl = signal<string | null>(
    this.documentsService.getCachedSignedUrl(this.ctx.document.storagePath),
  );
  protected readonly loadingUrl = signal(false);

  protected readonly isImage = computed(() =>
    this.ctx.document.mimeType.startsWith('image/'),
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
    try {
      const url = await this.documentsService.resolveSignedUrl(this.ctx.document.storagePath);
      this.signedUrl.set(url);
    } finally {
      this.loadingUrl.set(false);
    }
  }

  protected setZoom(mode: 'fit' | number): void {
    this.zoomPercent.set(mode);
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
