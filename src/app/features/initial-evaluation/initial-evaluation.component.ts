import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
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
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { formatIsoDate } from '../../shared/utils/date.utils';
import { Patient } from '../../models/clinic.models';
import { ClinicalTestRegion, ClinicalTestResult } from '../../models/clinical-tests.models';
import { ClinicalTestCatalogService } from '../../services/clinical-test-catalog.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { venezuelanMobileValidator } from '../../shared/validators/phone.validator';
import { StepBodyPainComponent } from './components/step-body-pain/step-body-pain.component';
import { StepDiagnosisPlanComponent } from './components/step-diagnosis-plan/step-diagnosis-plan.component';
import { StepFiliationComponent } from './components/step-filiation/step-filiation.component';
import { StepPhysicalExamComponent } from './components/step-physical-exam/step-physical-exam.component';
import { StepSubjectiveComponent } from './components/step-subjective/step-subjective.component';
import { EvaluationCatalogService } from './evaluation-catalog.service';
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
  HistoryStatus,
  InitialEvaluationRecord,
  PERSONAL_HISTORY_REQUIRES_DETAIL,
  PainDepth,
  PainPhase,
  calculateAgeFromBirthDate,
  formatCedulaThousands,
  normalizeLegacyTherapyName,
} from './initial-evaluation.models';
import { SHOULDER_BATTERY_TEST_SET } from './shoulder-tests-battery.component';

