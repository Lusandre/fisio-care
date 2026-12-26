import { describe, expect, it } from 'vitest';
import {
  createDefaultClinicalTestDefinitions,
  deriveLateralityFromSides,
  formatClinicalTestResultSummary,
} from './clinical-tests.models';

describe('clinical-tests.models helpers', () => {
  it('derives laterality from left/right flags', () => {
    expect(deriveLateralityFromSides(true, true)).toBe('Bilateral');
    expect(deriveLateralityFromSides(true, false)).toBe('Izquierda');
    expect(deriveLateralityFromSides(false, true)).toBe('Derecha');
    expect(deriveLateralityFromSides(false, false)).toBeUndefined();
  });

  it('formats binary, scale, bilateral, and metric clinical test summaries', () => {
    expect(
      formatClinicalTestResultSummary({
        testKey: 't1',
        label: 'Jobe',
        region: 'hombro',
        category: 'Supra',
        kind: 'binary',
        leftValue: 'Positivo (+)',
        rightValue: 'Negativo (-)',
      }),
    ).toBe('Izq (+) · Der (−)');

    expect(
      formatClinicalTestResultSummary({
        testKey: 't2',
        label: 'ROT',
        region: 'neuro',
        category: 'ROT',
        kind: 'scale',
        value: '2+ (Normal)',
      }),
    ).toBe('2+ (Normal)');

    expect(
      formatClinicalTestResultSummary({
        testKey: 't3',
        label: 'Perimetría',
        region: 'rodilla',
        category: 'Perimetría',
        kind: 'bilateral',
        leftValue: 40.5,
        rightValue: 42.0,
        unit: 'cm',
      }),
    ).toBe('Izq 40.5 / Der 42 cm (Δ 1.5 cm)');

    expect(
      formatClinicalTestResultSummary({
        testKey: 't4',
        label: 'TUG',
        region: 'funcional',
        category: 'Funcional',
        kind: 'metric',
        value: 10.5,
        unit: 'seg',
        notes: 'Sin bastón',
      }),
    ).toBe('10.5 seg (Sin bastón)');
  });

  it('creates unique default clinical test definitions with sequential sortOrder', () => {
    const defs = createDefaultClinicalTestDefinitions();
    expect(defs.length).toBeGreaterThan(30);
    const keys = new Set(defs.map((d) => d.testKey));
    expect(keys.size).toBe(defs.length);
    expect(defs[0].sortOrder).toBe(1);
    expect(defs[defs.length - 1].sortOrder).toBe(defs.length);
  });
});
