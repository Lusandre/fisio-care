import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideArrowRight,
  lucideCheck,
  lucideFileCheck,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { Subject, debounceTime, merge } from 'rxjs';
import { formatIsoDate } from '../../shared/utils/date.utils';
import { Patient } from '../../models/clinic.models';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { venezuelanMobileValidator } from '../../shared/validators/phone.validator';
import { StepBodyPainComponent } from './components/step-body-pain/step-body-pain.component';
import { StepDiagnosisPlanComponent } from './components/step-diagnosis-plan/step-diagnosis-plan.component';
import { StepFiliationComponent } from './components/step-filiation/step-filiation.component';
import { StepPhysicalExamComponent } from './components/step-physical-exam/step-physical-exam.component';
import { StepSubjectiveComponent } from './components/step-subjective/step-subjective.component';
import { EvaluationCatalogService } from './evaluation-catalog.service';
import { EvaluationDraftService } from './evaluation-draft.service';
import {
  Step1FormGroup,
  Step2FormGroup,
  Step3FormGroup,
  Step4FormGroup,
  Step5FormGroup,
  birthDateValidator,
  cedulaDigitsValidator,
  notFutureDateValidator,
} from './evaluation-form.types';
import {
  EvaluationSummaryDialogContext,
  EvaluationSummaryDialogResult,
  EvaluationSummaryModalComponent,
} from './evaluation-summary-modal.component';
import {
  CedulaPrefix,
  DominantHand,
  InitialEvaluationRecord,
  PERSONAL_HISTORY_REQUIRES_DETAIL,
  PainDepth,
  PainPhase,
  calculateAgeFromBirthDate,
  formatCedulaThousands,
  normalizeLegacyTherapyName,
} from './initial-evaluation.models';
import {
  SHOULDER_BATTERY_TEST_SET,
  SpecialTestOutcome,
} from './shoulder-tests-battery.component';

