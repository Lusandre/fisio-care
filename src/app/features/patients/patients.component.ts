import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import {
  AdmissionOrigin,
  AffectedZone,
  Laterality,
  Patient,
} from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { EvaluationSummaryModalComponent } from '../initial-evaluation/evaluation-summary-modal.component';
import { InitialEvaluationComponent } from '../initial-evaluation/initial-evaluation.component';
import {
  HistoryKind,
  InitialEvaluationRecord,
} from '../initial-evaluation/initial-evaluation.models';
import { ShoulderEvaluationComponent } from '../initial-evaluation/shoulder-evaluation.component';
import { PainChartComponent } from './pain-chart.component';

type PatientTab = 'datos' | 'historias' | 'evolucion';
type ViewMode = 'detail' | 'create' | 'edit';

const LATERALITIES: Laterality[] = ['Izquierda', 'Derecha', 'Bilateral'];

@Component({
  selector: 'app-patients',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    PainChartComponent,
    InitialEvaluationComponent,
    ShoulderEvaluationComponent,
    EvaluationSummaryModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patients.component.html',
})
export class PatientsComponent {
  protected readonly state = inject(ClinicStateService);
  protected readonly historiesService = inject(MedicalHistoriesService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly lateralities = LATERALITIES;
  protected readonly searchQuery = signal('');
  protected readonly activeTab = signal<PatientTab>('datos');
  protected readonly viewMode = signal<ViewMode>('detail');
  protected readonly activeHistoryKind = signal<HistoryKind>('general');
  protected readonly editingHistory = signal<InitialEvaluationRecord | null>(null);
  protected readonly previewHistory = signal<InitialEvaluationRecord | null>(null);
  protected readonly assessmentSaved = signal(false);
  protected readonly draftZones = signal<AffectedZone[]>([]);

  protected readonly canManageHistories = computed(() =>
    this.auth.hasAnyRole(['admin', 'fisioterapeuta', 'pasante']),
  );

  protected readonly assessmentForm = this.fb.nonNullable.group({
    weightKg: [70, [Validators.required, Validators.min(20), Validators.max(300)]],
    heightCm: [170, [Validators.required, Validators.min(80), Validators.max(240)]],
    origin: ['Particular' as AdmissionOrigin, Validators.required],
    medicalDiagnosis: ['', Validators.required],
    mainSymptom: ['', Validators.required],
  });

  private readonly formValueSignal = toSignal(this.assessmentForm.valueChanges, {
    initialValue: this.assessmentForm.getRawValue(),
  });

  protected readonly computedBmi = computed(() => {
    const val = this.formValueSignal();
    const weight = Number(val?.weightKg ?? 0);
    const heightM = Number(val?.heightCm ?? 0) / 100;
    if (weight <= 0 || heightM <= 0) {
      return { value: '—', label: '' };
    }
    const bmi = weight / (heightM * heightM);
    const rounded = bmi.toFixed(1);
    let label = 'Normal';
    if (bmi < 18.5) label = 'Bajo peso';
    else if (bmi >= 25 && bmi < 30) label = 'Sobrepeso';
    else if (bmi >= 30) label = 'Obesidad';
    return { value: rounded, label };
  });

  protected readonly filteredPatients = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.state.patients();
    return this.state
      .patients()
      .filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.cedula.toLowerCase().includes(q),
      );
  });

  protected readonly selectedPatient = computed(() => {
    const id = this.state.selectedPatientId();
    return this.state.getPatientById(id) ?? this.state.patients()[0] ?? null;
  });

  protected readonly patientHistories = computed(() => {
    const p = this.selectedPatient();
    if (!p) return [];
    return this.historiesService.getHistoriesByCedula(p.cedula);
  });

  protected readonly patientEvolutions = computed(() => {
    const pid = this.selectedPatient()?.id;
    if (!pid) return [];
    return this.state.evolutions().filter((e) => e.patientId === pid);
  });

  protected readonly patientEvolutionsDesc = computed(() =>
    [...this.patientEvolutions()].reverse(),
  );

  constructor() {
    effect(() => {
      const patient = this.selectedPatient();
      if (!patient) return;
      this.assessmentForm.patchValue(
        {
          weightKg: patient.clinicalAssessment.weightKg,
          heightCm: patient.clinicalAssessment.heightCm,
          origin: patient.clinicalAssessment.origin,
          medicalDiagnosis: patient.clinicalAssessment.medicalDiagnosis,
          mainSymptom: patient.clinicalAssessment.mainSymptom,
        },
        { emitEvent: true },
      );
      this.draftZones.set([...patient.clinicalAssessment.affectedZones]);
      this.assessmentSaved.set(false);
    });
  }

  protected selectPatient(id: string): void {
    this.state.selectedPatientId.set(id);
  }

  protected tabClass(tab: PatientTab): string {
    const isActive = this.activeTab() === tab;
    return isActive
      ? 'rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white'
      : 'rounded-lg bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200';
  }

  protected openCreateHistory(kind: HistoryKind = 'general'): void {
    this.activeHistoryKind.set(kind);
    this.editingHistory.set(null);
    this.viewMode.set('create');
  }

  protected openCreateHistoryForPatient(
    patient: Patient,
    kind: HistoryKind = 'general',
  ): void {
    this.activeHistoryKind.set(kind);
    const prefix = patient.cedula.startsWith('E-') ? 'E-' : 'V-';
    const num = patient.cedula.replace(/^(V-|E-)/i, '');
    this.editingHistory.set({
      historyKind: kind,
      historyNumber: this.historiesService.getNextHistoryNumber(kind),
      admissionDate: this.state.todayIso,
      fullName: patient.fullName,
      cedulaPrefix: prefix,
      cedulaNumber: num,
      birthDate: '',
      age: 0,
      dominantHand: 'Diestro',
      occupation: '',
      mobilePhone: patient.phone,
      homePhone: '',
      address: '',
      email: patient.email ?? '',
      referredBy: patient.clinicalAssessment.origin,
      medicalDiagnosis: patient.clinicalAssessment.medicalDiagnosis,
      personalHistoryTags: [],
      personalHistoryNotes: '',
      pharmacologicalTags: [],
      pharmacologicalNotes: '',
      anamnesis: patient.clinicalAssessment.mainSymptom,
      affectedZones: [],
      evaIntensity: 0,
      painTypes: [],
      painDepth: 'Profundo',
      painPhase: 'Aguda',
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
      paraclinicalTags: [],
      paraclinicalNotes: '',
      gaitPostureTags: [],
      gaitPostureNotes: '',
      amaMeasurements: [],
      palpationNotes: '',
      specialTests: [],
      neurologicalTags: [],
      neurologicalNotes: '',
      functionalDiagnosis: '',
      suggestedTherapies: [],
      recommendedSessions: 10,
    });
    this.viewMode.set('create');
  }

  protected openEditHistory(hist: InitialEvaluationRecord): void {
    this.activeHistoryKind.set(hist.historyKind ?? 'general');
    this.editingHistory.set(hist);
    this.viewMode.set('edit');
  }

  protected closeWizard(): void {
    this.editingHistory.set(null);
    this.viewMode.set('detail');
  }

  protected onHistorySaved(record: InitialEvaluationRecord): void {
    const isEdit = this.viewMode() === 'edit';
    this.historiesService.saveHistory(record, isEdit);
    this.editingHistory.set(null);
    this.viewMode.set('detail');
    this.activeTab.set('historias');
  }

  protected findSelectedZone(zoneId: string): AffectedZone | undefined {
    return this.draftZones().find((z) => z.zoneId === zoneId);
  }

  protected toggleZone(zoneId: string, zoneName: string): void {
    this.draftZones.update((zones) => {
      const exists = zones.some((z) => z.zoneId === zoneId);
      if (exists) {
        return zones.filter((z) => z.zoneId !== zoneId);
      }
      return [...zones, { zoneId, zoneName, laterality: 'Derecha' }];
    });
  }

  protected setZoneLaterality(zoneId: string, laterality: Laterality): void {
    this.draftZones.update((zones) =>
      zones.map((z) => (z.zoneId === zoneId ? { ...z, laterality } : z)),
    );
  }

  protected saveAssessment(patient: Patient): void {
    if (this.assessmentForm.invalid) return;
    const raw = this.assessmentForm.getRawValue();
    this.state.updatePatientAssessment(patient.id, {
      weightKg: Number(raw.weightKg),
      heightCm: Number(raw.heightCm),
      origin: raw.origin,
      medicalDiagnosis: raw.medicalDiagnosis.trim(),
      mainSymptom: raw.mainSymptom.trim(),
      affectedZones: this.draftZones(),
      updatedAt: this.state.todayIso,
    });
    this.assessmentSaved.set(true);
    setTimeout(() => this.assessmentSaved.set(false), 2500);
  }
}
