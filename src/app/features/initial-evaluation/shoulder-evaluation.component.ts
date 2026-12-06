import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { formatIsoDate } from '../../data/mock-clinic.data';
import { DiagnosisSelectorComponent } from '../../shared/components/diagnosis-selector/diagnosis-selector.component';
import { PhoneNumberPickerComponent } from '../../shared/components/phone-number-picker/phone-number-picker.component';
import { ReferralComboboxComponent } from '../../shared/components/referral-combobox/referral-combobox.component';
import { venezuelanMobileValidator } from '../../shared/validators/phone.validator';
import { EvaluationSummaryModalComponent } from './evaluation-summary-modal.component';
import {
  ANOMALOUS_SENSATION_CHIPS,
  AffectedShoulderSide,
  CedulaPrefix,
  DominantHand,
  InitialEvaluationRecord,
  MITIGATING_CHIPS,
  NEUROLOGICAL_CHIPS,
  PAIN_BEHAVIOR_CHIPS,
  PAIN_TYPE_CHIPS,
  PARACLINICAL_CHIPS,
  PERSONAL_HISTORY_CHIPS,
  PERSONAL_HISTORY_REQUIRES_DETAIL,
  PHARMACOLOGICAL_CHIPS,
  PainDepth,
  PainPhase,
  SHOULDER_AGGRAVATING_CHIPS,
  SHOULDER_DEFAULT_MOVEMENTS,
  SHOULDER_DIAGNOSIS_CHIPS,
  SHOULDER_LIMITATION_CHIPS,
  SHOULDER_SCAPULAR_CHIPS,
  SHOULDER_SPECIAL_TESTS_PRESET,
  SHOULDER_ZONE_CHIPS,
  SUGGESTED_THERAPY_OPTIONS,
  calculateAgeFromBirthDate,
  formatCedulaThousands,
} from './initial-evaluation.models';

const EVA_SCALE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DANIELS_GRADES = [0, 1, 2, 3, 4, 5];
const DOMINANT_HANDS: DominantHand[] = ['Diestro', 'Zurdo', 'Ambidiestro'];
const SHOULDER_SIDES: AffectedShoulderSide[] = ['Derecho', 'Izquierdo', 'Bilateral'];

function notFutureDateValidator(todayIso: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '');
    if (!val) return null;
    return val > todayIso ? { futureDate: true } : null;
  };
}

function birthDateValidator(todayIso: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '');
    if (!val) return null;
    if (val > todayIso) return { futureDate: true };
    const age = calculateAgeFromBirthDate(val, todayIso);
    if (age < 0 || age > 110) return { invalidAge: true };
    return null;
  };
}

function cedulaDigitsValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const digits = String(control.value ?? '').replace(/\D/g, '');
    if (!digits) return null;
    return digits.length >= 6 && digits.length <= 9 ? null : { cedulaLength: true };
  };
}

function optionalHomePhoneValidator(): ValidatorFn {
  const regex = /^02\d{2}[\s-]?\d{7}$/;
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '').trim();
    if (!val) return null;
    return regex.test(val) ? null : { invalidHomePhone: true };
  };
}

