import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReferralSource, ReferralSourceService } from '../../../services/referral-source.service';
import { ReferralComboboxComponent } from './referral-combobox.component';

interface ReferralComboboxTestable {
  selectedValue: () => string;
  searchQuery: () => string;
  disabled: () => boolean;
  highlightedIndex: () => number;
  popoverWidthPx: () => number | null;
  filteredSources: () => ReferralSource[];
  canAddInline: () => boolean;
  syncTriggerWidth: () => void;
  onSearchInput: (event: Event) => void;
  selectSource: (source: ReferralSource, closeFn: () => void) => void;
  addAndSelectInline: (closeFn: () => void) => void;
  clearSelection: (event: Event) => void;
  onSearchKeydown: (event: KeyboardEvent, closeFn: () => void) => void;
  typeBadgeLabel: (source: ReferralSource) => string;
  isSelected: (source: ReferralSource) => boolean;
}

const MOCK_SOURCES: ReferralSource[] = [
  { id: 'r1', name: 'Particular / Sin referencia', type: 'other', isActive: true },
  { id: 'r2', name: 'Instagram / Redes sociales', type: 'social_media', isActive: true },
  { id: 'r3', name: 'Recomendación de otro paciente', type: 'patient', isActive: true },
  {
    id: 'r4',
    name: 'Dr. Carlos Pérez',
    type: 'doctor',
    specialty: 'Traumatología',
    isActive: true,
  },
  {
    id: 'r5',
    name: 'Dra. María Gómez',
    type: 'doctor',
    specialty: 'Fisiatría',
    isActive: true,
  },
  {
    id: 'r6',
    name: 'Dr. Ana Carlos',
    type: 'doctor',
    isActive: true,
  },
];

