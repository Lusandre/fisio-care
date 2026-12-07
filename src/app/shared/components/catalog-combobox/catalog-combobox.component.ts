import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  forwardRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { normalizeTagText } from '../hybrid-tag-selector/hybrid-tag-selector.component';

@Component({
  selector: 'app-catalog-combobox',
  imports: [HlmPopoverImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CatalogComboboxComponent),
      multi: true,
    },
  ],
  templateUrl: './catalog-combobox.component.html',
})
export class CatalogComboboxComponent implements ControlValueAccessor {
  private readonly triggerBtn = viewChild<ElementRef<HTMLButtonElement>>('triggerBtn');

  readonly options = input<string[]>([]);
  readonly placeholder = input<string>('Seleccionar o escribir...');
  readonly searchPlaceholder = input<string>('Buscar o agregar...');
  readonly optionAdded = output<string>();

  protected readonly selectedValue = signal<string>('');
  protected readonly searchQuery = signal<string>('');
  protected readonly disabled = signal<boolean>(false);
  protected readonly highlightedIndex = signal<number>(0);
  protected readonly popoverWidthPx = signal<number | null>(null);

  protected readonly filteredOptions = computed(() => {
    const q = normalizeTagText(this.searchQuery());
    const all = this.options();
    if (!q) return all.slice(0, 8);
    return all.filter((opt) => normalizeTagText(opt).includes(q)).slice(0, 8);
  });

  protected readonly canAddInline = computed(() => {
    const raw = this.searchQuery().trim();
    if (raw.length < 2) return false;
    const norm = normalizeTagText(raw);
    return !this.options().some((opt) => normalizeTagText(opt) === norm);
  });

  private onChange: (val: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string | null): void {
    this.selectedValue.set((value ?? '').trim());
  }

  registerOnChange(fn: (val: string) => void): void {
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
      this.popoverWidthPx.set(Math.max(el.offsetWidth, 240));
    }
    this.highlightedIndex.set(0);
  }

  protected onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.searchQuery.set(target?.value ?? '');
    this.highlightedIndex.set(0);
  }

  protected selectOption(option: string, closeFn: () => void): void {
    this.selectedValue.set(option);
    this.onChange(option);
    this.onTouched();
    this.searchQuery.set('');
    this.highlightedIndex.set(0);
    closeFn();
  }

  protected addAndSelectInline(closeFn: () => void): void {
    const clean = this.searchQuery().trim();
    if (!clean) return;
    this.optionAdded.emit(clean);
    this.selectOption(clean, closeFn);
  }

  protected onSearchKeydown(event: KeyboardEvent, closeFn: () => void): void {
    const items = this.filteredOptions();
    const hasInline = this.canAddInline();
    const total = items.length + (hasInline ? 1 : 0);

    if (event.key === 'Escape') {
      event.preventDefault();
      closeFn();
      return;
    }

    if (total === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.highlightedIndex.update((i) => (i + 1) % total);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.highlightedIndex.update((i) => (i - 1 + total) % total);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const idx = this.highlightedIndex();
      if (idx < items.length) {
        this.selectOption(items[idx], closeFn);
      } else if (hasInline) {
        this.addAndSelectInline(closeFn);
      }
    }
  }
}
