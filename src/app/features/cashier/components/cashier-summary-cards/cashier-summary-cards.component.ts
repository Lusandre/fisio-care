import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideActivity,
  lucideBanknote,
  lucideCoins,
  lucideDollarSign,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { ExchangeRateSource } from '../../../../models/clinic.models';

@Component({
  selector: 'app-cashier-summary-cards',
  imports: [DecimalPipe, DatePipe, NgIcon, HlmCardImports, HlmBadgeImports, HlmInput],
  providers: [
    provideIcons({
      lucideDollarSign,
      lucideBanknote,
      lucideActivity,
      lucideCoins,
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

  readonly updateBcvRate = output<number>();

  readonly bcvDraft = linkedSignal(() => this.bcvRate());

  onRateInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(val)) {
      this.bcvDraft.set(val);
    }
  }

  commitRate(): void {
    if (!this.canEditBcv()) return;
    const parsed = Number(this.bcvDraft());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      this.bcvDraft.set(this.bcvRate());
      return;
    }
    if (parsed !== this.bcvRate()) {
      this.updateBcvRate.emit(parsed);
    }
  }
}
