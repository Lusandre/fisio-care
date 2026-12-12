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
  lucideCreditCard,
  lucideReceipt,
  lucideWallet,
  lucideX,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { AuthService } from '../../core/auth/auth.service';
import { BudgetService } from '../../services/budget.service';
import { ClinicStateService } from '../../services/clinic-state.service';
import {
  CashierPaymentFormComponent,
  CashierSubmitPayload,
} from './components/cashier-payment-form/cashier-payment-form.component';
import { CashierPaymentsTableComponent } from './components/cashier-payments-table/cashier-payments-table.component';
import { CashierSummaryCardsComponent } from './components/cashier-summary-cards/cashier-summary-cards.component';

type CashierMobileTab = 'form' | 'table';

@Component({
  selector: 'app-cashier',
  imports: [
    NgIcon,
    HlmButtonImports,
    CashierSummaryCardsComponent,
    CashierPaymentFormComponent,
    CashierPaymentsTableComponent,
  ],
  providers: [
    provideIcons({
      lucideWallet,
      lucideCheckCircle2,
      lucideAlertCircle,
      lucideX,
      lucideCreditCard,
      lucideReceipt,
    }),
  ],
  templateUrl: './cashier.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashierComponent {
  readonly state = inject(ClinicStateService);
  readonly budgetService = inject(BudgetService);
  private readonly auth = inject(AuthService);

  readonly mobileTab = signal<CashierMobileTab>('form');
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  readonly canEditBcv = computed(() => {
    const role = this.auth.role();
    return role === 'admin' || role === 'recepcion';
  });

  readonly handlePaymentSubmit = async (
    payload: CashierSubmitPayload,
  ): Promise<boolean> => {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    try {
      await this.state.addPayment(payload);
      this.successMessage.set(
        `Cobro registrado: ${payload.concept} ($${payload.amountUsd.toFixed(2)} / Bs ${payload.amountBs.toFixed(2)}).`,
      );
      return true;
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error ? err.message : 'No se pudo registrar el cobro.',
      );
      return false;
    }
  };

  onUpdateBcvRate(newRate: number): void {
    void this.state.updateManualBcvRate(newRate);
  }

  dismissFeedback(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
