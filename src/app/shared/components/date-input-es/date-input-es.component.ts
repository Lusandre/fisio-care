import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  forwardRef,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import { HlmInputImports } from '@spartan-ng/helm/input';

function isoToEsDisplay(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return '';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function esDisplayToIso(display: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(display.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatMaskedDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

@Component({
  selector: 'app-date-input-es',
  imports: [HlmInputImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => DateInputEsComponent),
      multi: true,
    },
    {
      provide: NG_VALIDATORS,
      useExisting: forwardRef(() => DateInputEsComponent),
      multi: true,
    },
  ],
  templateUrl: './date-input-es.component.html',
})
export class DateInputEsComponent implements ControlValueAccessor, Validator {
  private readonly nativePicker = viewChild<ElementRef<HTMLInputElement>>('nativePicker');

  readonly inputId = input<string>('date-es-input');
  readonly placeholder = input<string>('DD/MM/AAAA');
  readonly max = input<string>('');

  protected readonly displayValue = signal<string>('');
  protected readonly isoValue = signal<string>('');
  protected readonly disabled = signal<boolean>(false);

  private onChange: (val: string) => void = () => {};
  private onTouched: () => void = () => {};
  private onValidatorChange: () => void = () => {};

  writeValue(value: string | null): void {
    const raw = (value ?? '').trim();
    if (!raw) {
      this.isoValue.set('');
      this.displayValue.set('');
      return;
    }
    const formatted = isoToEsDisplay(raw);
    if (formatted) {
      this.isoValue.set(raw);
      this.displayValue.set(formatted);
    } else {
      this.isoValue.set('');
      this.displayValue.set(raw);
    }
  }

  registerOnChange(fn: (val: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  registerOnValidatorChange(fn: () => void): void {
    this.onValidatorChange = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  validate(_control: AbstractControl): ValidationErrors | null {
    const text = this.displayValue().trim();
    if (!text) return null;
    return esDisplayToIso(text) ? null : { invalidDateEs: true };
  }

  protected onTextInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const masked = formatMaskedDigits(inputEl?.value ?? '');
    if (inputEl && inputEl.value !== masked) {
      inputEl.value = masked;
    }
    this.displayValue.set(masked);

    if (!masked) {
      this.isoValue.set('');
      this.onChange('');
      this.onValidatorChange();
      return;
    }

    const parsedIso = esDisplayToIso(masked);
    if (parsedIso) {
      this.isoValue.set(parsedIso);
      this.onChange(parsedIso);
    } else {
      this.isoValue.set('');
      this.onChange('');
    }
    this.onValidatorChange();
  }

  protected onNativeDateChange(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const iso = (inputEl?.value ?? '').trim();
    this.isoValue.set(iso);
    this.displayValue.set(isoToEsDisplay(iso));
    this.onChange(iso);
    this.onTouched();
    this.onValidatorChange();
  }

  protected openNativePicker(): void {
    if (this.disabled()) return;
    const el = this.nativePicker()?.nativeElement;
    if (!el) return;
    const pickerEl = el as HTMLInputElement & { showPicker?: () => void };
    if (typeof pickerEl.showPicker === 'function') {
      pickerEl.showPicker();
    } else {
      el.focus();
      el.click();
    }
  }

  protected markTouched(): void {
    this.onTouched();
  }
}