describe('ReferralComboboxComponent', () => {
  let fixture: ComponentFixture<ReferralComboboxComponent>;
  let component: ReferralComboboxComponent;
  let testable: ReferralComboboxTestable;
  let activeSourcesSignal: ReturnType<typeof signal<ReferralSource[]>>;
  let addReferralSourceSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    activeSourcesSignal = signal<ReferralSource[]>(MOCK_SOURCES);
    addReferralSourceSpy = vi.fn((name: string) => ({
      id: 'r-new',
      name,
      type: 'doctor' as const,
      isActive: true,
    }));

    await TestBed.configureTestingModule({
      imports: [ReferralComboboxComponent],
      providers: [
        {
          provide: ReferralSourceService,
          useValue: {
            activeSources: activeSourcesSignal.asReadonly(),
            addReferralSource: addReferralSourceSpy,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReferralComboboxComponent);
    component = fixture.componentInstance;
    testable = component as unknown as ReferralComboboxTestable;
    fixture.detectChanges();
  });

  it('should create and display placeholder when empty', () => {
    expect(component).toBeTruthy();
    const trigger = (fixture.nativeElement as HTMLElement).querySelector('button[role="combobox"]');
    expect(trigger?.textContent?.trim()).toBe('Seleccionar o buscar quién refiere...');
  });

  it('should support ControlValueAccessor writeValue, clear button, and setDisabledState', () => {
    const onChange = vi.fn();
    const onTouched = vi.fn();
    component.registerOnChange(onChange);
    component.registerOnTouched(onTouched);

    component.writeValue('  Dr. Carlos Pérez  ');
    fixture.detectChanges();
    expect(testable.selectedValue()).toBe('Dr. Carlos Pérez');
    expect(testable.isSelected(MOCK_SOURCES[3])).toBe(true);

    const el = fixture.nativeElement as HTMLElement;
    const clearBtn = el.querySelector<HTMLButtonElement>('button[aria-label="Limpiar referido"]');
    expect(clearBtn).not.toBeNull();

    // Disabled hides clear button and prevents clearSelection
    component.setDisabledState(true);
    fixture.detectChanges();
    expect(el.querySelector('button[aria-label="Limpiar referido"]')).toBeNull();
    testable.clearSelection(new Event('click'));
    expect(testable.selectedValue()).toBe('Dr. Carlos Pérez');

    // Re-enable and clear
    component.setDisabledState(false);
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('button[aria-label="Limpiar referido"]')?.click();
    expect(testable.selectedValue()).toBe('');
    expect(onChange).toHaveBeenCalledWith('');
    expect(onTouched).toHaveBeenCalledTimes(1);
  });

  it('should filter by normalized name and specialty, prioritizing startsWith matches', () => {
    expect(testable.filteredSources().length).toBe(6);

    // Search "carlos" -> "Dr. Carlos Pérez" (startsWith "carlos" after stripping "Dr.") should come before "Dr. Ana Carlos"
    testable.onSearchInput({ target: { value: 'carlos' } } as unknown as Event);
    expect(testable.filteredSources().map((s) => s.id)).toEqual(['r4', 'r6']);

    // Search by specialty (accent-insensitive)
    testable.onSearchInput({ target: { value: 'fisiatria' } } as unknown as Event);
    expect(testable.filteredSources().map((s) => s.id)).toEqual(['r5']);
  });

  it('should compute canAddInline correctly with normalized matching', () => {
    expect(testable.canAddInline()).toBe(false);

    testable.onSearchInput({ target: { value: 'A' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(false);

    // Matches "Dr. Carlos Pérez" after normalization
    testable.onSearchInput({ target: { value: 'Carlos Perez' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(false);

    // New doctor
    testable.onSearchInput({ target: { value: 'Dr. Roberto Díaz' } } as unknown as Event);
    expect(testable.canAddInline()).toBe(true);
  });

  it('should select existing source and add inline source via ReferralSourceService', () => {
    const onChange = vi.fn();
    const onTouched = vi.fn();
    const closeFn = vi.fn();
    component.registerOnChange(onChange);
    component.registerOnTouched(onTouched);

    testable.selectSource(MOCK_SOURCES[1], closeFn);
    expect(testable.selectedValue()).toBe('Instagram / Redes sociales');
    expect(onChange).toHaveBeenCalledWith('Instagram / Redes sociales');
    expect(onTouched).toHaveBeenCalledTimes(1);
    expect(closeFn).toHaveBeenCalledTimes(1);

    testable.onSearchInput({ target: { value: '  Dr. Roberto Díaz  ' } } as unknown as Event);
    testable.addAndSelectInline(closeFn);
    expect(addReferralSourceSpy).toHaveBeenCalledWith('Dr. Roberto Díaz', 'doctor');
    expect(testable.selectedValue()).toBe('Dr. Roberto Díaz');
    expect(onChange).toHaveBeenLastCalledWith('Dr. Roberto Díaz');
    expect(closeFn).toHaveBeenCalledTimes(2);
  });

  it('should support keyboard navigation (ArrowDown, ArrowUp, Enter, Escape)', () => {
    const closeFn = vi.fn();
    const onChange = vi.fn();
    component.registerOnChange(onChange);

    // Search "Fisiatria" -> 1 match (r5) + 1 inline ("Fisiatria") = 2 items
    testable.onSearchInput({ target: { value: 'Fisiatria' } } as unknown as Event);
    expect(testable.highlightedIndex()).toBe(0);

    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }), closeFn);
    expect(testable.highlightedIndex()).toBe(1);

    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }), closeFn);
    expect(testable.highlightedIndex()).toBe(0);

    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'Enter' }), closeFn);
    expect(testable.selectedValue()).toBe('Dra. María Gómez');
    expect(onChange).toHaveBeenCalledWith('Dra. María Gómez');
    expect(closeFn).toHaveBeenCalledTimes(1);

    testable.onSearchKeydown(new KeyboardEvent('keydown', { key: 'Escape' }), closeFn);
    expect(closeFn).toHaveBeenCalledTimes(2);
  });

  it('should return specialty or fallback type label in typeBadgeLabel', () => {
    expect(testable.typeBadgeLabel(MOCK_SOURCES[0])).toBe('Base');
    expect(testable.typeBadgeLabel(MOCK_SOURCES[1])).toBe('Redes');
    expect(testable.typeBadgeLabel(MOCK_SOURCES[2])).toBe('Paciente');
    expect(testable.typeBadgeLabel(MOCK_SOURCES[3])).toBe('Traumatología');
    expect(testable.typeBadgeLabel(MOCK_SOURCES[5])).toBe('Médico');
  });
});
