import { AbstractControl, FormArray, FormControl, FormGroup, ValidationErrors, ValidatorFn } from '@angular/forms';
import type { ClinicalTestResult } from '../../models/clinical-tests.models';
import {
  CedulaPrefix,
  DominantHand,
  ExamLaterality,
  PainDepth,
  PainPhase,
  calculateAgeFromBirthDate,
} from './initial-evaluation.models';

export type Step1FormGroup = FormGroup<{
  historyNumber: FormControl<string>;
  admissionDate: FormControl<string>;
  fullName: FormControl<string>;
  cedulaPrefix: FormControl<CedulaPrefix>;
  cedulaNumber: FormControl<string>;
  isMinorWithoutId: FormControl<boolean>;
  birthDate: FormControl<string>;
  dominantHand: FormControl<DominantHand>;
  occupation: FormControl<string>;
  mobilePhone: FormControl<string>;
  address: FormControl<string>;
  email: FormControl<string>;
  referredBy: FormControl<string>;
}>;

export type Step2FormGroup = FormGroup<{
  medicalDiagnosis: FormControl<string>;
  referencedHistoryNumber: FormControl<string>;
  personalHistoryTags: FormControl<string[]>;
  personalHistoryNotes: FormControl<string>;
  familyHistoryTags: FormControl<string[]>;
  familyHistoryNotes: FormControl<string>;
  previousTreatmentsTags: FormControl<string[]>;
  previousTreatmentsNotes: FormControl<string>;
  pharmacologicalTags: FormControl<string[]>;
  pharmacologicalNotes: FormControl<string>;
  anamnesis: FormControl<string>;
}>;

export type Step3FormGroup = FormGroup<{
  affectedZones: FormControl<string[]>;
  evaIntensity: FormControl<number | null>;
  painDepth: FormControl<PainDepth | null>;
  painPhase: FormControl<PainPhase | null>;
  painTypes: FormControl<string[]>;
  anomalousSensations: FormControl<string[]>;
  painBehaviorTags: FormControl<string[]>;
  painBehaviorNotes: FormControl<string>;
  interruptsSleep: FormControl<boolean>;
  sleepNotes: FormControl<string>;
  aggravatingFactors: FormControl<string[]>;
  mitigatingFactors: FormControl<string[]>;
  functionalLimitations: FormControl<string[]>;
}>;

export type AmaRowFormGroup = FormGroup<{
  joint: FormControl<string>;
  laterality: FormControl<ExamLaterality | ''>;
  activeRom: FormControl<number | null>;
  passiveRom: FormControl<number | null>;
  danielsStrength: FormControl<number>;
  painOnMovement: FormControl<boolean>;
}>;

export type SpecialTestRowFormGroup = FormGroup<{
  name: FormControl<string>;
  laterality: FormControl<ExamLaterality | ''>;
  result: FormControl<'Positivo (+)' | 'Negativo (-)'>;
}>;

export type Step4FormGroup = FormGroup<{
  paraclinicalTags: FormControl<string[]>;
  paraclinicalNotes: FormControl<string>;
  paraclinicalDetails: FormControl<Record<string, string>>;
  gaitPostureTags: FormControl<string[]>;
  gaitPostureNotes: FormControl<string>;
  amaConserved: FormControl<boolean>;
  amaMeasurements: FormArray<AmaRowFormGroup>;
  palpationTags: FormControl<string[]>;
  palpationNotes: FormControl<string>;
  specialTests: FormArray<SpecialTestRowFormGroup>;
  examResults: FormControl<ClinicalTestResult[]>;
  neurologicalTags: FormControl<string[]>;
  neurologicalNotes: FormControl<string>;
}>;

export type Step5FormGroup = FormGroup<{
  functionalDiagnosis: FormControl<string>;
  suggestedTherapies: FormControl<string[]>;
  recommendedSessions: FormControl<number | null>;
}>;

export function notFutureDateValidator(todayIso: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '');
    if (!val) return null;
    return val > todayIso ? { futureDate: true } : null;
  };
}

export function birthDateValidator(todayIso: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '');
    if (!val) return null;
    if (val > todayIso) return { futureDate: true };
    const age = calculateAgeFromBirthDate(val, todayIso);
    if (age < 0 || age > 110) return { invalidAge: true };
    return null;
  };
}

export function cedulaDigitsValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const digits = String(control.value ?? '').replace(/\D/g, '');
    if (!digits) return null;
    return digits.length >= 6 && digits.length <= 9 ? null : { cedulaLength: true };
  };
}
