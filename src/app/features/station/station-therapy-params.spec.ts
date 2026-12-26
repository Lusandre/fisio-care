import { describe, expect, it } from 'vitest';
import {
  formatStructuredParameters,
  getDefaultParamValues,
  getParamFieldsForTherapy,
} from './station-therapy-params';

describe('station-therapy-params', () => {
  it('returns schema fields for known therapies and empty array for unknown', () => {
    expect(getParamFieldsForTherapy('ultrasonido').length).toBe(3);
    expect(getParamFieldsForTherapy('compresa')).toEqual([]);
    expect(getParamFieldsForTherapy('unknown-therapy')).toEqual([]);
  });

  it('builds default values map from schema', () => {
    expect(getDefaultParamValues('tens')).toEqual({
      frequency: '100',
      pulseWidth: '100',
    });
    expect(getDefaultParamValues('tecarterapia')).toEqual({
      mode: 'Capacitivo',
      power: '40',
    });
  });

  it('formats structured parameters with units, percentages, duration, and extra note', () => {
    const formatted = formatStructuredParameters(
      'tecarterapia',
      { mode: 'Resistivo', power: '65' },
      15.4,
      'Sin molestias',
    );
    expect(formatted).toBe('Resistivo · 65% · 15 min · Sin molestias');
  });

  it('skips blank parameter values and non-positive durations', () => {
    const formatted = formatStructuredParameters(
      'ultrasonido',
      { frequency: '3 MHz', mode: '', intensity: '1.2' },
      0,
      '   ',
    );
    expect(formatted).toBe('3 MHz · 1.2 W/cm²');
  });
});