@Component({
  selector: 'app-shoulder-evaluation',
  imports: [
    ReactiveFormsModule,
    EvaluationSummaryModalComponent,
    PhoneNumberPickerComponent,
    DiagnosisSelectorComponent,
    ReferralComboboxComponent,
    HlmFieldImports,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shoulder-evaluation.component.html',
})
export class ShoulderEvaluationComponent {
  private readonly fb = inject(FormBuilder);
  private readonly todayIso = formatIsoDate(new Date());

  readonly initialRecord = input<InitialEvaluationRecord | null>(null);
  readonly nextHistoryNumber = input<string>('HOMB-2026-001');
  readonly saved = output<InitialEvaluationRecord>();
  readonly cancelled = output<void>();

  protected readonly stepTitles = [
    'Filiación y Lado',
    'Subjetivo Hombro',
    'Zonas y Dolor',
    'Examen Hombro y Plan',
  ];

  protected readonly dominantHands = DOMINANT_HANDS;
  protected readonly shoulderSides = SHOULDER_SIDES;
  protected readonly shoulderDiagnosisOptions = signal<string[]>([...SHOULDER_DIAGNOSIS_CHIPS]);
  protected readonly personalHistoryChips = PERSONAL_HISTORY_CHIPS;
  protected readonly pharmacologicalChips = PHARMACOLOGICAL_CHIPS;
  protected readonly shoulderZoneChips = SHOULDER_ZONE_CHIPS;
  protected readonly evaScale = EVA_SCALE;
  protected readonly painTypeChips = PAIN_TYPE_CHIPS;
  protected readonly anomalousChips = ANOMALOUS_SENSATION_CHIPS;
  protected readonly painBehaviorChips = PAIN_BEHAVIOR_CHIPS;
  protected readonly aggravatingChips = SHOULDER_AGGRAVATING_CHIPS;
  protected readonly mitigatingChips = MITIGATING_CHIPS;
  protected readonly limitationChips = SHOULDER_LIMITATION_CHIPS;
  protected readonly paraclinicalChips = PARACLINICAL_CHIPS;
  protected readonly scapularChips = SHOULDER_SCAPULAR_CHIPS;
  protected readonly neurologicalChips = NEUROLOGICAL_CHIPS;
  protected readonly suggestedTherapiesList = SUGGESTED_THERAPY_OPTIONS;
  protected readonly danielsGrades = DANIELS_GRADES;

  protected readonly currentStep = signal<number>(1);
  protected readonly step1Attempted = signal(false);
  protected readonly step2Attempted = signal(false);
  protected readonly step3Attempted = signal(false);
  protected readonly step4Attempted = signal(false);
  protected readonly previewRecord = signal<InitialEvaluationRecord | null>(null);

  protected readonly step1Form = this.fb.nonNullable.group({
    historyNumber: ['HOMB-2026-001'],
    admissionDate: [this.todayIso, [Validators.required, notFutureDateValidator(this.todayIso)]],
    fullName: [
      '',
      [
        Validators.required,
        Validators.minLength(3),
        Validators.pattern(/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s]+$/),
      ],
    ],
    cedulaPrefix: ['V-' as CedulaPrefix, Validators.required],
    cedulaNumber: ['', [Validators.required, cedulaDigitsValidator()]],
    birthDate: ['', [Validators.required, birthDateValidator(this.todayIso)]],
    dominantHand: ['Diestro' as DominantHand, Validators.required],
    affectedSide: ['Derecho' as AffectedShoulderSide, Validators.required],
    occupation: ['', [Validators.required, Validators.minLength(2)]],
    mobilePhone: ['', [Validators.required, venezuelanMobileValidator()]],
    homePhone: ['', [optionalHomePhoneValidator()]],
    address: ['', [Validators.required, Validators.minLength(5)]],
    email: ['', [Validators.email]],
    referredBy: [''],
  });

  protected readonly step2Form = this.fb.nonNullable.group({
    medicalDiagnosis: ['', [Validators.required, Validators.minLength(5)]],
    personalHistoryNotes: [''],
    pharmacologicalNotes: [''],
    anamnesis: ['', [Validators.required, Validators.minLength(15)]],
  });

  protected readonly personalHistoryTags = signal<string[]>([]);
  protected readonly pharmacologicalTags = signal<string[]>([]);

  protected readonly step3Form = this.fb.nonNullable.group({
    painBehaviorNotes: [''],
    sleepNotes: [''],
    aggravatingNotes: [''],
    mitigatingNotes: [''],
    functionalLimitationsNotes: [''],
  });

  protected readonly affectedZones = signal<string[]>([]);
  protected readonly evaIntensity = signal<number | null>(null);
  protected readonly painfulArc = signal(false);
  protected readonly painTypes = signal<string[]>([]);
  protected readonly painDepth = signal<PainDepth>('Profundo');
  protected readonly painPhase = signal<PainPhase>('Aguda');
  protected readonly anomalousSensations = signal<string[]>([]);
  protected readonly painBehaviorTags = signal<string[]>([]);
  protected readonly interruptsSleep = signal(false);
  protected readonly aggravatingFactors = signal<string[]>([]);
  protected readonly mitigatingFactors = signal<string[]>([]);
  protected readonly functionalLimitations = signal<string[]>([]);

  protected readonly step4Form = this.fb.nonNullable.group({
    paraclinicalNotes: [''],
    amaMeasurements: this.fb.array<
      FormGroup<{
        joint: FormControl<string>;
        activeRom: FormControl<number>;
        passiveRom: FormControl<number>;
        danielsStrength: FormControl<number>;
        painOnMovement: FormControl<boolean>;
      }>
    >([]),
    palpationNotes: [''],
    specialTests: this.fb.array<
      FormGroup<{
        name: FormControl<string>;
        result: FormControl<'Positivo (+)' | 'Negativo (-)'>;
      }>
    >([]),
    neurologicalNotes: [''],
    functionalDiagnosis: ['', [Validators.required, Validators.minLength(10)]],
    recommendedSessions: [10, [Validators.required, Validators.min(1), Validators.max(60)]],
  });

  protected readonly paraclinicalTags = signal<string[]>([]);
  protected readonly scapularFindings = signal<string[]>([]);
  protected readonly neurologicalTags = signal<string[]>([]);
  protected readonly suggestedTherapies = signal<string[]>([]);

  protected readonly step1Values = toSignal(this.step1Form.valueChanges, {
    initialValue: this.step1Form.getRawValue(),
  });

  protected readonly computedAge = computed(() => {
    const bd = this.step1Values()?.birthDate ?? '';
    return calculateAgeFromBirthDate(bd, this.todayIso);
  });

  protected readonly requiresPersonalHistoryDetail = computed(() =>
    this.personalHistoryTags().some((t) => PERSONAL_HISTORY_REQUIRES_DETAIL.has(t)),
  );

  protected get amaArray() {
    return this.step4Form.controls.amaMeasurements;
  }

  protected get specialTestsArray() {
    return this.step4Form.controls.specialTests;
  }

  constructor() {
    effect(() => {
      const rec = this.initialRecord();
      if (rec) {
        this.populateFromRecord(rec);
      } else {
        this.resetToShoulderDefaults(this.nextHistoryNumber());
      }
    });
  }

  protected showError(control: AbstractControl): boolean {
    const attempted =
      (this.currentStep() === 1 && this.step1Attempted()) ||
      (this.currentStep() === 2 && this.step2Attempted()) ||
      (this.currentStep() === 3 && this.step3Attempted()) ||
      (this.currentStep() === 4 && this.step4Attempted());
    return control.invalid && (control.touched || attempted);
  }

  protected onCedulaInput(): void {
    const ctrl = this.step1Form.controls.cedulaNumber;
    const formatted = formatCedulaThousands(ctrl.value);
    if (formatted !== ctrl.value) {
      ctrl.setValue(formatted, { emitEvent: false });
    }
  }

  protected addShoulderDiagnosis(value: string): void {
    const clean = value.trim();
    if (!clean) return;
    this.shoulderDiagnosisOptions.update((list) => {
      const exists = list.some((item) => item.toLowerCase() === clean.toLowerCase());
      return exists ? list : [...list, clean];
    });
  }

  protected toggleSignalChip(
    target: ReturnType<typeof signal<string[]>>,
    value: string,
  ): void {
    target.update((list) =>
      list.includes(value) ? list.filter((i) => i !== value) : [...list, value],
    );
  }

  protected chipClass(active: boolean): string {
    return active
      ? 'border-[#0F766E] bg-[#0F766E] text-white'
      : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50';
  }

  protected evaButtonClass(level: number, isSelected: boolean): string {
    if (level <= 3) {
      return isSelected
        ? 'bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-500/30'
        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100';
    }
    if (level <= 6) {
      return isSelected
        ? 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-500/30'
        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100';
    }
    return isSelected
      ? 'bg-rose-600 text-white border-rose-700 ring-2 ring-rose-500/30'
      : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100';
  }

  protected addAmaRow(jointName = ''): void {
    this.amaArray.push(
      this.fb.nonNullable.group({
        joint: [jointName, Validators.required],
        activeRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
        passiveRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
        danielsStrength: [4, [Validators.required, Validators.min(0), Validators.max(5)]],
        painOnMovement: [false],
      }),
    );
  }

  protected addSpecialTestRow(testName = ''): void {
    this.specialTestsArray.push(
      this.fb.nonNullable.group({
        name: [testName, Validators.required],
        result: ['Negativo (-)' as 'Positivo (+)' | 'Negativo (-)'],
      }),
    );
  }

  protected autocompleteNormalFindings(): void {
    this.scapularFindings.set([]);
    this.neurologicalTags.set([
      'Reflejos conservados',
      'Sensibilidad conservada',
      'Fuerza distal conservada',
    ]);
    this.step4Form.controls.neurologicalNotes.setValue(
      'Sin déficit sensitivo ni motor distal en miembro superior.',
    );
    if (!this.step4Form.controls.palpationNotes.value.trim()) {
      this.step4Form.controls.palpationNotes.setValue(
        'Sin edema ni crepitación palpable en articulación glenohumeral ni AC.',
      );
    }
  }

  private validateCurrentStep(): boolean {
    const step = this.currentStep();
    if (step === 1) {
      this.step1Attempted.set(true);
      this.step1Form.markAllAsTouched();
      return this.step1Form.valid;
    }
    if (step === 2) {
      this.step2Attempted.set(true);
      this.step2Form.markAllAsTouched();
      const needsDetail =
        this.requiresPersonalHistoryDetail() &&
        !this.step2Form.controls.personalHistoryNotes.value.trim();
      return this.step2Form.valid && !needsDetail;
    }
    if (step === 3) {
      this.step3Attempted.set(true);
      const hasZone = this.affectedZones().length > 0;
      const hasEva = this.evaIntensity() !== null;
      const sleepValid =
        !this.interruptsSleep() ||
        Boolean(this.step3Form.controls.sleepNotes.value.trim());
      return hasZone && hasEva && sleepValid;
    }
    if (step === 4) {
      this.step4Attempted.set(true);
      this.step4Form.markAllAsTouched();
      return this.step4Form.valid && this.suggestedTherapies().length > 0;
    }
    return true;
  }

  protected goToStep(target: number): void {
    if (target < this.currentStep()) {
      this.currentStep.set(target);
      return;
    }
    if (target === this.currentStep() + 1 && this.validateCurrentStep()) {
      this.currentStep.set(target);
    }
  }

  protected nextStep(): void {
    if (!this.validateCurrentStep()) return;
    this.currentStep.update((s) => Math.min(4, s + 1));
  }

  protected prevStep(): void {
    this.currentStep.update((s) => Math.max(1, s - 1));
  }

  protected finalizeEvaluation(): void {
    if (!this.validateCurrentStep()) return;

    const s1 = this.step1Form.getRawValue();
    const s2 = this.step2Form.getRawValue();
    const s3 = this.step3Form.getRawValue();
    const s4 = this.step4Form.getRawValue();

    this.previewRecord.set({
      historyKind: 'hombro',
      shoulderData: {
        affectedSide: s1.affectedSide,
        painfulArc60To120: this.painfulArc(),
        scapularFindings: this.scapularFindings(),
      },
      historyNumber: s1.historyNumber,
      admissionDate: s1.admissionDate,
      fullName: s1.fullName.trim(),
      cedulaPrefix: s1.cedulaPrefix,
      cedulaNumber: s1.cedulaNumber,
      birthDate: s1.birthDate,
      age: this.computedAge(),
      dominantHand: s1.dominantHand,
      occupation: s1.occupation.trim(),
      mobilePhone: s1.mobilePhone.trim(),
      homePhone: s1.homePhone.trim(),
      address: s1.address.trim(),
      email: s1.email.trim(),
      referredBy: s1.referredBy.trim(),

      medicalDiagnosis: s2.medicalDiagnosis.trim(),
      personalHistoryTags: this.personalHistoryTags(),
      personalHistoryNotes: s2.personalHistoryNotes.trim(),
      pharmacologicalTags: this.pharmacologicalTags(),
      pharmacologicalNotes: s2.pharmacologicalNotes.trim(),
      anamnesis: s2.anamnesis.trim(),

      affectedZones: this.affectedZones(),
      evaIntensity: this.evaIntensity() ?? 0,
      painTypes: this.painTypes(),
      painDepth: this.painDepth(),
      painPhase: this.painPhase(),
      anomalousSensations: this.anomalousSensations(),
      painBehaviorTags: this.painBehaviorTags(),
      painBehaviorNotes: s3.painBehaviorNotes.trim(),
      interruptsSleep: this.interruptsSleep(),
      sleepNotes: s3.sleepNotes.trim(),
      aggravatingFactors: this.aggravatingFactors(),
      aggravatingNotes: s3.aggravatingNotes.trim(),
      mitigatingFactors: this.mitigatingFactors(),
      mitigatingNotes: s3.mitigatingNotes.trim(),
      functionalLimitations: this.functionalLimitations(),
      functionalLimitationsNotes: s3.functionalLimitationsNotes.trim(),

      paraclinicalTags: this.paraclinicalTags(),
      paraclinicalNotes: s4.paraclinicalNotes.trim(),
      gaitPostureTags: this.scapularFindings(),
      gaitPostureNotes: `Hombro ${s1.affectedSide}${this.painfulArc() ? ' · Arco doloroso 60°-120° (+)' : ''}`,
      amaMeasurements: s4.amaMeasurements.map((m) => ({
        joint: String(m.joint),
        activeRom: Number(m.activeRom),
        passiveRom: Number(m.passiveRom),
        danielsStrength: Number(m.danielsStrength),
        painOnMovement: Boolean(m.painOnMovement),
      })),
      palpationNotes: s4.palpationNotes.trim(),
      specialTests: s4.specialTests.map((t) => ({
        name: String(t.name),
        result: t.result as 'Positivo (+)' | 'Negativo (-)',
      })),
      neurologicalTags: this.neurologicalTags(),
      neurologicalNotes: s4.neurologicalNotes.trim(),
      functionalDiagnosis: s4.functionalDiagnosis.trim(),
      suggestedTherapies: this.suggestedTherapies(),
      recommendedSessions: Number(s4.recommendedSessions),
    });
  }

  protected confirmAndSave(record: InitialEvaluationRecord): void {
    this.previewRecord.set(null);
    this.saved.emit(record);
  }

  protected loadMockShoulderPatient(): void {
    this.step1Form.patchValue({
      historyNumber: this.step1Form.controls.historyNumber.value || this.nextHistoryNumber(),
      admissionDate: this.todayIso,
      fullName: 'Carlos Eduardo Mendoza',
      cedulaPrefix: 'V-',
      cedulaNumber: '27.450.123',
      birthDate: '1994-05-18',
      dominantHand: 'Diestro',
      affectedSide: 'Derecho',
      occupation: 'Arquitecto / Nadador recreativo',
      mobilePhone: '+58 414-3958194',
      homePhone: '0212-5554820',
      address: 'Urb. Los Palos Grandes, Av. Andrés Bello, Chacao',
      email: 'carlos.mendoza@correo.com',
      referredBy: 'Dr. Luis Herrera (Traumatología)',
    });

    this.step2Form.patchValue({
      medicalDiagnosis: 'Tendinopatía del supraespinoso, Síndrome de pinzamiento subacromial',
      personalHistoryNotes: 'Sin antecedentes quirúrgicos ni alergias.',
      pharmacologicalNotes: 'Ibuprofeno 400mg c/8h por 5 días.',
      anamnesis:
        'Inicio progresivo de dolor en cara lateral de hombro derecho hace 3 semanas tras incremento de volumen en natación (estilo libre). Dolor agudo al elevar el brazo por encima de la cabeza.',
    });
    this.personalHistoryTags.set([]);
    this.pharmacologicalTags.set(['AINEs']);

    this.affectedZones.set([
      'Cara lateral (Deltoides / Subacromial)',
      'Cara anterior (Corredera bicipital)',
    ]);
    this.evaIntensity.set(6);
    this.painfulArc.set(true);
    this.painTypes.set(['Pinchazo', 'Sordo']);
    this.painDepth.set('Profundo');
    this.painPhase.set('Aguda');
    this.painBehaviorTags.set(['PM']);
    this.interruptsSleep.set(true);
    this.step3Form.patchValue({
      painBehaviorNotes: 'Empeora al final del día y tras entrenar.',
      sleepNotes: 'Despierta al acostarse sobre el hombro derecho.',
    });
    this.aggravatingFactors.set(['Elevar brazo sobre la cabeza', 'Dormir de lado']);
    this.mitigatingFactors.set(['Reposo', 'Frío']);
    this.functionalLimitations.set(['Peinarse', 'Vestirse', 'Deporte / Natación']);

    this.paraclinicalTags.set(['Ecografía']);
    this.scapularFindings.set(['Discinesia escapular', 'Asimetría de hombros']);
    this.neurologicalTags.set(['Reflejos conservados', 'Sensibilidad conservada']);
    this.suggestedTherapies.set([
      'Ultrasonido',
      'Ejercicio Terapéutico',
      'Terapia Manual',
      'Kinesiotape (+Plus)',
    ]);

    this.amaArray.clear();
    const mockRoms = [
      { joint: 'Flexión Hombro', active: 135, passive: 170, daniels: 4, pain: true },
      { joint: 'Extensión Hombro', active: 50, passive: 55, daniels: 5, pain: false },
      { joint: 'Abducción Hombro', active: 110, passive: 165, daniels: 3, pain: true },
      { joint: 'Aducción Hombro', active: 40, passive: 45, daniels: 5, pain: false },
      { joint: 'Rotación Interna Hombro', active: 60, passive: 75, daniels: 4, pain: false },
      { joint: 'Rotación Externa Hombro', active: 55, passive: 80, daniels: 3, pain: true },
    ];
    for (const r of mockRoms) {
      this.amaArray.push(
        this.fb.nonNullable.group({
          joint: [r.joint, Validators.required],
          activeRom: [r.active, [Validators.required, Validators.min(0), Validators.max(360)]],
          passiveRom: [r.passive, [Validators.required, Validators.min(0), Validators.max(360)]],
          danielsStrength: [r.daniels, [Validators.required, Validators.min(0), Validators.max(5)]],
          painOnMovement: [r.pain],
        }),
      );
    }

    this.specialTestsArray.clear();
    const mockTests: Array<{ name: string; result: 'Positivo (+)' | 'Negativo (-)' }> = [
      { name: 'Test de Neer (Pinzamiento)', result: 'Positivo (+)' },
      { name: 'Test de Hawkins-Kennedy (Pinzamiento)', result: 'Positivo (+)' },
      { name: 'Test de Jobe / Empty Can (Supraespinoso)', result: 'Positivo (+)' },
      { name: 'Test de Speed / Yergason (Bíceps)', result: 'Negativo (-)' },
      { name: 'Aprensión Anterior (Inestabilidad)', result: 'Negativo (-)' },
    ];
    for (const t of mockTests) {
      this.specialTestsArray.push(
        this.fb.nonNullable.group({
          name: [t.name, Validators.required],
          result: [t.result],
        }),
      );
    }

    this.step4Form.patchValue({
      paraclinicalNotes: 'Ecografía reporta tendinosis del supraespinoso sin rotura.',
      palpationNotes: 'Dolor en troquíter y corredera bicipital; contractura de trapecio superior.',
      neurologicalNotes: 'ROT y sensibilidad distal conservados.',
      functionalDiagnosis:
        'Síndrome de pinzamiento subacromial derecho con arco doloroso (60°-120°), discinesia escapular y déficit de fuerza en manguito rotador.',
      recommendedSessions: 10,
    });
  }

  private populateFromRecord(rec: InitialEvaluationRecord): void {
    this.currentStep.set(1);
    this.step1Attempted.set(false);
    this.step2Attempted.set(false);
    this.step3Attempted.set(false);
    this.step4Attempted.set(false);

    this.step1Form.patchValue({
      historyNumber: rec.historyNumber,
      admissionDate: rec.admissionDate,
      fullName: rec.fullName,
      cedulaPrefix: rec.cedulaPrefix,
      cedulaNumber: rec.cedulaNumber,
      birthDate: rec.birthDate,
      dominantHand: rec.dominantHand,
      affectedSide: rec.shoulderData?.affectedSide ?? 'Derecho',
      occupation: rec.occupation,
      mobilePhone: rec.mobilePhone,
      homePhone: rec.homePhone,
      address: rec.address,
      email: rec.email,
      referredBy: rec.referredBy,
    });

    this.step2Form.patchValue({
      medicalDiagnosis: rec.medicalDiagnosis,
      personalHistoryNotes: rec.personalHistoryNotes,
      pharmacologicalNotes: rec.pharmacologicalNotes,
      anamnesis: rec.anamnesis,
    });
    this.personalHistoryTags.set([...rec.personalHistoryTags]);
    this.pharmacologicalTags.set([...rec.pharmacologicalTags]);

    this.affectedZones.set([...rec.affectedZones]);
    this.evaIntensity.set(rec.evaIntensity || null);
    this.painfulArc.set(rec.shoulderData?.painfulArc60To120 ?? false);
    this.painTypes.set([...rec.painTypes]);
    this.painDepth.set(rec.painDepth);
    this.painPhase.set(rec.painPhase);
    this.anomalousSensations.set([...rec.anomalousSensations]);
    this.painBehaviorTags.set([...rec.painBehaviorTags]);
    this.interruptsSleep.set(rec.interruptsSleep);
    this.aggravatingFactors.set([...rec.aggravatingFactors]);
    this.mitigatingFactors.set([...rec.mitigatingFactors]);
    this.functionalLimitations.set([...rec.functionalLimitations]);
    this.step3Form.patchValue({
      painBehaviorNotes: rec.painBehaviorNotes,
      sleepNotes: rec.sleepNotes,
      aggravatingNotes: rec.aggravatingNotes,
      mitigatingNotes: rec.mitigatingNotes,
      functionalLimitationsNotes: rec.functionalLimitationsNotes,
    });

    this.amaArray.clear();
    const roms =
      rec.amaMeasurements.length > 0
        ? rec.amaMeasurements
        : SHOULDER_DEFAULT_MOVEMENTS.map((mov) => ({
            joint: mov,
            activeRom: 0,
            passiveRom: 0,
            danielsStrength: 4,
            painOnMovement: false,
          }));
    for (const m of roms) {
      this.amaArray.push(
        this.fb.nonNullable.group({
          joint: [m.joint, Validators.required],
          activeRom: [m.activeRom, [Validators.required, Validators.min(0), Validators.max(360)]],
          passiveRom: [m.passiveRom, [Validators.required, Validators.min(0), Validators.max(360)]],
          danielsStrength: [m.danielsStrength, [Validators.required, Validators.min(0), Validators.max(5)]],
          painOnMovement: [m.painOnMovement],
        }),
      );
    }

    this.specialTestsArray.clear();
    const tests =
      rec.specialTests.length > 0
        ? rec.specialTests
        : SHOULDER_SPECIAL_TESTS_PRESET.map((t) => ({
            name: t,
            result: 'Negativo (-)' as 'Positivo (+)' | 'Negativo (-)',
          }));
    for (const t of tests) {
      this.specialTestsArray.push(
        this.fb.nonNullable.group({
          name: [t.name, Validators.required],
          result: [t.result],
        }),
      );
    }

    this.paraclinicalTags.set([...rec.paraclinicalTags]);
    this.scapularFindings.set(
      rec.shoulderData?.scapularFindings
        ? [...rec.shoulderData.scapularFindings]
        : [...rec.gaitPostureTags],
    );
    this.neurologicalTags.set([...rec.neurologicalTags]);
    this.suggestedTherapies.set([...rec.suggestedTherapies]);

    this.step4Form.patchValue({
      paraclinicalNotes: rec.paraclinicalNotes,
      palpationNotes: rec.palpationNotes,
      neurologicalNotes: rec.neurologicalNotes,
      functionalDiagnosis: rec.functionalDiagnosis,
      recommendedSessions: rec.recommendedSessions,
    });
  }

  private resetToShoulderDefaults(historyNumber: string): void {
    this.currentStep.set(1);
    this.step1Attempted.set(false);
    this.step2Attempted.set(false);
    this.step3Attempted.set(false);
    this.step4Attempted.set(false);

    this.step1Form.reset({
      historyNumber,
      admissionDate: this.todayIso,
      fullName: '',
      cedulaPrefix: 'V-',
      cedulaNumber: '',
      birthDate: '',
      dominantHand: 'Diestro',
      affectedSide: 'Derecho',
      occupation: '',
      mobilePhone: '',
      homePhone: '',
      address: '',
      email: '',
      referredBy: '',
    });

    this.step2Form.reset();
    this.personalHistoryTags.set([]);
    this.pharmacologicalTags.set([]);

    this.step3Form.reset();
    this.affectedZones.set([]);
    this.evaIntensity.set(null);
    this.painfulArc.set(false);
    this.painTypes.set([]);
    this.painDepth.set('Profundo');
    this.painPhase.set('Aguda');
    this.anomalousSensations.set([]);
    this.painBehaviorTags.set([]);
    this.interruptsSleep.set(false);
    this.aggravatingFactors.set([]);
    this.mitigatingFactors.set([]);
    this.functionalLimitations.set([]);

    this.step4Form.reset({
      paraclinicalNotes: '',
      palpationNotes: '',
      neurologicalNotes: '',
      functionalDiagnosis: '',
      recommendedSessions: 10,
    });

    this.amaArray.clear();
    for (const mov of SHOULDER_DEFAULT_MOVEMENTS) {
      this.addAmaRow(mov);
    }

    this.specialTestsArray.clear();
    for (const testName of SHOULDER_SPECIAL_TESTS_PRESET) {
      this.addSpecialTestRow(testName);
    }

    this.paraclinicalTags.set([]);
    this.scapularFindings.set([]);
    this.neurologicalTags.set([]);
    this.suggestedTherapies.set([]);
  }
}
