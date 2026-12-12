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
    'Yudleydis León V- 17.406.808, Cuenta corriente 0134-0062-81-0621047660 BANESCO, fisioterapiaceltaleon@gmail.com.',
  zelleEmail: 'Fisioterapiaceltaleon@gmail.com',
  extraNote:
    'NOTA: LAS ONDAS DE CHOQUE Y LA RADIOFRECUENCIA SELECTIVA ES UN MONTO APARTE DE LA TERAPIA CONVENCIONAL.',
  therapistName: 'Lcda. Ft. Yudleydis León',
  therapistTitle: 'FISIOTERAPEUTA',
  therapistCredentials: 'MPPS: 2446 EVCF: 2661',
} as const;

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
