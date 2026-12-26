export interface TherapyChipsField {
  key: string;
  label: string;
  type: 'chips';
  options: readonly string[];
  defaultValue: string;
}

export interface TherapyNumberField {
  key: string;
  label: string;
  type: 'number';
  unit: string;
  placeholder: string;
  defaultValue: string;
  step?: string;
  min?: number;
  max?: number;
  inputMode: 'numeric' | 'decimal';
}

export type TherapyParamField = TherapyChipsField | TherapyNumberField;

export const THERAPY_PARAM_SCHEMAS: Readonly<Record<string, readonly TherapyParamField[]>> = {
  ultrasonido: [
    {
      key: 'frequency',
      label: 'Frecuencia',
      type: 'chips',
      options: ['1 MHz', '3 MHz'],
      defaultValue: '1 MHz',
    },
    {
      key: 'mode',
      label: 'Modo',
      type: 'chips',
      options: ['Continuo', 'Pulsado'],
      defaultValue: 'Pulsado',
    },
    {
      key: 'intensity',
      label: 'Intensidad',
      type: 'number',
      unit: 'W/cm²',
      placeholder: '1.0',
      defaultValue: '1.0',
      step: '0.1',
      min: 0.1,
      max: 3.0,
      inputMode: 'decimal',
    },
  ],
  tens: [
    {
      key: 'frequency',
      label: 'Frecuencia',
      type: 'number',
      unit: 'Hz',
      placeholder: '100',
      defaultValue: '100',
      step: '1',
      min: 1,
      max: 250,
      inputMode: 'numeric',
    },
    {
      key: 'pulseWidth',
      label: 'Ancho de pulso',
      type: 'number',
      unit: 'µs',
      placeholder: '100',
      defaultValue: '100',
      step: '10',
      min: 20,
      max: 400,
      inputMode: 'numeric',
    },
  ],
  ems: [
    {
      key: 'frequency',
      label: 'Frecuencia',
      type: 'number',
      unit: 'Hz',
      placeholder: '50',
      defaultValue: '50',
      step: '1',
      min: 1,
      max: 150,
      inputMode: 'numeric',
    },
    {
      key: 'pulseWidth',
      label: 'Ancho de pulso',
      type: 'number',
      unit: 'µs',
      placeholder: '250',
      defaultValue: '250',
      step: '10',
      min: 50,
      max: 500,
      inputMode: 'numeric',
    },
  ],
  magnetoterapia: [
    {
      key: 'intensity',
      label: 'Intensidad',
      type: 'number',
      unit: 'Gauss',
      placeholder: '50',
      defaultValue: '50',
      step: '5',
      min: 1,
      max: 200,
      inputMode: 'numeric',
    },
    {
      key: 'frequency',
      label: 'Frecuencia',
      type: 'number',
      unit: 'Hz',
      placeholder: '50',
      defaultValue: '50',
      step: '1',
      min: 1,
      max: 100,
      inputMode: 'numeric',
    },
  ],
  compresa: [],
  crioterapia: [
    {
      key: 'modality',
      label: 'Modalidad',
      type: 'chips',
      options: ['Compresa fría', 'Hielo local', 'Criomasaje'],
      defaultValue: 'Compresa fría',
    },
  ],
  'ondas-choque': [
    {
      key: 'shots',
      label: 'Disparos',
      type: 'number',
      unit: 'disparos',
      placeholder: '2000',
      defaultValue: '2000',
      step: '100',
      min: 100,
      max: 6000,
      inputMode: 'numeric',
    },
    {
      key: 'pressure',
      label: 'Presión',
      type: 'number',
      unit: 'Bar',
      placeholder: '2.0',
      defaultValue: '2.0',
      step: '0.1',
      min: 0.5,
      max: 5.0,
      inputMode: 'decimal',
    },
    {
      key: 'frequency',
      label: 'Frecuencia',
      type: 'number',
      unit: 'Hz',
      placeholder: '10',
      defaultValue: '10',
      step: '1',
      min: 1,
      max: 22,
      inputMode: 'numeric',
    },
  ],
  tecarterapia: [
    {
      key: 'mode',
      label: 'Modo',
      type: 'chips',
      options: ['Capacitivo', 'Resistivo', 'Combinado'],
      defaultValue: 'Capacitivo',
    },
    {
      key: 'power',
      label: 'Potencia',
      type: 'number',
      unit: '%',
      placeholder: '40',
      defaultValue: '40',
      step: '5',
      min: 5,
      max: 100,
      inputMode: 'numeric',
    },
  ],
  'laser-alta': [
    {
      key: 'dose',
      label: 'Dosis',
      type: 'number',
      unit: 'J/cm²',
      placeholder: '12',
      defaultValue: '12',
      step: '0.5',
      min: 1,
      max: 100,
      inputMode: 'decimal',
    },
    {
      key: 'power',
      label: 'Potencia',
      type: 'number',
      unit: 'W',
      placeholder: '6',
      defaultValue: '6',
      step: '0.5',
      min: 0.5,
      max: 30,
      inputMode: 'decimal',
    },
    {
      key: 'mode',
      label: 'Modo',
      type: 'chips',
      options: ['Continuo', 'Pulsado'],
      defaultValue: 'Pulsado',
    },
  ],
  masoterapia: [
    {
      key: 'technique',
      label: 'Técnica',
      type: 'chips',
      options: ['Descontracturante', 'Descarga muscular', 'Miofascial', 'Drenaje'],
      defaultValue: 'Descontracturante',
    },
  ],
  kinesiotape: [
    {
      key: 'application',
      label: 'Aplicación',
      type: 'chips',
      options: ['Estabilizador', 'Descompresivo', 'Linfático', 'Postural'],
      defaultValue: 'Estabilizador',
    },
  ],
  movilizacion: [
    {
      key: 'grade',
      label: 'Grado',
      type: 'chips',
      options: ['Grado I', 'Grado II', 'Grado III', 'Grado IV'],
      defaultValue: 'Grado II',
    },
    {
      key: 'kind',
      label: 'Tipo',
      type: 'chips',
      options: ['Pasiva', 'Activa asistida'],
      defaultValue: 'Pasiva',
    },
  ],
};

