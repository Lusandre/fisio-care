import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideCheckCheck,
  lucideCopy,
  lucideMessageCircle,
} from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';

export interface MessagePreviewDialogContext {
  templateName: string;
  recipientLabel: string;
  recipientSublabel?: string;
  message: string;
  whatsAppUrl?: string | null;
  isSample?: boolean;
}

@Component({
  selector: 'app-message-preview-dialog',
  imports: [HlmDialogImports, HlmButton, HlmBadgeImports, NgIcon],
  providers: [
    provideIcons({
      lucideMessageCircle,
      lucideCopy,
      lucideCheck,
      lucideCheckCheck,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full min-w-0',
  },
  templateUrl: './message-preview-dialog.component.html',
})
export class MessagePreviewDialogComponent {
  protected readonly ctx = injectBrnDialogContext<MessagePreviewDialogContext>();
  private readonly dialogRef = inject<BrnDialogRef<void>>(BrnDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private copyTimerId: ReturnType<typeof setTimeout> | null = null;

  protected readonly copied = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copyTimerId) clearTimeout(this.copyTimerId);
    });
  }

  protected async copyMessage(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.ctx.message);
      this.copied.set(true);
      if (this.copyTimerId) clearTimeout(this.copyTimerId);
      this.copyTimerId = setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // Ignorar si el portapapeles no está disponible
    }
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
