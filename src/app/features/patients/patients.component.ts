import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideFileText,
  lucideMessageCircle,
  lucidePencil,
  lucidePlus,
  lucideWallet,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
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
import {
  EditPatientDialogComponent,
  EditPatientDialogContext,
  EditPatientDialogResult,
} from './components/edit-patient-dialog/edit-patient-dialog.component';
import {
  EvolutionTimelineItem,
  PatientEvolutionTabComponent,
} from './components/patient-evolution-tab/patient-evolution-tab.component';
import { PatientHistoriesTabComponent } from './components/patient-histories-tab/patient-histories-tab.component';
import {
  PatientFilterCounts,
  PatientListBadge,
  PatientListComponent,
  PatientListItem,
  PatientQuickFilter,
} from './components/patient-list/patient-list.component';
import {
  AppliedTherapyAuditItem,
  PatientOverviewTabComponent,
} from './components/patient-overview-tab/patient-overview-tab.component';

type PatientTab = 'datos' | 'historias' | 'evolucion';
type ViewMode = 'detail' | 'create' | 'edit';

@Component({
  selector: 'app-patients',
  imports: [
    RouterLink,
    NgIcon,
    HlmCardImports,
    HlmButton,
    HlmBadgeImports,
    HlmSkeleton,
    InitialEvaluationComponent,
    PatientListComponent,
    PatientOverviewTabComponent,
    PatientHistoriesTabComponent,
    PatientEvolutionTabComponent,
  ],
  providers: [
    provideIcons({
      lucideArrowLeft,
      lucidePlus,
      lucidePencil,
      lucideMessageCircle,
      lucideFileText,
      lucideWallet,
    }),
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
  protected readonly quickFilter = signal<PatientQuickFilter>('all');
  protected readonly activeTab = signal<PatientTab>('datos');
  protected readonly viewMode = signal<ViewMode>('detail');
  protected readonly activeHistoryKind = signal<HistoryKind>('general');
  protected readonly editingHistory = signal<InitialEvaluationRecord | null>(null);
  protected readonly mobileShowDetail = signal(false);

  protected readonly canManageHistories = computed(() =>
    this.auth.hasAnyRole(['admin', 'fisioterapeuta', 'pasante']),
  );

  protected readonly canEditPatient = computed(() =>
    this.auth.hasAnyRole(['admin', 'recepcion', 'fisioterapeuta']),
  );

  protected readonly canAccessCashier = computed(() =>
    this.auth.hasAnyRole(['admin', 'recepcion']),
  );

  private readonly existingHistoryNumbers = computed<ReadonlySet<string>>(
    () =>
      new Set(
        this.historiesService
          .histories()
          .map((h) => h.historyNumber.trim().toUpperCase()),
      ),
  );

  protected readonly existingHistoryNumberSet = this.existingHistoryNumbers;

  private readonly historyCountByCedula = computed(() => {
    const counts = new Map<string, number>();
    for (const h of this.historiesService.histories()) {
      const key = `${h.cedulaPrefix}${h.cedulaNumber}`.trim().toUpperCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  });

  protected readonly filterCounts = computed<PatientFilterCounts>(() => {
    const patients = this.state.patients();
    const histCounts = this.historyCountByCedula();
    let pending = 0;
    let noHistory = 0;
    let quickProfile = 0;

    for (const p of patients) {
      if (this.hasPendingBalance(p.id)) pending++;
      if ((histCounts.get(p.cedula.trim().toUpperCase()) ?? 0) === 0) noHistory++;
      if (p.profileStatus === 'quick') quickProfile++;
    }

    return {
      all: patients.length,
      pending,
      noHistory,
      quickProfile,
    };
  });

  protected readonly filteredPatientItems = computed<PatientListItem[]>(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const filter = this.quickFilter();
    const histCounts = this.historyCountByCedula();

    return this.state
      .patients()
      .filter((p) => {
        if (q) {
          const matchesQuery =
            p.fullName.toLowerCase().includes(q) ||
            p.cedula.toLowerCase().includes(q);
          if (!matchesQuery) return false;
        }
        if (filter === 'pending') return this.hasPendingBalance(p.id);
        if (filter === 'no_history') {
          return (histCounts.get(p.cedula.trim().toUpperCase()) ?? 0) === 0;
        }
        if (filter === 'quick_profile') return p.profileStatus === 'quick';
        return true;
      })
      .map((patient) => ({
        patient,
        badge: this.buildPatientBadge(patient),
      }));
  });

  protected readonly selectedPatient = computed<Patient | null>(() => {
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

  protected readonly evolutionTimelineItems = computed<EvolutionTimelineItem[]>(() => {
    const desc = [...this.patientEvolutions()].reverse();
    const total = desc.length;
    return desc.map((evolution, index) => ({
      evolution,
      therapistName:
        this.state.getTherapistById(evolution.therapistId)?.fullName ??
        'Fisioterapeuta',
      sessionNumber: total - index,
      formattedDate: this.formatEsDate(evolution.date),
    }));
  });

  protected readonly totalSessionsCompleted = computed(
    () => this.patientEvolutions().length,
  );

  protected readonly selectedPatientBalance = computed(() =>
    this.state.getPatientBalance(this.selectedPatient()?.id),
  );

  protected readonly treatmentStartDate = computed<string | null>(() => {
    const dates = this.patientEvolutions()
      .map((ev) => ev.date)
      .filter((d) => Boolean(d))
      .sort();
    return dates[0] ?? null;
  });

  protected readonly treatmentStartDateFormatted = computed<string | null>(() => {
    const iso = this.treatmentStartDate();
    return iso ? this.formatEsDate(iso) : null;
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

  protected readonly appliedTherapiesAudit = computed<AppliedTherapyAuditItem[]>(() => {
    const map = new Map<string, AppliedTherapyAuditItem>();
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

  private hasPendingBalance(patientId: string): boolean {
    const bal = this.state.getPatientBalance(patientId);
    return bal.sessionsBalance < 0 || bal.extras.some((ex) => ex.balance < 0);
  }

  private buildPatientBadge(patient: Patient): PatientListBadge | null {
    const bal = this.state.getPatientBalance(patient.id);
    const hasPendingExtras = bal.extras.some((ex) => ex.balance < 0);

    if (bal.sessionsBalance < 0) {
      return {
        label: `${-bal.sessionsBalance} pend.`,
        className: 'border border-amber-200 bg-amber-50 text-amber-800',
      };
    }
    if (hasPendingExtras) {
      return {
        label: '+Plus pend.',
        className: 'border border-amber-200 bg-amber-50 text-amber-800',
      };
    }
    if (bal.sessionsBalance > 0) {
      return {
        label: `+${bal.sessionsBalance} a favor`,
        className: 'border border-emerald-200 bg-emerald-50 text-emerald-800',
      };
    }
    if (bal.hasPositiveBalance) {
      return {
        label: '+Plus a favor',
        className: 'border border-emerald-200 bg-emerald-50 text-emerald-800',
      };
    }
    if (patient.profileStatus === 'quick') {
      return {
        label: 'Ficha rápida',
        className: 'border border-sky-200 bg-sky-50 text-sky-800',
      };
    }
    return null;
  }

  protected selectPatient(id: string): void {
    this.state.selectedPatientId.set(id);
    this.mobileShowDetail.set(true);
  }

  protected backToList(): void {
    this.mobileShowDetail.set(false);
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

  protected openReferencedHistory(historyNumber: string): void {
    const found = this.historiesService.getHistoryByNumber(historyNumber);
    if (found) {
      this.openPreviewHistory(found);
    }
  }

  protected openEditPatient(patient: Patient): void {
    this.dialogService.open<EditPatientDialogResult, EditPatientDialogContext>(
      EditPatientDialogComponent,
      {
        context: { patient },
        contentClass: 'w-[calc(100vw-1.5rem)] max-w-md p-4 sm:p-6',
      },
    );
  }

  protected patientWhatsAppUrl(patient: Patient): string {
    return this.state.buildWhatsAppUrl(
      patient.phone,
      `Hola ${patient.fullName}, te escribimos desde Somos Fisio.`,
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
    this.mobileShowDetail.set(true);
  }

  private formatEsDate(iso: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
    return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
  }
}
