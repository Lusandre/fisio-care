import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideChevronDown,
  lucideChevronUp,
  lucideCopy,
  lucideFilePlus2,
  lucideMessageCircle,
  lucidePlus,
  lucidePrinter,
  lucideRotateCcw,
  lucideSave,
  lucideSearch,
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
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import {
  BudgetItem,
  CreateBudgetDto,
  DEFAULT_BUDGET_SETTINGS,
} from '../../../../models/budget.models';
import { Patient } from '../../../../models/clinic.models';
import { ServicePriceService } from '../../../../services/service-price.service';
import { InitialEvaluationRecord } from '../../../initial-evaluation/initial-evaluation.models';

@Component({
  selector: 'app-budget-form',
  imports: [
    DecimalPipe,
    NgIcon,
    BrnSelectImports,
    HlmSelectImports,
    HlmCardImports,
    HlmButtonImports,
    HlmBadgeImports,
    HlmInput,
    HlmTextarea,
    HlmLabel,
    HlmSpinner,
  ],
  providers: [
    provideIcons({
      lucidePlus,
      lucideTrash2,
      lucideSave,
      lucideCopy,
      lucideMessageCircle,
      lucidePrinter,
      lucideRotateCcw,
      lucideChevronDown,
      lucideChevronUp,
      lucideFilePlus2,
      lucideSearch,
      lucideAlertCircle,
    }),
  ],
  templateUrl: './budget-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetFormComponent {
  private readonly servicePriceService = inject(ServicePriceService);

  readonly draft = input.required<CreateBudgetDto>();
  readonly patients = input.required<Patient[]>();
  readonly histories = input.required<InitialEvaluationRecord[]>();
  readonly bcvRate = input.required<number>();
  readonly saving = input<boolean>(false);
  readonly copiedFeedback = input<boolean>(false);
  readonly actionError = input<string | null>(null);

  readonly draftChange = output<CreateBudgetDto>();
  readonly selectPatient = output<string | null>();
  readonly selectHistory = output<string | null>();
  readonly save = output<void>();
  readonly copyText = output<void>();
  readonly shareWhatsApp = output<void>();
  readonly printDoc = output<void>();
  readonly resetForm = output<void>();

  readonly showSettings = signal(false);
  readonly confirmReset = signal(false);
  readonly patientSearch = signal('');

  readonly presets = computed(() =>
    this.servicePriceService.activeServices().map((svc) => ({
      label: svc.name,
      description: svc.description || svc.name,
      defaultPriceUsd: svc.priceUsd,
      isSeparateFromConventional: svc.isSeparateFromConventional,
    })),
  );

  readonly totalBs = computed(() => this.draft().totalUsd * this.bcvRate());

  readonly filteredPatients = computed(() => {
    const q = this.patientSearch().trim().toLowerCase();
    const all = this.patients();
    const selectedId = this.draft().patientId;
    if (!q) {
      return all.filter((pt) => pt.careStatus !== 'discharged' || pt.id === selectedId);
    }
    return all
      .filter(
        (pt) =>
          pt.id === selectedId ||
          pt.fullName.toLowerCase().includes(q) ||
          pt.cedula.toLowerCase().includes(q),
      )
      .sort((a, b) => (a.careStatus === 'discharged' ? 1 : 0) - (b.careStatus === 'discharged' ? 1 : 0));
  });

  readonly filteredHistories = computed(() => {
    const pid = this.draft().patientId;
    const all = this.histories();
    if (!pid) return all;
    const patient = this.patients().find((p) => p.id === pid);
    if (!patient) return all;

    const cleanCedula = (patient.cedula ?? '').trim().toLowerCase();
    const isMinorWithoutId =
      !cleanCedula || cleanCedula.includes('menor') || !/\d/.test(cleanCedula);

    if (isMinorWithoutId) {
      const targetName = patient.fullName.trim().toLowerCase();
      return all.filter((h) => h.fullName.trim().toLowerCase() === targetName);
    }

    const norm = patient.cedula.replace(/\./g, '').toUpperCase();
    return all.filter(
      (h) =>
        `${h.cedulaPrefix}${h.cedulaNumber}`.replace(/\./g, '').toUpperCase() === norm,
    );
  });

  readonly patientItemToString = (id: string): string => {
    if (id === 'manual') return 'Ingreso manual (sin vincular)';
    const p = this.patients().find((pt) => pt.id === id);
    return p ? `${p.fullName} (${p.cedula})` : 'Seleccionar paciente';
  };

  readonly historyItemToString = (historyNumber: string): string => {
    if (historyNumber === 'none') return 'Sin historia inicial vinculada';
    const h = this.histories().find((rec) => rec.historyNumber === historyNumber);
    return h
      ? `${h.historyNumber} · ${h.medicalDiagnosis || h.fullName}`
      : historyNumber;
  };

  onPatientSearchInput(event: Event): void {
    this.patientSearch.set((event.target as HTMLInputElement).value);
  }

  onPatientChange(val: string | null | undefined): void {
    if (!val || val === 'manual') {
      this.selectPatient.emit(null);
      return;
    }
    this.selectPatient.emit(val);
  }

  onHistoryChange(val: string | null | undefined): void {
    if (!val || val === 'none') {
      this.selectHistory.emit(null);
      return;
    }
    this.selectHistory.emit(val);
  }

  requestReset(): void {
    this.confirmReset.set(true);
  }

  cancelReset(): void {
    this.confirmReset.set(false);
  }

  confirmResetForm(): void {
    this.confirmReset.set(false);
    this.patientSearch.set('');
    this.resetForm.emit();
  }

  patchDraft(patch: Partial<CreateBudgetDto>): void {
    const next: CreateBudgetDto = { ...this.draft(), ...patch };
    next.totalUsd = this.computeTotal(next.items);
    this.draftChange.emit(next);
  }

  addPresetItem(preset: {
    label: string;
    description: string;
    defaultPriceUsd: number;
    isSeparateFromConventional: boolean;
  }): void {
    const item: BudgetItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: preset.description,
      quantity: preset.isSeparateFromConventional ? 1 : 10,
      unitPriceUsd: preset.defaultPriceUsd,
      isSeparateFromConventional: preset.isSeparateFromConventional,
    };
    this.patchDraft({ items: [...this.draft().items, item] });
  }

  addBlankItem(): void {
    const item: BudgetItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: 'Sesión terapéutica',
      quantity: 1,
      unitPriceUsd: this.servicePriceService.defaultSessionPriceUsd(),
      isSeparateFromConventional: false,
    };
    this.patchDraft({ items: [...this.draft().items, item] });
  }

  updateItem(
    itemId: string,
    patch: Partial<
      Pick<
        BudgetItem,
        'description' | 'quantity' | 'unitPriceUsd' | 'isSeparateFromConventional'
      >
    >,
  ): void {
    const items = this.draft().items.map((it) =>
      it.id === itemId ? { ...it, ...patch } : it,
    );
    this.patchDraft({ items });
  }

  removeItem(itemId: string): void {
    const items = this.draft().items.filter((it) => it.id !== itemId);
    this.patchDraft({ items });
  }

  onStringField(field: keyof CreateBudgetDto, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.patchDraft({ [field]: value } as Partial<CreateBudgetDto>);
  }

  onNumberField(field: 'patientAge' | 'validityDays', event: Event): void {
    const rawStr = (event.target as HTMLInputElement).value.trim();
    if (rawStr === '') {
      if (field === 'patientAge') {
        this.patchDraft({ patientAge: 0 });
      }
      return;
    }
    const raw = Number(rawStr);
    if (!Number.isFinite(raw)) return;
    const min = field === 'validityDays' ? 1 : 0;
    const val = Math.max(min, Math.floor(raw));
    this.patchDraft({ [field]: val } as Partial<CreateBudgetDto>);
  }

  onValidityBlur(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const raw = Number(inputEl.value);
    const val =
      Number.isFinite(raw) && raw >= 1
        ? Math.floor(raw)
        : DEFAULT_BUDGET_SETTINGS.validityDays;
    inputEl.value = String(val);
    if (val !== this.draft().validityDays) {
      this.patchDraft({ validityDays: val });
    }
  }

  onItemDesc(itemId: string, event: Event): void {
    const description = (event.target as HTMLInputElement).value;
    this.updateItem(itemId, { description });
  }

  onItemQty(itemId: string, event: Event): void {
    const rawStr = (event.target as HTMLInputElement).value.trim();
    if (rawStr === '') return;
    const raw = Number(rawStr);
    const quantity = Number.isFinite(raw) ? Math.max(1, Math.floor(raw)) : 1;
    this.updateItem(itemId, { quantity });
  }

  onItemQtyBlur(itemId: string, event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const raw = Number(inputEl.value);
    const quantity = Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 1;
    inputEl.value = String(quantity);
    this.updateItem(itemId, { quantity });
  }

  onItemPrice(itemId: string, event: Event): void {
    const rawStr = (event.target as HTMLInputElement).value.trim();
    if (rawStr === '') return;
    const raw = Number(rawStr);
    const unitPriceUsd = Number.isFinite(raw) ? Math.max(0, raw) : 0;
    this.updateItem(itemId, { unitPriceUsd });
  }

  onItemPriceBlur(itemId: string, event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const raw = Number(inputEl.value);
    const unitPriceUsd = Number.isFinite(raw) && raw >= 0 ? raw : 0;
    inputEl.value = String(unitPriceUsd);
    this.updateItem(itemId, { unitPriceUsd });
  }

  private computeTotal(items: BudgetItem[]): number {
    return items.reduce(
      (sum, it) =>
        sum + Math.max(1, Math.floor(it.quantity)) * Math.max(0, Number(it.unitPriceUsd)),
      0,
    );
  }
}
