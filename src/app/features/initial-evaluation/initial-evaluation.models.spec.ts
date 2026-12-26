import { describe, expect, it } from 'vitest';
import {
  InitialEvaluationRecord,
  calculateAgeFromBirthDate,
  formatCedulaThousands,
  formatIsoToEsDate,
  getCompletedStep,
  isPlusTherapy,
  isStepCompleted,
  normalizeLegacyTherapyName,
} from './initial-evaluation.models';

describe('initial-evaluation.models helpers', () => {
  it('computes completed steps according to status and lastCompletedStep', () => {
    const base = {} as InitialEvaluationRecord;
    expect(getCompletedStep(base)).toBe(5);
    expect(getCompletedStep({ ...base, status: 'completada', lastCompletedStep: 2 })).toBe(5);
    expect(getCompletedStep({ ...base, status: 'en_progreso', lastCompletedStep: 3 })).toBe(3);
    expect(getCompletedStep({ ...base, status: 'en_progreso', lastCompletedStep: 99 })).toBe(5);
    expect(getCompletedStep({ ...base, status: 'en_progreso', lastCompletedStep: -4 })).toBe(0);
    expect(getCompletedStep({ ...base, status: 'en_progreso' })).toBe(1);

    expect(isStepCompleted({ ...base, status: 'en_progreso', lastCompletedStep: 3 }, 3)).toBe(true);
    expect(isStepCompleted({ ...base, status: 'en_progreso', lastCompletedStep: 3 }, 4)).toBe(false);
  });

  it('normalizes legacy (+Plus) suffixes and identifies Plus therapies', () => {
    expect(normalizeLegacyTherapyName('Ondas de Choque (+Plus)')).toBe('Ondas de Choque');
    expect(isPlusTherapy('Ondas de Choque')).toBe(true);
    expect(isPlusTherapy('Tecarterapia (+Plus)')).toBe(true);
    expect(isPlusTherapy('Láser de Alta Potencia')).toBe(true);
    expect(isPlusTherapy('Electroterapia')).toBe(false);
  });

  it('formats ISO dates to DD/MM/YYYY and handles null/empty/invalid inputs', () => {
    expect(formatIsoToEsDate('2026-08-04')).toBe('04/08/2026');
    expect(formatIsoToEsDate('2026-08-04T10:30:00Z')).toBe('04/08/2026');
    expect(formatIsoToEsDate('')).toBe('');
    expect(formatIsoToEsDate(null)).toBe('');
    expect(formatIsoToEsDate('invalid')).toBe('invalid');
  });

  it('formats cedula digits with thousand separators up to 9 digits', () => {
    expect(formatCedulaThousands('')).toBe('');
    expect(formatCedulaThousands('12345678')).toBe('12.345.678');
    expect(formatCedulaThousands('V-20.123.456')).toBe('20.123.456');
    expect(formatCedulaThousands('123456789012')).toBe('123.456.789');
  });

  it('calculates age accurately before and after birthday in the current year', () => {
    expect(calculateAgeFromBirthDate('1990-06-15', '2026-06-14')).toBe(35);
    expect(calculateAgeFromBirthDate('1990-06-15', '2026-06-15')).toBe(36);
    expect(calculateAgeFromBirthDate('', '2026-06-15')).toBe(0);
    expect(calculateAgeFromBirthDate('invalid', '2026-06-15')).toBe(0);
  });
});
