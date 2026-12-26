import { describe, expect, it } from 'vitest';
import {
  STATUS_BADGE_CLASSES,
  evaBadgeClass,
  formatEsDate,
  isClinicalSafetyTag,
  mimeTypeToExtension,
  normalizeCompactId,
  normalizeSearchText,
} from './patients.utils';

describe('patients.utils', () => {
  it('formats ISO dates to DD/MM/YYYY and preserves invalid inputs', () => {
    expect(formatEsDate('2026-05-09')).toBe('09/05/2026');
    expect(formatEsDate(' 2026-12-31 ')).toBe('31/12/2026');
    expect(formatEsDate('invalid')).toBe('invalid');
  });

  it('maps EVA scores to rose (>=7), amber (4-6), and emerald (<4)', () => {
    expect(evaBadgeClass(10)).toBe(STATUS_BADGE_CLASSES.rose);
    expect(evaBadgeClass(7)).toBe(STATUS_BADGE_CLASSES.rose);
    expect(evaBadgeClass(6)).toBe(STATUS_BADGE_CLASSES.amber);
    expect(evaBadgeClass(4)).toBe(STATUS_BADGE_CLASSES.amber);
    expect(evaBadgeClass(3)).toBe(STATUS_BADGE_CLASSES.emerald);
    expect(evaBadgeClass(0)).toBe(STATUS_BADGE_CLASSES.emerald);
  });

  it('detects clinical safety tags case-insensitively', () => {
    expect(isClinicalSafetyTag('Alergias a AINES')).toBe(true);
    expect(isClinicalSafetyTag('Cirugías previas')).toBe(true);
    expect(isClinicalSafetyTag('Marcapasos cardíaco')).toBe(true);
    expect(isClinicalSafetyTag('Implantes metálicos')).toBe(true);
    expect(isClinicalSafetyTag('Hipertensión (HTA)')).toBe(false);
  });

  it('normalizes accents, whitespace, and case for search', () => {
    expect(normalizeSearchText('  José María Pérez  ')).toBe('jose maria perez');
    expect(normalizeSearchText('ÁÉÍÓÚÑ')).toBe('aeioun');
  });

  it('strips punctuation and spaces in compact IDs', () => {
    expect(normalizeCompactId('V-12.345.678')).toBe('v12345678');
    expect(normalizeCompactId('+58 (414) 123-4567')).toBe('584141234567');
  });

  it('maps common MIME types to extensions with webp fallback', () => {
    expect(mimeTypeToExtension('application/pdf')).toBe('pdf');
    expect(mimeTypeToExtension('image/png')).toBe('png');
    expect(mimeTypeToExtension('image/jpeg')).toBe('jpg');
    expect(mimeTypeToExtension('image/jpg')).toBe('jpg');
    expect(mimeTypeToExtension('image/gif')).toBe('gif');
    expect(mimeTypeToExtension('image/webp')).toBe('webp');
    expect(mimeTypeToExtension('application/octet-stream')).toBe('webp');
  });
});
