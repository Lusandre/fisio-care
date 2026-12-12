import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { AuthService } from '../../core/auth/auth.service';
import { Patient } from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import {
  EvaluationSummaryDialogContext,
  EvaluationSummaryDialogResult,
  EvaluationSummaryModalComponent,
} from '../initial-evaluation/evaluation-summary-modal.component';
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
    RouterLink,
    PainChartComponent,
    InitialEvaluationComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patients.component.html',
})
export class PatientsComponent {
  protected readonly state = inject(ClinicStateService);
  protected readonly historiesService = inject(MedicalHistoriesService);
  private readonly auth = inject(AuthService);
  private readonly dialogService = inject(HlmDialogService);

  protected readonly searchQuery = signal('');
  protected readonly activeTab = signal<PatientTab>('datos');
  protected readonly viewMode = signal<ViewMode>('detail');
  protected readonly activeHistoryKind = signal<HistoryKind>('general');
  protected readonly editingHistory = signal<InitialEvaluationRecord | null>(null);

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

  protected readonly totalSessionsCompleted = computed(
    () => this.patientEvolutions().length,
  );

  protected readonly treatmentStartDate = computed<string | null>(() => {
    const dates = this.patientEvolutions()
      .map((ev) => ev.date)
      .filter((d) => Boolean(d))
      .sort();
    return dates[0] ?? null;
  });

  protected readonly treatmentWeeks = computed<number>(() => {
    const start = this.treatmentStartDate();
    if (!start) return 0;
    const startMs = Date.parse(start);
    const todayMs = Date.parse(this.state.todayIso);
    if (!Number.isFinite(startMs) || !Number.isFinite(todayMs)) return 1;
    const diffDays = Math.max(0, Math.floor((todayMs - startMs) / 86400000));
    return Math.max(1, Math.ceil((diffDays + 1) / 7));
  });

  protected readonly appliedTherapiesAudit = computed<
    { name: string; count: number; hasAdditionalCharge: boolean }[]
  >(() => {
    const map = new Map<
      string,
      { name: string; count: number; hasAdditionalCharge: boolean }
    >();
    for (const ev of this.patientEvolutions()) {
      for (const therapy of ev.appliedTherapies ?? []) {
        const key = `${therapy.name}__${therapy.hasAdditionalCharge ? '1' : '0'}`;
        const existing = map.get(key);
        if (existing) {
          existing.count++;
        } else {
          map.set(key, {
            name: therapy.name,
            count: 1,
            hasAdditionalCharge: Boolean(therapy.hasAdditionalCharge),
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.hasAdditionalCharge !== b.hasAdditionalCharge) {
        return a.hasAdditionalCharge ? -1 : 1;
      }
      return b.count - a.count || a.name.localeCompare(b.name);
    });
  });

  protected readonly totalPlusTreatments = computed(() =>
    this.appliedTherapiesAudit()
      .filter((item) => item.hasAdditionalCharge)
      .reduce((sum, item) => sum + item.count, 0),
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

  protected openPreviewHistory(hist: InitialEvaluationRecord): void {
    this.dialogService.open<EvaluationSummaryDialogResult, EvaluationSummaryDialogContext>(
      EvaluationSummaryModalComponent,
      {
        context: { record: hist, confirmMode: false },
        contentClass:
          'w-[calc(100vw-1.5rem)] max-w-4xl max-h-[92dvh] overflow-hidden p-4 sm:p-6',
      },
    );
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
