import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideArrowLeft,
  lucideCheckCircle2,
  lucideCopy,
  lucideCopyPlus,
  lucideEye,
  lucideFileSpreadsheet,
  lucideFileText,
  lucideMessageCircle,
  lucidePlus,
  lucidePrinter,
  lucideRefreshCw,
  lucideSave,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { AuthService } from '../../core/auth/auth.service';
import {
  BudgetDocument,
  CreateBudgetDto,
  DEFAULT_BUDGET_SETTINGS,
} from '../../models/budget.models';
import { BudgetService } from '../../services/budget.service';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { ServicePriceService } from '../../services/service-price.service';
import { BudgetFormComponent } from './components/budget-form/budget-form.component';
import {
  BudgetPreviewComponent,
  BudgetPreviewData,
} from './components/budget-preview/budget-preview.component';
import { BudgetTableComponent } from './components/budget-table/budget-table.component';

type ViewMode = 'list' | 'view' | 'editor';
type EditorMobileTab = 'form' | 'preview';

const PLACEHOLDER_DIAGNOSIS = 'pendiente por valoración inicial';

@Component({
  selector: 'app-budgets',
  imports: [
    NgIcon,
    HlmButtonImports,
    HlmBadgeImports,
    HlmSpinner,
    BudgetTableComponent,
    BudgetFormComponent,
    BudgetPreviewComponent,
  ],
  providers: [
    provideIcons({
      lucideFileText,
      lucideCheckCircle2,
      lucideAlertCircle,
      lucideX,
      lucidePlus,
      lucideArrowLeft,
      lucideEye,
      lucideFileSpreadsheet,
      lucidePrinter,
      lucideCopy,
      lucideCopyPlus,
      lucideMessageCircle,
      lucideSave,
      lucideRefreshCw,
    }),
  ],
  templateUrl: './budgets.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetsComponent implements OnInit {
  readonly budgetService = inject(BudgetService);
  readonly clinicState = inject(ClinicStateService);
  readonly historiesService = inject(MedicalHistoriesService);
  private readonly servicePriceService = inject(ServicePriceService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private copyTimerId: ReturnType<typeof setTimeout> | null = null;
  private cleanupPrintListeners: (() => void) | null = null;
  private readonly pendingHistoryNumber = signal<string | null>(null);

  readonly activeBudgetCode = signal<string | null>(null);
  readonly viewMode = signal<ViewMode>('list');
  readonly editorMobileTab = signal<EditorMobileTab>('form');
  readonly isSubmitting = signal(false);
  readonly copiedFeedback = signal(false);
  readonly isDirty = signal(false);
  readonly confirmDiscard = signal(false);
  readonly successMessage = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);

  readonly isAdmin = computed(() => this.auth.role() === 'admin');
  readonly canCreateBudget = computed(() =>
    this.auth.hasAnyRole(['admin', 'recepcion', 'fisioterapeuta']),
  );

  readonly draft = signal<CreateBudgetDto>(this.createInitialDraft());

  readonly previewData = computed<BudgetPreviewData>(() => {
    const d = this.draft();
    return {
      city: d.city,
      issuedDate: d.issuedDate,
      bcvRate: this.clinicState.bcvRate(),
      patientName: d.patientName,
      patientDocument: d.patientDocument,
      patientGender: d.patientGender,
      patientAge: d.patientAge,
      medicalDiagnosis: d.medicalDiagnosis,
      historyNumber: d.historyNumber,
      items: d.items,
      totalUsd: d.totalUsd,
      validityDays: d.validityDays,
      paymentBeneficiary: d.paymentBeneficiary,
      zelleEmail: d.zelleEmail,
      extraNote: d.extraNote,
      therapistName: d.therapistName,
      therapistTitle: d.therapistTitle,
      therapistCredentials: d.therapistCredentials,
    };
  });

  constructor() {
    effect(() => {
      const target = this.pendingHistoryNumber();
      if (!target) return;
      const found = this.historiesService
        .histories()
        .find((h) => h.historyNumber === target);
      if (found) {
        this.onSelectHistory(target);
        this.pendingHistoryNumber.set(null);
      }
    });
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      if (this.copyTimerId) clearTimeout(this.copyTimerId);
      this.cleanupPrintListeners?.();
    });

    const historyNumber = this.route.snapshot.queryParamMap.get('historyNumber');
    if (historyNumber) {
      this.activeBudgetCode.set(null);
      this.viewMode.set('editor');
      this.editorMobileTab.set('form');
      const existing = this.historiesService
        .histories()
        .find((h) => h.historyNumber === historyNumber);
      if (existing) {
        this.onSelectHistory(historyNumber);
      } else {
        this.pendingHistoryNumber.set(historyNumber);
      }
    }
  }

  openCreateBudget(): void {
    this.activeBudgetCode.set(null);
    this.draft.set(this.createInitialDraft());
    this.isDirty.set(false);
    this.confirmDiscard.set(false);
    this.actionError.set(null);
    this.successMessage.set(null);
    this.editorMobileTab.set('form');
    this.viewMode.set('editor');
  }

  backToList(): void {
    if (this.viewMode() === 'editor' && this.isDirty() && !this.confirmDiscard()) {
      this.confirmDiscard.set(true);
      return;
    }
    this.confirmDiscard.set(false);
    this.isDirty.set(false);
    this.activeBudgetCode.set(null);
    this.viewMode.set('list');
    this.actionError.set(null);
  }

  cancelDiscard(): void {
    this.confirmDiscard.set(false);
  }

  onDraftChange(next: CreateBudgetDto): void {
    this.draft.set(next);
    this.isDirty.set(true);
    this.confirmDiscard.set(false);
  }

  onDuplicateActiveBudget(): void {
    if (!this.canCreateBudget()) return;
    this.activeBudgetCode.set(null);
    this.draft.update((d) => ({
      ...d,
      issuedDate: this.clinicState.todayIso,
    }));
    this.isDirty.set(true);
    this.confirmDiscard.set(false);
    this.actionError.set(null);
    this.successMessage.set(
      'Copia cargada en el editor. Ajusta los datos y guarda para emitir un nuevo presupuesto.',
    );
    this.editorMobileTab.set('form');
    this.viewMode.set('editor');
  }

  onSelectPatient(patientId: string | null): void {
    this.isDirty.set(true);
    this.confirmDiscard.set(false);
    if (!patientId) {
      this.draft.update((d) => ({
        ...d,
        patientId: null,
        historyNumber: null,
      }));
      return;
    }

    const patient = this.clinicState.getPatientById(patientId);
    if (!patient) return;

    const isMinorWithoutId = this.isMinorCedula(patient.cedula);
    const activeEpisode = this.clinicState.getActiveEpisode?.(patient.id) ?? null;
    const candidateHistory = isMinorWithoutId
      ? this.historiesService
          .histories()
          .find(
            (h) =>
              h.fullName.trim().toLowerCase() === patient.fullName.trim().toLowerCase(),
          ) ?? null
      : this.historiesService.getHistoriesByCedula(patient.cedula)[0] ?? null;

    // En un reingreso (episodio #2+), evitar precargar una historia vieja anterior a la apertura del episodio actual
    const isHistoryFromPreviousEpisode = Boolean(
      candidateHistory &&
        activeEpisode &&
        activeEpisode.episodeNumber > 1 &&
        candidateHistory.historyNumber !== activeEpisode.medicalHistoryNumber &&
        candidateHistory.admissionDate < activeEpisode.openedAt,
    );
    const latestHistory = isHistoryFromPreviousEpisode ? null : candidateHistory;

    if (latestHistory) {
      this.applyHistoryToDraft(latestHistory, patient.id);
      return;
    }

    const age = this.computeAgeFromBirthDate(patient.birthDate);
    const cleanDiag = isHistoryFromPreviousEpisode
      ? this.sanitizeDiagnosis(activeEpisode?.reason)
      : this.sanitizeDiagnosis(patient.clinicalAssessment.medicalDiagnosis);
    this.draft.update((d) => ({
      ...d,
      patientId: patient.id,
      historyNumber: null,
      patientName: patient.fullName,
      patientDocument: patient.cedula,
      patientAge: age,
      medicalDiagnosis: cleanDiag || d.medicalDiagnosis,
    }));
  }

  onSelectHistory(historyNumber: string | null): void {
    this.isDirty.set(true);
    this.confirmDiscard.set(false);
    if (!historyNumber) {
      this.draft.update((d) => ({ ...d, historyNumber: null }));
      return;
    }

    const record = this.historiesService
      .histories()
      .find((h) => h.historyNumber === historyNumber);
    if (!record) return;

    const combinedCedula = `${record.cedulaPrefix}${record.cedulaNumber}`.trim();
    const isMinorWithoutId = this.isMinorCedula(combinedCedula);

    const matchedPatient = isMinorWithoutId
      ? this.clinicState
          .patients()
          .find(
            (p) =>
              p.fullName.trim().toLowerCase() === record.fullName.trim().toLowerCase(),
          )
      : this.clinicState
          .patients()
          .find(
            (p) =>
              p.cedula.replace(/\./g, '').toUpperCase() ===
              combinedCedula.replace(/\./g, '').toUpperCase(),
          );

    this.applyHistoryToDraft(record, matchedPatient?.id ?? null);
  }

  async onSave(): Promise<void> {
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    this.actionError.set(null);
    this.successMessage.set(null);

    try {
      const current = this.draft();
      if (!current.patientName.trim()) {
        this.actionError.set('Ingresa o selecciona el nombre del paciente.');
        return;
      }
      if (current.items.length === 0) {
        this.actionError.set('Agrega al menos un paso al plan de rehabilitación.');
        return;
      }

      const normalized: CreateBudgetDto = {
        ...current,
        validityDays: Math.max(1, Math.floor(current.validityDays || DEFAULT_BUDGET_SETTINGS.validityDays)),
      };

      const saved = await this.budgetService.createBudget(normalized);
      if (saved) {
        this.isDirty.set(false);
        this.confirmDiscard.set(false);
        this.activeBudgetCode.set(null);
        this.viewMode.set('list');
        this.successMessage.set(
          `Presupuesto ${saved.budgetCode} guardado para ${saved.patientName}.`,
        );
      } else if (this.budgetService.errorMessage()) {
        this.actionError.set(this.budgetService.errorMessage());
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async onCopyText(doc?: BudgetDocument): Promise<void> {
    const source = doc ?? this.draft();
    const text = this.budgetService.buildPlainText(
      source,
      this.clinicState.bcvRate(),
    );
    try {
      await navigator.clipboard.writeText(text);
      if (doc) {
        this.successMessage.set(`Texto de ${doc.budgetCode} copiado para WhatsApp.`);
      } else {
        this.copiedFeedback.set(true);
        if (this.copyTimerId) clearTimeout(this.copyTimerId);
        this.copyTimerId = setTimeout(() => this.copiedFeedback.set(false), 2500);
      }
    } catch {
      this.actionError.set('No se pudo copiar al portapapeles.');
    }
  }

  onShareWhatsApp(doc?: BudgetDocument): void {
    const source = doc ?? this.draft();
    const text = this.budgetService.buildPlainText(
      source,
      this.clinicState.bcvRate(),
    );
    const patient = source.patientId
      ? this.clinicState.getPatientById(source.patientId)
      : undefined;
    const phone = this.normalizeVenezuelaPhone(patient?.phone);
    const encoded = encodeURIComponent(text);
    const url = phone
      ? `https://wa.me/${phone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  onPrint(): void {
    this.cleanupPrintListeners?.();
    const d = this.draft();
    const code = this.activeBudgetCode() || d.historyNumber || 'Borrador';
    const patient = (d.patientName || 'Paciente').trim();
    const date = (d.issuedDate || this.clinicState.todayIso).trim();
    const safeTitle = `Presupuesto Somos Fisio - ${code} - ${patient} (${date})`
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const prevTitle = this.document.title;
    this.document.title = safeTitle;
    this.document.body.classList.add('printing-budget-sheet');

    const restore = () => {
      this.document.title = prevTitle;
      this.document.body.classList.remove('printing-budget-sheet');
      window.removeEventListener('afterprint', restore);
      this.cleanupPrintListeners = null;
    };

    window.addEventListener('afterprint', restore);
    this.cleanupPrintListeners = restore;
    window.print();
  }

  onResetDraft(): void {
    this.activeBudgetCode.set(null);
    this.draft.set(this.createInitialDraft());
    this.isDirty.set(false);
    this.confirmDiscard.set(false);
    this.actionError.set(null);
    this.successMessage.set(null);
  }

  onViewSavedBudget(doc: BudgetDocument): void {
    this.activeBudgetCode.set(doc.budgetCode);
    this.draft.set({
      patientId: doc.patientId,
      historyNumber: doc.historyNumber,
      city: doc.city,
      issuedDate: doc.issuedDate,
      patientName: doc.patientName,
      patientDocument: doc.patientDocument,
      patientGender: doc.patientGender,
      patientAge: doc.patientAge,
      medicalDiagnosis: doc.medicalDiagnosis,
      items: doc.items.map((it) => ({ ...it })),
      totalUsd: doc.totalUsd,
      validityDays: doc.validityDays,
      paymentBeneficiary: doc.paymentBeneficiary,
      zelleEmail: doc.zelleEmail,
      extraNote: doc.extraNote,
      therapistName: doc.therapistName,
      therapistTitle: doc.therapistTitle,
      therapistCredentials: doc.therapistCredentials,
    });
    this.isDirty.set(false);
    this.confirmDiscard.set(false);
    this.viewMode.set('view');
    this.actionError.set(null);
    this.successMessage.set(null);
  }

  async onDeleteSavedBudget(id: string): Promise<void> {
    this.actionError.set(null);
    this.successMessage.set(null);
    const ok = await this.budgetService.deleteBudget(id);
    if (ok) {
      this.successMessage.set('Presupuesto eliminado del historial.');
    } else if (this.budgetService.errorMessage()) {
      this.actionError.set(this.budgetService.errorMessage());
    }
  }

  retryLoadBudgets(): void {
    this.actionError.set(null);
    void this.budgetService.loadBudgets();
  }

  dismissFeedback(): void {
    this.actionError.set(null);
    this.successMessage.set(null);
  }

  private applyHistoryToDraft(
    record: {
      historyNumber: string;
      fullName: string;
      cedulaPrefix: string;
      cedulaNumber: string;
      age: number;
      medicalDiagnosis: string;
      recommendedSessions?: number | null;
    },
    patientId: string | null,
  ): void {
    const recSessions =
      record.recommendedSessions && record.recommendedSessions > 0
        ? record.recommendedSessions
        : 10;
    const defaultPrice = this.servicePriceService.defaultSessionPriceUsd();
    const cleanDiag = this.sanitizeDiagnosis(record.medicalDiagnosis);

    this.draft.update((d) => {
      const nextItems =
        d.items.length > 0
          ? d.items.map((it, idx) =>
              idx === 0 && !it.isSeparateFromConventional
                ? { ...it, quantity: recSessions }
                : it,
            )
          : [
              {
                id: `item-${Date.now()}`,
                description: 'Sesiones de fisioterapia',
                quantity: recSessions,
                unitPriceUsd: defaultPrice,
                isSeparateFromConventional: false,
              },
            ];

      const totalUsd = nextItems.reduce(
        (sum, it) => sum + it.quantity * it.unitPriceUsd,
        0,
      );

      return {
        ...d,
        patientId,
        historyNumber: record.historyNumber,
        patientName: record.fullName,
        patientDocument: `${record.cedulaPrefix} ${record.cedulaNumber}`.trim(),
        patientAge: record.age || d.patientAge,
        medicalDiagnosis: cleanDiag || d.medicalDiagnosis,
        items: nextItems,
        totalUsd,
      };
    });
  }

  private isMinorCedula(cedula: string | null | undefined): boolean {
    const clean = (cedula ?? '').trim().toLowerCase();
    return !clean || clean.includes('menor') || !/\d/.test(clean);
  }

  private sanitizeDiagnosis(diagnosis: string | null | undefined): string {
    const clean = (diagnosis ?? '').trim();
    if (!clean) return '';
    if (clean.toLowerCase() === PLACEHOLDER_DIAGNOSIS) return '';
    return clean;
  }

  private normalizeVenezuelaPhone(raw: string | undefined): string | null {
    if (!raw) return null;
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('0')) {
      return `58${digits.slice(1)}`;
    }
    if (digits.length === 10 && digits.startsWith('4')) {
      return `58${digits}`;
    }
    if (digits.length >= 11 && digits.startsWith('58')) {
      return digits;
    }
    return null;
  }

  private computeAgeFromBirthDate(birthDate?: string): number {
    if (!birthDate) return 0;
    const birth = Date.parse(birthDate);
    if (!Number.isFinite(birth)) return 0;
    const diffMs = Date.now() - birth;
    return Math.max(0, Math.floor(diffMs / (365.25 * 24 * 60 * 60 * 1000)));
  }

  private createInitialDraft(): CreateBudgetDto {
    const defaultQty = 10;
    const defaultPrice = this.servicePriceService.defaultSessionPriceUsd();
    return {
      patientId: null,
      historyNumber: null,
      city: DEFAULT_BUDGET_SETTINGS.city,
      issuedDate: this.clinicState.todayIso,
      patientName: '',
      patientDocument: '',
      patientGender: 'masculino',
      patientAge: 0,
      medicalDiagnosis: '',
      items: [
        {
          id: `item-${Date.now()}`,
          description: 'Sesiones de fisioterapia',
          quantity: defaultQty,
          unitPriceUsd: defaultPrice,
          isSeparateFromConventional: false,
        },
      ],
      totalUsd: defaultQty * defaultPrice,
      validityDays: DEFAULT_BUDGET_SETTINGS.validityDays,
      paymentBeneficiary: DEFAULT_BUDGET_SETTINGS.paymentBeneficiary,
      zelleEmail: DEFAULT_BUDGET_SETTINGS.zelleEmail,
      extraNote: DEFAULT_BUDGET_SETTINGS.extraNote,
      therapistName: DEFAULT_BUDGET_SETTINGS.therapistName,
      therapistTitle: DEFAULT_BUDGET_SETTINGS.therapistTitle,
      therapistCredentials: DEFAULT_BUDGET_SETTINGS.therapistCredentials,
    };
  }
}