@Component({
  selector: 'app-initial-evaluation',
  imports: [
    ReactiveFormsModule,
    HlmButton,
    HlmBadgeImports,
    NgIcon,
    StepFiliationComponent,
    StepSubjectiveComponent,
    StepBodyPainComponent,
    StepPhysicalExamComponent,
    StepDiagnosisPlanComponent,
  ],
  providers: [
    provideIcons({
      lucideArrowLeft,
      lucideArrowRight,
      lucideCheck,
      lucideFileCheck,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './initial-evaluation.component.html',
})
export class InitialEvaluationComponent {
  private readonly fb = inject(FormBuilder);
  private readonly dialogService = inject(HlmDialogService);
  private readonly draftService = inject(EvaluationDraftService);
  private readonly historiesService = inject(MedicalHistoriesService);
  protected readonly catalogService = inject(EvaluationCatalogService);
  protected readonly todayIso = formatIsoDate(new Date());

  private readonly signalDraftTrigger$ = new Subject<void>();
  private suppressDraftSave = false;

  readonly initialRecord = input<InitialEvaluationRecord | null>(null);
  readonly nextHistoryNumber = input<string>('HIST-2026-001');
  readonly defaultBattery = input<'general' | 'hombro'>('general');
  readonly saved = output<InitialEvaluationRecord>();
  readonly cancelled = output<void>();

  protected readonly stepTitles = [
    'Filiación',
    'Subjetivo',
    'Mapa y Dolor',
    'Examen Físico',
    'Diagnóstico y Plan',
  ] as const;

  protected readonly currentStep = signal<number>(1);
  protected readonly lastDraftSavedAt = signal<string | null>(null);
  protected readonly draftRestored = signal<boolean>(false);

  protected readonly step1Attempted = signal(false);
  protected readonly step2Attempted = signal(false);
  protected readonly step3Attempted = signal(false);
  protected readonly step4Attempted = signal(false);
  protected readonly step5Attempted = signal(false);

  protected readonly isEditMode = computed(() => {
    const rec = this.initialRecord();
    return Boolean(rec && rec.anamnesis.trim().length > 0);
  });

  protected readonly step1Form: Step1FormGroup = this.fb.nonNullable.group({
    historyNumber: ['HIST-2026-001'],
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
    address: ['', [Validators.required, Validators.minLength(5)]],
    email: ['', [Validators.email]],
    referredBy: [''],
  });

  protected readonly step2Form: Step2FormGroup = this.fb.nonNullable.group({
    medicalDiagnosis: ['', [Validators.required, Validators.minLength(5)]],
    referencedHistoryNumber: [''],
    personalHistoryTags: [[] as string[]],
    personalHistoryNotes: [''],
    familyHistoryTags: [[] as string[]],
    familyHistoryNotes: [''],
    previousTreatmentsTags: [[] as string[]],
    previousTreatmentsNotes: [''],
    pharmacologicalTags: [[] as string[]],
    pharmacologicalNotes: [''],
    anamnesis: ['', [Validators.required, Validators.minLength(15)]],
  });

  protected readonly step3Form: Step3FormGroup = this.fb.nonNullable.group({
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
    mitigatingFactors: [[] as string[]],
    functionalLimitations: [[] as string[]],
  });

  protected readonly step4Form: Step4FormGroup = this.fb.nonNullable.group({
    paraclinicalTags: [[] as string[]],
    paraclinicalNotes: [''],
    gaitPostureTags: [[] as string[]],
    gaitPostureNotes: [''],
    amaConserved: [true],
    amaMeasurements: this.fb.array<Step4FormGroup['controls']['amaMeasurements']['controls'][number]>([]),
    palpationTags: [[] as string[]],
    palpationNotes: [''],
    specialTests: this.fb.array<Step4FormGroup['controls']['specialTests']['controls'][number]>([]),
    neurologicalTags: [[] as string[]],
    neurologicalNotes: [''],
  });

  protected readonly step5Form: Step5FormGroup = this.fb.nonNullable.group({
    functionalDiagnosis: ['', [Validators.required, Validators.minLength(10)]],
    suggestedTherapies: [[] as string[], [Validators.required, Validators.minLength(1)]],
    recommendedSessions: [10, [Validators.required, Validators.min(1), Validators.max(60)]],
  });

  protected readonly step1Values = toSignal(this.step1Form.valueChanges, {
    initialValue: this.step1Form.getRawValue(),
  });
  protected readonly step2Values = toSignal(this.step2Form.valueChanges, {
    initialValue: this.step2Form.getRawValue(),
  });
  protected readonly step3Values = toSignal(this.step3Form.valueChanges, {
    initialValue: this.step3Form.getRawValue(),
  });
  protected readonly step4Values = toSignal(this.step4Form.valueChanges, {
    initialValue: this.step4Form.getRawValue(),
  });

  protected readonly computedAge = computed(() =>
    calculateAgeFromBirthDate(this.step1Values()?.birthDate ?? '', this.todayIso),
  );

  protected readonly requiresPersonalHistoryDetail = computed(() =>
    (this.step2Values()?.personalHistoryTags ?? []).some((t) =>
      PERSONAL_HISTORY_REQUIRES_DETAIL.has(t),
    ),
  );

  protected readonly hidePersonalHistoryNotes = computed(() =>
    (this.step2Values()?.personalHistoryTags ?? []).includes('Niega'),
  );

  protected readonly hideFamilyHistoryNotes = computed(() =>
    (this.step2Values()?.familyHistoryTags ?? []).includes('Niega'),
  );

  protected readonly hidePreviousTreatmentsNotes = computed(() =>
    (this.step2Values()?.previousTreatmentsTags ?? []).includes('Ninguno'),
  );

  protected readonly hidePharmacologicalNotes = computed(() =>
    (this.step2Values()?.pharmacologicalTags ?? []).includes('Niega'),
  );

  protected readonly patientPastHistories = computed<InitialEvaluationRecord[]>(() => {
    const s1 = this.step1Values();
    const digits = (s1?.cedulaNumber ?? '').replace(/\D/g, '');
    if (!digits) return [];
    const targetCedula = `${s1?.cedulaPrefix ?? 'V-'}${digits}`.toUpperCase();
    const currentNum = s1?.historyNumber ?? '';
    return this.historiesService.histories().filter((h) => {
      if (currentNum && h.historyNumber === currentNum) return false;
      const hCedula = `${h.cedulaPrefix}${h.cedulaNumber.replace(/\D/g, '')}`.toUpperCase();
      return hCedula === targetCedula;
    });
  });

  protected readonly selectedReferencedHistoryNumber = computed(
    () => this.step2Values()?.referencedHistoryNumber ?? '',
  );

  protected onCopyAntecedentsFromHistory(hist: InitialEvaluationRecord): void {
    this.step2Form.patchValue({
      personalHistoryTags: [...hist.personalHistoryTags],
      personalHistoryNotes: hist.personalHistoryNotes,
      familyHistoryTags: [...(hist.familyHistoryTags ?? [])],
      familyHistoryNotes: hist.familyHistoryNotes ?? '',
      previousTreatmentsTags: [...(hist.previousTreatmentsTags ?? [])],
      previousTreatmentsNotes: hist.previousTreatmentsNotes ?? '',
      pharmacologicalTags: [...hist.pharmacologicalTags],
      pharmacologicalNotes: hist.pharmacologicalNotes,
    });
  }

  protected readonly zonePresets = computed(() =>
    this.catalogService.getPresetsForZones(this.step3Values()?.affectedZones ?? []),
  );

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

  protected readonly activeTestBattery = linkedSignal<'general' | 'hombro'>(() =>
    this.hasShoulderInvolvement() || this.defaultBattery() === 'hombro' ? 'hombro' : 'general',
  );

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

  protected isStepValid(step: number): boolean {
    switch (step) {
      case 1:
        return this.step1Form.valid;
      case 2:
        return this.step2Form.valid;
      case 3:
        return this.step3Form.valid;
      case 4:
        return this.step4Form.valid;
      case 5:
        return this.step5Form.valid;
      default:
        return true;
    }
  }

  protected canNavigateDirectlyTo(target: number): boolean {
    if (target <= this.currentStep() || this.isEditMode()) return true;
    for (let s = 1; s < target; s++) {
      if (!this.isStepValid(s)) return false;
    }
    return true;
  }

  protected goToStep(target: number): void {
    if (target === this.currentStep()) return;

    if (target < this.currentStep() || this.isEditMode()) {
      this.currentStep.set(target);
      return;
    }

    if (this.canNavigateDirectlyTo(target)) {
      this.currentStep.set(target);
      return;
    }

    if (target === this.currentStep() + 1 && this.validateStep(this.currentStep())) {
      this.currentStep.set(target);
    }
  }

  protected nextStep(): void {
    if (!this.validateStep(this.currentStep())) return;
    this.currentStep.update((s) => Math.min(5, s + 1));
  }

  protected prevStep(): void {
    this.currentStep.update((s) => Math.max(1, s - 1));
  }

  protected onPrefillFromPatient(patient: Patient): void {
    const cleanCedula = patient.cedula.trim();
    const prefixMatch = /^(V-|E-)\s*(.+)$/i.exec(cleanCedula);
    const cedulaPrefix: CedulaPrefix =
      prefixMatch && prefixMatch[1].toUpperCase() === 'E-' ? 'E-' : 'V-';
    const rawDigits = prefixMatch ? prefixMatch[2] : cleanCedula;

    this.step1Form.patchValue({
      fullName: patient.fullName,
      cedulaPrefix,
      cedulaNumber: formatCedulaThousands(rawDigits),
      birthDate: patient.birthDate ?? this.step1Form.controls.birthDate.value,
      mobilePhone: patient.phone || this.step1Form.controls.mobilePhone.value,
      email: patient.email ?? this.step1Form.controls.email.value,
      address: patient.address ?? this.step1Form.controls.address.value,
    });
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
    this.step4Form.controls.amaMeasurements.clear();
  }

  protected setAmaConserved(conserved: boolean): void {
    this.step4Form.controls.amaConserved.setValue(conserved);
    if (conserved) {
      this.step4Form.controls.amaMeasurements.clear();
    } else if (this.step4Form.controls.amaMeasurements.length === 0) {
      this.addAmaRow();
    }
  }

  protected addAmaRow(joint = ''): void {
    this.step4Form.controls.amaMeasurements.push(
      this.fb.nonNullable.group({
        joint: [joint, Validators.required],
        activeRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
        passiveRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
        danielsStrength: [4, [Validators.required, Validators.min(0), Validators.max(5)]],
        painOnMovement: [false],
      }),
    );
  }

  protected removeAmaRow(index: number): void {
    this.step4Form.controls.amaMeasurements.removeAt(index);
  }

  protected addSpecialTestRow(name = ''): void {
    this.step4Form.controls.specialTests.push(
      this.fb.nonNullable.group({
        name: [name, Validators.required],
        result: ['Negativo (-)' as 'Positivo (+)' | 'Negativo (-)'],
      }),
    );
  }

  protected removeSpecialTestRow(index: number): void {
    this.step4Form.controls.specialTests.removeAt(index);
  }

  protected applyZonePresets(preset: { movements: string[]; tests: string[] }): void {
    const amaArray = this.step4Form.controls.amaMeasurements;
    const existingJoints = new Set(
      amaArray.controls.map((c) => c.controls.joint.value.trim().toLowerCase()),
    );
    for (const mov of preset.movements) {
      if (!existingJoints.has(mov.toLowerCase())) {
        this.addAmaRow(mov);
      }
    }

    const testsArray = this.step4Form.controls.specialTests;
    const existingTests = new Set(
      testsArray.controls.map((c) => c.controls.name.value.trim().toLowerCase()),
    );
    for (const tst of preset.tests) {
      if (!existingTests.has(tst.toLowerCase())) {
        this.addSpecialTestRow(tst);
      }
    }
  }

  protected selectTestBattery(battery: 'general' | 'hombro'): void {
    this.activeTestBattery.set(battery);
  }

  protected onToggleShoulderTest(event: {
    name: string;
    result: SpecialTestOutcome | null;
  }): void {
    const testsArray = this.step4Form.controls.specialTests;
    const idx = testsArray.controls.findIndex((c) => c.controls.name.value === event.name);
    if (event.result === null) {
      if (idx >= 0) testsArray.removeAt(idx);
      return;
    }
    if (idx >= 0) {
      testsArray.at(idx).controls.result.setValue(event.result);
    } else {
      testsArray.push(
        this.fb.nonNullable.group({
          name: [event.name, Validators.required],
          result: [event.result as SpecialTestOutcome],
        }),
      );
    }
  }

  protected finalizeEvaluation(): void {
    for (let step = 1; step <= 5; step++) {
      if (!this.validateStep(step)) {
        this.currentStep.set(step);
        return;
      }
    }

    const record = this.buildRecordFromForms();
    const dialogRef = this.dialogService.open<
      EvaluationSummaryDialogResult,
      EvaluationSummaryDialogContext
    >(EvaluationSummaryModalComponent, {
      context: {
        record,
        confirmMode: true,
        confirmLabel: this.isEditMode()
          ? 'Confirmar y Guardar Cambios'
          : 'Confirmar y Guardar Historia',
      },
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-4xl max-h-[92dvh] overflow-hidden p-4 sm:p-6',
    });

    dialogRef.closed$.subscribe((result) => {
      if (result?.confirmed) {
        this.clearDraftFromStorage();
        this.saved.emit(record);
      }
    });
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

  private validateStep(step: number): boolean {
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

  private buildRecordFromForms(): InitialEvaluationRecord {
    const s1 = this.step1Form.getRawValue();
    const s2 = this.step2Form.getRawValue();
    const s3 = this.step3Form.getRawValue();
    const s4 = this.step4Form.getRawValue();
    const s5 = this.step5Form.getRawValue();

    return {
      historyKind: this.activeTestBattery() === 'hombro' ? 'hombro' : 'general',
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
      address: s1.address.trim(),
      email: s1.email.trim(),
      referredBy: s1.referredBy.trim(),

      medicalDiagnosis: s2.medicalDiagnosis.trim(),
      referencedHistoryNumber: s2.referencedHistoryNumber.trim() || undefined,
      personalHistoryTags: s2.personalHistoryTags,
      personalHistoryNotes: this.hidePersonalHistoryNotes() ? '' : s2.personalHistoryNotes.trim(),
      familyHistoryTags: s2.familyHistoryTags,
      familyHistoryNotes: this.hideFamilyHistoryNotes() ? '' : s2.familyHistoryNotes.trim(),
      previousTreatmentsTags: s2.previousTreatmentsTags,
      previousTreatmentsNotes: this.hidePreviousTreatmentsNotes()
        ? ''
        : s2.previousTreatmentsNotes.trim(),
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
      mitigatingFactors: s3.mitigatingFactors,
      functionalLimitations: s3.functionalLimitations,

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
    };
  }

  private saveDraftToStorage(): void {
    const savedAt = this.draftService.save(this.initialRecord()?.historyNumber, {
      currentStep: this.currentStep(),
      step1: this.step1Form.getRawValue(),
      step2: this.step2Form.getRawValue(),
      step3: this.step3Form.getRawValue(),
      step4: this.step4Form.getRawValue(),
      step5: this.step5Form.getRawValue(),
    });
    if (savedAt) {
      this.lastDraftSavedAt.set(savedAt);
      this.draftRestored.set(false);
    }
  }

  private restoreDraftIfPresent(): void {
    const draft = this.draftService.load(this.initialRecord()?.historyNumber);
    if (!draft) {
      this.lastDraftSavedAt.set(null);
      this.draftRestored.set(false);
      return;
    }

    this.currentStep.set(draft.currentStep ?? 1);
    if (draft.step1) this.step1Form.patchValue(draft.step1, { emitEvent: false });
    if (draft.step2) this.step2Form.patchValue(draft.step2, { emitEvent: false });
    if (draft.step3) this.step3Form.patchValue(draft.step3, { emitEvent: false });

    if (draft.step4) {
      const amaArray = this.step4Form.controls.amaMeasurements;
      amaArray.clear({ emitEvent: false });
      for (const m of draft.step4.amaMeasurements ?? []) {
        amaArray.push(
          this.fb.nonNullable.group({
            joint: [m.joint, Validators.required],
            activeRom: [m.activeRom, [Validators.required, Validators.min(0), Validators.max(360)]],
            passiveRom: [m.passiveRom, [Validators.required, Validators.min(0), Validators.max(360)]],
            danielsStrength: [m.danielsStrength, [Validators.required, Validators.min(0), Validators.max(5)]],
            painOnMovement: [m.painOnMovement],
          }),
          { emitEvent: false },
        );
      }

      const testsArray = this.step4Form.controls.specialTests;
      testsArray.clear({ emitEvent: false });
      for (const t of draft.step4.specialTests ?? []) {
        testsArray.push(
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
    }

    if (draft.step5) {
      this.step5Form.patchValue(
        {
          functionalDiagnosis: draft.step5.functionalDiagnosis ?? '',
          suggestedTherapies: (draft.step5.suggestedTherapies ?? []).map(normalizeLegacyTherapyName),
          recommendedSessions: draft.step5.recommendedSessions ?? 10,
        },
        { emitEvent: false },
      );
    }

    this.lastDraftSavedAt.set(draft.savedAt ?? null);
    this.draftRestored.set(true);
  }

  private clearDraftFromStorage(): void {
    this.draftService.clear(this.initialRecord()?.historyNumber);
    this.lastDraftSavedAt.set(null);
    this.draftRestored.set(false);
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
      address: rec.address,
      email: rec.email,
      referredBy: rec.referredBy,
    });

    this.step2Form.patchValue({
      medicalDiagnosis: rec.medicalDiagnosis,
      referencedHistoryNumber: rec.referencedHistoryNumber ?? '',
      personalHistoryTags: [...rec.personalHistoryTags],
      personalHistoryNotes: rec.personalHistoryNotes,
      familyHistoryTags: [...(rec.familyHistoryTags ?? [])],
      familyHistoryNotes: rec.familyHistoryNotes ?? '',
      previousTreatmentsTags: [...(rec.previousTreatmentsTags ?? [])],
      previousTreatmentsNotes: rec.previousTreatmentsNotes ?? '',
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
      mitigatingFactors: [...rec.mitigatingFactors],
      functionalLimitations: [...rec.functionalLimitations],
    });

    this.step4Form.controls.amaMeasurements.clear();
    for (const m of rec.amaMeasurements) {
      this.step4Form.controls.amaMeasurements.push(
        this.fb.nonNullable.group({
          joint: [m.joint, Validators.required],
          activeRom: [m.activeRom, [Validators.required, Validators.min(0), Validators.max(360)]],
          passiveRom: [m.passiveRom, [Validators.required, Validators.min(0), Validators.max(360)]],
          danielsStrength: [m.danielsStrength, [Validators.required, Validators.min(0), Validators.max(5)]],
          painOnMovement: [m.painOnMovement],
        }),
      );
    }

    this.step4Form.controls.specialTests.clear();
    for (const t of rec.specialTests) {
      this.step4Form.controls.specialTests.push(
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
      suggestedTherapies: rec.suggestedTherapies.map(normalizeLegacyTherapyName),
      recommendedSessions: rec.recommendedSessions,
    });

    if (
      rec.historyKind === 'hombro' ||
      rec.specialTests.some((t) => SHOULDER_BATTERY_TEST_SET.has(t.name))
    ) {
      this.activeTestBattery.set('hombro');
    }
  }

  private resetForm(historyNumber = 'HIST-2026-001'): void {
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
      address: '',
      email: '',
      referredBy: '',
    });

    this.step2Form.reset({
      medicalDiagnosis: '',
      referencedHistoryNumber: '',
      personalHistoryTags: [],
      personalHistoryNotes: '',
      familyHistoryTags: [],
      familyHistoryNotes: '',
      previousTreatmentsTags: [],
      previousTreatmentsNotes: '',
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
      mitigatingFactors: [],
      functionalLimitations: [],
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

    this.step4Form.controls.amaMeasurements.clear();
    this.step4Form.controls.specialTests.clear();
    this.activeTestBattery.set(this.defaultBattery());
  }
}
