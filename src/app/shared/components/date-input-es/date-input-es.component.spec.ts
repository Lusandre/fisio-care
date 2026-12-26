import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DateInputEsComponent } from './date-input-es.component';

interface CalendarDayCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
  isDisabled: boolean;
  isToday: boolean;
  isSelected: boolean;
}

interface DateInputEsTestable {
  displayValue: () => string;
  isoValue: () => string;
  disabled: () => boolean;
  popoverState: () => 'open' | 'closed';
  viewYear: () => number;
  viewMonth: () => number;
  monthYearLabel: () => string;
  calendarDays: () => CalendarDayCell[];
  onTextInput: (event: Event) => void;
  onPopoverStateChange: (state: 'open' | 'closed') => void;
  prevMonth: () => void;
  nextMonth: () => void;
  selectDay: (cell: CalendarDayCell) => void;
  markTouched: () => void;
}

describe('DateInputEsComponent', () => {
  let fixture: ComponentFixture<DateInputEsComponent>;
  let component: DateInputEsComponent;
  let testable: DateInputEsTestable;
  const dummyControl = new FormControl('');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DateInputEsComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(DateInputEsComponent);
    component = fixture.componentInstance;
    testable = component as unknown as DateInputEsTestable;
    fixture.detectChanges();
  });

  it('should create with default inputs', () => {
    expect(component).toBeTruthy();
    const inputEl = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input');
    expect(inputEl?.id).toBe('date-es-input');
    expect(inputEl?.placeholder).toBe('DD/MM/AAAA');
  });

  it('should convert ISO date to DD/MM/YYYY on writeValue and sync calendar month', () => {
    component.writeValue('2026-05-15');
    fixture.detectChanges();

    expect(testable.isoValue()).toBe('2026-05-15');
    expect(testable.displayValue()).toBe('15/05/2026');
    expect(testable.monthYearLabel()).toBe('Mayo 2026');
  });

  it('should clear values on writeValue(null) and handle non-ISO text gracefully', () => {
    component.writeValue('2026-05-15');
    component.writeValue(null);
    expect(testable.isoValue()).toBe('');
    expect(testable.displayValue()).toBe('');

    component.writeValue('bad-date');
    expect(testable.isoValue()).toBe('');
    expect(testable.displayValue()).toBe('bad-date');
  });

  it('should disable input and trigger button on setDisabledState(true)', () => {
    component.setDisabledState(true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const inputEl = el.querySelector<HTMLInputElement>('input');
    const triggerBtn = el.querySelector<HTMLButtonElement>('button[aria-label="Abrir calendario"]');
    expect(inputEl?.disabled).toBe(true);
    expect(triggerBtn?.disabled).toBe(true);
  });

  it('should mask typed digits and emit ISO date when valid', () => {
    const onChange = vi.fn();
    const onValidatorChange = vi.fn();
    component.registerOnChange(onChange);
    component.registerOnValidatorChange(onValidatorChange);

    const fakeInput = { value: '15052026' } as HTMLInputElement;
    testable.onTextInput({ target: fakeInput } as unknown as Event);

    expect(fakeInput.value).toBe('15/05/2026');
    expect(testable.displayValue()).toBe('15/05/2026');
    expect(testable.isoValue()).toBe('2026-05-15');
    expect(onChange).toHaveBeenCalledWith('2026-05-15');
    expect(onValidatorChange).toHaveBeenCalled();
  });

  it('should emit empty string for partial or impossible dates on text input', () => {
    const onChange = vi.fn();
    component.registerOnChange(onChange);

    testable.onTextInput({ target: { value: '31022026' } } as unknown as Event);
    expect(testable.displayValue()).toBe('31/02/2026');
    expect(testable.isoValue()).toBe('');
    expect(onChange).toHaveBeenCalledWith('');

    testable.onTextInput({ target: { value: '' } } as unknown as Event);
    expect(testable.displayValue()).toBe('');
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('should validate empty, invalid, min, max, and weekend dates', () => {
    // Empty is valid (required is handled externally)
    expect(component.validate(dummyControl)).toBeNull();

    // Impossible calendar date
    testable.onTextInput({ target: { value: '31022026' } } as unknown as Event);
    expect(component.validate(dummyControl)).toEqual({ invalidDateEs: true });

    // Min and max constraints
    fixture.componentRef.setInput('min', '2026-05-10');
    fixture.componentRef.setInput('max', '2026-05-20');
    fixture.detectChanges();

    component.writeValue('2026-05-05');
    expect(component.validate(dummyControl)).toEqual({ minDate: true });

    component.writeValue('2026-05-25');
    expect(component.validate(dummyControl)).toEqual({ maxDate: true });

    // Valid weekday within range (2026-05-15 is Friday)
    component.writeValue('2026-05-15');
    expect(component.validate(dummyControl)).toBeNull();

    // Weekend constraint (2026-05-16 is Saturday)
    fixture.componentRef.setInput('disableWeekends', true);
    fixture.detectChanges();
    component.writeValue('2026-05-16');
    expect(component.validate(dummyControl)).toEqual({ weekendDate: true });

    // Weekday still valid with disableWeekends
    component.writeValue('2026-05-15');
    expect(component.validate(dummyControl)).toBeNull();
  });

  it('should navigate across months and year boundaries', () => {
    component.writeValue('2026-01-15');
    expect(testable.monthYearLabel()).toBe('Enero 2026');

    testable.prevMonth();
    expect(testable.monthYearLabel()).toBe('Diciembre 2025');

    testable.nextMonth();
    expect(testable.monthYearLabel()).toBe('Enero 2026');
  });

  it('should select enabled calendar day and ignore disabled day', () => {
    const onChange = vi.fn();
    const onTouched = vi.fn();
    component.registerOnChange(onChange);
    component.registerOnTouched(onTouched);

    fixture.componentRef.setInput('min', '2026-05-10');
    fixture.componentRef.setInput('disableWeekends', true);
    component.writeValue('2026-05-15');
    fixture.detectChanges();

    const days = testable.calendarDays();
    expect(days.length % 7).toBe(0);

    const disabledDay = days.find((d) => d.iso === '2026-05-09');
    expect(disabledDay?.isDisabled).toBe(true);
    if (disabledDay) {
      testable.selectDay(disabledDay);
    }
    expect(onChange).not.toHaveBeenCalled();

    const weekendDay = days.find((d) => d.iso === '2026-05-16');
    expect(weekendDay?.isDisabled).toBe(true);

    const enabledDay = days.find((d) => d.iso === '2026-05-18');
    expect(enabledDay?.isDisabled).toBe(false);
    if (enabledDay) {
      testable.selectDay(enabledDay);
    }
    expect(testable.isoValue()).toBe('2026-05-18');
    expect(testable.displayValue()).toBe('18/05/2026');
    expect(testable.popoverState()).toBe('closed');
    expect(onChange).toHaveBeenCalledWith('2026-05-18');
    expect(onTouched).toHaveBeenCalledTimes(1);
  });

  it('should sync calendar month when opening popover and call onTouched on blur', () => {
    const onTouched = vi.fn();
    component.registerOnTouched(onTouched);
    fixture.componentRef.setInput('min', '2027-08-01');
    fixture.detectChanges();

    testable.onPopoverStateChange('open');
    expect(testable.popoverState()).toBe('open');
    expect(testable.monthYearLabel()).toBe('Agosto 2027');

    const inputEl = (fixture.nativeElement as HTMLElement).querySelector('input');
    inputEl?.dispatchEvent(new Event('blur'));
    expect(onTouched).toHaveBeenCalledTimes(1);
  });
});
