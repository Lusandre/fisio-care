import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertTriangle,
  lucideArrowLeft,
  lucideCheckCircle2,
  lucideFileText,
  lucideMessageCircle,
  lucidePencil,
  lucidePlus,
  lucidePrinter,
  lucideRotateCcw,
  lucideSparkles,
  lucideUndo2,
  lucideUserCheck,
  lucideUsers,
  lucideWallet,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { AuthService } from '../../core/auth/auth.service';
import { CLINICAL_DISCHARGE_REASONS, Patient, PatientEpisode } from '../../models/clinic.models';
import { addDaysIso } from '../../shared/utils/date.utils';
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
  isStepCompleted,
} from '../initial-evaluation/initial-evaluation.models';
import {
  DischargePatientDialogComponent,
  DischargePatientDialogContext,
  DischargePatientDialogResult,
} from './components/discharge-patient-dialog/discharge-patient-dialog.component';
import {
  DischargeSummaryDialogComponent,
  DischargeSummaryDialogContext,
} from './components/discharge-summary-dialog/discharge-summary-dialog.component';
import {
  EditPatientDialogComponent,
  EditPatientDialogContext,
  EditPatientDialogResult,
} from './components/edit-patient-dialog/edit-patient-dialog.component';
import {
  ReadmitPatientDialogComponent,
  ReadmitPatientDialogContext,
  ReadmitPatientDialogResult,
} from './components/readmit-patient-dialog/readmit-patient-dialog.component';
import {
  PatientAiExportDialogComponent,
  PatientAiExportDialogContext,
} from './components/patient-ai-export-dialog/patient-ai-export-dialog.component';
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
import { PatientOverviewTabComponent } from './components/patient-overview-tab/patient-overview-tab.component';
import {
  STATUS_BADGE_CLASSES,
  formatEsDate,
  isClinicalSafetyTag,
  normalizeCompactId,
  normalizeSearchText,
} from './patients.utils';

type PatientTab = 'datos' | 'historias' | 'evolucion';
type ViewMode = 'detail' | 'create' | 'edit';

const VALID_TABS: readonly PatientTab[] = ['datos', 'historias', 'evolucion'];

