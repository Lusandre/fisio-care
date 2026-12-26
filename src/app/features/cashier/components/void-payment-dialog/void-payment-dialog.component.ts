import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { PaymentRecord } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';

export interface VoidPaymentDialogContext {
  payment: PaymentRecord;
  patientName: string;
}

export interface VoidPaymentDialogResult {
  voided: boolean;
}

@Component({
  selector: 'app-void-payment-dialog',
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    HlmDialogImports,
    HlmFieldImports,
    HlmInput,
    HlmButton,
    HlmSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './void-payment-dialog.component.html',
})
export class VoidPaymentDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly state = inject(ClinicStateService);
  private readonly dialogRef = inject<BrnDialogRef<VoidPaymentDialogResult>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<VoidPaymentDialogContext>();

  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    reason: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(240)]],
  });

  protected formatEsDate(iso: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
    return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
  }

  protected hasReasonError(): boolean {
    const ctrl = this.form.controls.reason;
    return ctrl.invalid && (ctrl.touched || this.submitted());
  }

  protected cancel(): void {
    if (this.saving()) return;
    this.dialogRef.close({ voided: false });
  }

  protected async confirm(): Promise<void> {
    if (this.saving()) return;
    this.submitted.set(true);
    this.errorMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    try {
      const result = await this.state.voidPayment(
        this.ctx.payment.id,
        this.form.controls.reason.value,
      );
      if (!result.ok) {
        this.errorMessage.set(result.error ?? 'No se pudo anular el cobro.');
        return;
      }
      this.dialogRef.close({ voided: true });
    } finally {
      this.saving.set(false);
    }
  }
}
