import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogComboboxComponent } from './catalog-combobox.component';

interface CatalogComboboxTestable {
  selectedValue: () => string;
  searchQuery: () => string;
  disabled: () => boolean;
  highlightedIndex: () => number;
  popoverWidthPx: () => number | null;
  filteredOptions: () => string[];
  canAddInline: () => boolean;
  syncTriggerWidth: () => void;
  onSearchInput: (event: Event) => void;
  selectOption: (option: string, closeFn: () => void) => void;
  addAndSelectInline: (closeFn: () => void) => void;
  onSearchKeydown: (event: KeyboardEvent, closeFn: () => void) => void;
}

describe('CatalogComboboxComponent', () => {
  let fixture: ComponentFixture<CatalogComboboxComponent>;
  let component: CatalogComboboxComponent;
  let testable: CatalogComboboxTestable;

  const SAMPLE_OPTIONS = [
    'Lumbalgia',
    'Cervicalgia',
    'Tendinitis rotuliana',
    'Esguince de tobillo',
    'Fascitis plantar',
    'Epicondilitis',
    'Hombro congelado',
    'Lesión de menisco',
    'Ciática',
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CatalogComboboxComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogComboboxComponent);
    component = fixture.componentInstance;
    testable = component as unknown as CatalogComboboxTestable;
    fixture.componentRef.setInput('options', SAMPLE_OPTIONS);
    fixture.detectChanges();
  });

  it('should create and display placeholder when empty', () => {
    expect(component).toBeTruthy();
    const trigger = (fixture.nativeElement as HTMLElement).querySelector('button[role="combobox"]');
    expect(trigger?.textContent?.trim()).toBe('Seleccionar o escribir...');
  });

  it('should support ControlValueAccessor writeValue and setDisabledState', () => {
    component.writeValue('  Lumbalgia  ');
    fixture.detectChanges();
    expect(testable.selectedValue()).toBe('Lumbalgia');

    const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[role="combobox"]',
    );
    expect(trigger?.textContent?.trim()).toBe('Lumbalgia');

    component.setDisabledState(true);
    fixture.detectChanges();
    expect(trigger?.disabled).toBe(true);

    component.writeValue(null);
    fixture.detectChanges();
    expect(testable.selectedValue()).toBe('');
  });

  it('should cap filteredOptions to 8 items when search is empty and filter accent-insensitively', () => {
    expect(testable.filteredOptions().length).toBe(8);

    testable.onSearchInput({ target: { value: 'ciatica' } } as unknown as Event);
    expect(testable.filteredOptions()).toEqual(['Ciática']);

    testable.onSearchInput({ target: { value: 'lesion' } } as unknown as Event);
    expect(testable.filteredOptions()).toEqual(['Lesión de menisco']);
  });

  it('should compute canAddInline accurately', () => {
    expect(testable.canAddInline()).toBe(false);

    testable.onSearchInput({ target: { value: 'A' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(false);

    testable.onSearchInput({ target: { value: 'ciatica' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(false);

    testable.onSearchInput({ target: { value: 'Bursitis' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(true);
  });

  it('should select option, notify CVA callbacks, reset query, and close popover', () => {
    const onChange = vi.fn();
    const onTouched = vi.fn();
    const closeFn = vi.fn();
    component.registerOnChange(onChange);
    component.registerOnTouched(onTouched);

    testable.onSearchInput({ target: { value: 'Lum' } } as unknown as Event);
    testable.selectOption('Lumbalgia', closeFn);

    expect(testable.selectedValue()).toBe('Lumbalgia');
    expect(testable.searchQuery()).toBe('');
    expect(onChange).toHaveBeenCalledWith('Lumbalgia');
    expect(onTouched).toHaveBeenCalledTimes(1);
    expect(closeFn).toHaveBeenCalledTimes(1);
  });

  it('should emit optionAdded and select value on addAndSelectInline', () => {
    const addedSpy = vi.fn();
    const onChange = vi.fn();
    const closeFn = vi.fn();
    component.optionAdded.subscribe(addedSpy);
    component.registerOnChange(onChange);

    testable.onSearchInput({ target: { value: '  Bursitis trocantérica  ' } } as unknown as Event);
    testable.addAndSelectInline(closeFn);

    expect(addedSpy).toHaveBeenCalledWith('Bursitis trocantérica');
    expect(onChange).toHaveBeenCalledWith('Bursitis trocantérica');
    expect(testable.selectedValue()).toBe('Bursitis trocantérica');
    expect(closeFn).toHaveBeenCalledTimes(1);
  });

  it('should ignore addAndSelectInline when searchQuery is blank', () => {
    const addedSpy = vi.fn();
    const closeFn = vi.fn();
    component.optionAdded.subscribe(addedSpy);

    testable.onSearchInput({ target: { value: '   ' } } as unknown as Event);
    testable.addAndSelectInline(closeFn);

    expect(addedSpy).not.toHaveBeenCalled();
    expect(closeFn).not.toHaveBeenCalled();
  });

  it('should support keyboard navigation with ArrowDown, ArrowUp, Enter, and Escape', () => {
    const closeFn = vi.fn();
    const onChange = vi.fn();
    const addedSpy = vi.fn();
    component.registerOnChange(onChange);
    component.optionAdded.subscribe(addedSpy);

    // Search "Lum" -> 1 filtered option ("Lumbalgia") + 1 inline add ("Lum") = total 2
    testable.onSearchInput({ target: { value: 'Lum' } } as unknown as Event);
    expect(testable.highlightedIndex()).toBe(0);

    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }), closeFn);
    expect(testable.highlightedIndex()).toBe(1);

    // Wrap around
    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }), closeFn);
    expect(testable.highlightedIndex()).toBe(0);

    // ArrowUp wraps to last (inline add at index 1)
    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }), closeFn);
    expect(testable.highlightedIndex()).toBe(1);

    // Enter selects inline add
    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'Enter' }), closeFn);
    expect(addedSpy).toHaveBeenCalledWith('Lum');
    expect(onChange).toHaveBeenCalledWith('Lum');
    expect(closeFn).toHaveBeenCalledTimes(1);

    // Escape closes popover
    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'Escape' }), closeFn);
    expect(closeFn).toHaveBeenCalledTimes(2);
  });

  it('should sync popover width to at least 240px and reset highlight', () => {
    testable.syncTriggerWidth();
    expect(testable.popoverWidthPx()).toBeGreaterThanOrEqual(240);
    expect(testable.highlightedIndex()).toBe(0);
  });
});
