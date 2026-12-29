import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideCheck,
  lucideCheckCircle2,
  lucideChevronsUpDown,
  lucidePlus,
  lucideSearch,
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
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { BudgetDocument } from '../../../../models/budget.models';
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
import { ServicePriceService } from '../../../../services/service-price.service';

export type CashierChargeMode = 'sessions' | 'budget';

export interface ExtraPreset {
  label: string;
  description: string;
  priceUsd: number;
}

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
  reactivatePatient?: boolean;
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

const EXTRA_PRICE_BY_OPTION_ID: Record<string, number> = {
  'ondas-choque': 80,
  tecarterapia: 50,
  'laser-alta': 40,
};

function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

@Component({
  selector: 'app-cashier-payment-form',
  imports: [
    DecimalPipe,
    RouterLink,
    NgIcon,
    BrnSelectImports,
    HlmSelectImports,
    HlmPopoverImports,
    HlmCardImports,
    HlmButtonImports,
    HlmBadgeImports,
    HlmInput,
    HlmLabel,
    HlmSpinner,
    HlmSwitch,
  ],
  providers: [
    provideIcons({
      lucidePlus,
      lucideTrash2,
      lucideCheckCircle2,
      lucideAlertCircle,
      lucideSplit,
      lucideSparkles,
      lucideSearch,
      lucideChevronsUpDown,
      lucideCheck,
    }),
  ],
  templateUrl: './cashier-payment-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashierPaymentFormComponent {
  private readonly servicePriceService = inject(ServicePriceService);
  private readonly patientSearchInput =
    viewChild<ElementRef<HTMLInputElement>>('patientSearchInput');

  readonly patients = input.required<Patient[]>();
  readonly initialPatientId = input<string | null>(null);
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

  readonly extraPresets = computed<ExtraPreset[]>(() =>
    this.servicePriceService
      .activeExtraServices()
      .filter((svc) => svc.serviceKey !== 'puncion-seca')
      .map((svc) => ({
        label: `${svc.name} ($${svc.priceUsd.toFixed(2)})`,
        description: svc.description || svc.name,
        priceUsd: svc.priceUsd,
      })),
  );
  readonly quickSessionCounts = [0, 1, 3, 5, 10];

  readonly patientPopoverState = signal<'open' | 'closed'>('closed');
  readonly patientSearchQuery = signal('');
  readonly activePatientOptionIndex = signal(0);
  readonly submitted = signal(false);

  // Nunca autoseleccionar patients()[0]: solo preseleccionar si llega initialPatientId válido
  readonly selectedPatientId = linkedSignal<string>(() => {
    const requested = this.initialPatientId();
    if (requested && this.patients().some((p) => p.id === requested)) {
      return requested;
    }
    return '';
  });

  readonly selectedPatient = computed(
    () => this.patients().find((p) => p.id === this.selectedPatientId()) ?? null,
  );

  readonly filteredPatients = computed<Patient[]>(() => {
    const q = normalizeSearch(this.patientSearchQuery());
    const all = this.patients();
    const selectedId = this.selectedPatientId();
    if (!q) {
      return all
        .filter((p) => p.careStatus !== 'discharged' || p.id === selectedId)
        .slice(0, 15);
    }
    const digits = q.replace(/\D/g, '');
    return all
      .filter((p) => {
        const nameMatch = normalizeSearch(p.fullName).includes(q);
        const cedMatch = normalizeSearch(p.cedula).includes(q);
        const digitMatch =
          digits.length >= 2 &&
          ((p.documentNumber ?? '').includes(digits) ||
            (p.representativeDocumentNumber ?? '').includes(digits));
        return nameMatch || cedMatch || digitMatch;
      })
      .sort((a, b) => (a.careStatus === 'discharged' ? 1 : 0) - (b.careStatus === 'discharged' ? 1 : 0))
      .slice(0, 15);
  });

  readonly activePatientOptionId = computed<string | null>(() => {
    const chosen = this.filteredPatients()[this.activePatientOptionIndex()];
    return chosen ? `cashier-pat-opt-${chosen.id}` : null;
  });

  readonly selectedTherapistId = linkedSignal<string>(() => {
    const pid = this.selectedPatientId();
    if (!pid) return this.therapists()[0]?.id ?? '';
    const today = this.todayIso();
    const appts = this.appointments().filter((a) => a.patientId === pid);
    const todayAppt = appts.find((a) => a.date === today);
    if (todayAppt) return todayAppt.therapistId;
    const latest = [...appts].sort((a, b) => b.date.localeCompare(a.date))[0];
    return latest?.therapistId ?? this.therapists()[0]?.id ?? '';
  });

  readonly chargeMode = signal<CashierChargeMode>('sessions');
  readonly sessionsCount = signal<number>(1);
  readonly reactivateOnPayment = linkedSignal<boolean>(() => {
    const pat = this.selectedPatient();
    if (!pat || pat.careStatus !== 'discharged') return false;
    if (this.chargeMode() === 'budget') return true;
    const bal = this.selectedPatientBalance();
    return this.sessionsCount() > 0 && bal.sessionsBalance + this.sessionsCount() > 0;
  });
  readonly sessionUnitPriceUsd = linkedSignal<number>(() =>
    this.servicePriceService.defaultSessionPriceUsd(),
  );
  readonly extraItems = signal<ExtraChargeDraft[]>([]);

  // Estricto por paciente: jamás devolver presupuestos de otros pacientes
  readonly patientBudgets = computed(() => {
    const pid = this.selectedPatientId();
    const patient = this.patients().find((p) => p.id === pid);
    if (!patient) return [];
    const normCed = patient.cedula.replace(/\./g, '').toUpperCase();
    return this.budgets().filter(
      (b) =>
        b.patientId === pid ||
        b.patientDocument.replace(/\s+/g, '').replace(/\./g, '').toUpperCase() === normCed,
    );
  });

  readonly selectedBudgetId = linkedSignal<string>(() => this.patientBudgets()[0]?.id ?? '');

  readonly selectedBudget = computed(
    () => this.patientBudgets().find((b) => b.id === this.selectedBudgetId()) ?? null,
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

  readonly isSelectedBudgetFullyPaid = computed(
    () => Boolean(this.selectedBudget()) && this.selectedBudgetRemainingUsd() <= 0,
  );

  readonly budgetPayAmountUsd = linkedSignal<number>(() => {
    const rem = this.selectedBudgetRemainingUsd();
    return rem > 0 ? rem : 0;
  });

  readonly totalChargeUsd = computed(() => {
    if (this.chargeMode() === 'budget') {
      if (!this.selectedBudget() || this.selectedBudgetRemainingUsd() <= 0) return 0;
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

  private readonly unpaidEvolutionsToday = computed(() => {
    const today = this.todayIso();
    // Excluir pagos anulados para que al anular un cobro de hoy la sesión vuelva a la cola
    const todayActivePayments = this.payments().filter(
      (p) => p.date === today && p.status !== 'voided',
    );
    const paidAptIds = new Set(
      todayActivePayments
        .map((p) => p.appointmentId)
        .filter((id): id is string => Boolean(id)),
    );
    const paidPatientIdsWithoutApt = new Set(
      todayActivePayments.filter((p) => !p.appointmentId).map((p) => p.patientId),
    );

    return this.evolutions()
      .filter((ev) => {
        if (ev.date !== today) return false;
        if (ev.appointmentId && paidAptIds.has(ev.appointmentId)) return false;
        if (!ev.appointmentId && paidPatientIdsWithoutApt.has(ev.patientId)) return false;
        return true;
      })
      .map((ev) => {
        const balance = this.patientBalances().get(ev.patientId);
        const sessionCovered = (balance?.sessionsBalance ?? -1) >= 0;
        const appliedExtras = (ev.appliedTherapies ?? []).filter((t) => t.hasAdditionalCharge);
        const hasUncoveredExtra = appliedExtras.some((t) => {
          const { key } = normalizeExtraTreatment(t.name);
          const exBal = balance?.extras.find((e) => e.key === key);
          return !(exBal && exBal.balance >= 0);
        });
        const fullyCoveredByBalance = sessionCovered && !hasUncoveredExtra;

        return {
          evolution: ev,
          patientName:
            this.patients().find((p) => p.id === ev.patientId)?.fullName ?? 'Paciente',
          therapistName:
            this.therapists().find((t) => t.id === ev.therapistId)?.fullName ?? 'Fisioterapeuta',
          fullyCoveredByBalance,
        };
      });
  });

  readonly pendingCompletedToday = computed(() =>
    this.unpaidEvolutionsToday().filter((item) => !item.fullyCoveredByBalance),
  );

  readonly coveredCompletedToday = computed(() =>
    this.unpaidEvolutionsToday().filter((item) => item.fullyCoveredByBalance),
  );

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
      if (!pid) {
        this.linkedAppointmentId.set(null);
        this.autoFilledSessionInfo.set(null);
        return;
      }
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

  readonly therapistItemToString = (id: string): string => {
    return this.therapists().find((t) => t.id === id)?.fullName ?? 'Seleccionar fisioterapeuta';
  };

  readonly budgetItemToString = (id: string): string => {
    const b = this.patientBudgets().find((item) => item.id === id);
    if (!b) return 'Seleccionar presupuesto';
    const paid = this.paidByBudgetId().get(b.id) ?? 0;
    const rem = Math.max(0, b.totalUsd - paid);
    return rem <= 0
      ? `${b.budgetCode} · Saldado`
      : `${b.budgetCode} · $${rem.toFixed(2)} pend.`;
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

  onPatientPopoverChange(state: 'open' | 'closed'): void {
    this.patientPopoverState.set(state);
    if (state === 'open') {
      this.activePatientOptionIndex.set(0);
      queueMicrotask(() => {
        this.patientSearchInput()?.nativeElement.focus();
      });
    }
  }

  onPatientSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement | null)?.value ?? '';
    this.patientSearchQuery.set(val);
    this.activePatientOptionIndex.set(0);
  }

  onPatientSearchKeydown(event: KeyboardEvent): void {
    const options = this.filteredPatients();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (options.length > 0) {
        this.activePatientOptionIndex.update((i) => (i + 1) % options.length);
        this.scrollActivePatientOption();
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (options.length > 0) {
        this.activePatientOptionIndex.update((i) => (i - 1 + options.length) % options.length);
        this.scrollActivePatientOption();
      }
    } else if (event.key === 'Enter') {
      if (options.length > 0) {
        event.preventDefault();
        const chosen = options[this.activePatientOptionIndex()] ?? options[0];
        if (chosen) {
          this.selectPatient(chosen);
        }
      }
    }
  }

  private scrollActivePatientOption(): void {
    queueMicrotask(() => {
      const id = this.activePatientOptionId();
      if (!id || typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
    });
  }

  isHighlightedPatient(patientId: string): boolean {
    return this.filteredPatients()[this.activePatientOptionIndex()]?.id === patientId;
  }

  selectPatient(patient: Patient): void {
    this.selectedPatientId.set(patient.id);
    this.patientPopoverState.set('closed');
    this.patientSearchQuery.set('');
    this.formError.set(null);
  }

  selectPendingSession(evolution: SessionEvolution): void {
    this.selectedPatientId.set(evolution.patientId);
    const therapistName =
      this.therapists().find((t) => t.id === evolution.therapistId)?.fullName ??
      'Fisioterapeuta';
    this.applyEvolutionToCharge(evolution, therapistName);
    this.formError.set(null);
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

  addExtraPreset(preset: ExtraPreset): void {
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

  applyRemainingToSplit(id: string): void {
    const diff = this.splitDifferenceUsd();
    if (Math.abs(diff) < 0.01) return;
    this.splits.update((list) =>
      list.map((sp) => {
        if (sp.id !== id) return sp;
        const nextAmt = Math.max(0, Number(((sp.amountUsd || 0) + diff).toFixed(2)));
        return { ...sp, amountUsd: nextAmt };
      }),
    );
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

  isSplitMissingReference(sp: PaymentSplitDraft): boolean {
    if (!this.submitted()) return false;
    const cfg = this.getMethodConfig(sp.methodId);
    return cfg.requiresReference && !sp.reference.trim();
  }

  async submit(): Promise<void> {
    if (this.isSubmitting()) return;
    this.submitted.set(true);
    this.formError.set(null);

    const patientId = this.selectedPatientId();
    const therapistId = this.selectedTherapistId();
    const totalUsd = this.totalChargeUsd();
    const totalBs = this.totalChargeBs();
    const rate = this.bcvRate();

    if (!patientId) {
      this.formError.set('Selecciona un paciente para registrar el cobro.');
      return;
    }
    if (!therapistId) {
      this.formError.set('Selecciona el fisioterapeuta que atiende.');
      return;
    }

    if (this.chargeMode() === 'budget') {
      const budget = this.selectedBudget();
      const remaining = this.selectedBudgetRemainingUsd();
      if (!budget) {
        this.formError.set('Este paciente no tiene un presupuesto seleccionado.');
        return;
      }
      if (remaining <= 0) {
        this.formError.set('Este presupuesto ya está completamente saldado.');
        return;
      }
      if (totalUsd > remaining + 0.01) {
        this.formError.set(
          `El monto a pagar ($${totalUsd.toFixed(2)}) excede el saldo pendiente del presupuesto ($${remaining.toFixed(2)}).`,
        );
        return;
      }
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
        this.formError.set(`El método ${cfg.name} requiere número de referencia.`);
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

    // Reconciliar deriva de ±0.01 Bs en pagos mixtos para que suma(splits.amountBs) === totalBs
    if (builtSplits.length > 1) {
      const sumBs = Number(
        builtSplits.reduce((acc, s) => acc + s.amountBs, 0).toFixed(2),
      );
      const bsDiff = Number((totalBs - sumBs).toFixed(2));
      if (Math.abs(bsDiff) > 0 && Math.abs(bsDiff) <= 0.05) {
        const last = builtSplits[builtSplits.length - 1];
        last.amountBs = Number((last.amountBs + bsDiff).toFixed(2));
      }
    }

    this.isSubmitting.set(true);
    try {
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
        ...(this.selectedPatient()?.careStatus === 'discharged' && this.reactivateOnPayment()
          ? { reactivatePatient: true }
          : {}),
        concept,
        conceptType,
        sessionsCount,
        lineItems,
        paymentSplits: builtSplits,
        methodId: builtSplits[0]?.methodId ?? 'pm-cash-usd',
        methodName: summaryMethodName,
        currency: summaryCurrency,
        amountUsd: totalUsd,
        amountBs: totalBs,
        exchangeRate: rate,
        reference: summaryRef || undefined,
      });

      if (ok) {
        this.resetAfterSubmit();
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
    this.submitted.set(false);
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
