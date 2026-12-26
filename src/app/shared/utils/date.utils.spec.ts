import { describe, expect, it } from 'vitest';
import { addDaysIso, formatIsoDate, isWeekendIso, nextWeekdayIso } from './date.utils';

describe('date.utils', () => {
  describe('formatIsoDate', () => {
    it('formats a Date as YYYY-MM-DD with zero-padded month and day', () => {
      expect(formatIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
      expect(formatIsoDate(new Date(2026, 11, 25))).toBe('2026-12-25');
    });
  });

  describe('addDaysIso', () => {
    it('adds positive and negative days across month and year boundaries', () => {
      expect(addDaysIso('2026-01-30', 3)).toBe('2026-02-02');
      expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
      expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
      expect(addDaysIso('2024-03-01', -1)).toBe('2024-02-29');
    });
  });

  describe('isWeekendIso', () => {
    it('returns true for Saturday and Sunday and false for weekdays', () => {
      // 2026-12-26 is Saturday, 2026-12-27 is Sunday, 2026-12-28 is Monday
      expect(isWeekendIso('2026-12-26')).toBe(true);
      expect(isWeekendIso('2026-12-27')).toBe(true);
      expect(isWeekendIso('2026-12-25')).toBe(false);
      expect(isWeekendIso('2026-12-28')).toBe(false);
    });

    it('returns false for invalid or empty date strings', () => {
      expect(isWeekendIso('')).toBe(false);
      expect(isWeekendIso('not-a-date')).toBe(false);
      expect(isWeekendIso('26/12/2026')).toBe(false);
    });
  });

  describe('nextWeekdayIso', () => {
    it('advances Saturday by 2 days and Sunday by 1 day to Monday', () => {
      expect(nextWeekdayIso('2026-12-26')).toBe('2026-12-28');
      expect(nextWeekdayIso('2026-12-27')).toBe('2026-12-28');
    });

    it('keeps weekdays unchanged', () => {
      expect(nextWeekdayIso('2026-12-25')).toBe('2026-12-25');
      expect(nextWeekdayIso('2026-12-28')).toBe('2026-12-28');
    });

    it('returns the original input when format is invalid', () => {
      expect(nextWeekdayIso('invalid')).toBe('invalid');
    });
  });
});
