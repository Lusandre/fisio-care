import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  forwardRef,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';

export function normalizeTagText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

@Component({
  selector: 'app-hybrid-tag-selector',
  imports: [HlmPopoverImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => HybridTagSelectorComponent),
      multi: true,
    },
  ],
  templateUrl: './hybrid-tag-selector.component.html',
})
export class HybridTagSelectorComponent implements ControlValueAccessor {
  private readonly triggerBtn = viewChild<ElementRef<HTMLButtonElement>>('triggerBtn');

  readonly frequentOptions = input<string[]>([]);
  readonly catalogOptions = input<string[]>([]);
  readonly noneOption = input<string | null>('Niega');
  readonly placeholder = input<string>('Buscar o agregar otro...');

  protected readonly selectedTags = signal<string[]>([]);
  protected readonly searchQuery = signal<string>('');
  protected readonly disabled = signal<boolean>(false);
  protected readonly highlightedIndex = signal<number>(0);
  protected readonly popoverWidthPx = signal<number | null>(null);

  protected readonly visibleFrequentChips = computed(() => {
    const noneVal = this.noneOption();
    const noneNorm = noneVal ? normalizeTagText(noneVal) : null;
    return this.frequentOptions().filter(
      (opt) => !noneNorm || normalizeTagText(opt) !== noneNorm,
    );
  });

  protected readonly customSelectedChips = computed(() => {
    const noneVal = this.noneOption();
    const noneNorm = noneVal ? normalizeTagText(noneVal) : null;
    const frequentNorms = new Set(
      this.frequentOptions().map((opt) => normalizeTagText(opt)),
    );
    return this.selectedTags().filter((tag) => {
      const norm = normalizeTagText(tag);
      if (noneNorm && norm === noneNorm) return false;
      return !frequentNorms.has(norm);
    });
  });

  protected readonly filteredCatalogOptions = computed(() => {
    const noneVal = this.noneOption();
    const noneNorm = noneVal ? normalizeTagText(noneVal) : null;
    const selectedNorms = new Set(
      this.selectedTags().map((tag) => normalizeTagText(tag)),
    );
    const q = normalizeTagText(this.searchQuery());

    return this.catalogOptions()
      .filter((opt) => {
        const norm = normalizeTagText(opt);
        if (noneNorm && norm === noneNorm) return false;
        if (selectedNorms.has(norm)) return false;
        if (!q) return true;
        return norm.includes(q);
      })
      .slice(0, 5);
  });

  protected readonly canAddInline = computed(() => {
    const raw = this.searchQuery().trim();
    if (raw.length < 2) return false;
    const normQuery = normalizeTagText(raw);
    if (!normQuery) return false;

    const noneVal = this.noneOption();
    if (noneVal && normalizeTagText(noneVal) === normQuery) return false;

    const existsInSelected = this.selectedTags().some(
      (tag) => normalizeTagText(tag) === normQuery,
    );
    if (existsInSelected) return false;

    const existsInFrequent = this.frequentOptions().some(
      (opt) => normalizeTagText(opt) === normQuery,
    );
    if (existsInFrequent) return false;

    const existsInCatalog = this.catalogOptions().some(
      (opt) => normalizeTagText(opt) === normQuery,
    );
    return !existsInCatalog;
  });

  private onChange: (value: string[]) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string[] | null): void {
    this.selectedTags.set(Array.isArray(value) ? [...value] : []);
  }

  registerOnChange(fn: (value: string[]) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected isTagSelected(tag: string): boolean {
    const norm = normalizeTagText(tag);
    return this.selectedTags().some((item) => normalizeTagText(item) === norm);
  }

  protected toggleNoneOption(): void {
    if (this.disabled()) return;
    const noneVal = this.noneOption();
    if (!noneVal) return;

    if (this.isTagSelected(noneVal)) {
      this.updateTags([]);
    } else {
      this.updateTags([noneVal]);
    }
    this.onTouched();
  }

  protected toggleTag(tag: string): void {
    if (this.disabled()) return;
    const norm = normalizeTagText(tag);
    const noneVal = this.noneOption();
    const noneNorm = noneVal ? normalizeTagText(noneVal) : null;

    if (noneNorm && norm === noneNorm) {
      this.toggleNoneOption();
      return;
    }

    const withoutNone = this.selectedTags().filter(
      (item) => !noneNorm || normalizeTagText(item) !== noneNorm,
    );

    const alreadySelected = withoutNone.some((item) => normalizeTagText(item) === norm);
    const next = alreadySelected
      ? withoutNone.filter((item) => normalizeTagText(item) !== norm)
      : [...withoutNone, tag.trim()];

    this.updateTags(next);
    this.onTouched();
  }

  protected removeCustomTag(tag: string): void {
    if (this.disabled()) return;
    const norm = normalizeTagText(tag);
    const next = this.selectedTags().filter((item) => normalizeTagText(item) !== norm);
    this.updateTags(next);
    this.onTouched();
  }

  protected syncTriggerWidth(): void {
    const el = this.triggerBtn()?.nativeElement;
    if (el) {
      this.popoverWidthPx.set(Math.max(el.offsetWidth, 260));
    }
    this.highlightedIndex.set(0);
  }

  protected onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.searchQuery.set(target?.value ?? '');
    this.highlightedIndex.set(0);
  }

  protected selectFromCatalog(option: string, closeFn: () => void): void {
    this.addTagExcludingNone(option);
    this.searchQuery.set('');
    this.highlightedIndex.set(0);
    closeFn();
  }

  protected addInlineTag(closeFn: () => void): void {
    const raw = this.searchQuery().trim();
    if (!raw) return;
    this.addTagExcludingNone(raw);
    this.searchQuery.set('');
    this.highlightedIndex.set(0);
    closeFn();
  }

  protected onSearchKeydown(event: KeyboardEvent, closeFn: () => void): void {
    const items = this.filteredCatalogOptions();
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
        this.selectFromCatalog(items[idx], closeFn);
      } else if (hasInline) {
        this.addInlineTag(closeFn);
      }
    }
  }

  private addTagExcludingNone(tag: string): void {
    const clean = tag.trim();
    if (!clean) return;
    const norm = normalizeTagText(clean);
    const noneVal = this.noneOption();
    const noneNorm = noneVal ? normalizeTagText(noneVal) : null;

    const withoutNone = this.selectedTags().filter(
      (item) => !noneNorm || normalizeTagText(item) !== noneNorm,
    );

    if (!withoutNone.some((item) => normalizeTagText(item) === norm)) {
      this.updateTags([...withoutNone, clean]);
    } else {
      this.updateTags(withoutNone);
    }
    this.onTouched();
  }

  private updateTags(next: string[]): void {
    this.selectedTags.set(next);
    this.onChange(next);
  }
}
