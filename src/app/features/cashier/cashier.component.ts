import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ClinicStateService } from '../../services/clinic-state.service';

type ConceptType = 'Cita individual' | 'Paquete 10 sesiones';

@Component({
  selector: 'app-cashier',
  imports: [FormsModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cashier.component.html',
})
export class CashierComponent {
  protected readonly state = inject(ClinicStateService);

  protected readonly selectedPatientId = signal(this.state.patients()[0]?.id ?? '');
  protected readonly conceptType = signal<ConceptType>('Cita individual');
  protected readonly selectedMethodId = signal(this.state.paymentMethods[0].id);
  protected readonly reference = signal('');
  protected readonly paymentError = signal<string | null>(null);
  protected readonly paymentSuccess = signal(false);

  // linkedSignal: actualiza automáticamente el monto base al cambiar entre Cita vs Paquete,
  // pero permite editarlo manualmente.
  protected readonly amountUsd = linkedSignal<ConceptType, number>({
    source: this.conceptType,
    computation: (type) => (type === 'Paquete 10 sesiones' ? 260 : 35),
  });

  // linkedSignal: recalcula en tiempo real el monto en Bs ante cambios en amountUsd o bcvRate.
  protected readonly amountBs = linkedSignal({
    source: () => ({ usd: this.amountUsd(), rate: this.state.bcvRate() }),
    computation: ({ usd, rate }) => Number((Math.max(0, usd) * rate).toFixed(2)),
  });

  protected readonly selectedMethod = computed(
    () =>
      this.state.paymentMethods.find((m) => m.id === this.selectedMethodId()) ??
      this.state.paymentMethods[0],
  );

  protected onBcvRateChange(value: number): void {
    this.state.setBcvRate(Number(value));
  }

  protected submitPayment(): void {
    this.paymentError.set(null);
    const method = this.selectedMethod();
    const usd = Number(this.amountUsd());

    if (!Number.isFinite(usd) || usd <= 0) {
      this.paymentError.set('Ingresa un monto en USD válido.');
      return;
    }

    if (method.requiresReference && !this.reference().trim()) {
      this.paymentError.set(
        `El método ${method.name} requiere número de referencia bancaria.`,
      );
      return;
    }

    this.state.addPayment({
      patientId: this.selectedPatientId(),
      concept:
        this.conceptType() === 'Paquete 10 sesiones'
          ? 'Venta Paquete 10 Sesiones'
          : 'Sesión / Consulta individual',
      conceptType: this.conceptType(),
      methodId: method.id,
      methodName: method.name,
      currency: method.currency,
      amountUsd: usd,
      amountBs: this.amountBs(),
      exchangeRate: this.state.bcvRate(),
      reference: method.requiresReference ? this.reference() : undefined,
    });

    this.reference.set('');
    this.paymentSuccess.set(true);
    setTimeout(() => this.paymentSuccess.set(false), 2500);
  }
}
