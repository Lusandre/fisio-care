import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { Patient } from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { EvaluationSummaryModalComponent } from '../initial-evaluation/evaluation-summary-modal.component';
import { InitialEvaluationComponent } from '../initial-evaluation/initial-evaluation.component';
import {
  HistoryKind,
  InitialEvaluationRecord,
} from '../initial-evaluation/initial-evaluation.models';
import { PainChartComponent } from './pain-chart.component';

type PatientTab = 'datos' | 'historias' | 'evolucion';
type ViewMode = 'detail' | 'create' | 'edit';

@Component({
  selector: 'app-patients',
  imports: [
    FormsModule,
    PainChartComponent,
    InitialEvaluationComponent,
    EvaluationSummaryModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patients.component.html',
})
export class PatientsComponent {
  protected readonly state = inject(ClinicStateService);
  protected readonly historiesService = inject(MedicalHistoriesService);
  private readonly auth = inject(AuthService);

  protected readonly searchQuery = signal('');
  protected readonly activeTab = signal<PatientTab>('datos');
  protected readonly viewMode = signal<ViewMode>('detail');
  protected readonly activeHistoryKind = signal<HistoryKind>('general');
  protected readonly editingHistory = signal<InitialEvaluationRecord | null>(null);
  protected readonly previewHistory = signal<InitialEvaluationRecord | null>(null);

  protected readonly canManageHistories = computed(() =>
    this.auth.hasAnyRole(['admin', 'fisioterapeuta', 'pasante']),
  );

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
      palpationTags: [],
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

  protected formatEsDate(iso: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
    return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
  }

  protected evaBadgeClass(eva: number): string {
    if (eva >= 7) return 'border-rose-200 bg-rose-50 text-rose-800';
    if (eva >= 4) return 'border-amber-200 bg-amber-50 text-amber-800';
    return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  }

  protected isAlertHistoryTag(tag: string): boolean {
    const lower = tag.toLowerCase();
    return (
      lower.includes('alergia') ||
      lower.includes('cirug') ||
      lower.includes('marcapaso') ||
      lower.includes('implante')
    );
  }

  protected formatPainMeta(hist: InitialEvaluationRecord): string {
    return [hist.painPhase, hist.painDepth].filter(Boolean).join(' · ');
  }
}
