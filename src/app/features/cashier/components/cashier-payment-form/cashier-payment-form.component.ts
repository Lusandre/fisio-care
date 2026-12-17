import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideCheckCircle2,
  lucidePlus,
  lucideSparkles,
  lucideSplit,
  lucideTrash2,
} from '@ng-icons/lucide';
import { BrnSelectImports } from '@spartan-ng/brain/select';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { BudgetDocument } from '../../../../models/budget.models';
import { ServicePriceService } from '../../../../services/service-price.service';
import {
  Appointment,
  CurrencyCode,
  Patient,
  PatientTreatmentBalance,
  PaymentConceptType,
  PaymentLineItem,
  PaymentMethodConfig,
  PaymentMethodName,
  PaymentRecord,
  PaymentSplitItem,
  SessionEvolution,
  Therapist,
  normalizeExtraTreatment,
} from '../../../../models/clinic.models';

export type CashierChargeMode = 'sessions' | 'budget';

export interface ExtraChargeDraft {
  id: string;
  description: string;
  quantity: number;
  unitPriceUsd: number;
}

export interface PaymentSplitDraft {
  id: string;
  methodId: string;
  amountUsd: number;
  reference: string;
}

export interface CashierSubmitPayload {
  patientId: string;
  therapistId: string;
  budgetId: string | null;
  appointmentId?: string;
  concept: string;
  conceptType: PaymentConceptType;
  sessionsCount: number;
  lineItems: PaymentLineItem[];
  paymentSplits: PaymentSplitItem[];
  methodId: string;
  methodName: string;
  currency: CurrencyCode;
  amountUsd: number;
  amountBs: number;
  exchangeRate: number;
  reference?: string;
}

const EXTRA_TREATMENT_PRESETS: readonly {
  label: string;
  description: string;
  priceUsd: number;
}[] = [
  { label: 'Onda de Choque ($80)', description: 'Aplicación de Onda de Choque', priceUsd: 80 },
  {
    label: 'Tecarterapia ($50)',
    description: 'Tecarterapia Radiofrecuencia Selectiva',
    priceUsd: 50,
  },
  { label: 'Láser Alta Potencia ($40)', description: 'Láser de Alta Potencia', priceUsd: 40 },
  { label: 'Punción Seca ($35)', description: 'Punción Seca', priceUsd: 35 },
];

const EXTRA_PRICE_BY_OPTION_ID: Record<string, number> = {
  'ondas-choque': 80,
  tecarterapia: 50,
  'laser-alta': 40,
  'puncion-seca': 35,
};