export const MANUAL_QUICK_CHIPS: Readonly<Record<string, readonly string[]>> = {
  masoterapia: ['Descontracturante', 'Descarga muscular', 'Miofascial', 'Drenaje'],
  kinesiotape: ['Estabilizador', 'Descompresivo', 'Linfático', 'Postural'],
  movilizacion: ['Grado I · Pasiva', 'Grado II · Pasiva', 'Grado III · Pasiva', 'Activa asistida'],
};

export function getParamFieldsForTherapy(optionId: string): readonly TherapyParamField[] {
  return THERAPY_PARAM_SCHEMAS[optionId] ?? [];
}

export function getDefaultParamValues(optionId: string): Record<string, string> {
  const fields = getParamFieldsForTherapy(optionId);
  const values: Record<string, string> = {};
  for (const field of fields) {
    values[field.key] = field.defaultValue;
  }
  return values;
}

export function formatStructuredParameters(
  optionId: string,
  values: Readonly<Record<string, string>>,
  durationMinutes: number | null,
  extraNote = '',
): string {
  const fields = getParamFieldsForTherapy(optionId);
  const parts: string[] = [];

  for (const field of fields) {
    const raw = String(values[field.key] ?? '').trim();
    if (!raw) continue;
    if (field.type === 'chips') {
      parts.push(raw);
    } else {
      parts.push(field.unit === '%' ? `${raw}%` : `${raw} ${field.unit}`);
    }
  }

  if (durationMinutes !== null && durationMinutes > 0) {
    parts.push(`${Math.round(durationMinutes)} min`);
  }

  const cleanNote = extraNote.trim();
  if (cleanNote) {
    parts.push(cleanNote);
  }

  return parts.join(' · ');
}
