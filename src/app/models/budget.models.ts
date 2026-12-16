export type BudgetGender = 'masculino' | 'femenino';

export interface BudgetItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceUsd: number;
  isSeparateFromConventional: boolean;
}

export interface BudgetDocument {
  id: string;
  budgetCode: string;
  patientId: string | null;
  historyNumber: string | null;
  city: string;
  issuedDate: string; // YYYY-MM-DD
  patientName: string;
  patientDocument: string;
  patientGender: BudgetGender;
  patientAge: number;
  medicalDiagnosis: string;
  items: BudgetItem[];
  totalUsd: number;
  validityDays: number;
  paymentBeneficiary: string;
  zelleEmail: string;
  extraNote: string;
  therapistName: string;
  therapistTitle: string;
  therapistCredentials: string;
  createdAt: string;
}

export interface CreateBudgetDto {
  patientId: string | null;
  historyNumber: string | null;
  city: string;
  issuedDate: string;
  patientName: string;
  patientDocument: string;
  patientGender: BudgetGender;
  patientAge: number;
  medicalDiagnosis: string;
  items: BudgetItem[];
  totalUsd: number;
  validityDays: number;
  paymentBeneficiary: string;
  zelleEmail: string;
  extraNote: string;
  therapistName: string;
  therapistTitle: string;
  therapistCredentials: string;
}

export const DEFAULT_BUDGET_SETTINGS = {
  city: 'PUERTO LA CRUZ',
  validityDays: 5,
  paymentBeneficiary:
    'Yudleydis José León Quintero · C.I./RIF: V-17.406.808-5 · Banco: Banesco (Cuenta Corriente) 0134-0062-81-0621047660',
  zelleEmail: 'fisioterapiaceltaleon@gmail.com',
  extraNote:
    'Los montos en bolívares están calculados a la tasa oficial del Banco Central de Venezuela (BCV) indicada en el encabezado. En caso de realizar el pago en una fecha posterior (dentro del lapso de validez), el monto en bolívares deberá ajustarse a la tasa oficial BCV vigente el día en que se haga efectiva la transferencia.',
  therapistName: 'Lcda. Yudleydis J. León Q.',
  therapistTitle: 'Fisioterapeuta',
  therapistCredentials: 'MPPS: 2446 | FVCF: 2661',
} as const;

export function resolveBudgetImportantNote(extraNote: string): string {
  const clean = (extraNote ?? '').trim();
  if (!clean) return DEFAULT_BUDGET_SETTINGS.extraNote;
  const upper = clean.toUpperCase();
  if (
    upper.includes('ONDAS DE CHOQUE') &&
    upper.includes('RADIOFRECUENCIA SELECTIVA')
  ) {
    return DEFAULT_BUDGET_SETTINGS.extraNote;
  }
  return clean;
}

export const BUDGET_ITEM_PRESETS: readonly {
  label: string;
  description: string;
  defaultPriceUsd: number;
  isSeparateFromConventional: boolean;
}[] = [
  {
    label: 'Sesiones de fisioterapia',
    description: 'sesiones de fisioterapia',
    defaultPriceUsd: 30,
    isSeparateFromConventional: false,
  },
  {
    label: 'Onda de Choque',
    description: 'Aplicación de Onda de Choque',
    defaultPriceUsd: 80,
    isSeparateFromConventional: true,
  },
  {
    label: 'Tecarterapia Radiofrecuencia Selectiva',
    description: 'Aplicación de Tecarterapia Radiofrecuencia Selectiva',
    defaultPriceUsd: 50,
    isSeparateFromConventional: true,
  },
  {
    label: 'Láser de Alta Potencia',
    description: 'Aplicación de Láser de Alta Potencia',
    defaultPriceUsd: 40,
    isSeparateFromConventional: true,
  },
  {
    label: 'Punción Seca',
    description: 'Aplicación de Punción Seca',
    defaultPriceUsd: 35,
    isSeparateFromConventional: true,
  },
];
