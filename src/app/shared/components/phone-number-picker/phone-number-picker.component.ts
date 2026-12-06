import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  signal,
} from '@angular/core';
import {
  ControlValueAccessor,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';

export type CountryIso = 'VE' | 'CO' | 'US' | 'ES' | 'AR' | 'CL' | 'MX';

export interface CountryDialOption {
  code: CountryIso;
  name: string;
  dialCode: string;
  placeholder: string;
}

const COUNTRY_DIAL_OPTIONS: CountryDialOption[] = [
  { code: 'VE', name: 'Venezuela', dialCode: '+58', placeholder: '414-3958194' },
  { code: 'CO', name: 'Colombia', dialCode: '+57', placeholder: '300-1234567' },
  { code: 'US', name: 'Estados Unidos', dialCode: '+1', placeholder: '305-5550199' },
  { code: 'ES', name: 'España', dialCode: '+34', placeholder: '612-345678' },
  { code: 'AR', name: 'Argentina', dialCode: '+54', placeholder: '11-55551234' },
  { code: 'CL', name: 'Chile', dialCode: '+56', placeholder: '9-12345678' },
  { code: 'MX', name: 'México', dialCode: '+52', placeholder: '55-12345678' },
];

@Component({
  selector: 'app-phone-number-picker',
  imports: [HlmInputGroupImports, HlmPopoverImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => PhoneNumberPickerComponent),
      multi: true,
    },
  ],
  templateUrl: './phone-number-picker.component.html',
})
export class PhoneNumberPickerComponent implements ControlValueAccessor {
  readonly inputId = input<string>('phone-number-input');

  protected readonly countries = COUNTRY_DIAL_OPTIONS;
  protected readonly selectedCode = signal<CountryIso>('VE');
  protected readonly localNumber = signal<string>('');
  protected readonly countrySearch = signal<string>('');
  protected readonly disabled = signal<boolean>(false);

  protected readonly selectedCountry = computed(
    () =>
      this.countries.find((c) => c.code === this.selectedCode()) ??
      this.countries[0],
  );

  protected readonly filteredCountries = computed(() => {
    const q = this.countrySearch().trim().toLowerCase();
    if (!q) return this.countries;
    return this.countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dialCode.includes(q) ||
        c.code.toLowerCase().includes(q),
    );
  });

  private onChange: (val: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string | null): void {
    const raw = (value ?? '').trim();
    if (!raw) {
      this.selectedCode.set('VE');
      this.localNumber.set('');
      return;
    }

    const matched = this.countries.find((c) => raw.startsWith(c.dialCode));
    if (matched) {
      this.selectedCode.set(matched.code);
      this.localNumber.set(raw.slice(matched.dialCode.length).trim());
      return;
    }

    this.selectedCode.set('VE');
    this.localNumber.set(raw);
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

  protected selectCountry(country: CountryDialOption, closeFn: () => void): void {
    this.selectedCode.set(country.code);
    this.countrySearch.set('');
    this.emitCombined();
    closeFn();
  }

  protected onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.countrySearch.set(target?.value ?? '');
  }

  protected onLocalInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.localNumber.set(target?.value ?? '');
    this.emitCombined();
  }

  protected markTouched(): void {
    this.onTouched();
  }

  private emitCombined(): void {
    const local = this.localNumber().trim();
    if (!local) {
      this.onChange('');
      return;
    }
    this.onChange(`${this.selectedCountry().dialCode} ${local}`);
  }
}
