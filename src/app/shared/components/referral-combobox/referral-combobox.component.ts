import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  forwardRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import {
  ReferralSource,
  ReferralSourceService,
  ReferralSourceType,
  normalizeReferralText,
} from '../../../services/referral-source.service';

const TYPE_BADGE_LABEL: Record<ReferralSourceType, string> = {
  other: 'Base',
  social_media: 'Redes',
  patient: 'Paciente',
  doctor: 'Médico',
};

@Component({
  selector: 'app-referral-combobox',
  imports: [HlmPopoverImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => ReferralComboboxComponent),
      multi: true,
    },
  ],
  templateUrl: './referral-combobox.component.html',
})
export class ReferralComboboxComponent implements ControlValueAccessor {
  private readonly referralService = inject(ReferralSourceService);
  private readonly triggerBtn = viewChild<ElementRef<HTMLButtonElement>>('triggerBtn');

  readonly inputId = input<string>('ev-ref');
  readonly placeholder = input<string>('Seleccionar o buscar quién refiere...');

  protected readonly selectedValue = signal<string>('');
  protected readonly searchQuery = signal<string>('');
  protected readonly disabled = signal<boolean>(false);
  protected readonly highlightedIndex = signal<number>(0);
  protected readonly popoverWidthPx = signal<number | null>(null);

  protected readonly filteredSources = computed(() => {
    const all = this.referralService.activeSources();
    const rawQuery = this.searchQuery().trim();
    if (!rawQuery) {
      return all;
    }

    const normQuery = normalizeReferralText(rawQuery);
    const rawLower = rawQuery.toLowerCase();

    return all
      .filter((item) => {
        const normName = normalizeReferralText(item.name);
        const normSpecialty = item.specialty ? normalizeReferralText(item.specialty) : '';
        return (
          normName.includes(normQuery) ||
          item.name.toLowerCase().includes(rawLower) ||
          (normSpecialty && normSpecialty.includes(normQuery))
        );
      })
      .sort((a, b) => {
        const aStarts = normalizeReferralText(a.name).startsWith(normQuery) ? 0 : 1;
        const bStarts = normalizeReferralText(b.name).startsWith(normQuery) ? 0 : 1;
        return aStarts - bStarts;
      });
  });

  protected readonly canAddInline = computed(() => {
    const raw = this.searchQuery().trim();
    if (raw.length < 2) return false;
    const normQuery = normalizeReferralText(raw);
    if (!normQuery) return false;
    return !this.referralService
      .activeSources()
      .some((item) => normalizeReferralText(item.name) === normQuery);
  });

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string | null): void {
    this.selectedValue.set((value ?? '').trim());
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected syncTriggerWidth(): void {
    const el = this.triggerBtn()?.nativeElement;
    if (el) {
      this.popoverWidthPx.set(el.offsetWidth);
    }
    this.highlightedIndex.set(0);
  }

  protected onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.searchQuery.set(target?.value ?? '');
    this.highlightedIndex.set(0);
  }

  protected selectSource(source: ReferralSource, closeFn: () => void): void {
    this.selectedValue.set(source.name);
    this.onChange(source.name);
    this.onTouched();
    this.searchQuery.set('');
    this.highlightedIndex.set(0);
    closeFn();
  }

  protected addAndSelectInline(closeFn: () => void): void {
    const raw = this.searchQuery().trim();
    if (!raw) return;
    const created = this.referralService.addReferralSource(raw, 'doctor');
    this.selectSource(created, closeFn);
  }

  protected clearSelection(event: Event): void {
    event.stopPropagation();
    if (this.disabled()) return;
    this.selectedValue.set('');
    this.onChange('');
    this.onTouched();
  }

  protected onSearchKeydown(event: KeyboardEvent, closeFn: () => void): void {
    const items = this.filteredSources();
    const hasInline = this.canAddInline();
    const totalCount = items.length + (hasInline ? 1 : 0);

    if (event.key === 'Escape') {
      event.preventDefault();
      closeFn();
      return;
    }

    if (totalCount === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.highlightedIndex.update((idx) => (idx + 1) % totalCount);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.highlightedIndex.update((idx) => (idx - 1 + totalCount) % totalCount);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const idx = this.highlightedIndex();
      if (idx < items.length) {
        this.selectSource(items[idx], closeFn);
      } else if (hasInline) {
        this.addAndSelectInline(closeFn);
      }
    }
  }

  protected typeBadgeLabel(source: ReferralSource): string {
    if (source.specialty) return source.specialty;
    return TYPE_BADGE_LABEL[source.type];
  }

  protected isSelected(source: ReferralSource): boolean {
    const current = this.selectedValue();
    if (!current) return false;
    return normalizeReferralText(current) === normalizeReferralText(source.name);
  }
}
