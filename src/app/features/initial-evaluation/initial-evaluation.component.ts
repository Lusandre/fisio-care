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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, merge } from 'rxjs';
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
import { CatalogComboboxComponent } from '../../shared/components/catalog-combobox/catalog-combobox.component';
import { DateInputEsComponent } from '../../shared/components/date-input-es/date-input-es.component';
import { DiagnosisSelectorComponent } from '../../shared/components/diagnosis-selector/diagnosis-selector.component';
import { HybridTagSelectorComponent } from '../../shared/components/hybrid-tag-selector/hybrid-tag-selector.component';
import { PhoneNumberPickerComponent } from '../../shared/components/phone-number-picker/phone-number-picker.component';
import { ReferralComboboxComponent } from '../../shared/components/referral-combobox/referral-combobox.component';
import { venezuelanMobileValidator } from '../../shared/validators/phone.validator';
import { BodyMapSvgComponent } from './body-map-svg.component';
import { EvaluationCatalogService } from './evaluation-catalog.service';
import { EvaluationSummaryModalComponent } from './evaluation-summary-modal.component';
import {
  SHOULDER_BATTERY_TEST_SET,
  ShoulderTestsBatteryComponent,
  SpecialTestOutcome,
} from './shoulder-tests-battery.component';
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
const DRAFT_STORAGE_PREFIX = 'fisio_eval_draft_v1_';

