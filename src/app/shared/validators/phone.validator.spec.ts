import { FormControl } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { venezuelanMobileValidator } from './phone.validator';

describe('venezuelanMobileValidator', () => {
  const validator = venezuelanMobileValidator();

  it('returns null for empty or whitespace-only values', () => {
    expect(validator(new FormControl(''))).toBeNull();
    expect(validator(new FormControl('   '))).toBeNull();
    expect(validator(new FormControl(null))).toBeNull();
  });

  it('accepts valid Venezuelan mobile and landline numbers with or without +58', () => {
    const validNumbers = [
      '04121234567',
      '0414-123-4567',
      '0416 123 4567',
      '04221234567',
      '0424(123)4567',
      '04261234567',
      '02121234567',
      '+58 412 1234567',
      '+58-0414-1234567',
      '+58 212 9876543',
    ];

    for (const num of validNumbers) {
      expect(validator(new FormControl(num)), `Expected ${num} to be valid`).toBeNull();
    }
  });

  it('rejects invalid Venezuelan prefixes, lengths, or characters', () => {
    const invalidNumbers = [
      '04151234567',
      '0412123456',
      '041212345678',
      '+58 412 12345',
      '+58 412 abc4567',
      '1234567890',
    ];

    for (const num of invalidNumbers) {
      expect(validator(new FormControl(num)), `Expected ${num} to be invalid`).toEqual({
        invalidVzlaMobile: true,
      });
    }
  });

  it('accepts valid international numbers with 7 to 15 digits', () => {
    expect(validator(new FormControl('+1 305 555 0199'))).toBeNull();
    expect(validator(new FormControl('+57 300 123 4567'))).toBeNull();
    expect(validator(new FormControl('+34 612 345 678'))).toBeNull();
  });

  it('rejects malformed or out-of-range international numbers', () => {
    expect(validator(new FormControl('+1 123'))).toEqual({ invalidIntlPhone: true });
    expect(validator(new FormControl('+1 1234567890123456'))).toEqual({ invalidIntlPhone: true });
    expect(validator(new FormControl('+57 300 abc 4567'))).toEqual({ invalidIntlPhone: true });
  });
});