@Component({
  selector: 'app-initial-evaluation',
  imports: [
    ReactiveFormsModule,
    HlmButton,
    HlmBadgeImports,
    HlmSpinner,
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
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogService = inject(HlmDialogService);
  private readonly historiesService = inject(MedicalHistoriesService);
  private readonly clinicalTestCatalog = inject(ClinicalTestCatalogService);
  protected readonly catalogService = inject(EvaluationCatalogService);
  protected readonly todayIso = formatIsoDate(new Date());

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
  protected readonly savingStep = signal<boolean>(false);
  protected readonly stepSaveError = signal<string | null>(null);
  protected readonly lastSavedAt = signal<string | null>(null);
  protected readonly maxCompletedStep = signal<number>(0);

  protected readonly step1Attempted = signal(false);
  protected readonly step2Attempted = signal(false);
  protected readonly step3Attempted = signal(false);
  protected readonly step4Attempted = signal(false);
  protected readonly step5Attempted = signal(false);

  protected readonly isEditMode = computed(() => {
    const rec = this.initialRecord();
    return Boolean(rec && (rec.status === 'completada' || (rec.lastCompletedStep ?? 0) > 0));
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
    paraclinicalDetails: this.fb.nonNullable.control<Record<string, string>>({}),
    gaitPostureTags: [[] as string[]],
    gaitPostureNotes: [''],
    amaConserved: [true],
    amaMeasurements: this.fb.array<Step4FormGroup['controls']['amaMeasurements']['controls'][number]>([]),
    palpationTags: [[] as string[]],
    palpationNotes: [''],
    specialTests: this.fb.array<Step4FormGroup['controls']['specialTests']['controls'][number]>([]),
    examResults: [[] as ClinicalTestResult[]],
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

  protected readonly suggestedTestRegion = computed<ClinicalTestRegion>(() => {
    if (this.defaultBattery() === 'hombro') return 'hombro';
    return this.clinicalTestCatalog.detectRegionFromZones(
      this.step3Values()?.affectedZones ?? [],
      this.step2Values()?.medicalDiagnosis ?? '',
    );
  });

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

    effect(() => {
      const interrupts = Boolean(this.step3Values()?.interruptsSleep);
      const sleepCtrl = this.step3Form.controls.sleepNotes;
      if (!interrupts && sleepCtrl.value) {
        sleepCtrl.setValue('', { emitEvent: false });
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

  protected isStepCompleted(step: number): boolean {
    return step <= this.maxCompletedStep() && this.isStepValid(step);
  }

  protected canNavigateDirectlyTo(target: number): boolean {
    if (target <= this.currentStep()) return true;
    if (this.initialRecord()?.status === 'completada') return true;
    if (target > this.maxCompletedStep() + 1) return false;
    for (let s = 1; s < target; s++) {
      if (!this.isStepValid(s)) return false;
    }
    return true;
  }

  protected async goToStep(target: number): Promise<void> {
    if (target === this.currentStep() || this.savingStep()) return;

    if (target < this.currentStep() || this.isEditMode()) {
      if (this.step1Form.valid) {
        const ok = await this.persistCurrentProgress();
        if (!ok) return;
      }
      this.currentStep.set(target);
      this.scrollToTop();
      return;
    }

    if (this.canNavigateDirectlyTo(target)) {
      const ok = await this.persistCurrentProgress(this.currentStep());
      if (!ok) return;
      this.currentStep.set(target);
      this.scrollToTop();
      return;
    }

    if (target === this.currentStep() + 1 && this.validateStep(this.currentStep())) {
      const ok = await this.persistCurrentProgress(this.currentStep());
      if (!ok) return;
      this.currentStep.set(target);
      this.scrollToTop();
    }
  }

  protected async nextStep(): Promise<void> {
    if (this.savingStep()) return;
    if (!this.validateStep(this.currentStep())) return;
    const ok = await this.persistCurrentProgress(this.currentStep());
    if (!ok) return;
    this.currentStep.update((s) => Math.min(5, s + 1));
    this.scrollToTop();
  }

  protected async prevStep(): Promise<void> {
    if (this.savingStep()) return;
    if (this.step1Form.valid) {
      const ok = await this.persistCurrentProgress();
      if (!ok) return;
    }
    this.currentStep.update((s) => Math.max(1, s - 1));
    this.scrollToTop();
  }

  private scrollToTop(): void {
    if (typeof window === 'undefined') return;
    requestAnimationFrame(() => {
      let parent: HTMLElement | null = this.elementRef.nativeElement.parentElement;
      while (parent) {
        const style = window.getComputedStyle(parent);
        if (
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          parent.scrollHeight > parent.clientHeight
        ) {
          parent.scrollTo({ top: 0, behavior: 'smooth' });
          break;
        }
        parent = parent.parentElement;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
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
      paraclinicalDetails: {},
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

  protected addAmaRow(joint = '', laterality: '' | 'Derecha' | 'Izquierda' | 'Bilateral' = ''): void {
    this.step4Form.controls.amaMeasurements.push(
      this.fb.nonNullable.group({
        joint: [joint, Validators.required],
        laterality: [laterality as '' | 'Derecha' | 'Izquierda' | 'Bilateral'],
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

  protected addSpecialTestRow(
    name = '',
    laterality: '' | 'Derecha' | 'Izquierda' | 'Bilateral' = '',
  ): void {
    this.step4Form.controls.specialTests.push(
      this.fb.nonNullable.group({
        name: [name, Validators.required],
        laterality: [laterality as '' | 'Derecha' | 'Izquierda' | 'Bilateral'],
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

  protected onExamResultsChange(next: ClinicalTestResult[]): void {
    this.step4Form.controls.examResults.setValue(next);
  }

  protected finalizeEvaluation(): void {
    this.stepSaveError.set(null);
    for (let step = 1; step <= 5; step++) {
      if (!this.validateStep(step)) {
        this.currentStep.set(step);
        this.stepSaveError.set(this.getStepValidationMessage(step));
        this.scrollToTop();
        return;
      }
    }

    const record = this.buildRecordFromForms('completada', 5);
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
        'w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-4xl max-h-[92dvh] overflow-hidden p-4 sm:p-6',
    });

    dialogRef.closed$.subscribe((result) => {
      if (result?.confirmed) {
        void this.completeAndEmit(record);
      }
    });
  }

  private async completeAndEmit(record: InitialEvaluationRecord): Promise<void> {
    const saved = await this.persistCurrentProgress(5, 'completada', record);
    if (saved) {
      this.saved.emit(record);
    }
  }

  private async persistCurrentProgress(
    completedStep?: number,
    statusOverride?: HistoryStatus,
    explicitRecord?: InitialEvaluationRecord,
  ): Promise<boolean> {
    if (!this.step1Form.valid) return true;

    this.savingStep.set(true);
    this.stepSaveError.set(null);
    try {
      const nextCompleted = Math.max(
        1,
        this.maxCompletedStep(),
        completedStep ?? this.maxCompletedStep(),
      );
      const status: HistoryStatus =
        statusOverride ??
        (this.initialRecord()?.status === 'completada' ? 'completada' : 'en_progreso');
      const record = explicitRecord ?? this.buildRecordFromForms(status, nextCompleted);

      await this.historiesService.upsertHistory(record);
      this.maxCompletedStep.set(nextCompleted);
      this.lastSavedAt.set(
        new Date().toLocaleTimeString('es-VE', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      );
      return true;
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo guardar el avance en la base de datos. Verifica tu conexión a internet.';
      this.stepSaveError.set(message);
      return false;
    } finally {
      this.savingStep.set(false);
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

  private getStepValidationMessage(step: number): string {
    const missing: string[] = [];
    if (step === 1) {
      const c = this.step1Form.controls;
      if (c.fullName.invalid) missing.push('Nombre completo');
      if (c.cedulaNumber.invalid) missing.push('Cédula');
      if (c.birthDate.invalid) missing.push('Fecha de nacimiento');
      if (c.occupation.invalid) missing.push('Ocupación');
      if (c.mobilePhone.invalid) missing.push('Teléfono móvil');
      if (c.address.invalid) missing.push('Dirección');
      if (c.email.invalid) missing.push('Correo electrónico válido');
    } else if (step === 2) {
      const c = this.step2Form.controls;
      if (c.medicalDiagnosis.invalid) missing.push('Diagnóstico médico (mín. 5 caracteres)');
      if (c.anamnesis.invalid) missing.push('Anamnesis (mín. 15 caracteres)');
    } else if (step === 3) {
      if (this.step3Form.controls.evaIntensity.invalid) missing.push('Intensidad del dolor (EVA)');
    } else if (step === 4) {
      if (this.step4Form.controls.amaMeasurements.invalid) {
        missing.push('Articulación / Movimiento en valoración AMA (o elimina la fila vacía)');
      }
      if (this.step4Form.controls.specialTests.invalid) {
        missing.push('Nombre de prueba especial (o elimina la fila vacía)');
      }
    } else if (step === 5) {
      const c = this.step5Form.controls;
      if (c.functionalDiagnosis.invalid) missing.push('Diagnóstico funcional (mín. 10 caracteres)');
      if (c.suggestedTherapies.invalid) missing.push('al menos 1 terapia sugerida');
      if (c.recommendedSessions.invalid) missing.push('sesiones recomendadas (1–60)');
    }

    return missing.length > 0
      ? `Faltan campos obligatorios en el Paso ${step}: ${missing.join(', ')}.`
      : `Completa los campos obligatorios del Paso ${step} antes de guardar.`;
  }

  private buildParaclinicalFields(
    tags: string[],
    rawDetails: Record<string, string>,
    fallbackNotes: string,
  ): { paraclinicalNotes: string; paraclinicalDetails?: Record<string, string> } {
    if (this.hideParaclinicalNotes()) {
      return { paraclinicalNotes: '', paraclinicalDetails: undefined };
    }
    const cleaned: Record<string, string> = {};
    const summaryParts: string[] = [];
    for (const tag of tags) {
      if (tag === 'No aporta') continue;
      const val = (rawDetails?.[tag] ?? '').trim();
      if (val) {
        cleaned[tag] = val;
        summaryParts.push(`${tag}: ${val}`);
      }
    }
    if (Object.keys(cleaned).length > 0) {
      return {
        paraclinicalNotes: summaryParts.join(' · '),
        paraclinicalDetails: cleaned,
      };
    }
    return {
      paraclinicalNotes: fallbackNotes.trim(),
      paraclinicalDetails: undefined,
    };
  }

  private buildRecordFromForms(
    status: HistoryStatus = 'en_progreso',
    lastCompletedStep = 1,
  ): InitialEvaluationRecord {
    const s1 = this.step1Form.getRawValue();
    const s2 = this.step2Form.getRawValue();
    const s3 = this.step3Form.getRawValue();
    const s4 = this.step4Form.getRawValue();
    const s5 = this.step5Form.getRawValue();

    const isShoulderHistory =
      this.defaultBattery() === 'hombro' ||
      s4.examResults.some((r) => r.region === 'hombro') ||
      s4.specialTests.some((t) => SHOULDER_BATTERY_TEST_SET.has(t.name));

    return {
      historyKind: isShoulderHistory ? 'hombro' : 'general',
      status,
      lastCompletedStep,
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
      ...this.buildParaclinicalFields(s4.paraclinicalTags, s4.paraclinicalDetails, s4.paraclinicalNotes),
      gaitPostureTags: s4.gaitPostureTags,
      gaitPostureNotes: this.hideGaitPostureNotes() ? '' : s4.gaitPostureNotes.trim(),
      amaMeasurements: s4.amaConserved
        ? []
        : s4.amaMeasurements.map((m) => ({
            joint: String(m.joint),
            ...(m.laterality ? { laterality: m.laterality } : {}),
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
        ...(t.laterality ? { laterality: t.laterality } : {}),
        result: t.result as 'Positivo (+)' | 'Negativo (-)',
      })),
      ...(s4.examResults.length > 0 ? { examResults: s4.examResults } : {}),
      neurologicalTags: s4.neurologicalTags,
      neurologicalNotes: this.hideNeurologicalNotes() ? '' : s4.neurologicalNotes.trim(),
      functionalDiagnosis: s5.functionalDiagnosis.trim(),
      suggestedTherapies: s5.suggestedTherapies,
      recommendedSessions: Number(s5.recommendedSessions),
    };
  }

  private populateFromRecord(rec: InitialEvaluationRecord): void {
    const isPrefilledNew = rec.status === 'en_progreso' && rec.lastCompletedStep === 0;
    const resumeStep =
      rec.status === 'en_progreso'
        ? Math.min(5, Math.max(1, (rec.lastCompletedStep ?? 1) + 1))
        : 1;
    this.currentStep.set(resumeStep);
    this.maxCompletedStep.set(
      rec.status === 'completada'
        ? 5
        : (rec.lastCompletedStep ?? (rec.anamnesis.trim().length > 0 ? 5 : 0)),
    );
    this.lastSavedAt.set(null);
    this.stepSaveError.set(null);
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
      evaIntensity: isPrefilledNew ? null : rec.evaIntensity,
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
          laterality: [(m.laterality ?? '') as '' | 'Derecha' | 'Izquierda' | 'Bilateral'],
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
          laterality: [(t.laterality ?? '') as '' | 'Derecha' | 'Izquierda' | 'Bilateral'],
          result: [t.result],
        }),
      );
    }

    const loadedParaclinicalDetails: Record<string, string> = {
      ...(rec.paraclinicalDetails ?? {}),
    };
    const activeStudies = rec.paraclinicalTags.filter((t) => t !== 'No aporta');
    if (
      Object.keys(loadedParaclinicalDetails).length === 0 &&
      activeStudies.length === 1 &&
      rec.paraclinicalNotes.trim()
    ) {
      loadedParaclinicalDetails[activeStudies[0]] = rec.paraclinicalNotes.trim();
    }

    this.step4Form.patchValue({
      paraclinicalTags: [...rec.paraclinicalTags],
      paraclinicalNotes: rec.paraclinicalNotes,
      paraclinicalDetails: loadedParaclinicalDetails,
      gaitPostureTags: [...rec.gaitPostureTags],
      gaitPostureNotes: rec.gaitPostureNotes,
      amaConserved: rec.amaMeasurements.length === 0,
      palpationTags: [...(rec.palpationTags ?? [])],
      palpationNotes: rec.palpationNotes,
      examResults: [...(rec.examResults ?? [])],
      neurologicalTags: [...rec.neurologicalTags],
      neurologicalNotes: rec.neurologicalNotes,
    });

    this.step5Form.patchValue({
      functionalDiagnosis: rec.functionalDiagnosis,
      suggestedTherapies: rec.suggestedTherapies.map(normalizeLegacyTherapyName),
      recommendedSessions: rec.recommendedSessions,
    });
  }

  private resetForm(historyNumber = 'HIST-2026-001'): void {
    this.currentStep.set(1);
    this.maxCompletedStep.set(0);
    this.lastSavedAt.set(null);
    this.stepSaveError.set(null);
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
      paraclinicalDetails: {},
      gaitPostureTags: [],
      gaitPostureNotes: '',
      amaConserved: true,
      palpationTags: [],
      palpationNotes: '',
      examResults: [],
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
  }
}