interface InitialEvaluationDraft {
  savedAt: string;
  currentStep: number;
  step1: {
    historyNumber: string;
    admissionDate: string;
    fullName: string;
    cedulaPrefix: CedulaPrefix;
    cedulaNumber: string;
    birthDate: string;
    dominantHand: DominantHand;
    occupation: string;
    mobilePhone: string;
    homePhone: string;
    address: string;
    email: string;
    referredBy: string;
  };
  step2: {
    medicalDiagnosis: string;
    personalHistoryTags: string[];
    personalHistoryNotes: string;
    pharmacologicalTags: string[];
    pharmacologicalNotes: string;
    anamnesis: string;
  };
  step3: {
    affectedZones: string[];
    evaIntensity: number | null;
    painDepth: PainDepth | null;
    painPhase: PainPhase | null;
    painTypes: string[];
    anomalousSensations: string[];
    painBehaviorTags: string[];
    painBehaviorNotes: string;
    interruptsSleep: boolean;
    sleepNotes: string;
    aggravatingFactors: string[];
    aggravatingNotes: string;
    mitigatingFactors: string[];
    mitigatingNotes: string;
    functionalLimitations: string[];
    functionalLimitationsNotes: string;
  };
  step4: {
    paraclinicalTags: string[];
    paraclinicalNotes: string;
    gaitPostureTags: string[];
    gaitPostureNotes: string;
    amaConserved: boolean;
    amaMeasurements: Array<{
      joint: string;
      activeRom: number;
      passiveRom: number;
      danielsStrength: number;
      painOnMovement: boolean;
    }>;
    palpationTags: string[];
    palpationNotes: string;
    specialTests: Array<{
      name: string;
      result: 'Positivo (+)' | 'Negativo (-)';
    }>;
    neurologicalTags: string[];
    neurologicalNotes: string;
  };
  step5?: {
    functionalDiagnosis: string;
    suggestedTherapies: string[];
    recommendedSessions: number;
  };
}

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
    ShoulderTestsBatteryComponent,
    PhoneNumberPickerComponent,
    DiagnosisSelectorComponent,
    HybridTagSelectorComponent,
    ReferralComboboxComponent,
    CatalogComboboxComponent,
    DateInputEsComponent,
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
  protected readonly todayIso = formatIsoDate(new Date());
  private readonly signalDraftTrigger$ = new Subject<void>();
  private suppressDraftSave = false;

  protected readonly lastDraftSavedAt = signal<string | null>(null);
  protected readonly draftRestored = signal<boolean>(false);

  readonly initialRecord = input<InitialEvaluationRecord | null>(null);
  readonly nextHistoryNumber = input<string>('HIST-2026-001');
  readonly defaultBattery = input<'general' | 'hombro'>('general');
  readonly saved = output<InitialEvaluationRecord>();
  readonly cancelled = output<void>();

  protected readonly sessionQuickOptions = [5, 10, 15, 20];
  protected readonly activeTestBattery = signal<'general' | 'hombro'>('general');
  private batteryManuallySelected = false;

  protected readonly stepTitles = [
    'Filiación',
    'Subjetivo',
    'Mapa y Dolor',
    'Examen Físico',
    'Diagnóstico y Plan',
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
  protected readonly anomalousChips = ['Ninguna', ...ANOMALOUS_SENSATION_CHIPS];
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
  protected readonly step5Attempted = signal(false);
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

  // Step 3 Form
  protected readonly step3Form = this.fb.nonNullable.group({
    affectedZones: [[] as string[]],
    evaIntensity: this.fb.control<number | null>(null, [Validators.required]),
    painDepth: this.fb.control<PainDepth | null>('Profundo'),
    painPhase: this.fb.control<PainPhase | null>('Aguda'),
    painTypes: [[] as string[]],
    anomalousSensations: [[] as string[]],
    painBehaviorTags: [[] as string[]],
    painBehaviorNotes: [''],
    interruptsSleep: [false],
    sleepNotes: [''],
    aggravatingFactors: [[] as string[]],
    aggravatingNotes: [''],
    mitigatingFactors: [[] as string[]],
    mitigatingNotes: [''],
    functionalLimitations: [[] as string[]],
    functionalLimitationsNotes: [''],
  });

  // Step 4 Form
  protected readonly step4Form = this.fb.nonNullable.group({
    paraclinicalTags: [[] as string[]],
    paraclinicalNotes: [''],
    gaitPostureTags: [[] as string[]],
    gaitPostureNotes: [''],
    amaConserved: [true],
    amaMeasurements: this.fb.array<
      FormGroup<{
        joint: FormControl<string>;
        activeRom: FormControl<number>;
        passiveRom: FormControl<number>;
        danielsStrength: FormControl<number>;
        painOnMovement: FormControl<boolean>;
      }>
    >([]),
    palpationTags: [[] as string[]],
    palpationNotes: [''],
    specialTests: this.fb.array<
      FormGroup<{
        name: FormControl<string>;
        result: FormControl<'Positivo (+)' | 'Negativo (-)'>;
      }>
    >([]),
    neurologicalTags: [[] as string[]],
    neurologicalNotes: [''],
  });

  // Step 5 Form
  protected readonly step5Form = this.fb.nonNullable.group({
    functionalDiagnosis: ['', [Validators.required, Validators.minLength(10)]],
    suggestedTherapies: [[] as string[], [Validators.required, Validators.minLength(1)]],
    recommendedSessions: [10, [Validators.required, Validators.min(1), Validators.max(60)]],
  });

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

  protected readonly step3Values = toSignal(this.step3Form.valueChanges, {
    initialValue: this.step3Form.getRawValue(),
  });

  protected readonly zonePresets = computed(() =>
    this.catalogService.getPresetsForZones(this.step3Values()?.affectedZones ?? []),
  );

  protected readonly step4Values = toSignal(this.step4Form.valueChanges, {
    initialValue: this.step4Form.getRawValue(),
  });

  protected readonly hideParaclinicalNotes = computed(() =>
    (this.step4Values()?.paraclinicalTags ?? []).includes('No aporta'),
  );

  protected readonly hideGaitPostureNotes = computed(() =>
    (this.step4Values()?.gaitPostureTags ?? []).includes('Sin alteraciones'),
  );

  protected readonly hidePalpationNotes = computed(() =>
    (this.step4Values()?.palpationTags ?? []).includes('Sin hallazgos'),
  );

  protected readonly hideNeurologicalNotes = computed(() =>
    (this.step4Values()?.neurologicalTags ?? []).includes('Conservadas / Sin déficit'),
  );

  protected readonly shoulderTestResults = computed<Record<string, SpecialTestOutcome>>(() => {
    const tests = this.step4Values()?.specialTests ?? [];
    const map: Record<string, SpecialTestOutcome> = {};
    for (const t of tests) {
      if (t?.name && SHOULDER_BATTERY_TEST_SET.has(t.name) && t.result) {
        map[t.name] = t.result;
      }
    }
    return map;
  });

  protected readonly hasShoulderInvolvement = computed(() => {
    const zones = this.step3Values()?.affectedZones ?? [];
    const dx = (this.step2Values()?.medicalDiagnosis ?? '').toLowerCase();
    const zoneHasShoulder = zones.some((z) => z.toLowerCase().includes('hombro'));
    const dxHasShoulder =
      dx.includes('hombro') ||
      dx.includes('manguito') ||
      dx.includes('supraespinoso') ||
      dx.includes('subacromial');
    return zoneHasShoulder || dxHasShoulder;
  });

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
      (this.currentStep() === 4 && this.step4Attempted()) ||
      (this.currentStep() === 5 && this.step5Attempted());
    return control.invalid && (control.touched || attempted);
  }

  protected onCedulaInput(): void {
    const ctrl = this.step1Form.controls.cedulaNumber;
    const formatted = formatCedulaThousands(ctrl.value);
    if (formatted !== ctrl.value) {
      ctrl.setValue(formatted, { emitEvent: false });
    }
  }

  protected toggleSignalChip(target: ReturnType<typeof signal<string[]>>, value: string): void {
    target.update((list) =>
      list.includes(value) ? list.filter((i) => i !== value) : [...list, value],
    );
  }

  protected toggleArrayControlChip(ctrl: FormControl<string[]>, value: string): void {
    const current = ctrl.value;
    const next = current.includes(value) ? current.filter((i) => i !== value) : [...current, value];
    ctrl.setValue(next);
    ctrl.markAsTouched();
  }

  protected toggleAnomalousSensation(value: string): void {
    const ctrl = this.step3Form.controls.anomalousSensations;
    if (value === 'Ninguna') {
      ctrl.setValue(ctrl.value.includes('Ninguna') ? [] : ['Ninguna']);
      ctrl.markAsTouched();
      return;
    }
    const withoutNone = ctrl.value.filter((i) => i !== 'Ninguna');
    const next = withoutNone.includes(value)
      ? withoutNone.filter((i) => i !== value)
      : [...withoutNone, value];
    ctrl.setValue(next);
    ctrl.markAsTouched();
  }

  protected toggleAffectedZone(zoneId: string): void {
    this.toggleArrayControlChip(this.step3Form.controls.affectedZones, zoneId);
  }

  protected setEvaIntensity(level: number): void {
    this.step3Form.controls.evaIntensity.setValue(level);
    this.step3Form.controls.evaIntensity.markAsTouched();
  }

  protected setInterruptsSleep(value: boolean): void {
    this.step3Form.controls.interruptsSleep.setValue(value);
    this.step3Form.controls.interruptsSleep.markAsTouched();
  }

  protected togglePainDepth(depth: PainDepth): void {
    const ctrl = this.step3Form.controls.painDepth;
    ctrl.setValue(ctrl.value === depth ? null : depth);
    ctrl.markAsTouched();
  }

  protected togglePainPhase(phase: PainPhase): void {
    const ctrl = this.step3Form.controls.painPhase;
    ctrl.setValue(ctrl.value === phase ? null : phase);
    ctrl.markAsTouched();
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

  protected setAmaConserved(conserved: boolean): void {
    this.step4Form.controls.amaConserved.setValue(conserved);
    if (conserved) {
      this.amaArray.clear();
    } else if (this.amaArray.length === 0) {
      this.addAmaRow();
    }
  }

  protected selectTestBattery(battery: 'general' | 'hombro'): void {
    this.batteryManuallySelected = true;
    this.activeTestBattery.set(battery);
  }

  protected isShoulderBatteryTest(name: string): boolean {
    return SHOULDER_BATTERY_TEST_SET.has(name);
  }

  protected onToggleShoulderTest(event: {
    name: string;
    result: SpecialTestOutcome | null;
  }): void {
    const idx = this.specialTestsArray.controls.findIndex(
      (c) => c.controls.name.value === event.name,
    );
    if (event.result === null) {
      if (idx >= 0) {
        this.specialTestsArray.removeAt(idx);
      }
      return;
    }
    if (idx >= 0) {
      this.specialTestsArray.at(idx).controls.result.setValue(event.result);
    } else {
      this.specialTestsArray.push(
        this.fb.nonNullable.group({
          name: [event.name, Validators.required],
          result: [event.result as SpecialTestOutcome],
        }),
      );
    }
  }

  protected setRecommendedSessions(count: number): void {
    this.step5Form.controls.recommendedSessions.setValue(count);
    this.step5Form.controls.recommendedSessions.markAsTouched();
  }

  protected autocompleteNormalFindings(): void {
    this.step4Form.patchValue({
      paraclinicalTags: ['No aporta'],
      paraclinicalNotes: '',
      gaitPostureTags: ['Sin alteraciones'],
      gaitPostureNotes: '',
      amaConserved: true,
      palpationTags: ['Sin hallazgos'],
      palpationNotes: '',
      neurologicalTags: ['Conservadas / Sin déficit'],
      neurologicalNotes: '',
    });
    this.amaArray.clear();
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
    const zonesText = this.step3Form.controls.affectedZones.value.join(', ') || 'la zona afectada';
    const filled = template.replace('[zona]', zonesText);
    this.step5Form.controls.functionalDiagnosis.setValue(filled);
  }

  constructor() {
    effect(() => {
      const rec = this.initialRecord();
      this.suppressDraftSave = true;
      try {
        if (rec) {
          this.populateFromRecord(rec);
        } else {
          this.resetForm(this.nextHistoryNumber());
        }
        this.restoreDraftIfPresent();
      } finally {
        this.suppressDraftSave = false;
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

    effect(() => {
      const interrupts = Boolean(this.step3Values()?.interruptsSleep);
      const sleepCtrl = this.step3Form.controls.sleepNotes;
      if (!interrupts && sleepCtrl.value) {
        sleepCtrl.setValue('', { emitEvent: false });
      }
    });

    effect(() => {
      const hasShoulder = this.hasShoulderInvolvement();
      if (!this.batteryManuallySelected) {
        this.activeTestBattery.set(
          hasShoulder || this.defaultBattery() === 'hombro' ? 'hombro' : 'general',
        );
      }
    });

    effect(() => {
      // Track currentStep changes so navigation triggers the debounced draft save
      this.currentStep();

      if (!this.suppressDraftSave) {
        this.signalDraftTrigger$.next();
      }
    });

    merge(
      this.step1Form.valueChanges,
      this.step2Form.valueChanges,
      this.step3Form.valueChanges,
      this.step4Form.valueChanges,
      this.step5Form.valueChanges,
      this.signalDraftTrigger$,
    )
      .pipe(debounceTime(800), takeUntilDestroyed())
      .subscribe(() => {
        if (!this.suppressDraftSave) {
          this.saveDraftToStorage();
        }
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
      this.step3Form.markAllAsTouched();
      return this.step3Form.valid;
    }
    if (step === 4) {
      this.step4Attempted.set(true);
      this.step4Form.markAllAsTouched();
      return this.step4Form.valid;
    }
    if (step === 5) {
      this.step5Attempted.set(true);
      this.step5Form.markAllAsTouched();
      return this.step5Form.valid;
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
    this.currentStep.update((s) => Math.min(5, s + 1));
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
    const s5 = this.step5Form.getRawValue();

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

      affectedZones: s3.affectedZones,
      evaIntensity: s3.evaIntensity ?? 0,
      painTypes: s3.painTypes,
      painDepth: s3.painDepth,
      painPhase: s3.painPhase,
      anomalousSensations: s3.anomalousSensations,
      painBehaviorTags: s3.painBehaviorTags,
      painBehaviorNotes: s3.painBehaviorNotes.trim(),
      interruptsSleep: s3.interruptsSleep,
      sleepNotes: s3.interruptsSleep ? s3.sleepNotes.trim() : '',
      aggravatingFactors: s3.aggravatingFactors,
      aggravatingNotes: s3.aggravatingNotes.trim(),
      mitigatingFactors: s3.mitigatingFactors,
      mitigatingNotes: s3.mitigatingNotes.trim(),
      functionalLimitations: s3.functionalLimitations,
      functionalLimitationsNotes: s3.functionalLimitationsNotes.trim(),

      paraclinicalTags: s4.paraclinicalTags,
      paraclinicalNotes: this.hideParaclinicalNotes() ? '' : s4.paraclinicalNotes.trim(),
      gaitPostureTags: s4.gaitPostureTags,
      gaitPostureNotes: this.hideGaitPostureNotes() ? '' : s4.gaitPostureNotes.trim(),
      amaMeasurements: s4.amaConserved
        ? []
        : s4.amaMeasurements.map((m) => ({
            joint: String(m.joint),
            activeRom: Number(m.activeRom),
            passiveRom: Number(m.passiveRom),
            danielsStrength: Number(m.danielsStrength),
            painOnMovement: Boolean(m.painOnMovement),
          })),
      palpationTags: s4.palpationTags,
      palpationNotes: this.hidePalpationNotes()
        ? 'Sin hallazgos'
        : [s4.palpationTags.join(', '), s4.palpationNotes.trim()]
            .filter(Boolean)
            .join(' — '),
      specialTests: s4.specialTests.map((t) => ({
        name: String(t.name),
        result: t.result as 'Positivo (+)' | 'Negativo (-)',
      })),
      neurologicalTags: s4.neurologicalTags,
      neurologicalNotes: this.hideNeurologicalNotes() ? '' : s4.neurologicalNotes.trim(),
      functionalDiagnosis: s5.functionalDiagnosis.trim(),
      suggestedTherapies: s5.suggestedTherapies,
      recommendedSessions: Number(s5.recommendedSessions),
    });
  }

  protected confirmAndSave(record: InitialEvaluationRecord): void {
    this.previewRecord.set(null);
    this.clearDraftFromStorage();
    this.saved.emit(record);
  }

  protected discardDraft(): void {
    this.clearDraftFromStorage();
    this.suppressDraftSave = true;
    try {
      const rec = this.initialRecord();
      if (rec) {
        this.populateFromRecord(rec);
      } else {
        this.resetForm(this.nextHistoryNumber());
      }
    } finally {
      this.suppressDraftSave = false;
    }
  }

  private draftStorageKey(): string {
    return `${DRAFT_STORAGE_PREFIX}${this.initialRecord()?.historyNumber ?? 'new'}`;
  }

  private saveDraftToStorage(): void {
    const draft: InitialEvaluationDraft = {
      savedAt: new Date().toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      currentStep: this.currentStep(),
      step1: this.step1Form.getRawValue(),
      step2: this.step2Form.getRawValue(),
      step3: this.step3Form.getRawValue(),
      step4: this.step4Form.getRawValue(),
      step5: this.step5Form.getRawValue(),
    };

    try {
      localStorage.setItem(this.draftStorageKey(), JSON.stringify(draft));
      this.lastDraftSavedAt.set(draft.savedAt);
      this.draftRestored.set(false);
    } catch {
      // Ignorar errores de cuota o privacidad en localStorage
    }
  }

  private restoreDraftIfPresent(): void {
    try {
      const raw = localStorage.getItem(this.draftStorageKey());
      if (!raw) {
        this.lastDraftSavedAt.set(null);
        this.draftRestored.set(false);
        return;
      }
      const draft = JSON.parse(raw) as Partial<InitialEvaluationDraft>;
      if (!draft || !draft.step1 || !draft.step2 || !draft.step3 || !draft.step4) {
        return;
      }

      this.currentStep.set(draft.currentStep ?? 1);
      this.step1Form.patchValue(draft.step1, { emitEvent: false });
      this.step2Form.patchValue(draft.step2, { emitEvent: false });
      this.step3Form.patchValue(draft.step3, { emitEvent: false });

      this.amaArray.clear({ emitEvent: false });
      for (const m of draft.step4.amaMeasurements ?? []) {
        this.amaArray.push(
          this.fb.nonNullable.group({
            joint: [m.joint, Validators.required],
            activeRom: [m.activeRom, [Validators.required, Validators.min(0), Validators.max(360)]],
            passiveRom: [
              m.passiveRom,
              [Validators.required, Validators.min(0), Validators.max(360)],
            ],
            danielsStrength: [
              m.danielsStrength,
              [Validators.required, Validators.min(0), Validators.max(5)],
            ],
            painOnMovement: [m.painOnMovement],
          }),
          { emitEvent: false },
        );
      }

      this.specialTestsArray.clear({ emitEvent: false });
      for (const t of draft.step4.specialTests ?? []) {
        this.specialTestsArray.push(
          this.fb.nonNullable.group({
            name: [t.name, Validators.required],
            result: [t.result],
          }),
          { emitEvent: false },
        );
      }

      this.step4Form.patchValue(
        {
          paraclinicalTags: draft.step4.paraclinicalTags ?? [],
          paraclinicalNotes: draft.step4.paraclinicalNotes ?? '',
          gaitPostureTags: draft.step4.gaitPostureTags ?? [],
          gaitPostureNotes: draft.step4.gaitPostureNotes ?? '',
          amaConserved: draft.step4.amaConserved ?? (draft.step4.amaMeasurements?.length ?? 0) === 0,
          palpationTags: draft.step4.palpationTags ?? [],
          palpationNotes: draft.step4.palpationNotes ?? '',
          neurologicalTags: draft.step4.neurologicalTags ?? [],
          neurologicalNotes: draft.step4.neurologicalNotes ?? '',
        },
        { emitEvent: false },
      );

      if (draft.step5) {
        this.step5Form.patchValue(
          {
            functionalDiagnosis: draft.step5.functionalDiagnosis ?? '',
            suggestedTherapies: draft.step5.suggestedTherapies ?? [],
            recommendedSessions: draft.step5.recommendedSessions ?? 10,
          },
          { emitEvent: false },
        );
      }

      this.lastDraftSavedAt.set(draft.savedAt ?? null);
      this.draftRestored.set(true);
    } catch {
      // Ignorar borradores corruptos
    }
  }

  private clearDraftFromStorage(): void {
    try {
      localStorage.removeItem(this.draftStorageKey());
    } catch {
      // Ignorar errores de almacenamiento
    }
    this.lastDraftSavedAt.set(null);
    this.draftRestored.set(false);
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

    this.step3Form.patchValue({
      affectedZones: ['Hombro Der.', 'Brazo / Codo Der.'],
      evaIntensity: 6,
      painTypes: ['Pinchazo', 'Sordo'],
      painDepth: 'Profundo',
      painPhase: 'Aguda',
      painBehaviorTags: ['PM (Vespertino)'],
      painBehaviorNotes:
        'Aumenta al final de la jornada laboral y al dormir sobre el lado derecho.',
      interruptsSleep: true,
      sleepNotes: 'Despierta al girar sobre el hombro derecho.',
      aggravatingFactors: ['Esfuerzo físico'],
      mitigatingFactors: ['Reposo', 'Frío'],
      functionalLimitations: ['Levantar peso', 'Vestirse'],
    });

    this.amaArray.clear();
    this.amaArray.push(
      this.fb.nonNullable.group({
        joint: ['Abducción Hombro', Validators.required],
        activeRom: [115, [Validators.required, Validators.min(0), Validators.max(360)]],
        passiveRom: [155, [Validators.required, Validators.min(0), Validators.max(360)]],
        danielsStrength: [3, [Validators.required, Validators.min(0), Validators.max(5)]],
        painOnMovement: [true],
      }),
    );

    this.specialTestsArray.clear();
    this.specialTestsArray.push(
      this.fb.nonNullable.group({
        name: ['Impingement Neer', Validators.required],
        result: ['Positivo (+)' as 'Positivo (+)' | 'Negativo (-)'],
      }),
    );
    this.specialTestsArray.push(
      this.fb.nonNullable.group({
        name: ['Jobe', Validators.required],
        result: ['Positivo (+)' as 'Positivo (+)' | 'Negativo (-)'],
      }),
    );

    this.step4Form.patchValue({
      paraclinicalTags: ['Ecografía'],
      paraclinicalNotes: 'Ecografía reporta engrosamiento tendinoso del supraespinoso sin rotura.',
      gaitPostureTags: ['Antepulsión de hombros'],
      gaitPostureNotes: 'Ligero ascenso escapular derecho en reposo.',
      amaConserved: false,
      palpationTags: ['Dolor puntual', 'Contractura muscular'],
      palpationNotes: 'Troquíter y trapecio superior derecho.',
      neurologicalTags: ['ROT conservados'],
      neurologicalNotes: 'ROT y sensibilidad distal conservados.',
    });

    this.step5Form.patchValue({
      functionalDiagnosis:
        'Disfunción escapulohumeral derecha con arco doloroso y déficit de fuerza en abducción secundaria a tendinopatía del supraespinoso.',
      suggestedTherapies: [
        'Ultrasonido',
        'Ejercicio Terapéutico',
        'Terapia Manual',
        'Kinesiotape',
      ],
      recommendedSessions: 10,
    });
  }

  private populateFromRecord(rec: InitialEvaluationRecord): void {
    this.currentStep.set(1);
    this.step1Attempted.set(false);
    this.step2Attempted.set(false);
    this.step3Attempted.set(false);
    this.step4Attempted.set(false);
    this.step5Attempted.set(false);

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

    this.step3Form.patchValue({
      affectedZones: [...rec.affectedZones],
      evaIntensity: rec.evaIntensity,
      painTypes: [...rec.painTypes],
      painDepth: rec.painDepth,
      painPhase: rec.painPhase,
      anomalousSensations: [...rec.anomalousSensations],
      painBehaviorTags: [...rec.painBehaviorTags],
      painBehaviorNotes: rec.painBehaviorNotes,
      interruptsSleep: rec.interruptsSleep,
      sleepNotes: rec.sleepNotes,
      aggravatingFactors: [...rec.aggravatingFactors],
      aggravatingNotes: rec.aggravatingNotes,
      mitigatingFactors: [...rec.mitigatingFactors],
      mitigatingNotes: rec.mitigatingNotes,
      functionalLimitations: [...rec.functionalLimitations],
      functionalLimitationsNotes: rec.functionalLimitationsNotes,
    });

    this.amaArray.clear();
    for (const m of rec.amaMeasurements) {
      this.amaArray.push(
        this.fb.nonNullable.group({
          joint: [m.joint, Validators.required],
          activeRom: [m.activeRom, [Validators.required, Validators.min(0), Validators.max(360)]],
          passiveRom: [m.passiveRom, [Validators.required, Validators.min(0), Validators.max(360)]],
          danielsStrength: [
            m.danielsStrength,
            [Validators.required, Validators.min(0), Validators.max(5)],
          ],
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

    this.step4Form.patchValue({
      paraclinicalTags: [...rec.paraclinicalTags],
      paraclinicalNotes: rec.paraclinicalNotes,
      gaitPostureTags: [...rec.gaitPostureTags],
      gaitPostureNotes: rec.gaitPostureNotes,
      amaConserved: rec.amaMeasurements.length === 0,
      palpationTags: [...(rec.palpationTags ?? [])],
      palpationNotes: rec.palpationNotes,
      neurologicalTags: [...rec.neurologicalTags],
      neurologicalNotes: rec.neurologicalNotes,
    });

    this.step5Form.patchValue({
      functionalDiagnosis: rec.functionalDiagnosis,
      suggestedTherapies: rec.suggestedTherapies.map((t) =>
        t === 'Kinesiotape (+Plus)' ? 'Kinesiotape' : t,
      ),
      recommendedSessions: rec.recommendedSessions,
    });
    this.batteryManuallySelected = false;
    if (
      rec.historyKind === 'hombro' ||
      rec.specialTests.some((t) => SHOULDER_BATTERY_TEST_SET.has(t.name))
    ) {
      this.activeTestBattery.set('hombro');
    }
  }

  protected resetForm(historyNumber = 'HIST-2026-001'): void {
    this.currentStep.set(1);
    this.step1Attempted.set(false);
    this.step2Attempted.set(false);
    this.step3Attempted.set(false);
    this.step4Attempted.set(false);
    this.step5Attempted.set(false);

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

    this.step3Form.reset({
      affectedZones: [],
      evaIntensity: null,
      painDepth: 'Profundo',
      painPhase: 'Aguda',
      painTypes: [],
      anomalousSensations: [],
      painBehaviorTags: [],
      painBehaviorNotes: '',
      interruptsSleep: false,
      sleepNotes: '',
      aggravatingFactors: [],
      aggravatingNotes: '',
      mitigatingFactors: [],
      mitigatingNotes: '',
      functionalLimitations: [],
      functionalLimitationsNotes: '',
    });

    this.step4Form.reset({
      paraclinicalTags: [],
      paraclinicalNotes: '',
      gaitPostureTags: [],
      gaitPostureNotes: '',
      amaConserved: true,
      palpationTags: [],
      palpationNotes: '',
      neurologicalTags: [],
      neurologicalNotes: '',
    });
    this.step5Form.reset({
      functionalDiagnosis: '',
      suggestedTherapies: [],
      recommendedSessions: 10,
    });
    this.amaArray.clear();
    this.specialTestsArray.clear();
    this.batteryManuallySelected = false;
    this.activeTestBattery.set(this.defaultBattery());
  }
}
