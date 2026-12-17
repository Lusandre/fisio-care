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
  lucideChevronDown,
  lucideChevronUp,
  lucideCopy,
  lucideFilePlus2,
  lucidePlus,
  lucidePrinter,
  lucideRotateCcw,
  lucideSave,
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
  BudgetGender,
  BudgetItem,
  CreateBudgetDto,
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
      lucidePrinter,
      lucideRotateCcw,
      lucideChevronDown,
      lucideChevronUp,
      lucideFilePlus2,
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

  readonly draftChange = output<CreateBudgetDto>();
  readonly selectPatient = output<string | null>();
  readonly selectHistory = output<string | null>();
  readonly save = output<void>();
  readonly copyText = output<void>();
  readonly printDoc = output<void>();
  readonly resetForm = output<void>();

  readonly showSettings = signal(false);
  readonly presets = computed(() =>
    this.servicePriceService.activeServices().map((svc) => ({
      label: svc.name,
      description: svc.description || svc.name,
      defaultPriceUsd: svc.priceUsd,
      isSeparateFromConventional: svc.isSeparateFromConventional,
    })),
  );

  readonly totalBs = computed(() => this.draft().totalUsd * this.bcvRate());

  readonly filteredHistories = computed(() => {
    const pid = this.draft().patientId;
    const all = this.histories();
    if (!pid) return all;
    const patient = this.patients().find((p) => p.id === pid);
    if (!patient) return all;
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

  readonly genderItemToString = (g: BudgetGender): string =>
    g === 'femenino' ? 'Femenino' : 'Masculino';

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

  onGenderChange(val: BudgetGender | null | undefined): void {
    if (!val) return;
    this.patchDraft({ patientGender: val });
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
    patch: Partial<Pick<BudgetItem, 'description' | 'quantity' | 'unitPriceUsd' | 'isSeparateFromConventional'>>,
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
    const raw = Number((event.target as HTMLInputElement).value);
    const val = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
    this.patchDraft({ [field]: val } as Partial<CreateBudgetDto>);
  }

  onItemDesc(itemId: string, event: Event): void {
    const description = (event.target as HTMLInputElement).value;
    this.updateItem(itemId, { description });
  }

  onItemQty(itemId: string, event: Event): void {
    const raw = Number((event.target as HTMLInputElement).value);
    const quantity = Number.isFinite(raw) ? Math.max(1, Math.floor(raw)) : 1;
    this.updateItem(itemId, { quantity });
  }

  onItemPrice(itemId: string, event: Event): void {
    const raw = Number((event.target as HTMLInputElement).value);
    const unitPriceUsd = Number.isFinite(raw) ? Math.max(0, raw) : 0;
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
