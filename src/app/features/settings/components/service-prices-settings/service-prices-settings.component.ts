import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideCheckCircle2,
  lucideDollarSign,
  lucidePencil,
  lucidePlus,
  lucideRefreshCw,
  lucideSave,
  lucideSparkles,
  lucideTrash2,
  lucideWifiOff,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import {
  ServicePrice,
  ServicePriceCategory,
} from '../../../../models/service-price.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { ServicePriceService } from '../../../../services/service-price.service';
import {
  ServicePriceDialogComponent,
  ServicePriceDialogContext,
  ServicePriceDialogResult,
} from '../service-price-dialog/service-price-dialog.component';

type CategoryFilter = 'all' | ServicePriceCategory;
type RowActionType = 'price' | 'toggle' | 'delete';

const SERVICE_PRICE_DIALOG_CLASS =
  'w-[calc(100vw-1.5rem)] max-w-[540px] max-h-[90dvh] overflow-y-auto [scrollbar-gutter:stable] p-4 sm:p-6';

@Component({
  selector: 'app-service-prices-settings',
  imports: [
    DecimalPipe,
    HlmCardImports,
    HlmButton,
    HlmBadgeImports,
    HlmFieldImports,
    HlmInput,
    HlmSwitch,
    HlmSpinner,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucidePlus,
      lucideSave,
      lucidePencil,
      lucideTrash2,
      lucideDollarSign,
      lucideSparkles,
      lucideCheckCircle2,
      lucideAlertCircle,
      lucideRefreshCw,
      lucideWifiOff,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './service-prices-settings.component.html',
})
export class ServicePricesSettingsComponent {
  private readonly dialogService = inject(HlmDialogService);
  private readonly clinicState = inject(ClinicStateService);
  protected readonly servicePriceService = inject(ServicePriceService);

  protected readonly bcvRate = this.clinicState.bcvRate;
  protected readonly categoryFilter = signal<CategoryFilter>('all');
  protected readonly priceDrafts = signal<Record<string, string>>({});
  protected readonly priceErrors = signal<Record<string, string>>({});
  protected readonly confirmDeleteId = signal<string | null>(null);
  protected readonly feedbackMessage = signal<string | null>(null);
  protected readonly activeActions = signal<Record<string, RowActionType>>({});

  protected readonly filteredServices = computed(() => {
    const filter = this.categoryFilter();
    const list = this.servicePriceService.services();
    if (filter === 'all') return list;
    return list.filter((svc) => svc.category === filter);
  });

  protected setFilter(filter: CategoryFilter): void {
    this.categoryFilter.set(filter);
  }

  protected isRowBusy(id: string): boolean {
    return (
      Boolean(this.activeActions()[id]) ||
      this.servicePriceService.savingId() === id
    );
  }

  protected isRowAction(id: string, action: RowActionType): boolean {
    return this.activeActions()[id] === action;
  }

  protected getDraftPriceString(svc: ServicePrice): string {
    const draft = this.priceDrafts()[svc.id];
    return draft !== undefined ? draft : svc.priceUsd.toFixed(2);
  }

  protected getDraftPriceNumber(svc: ServicePrice): number {
    const raw = this.getDraftPriceString(svc).trim();
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }

  protected isPriceDirty(svc: ServicePrice): boolean {
    const raw = this.priceDrafts()[svc.id];
    if (raw === undefined) return false;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return true;
    return Math.abs(parsed - svc.priceUsd) > 0.001;
  }

  protected onPriceInput(svc: ServicePrice, value: string): void {
    this.priceDrafts.update((prev) => ({ ...prev, [svc.id]: value }));
    this.priceErrors.update((prev) => {
      if (!prev[svc.id]) return prev;
      const next = { ...prev };
      delete next[svc.id];
      return next;
    });
    this.feedbackMessage.set(null);
  }

  protected async saveInlinePrice(svc: ServicePrice): Promise<void> {
    if (this.isRowBusy(svc.id)) return;
    this.feedbackMessage.set(null);
    const raw = this.getDraftPriceString(svc).trim();
    const parsed = Number(raw);

    if (!raw || !Number.isFinite(parsed) || parsed < 0 || parsed > 100000) {
      this.priceErrors.update((prev) => ({
        ...prev,
        [svc.id]: 'Ingresa un precio válido entre 0 y 100,000 USD.',
      }));
      return;
    }

    this.setRowAction(svc.id, 'price');
    try {
      const ok = await this.servicePriceService.saveServicePrice(svc.id, {
        name: svc.name,
        category: svc.category,
        description: svc.description,
        priceUsd: Number(parsed.toFixed(2)),
        isSeparateFromConventional: svc.isSeparateFromConventional,
        isActive: svc.isActive,
      });

      if (ok) {
        this.priceDrafts.update((prev) => {
          const next = { ...prev };
          delete next[svc.id];
          return next;
        });
        this.feedbackMessage.set(`Precio de "${svc.name}" actualizado a $${parsed.toFixed(2)}.`);
      }
    } finally {
      this.clearRowAction(svc.id);
    }
  }

  protected async toggleActive(svc: ServicePrice, isActive: boolean): Promise<void> {
    if (this.isRowBusy(svc.id)) return;
    this.feedbackMessage.set(null);
    this.setRowAction(svc.id, 'toggle');
    try {
      const ok = await this.servicePriceService.saveServicePrice(svc.id, {
        name: svc.name,
        category: svc.category,
        description: svc.description,
        priceUsd: svc.priceUsd,
        isSeparateFromConventional: svc.isSeparateFromConventional,
        isActive,
      });
      if (ok) {
        this.feedbackMessage.set(
          `"${svc.name}" marcado como ${isActive ? 'activo' : 'inactivo'}.`,
        );
      }
    } finally {
      this.clearRowAction(svc.id);
    }
  }

  protected openCreateDialog(): void {
    this.feedbackMessage.set(null);
    const ref = this.dialogService.open(ServicePriceDialogComponent, {
      context: undefined,
      contentClass: SERVICE_PRICE_DIALOG_CLASS,
    });

    ref.closed$.subscribe((raw) => {
      const result = raw as ServicePriceDialogResult | undefined;
      if (result?.saved) {
        this.feedbackMessage.set(
          `Servicio "${result.saved.name}" creado con tarifa $${result.saved.priceUsd.toFixed(2)}.`,
        );
      }
    });
  }

  protected openEditDialog(svc: ServicePrice): void {
    this.feedbackMessage.set(null);
    const ref = this.dialogService.open(ServicePriceDialogComponent, {
      context: { service: svc } satisfies ServicePriceDialogContext,
      contentClass: SERVICE_PRICE_DIALOG_CLASS,
    });

    ref.closed$.subscribe((raw) => {
      const result = raw as ServicePriceDialogResult | undefined;
      if (result?.saved) {
        this.priceDrafts.update((prev) => {
          const next = { ...prev };
          delete next[svc.id];
          return next;
        });
        this.feedbackMessage.set(`"${result.saved.name}" actualizado correctamente.`);
      }
    });
  }

  protected requestDelete(id: string): void {
    this.confirmDeleteId.set(id);
  }

  protected cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  protected async confirmDelete(svc: ServicePrice): Promise<void> {
    if (this.isRowBusy(svc.id)) return;
    this.feedbackMessage.set(null);
    this.setRowAction(svc.id, 'delete');
    try {
      const ok = await this.servicePriceService.deleteServicePrice(svc.id);
      if (ok) {
        this.confirmDeleteId.set(null);
        this.feedbackMessage.set(`"${svc.name}" eliminado.`);
      }
    } finally {
      this.clearRowAction(svc.id);
    }
  }

  protected retryReload(): void {
    this.feedbackMessage.set(null);
    void this.servicePriceService.reload();
  }

  protected dismissFeedback(): void {
    this.feedbackMessage.set(null);
  }

  private setRowAction(id: string, action: RowActionType): void {
    this.activeActions.update((prev) => ({ ...prev, [id]: action }));
  }

  private clearRowAction(id: string): void {
    this.activeActions.update((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }
}
