import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import {
  ServicePrice,
  ServicePriceCategory,
} from '../../../../models/service-price.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { ServicePriceService } from '../../../../services/service-price.service';

export interface ServicePriceDialogContext {
  service?: ServicePrice;
}

export interface ServicePriceDialogResult {
  saved?: ServicePrice;
}

@Component({
  selector: 'app-service-price-dialog',
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    HlmDialogImports,
    HlmFieldImports,
    HlmInput,
    HlmSelectImports,
    HlmSwitch,
    HlmButton,
    HlmSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full min-w-0',
  },
  templateUrl: './service-price-dialog.component.html',
})
export class ServicePriceDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly servicePriceService = inject(ServicePriceService);
  private readonly clinicState = inject(ClinicStateService);
  private readonly dialogRef = inject<BrnDialogRef<ServicePriceDialogResult>>(BrnDialogRef);
  private readonly context = injectBrnDialogContext<ServicePriceDialogContext | undefined>({
    optional: true,
  });

  protected readonly editingService = this.context?.service ?? null;
  protected readonly isEditing = Boolean(this.editingService);

  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly bcvRate = this.clinicState.bcvRate;

  protected readonly form = this.fb.nonNullable.group({
    name: [
      this.editingService?.name ?? '',
      [Validators.required, Validators.pattern(/\S/), Validators.maxLength(90)],
    ],
    category: [
      (this.editingService?.category ?? 'sesion') as ServicePriceCategory,
      [Validators.required],
    ],
    description: [
      this.editingService?.description ?? '',
      [Validators.maxLength(200)],
    ],
    priceUsd: [
      this.editingService?.priceUsd ?? 30,
      [Validators.required, Validators.min(0), Validators.max(100000)],
    ],
    isSeparateFromConventional: [
      this.editingService?.isSeparateFromConventional ?? false,
    ],
    isActive: [this.editingService?.isActive ?? true],
  });

  private readonly priceValue = toSignal(this.form.controls.priceUsd.valueChanges, {
    initialValue: this.form.controls.priceUsd.value,
  });

  protected readonly equivalentBs = computed(() => {
    const usd = Number(this.priceValue());
    if (!Number.isFinite(usd) || usd < 0) return 0;
    return usd * this.bcvRate();
  });

  protected readonly categoryItemToString = (category: ServicePriceCategory): string =>
    category === 'sesion' ? 'Sesión de fisioterapia' : 'Tratamiento / sesión adicional';

  protected onCategoryChange(
    value: ServicePriceCategory | ServicePriceCategory[] | null | undefined,
  ): void {
    const next = Array.isArray(value) ? value[0] : value;
    if (next) {
      this.form.controls.category.setValue(next);
      if (!this.isEditing) {
        this.form.controls.isSeparateFromConventional.setValue(next === 'adicional');
      }
    }
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.submitError.set(null);
    this.form.markAllAsTouched();

    if (this.form.invalid) {
      return;
    }

    const raw = this.form.getRawValue();
    const roundedPrice = Number(Number(raw.priceUsd).toFixed(2));
    this.saving.set(true);

    try {
      if (this.editingService) {
        const ok = await this.servicePriceService.saveServicePrice(this.editingService.id, {
          name: raw.name.trim(),
          category: raw.category,
          description: raw.description.trim(),
          priceUsd: roundedPrice,
          isSeparateFromConventional: raw.isSeparateFromConventional,
          isActive: raw.isActive,
        });
        if (!ok) {
          this.submitError.set(
            this.servicePriceService.errorMessage() ??
              'No se pudo actualizar la sesión o servicio.',
          );
          return;
        }
        const updated = this.servicePriceService
          .services()
          .find((svc) => svc.id === this.editingService?.id);
        this.dialogRef.close({ saved: updated });
      } else {
        const created = await this.servicePriceService.createServicePrice({
          name: raw.name.trim(),
          category: raw.category,
          description: raw.description.trim(),
          priceUsd: roundedPrice,
          isSeparateFromConventional: raw.isSeparateFromConventional,
          isActive: raw.isActive,
        });
        if (!created) {
          this.submitError.set(
            this.servicePriceService.errorMessage() ??
              'No se pudo crear la sesión o servicio.',
          );
          return;
        }
        this.dialogRef.close({ saved: created });
      }
    } finally {
      this.saving.set(false);
    }
  }

  protected cancel(): void {
    this.dialogRef.close();
  }
}
