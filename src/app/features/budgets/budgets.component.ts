import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideArrowLeft,
  lucideCheckCircle2,
  lucideEye,
  lucideFileSpreadsheet,
  lucideFileText,
  lucidePlus,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { AuthService } from '../../core/auth/auth.service';
import {
  BudgetDocument,
  CreateBudgetDto,
  DEFAULT_BUDGET_SETTINGS,
} from '../../models/budget.models';
import { BudgetService } from '../../services/budget.service';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { BudgetFormComponent } from './components/budget-form/budget-form.component';
import {
  BudgetPreviewComponent,
  BudgetPreviewData,
} from './components/budget-preview/budget-preview.component';
import { BudgetTableComponent } from './components/budget-table/budget-table.component';

type ViewMode = 'list' | 'editor';
type EditorMobileTab = 'form' | 'preview';

@Component({
  selector: 'app-budgets',
  imports: [
    NgIcon,
    HlmButtonImports,
    HlmBadgeImports,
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
    }),
  ],
  templateUrl: './budgets.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetsComponent implements OnInit {
  readonly budgetService = inject(BudgetService);
  readonly clinicState = inject(ClinicStateService);
  readonly historiesService = inject(MedicalHistoriesService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private copyTimerId: ReturnType<typeof setTimeout> | null = null;
  private cleanupPrintListeners: (() => void) | null = null;
  private readonly activeBudgetCode = signal<string | null>(null);

  readonly viewMode = signal<ViewMode>('list');
  readonly editorMobileTab = signal<EditorMobileTab>('form');
  readonly isSubmitting = signal(false);
  readonly copiedFeedback = signal(false);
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

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      if (this.copyTimerId) clearTimeout(this.copyTimerId);
    });

    const historyNumber = this.route.snapshot.queryParamMap.get('historyNumber');
    if (historyNumber) {
      this.onSelectHistory(historyNumber);
      this.viewMode.set('editor');
      this.editorMobileTab.set('form');
    }
  }

  openCreateBudget(): void {
    this.draft.set(this.createInitialDraft());
    this.actionError.set(null);
    this.successMessage.set(null);
    this.editorMobileTab.set('form');
    this.viewMode.set('editor');
  }

  backToList(): void {
    this.viewMode.set('list');
    this.actionError.set(null);
  }

  onSelectPatient(patientId: string | null): void {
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

    const histories = this.historiesService.getHistoriesByCedula(patient.cedula);
    const latestHistory = histories[0] ?? null;

    if (latestHistory) {
      this.applyHistoryToDraft(latestHistory, patient.id);
      return;
    }

    const age = this.computeAgeFromBirthDate(patient.birthDate);
    this.draft.update((d) => ({
      ...d,
      patientId: patient.id,
      historyNumber: null,
      patientName: patient.fullName,
      patientDocument: patient.cedula,
      patientAge: age,
      medicalDiagnosis: patient.clinicalAssessment.medicalDiagnosis || d.medicalDiagnosis,
    }));
  }

  onSelectHistory(historyNumber: string | null): void {
    if (!historyNumber) {
      this.draft.update((d) => ({ ...d, historyNumber: null }));
      return;
    }

    const record = this.historiesService
      .histories()
      .find((h) => h.historyNumber === historyNumber);
    if (!record) return;

    const cedulaNorm = `${record.cedulaPrefix}${record.cedulaNumber}`
      .replace(/\./g, '')
      .toUpperCase();
    const matchedPatient = this.clinicState
      .patients()
      .find((p) => p.cedula.replace(/\./g, '').toUpperCase() === cedulaNorm);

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

      const saved = await this.budgetService.createBudget(current);
      if (saved) {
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

    const restore = () => {
      this.document.title = prevTitle;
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
    this.viewMode.set('editor');
    this.editorMobileTab.set('preview');
    this.actionError.set(null);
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
      recommendedSessions?: number;
    },
    patientId: string | null,
  ): void {
    const recSessions =
      record.recommendedSessions && record.recommendedSessions > 0
        ? record.recommendedSessions
        : 10;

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
                description: 'sesiones de fisioterapia',
                quantity: recSessions,
                unitPriceUsd: 30,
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
        medicalDiagnosis: record.medicalDiagnosis || d.medicalDiagnosis,
        items: nextItems,
        totalUsd,
      };
    });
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
    const defaultPrice = 30;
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
          description: 'sesiones de fisioterapia',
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
