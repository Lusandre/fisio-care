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
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { formatIsoDate } from '../../data/mock-clinic.data';
import { DiagnosisSelectorComponent } from '../../shared/components/diagnosis-selector/diagnosis-selector.component';
import { HybridTagSelectorComponent } from '../../shared/components/hybrid-tag-selector/hybrid-tag-selector.component';
import { PhoneNumberPickerComponent } from '../../shared/components/phone-number-picker/phone-number-picker.component';
import { ReferralComboboxComponent } from '../../shared/components/referral-combobox/referral-combobox.component';
import { venezuelanMobileValidator } from '../../shared/validators/phone.validator';
import { BodyMapSvgComponent } from './body-map-svg.component';
import { EvaluationCatalogService } from './evaluation-catalog.service';
import { EvaluationSummaryModalComponent } from './evaluation-summary-modal.component';
import {
  AGGRAVATING_CHIPS,
  ANOMALOUS_SENSATION_CHIPS,
  CedulaPrefix,
  DIAGNOSIS_QUICK_CHIPS,
  DominantHand,
  FUNCTIONAL_LIMITATION_CHIPS,
  GAIT_POSTURE_CHIPS,
  InitialEvaluationRecord,
  MITIGATING_CHIPS,
  NEUROLOGICAL_CHIPS,
  PAIN_BEHAVIOR_CHIPS,
  PAIN_TYPE_CHIPS,
  PARACLINICAL_CHIPS,
  PERSONAL_HISTORY_REQUIRES_DETAIL,
  PainDepth,
  PainPhase,
  SUGGESTED_THERAPY_OPTIONS,
  calculateAgeFromBirthDate,
  formatCedulaThousands,
} from './initial-evaluation.models';

const EVA_SCALE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DANIELS_GRADES = [0, 1, 2, 3, 4, 5];
const DOMINANT_HANDS: DominantHand[] = ['Diestro', 'Zurdo', 'Ambidiestro'];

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
  selector: 'app-initial-evaluation',
  imports: [
    ReactiveFormsModule,
    BodyMapSvgComponent,
    EvaluationSummaryModalComponent,
    PhoneNumberPickerComponent,
    DiagnosisSelectorComponent,
    HybridTagSelectorComponent,
    ReferralComboboxComponent,
    HlmFieldImports,
    HlmInputImports,
    HlmTextareaImports,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './initial-evaluation.component.html',
})
export class InitialEvaluationComponent {
  private readonly fb = inject(FormBuilder);
  protected readonly catalogService = inject(EvaluationCatalogService);
  private readonly todayIso = formatIsoDate(new Date());

  readonly initialRecord = input<InitialEvaluationRecord | null>(null);
  readonly nextHistoryNumber = input<string>('HIST-2026-001');
  readonly saved = output<InitialEvaluationRecord>();
  readonly cancelled = output<void>();

  protected readonly stepTitles = [
    'Filiación',
    'Subjetivo',
    'Mapa y Dolor',
    'Objetivo y Plan',
  ];

  protected readonly diagnosisTemplates = [
    {
      label: 'Limitación articular + dolor',
      template:
        'Deficiencia de movilidad articular y dolor al movimiento activo en [zona] que limita las actividades de la vida diaria.',
    },
    {
      label: 'Déficit de fuerza + inestabilidad',
      template:
        'Déficit de fuerza muscular y control propioceptivo en [zona] secundario a lesión musculoesquelética, con limitación para la carga.',
    },
    {
      label: 'Síndrome miofascial / contractura',
      template:
        'Disfunción miofascial y restricción de tejido blando en [zona] asociada a sobrecarga postural, con dolor irradiado/localizado.',
    },
  ];

