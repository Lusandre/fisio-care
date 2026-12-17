import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideRotateCcw, lucideSparkles, lucideX } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import {
  BilateralClinicalTestResult,
  BinaryClinicalTestResult,
  ClinicalTestDefinition,
  ClinicalTestRegion,
  ClinicalTestResult,
  MetricClinicalTestResult,
  ScaleClinicalTestResult,
} from '../../../../models/clinical-tests.models';
import { ClinicalTestCatalogService } from '../../../../services/clinical-test-catalog.service';
import { EXAM_LATERALITY_OPTIONS, ExamLaterality } from '../../initial-evaluation.models';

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

  protected readonly lateralityOptions = EXAM_LATERALITY_OPTIONS;
  protected readonly selectedRegion = signal<ClinicalTestRegion | null>(null);
  protected readonly pendingLaterality = signal<Record<string, ExamLaterality>>({});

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

  protected getLaterality(testKey: string): ExamLaterality | undefined {
    return this.resultsByKey().get(testKey)?.laterality ?? this.pendingLaterality()[testKey];
  }

  protected toggleLaterality(def: ClinicalTestDefinition, side: ExamLaterality): void {
    const current = this.getLaterality(def.testKey);
    const nextSide: ExamLaterality | undefined = current === side ? undefined : side;

    this.pendingLaterality.update((prev) => {
      const copy = { ...prev };
      if (nextSide) {
        copy[def.testKey] = nextSide;
      } else {
        delete copy[def.testKey];
      }
      return copy;
    });

    const existing = this.resultsByKey().get(def.testKey);
    if (existing) {
      this.upsertResult({
        ...existing,
        laterality: nextSide,
      });
    }
  }

  protected toggleBinary(def: ClinicalTestDefinition, value: 'Positivo (+)' | 'Negativo (-)'): void {
    const existing = this.getBinaryResult(def.testKey);
    if (existing?.value === value) {
      this.removeResult(def.testKey);
      return;
    }

    const laterality = this.getLaterality(def.testKey);
    const next: BinaryClinicalTestResult = {
      testKey: def.testKey,
      label: def.label,
      region: def.region,
      category: def.category,
      kind: 'binary',
      value,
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

    const laterality = this.getLaterality(def.testKey);
    const next: ScaleClinicalTestResult = {
      testKey: def.testKey,
      label: def.label,
      region: def.region,
      category: def.category,
      kind: 'scale',
      value,
      ...(def.config.unit ? { unit: def.config.unit } : {}),
      ...(laterality ? { laterality } : {}),
    };
    this.upsertResult(next);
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

  protected clearActiveRegion(): void {
    const region = this.activeRegion();
    const next = this.results().filter((r) => r.region !== region);
    this.resultsChange.emit(next);
  }

  protected regionTabClass(regionId: ClinicalTestRegion): string {
    const isActive = this.activeRegion() === regionId;
    if (isActive) {
      return 'border-primary bg-primary text-primary-foreground shadow-xs';
    }
    return 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-primary/5';
  }

  protected lateralityChipClass(active: boolean): string {
    return active
      ? 'border-primary bg-primary text-primary-foreground'
      : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground';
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