@Component({
  selector: 'app-cashier-payment-form',
  imports: [
    DecimalPipe,
    NgIcon,
    BrnSelectImports,
    HlmSelectImports,
    HlmCardImports,
    HlmButtonImports,
    HlmBadgeImports,
    HlmInput,
    HlmLabel,
    HlmSpinner,
  ],
  providers: [
    provideIcons({
      lucidePlus,
      lucideTrash2,
      lucideCheckCircle2,
      lucideAlertCircle,
      lucideSplit,
      lucideSparkles,
    }),
  ],
  templateUrl: './cashier-payment-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashierPaymentFormComponent {
  private readonly servicePriceService = inject(ServicePriceService);

  readonly patients = input.required<Patient[]>();
  readonly therapists = input.required<Therapist[]>();
  readonly appointments = input.required<Appointment[]>();
  readonly evolutions = input.required<SessionEvolution[]>();
  readonly payments = input.required<PaymentRecord[]>();
  readonly budgets = input.required<BudgetDocument[]>();
  readonly paidByBudgetId = input.required<Map<string, number>>();
  readonly patientBalances = input.required<Map<string, PatientTreatmentBalance>>();
  readonly paymentMethods = input.required<PaymentMethodConfig[]>();
  readonly bcvRate = input.required<number>();
  readonly todayIso = input.required<string>();
  readonly onSubmitPayment = input.required<(payload: CashierSubmitPayload) => Promise<boolean>>();

  readonly paymentRecorded = output<string>();

  readonly extraPresets = computed(() =>
    this.servicePriceService.activeExtraServices().map((svc) => ({
      label: `${svc.name} ($${svc.priceUsd})`,
      description: svc.description || svc.name,
      priceUsd: svc.priceUsd,
    })),
  );
  readonly quickSessionCounts = [0, 1, 3, 5, 10];

  readonly selectedPatientId = linkedSignal<string>(() => this.patients()[0]?.id ?? '');
  readonly selectedTherapistId = linkedSignal<string>(() => {
    const pid = this.selectedPatientId();
    const today = this.todayIso();
    const appts = this.appointments().filter((a) => a.patientId === pid);
    const todayAppt = appts.find((a) => a.date === today);
    if (todayAppt) return todayAppt.therapistId;
    const latest = [...appts].sort((a, b) => b.date.localeCompare(a.date))[0];
    return latest?.therapistId ?? this.therapists()[0]?.id ?? '';
  });

  readonly chargeMode = signal<CashierChargeMode>('sessions');
  readonly sessionsCount = signal<number>(1);
  readonly sessionUnitPriceUsd = linkedSignal<number>(() =>
    this.servicePriceService.defaultSessionPriceUsd(),
  );
  readonly extraItems = signal<ExtraChargeDraft[]>([]);

  readonly patientBudgets = computed(() => {
    const pid = this.selectedPatientId();
    const patient = this.patients().find((p) => p.id === pid);
    const all = this.budgets();
    if (!patient) return all;
    const normCed = patient.cedula.replace(/\./g, '').toUpperCase();
    const matching = all.filter(
      (b) =>
        b.patientId === pid ||
        b.patientDocument.replace(/\s+/g, '').replace(/\./g, '').toUpperCase() === normCed,
    );
    return matching.length > 0 ? matching : all;
  });

  readonly selectedBudgetId = linkedSignal<string>(() => this.patientBudgets()[0]?.id ?? '');

  readonly selectedBudget = computed(
    () => this.budgets().find((b) => b.id === this.selectedBudgetId()) ?? null,
  );

  readonly selectedBudgetPaidUsd = computed(() => {
    const b = this.selectedBudget();
    if (!b) return 0;
    return Number((this.paidByBudgetId().get(b.id) ?? 0).toFixed(2));
  });

  readonly selectedBudgetRemainingUsd = computed(() => {
    const b = this.selectedBudget();
    if (!b) return 0;
    return Math.max(0, Number((b.totalUsd - this.selectedBudgetPaidUsd()).toFixed(2)));
  });

  readonly budgetPayAmountUsd = linkedSignal<number>(() => {
    const rem = this.selectedBudgetRemainingUsd();
    if (rem > 0) return rem;
    return this.selectedBudget()?.totalUsd ?? 0;
  });

  readonly totalChargeUsd = computed(() => {
    if (this.chargeMode() === 'budget') {
      return Math.max(0, Number(this.budgetPayAmountUsd().toFixed(2)));
    }
    const sessionsTotal =
      Math.max(0, Math.floor(this.sessionsCount())) * Math.max(0, Number(this.sessionUnitPriceUsd()));
    const extrasTotal = this.extraItems().reduce(
      (sum, it) => sum + Math.max(1, Math.floor(it.quantity)) * Math.max(0, Number(it.unitPriceUsd)),
      0,
    );
    return Number((sessionsTotal + extrasTotal).toFixed(2));
  });

  readonly totalChargeBs = computed(() =>
    Number((this.totalChargeUsd() * this.bcvRate()).toFixed(2)),
  );

  readonly splits = signal<PaymentSplitDraft[]>([
    { id: 'split-1', methodId: 'pm-cash-usd', amountUsd: 30, reference: '' },
  ]);

  readonly splitsAssignedUsd = computed(() =>
    Number(
      this.splits()
        .reduce((sum, sp) => sum + Math.max(0, Number(sp.amountUsd || 0)), 0)
        .toFixed(2),
    ),
  );

  readonly splitDifferenceUsd = computed(() =>
    Number((this.totalChargeUsd() - this.splitsAssignedUsd()).toFixed(2)),
  );

  readonly isSplitBalanced = computed(() => Math.abs(this.splitDifferenceUsd()) < 0.01);

  readonly isSubmitting = signal(false);
  readonly formError = signal<string | null>(null);
  readonly linkedAppointmentId = signal<string | null>(null);
  readonly autoFilledSessionInfo = signal<{
    therapistName: string;
    conventionalNames: string[];
    extrasCount: number;
    sessionCoveredByBalance: boolean;
    coveredExtraNames: string[];
  } | null>(null);

  readonly selectedPatientBalance = computed<PatientTreatmentBalance>(() => {
    const pid = this.selectedPatientId();
    return (
      this.patientBalances().get(pid) ?? {
        sessionsPaid: 0,
        sessionsUsed: 0,
        sessionsBalance: 0,
        extras: [],
        hasPositiveBalance: false,
      }
    );
  });

  readonly nonZeroExtraBalances = computed(() =>
    this.selectedPatientBalance().extras.filter((ex) => ex.balance !== 0),
  );

  readonly pendingCompletedToday = computed(() => {
    const today = this.todayIso();
    const todayPayments = this.payments().filter((p) => p.date === today);
    const paidAptIds = new Set(
      todayPayments.map((p) => p.appointmentId).filter((id): id is string => Boolean(id)),
    );
    const paidPatientIdsWithoutApt = new Set(
      todayPayments.filter((p) => !p.appointmentId).map((p) => p.patientId),
    );

    return this.evolutions()
      .filter((ev) => {
        if (ev.date !== today) return false;
        if (ev.appointmentId && paidAptIds.has(ev.appointmentId)) return false;
        if (!ev.appointmentId && paidPatientIdsWithoutApt.has(ev.patientId)) return false;
        return true;
      })
      .map((ev) => ({
        evolution: ev,
        patientName:
          this.patients().find((p) => p.id === ev.patientId)?.fullName ?? 'Paciente',
        therapistName:
          this.therapists().find((t) => t.id === ev.therapistId)?.fullName ?? 'Fisioterapeuta',
      }));
  });

  constructor() {
    effect(() => {
      const total = this.totalChargeUsd();
      const current = this.splits();
      if (current.length === 1 && Math.abs(current[0].amountUsd - total) > 0.001) {
        this.splits.set([{ ...current[0], amountUsd: total }]);
      }
    });

    effect(() => {
      const pid = this.selectedPatientId();
      const pending = this.pendingCompletedToday().find(
        (item) => item.evolution.patientId === pid,
      );
      if (pending) {
        this.applyEvolutionToCharge(pending.evolution, pending.therapistName);
      } else {
        this.linkedAppointmentId.set(null);
        this.autoFilledSessionInfo.set(null);
      }
    });
  }

  readonly patientItemToString = (id: string): string => {
    const p = this.patients().find((pt) => pt.id === id);
    return p ? `${p.fullName} (${p.cedula})` : 'Seleccionar paciente';
  };

  readonly therapistItemToString = (id: string): string => {
    return this.therapists().find((t) => t.id === id)?.fullName ?? 'Seleccionar fisioterapeuta';
  };

  readonly budgetItemToString = (id: string): string => {
    const b = this.budgets().find((item) => item.id === id);
    if (!b) return 'Seleccionar presupuesto';
    const paid = this.paidByBudgetId().get(b.id) ?? 0;
    const rem = Math.max(0, b.totalUsd - paid);
    return `${b.budgetCode} · ${b.patientName} ($${rem.toFixed(2)} pend.)`;
  };

  readonly methodItemToString = (id: string): string => {
    const m = this.paymentMethods().find((pm) => pm.id === id);
    return m ? `${m.name} (${m.currency})` : 'Método';
  };

  getMethodConfig(methodId: string): PaymentMethodConfig {
    return (
      this.paymentMethods().find((m) => m.id === methodId) ?? this.paymentMethods()[0]
    );
  }

  selectPendingSession(evolution: SessionEvolution): void {
    this.selectedPatientId.set(evolution.patientId);
    const therapistName =
      this.therapists().find((t) => t.id === evolution.therapistId)?.fullName ??
      'Fisioterapeuta';
    this.applyEvolutionToCharge(evolution, therapistName);
  }

  private applyEvolutionToCharge(
    evolution: SessionEvolution,
    therapistName: string,
  ): void {
    const balance = this.patientBalances().get(evolution.patientId);
    const sessionCoveredByBalance = (balance?.sessionsBalance ?? -1) >= 0;

    this.chargeMode.set('sessions');
    if (evolution.therapistId) {
      this.selectedTherapistId.set(evolution.therapistId);
    }
    this.sessionsCount.set(sessionCoveredByBalance ? 0 : 1);
    this.linkedAppointmentId.set(evolution.appointmentId ?? null);

    const applied = evolution.appliedTherapies ?? [];
    const coveredExtraNames: string[] = [];
    const extras: ExtraChargeDraft[] = [];

    applied
      .filter((t) => t.hasAdditionalCharge)
      .forEach((t, idx) => {
        const { key } = normalizeExtraTreatment(t.name);
        const exBal = balance?.extras.find((e) => e.key === key);
        if (exBal && exBal.balance >= 0) {
          coveredExtraNames.push(t.name);
        } else {
          extras.push({
            id: `auto-extra-${evolution.id}-${idx}`,
            description: t.name,
            quantity: 1,
            unitPriceUsd: this.servicePriceService.getPriceByKey(
              t.optionId,
              EXTRA_PRICE_BY_OPTION_ID[t.optionId] ?? 40,
            ),
          });
        }
      });

    const conventionalNames = applied
      .filter((t) => !t.hasAdditionalCharge)
      .map((t) => t.name);

    this.extraItems.set(extras);
    this.autoFilledSessionInfo.set({
      therapistName,
      conventionalNames,
      extrasCount: extras.length,
      sessionCoveredByBalance,
      coveredExtraNames,
    });
  }

  onPatientChange(val: string | null | undefined): void {
    if (val) this.selectedPatientId.set(val);
  }

  onTherapistChange(val: string | null | undefined): void {
    if (val) this.selectedTherapistId.set(val);
  }

  onBudgetChange(val: string | null | undefined): void {
    if (val) this.selectedBudgetId.set(val);
  }

  onSessionsCountInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.sessionsCount.set(Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0);
  }

  onSessionPriceInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.sessionUnitPriceUsd.set(Number.isFinite(val) ? Math.max(0, val) : 0);
  }

  onBudgetPayInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.budgetPayAmountUsd.set(Number.isFinite(val) ? Math.max(0, val) : 0);
  }

  addExtraPreset(preset: (typeof EXTRA_TREATMENT_PRESETS)[number]): void {
    this.extraItems.update((list) => [
      ...list,
      {
        id: `extra-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        description: preset.description,
        quantity: 1,
        unitPriceUsd: preset.priceUsd,
      },
    ]);
  }

  addBlankExtra(): void {
    this.extraItems.update((list) => [
      ...list,
      {
        id: `extra-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        description: 'Tratamiento adicional',
        quantity: 1,
        unitPriceUsd: 40,
      },
    ]);
  }

  updateExtra(id: string, patch: Partial<ExtraChargeDraft>): void {
    this.extraItems.update((list) =>
      list.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    );
  }

  removeExtra(id: string): void {
    this.extraItems.update((list) => list.filter((it) => it.id !== id));
  }

  onExtraDesc(id: string, event: Event): void {
    this.updateExtra(id, { description: (event.target as HTMLInputElement).value });
  }

  onExtraQty(id: string, event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.updateExtra(id, { quantity: Number.isFinite(val) ? Math.max(1, Math.floor(val)) : 1 });
  }

  onExtraPrice(id: string, event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.updateExtra(id, { unitPriceUsd: Number.isFinite(val) ? Math.max(0, val) : 0 });
  }

  addPaymentSplit(): void {
    const remaining = Math.max(0, this.splitDifferenceUsd());
    const usedIds = new Set(this.splits().map((s) => s.methodId));
    const nextMethod =
      this.paymentMethods().find((m) => !usedIds.has(m.id)) ??
      this.paymentMethods().find((m) => m.id === 'pm-pago-movil') ??
      this.paymentMethods()[0];

    this.splits.update((list) => [
      ...list,
      {
        id: `split-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        methodId: nextMethod.id,
        amountUsd: remaining,
        reference: '',
      },
    ]);
  }

  removeSplit(id: string): void {
    if (this.splits().length <= 1) return;
    this.splits.update((list) => list.filter((sp) => sp.id !== id));
  }

  onSplitMethodChange(id: string, methodId: string | null | undefined): void {
    if (!methodId) return;
    this.splits.update((list) =>
      list.map((sp) => (sp.id === id ? { ...sp, methodId } : sp)),
    );
  }

  onSplitAmountInput(id: string, event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    const amountUsd = Number.isFinite(val) ? Math.max(0, val) : 0;
    this.splits.update((list) =>
      list.map((sp) => (sp.id === id ? { ...sp, amountUsd } : sp)),
    );
  }

  onSplitRefInput(id: string, event: Event): void {
    const reference = (event.target as HTMLInputElement).value;
    this.splits.update((list) =>
      list.map((sp) => (sp.id === id ? { ...sp, reference } : sp)),
    );
  }

  async submit(): Promise<void> {
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    this.formError.set(null);

    try {
      const patientId = this.selectedPatientId();
      const therapistId = this.selectedTherapistId();
      const totalUsd = this.totalChargeUsd();
      const rate = this.bcvRate();

      if (!patientId) {
        this.formError.set('Selecciona un paciente.');
        return;
      }
      if (!therapistId) {
        this.formError.set('Selecciona el fisioterapeuta que atiende.');
        return;
      }
      if (totalUsd <= 0) {
        this.formError.set('El monto total a cobrar debe ser mayor a $0.00.');
        return;
      }
      if (!this.isSplitBalanced()) {
        this.formError.set(
          'La suma de los métodos de pago debe coincidir exactamente con el total a cobrar.',
        );
        return;
      }

      const builtSplits: PaymentSplitItem[] = [];
      for (const sp of this.splits()) {
        if (sp.amountUsd <= 0) {
          this.formError.set('Cada método de pago debe tener un monto mayor a $0.00.');
          return;
        }
        const cfg = this.getMethodConfig(sp.methodId);
        if (cfg.requiresReference && !sp.reference.trim()) {
          this.formError.set(
            `El método ${cfg.name} requiere número de referencia.`,
          );
          return;
        }
        const usd = Number(sp.amountUsd.toFixed(2));
        builtSplits.push({
          id: sp.id,
          methodId: cfg.id,
          methodName: cfg.name as PaymentMethodName,
          currency: cfg.currency,
          amountUsd: usd,
          amountBs: Number((usd * rate).toFixed(2)),
          reference: cfg.requiresReference ? sp.reference.trim() : undefined,
        });
      }

      const currencies = new Set(builtSplits.map((s) => s.currency));
      const summaryCurrency: CurrencyCode =
        currencies.size > 1 ? 'Mixto' : (builtSplits[0]?.currency ?? 'USD');
      const summaryMethodName =
        builtSplits.length === 1
          ? builtSplits[0].methodName
          : builtSplits.map((s) => s.methodName).join(' + ');
      const summaryRef = builtSplits
        .map((s) => s.reference)
        .filter((r): r is string => Boolean(r))
        .join(' / ');

      const { concept, conceptType, sessionsCount, lineItems, budgetId } =
        this.buildConceptPayload();

      const ok = await this.onSubmitPayment()({
        patientId,
        therapistId,
        budgetId,
        appointmentId: this.linkedAppointmentId() ?? undefined,
        concept,
        conceptType,
        sessionsCount,
        lineItems,
        paymentSplits: builtSplits,
        methodId: builtSplits[0]?.methodId ?? 'pm-cash-usd',
        methodName: summaryMethodName,
        currency: summaryCurrency,
        amountUsd: totalUsd,
        amountBs: this.totalChargeBs(),
        exchangeRate: rate,
        reference: summaryRef || undefined,
      });

      if (ok) {
        this.resetAfterSubmit();
        this.paymentRecorded.emit(concept);
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private buildConceptPayload(): {
    concept: string;
    conceptType: PaymentConceptType;
    sessionsCount: number;
    lineItems: PaymentLineItem[];
    budgetId: string | null;
  } {
    if (this.chargeMode() === 'budget') {
      const b = this.selectedBudget();
      const payAmt = this.totalChargeUsd();
      const remaining = this.selectedBudgetRemainingUsd();
      const isFull = b ? payAmt >= remaining - 0.01 : true;

      let creditedSessions = 0;
      const lineItems: PaymentLineItem[] = [
        {
          id: `budget-${b?.id ?? 'manual'}`,
          description: b ? `${b.budgetCode} (${b.patientName})` : 'Presupuesto',
          quantity: 1,
          unitPriceUsd: payAmt,
          kind: 'budget',
        },
      ];

      // Al completar el pago del presupuesto, acreditamos sus sesiones y tratamientos +Plus al saldo del paciente
      if (isFull && b) {
        for (const item of b.items) {
          if (item.isSeparateFromConventional) {
            lineItems.push({
              id: `budget-extra-${item.id}`,
              description: item.description,
              quantity: item.quantity,
              unitPriceUsd: item.unitPriceUsd,
              kind: 'extra',
            });
          } else {
            creditedSessions += Math.max(0, Math.floor(item.quantity));
          }
        }
      }

      return {
        concept: b
          ? `${isFull ? 'Pago completo' : 'Abono'} presupuesto ${b.budgetCode}`
          : 'Pago de presupuesto',
        conceptType: isFull ? 'Presupuesto completo' : 'Abono a presupuesto',
        sessionsCount: creditedSessions,
        lineItems,
        budgetId: b?.id ?? null,
      };
    }

    const qty = Math.max(0, Math.floor(this.sessionsCount()));
    const unit = Math.max(0, Number(this.sessionUnitPriceUsd()));
    const extras = this.extraItems();
    const lineItems: PaymentLineItem[] = [];
    const parts: string[] = [];

    if (qty > 0) {
      parts.push(qty === 1 ? '1 sesión' : `${qty} sesiones`);
      lineItems.push({
        id: 'sessions',
        description: 'Sesión de fisioterapia',
        quantity: qty,
        unitPriceUsd: unit,
        kind: 'session',
      });
    }

    for (const ex of extras) {
      parts.push(ex.quantity > 1 ? `${ex.quantity}× ${ex.description}` : ex.description);
      lineItems.push({
        id: ex.id,
        description: ex.description,
        quantity: ex.quantity,
        unitPriceUsd: ex.unitPriceUsd,
        kind: 'extra',
      });
    }

    let conceptType: PaymentConceptType = 'Sesión / Adelanto';
    if (qty > 0 && extras.length > 0) {
      conceptType = 'Sesiones + Adicionales';
    } else if (qty === 0 && extras.length > 0) {
      conceptType = 'Tratamiento adicional';
    }

    return {
      concept: parts.join(' + ') || 'Cobro clínico',
      conceptType,
      sessionsCount: qty,
      lineItems,
      budgetId: null,
    };
  }

  private resetAfterSubmit(): void {
    this.extraItems.set([]);
    this.sessionsCount.set(1);
    this.splits.set([
      {
        id: `split-${Date.now()}`,
        methodId: this.splits()[0]?.methodId ?? 'pm-cash-usd',
        amountUsd: this.totalChargeUsd(),
        reference: '',
      },
    ]);
  }
}
