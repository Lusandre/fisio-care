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
  template: `
    <div class="space-y-6">
      <!-- Header + Tasa BCV -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">
            Caja y Pagos Multimoneda
          </h1>
          <p class="text-sm text-slate-500">
            Cobro de citas o paquetes de 10 sesiones en USD y Bolívares con tasa BCV en tiempo real
          </p>
        </div>

        <div class="flex items-center gap-2.5 rounded-2xl border border-teal-200 bg-white px-4 py-2.5 shadow-xs">
          <label for="bcv-rate" class="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Tasa BCV (Bs/USD):
          </label>
          <input
            id="bcv-rate"
            type="number"
            step="0.01"
            min="1"
            [ngModel]="state.bcvRate()"
            (ngModelChange)="onBcvRateChange($event)"
            class="w-24 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-right text-sm font-bold text-[#0F766E] focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <!-- Cierre de Caja del Día (Cards separadas por divisa real recibida) -->
      <section aria-label="Resumen de cierre de caja del día" class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
          <p class="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            Total Recibido en USD
          </p>
          <p class="mt-2 text-3xl font-bold text-slate-900">
            \${{ state.todayUsdTotal() | number: '1.2-2' }}
          </p>
          <p class="mt-1 text-xs text-slate-500">
            Efectivo USD, Zelle y Binance USDT
          </p>
        </div>

        <div class="rounded-2xl border border-sky-200 bg-white p-5 shadow-xs">
          <p class="text-xs font-semibold uppercase tracking-wide text-sky-700">
            Total Recibido en Bolívares
          </p>
          <p class="mt-2 text-3xl font-bold text-slate-900">
            Bs {{ state.todayBsTotal() | number: '1.2-2' }}
          </p>
          <p class="mt-1 text-xs text-slate-500">
            Pago Móvil, Punto de Venta y Efectivo Bs
          </p>
        </div>

        <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Movimientos del Día
          </p>
          <p class="mt-2 text-3xl font-bold text-[#0F766E]">
            {{ state.todayPayments().length }}
          </p>
          <p class="mt-1 text-xs text-slate-500">
            Fecha operativa: {{ state.todayIso }}
          </p>
        </div>
      </section>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <!-- Registrar Cobro -->
        <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 class="text-base font-bold text-slate-900">Registrar Cobro</h2>
          <p class="text-xs text-slate-500">
            El monto en Bs se recalcula automáticamente con la tasa BCV
          </p>

          <form (ngSubmit)="submitPayment()" class="mt-4 space-y-4">
            <div>
              <label for="pay-patient" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Paciente
              </label>
              <select
                id="pay-patient"
                [ngModel]="selectedPatientId()"
                (ngModelChange)="selectedPatientId.set($event)"
                name="patientId"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
              >
                @for (p of state.patients(); track p.id) {
                  <option [value]="p.id">{{ p.fullName }} ({{ p.cedula }})</option>
                }
              </select>
            </div>

            <div>
              <span class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Concepto de Cobro
              </span>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="conceptType.set('Cita individual')"
                  [class]="
                    conceptType() === 'Cita individual'
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  "
                  class="rounded-xl border px-3 py-2 text-xs font-semibold transition-colors"
                >
                  Cita individual
                </button>
                <button
                  type="button"
                  (click)="conceptType.set('Paquete 10 sesiones')"
                  [class]="
                    conceptType() === 'Paquete 10 sesiones'
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  "
                  class="rounded-xl border px-3 py-2 text-xs font-semibold transition-colors"
                >
                  Paquete 10 sesiones
                </button>
              </div>
            </div>

            <div>
              <label for="pay-method" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Método de Pago
              </label>
              <select
                id="pay-method"
                [ngModel]="selectedMethodId()"
                (ngModelChange)="selectedMethodId.set($event)"
                name="methodId"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
              >
                @for (m of state.paymentMethods; track m.id) {
                  <option [value]="m.id">{{ m.name }} ({{ m.currency }})</option>
                }
              </select>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="pay-usd" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Monto Base (USD)
                </label>
                <input
                  id="pay-usd"
                  type="number"
                  step="0.01"
                  min="1"
                  [ngModel]="amountUsd()"
                  (ngModelChange)="amountUsd.set(+$event)"
                  name="amountUsd"
                  class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <span class="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Equivalente en Bs
                </span>
                <span class="mt-0.5 block text-base font-bold text-[#0F766E]">
                  Bs {{ amountBs() | number: '1.2-2' }}
                </span>
              </div>
            </div>

            <div class="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <span class="text-slate-600">Moneda recibida en caja:</span>
              <span class="font-bold text-slate-900">{{ selectedMethod().currency }}</span>
            </div>

            @if (selectedMethod().requiresReference) {
              <div>
                <label for="pay-ref" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Referencia Bancaria <span class="text-rose-600">*</span>
                </label>
                <input
                  id="pay-ref"
                  type="text"
                  [ngModel]="reference()"
                  (ngModelChange)="reference.set($event)"
                  name="reference"
                  placeholder="Ej. 00481920 / ZL-9921"
                  class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            }

            @if (paymentError()) {
              <p role="alert" class="text-xs font-medium text-rose-700">{{ paymentError() }}</p>
            }

            @if (paymentSuccess()) {
              <p class="text-xs font-semibold text-emerald-700">
                Cobro registrado correctamente en caja.
              </p>
            }

            <button
              type="submit"
              class="w-full rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
            >
              Registrar Cobro ({{ selectedMethod().currency }})
            </button>
          </form>
        </section>

        <!-- Tabla de Movimientos del Día -->
        <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div class="mb-4 flex items-center justify-between">
            <div>
              <h2 class="text-base font-bold text-slate-900">Movimientos del Día</h2>
              <p class="text-xs text-slate-500">Detalle de ingresos registrados hoy</p>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-left text-sm">
              <thead>
                <tr class="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th class="py-2.5 pr-3">Hora</th>
                  <th class="py-2.5 pr-3">Paciente / Concepto</th>
                  <th class="py-2.5 pr-3">Método</th>
                  <th class="py-2.5 pr-3">Ref.</th>
                  <th class="py-2.5 text-right">Recibido</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (pay of state.todayPayments(); track pay.id) {
                  @let patient = state.getPatientById(pay.patientId);
                  <tr class="hover:bg-slate-50/70">
                    <td class="py-3 pr-3 text-xs font-medium text-slate-500 whitespace-nowrap">
                      {{ pay.time }}
                    </td>
                    <td class="py-3 pr-3">
                      <p class="font-semibold text-slate-900">{{ patient?.fullName ?? 'Paciente' }}</p>
                      <p class="text-xs text-slate-500">{{ pay.concept }}</p>
                    </td>
                    <td class="py-3 pr-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {{ pay.methodName }}
                    </td>
                    <td class="py-3 pr-3 text-xs text-slate-500 whitespace-nowrap">
                      {{ pay.reference ?? '—' }}
                    </td>
                    <td class="py-3 text-right font-bold whitespace-nowrap">
                      @if (pay.currency === 'USD') {
                        <span class="text-emerald-700">\${{ pay.amountUsd | number: '1.2-2' }}</span>
                      } @else {
                        <span class="text-sky-700">Bs {{ pay.amountBs | number: '1.2-2' }}</span>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="py-8 text-center text-xs text-slate-400">
                      No hay movimientos registrados hoy.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  `,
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
