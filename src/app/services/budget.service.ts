import { Injectable, effect, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';
import { toFriendlyNetworkError } from '../core/network/network-status.service';
import { BUDGET_REPOSITORY } from '../core/repositories/budget.repository';
import {
  BudgetDocument,
  CreateBudgetDto,
  DEFAULT_BUDGET_SETTINGS,
  resolveBudgetImportantNote,
} from '../models/budget.models';

const BUDGETS_STORAGE_KEY = 'fisio_budgets_v1';

const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function formatSpanishDateLong(isoDate: string): string {
  const parts = isoDate.split('-').map((p) => Number(p));
  if (parts.length !== 3 || parts.some((p) => !Number.isFinite(p))) {
    return isoDate;
  }
  const [year, month, day] = parts;
  const monthName = MONTHS_ES[month - 1] ?? '';
  const dd = String(day).padStart(2, '0');
  return `${dd} de ${monthName} del ${year}`;
}

@Injectable({
  providedIn: 'root',
})
export class BudgetService {
  private readonly repo = inject(BUDGET_REPOSITORY, { optional: true });
  private readonly auth = inject(AuthService);

  readonly budgets = signal<BudgetDocument[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly deletingId = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  constructor() {
    effect(() => {
      const user = this.auth.user();
      if (environment.useSupabase && user) {
        void this.loadBudgets();
      } else {
        this.loadLocalBudgets();
      }
    });
  }

  async loadBudgets(): Promise<void> {
    if (!environment.useSupabase || !this.repo || !this.auth.user()) {
      this.loadLocalBudgets();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const rows = await this.repo.loadBudgets();
      this.budgets.set(rows);
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error ? err.message : 'No se pudieron cargar los presupuestos.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  async createBudget(dto: CreateBudgetDto): Promise<BudgetDocument | null> {
    if (this.saving()) return null;
    this.saving.set(true);
    this.errorMessage.set(null);

    try {
      if (environment.useSupabase && this.repo && this.auth.user()) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          this.errorMessage.set(
            'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
          );
          return null;
        }
        const created = await this.repo.createBudget(dto);
        this.budgets.update((list) => [created, ...list]);
        return created;
      }

      const localDoc: BudgetDocument = {
        ...dto,
        id: `pres-${Date.now()}`,
        budgetCode: `PRES-${String(this.budgets().length + 1).padStart(4, '0')}`,
        createdAt: new Date().toISOString(),
      };
      this.budgets.update((list) => {
        const next = [localDoc, ...list];
        this.saveLocalBudgets(next);
        return next;
      });
      return localDoc;
    } catch (err) {
      this.errorMessage.set(
        toFriendlyNetworkError(err, 'No se pudo guardar el presupuesto.'),
      );
      return null;
    } finally {
      this.saving.set(false);
    }
  }

  async deleteBudget(id: string): Promise<boolean> {
    if (this.deletingId() === id) return false;
    this.deletingId.set(id);
    this.errorMessage.set(null);
    try {
      if (environment.useSupabase && this.repo && this.auth.user()) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          this.errorMessage.set(
            'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
          );
          return false;
        }
        await this.repo.deleteBudget(id);
      }
      this.budgets.update((list) => {
        const next = list.filter((b) => b.id !== id);
        if (!environment.useSupabase) {
          this.saveLocalBudgets(next);
        }
        return next;
      });
      return true;
    } catch (err) {
      this.errorMessage.set(
        toFriendlyNetworkError(err, 'No se pudo eliminar el presupuesto.'),
      );
      return false;
    } finally {
      this.deletingId.set(null);
    }
  }

  buildPlainText(
    doc: Omit<BudgetDocument, 'id' | 'budgetCode' | 'createdAt'>,
    bcvRate = 0,
  ): string {
    const city = doc.city.trim().toUpperCase() || DEFAULT_BUDGET_SETTINGS.city;
    const dateStr = formatSpanishDateLong(doc.issuedDate);
    const docText = doc.patientDocument.trim() || 'S/C';
    const ageText = doc.patientAge > 0 ? `${doc.patientAge} años` : '—';
    const diagText = doc.medicalDiagnosis.trim() || 'Evaluación fisioterapéutica';
    const rate = Math.max(0, Number(bcvRate) || 0);
    const totalBs = doc.totalUsd * rate;
    const therapistName = doc.therapistName.trim() || DEFAULT_BUDGET_SETTINGS.therapistName;
    const therapistTitle = doc.therapistTitle.trim() || DEFAULT_BUDGET_SETTINGS.therapistTitle;
    const therapistCreds =
      doc.therapistCredentials.trim() || DEFAULT_BUDGET_SETTINGS.therapistCredentials;
    const beneficiary =
      doc.paymentBeneficiary.trim() || DEFAULT_BUDGET_SETTINGS.paymentBeneficiary;
    const validity = Math.max(1, Math.floor(doc.validityDays || DEFAULT_BUDGET_SETTINGS.validityDays));

    const lines: string[] = [
      '*FISIOTERAPIA Y REHABILITACIÓN — PRESUPUESTO DE REHABILITACIÓN*',
      `${therapistName} | ${therapistCreds}`,
      `Lugar y Fecha: ${city}, ${dateStr}`,
      `Tasa Ref. BCV: ${rate.toFixed(2)} Bs./USD`,
      '',
      '*1. DATOS DEL PACIENTE*',
      `Paciente: ${doc.patientName.trim()} | C.I.: ${docText} | Edad: ${ageText} | Validez: ${validity} días hábiles`,
      'Diagnóstico Médico:',
      diagText,
      '',
      '*2. PLAN DE REHABILITACIÓN FÍSICA Y COSTOS*',
    ];

    doc.items.forEach((item) => {
      const qty = Math.max(1, Math.floor(item.quantity));
      const unit = Math.max(0, Number(item.unitPriceUsd));
      const subUsd = qty * unit;
      const subBs = subUsd * rate;
      lines.push(
        `• ${qty} x ${item.description.trim()} — P. Unit.: $${unit.toFixed(2)} | Subtotal: $${subUsd.toFixed(2)} (Bs. ${subBs.toFixed(2)})`,
      );
    });

    lines.push(
      `*MONTO TOTAL A CANCELAR: $${doc.totalUsd.toFixed(2)} | Bs. ${totalBs.toFixed(2)}*`,
      '',
      '*3. CONDICIONES DE PAGO Y DATOS BANCARIOS*',
      `Datos bancarios: ${beneficiary}`,
    );
    if (doc.zelleEmail.trim()) {
      lines.push(`Zelle: ${doc.zelleEmail.trim()}`);
    }
    lines.push(
      `Modalidad: Cancelación previa al tratamiento. | Validez: ${validity} días hábiles desde su emisión.`,
    );
    const importantNote = resolveBudgetImportantNote(doc.extraNote);
    if (importantNote) {
      lines.push(`Nota importante: ${importantNote}`);
    }
    lines.push('', `${therapistName} — ${therapistTitle} | ${therapistCreds}`);

    return lines.join('\n');
  }

  private loadLocalBudgets(): void {
    try {
      const raw = localStorage.getItem(BUDGETS_STORAGE_KEY);
      if (raw) {
        this.budgets.set(JSON.parse(raw) as BudgetDocument[]);
      }
    } catch {
      this.budgets.set([]);
    }
  }

  private saveLocalBudgets(list: BudgetDocument[]): void {
    try {
      localStorage.setItem(BUDGETS_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignorar
    }
  }
}
