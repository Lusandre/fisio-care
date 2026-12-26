import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideRotateCcw, lucideSparkles, lucideX } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import {
  BilateralClinicalTestResult,
  BinaryClinicalTestResult,
  BinaryClinicalTestValue,
  ClinicalTestDefinition,
  ClinicalTestRegion,
  ClinicalTestResult,
  MetricClinicalTestResult,
  ScaleClinicalTestResult,
  deriveLateralityFromSides,
} from '../../../../models/clinical-tests.models';
import { ClinicalTestCatalogService } from '../../../../services/clinical-test-catalog.service';

export interface ClinicalTestGroup {
  category: string;
  items: ClinicalTestDefinition[];
}

@Component({
  selector: 'app-clinical-tests-panel',
  imports: [HlmButton, HlmInput, NgIcon],
  providers: [
    provideIcons({
      lucideSparkles,
      lucideX,
      lucideRotateCcw,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './clinical-tests-panel.component.html',
})
export class ClinicalTestsPanelComponent {
  protected readonly catalog = inject(ClinicalTestCatalogService);

  readonly results = input<ClinicalTestResult[]>([]);
  readonly suggestedRegion = input<ClinicalTestRegion>('hombro');
  readonly initialRegion = input<ClinicalTestRegion | null>(null);

  readonly resultsChange = output<ClinicalTestResult[]>();

  protected readonly selectedRegion = signal<ClinicalTestRegion | null>(null);
  protected readonly confirmClearRegion = signal(false);

  protected readonly activeRegion = computed<ClinicalTestRegion>(
    () => this.selectedRegion() ?? this.initialRegion() ?? this.suggestedRegion(),
  );

  protected readonly resultsByKey = computed<Map<string, ClinicalTestResult>>(() => {
    const map = new Map<string, ClinicalTestResult>();
    for (const item of this.results()) {
      map.set(item.testKey, item);
    }
    return map;
  });

  protected readonly countByRegion = computed<Record<string, number>>(() => {
    const counts: Record<string, number> = {};
    for (const item of this.results()) {
      counts[item.region] = (counts[item.region] ?? 0) + 1;
    }
    return counts;
  });

  protected readonly totalRecordedCount = computed(() => this.results().length);

  protected readonly activeRegionCount = computed(
    () => this.countByRegion()[this.activeRegion()] ?? 0,
  );

  protected getRegionCount(region: ClinicalTestRegion): number {
    return this.countByRegion()[region] ?? 0;
  }

  protected readonly groupedDefinitions = computed<ClinicalTestGroup[]>(() => {
    const defs = this.catalog.getDefinitionsByRegion(this.activeRegion());
    const map = new Map<string, ClinicalTestDefinition[]>();
    for (const def of defs) {
      const list = map.get(def.category) ?? [];
      list.push(def);
      map.set(def.category, list);
    }
    return Array.from(map.entries()).map(([category, items]) => ({ category, items }));
  });

  protected selectRegion(region: ClinicalTestRegion): void {
    this.selectedRegion.set(region);
    this.confirmClearRegion.set(false);
  }

  protected getBinaryResult(testKey: string): BinaryClinicalTestResult | null {
    const r = this.resultsByKey().get(testKey);
    return r?.kind === 'binary' ? r : null;
  }

  protected getScaleResult(testKey: string): ScaleClinicalTestResult | null {
    const r = this.resultsByKey().get(testKey);
    return r?.kind === 'scale' ? r : null;
  }

  protected getBilateralResult(testKey: string): BilateralClinicalTestResult | null {
    const r = this.resultsByKey().get(testKey);
    return r?.kind === 'bilateral' ? r : null;
  }

  protected getMetricResult(testKey: string): MetricClinicalTestResult | null {
    const r = this.resultsByKey().get(testKey);
    return r?.kind === 'metric' ? r : null;
  }

  protected getBinarySideValue(
    testKey: string,
    side: 'left' | 'right',
  ): BinaryClinicalTestValue | null {
    const res = this.getBinaryResult(testKey);
    if (!res) return null;
    if (res.leftValue !== undefined || res.rightValue !== undefined) {
      return (side === 'left' ? res.leftValue : res.rightValue) ?? null;
    }
    if (!res.value) return null;
    if (res.laterality === 'Bilateral') return res.value;
    if (res.laterality === 'Izquierda' && side === 'left') return res.value;
    if (res.laterality === 'Derecha' && side === 'right') return res.value;
    return null;
  }

  protected toggleBinarySide(
    def: ClinicalTestDefinition,
    side: 'left' | 'right',
    value: BinaryClinicalTestValue,
  ): void {
    const currentLeft = this.getBinarySideValue(def.testKey, 'left');
    const currentRight = this.getBinarySideValue(def.testKey, 'right');

    const nextLeft: BinaryClinicalTestValue | undefined =
      side === 'left' ? (currentLeft === value ? undefined : value) : (currentLeft ?? undefined);
    const nextRight: BinaryClinicalTestValue | undefined =
      side === 'right' ? (currentRight === value ? undefined : value) : (currentRight ?? undefined);

    if (!nextLeft && !nextRight) {
      this.removeResult(def.testKey);
      return;
    }

    const laterality = deriveLateralityFromSides(Boolean(nextLeft), Boolean(nextRight));
    const next: BinaryClinicalTestResult = {
      testKey: def.testKey,
      label: def.label,
      region: def.region,
      category: def.category,
      kind: 'binary',
      ...(nextLeft ? { leftValue: nextLeft } : {}),
      ...(nextRight ? { rightValue: nextRight } : {}),
      ...(laterality ? { laterality } : {}),
    };
    this.upsertResult(next);
  }

  protected toggleBinary(def: ClinicalTestDefinition, value: BinaryClinicalTestValue): void {
    const existing = this.getBinaryResult(def.testKey);
    if (existing?.value === value) {
      this.removeResult(def.testKey);
      return;
    }

    const next: BinaryClinicalTestResult = {
      testKey: def.testKey,
      label: def.label,
      region: def.region,
      category: def.category,
      kind: 'binary',
      value,
    };
    this.upsertResult(next);
  }

  protected getScaleSideValue(testKey: string, side: 'left' | 'right'): string | null {
    const res = this.getScaleResult(testKey);
    if (!res) return null;
    if (res.leftValue !== undefined || res.rightValue !== undefined) {
      return (side === 'left' ? res.leftValue : res.rightValue) ?? null;
    }
    if (!res.value) return null;
    if (res.laterality === 'Bilateral') return res.value;
    if (res.laterality === 'Izquierda' && side === 'left') return res.value;
    if (res.laterality === 'Derecha' && side === 'right') return res.value;
    return null;
  }

  protected toggleScaleSide(
    def: ClinicalTestDefinition,
    side: 'left' | 'right',
    value: string,
  ): void {
    const currentLeft = this.getScaleSideValue(def.testKey, 'left');
    const currentRight = this.getScaleSideValue(def.testKey, 'right');

    const nextLeft: string | undefined =
      side === 'left' ? (currentLeft === value ? undefined : value) : (currentLeft ?? undefined);
    const nextRight: string | undefined =
      side === 'right' ? (currentRight === value ? undefined : value) : (currentRight ?? undefined);

    if (!nextLeft && !nextRight) {
      this.removeResult(def.testKey);
      return;
    }

    const laterality = deriveLateralityFromSides(Boolean(nextLeft), Boolean(nextRight));
    const next: ScaleClinicalTestResult = {
      testKey: def.testKey,
      label: def.label,
      region: def.region,
      category: def.category,
      kind: 'scale',
      ...(nextLeft ? { leftValue: nextLeft } : {}),
      ...(nextRight ? { rightValue: nextRight } : {}),
      ...(def.config.unit ? { unit: def.config.unit } : {}),
      ...(laterality ? { laterality } : {}),
    };
    this.upsertResult(next);
  }

  protected toggleScale(def: ClinicalTestDefinition, value: string): void {
    const existing = this.getScaleResult(def.testKey);
    if (existing?.value === value) {
      this.removeResult(def.testKey);
      return;
    }

    const next: ScaleClinicalTestResult = {
      testKey: def.testKey,
      label: def.label,
      region: def.region,
      category: def.category,
      kind: 'scale',
      value,
      ...(def.config.unit ? { unit: def.config.unit } : {}),
    };
    this.upsertResult(next);
  }

  protected onBilateralInput(
    def: ClinicalTestDefinition,
    side: 'left' | 'right',
    event: Event,
  ): void {
    this.updateBilateral(def, side, (event.target as HTMLInputElement).value);
  }

  protected updateBilateral(
    def: ClinicalTestDefinition,
    side: 'left' | 'right',
    rawValue: string,
  ): void {
    const trimmed = rawValue.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (parsed !== null && Number.isNaN(parsed)) return;

    const existing = this.getBilateralResult(def.testKey);
    const leftValue = side === 'left' ? parsed : (existing?.leftValue ?? null);
    const rightValue = side === 'right' ? parsed : (existing?.rightValue ?? null);

    if (leftValue === null && rightValue === null) {
      this.removeResult(def.testKey);
      return;
    }

    const next: BilateralClinicalTestResult = {
      testKey: def.testKey,
      label: def.label,
      region: def.region,
      category: def.category,
      kind: 'bilateral',
      leftValue,
      rightValue,
      unit: def.config.unit ?? 'cm',
    };
    this.upsertResult(next);
  }

  protected getBilateralDelta(testKey: string): string | null {
    const res = this.getBilateralResult(testKey);
    if (!res || res.leftValue === null || res.rightValue === null) return null;
    return Math.abs(res.rightValue - res.leftValue).toFixed(1);
  }

  protected onMetricValueInput(def: ClinicalTestDefinition, event: Event): void {
    this.updateMetricValue(def, (event.target as HTMLInputElement).value);
  }

  protected onMetricNotesInput(def: ClinicalTestDefinition, event: Event): void {
    this.updateMetricNotes(def, (event.target as HTMLInputElement).value);
  }

  protected updateMetricValue(def: ClinicalTestDefinition, rawValue: string): void {
    const trimmed = rawValue.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (parsed !== null && Number.isNaN(parsed)) return;

    const existing = this.getMetricResult(def.testKey);
    const notes = existing?.notes?.trim() ?? '';

    if (parsed === null && !notes) {
      this.removeResult(def.testKey);
      return;
    }

    const next: MetricClinicalTestResult = {
      testKey: def.testKey,
      label: def.label,
      region: def.region,
      category: def.category,
      kind: 'metric',
      value: parsed,
      unit: def.config.unit ?? '',
      ...(notes ? { notes } : {}),
    };
    this.upsertResult(next);
  }

  protected updateMetricNotes(def: ClinicalTestDefinition, rawNotes: string): void {
    const existing = this.getMetricResult(def.testKey);
    const value = existing?.value ?? null;
    const notes = rawNotes.trim();

    if (value === null && !notes) {
      this.removeResult(def.testKey);
      return;
    }

    const next: MetricClinicalTestResult = {
      testKey: def.testKey,
      label: def.label,
      region: def.region,
      category: def.category,
      kind: 'metric',
      value,
      unit: def.config.unit ?? '',
      ...(notes ? { notes } : {}),
    };
    this.upsertResult(next);
  }

  protected clearTest(testKey: string): void {
    this.removeResult(testKey);
  }

  protected requestClearActiveRegion(): void {
    this.confirmClearRegion.set(true);
  }

  protected cancelClearActiveRegion(): void {
    this.confirmClearRegion.set(false);
  }

  protected clearActiveRegion(): void {
    const region = this.activeRegion();
    const next = this.results().filter((r) => r.region !== region);
    this.confirmClearRegion.set(false);
    this.resultsChange.emit(next);
  }

  protected regionTabClass(regionId: ClinicalTestRegion): string {
    const isActive = this.activeRegion() === regionId;
    if (isActive) {
      return 'border-primary bg-primary text-primary-foreground shadow-xs';
    }
    return 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-primary/5';
  }

  private upsertResult(item: ClinicalTestResult): void {
    const current = this.results();
    const idx = current.findIndex((r) => r.testKey === item.testKey);
    const next =
      idx >= 0
        ? current.map((r, i) => (i === idx ? item : r))
        : [...current, item];
    this.resultsChange.emit(next);
  }

  private removeResult(testKey: string): void {
    const next = this.results().filter((r) => r.testKey !== testKey);
    this.resultsChange.emit(next);
  }
}