  protected readonly dominantHands = DOMINANT_HANDS;
  protected readonly diagnosisChips = DIAGNOSIS_QUICK_CHIPS;
  protected readonly evaScale = EVA_SCALE;
  protected readonly painTypeChips = PAIN_TYPE_CHIPS;
  protected readonly anomalousChips = ANOMALOUS_SENSATION_CHIPS;
  protected readonly painBehaviorChips = PAIN_BEHAVIOR_CHIPS;
  protected readonly aggravatingChips = AGGRAVATING_CHIPS;
  protected readonly mitigatingChips = MITIGATING_CHIPS;
  protected readonly limitationChips = FUNCTIONAL_LIMITATION_CHIPS;
  protected readonly paraclinicalChips = PARACLINICAL_CHIPS;
  protected readonly gaitPostureChips = GAIT_POSTURE_CHIPS;
  protected readonly neurologicalChips = NEUROLOGICAL_CHIPS;
  protected readonly suggestedTherapiesList = SUGGESTED_THERAPY_OPTIONS;
  protected readonly danielsGrades = DANIELS_GRADES;

  protected readonly currentStep = signal<number>(1);
  protected readonly step1Attempted = signal(false);
  protected readonly step2Attempted = signal(false);
  protected readonly step3Attempted = signal(false);
  protected readonly step4Attempted = signal(false);
  protected readonly previewRecord = signal<InitialEvaluationRecord | null>(null);

  // Step 1 Form
  protected readonly step1Form = this.fb.nonNullable.group({
    historyNumber: ['HIST-2026-089'],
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
    occupation: ['', [Validators.required, Validators.minLength(2)]],
    mobilePhone: ['', [Validators.required, venezuelanMobileValidator()]],
    homePhone: ['', [optionalHomePhoneValidator()]],
    address: ['', [Validators.required, Validators.minLength(5)]],
    email: ['', [Validators.email]],
    referredBy: [''],
  });

  // Step 2 Form & Signals
  protected readonly step2Form = this.fb.nonNullable.group({
    medicalDiagnosis: ['', [Validators.required, Validators.minLength(5)]],
    personalHistoryTags: [[] as string[]],
    personalHistoryNotes: [''],
    pharmacologicalTags: [[] as string[]],
    pharmacologicalNotes: [''],
    anamnesis: ['', [Validators.required, Validators.minLength(15)]],
  });

  // Step 3 Form & Signals
  protected readonly step3Form = this.fb.nonNullable.group({
    painBehaviorNotes: [''],
    sleepNotes: [''],
    aggravatingNotes: [''],
    mitigatingNotes: [''],
    functionalLimitationsNotes: [''],
  });

  protected readonly affectedZones = signal<string[]>([]);
  protected readonly evaIntensity = signal<number | null>(null);
  protected readonly painTypes = signal<string[]>([]);
  protected readonly painDepth = signal<PainDepth>('Profundo');
  protected readonly painPhase = signal<PainPhase>('Aguda');
  protected readonly anomalousSensations = signal<string[]>([]);
  protected readonly painBehaviorTags = signal<string[]>([]);
  protected readonly interruptsSleep = signal(false);
  protected readonly aggravatingFactors = signal<string[]>([]);
  protected readonly mitigatingFactors = signal<string[]>([]);
  protected readonly functionalLimitations = signal<string[]>([]);