@Component({
  selector: 'app-patients',
  imports: [
    RouterLink,
    NgIcon,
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
      lucideAlertTriangle,
      lucideArrowLeft,
      lucideCheckCircle2,
      lucidePlus,
      lucidePencil,
      lucidePrinter,
      lucideRotateCcw,
      lucideUndo2,
      lucideUserCheck,
      lucideMessageCircle,
      lucideFileText,
      lucideSparkles,
      lucideUsers,
      lucideWallet,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patients.component.html',
})
export class PatientsComponent implements OnDestroy {
  protected readonly state = inject(ClinicStateService);
  protected readonly historiesService = inject(MedicalHistoriesService);
  private readonly auth = inject(AuthService);
  private readonly dialogService = inject(HlmDialogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabBtn');
  private readonly tabOrder: readonly PatientTab[] = VALID_TABS;
  private feedbackTimer: ReturnType<typeof setTimeout> | null = null;
  private feedbackPaused = false;

  protected readonly searchQuery = signal('');
  protected readonly quickFilter = signal<PatientQuickFilter>('active');
  protected readonly activeTab = signal<PatientTab>(this.readInitialTab());
  protected readonly selectedEpisodeFilterId = signal<string | null>(null);
  protected readonly viewMode = signal<ViewMode>('detail');
  protected readonly activeHistoryKind = signal<HistoryKind>('general');
  protected readonly editingHistory = signal<InitialEvaluationRecord | null>(null);
  protected readonly mobileShowDetail = signal(
    Boolean(this.route.snapshot.queryParamMap.get('patientId')),
  );
  protected readonly feedbackMessage = signal<string | null>(null);
  protected readonly confirmingRevertPatientId = signal<string | null>(null);
  protected readonly revertingDischarge = signal(false);

  protected readonly canManageHistories = computed(() =>
    this.auth.hasAnyRole(['admin', 'recepcion', 'fisioterapeuta', 'pasante']),
  );

  protected readonly canEditPatient = computed(() =>
    this.auth.hasAnyRole(['admin', 'recepcion', 'fisioterapeuta']),
  );

  protected readonly canManageCareStatus = computed(() =>
    this.auth.hasAnyRole(['admin', 'recepcion', 'fisioterapeuta']),
  );

  protected readonly canAccessCashier = computed(() =>
    this.auth.hasAnyRole(['admin', 'recepcion']),
  );

  protected readonly canAccessStation = computed(() =>
    this.auth.hasAnyRole(['admin', 'fisioterapeuta', 'pasante']),
  );

  constructor() {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const pid = params.get('patientId');
        const rawTab = params.get('tab') as PatientTab | null;
        if (pid) {
          this.state.selectedPatientId.set(pid);
          this.mobileShowDetail.set(true);
        } else {
          this.mobileShowDetail.set(false);
        }
        if (rawTab && VALID_TABS.includes(rawTab)) {
          this.activeTab.set(rawTab);
        }
      });
  }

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
    const cutoff30d = addDaysIso(this.state.todayIso, -30);
    let active = 0;
    let discharged = 0;
    let inactive30d = 0;
    let pending = 0;
    let noHistory = 0;
    let quickProfile = 0;

    for (const p of patients) {
      if (p.careStatus === 'discharged') {
        discharged++;
      } else {
        active++;
        if (this.isInactive30d(p.id, cutoff30d)) {
          inactive30d++;
        }
      }
      if (this.hasPendingBalance(p.id)) pending++;
      if ((histCounts.get(p.cedula.trim().toUpperCase()) ?? 0) === 0) noHistory++;
      if (p.profileStatus === 'quick') quickProfile++;
    }

    return {
      all: patients.length,
      active,
      discharged,
      inactive30d,
      pending,
      noHistory,
      quickProfile,
    };
  });

  protected readonly hasActiveFilter = computed(
    () => Boolean(this.searchQuery().trim()) || this.quickFilter() !== 'all',
  );

  private readonly indexedPatients = computed(() =>
    this.state.patients().map((patient) => ({
      patient,
      normName: normalizeSearchText(patient.fullName),
      normCedula: normalizeSearchText(patient.cedula),
      compactCedula: normalizeCompactId(patient.cedula),
      compactPhone: normalizeCompactId(patient.phone),
      upperCedula: patient.cedula.trim().toUpperCase(),
    })),
  );

  protected readonly filteredPatientItems = computed<PatientListItem[]>(() => {
    const q = normalizeSearchText(this.searchQuery());
    const qCompact = normalizeCompactId(this.searchQuery());
    const filter = this.quickFilter();
    const histCounts = this.historyCountByCedula();
    const cutoff30d = addDaysIso(this.state.todayIso, -30);

    const matched = this.indexedPatients().filter((entry) => {
      const { patient } = entry;
      const isDischarged = patient.careStatus === 'discharged';
      if (q) {
        const matchesName = entry.normName.includes(q);
        const matchesCedula =
          entry.normCedula.includes(q) ||
          (qCompact.length > 0 && entry.compactCedula.includes(qCompact));
        const matchesPhone =
          qCompact.length > 0 && entry.compactPhone.includes(qCompact);
        if (!matchesName && !matchesCedula && !matchesPhone) return false;
      }
      // Si el usuario escribe una búsqueda estando en "Activos", incluir también dados de alta para no perder reingresos
      if (filter === 'active') return !isDischarged || Boolean(q);
      if (filter === 'discharged') return isDischarged;
      if (filter === 'inactive_30d') {
        return !isDischarged && this.isInactive30d(patient.id, cutoff30d);
      }
      if (filter === 'pending') return this.hasPendingBalance(patient.id);
      if (filter === 'no_history') {
        return (histCounts.get(entry.upperCedula) ?? 0) === 0;
      }
      if (filter === 'quick_profile') return patient.profileStatus === 'quick';
      return true;
    });

    // Activos primero, dados de alta al final
    matched.sort((a, b) => {
      const aDis = a.patient.careStatus === 'discharged' ? 1 : 0;
      const bDis = b.patient.careStatus === 'discharged' ? 1 : 0;
      if (aDis !== bDis) return aDis - bDis;
      return a.patient.fullName.localeCompare(b.patient.fullName);
    });

    return matched.map(({ patient }) => {
      const stats = this.state.getPatientVisitStats?.(patient.id);
      return {
        patient,
        badge: this.buildPatientBadge(patient),
        episodesCount: stats?.totalEpisodes ?? 0,
        visitsCount: stats?.totalVisits ?? 0,
        isDischarged: patient.careStatus === 'discharged',
      };
    });
  });

  protected readonly selectedPatient = computed<Patient | null>(() => {
    const filtered = this.filteredPatientItems();
    if (this.hasActiveFilter() && filtered.length === 0) {
      return null;
    }
    const id = this.state.selectedPatientId();
    const inFiltered = filtered.find((item) => item.patient.id === id)?.patient;
    if (inFiltered) return inFiltered;
    if (this.hasActiveFilter()) {
      return filtered[0]?.patient ?? null;
    }
    return this.state.getPatientById(id) ?? this.state.patients()[0] ?? null;
  });

  protected readonly patientHistories = computed(() => {
    const p = this.selectedPatient();
    if (!p) return [];
    return this.historiesService.getHistoriesByCedula(p.cedula);
  });

  protected readonly latestCompletedHistory = computed(
    () => this.patientHistories().find((h) => isStepCompleted(h, 5)) ?? null,
  );

  protected readonly clinicalSafetyAlerts = computed<string[]>(() => {
    const unique = new Set<string>();
    for (const hist of this.patientHistories()) {
      for (const tag of hist.personalHistoryTags) {
        if (isClinicalSafetyTag(tag)) {
          unique.add(tag.trim());
        }
      }
    }
    return [...unique];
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
      formattedDate: formatEsDate(evolution.date),
    }));
  });

  protected readonly selectedPatientBalance = computed(() =>
    this.state.getPatientBalance(this.selectedPatient()?.id),
  );

  protected readonly selectedPatientEpisodes = computed(() =>
    this.state.getEpisodesByPatient?.(this.selectedPatient()?.id) ?? [],
  );

  protected readonly selectedPatientVisitStats = computed(() =>
    this.state.getPatientVisitStats?.(this.selectedPatient()?.id) ?? null,
  );

  protected readonly latestDischargedEpisode = computed<PatientEpisode | null>(
    () => this.selectedPatientEpisodes().find((e) => e.status === 'discharged') ?? null,
  );

  protected canModifyDischarge(patient: Patient): boolean {
    if (!this.canManageCareStatus()) return false;
    if (
      this.auth.role() === 'recepcion' &&
      patient.dischargeReason &&
      CLINICAL_DISCHARGE_REASONS.includes(patient.dischargeReason)
    ) {
      return false;
    }
    return true;
  }

  private isInactive30d(patientId: string, cutoff30d: string): boolean {
    const stats = this.state.getPatientVisitStats?.(patientId);
    if (!stats?.lastVisitDate || stats.lastVisitDate >= cutoff30d) return false;
    const upcoming = this.state.getUpcomingAppointmentsForPatient?.(patientId).length ?? 0;
    return upcoming === 0;
  }

  protected openEditDischargeDialog(patient: Patient): void {
    const ep = this.latestDischargedEpisode();
    if (!ep) return;
    const ref = this.dialogService.open<DischargePatientDialogResult>(
      DischargePatientDialogComponent,
      {
        contentClass:
          'w-[calc(100vw-1.5rem)] max-w-[520px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
        context: {
          patient,
          activeEpisode: null,
          editEpisode: ep,
          episodeVisitsCount: 0,
          upcomingAppointmentsCount: 0,
          balance: this.state.getPatientBalance(patient.id),
        } satisfies DischargePatientDialogContext,
      },
    );

    ref.closed$.subscribe((result) => {
      if (result?.updated) {
        this.showFeedback(`Cierre de alta de ${patient.fullName} actualizado.`);
      }
    });
  }

  protected openDischargeSummaryDialog(patient: Patient): void {
    const ep = this.latestDischargedEpisode();
    if (!ep) return;
    this.dialogService.open<void, DischargeSummaryDialogContext>(
      DischargeSummaryDialogComponent,
      {
        contentClass:
          'w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[92dvh] overflow-hidden p-4 sm:p-6',
        context: {
          patient,
          episode: ep,
          evolutions: this.patientEvolutions(),
          todayIso: this.state.todayIso,
        },
      },
    );
  }

  protected requestRevertDischarge(patientId: string): void {
    this.confirmingRevertPatientId.set(patientId);
  }

  protected cancelRevertDischarge(): void {
    if (this.revertingDischarge()) return;
    this.confirmingRevertPatientId.set(null);
  }

  protected async confirmRevertDischarge(patient: Patient): Promise<void> {
    if (this.revertingDischarge() || !this.state.revertPatientDischarge) return;
    this.revertingDischarge.set(true);
    try {
      const ep = this.latestDischargedEpisode();
      const res = await this.state.revertPatientDischarge(patient.id, ep?.id);
      if (res.ok) {
        this.confirmingRevertPatientId.set(null);
        this.quickFilter.set('active');
        this.showFeedback(
          `Alta revertida · ${patient.fullName} vuelve a estar activo en Episodio #${res.episode?.episodeNumber ?? 1}.`,
        );
      } else {
        this.showFeedback(res.error ?? 'No se pudo revertir el alta.');
      }
    } finally {
      this.revertingDischarge.set(false);
    }
  }

  protected formatDischargedDate(iso?: string | null): string {
    if (!iso) return '';
    return formatEsDate(iso.slice(0, 10));
  }

  protected openEpisodeEvolution(episodeId: string | null): void {
    this.selectedEpisodeFilterId.set(episodeId);
    this.setActiveTab('evolucion');
  }

  protected openDischargeDialog(patient: Patient): void {
    const activeEpisode = this.state.getActiveEpisode?.(patient.id) ?? null;
    const stats = this.state.getPatientVisitStats?.(patient.id);
    const episodeVisitsCount = activeEpisode
      ? (stats?.visitsByEpisodeId.get(activeEpisode.id) ?? 0)
      : (stats?.totalVisits ?? 0);
    const upcomingCount = this.state.getUpcomingAppointmentsForPatient?.(patient.id).length ?? 0;
    const inSessionCount = this.state.getInSessionAppointmentsForPatient?.(patient.id).length ?? 0;

    const ref = this.dialogService.open<DischargePatientDialogResult>(
      DischargePatientDialogComponent,
      {
        contentClass:
          'w-[calc(100vw-1.5rem)] max-w-[520px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
        context: {
          patient,
          activeEpisode,
          episodeVisitsCount,
          upcomingAppointmentsCount: upcomingCount,
          inSessionAppointmentsCount: inSessionCount,
          balance: this.state.getPatientBalance(patient.id),
        } satisfies DischargePatientDialogContext,
      },
    );

    ref.closed$.subscribe((result) => {
      if (result?.discharged) {
        const extra =
          (result.cancelledAppointmentsCount ?? 0) > 0
            ? ` (${result.cancelledAppointmentsCount} cita(s) futura(s) cancelada(s))`
            : '';
        this.showFeedback(`${patient.fullName} dado de alta correctamente${extra}.`);
      }
    });
  }

  protected openReadmitDialog(patient: Patient): void {
    const episodes = this.state.getEpisodesByPatient?.(patient.id) ?? [];
    const maxEpNum = episodes.reduce((m, e) => Math.max(m, e.episodeNumber), 0);

    const ref = this.dialogService.open<ReadmitPatientDialogResult>(
      ReadmitPatientDialogComponent,
      {
        contentClass:
          'w-[calc(100vw-1.5rem)] max-w-[520px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
        context: {
          patient,
          nextEpisodeNumber: maxEpNum + 1,
          lastEpisode: episodes[0] ?? null,
        } satisfies ReadmitPatientDialogContext,
      },
    );

    ref.closed$.subscribe((result) => {
      if (result?.readmitted) {
        this.quickFilter.set('active');
        this.selectedEpisodeFilterId.set(null);
        this.showFeedback(
          `${patient.fullName} reactivado · Episodio #${result.episode?.episodeNumber ?? maxEpNum + 1} abierto.`,
        );
        if (result.openEvaluation) {
          this.openCreateHistoryForPatient(patient, 'general', result.episode?.reason);
        }
      }
    });
  }

  protected readonly treatmentStartDate = computed<string | null>(() => {
    const patient = this.selectedPatient();
    const episodes = this.selectedPatientEpisodes();
    const activeEp = episodes.find((e) => e.status === 'active') ?? null;
    const focusEp =
      activeEp ?? (patient?.careStatus === 'discharged' ? (episodes[0] ?? null) : null);

    if (focusEp) {
      const epDates = this.patientEvolutions()
        .filter((ev) => ev.episodeId === focusEp.id)
        .map((ev) => ev.date)
        .filter((d) => Boolean(d))
        .sort();
      return epDates[0] ?? focusEp.openedAt ?? null;
    }

    const dates = this.patientEvolutions()
      .map((ev) => ev.date)
      .filter((d) => Boolean(d))
      .sort();
    return dates[0] ?? null;
  });

  protected readonly treatmentStartDateFormatted = computed<string | null>(() => {
    const iso = this.treatmentStartDate();
    return iso ? formatEsDate(iso) : null;
  });

  protected readonly treatmentWeeks = computed<number>(() => {
    const start = this.treatmentStartDate();
    if (!start) return 0;
    const patient = this.selectedPatient();
    const episodes = this.selectedPatientEpisodes();
    const endIso =
      patient?.careStatus === 'discharged'
        ? (episodes[0]?.closedAt || patient.dischargedAt?.slice(0, 10) || this.state.todayIso)
        : this.state.todayIso;
    const startMs = Date.parse(start);
    const endMs = Date.parse(endIso);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 1;
    const diffDays = Math.max(0, Math.floor((endMs - startMs) / 86400000));
    return Math.max(1, Math.ceil((diffDays + 1) / 7));
  });

  private hasPendingBalance(patientId: string): boolean {
    const bal = this.state.getPatientBalance(patientId);
    return bal.sessionsBalance < 0 || bal.extras.some((ex) => ex.balance < 0);
  }

  private buildPatientBadge(patient: Patient): PatientListBadge | null {
    const bal = this.state.getPatientBalance(patient.id);
    const hasPendingExtras = bal.extras.some((ex) => ex.balance < 0);

    if (bal.sessionsBalance < 0) {
      return {
        label: `Debe ${-bal.sessionsBalance}`,
        className: STATUS_BADGE_CLASSES.amber,
      };
    }
    if (hasPendingExtras) {
      return {
        label:
          bal.sessionsBalance > 0
            ? `+${bal.sessionsBalance} · +Plus pend.`
            : '+Plus pend.',
        className: STATUS_BADGE_CLASSES.amber,
      };
    }
    if (bal.sessionsBalance > 0) {
      return {
        label: `+${bal.sessionsBalance} a favor`,
        className: STATUS_BADGE_CLASSES.emerald,
      };
    }
    if (bal.hasPositiveBalance) {
      return {
        label: '+Plus a favor',
        className: STATUS_BADGE_CLASSES.emerald,
      };
    }
    if (patient.profileStatus === 'quick') {
      return {
        label: 'Ficha rápida',
        className: STATUS_BADGE_CLASSES.sky,
      };
    }
    return null;
  }

  protected selectPatient(id: string): void {
    const wasShowingDetail = this.mobileShowDetail();
    this.state.selectedPatientId.set(id);
    this.mobileShowDetail.set(true);
    // Push history entry when transitioning from mobile list -> detail so native Back returns to list
    this.syncUrlParams(id, this.activeTab(), wasShowingDetail);
  }

  protected setActiveTab(tab: PatientTab): void {
    this.activeTab.set(tab);
    this.syncUrlParams(this.selectedPatient()?.id ?? null, tab, true);
  }

  protected clearFilters(): void {
    this.searchQuery.set('');
    this.quickFilter.set('all');
  }

  protected backToList(): void {
    this.mobileShowDetail.set(false);
    this.syncUrlParams(null, 'datos', true);
  }

  protected openCreateHistory(kind: HistoryKind = 'general'): void {
    this.activeHistoryKind.set(kind);
    this.editingHistory.set(null);
    this.viewMode.set('create');
  }

  protected openCreateHistoryForPatient(
    patient: Patient,
    kind: HistoryKind = 'general',
    episodeReasonOverride?: string,
  ): void {
    this.activeHistoryKind.set(kind);
    const isNewEpisodeEvaluation = Boolean(episodeReasonOverride?.trim());
    const isMinor = Boolean(patient.isMinorWithoutId);
    const prefix = isMinor
      ? patient.representativeDocumentType === 'E'
        ? 'E-'
        : 'V-'
      : /^e-/i.test(patient.cedula)
        ? 'E-'
        : 'V-';
    const num = isMinor
      ? (patient.representativeDocumentNumber ?? '').replace(/\D/g, '')
      : patient.cedula.replace(/^(V-|E-)/i, '').trim();
    this.editingHistory.set({
      historyKind: kind,
      status: 'en_progreso',
      lastCompletedStep: 0,
      historyNumber: this.historiesService.getNextHistoryNumber(kind),
      admissionDate: this.state.todayIso,
      fullName: patient.fullName,
      cedulaPrefix: prefix,
      cedulaNumber: num,
      birthDate: patient.birthDate ?? '',
      age: 0,
      dominantHand: patient.dominantHand ?? 'Diestro',
      occupation: patient.occupation ?? '',
      mobilePhone: patient.phone,
      homePhone: patient.homePhone ?? '',
      address: patient.address ?? '',
      email: patient.email ?? '',
      referredBy: patient.referredBy ?? patient.clinicalAssessment.origin,
      medicalDiagnosis: isNewEpisodeEvaluation
        ? episodeReasonOverride!.trim()
        : patient.clinicalAssessment.medicalDiagnosis,
      personalHistoryTags: [],
      personalHistoryNotes: '',
      pharmacologicalTags: [],
      pharmacologicalNotes: '',
      anamnesis: isNewEpisodeEvaluation ? '' : patient.clinicalAssessment.mainSymptom,
      affectedZones: [],
      evaIntensity: null,
      painTypes: [],
      painDepth: null,
      painPhase: null,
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
      recommendedSessions: null,
    });
    this.viewMode.set('create');
  }

  protected openPreviewHistory(hist: InitialEvaluationRecord): void {
    this.dialogService.open<EvaluationSummaryDialogResult, EvaluationSummaryDialogContext>(
      EvaluationSummaryModalComponent,
      {
        context: { record: hist, confirmMode: false },
        contentClass:
          'w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-4xl max-h-[92dvh] overflow-hidden p-4 sm:p-6',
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
    const ref = this.dialogService.open<EditPatientDialogResult, EditPatientDialogContext>(
      EditPatientDialogComponent,
      {
        context: { patient },
        contentClass: 'w-[calc(100vw-1.5rem)] max-w-md p-4 sm:p-6',
      },
    );

    ref.closed$.subscribe((result) => {
      if (result?.saved) {
        this.showFeedback('Datos del paciente actualizados correctamente.');
      }
    });
  }

  protected openAiExportDialog(patient: Patient): void {
    this.dialogService.open<void, PatientAiExportDialogContext>(
      PatientAiExportDialogComponent,
      {
        context: {
          patient,
          histories: this.patientHistories(),
          evolutions: this.patientEvolutions(),
          episodes: this.selectedPatientEpisodes(),
          resolveTherapistName: (id: string) =>
            this.state.getTherapistById(id)?.fullName ?? 'Fisioterapeuta',
          safetyAlerts: this.clinicalSafetyAlerts(),
          todayIso: this.state.todayIso,
        },
        contentClass:
          'w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-3xl max-h-[92dvh] overflow-hidden p-4 sm:p-6',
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
    const savedCedulaCompact = normalizeCompactId(
      `${record.cedulaPrefix}${record.cedulaNumber}`,
    );
    const savedNameNorm = normalizeSearchText(record.fullName);
    const matchedPatient =
      this.state
        .patients()
        .find((p) => normalizeCompactId(p.cedula) === savedCedulaCompact) ??
      this.state
        .patients()
        .find((p) => normalizeSearchText(p.fullName) === savedNameNorm) ??
      null;

    if (matchedPatient) {
      this.searchQuery.set('');
      this.quickFilter.set('all');
      this.state.selectedPatientId.set(matchedPatient.id);
      this.syncUrlParams(matchedPatient.id, 'historias', true);
    }

    this.editingHistory.set(null);
    this.viewMode.set('detail');
    this.activeTab.set('historias');
    this.mobileShowDetail.set(true);
    this.showFeedback(`Historia clínica ${record.historyNumber} guardada correctamente.`);
  }

  protected onTabKeydown(event: KeyboardEvent, current: PatientTab): void {
    const currentIndex = this.tabOrder.indexOf(current);
    if (currentIndex === -1) return;

    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % this.tabOrder.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + this.tabOrder.length) % this.tabOrder.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = this.tabOrder.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = this.tabOrder[nextIndex];
    this.setActiveTab(nextTab);
    this.tabButtons()[nextIndex]?.nativeElement.focus();
  }

  private readInitialTab(): PatientTab {
    const raw = this.route.snapshot.queryParamMap.get('tab') as PatientTab | null;
    return raw && VALID_TABS.includes(raw) ? raw : 'datos';
  }

  private syncUrlParams(
    patientId: string | null,
    tab: PatientTab,
    replaceUrl = true,
  ): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        patientId: patientId || null,
        tab: tab === 'datos' ? null : tab,
      },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  protected showFeedback(message: string): void {
    this.feedbackMessage.set(message);
    this.feedbackPaused = false;
    this.scheduleFeedbackDismiss();
  }

  protected pauseFeedbackDismiss(): void {
    this.feedbackPaused = true;
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
  }

  protected resumeFeedbackDismiss(): void {
    if (!this.feedbackMessage() || !this.feedbackPaused) return;
    this.feedbackPaused = false;
    this.scheduleFeedbackDismiss(3000);
  }

  private scheduleFeedbackDismiss(delayMs = 6000): void {
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    this.feedbackTimer = setTimeout(() => {
      this.feedbackMessage.set(null);
      this.feedbackTimer = null;
    }, delayMs);
  }

  protected dismissFeedback(): void {
    this.feedbackMessage.set(null);
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
  }

  ngOnDestroy(): void {
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
  }
}
