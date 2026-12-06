import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const VE_PREFIX_REGEX = /^(?:412|414|416|422|424|426|2\d{2})\d{7}$/;
const INTL_FORMAT_REGEX = /^\+\d{1,4}[\s-]*[\d\s()-]+$/;

/**
 * Validates Venezuelan numbers (+58: 0412, 0414, 0416, 0422, 0424, 0426, and 02xx).
 * For any other country code (+57, +1, +34, etc.), skips Venezuelan prefix/length rules
 * and only enforces basic international digit/character validity (7-15 total digits).
 */
export function venezuelanMobileValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '').trim();
    if (!val) return null;

    if (val.startsWith('+58') || !val.startsWith('+')) {
      const withoutCountry = val.replace(/^\+58[\s-]*/, '');
      if (!/^[\d\s()-]+$/.test(withoutCountry)) {
        return { invalidVzlaMobile: true };
      }
      const normalized = withoutCountry.replace(/[\s()-]/g, '').replace(/^0/, '');
      return VE_PREFIX_REGEX.test(normalized) ? null : { invalidVzlaMobile: true };
    }

    if (!INTL_FORMAT_REGEX.test(val)) {
      return { invalidIntlPhone: true };
    }
    const totalDigits = val.replace(/\D/g, '');
    return totalDigits.length >= 7 && totalDigits.length <= 15
      ? null
      : { invalidIntlPhone: true };
  };
}