  // Step 4 Form & Signals
  protected readonly step4Form = this.fb.nonNullable.group({
    paraclinicalNotes: [''],
    gaitPostureNotes: [''],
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
  protected readonly gaitPostureTags = signal<string[]>([]);
  protected readonly neurologicalTags = signal<string[]>([]);
  protected readonly suggestedTherapies = signal<string[]>([]);

  protected readonly step1Values = toSignal(this.step1Form.valueChanges, {
    initialValue: this.step1Form.getRawValue(),
  });

  protected readonly computedAge = computed(() => {
    const bd = this.step1Values()?.birthDate ?? '';
    return calculateAgeFromBirthDate(bd, this.todayIso);
  });

  protected readonly step2Values = toSignal(this.step2Form.valueChanges, {
    initialValue: this.step2Form.getRawValue(),
  });

  protected readonly requiresPersonalHistoryDetail = computed(() =>
    (this.step2Values()?.personalHistoryTags ?? []).some((t) =>
      PERSONAL_HISTORY_REQUIRES_DETAIL.has(t),
    ),
  );

  protected readonly hidePersonalHistoryNotes = computed(() =>
    (this.step2Values()?.personalHistoryTags ?? []).includes('Niega'),
  );

  protected readonly hidePharmacologicalNotes = computed(() =>
    (this.step2Values()?.pharmacologicalTags ?? []).includes('Niega'),
  );

  protected readonly zonePresets = computed(() =>
    this.catalogService.getPresetsForZones(this.affectedZones()),
  );

  protected get amaArray() {
    return this.step4Form.controls.amaMeasurements;
  }

  protected get specialTestsArray() {
    return this.step4Form.controls.specialTests;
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

  protected toggleSignalChip(
    target: ReturnType<typeof signal<string[]>>,
    value: string,
  ): void {
    target.update((list) =>
      list.includes(value) ? list.filter((i) => i !== value) : [...list, value],
    );
  }

  protected toggleAffectedZone(zoneId: string): void {
    this.toggleSignalChip(this.affectedZones, zoneId);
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

  protected addAmaRow(): void {
    this.amaArray.push(
      this.fb.nonNullable.group({
        joint: ['', Validators.required],
        activeRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
        passiveRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
        danielsStrength: [4, [Validators.required, Validators.min(0), Validators.max(5)]],
        painOnMovement: [false],
      }),
    );
  }

  protected addSpecialTestRow(): void {
    this.specialTestsArray.push(
      this.fb.nonNullable.group({
        name: ['', Validators.required],
        result: ['Negativo (-)' as 'Positivo (+)' | 'Negativo (-)'],
      }),
    );
  }

  protected autocompleteNormalFindings(): void {
    this.gaitPostureTags.set(['Marcha normal']);
    this.step4Form.controls.gaitPostureNotes.setValue(
      'Postura simétrica en planos frontal y sagital, marcha independiente sin claudicación.',
    );
    this.neurologicalTags.set([
      'Reflejos conservados',
      'Sensibilidad conservada',
      'Fuerza distal conservada',
    ]);
    this.step4Form.controls.neurologicalNotes.setValue(
      'Sin déficit sensitivo ni motor distal; reflejos osteotendinosos normorreflécticos.',
    );
    if (!this.step4Form.controls.palpationNotes.value.trim()) {
      this.step4Form.controls.palpationNotes.setValue(
        'Sin signos inflamatorios agudos ni edema palpable.',
      );
    }
  }

  protected applyZonePresets(preset: { movements: string[]; tests: string[] }): void {
    const existingJoints = new Set(
      this.amaArray.controls.map((c) => c.controls.joint.value.trim().toLowerCase()),
    );
    for (const mov of preset.movements) {
      if (!existingJoints.has(mov.toLowerCase())) {
        this.amaArray.push(
          this.fb.nonNullable.group({
            joint: [mov, Validators.required],
            activeRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
            passiveRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
            danielsStrength: [4, [Validators.required, Validators.min(0), Validators.max(5)]],
            painOnMovement: [false],
          }),
        );
      }
    }

    const existingTests = new Set(
      this.specialTestsArray.controls.map((c) => c.controls.name.value.trim().toLowerCase()),
    );
    for (const tst of preset.tests) {
      if (!existingTests.has(tst.toLowerCase())) {
        this.specialTestsArray.push(
          this.fb.nonNullable.group({
            name: [tst, Validators.required],
            result: ['Negativo (-)' as 'Positivo (+)' | 'Negativo (-)'],
          }),
        );
      }
    }
  }

  protected applyFunctionalTemplate(template: string): void {
    const zonesText = this.affectedZones().join(', ') || 'la zona afectada';
    const filled = template.replace('[zona]', zonesText);
    this.step4Form.controls.functionalDiagnosis.setValue(filled);
  }

  constructor() {
    effect(() => {
      const rec = this.initialRecord();
      if (rec) {
        this.populateFromRecord(rec);
      } else {
        this.resetForm(this.nextHistoryNumber());
      }
    });

    effect(() => {
      const requiresDetail = this.requiresPersonalHistoryDetail();
      const notesCtrl = this.step2Form.controls.personalHistoryNotes;
      if (requiresDetail) {
        notesCtrl.setValidators([Validators.required]);
      } else {
        notesCtrl.clearValidators();
      }
      notesCtrl.updateValueAndValidity({ emitEvent: false });
    });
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
      return this.step2Form.valid;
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
      personalHistoryTags: s2.personalHistoryTags,
      personalHistoryNotes: this.hidePersonalHistoryNotes() ? '' : s2.personalHistoryNotes.trim(),
      pharmacologicalTags: s2.pharmacologicalTags,
      pharmacologicalNotes: this.hidePharmacologicalNotes() ? '' : s2.pharmacologicalNotes.trim(),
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
      gaitPostureTags: this.gaitPostureTags(),
      gaitPostureNotes: s4.gaitPostureNotes.trim(),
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

  protected loadMockPatient(): void {
    this.step1Form.patchValue({
      historyNumber: this.step1Form.controls.historyNumber.value || this.nextHistoryNumber(),
      admissionDate: this.todayIso,
      fullName: 'Carlos Eduardo Mendoza',
      cedulaPrefix: 'V-',
      cedulaNumber: '27.450.123',
      birthDate: '1994-05-18',
      dominantHand: 'Diestro',
      occupation: 'Arquitecto / Deportista recreativo',
      mobilePhone: '+58 414-3958194',
      homePhone: '0212-5554820',
      address: 'Urb. Los Palos Grandes, Av. Andrés Bello, Chacao',
      email: 'carlos.mendoza@correo.com',
      referredBy: 'Dr. Luis Herrera (Traumatología)',
    });

    this.step2Form.patchValue({
      medicalDiagnosis: 'Tendinitis manguito rotador (Hombro Derecho)',
      personalHistoryTags: ['Cirugías previas'],
      personalHistoryNotes: 'Apendicectomía en 2018 sin complicaciones.',
      pharmacologicalTags: ['AINEs'],
      pharmacologicalNotes: 'Ibuprofeno 400mg cada 8h por 5 días.',
      anamnesis:
        'Paciente refiere inicio insidioso de dolor en hombro derecho hace 3 semanas tras entrenamiento de natación. Empeora al elevar el brazo por encima de 90 grados.',
    });

    this.affectedZones.set(['Hombro Der.', 'Brazo / Codo Der.']);
    this.evaIntensity.set(6);
    this.painTypes.set(['Pinchazo', 'Sordo']);
    this.painDepth.set('Profundo');
    this.painPhase.set('Aguda');
    this.painBehaviorTags.set(['PM']);
    this.step3Form.patchValue({
      painBehaviorNotes: 'Aumenta al final de la jornada laboral y al dormir sobre el lado derecho.',
      sleepNotes: 'Despierta al girar sobre el hombro derecho.',
    });
    this.interruptsSleep.set(true);
    this.aggravatingFactors.set(['Esfuerzo físico']);
    this.mitigatingFactors.set(['Reposo', 'Frío']);
    this.functionalLimitations.set(['Levantar peso', 'Vestirse']);

    this.paraclinicalTags.set(['Ecografía']);
    this.gaitPostureTags.set(['Asimetría de hombros']);
    this.neurologicalTags.set(['Reflejos conservados', 'Sensibilidad conservada']);
    this.suggestedTherapies.set([
      'Ultrasonido',
      'Ejercicio Terapéutico',
      'Terapia Manual',
      'Kinesiotape (+Plus)',
    ]);

    this.amaArray.clear();
    this.amaArray.push(
      this.fb.nonNullable.group({
        joint: ['Abducción Hombro Der.', Validators.required],
        activeRom: [115, [Validators.required, Validators.min(0), Validators.max(360)]],
        passiveRom: [155, [Validators.required, Validators.min(0), Validators.max(360)]],
        danielsStrength: [3, [Validators.required, Validators.min(0), Validators.max(5)]],
        painOnMovement: [true],
      }),
    );

    this.specialTestsArray.clear();
    this.specialTestsArray.push(
      this.fb.nonNullable.group({
        name: ['Test de Neer', Validators.required],
        result: ['Positivo (+)' as 'Positivo (+)' | 'Negativo (-)'],
      }),
    );

    this.step4Form.patchValue({
      paraclinicalNotes: 'Ecografía reporta engrosamiento tendinoso del supraespinoso sin rotura.',
      gaitPostureNotes: 'Ligero ascenso escapular derecho en reposo.',
      palpationNotes: 'Dolor puntual en troquíter y contractura en trapecio superior derecho.',
      neurologicalNotes: 'ROT y sensibilidad distal conservados.',
      functionalDiagnosis:
        'Disfunción escapulohumeral derecha con arco doloroso y déficit de fuerza en abducción secundaria a tendinopatía del supraespinoso.',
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
      occupation: rec.occupation,
      mobilePhone: rec.mobilePhone,
      homePhone: rec.homePhone,
      address: rec.address,
      email: rec.email,
      referredBy: rec.referredBy,
    });

    this.step2Form.patchValue({
      medicalDiagnosis: rec.medicalDiagnosis,
      personalHistoryTags: [...rec.personalHistoryTags],
      personalHistoryNotes: rec.personalHistoryNotes,
      pharmacologicalTags: [...rec.pharmacologicalTags],
      pharmacologicalNotes: rec.pharmacologicalNotes,
      anamnesis: rec.anamnesis,
    });

    this.affectedZones.set([...rec.affectedZones]);
    this.evaIntensity.set(rec.evaIntensity);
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
    for (const m of rec.amaMeasurements) {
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
    for (const t of rec.specialTests) {
      this.specialTestsArray.push(
        this.fb.nonNullable.group({
          name: [t.name, Validators.required],
          result: [t.result],
        }),
      );
    }

    this.paraclinicalTags.set([...rec.paraclinicalTags]);
    this.gaitPostureTags.set([...rec.gaitPostureTags]);
    this.neurologicalTags.set([...rec.neurologicalTags]);
    this.suggestedTherapies.set([...rec.suggestedTherapies]);

    this.step4Form.patchValue({
      paraclinicalNotes: rec.paraclinicalNotes,
      gaitPostureNotes: rec.gaitPostureNotes,
      palpationNotes: rec.palpationNotes,
      neurologicalNotes: rec.neurologicalNotes,
      functionalDiagnosis: rec.functionalDiagnosis,
      recommendedSessions: rec.recommendedSessions,
    });
  }

  protected resetForm(historyNumber = 'HIST-2026-001'): void {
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
      occupation: '',
      mobilePhone: '',
      homePhone: '',
      address: '',
      email: '',
      referredBy: '',
    });

    this.step2Form.reset({
      medicalDiagnosis: '',
      personalHistoryTags: [],
      personalHistoryNotes: '',
      pharmacologicalTags: [],
      pharmacologicalNotes: '',
      anamnesis: '',
    });

    this.step3Form.reset();
    this.affectedZones.set([]);
    this.evaIntensity.set(null);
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
      gaitPostureNotes: '',
      palpationNotes: '',
      neurologicalNotes: '',
      functionalDiagnosis: '',
      recommendedSessions: 10,
    });
    this.amaArray.clear();
    this.specialTestsArray.clear();
    this.paraclinicalTags.set([]);
    this.gaitPostureTags.set([]);
    this.neurologicalTags.set([]);
    this.suggestedTherapies.set([]);
  }
}
