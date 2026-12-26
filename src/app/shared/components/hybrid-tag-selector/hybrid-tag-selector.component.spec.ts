import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HybridTagSelectorComponent, normalizeTagText } from './hybrid-tag-selector.component';

interface HybridTagSelectorTestable {
  selectedTags: () => string[];
  searchQuery: () => string;
  disabled: () => boolean;
  highlightedIndex: () => number;
  popoverWidthPx: () => number | null;
  visibleFrequentChips: () => string[];
  customSelectedChips: () => string[];
  filteredCatalogOptions: () => string[];
  canAddInline: () => boolean;
  isTagSelected: (tag: string) => boolean;
  toggleNoneOption: () => void;
  toggleTag: (tag: string) => void;
  removeCustomTag: (tag: string) => void;
  syncTriggerWidth: () => void;
  onSearchInput: (event: Event) => void;
  selectFromCatalog: (option: string, closeFn: () => void) => void;
  addInlineTag: (closeFn: () => void) => void;
  onSearchKeydown: (event: KeyboardEvent, closeFn: () => void) => void;
}

describe('normalizeTagText', () => {
  it('should trim, lowercase, strip accents, and collapse whitespace', () => {
    expect(normalizeTagText('  Hipertensión   Arterial  ')).toBe('hipertension arterial');
    expect(normalizeTagText('CIÁTICA')).toBe('ciatica');
  });
});

describe('HybridTagSelectorComponent', () => {
  let fixture: ComponentFixture<HybridTagSelectorComponent>;
  let component: HybridTagSelectorComponent;
  let testable: HybridTagSelectorTestable;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HybridTagSelectorComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(HybridTagSelectorComponent);
    component = fixture.componentInstance;
    testable = component as unknown as HybridTagSelectorTestable;
    fixture.componentRef.setInput('frequentOptions', ['Niega', 'HTA', 'Diabetes', 'Asma']);
    fixture.componentRef.setInput('catalogOptions', [
      'Niega',
      'Hipotiroidismo',
      'Artritis',
      'Osteoporosis',
      'Migraña',
      'Epilepsia',
      'Cardiopatía',
    ]);
    fixture.componentRef.setInput('noneOption', 'Niega');
    fixture.detectChanges();
  });

  it('should create and exclude noneOption from visibleFrequentChips', () => {
    expect(component).toBeTruthy();
    expect(testable.visibleFrequentChips()).toEqual(['HTA', 'Diabetes', 'Asma']);
  });

  it('should support ControlValueAccessor writeValue and setDisabledState', () => {
    const initial = ['HTA', 'Artritis'];
    component.writeValue(initial);
    fixture.detectChanges();
    expect(testable.selectedTags()).toEqual(['HTA', 'Artritis']);
    expect(testable.customSelectedChips()).toEqual(['Artritis']);

    component.setDisabledState(true);
    fixture.detectChanges();
    testable.toggleTag('Diabetes');
    testable.toggleNoneOption();
    testable.removeCustomTag('Artritis');
    expect(testable.selectedTags()).toEqual(['HTA', 'Artritis']);

    component.writeValue(null);
    expect(testable.selectedTags()).toEqual([]);
  });

  it('should toggle noneOption exclusively against other tags', () => {
    const onChange = vi.fn();
    const onTouched = vi.fn();
    component.registerOnChange(onChange);
    component.registerOnTouched(onTouched);

    component.writeValue(['HTA', 'Asma']);
    testable.toggleNoneOption();
    expect(testable.selectedTags()).toEqual(['Niega']);
    expect(onChange).toHaveBeenCalledWith(['Niega']);

    // Selecting a tag removes Niega
    testable.toggleTag('Diabetes');
    expect(testable.selectedTags()).toEqual(['Diabetes']);
    expect(onChange).toHaveBeenLastCalledWith(['Diabetes']);

    // Toggling same tag removes it
    testable.toggleTag('Diabetes');
    expect(testable.selectedTags()).toEqual([]);

    // Toggling Niega via toggleTag delegates to toggleNoneOption
    testable.toggleTag('niega');
    expect(testable.selectedTags()).toEqual(['Niega']);
    testable.toggleNoneOption();
    expect(testable.selectedTags()).toEqual([]);
    expect(onTouched).toHaveBeenCalled();
  });

  it('should remove custom selected tag and update CVA', () => {
    const onChange = vi.fn();
    component.registerOnChange(onChange);
    component.writeValue(['HTA', 'Migraña']);
    fixture.detectChanges();

    const removeBtn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Quitar Migraña"]',
    );
    expect(removeBtn).not.toBeNull();
    removeBtn?.click();

    expect(testable.selectedTags()).toEqual(['HTA']);
    expect(onChange).toHaveBeenCalledWith(['HTA']);
  });

  it('should filter catalog options accent-insensitively and cap at 5 results', () => {
    expect(testable.filteredCatalogOptions().length).toBe(5);
    expect(testable.filteredCatalogOptions()).not.toContain('Niega');

    testable.onSearchInput({ target: { value: 'cardiopatia' } } as unknown as Event);
    expect(testable.filteredCatalogOptions()).toEqual(['Cardiopatía']);
  });

  it('should compute canAddInline correctly across all exclusion lists', () => {
    expect(testable.canAddInline()).toBe(false);

    testable.onSearchInput({ target: { value: 'a' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(false);

    // Matches noneOption
    testable.onSearchInput({ target: { value: 'niega' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(false);

    // Matches frequent
    testable.onSearchInput({ target: { value: 'hta' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(false);

    // Matches catalog (accent-insensitive)
    testable.onSearchInput({ target: { value: 'migrana' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(false);

    // Brand new tag
    testable.onSearchInput({ target: { value: 'Fibromialgia' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(true);
  });

  it('should add from catalog or inline via keyboard navigation and Escape', () => {
    const onChange = vi.fn();
    const closeFn = vi.fn();
    component.registerOnChange(onChange);
    component.writeValue(['Niega']);

    // Search "Artr" -> 1 catalog item ("Artritis") + 1 inline ("Artr")
    testable.onSearchInput({ target: { value: 'Artr' } } as unknown as Event);
    expect(testable.highlightedIndex()).toBe(0);

    // Enter selects catalog item and strips Niega
    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'Enter' }), closeFn);
    expect(testable.selectedTags()).toEqual(['Artritis']);
    expect(onChange).toHaveBeenCalledWith(['Artritis']);
    expect(closeFn).toHaveBeenCalledTimes(1);

    // Search new inline tag "Fibromialgia" -> 0 catalog + 1 inline
    testable.onSearchInput({ target: { value: 'Fibromialgia' } } as unknown as Event);
    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }), closeFn);
    expect(testable.highlightedIndex()).toBe(0);
    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'Enter' }), closeFn);
    expect(testable.selectedTags()).toEqual(['Artritis', 'Fibromialgia']);
    expect(closeFn).toHaveBeenCalledTimes(2);

    // Escape closes popover
    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'Escape' }), closeFn);
    expect(closeFn).toHaveBeenCalledTimes(3);
  });

  it('should sync popover width to at least 260px', () => {
    testable.syncTriggerWidth();
    expect(testable.popoverWidthPx()).toBeGreaterThanOrEqual(260);
    expect(testable.highlightedIndex()).toBe(0);
  });
});
