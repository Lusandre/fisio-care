import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideCheckCircle2,
  lucideCreditCard,
  lucideFileSpreadsheet,
  lucideReceipt,
  lucideWallet,
  lucideX,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { AuthService } from '../../core/auth/auth.service';
import { toFriendlyNetworkError } from '../../core/network/network-status.service';
import { PaymentRecord } from '../../models/clinic.models';
import { BudgetService } from '../../services/budget.service';
import { ClinicStateService } from '../../services/clinic-state.service';
import { CashierClosingDialogComponent } from './components/cashier-closing-dialog/cashier-closing-dialog.component';
import {
  CashierPaymentFormComponent,
  CashierSubmitPayload,
} from './components/cashier-payment-form/cashier-payment-form.component';
import { CashierPaymentsTableComponent } from './components/cashier-payments-table/cashier-payments-table.component';
import { CashierSummaryCardsComponent } from './components/cashier-summary-cards/cashier-summary-cards.component';
import {
  VoidPaymentDialogComponent,
  VoidPaymentDialogContext,
  VoidPaymentDialogResult,
} from './components/void-payment-dialog/void-payment-dialog.component';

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
      lucideFileSpreadsheet,
    }),
  ],
  templateUrl: './cashier.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashierComponent {
  readonly state = inject(ClinicStateService);
  readonly budgetService = inject(BudgetService);
  private readonly auth = inject(AuthService);
  private readonly dialogService = inject(HlmDialogService);
  private readonly route = inject(ActivatedRoute);

  readonly initialPatientId = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('patientId'))),
    { initialValue: this.route.snapshot.queryParamMap.get('patientId') },
  );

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
      let reactivatedSuffix = '';
      if (payload.reactivatePatient && this.state.readmitPatient) {
        const readmit = await this.state.readmitPatient({
          patientId: payload.patientId,
          reason: `Nuevo ingreso (${payload.concept})`,
        });
        if (readmit.ok) {
          reactivatedSuffix = ' · Paciente reactivado';
        }
      }
      this.successMessage.set(
        `Cobro registrado: ${payload.concept} ($${payload.amountUsd.toFixed(2)} / Bs ${payload.amountBs.toFixed(2)})${reactivatedSuffix}.`,
      );
      return true;
    } catch (err) {
      this.errorMessage.set(
        toFriendlyNetworkError(err, 'No se pudo registrar el cobro.'),
      );
      return false;
    }
  };

  readonly handleSaveBcvRate = async (newRate: number): Promise<boolean> => {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    try {
      const ok = await this.state.updateManualBcvRate(newRate);
      if (ok) {
        this.successMessage.set(`Tasa BCV actualizada a ${newRate.toFixed(2)} Bs/USD.`);
        return true;
      }
      this.errorMessage.set('No se pudo actualizar la tasa BCV. Intenta nuevamente.');
      return false;
    } catch (err) {
      this.errorMessage.set(
        toFriendlyNetworkError(err, 'No se pudo actualizar la tasa BCV.'),
      );
      return false;
    }
  };

  openClosingDialog(): void {
    this.dialogService.open(CashierClosingDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-2xl max-h-[90dvh] overflow-y-auto [scrollbar-gutter:stable] p-4 sm:p-6',
    });
  }

  openVoidDialog(payment: PaymentRecord): void {
    const patientName =
      this.state.getPatientById(payment.patientId)?.fullName ?? 'Paciente';
    const ref = this.dialogService.open<
      VoidPaymentDialogResult,
      VoidPaymentDialogContext
    >(VoidPaymentDialogComponent, {
      context: { payment, patientName },
      contentClass: 'w-[calc(100vw-1.5rem)] max-w-md p-4 sm:p-6',
    });

    ref.closed$.subscribe((result) => {
      if (result?.voided) {
        this.errorMessage.set(null);
        this.successMessage.set(
          `Cobro anulado correctamente (${patientName} · $${payment.amountUsd.toFixed(2)}).`,
        );
      }
    });
  }

  dismissFeedback(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
