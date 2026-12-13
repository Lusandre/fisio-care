import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCalendar, lucideChevronLeft, lucideChevronRight } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { isWeekendIso } from '../../utils/date.utils';

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

const WEEKDAY_LABELS_ES = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'] as const;

interface CalendarDayCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
  isDisabled: boolean;
  isToday: boolean;
  isSelected: boolean;
}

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

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const d = new Date(year, monthIndex, day);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

@Component({
  selector: 'app-date-input-es',
  imports: [HlmInputImports, HlmPopoverImports, HlmButton, NgIcon],
  providers: [
    provideIcons({ lucideCalendar, lucideChevronLeft, lucideChevronRight }),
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
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './date-input-es.component.html',
})
export class DateInputEsComponent implements ControlValueAccessor, Validator {
  readonly inputId = input<string>('date-es-input');
  readonly placeholder = input<string>('DD/MM/AAAA');
  readonly min = input<string>('');
  readonly max = input<string>('');
  readonly disableWeekends = input<boolean>(false);

  protected readonly weekdayLabels = WEEKDAY_LABELS_ES;

  protected readonly displayValue = signal<string>('');
  protected readonly isoValue = signal<string>('');
  protected readonly disabled = signal<boolean>(false);
  protected readonly popoverState = signal<'open' | 'closed'>('closed');

  private readonly now = new Date();
  private readonly todayIso = toIsoDate(
    this.now.getFullYear(),
    this.now.getMonth(),
    this.now.getDate(),
  );

  protected readonly viewYear = signal<number>(this.now.getFullYear());
  protected readonly viewMonth = signal<number>(this.now.getMonth());

  protected readonly monthYearLabel = computed(
    () => `${MONTH_NAMES_ES[this.viewMonth()]} ${this.viewYear()}`,
  );

  protected readonly calendarDays = computed<CalendarDayCell[]>(() => {
    const year = this.viewYear();
    const month = this.viewMonth();
    const minIso = this.min();
    const maxIso = this.max();
    const noWeekends = this.disableWeekends();
    const selected = this.isoValue();

    const firstOfMonth = new Date(year, month, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // Lunes = 0 .. Domingo = 6
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const cells: CalendarDayCell[] = [];
    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - startOffset + 1;
      const cellDate = new Date(year, month, dayNum);
      const iso = toIsoDate(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate());
      const inCurrentMonth = cellDate.getMonth() === month;
      const beforeMin = Boolean(minIso) && iso < minIso;
      const afterMax = Boolean(maxIso) && iso > maxIso;
      const isWeekend = cellDate.getDay() === 0 || cellDate.getDay() === 6;

      cells.push({
        iso,
        day: cellDate.getDate(),
        inCurrentMonth,
        isDisabled: beforeMin || afterMax || (noWeekends && isWeekend),
        isToday: iso === this.todayIso,
        isSelected: iso === selected,
      });
    }
    return cells;
  });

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
      this.syncCalendarMonthToIso(raw);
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
    const parsed = esDisplayToIso(text);
    if (!parsed) return { invalidDateEs: true };
    const minIso = this.min();
    if (minIso && parsed < minIso) return { minDate: true };
    const maxIso = this.max();
    if (maxIso && parsed > maxIso) return { maxDate: true };
    if (this.disableWeekends() && isWeekendIso(parsed)) return { weekendDate: true };
    return null;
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
      this.syncCalendarMonthToIso(parsedIso);
      this.onChange(parsedIso);
    } else {
      this.isoValue.set('');
      this.onChange('');
    }
    this.onValidatorChange();
  }

  protected onPopoverStateChange(state: 'open' | 'closed'): void {
    this.popoverState.set(state);
    if (state === 'open') {
      const targetIso = this.isoValue() || this.min() || this.todayIso;
      this.syncCalendarMonthToIso(targetIso);
    }
  }

  protected prevMonth(): void {
    const m = this.viewMonth();
    if (m === 0) {
      this.viewMonth.set(11);
      this.viewYear.update((y) => y - 1);
    } else {
      this.viewMonth.set(m - 1);
    }
  }

  protected nextMonth(): void {
    const m = this.viewMonth();
    if (m === 11) {
      this.viewMonth.set(0);
      this.viewYear.update((y) => y + 1);
    } else {
      this.viewMonth.set(m + 1);
    }
  }

  protected selectDay(cell: CalendarDayCell): void {
    if (cell.isDisabled || this.disabled()) return;
    this.isoValue.set(cell.iso);
    this.displayValue.set(isoToEsDisplay(cell.iso));
    this.syncCalendarMonthToIso(cell.iso);
    this.onChange(cell.iso);
    this.onTouched();
    this.onValidatorChange();
    this.popoverState.set('closed');
  }

  protected markTouched(): void {
    this.onTouched();
  }

  private syncCalendarMonthToIso(iso: string): void {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) return;
    this.viewYear.set(Number(match[1]));
    this.viewMonth.set(Number(match[2]) - 1);
  }
}
