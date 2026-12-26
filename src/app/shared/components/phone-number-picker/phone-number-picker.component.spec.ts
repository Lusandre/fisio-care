import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CountryDialOption,
  CountryIso,
  PhoneNumberPickerComponent,
} from './phone-number-picker.component';

interface PhoneNumberPickerTestable {
  countries: CountryDialOption[];
  selectedCode: () => CountryIso;
  localNumber: () => string;
  countrySearch: () => string;
  disabled: () => boolean;
  selectedCountry: () => CountryDialOption;
  filteredCountries: () => CountryDialOption[];
  selectCountry: (country: CountryDialOption, closeFn: () => void) => void;
  onSearchInput: (event: Event) => void;
  onLocalInput: (event: Event) => void;
  markTouched: () => void;
}

describe('PhoneNumberPickerComponent', () => {
  let fixture: ComponentFixture<PhoneNumberPickerComponent>;
  let component: PhoneNumberPickerComponent;
  let testable: PhoneNumberPickerTestable;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PhoneNumberPickerComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PhoneNumberPickerComponent);
    component = fixture.componentInstance;
    testable = component as unknown as PhoneNumberPickerTestable;
    fixture.detectChanges();
  });

  it('should create defaulting to Venezuela (+58)', () => {
    expect(component).toBeTruthy();
    expect(testable.selectedCountry().code).toBe('VE');
    expect(testable.selectedCountry().dialCode).toBe('+58');

    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector<HTMLInputElement>('input[type="tel"]');
    expect(input?.id).toBe('phone-number-input');
    expect(input?.placeholder).toBe('414-3958194');
  });

  it('should parse international dial codes and fallback to VE on writeValue', () => {
    component.writeValue('+57 300-1234567');
    fixture.detectChanges();
    expect(testable.selectedCode()).toBe('CO');
    expect(testable.localNumber()).toBe('300-1234567');

    component.writeValue('414-9998877');
    fixture.detectChanges();
    expect(testable.selectedCode()).toBe('VE');
    expect(testable.localNumber()).toBe('414-9998877');

    component.writeValue(null);
    fixture.detectChanges();
    expect(testable.selectedCode()).toBe('VE');
    expect(testable.localNumber()).toBe('');
  });

  it('should disable both country trigger and tel input on setDisabledState(true)', () => {
    component.setDisabledState(true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector<HTMLButtonElement>(
      'button[aria-label="Seleccionar código de país"]',
    );
    const input = el.querySelector<HTMLInputElement>('input[type="tel"]');
    expect(trigger?.disabled).toBe(true);
    expect(input?.disabled).toBe(true);
  });

  it('should emit combined dial code and local number on input, or empty string when blank', () => {
    const onChange = vi.fn();
    component.registerOnChange(onChange);

    testable.onLocalInput({ target: { value: '412-5551234' } } as unknown as Event);
    expect(onChange).toHaveBeenCalledWith('+58 412-5551234');

    testable.onLocalInput({ target: { value: '   ' } } as unknown as Event);
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('should update dial code, clear search, re-emit value, and close on selectCountry', () => {
    const onChange = vi.fn();
    const closeFn = vi.fn();
    component.registerOnChange(onChange);
    component.writeValue('+58 414-1112233');

    testable.onSearchInput({ target: { value: 'españa' } } as unknown as Event);
    const spain = testable.filteredCountries()[0];
    expect(spain?.code).toBe('ES');

    testable.selectCountry(spain, closeFn);
    expect(testable.selectedCode()).toBe('ES');
    expect(testable.countrySearch()).toBe('');
    expect(onChange).toHaveBeenCalledWith('+34 414-1112233');
    expect(closeFn).toHaveBeenCalledTimes(1);
  });

  it('should filter countries by name, dialCode, or ISO code', () => {
    testable.onSearchInput({ target: { value: '+52' } } as unknown as Event);
    expect(testable.filteredCountries().map((c) => c.code)).toEqual(['MX']);

    testable.onSearchInput({ target: { value: 'cl' } } as unknown as Event);
    expect(testable.filteredCountries().map((c) => c.code)).toEqual(['CL']);

    testable.onSearchInput({ target: { value: '' } } as unknown as Event);
    expect(testable.filteredCountries().length).toBe(7);
  });

  it('should call onTouched on tel input blur', () => {
    const onTouched = vi.fn();
    component.registerOnTouched(onTouched);

    const input = (fixture.nativeElement as HTMLElement).querySelector('input[type="tel"]');
    input?.dispatchEvent(new Event('blur'));
    expect(onTouched).toHaveBeenCalledTimes(1);
  });
});
