import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideActivity,
  lucideBanknote,
  lucideCheck,
  lucideCoins,
  lucideDollarSign,
  lucidePencil,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { ExchangeRateSource } from '../../../../models/clinic.models';

@Component({
  selector: 'app-cashier-summary-cards',
  imports: [
    DecimalPipe,
    DatePipe,
    NgIcon,
    HlmCardImports,
    HlmBadgeImports,
    HlmButton,
    HlmInput,
    HlmSpinner,
  ],
  providers: [
    provideIcons({
      lucideDollarSign,
      lucideBanknote,
      lucideActivity,
      lucideCoins,
      lucidePencil,
      lucideCheck,
      lucideX,
    }),
  ],
  templateUrl: './cashier-summary-cards.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashierSummaryCardsComponent {
  readonly usdTotal = input.required<number>();
  readonly bsTotal = input.required<number>();
  readonly movementsCount = input.required<number>();
  readonly todayIso = input.required<string>();
  readonly bcvRate = input.required<number>();
  readonly bcvSource = input.required<ExchangeRateSource>();
  readonly bcvUpdatedAt = input<string | null>(null);
  readonly canEditBcv = input<boolean>(false);
  readonly saveBcvRate = input.required<(newRate: number) => Promise<boolean>>();

  readonly editingBcv = signal(false);
  readonly savingBcv = signal(false);
  readonly bcvDraft = signal<string>('');

  readonly formattedToday = computed(() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((this.todayIso() ?? '').trim());
    return m ? `${m[3]}/${m[2]}/${m[1]}` : this.todayIso();
  });

  startEditingBcv(): void {
    if (!this.canEditBcv() || this.savingBcv()) return;
    this.bcvDraft.set(this.bcvRate().toFixed(2));
    this.editingBcv.set(true);
  }

  cancelEditingBcv(): void {
    if (this.savingBcv()) return;
    this.editingBcv.set(false);
    this.bcvDraft.set(this.bcvRate().toFixed(2));
  }

  onRateInput(event: Event): void {
    this.bcvDraft.set((event.target as HTMLInputElement).value);
  }

  async commitRate(): Promise<void> {
    if (!this.canEditBcv() || this.savingBcv()) return;
    const parsed = Number(this.bcvDraft());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      this.bcvDraft.set(this.bcvRate().toFixed(2));
      this.editingBcv.set(false);
      return;
    }
    if (Math.abs(parsed - this.bcvRate()) < 0.0001) {
      this.editingBcv.set(false);
      return;
    }

    this.savingBcv.set(true);
    try {
      const ok = await this.saveBcvRate()(parsed);
      if (ok) {
        this.editingBcv.set(false);
      } else {
        this.bcvDraft.set(this.bcvRate().toFixed(2));
      }
    } finally {
      this.savingBcv.set(false);
    }
  }
}
