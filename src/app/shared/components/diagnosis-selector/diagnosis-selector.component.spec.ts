import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DiagnosisSelectorComponent } from './diagnosis-selector.component';

interface DiagnosisSelectorTestable {
  selectedItems: () => string[];
  searchQuery: () => string;
  disabled: () => boolean;
  isAddModalOpen: () => boolean;
  newDiagnosisText: () => string;
  modalError: () => string;
  availableOptions: () => string[];
  onSearchInput: (event: Event) => void;
  selectOption: (option: string, closeFn: () => void) => void;
  openAddFromDropdown: (closeFn: () => void) => void;
  removeItem: (item: string) => void;
  openAddModal: () => void;
  closeAddModal: () => void;
  onNewDiagnosisInput: (event: Event) => void;
  submitNewDiagnosis: (event?: Event) => void;
}

describe('DiagnosisSelectorComponent', () => {
  let fixture: ComponentFixture<DiagnosisSelectorComponent>;
  let component: DiagnosisSelectorComponent;
  let testable: DiagnosisSelectorTestable;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DiagnosisSelectorComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(DiagnosisSelectorComponent);
    component = fixture.componentInstance;
    testable = component as unknown as DiagnosisSelectorTestable;
    fixture.componentRef.setInput('options', [
      'Lumbalgia',
      'Cervicalgia',
      'Tendinitis rotuliana',
      'Esguince de tobillo',
    ]);
    fixture.detectChanges();
  });

  it('should create and show placeholder when no diagnosis is selected', () => {
    expect(component).toBeTruthy();
    const trigger = (fixture.nativeElement as HTMLElement).querySelector('#ev-dx');
    expect(trigger?.textContent?.trim()).toContain(
      'Seleccionar diagnóstico o motivo de consulta...',
    );
  });

  it('should parse comma-separated diagnoses on writeValue and render chips', () => {
    component.writeValue('Lumbalgia, Cervicalgia');
    fixture.detectChanges();

    expect(testable.selectedItems()).toEqual(['Lumbalgia', 'Cervicalgia']);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('2');
    expect(el.textContent).toContain('diagnósticos seleccionados');
    expect(el.querySelector('button[aria-label="Quitar Lumbalgia"]')).not.toBeNull();

    component.writeValue('Lumbalgia');
    fixture.detectChanges();
    expect(el.textContent).toContain('diagnóstico seleccionado');

    component.writeValue(null);
    fixture.detectChanges();
    expect(testable.selectedItems()).toEqual([]);
  });

  it('should filter availableOptions excluding already selected items and matching searchQuery', () => {
    component.writeValue('Lumbalgia');
    expect(testable.availableOptions()).toEqual([
      'Cervicalgia',
      'Tendinitis rotuliana',
      'Esguince de tobillo',
    ]);

    testable.onSearchInput({ target: { value: 'tend' } } as unknown as Event);
    expect(testable.availableOptions()).toEqual(['Tendinitis rotuliana']);
  });

  it('should select option without duplicates and emit comma-joined CVA value', () => {
    const onChange = vi.fn();
    const onTouched = vi.fn();
    const closeFn = vi.fn();
    component.registerOnChange(onChange);
    component.registerOnTouched(onTouched);

    testable.selectOption('Lumbalgia', closeFn);
    expect(testable.selectedItems()).toEqual(['Lumbalgia']);
    expect(onChange).toHaveBeenCalledWith('Lumbalgia');
    expect(onTouched).toHaveBeenCalledTimes(1);
    expect(closeFn).toHaveBeenCalledTimes(1);

    // Duplicate (different case) should not be added twice
    testable.selectOption('lumbalgia', closeFn);
    expect(testable.selectedItems()).toEqual(['Lumbalgia']);

    testable.selectOption('Cervicalgia', closeFn);
    expect(testable.selectedItems()).toEqual(['Lumbalgia', 'Cervicalgia']);
    expect(onChange).toHaveBeenLastCalledWith('Lumbalgia, Cervicalgia');
  });

  it('should remove item when enabled and ignore removeItem when disabled', () => {
    const onChange = vi.fn();
    const onTouched = vi.fn();
    component.registerOnChange(onChange);
    component.registerOnTouched(onTouched);
    component.writeValue('Lumbalgia, Cervicalgia');
    fixture.detectChanges();

    component.setDisabledState(true);
    fixture.detectChanges();
    testable.removeItem('Lumbalgia');
    expect(testable.selectedItems()).toEqual(['Lumbalgia', 'Cervicalgia']);
    expect(onChange).not.toHaveBeenCalled();

    component.setDisabledState(false);
    fixture.detectChanges();
    const removeBtn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Quitar Lumbalgia"]',
    );
    removeBtn?.click();
    fixture.detectChanges();

    expect(testable.selectedItems()).toEqual(['Cervicalgia']);
    expect(onChange).toHaveBeenCalledWith('Cervicalgia');
    expect(onTouched).toHaveBeenCalledTimes(1);
  });

  it('should handle add-diagnosis modal validation, submission, and cancel', () => {
    const addedSpy = vi.fn();
    const onChange = vi.fn();
    const onTouched = vi.fn();
    const closeDropdown = vi.fn();
    component.optionAdded.subscribe(addedSpy);
    component.registerOnChange(onChange);
    component.registerOnTouched(onTouched);

    testable.openAddFromDropdown(closeDropdown);
    fixture.detectChanges();
    expect(closeDropdown).toHaveBeenCalledTimes(1);
    expect(testable.isAddModalOpen()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]')).not.toBeNull();

    // Too short -> error
    testable.onNewDiagnosisInput({ target: { value: 'Ab' } } as unknown as Event);
    testable.submitNewDiagnosis();
    fixture.detectChanges();
    expect(testable.modalError()).toContain('al menos 3 caracteres');
    expect(addedSpy).not.toHaveBeenCalled();

    // Typing clears error
    testable.onNewDiagnosisInput({ target: { value: '  Fascitis plantar  ' } } as unknown as Event);
    expect(testable.modalError()).toBe('');

    // Valid submit emits optionAdded, selects item, closes modal
    testable.submitNewDiagnosis();
    fixture.detectChanges();
    expect(addedSpy).toHaveBeenCalledWith('Fascitis plantar');
    expect(testable.selectedItems()).toEqual(['Fascitis plantar']);
    expect(onChange).toHaveBeenCalledWith('Fascitis plantar');
    expect(testable.isAddModalOpen()).toBe(false);
    expect(onTouched).toHaveBeenCalledTimes(1);

    // Open and close modal
    testable.openAddModal();
    fixture.detectChanges();
    expect(testable.isAddModalOpen()).toBe(true);
    testable.closeAddModal();
    fixture.detectChanges();
    expect(testable.isAddModalOpen()).toBe(false);
  });
});
